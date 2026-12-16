/**
 * SonarQube on this machine: starts the server in Docker, sets up its admin
 * password and a scan token the first time, runs the tests for coverage and
 * scans the repo. `npm run sonar`; `-- --no-tests` reuses the last coverage.
 *
 * What it sets up is kept in `.sonar/` (git-ignored): the admin password for
 * the web UI and the token scans use. Nothing leaves the machine.
 */

import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const STATE = resolve(ROOT, '.sonar');
const CREDENTIALS = resolve(STATE, 'credentials.json');
const PORT = process.env.SONAR_PORT || '9100';
const URL_BASE = `http://127.0.0.1:${PORT}`;
const PROJECT = 'ai-toolbox';
const STARTUP_TIMEOUT_MS = 5 * 60 * 1000;
const POLL_MS = 3000;

const compose = (args, env = {}) =>
  execFileSync(
    'docker',
    ['compose', '-f', 'dev/sonar/compose.sonar.yaml', ...args],
    {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, SONAR_PORT: PORT, ...env },
    }
  );

async function api(path, { auth, method = 'GET', form } = {}) {
  const headers = {};
  if (auth) {
    headers.Authorization = `Basic ${Buffer.from(auth).toString('base64')}`;
  }
  const response = await fetch(`${URL_BASE}${path}`, {
    method,
    headers,
    body: form && new URLSearchParams(form),
  });
  const text = await response.text();
  return { ok: response.ok, status: response.status, body: text };
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function waitUntilUp() {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  let said = '';
  while (Date.now() < deadline) {
    const status = await api('/api/system/status')
      .then(({ body }) => JSON.parse(body).status)
      .catch(() => 'STARTING');
    if (status === 'UP') {
      return;
    }
    if (status !== said) {
      console.log(`SonarQube: ${status.toLowerCase()}…`);
      said = status;
    }
    await sleep(POLL_MS);
  }
  throw new Error(
    `SonarQube did not start within ${STARTUP_TIMEOUT_MS / 1000} s`
  );
}

function readCredentials() {
  return existsSync(CREDENTIALS)
    ? JSON.parse(readFileSync(CREDENTIALS, 'utf8'))
    : null;
}

function saveCredentials(credentials) {
  mkdirSync(STATE, { recursive: true });
  writeFileSync(CREDENTIALS, `${JSON.stringify(credentials, null, 2)}\n`, {
    mode: 0o600,
  });
}

// A fresh server has admin/admin and demands a new password before anything
// else; that password and a scan token are made once and kept.
async function ensureToken() {
  const saved = readCredentials();
  if (saved?.token) {
    const check = await api('/api/authentication/validate', {
      auth: `${saved.token}:`,
    });
    if (check.ok && JSON.parse(check.body).valid) {
      return saved.token;
    }
  }

  let password = saved?.password;
  if (!password) {
    password = randomBytes(18).toString('base64url');
    const changed = await api('/api/users/change_password', {
      method: 'POST',
      auth: 'admin:admin',
      form: { login: 'admin', previousPassword: 'admin', password },
    });
    if (!changed.ok) {
      throw new Error(
        'The admin password is not the default and is not in .sonar/credentials.json. ' +
          'Add it there as {"password": "…"}, or start over with `npm run sonar:reset`.'
      );
    }
    saveCredentials({ login: 'admin', password });
  }

  const created = await api('/api/user_tokens/generate', {
    method: 'POST',
    auth: `admin:${password}`,
    form: {
      name: `local-scan-${Date.now()}`,
      type: 'PROJECT_ANALYSIS_TOKEN',
      projectKey: PROJECT,
    },
  });
  if (created.status === 404 || created.status === 400) {
    // The project has to exist before a token can be limited to it.
    await api('/api/projects/create', {
      method: 'POST',
      auth: `admin:${password}`,
      form: { project: PROJECT, name: 'AI Toolbox' },
    });
    return ensureToken();
  }
  if (!created.ok) {
    throw new Error(`Could not create a scan token: ${created.body}`);
  }
  const { token } = JSON.parse(created.body);
  saveCredentials({ login: 'admin', password, token });
  return token;
}

async function summary(token) {
  const auth = `${token}:`;
  const gate = await api(
    `/api/qualitygates/project_status?projectKey=${PROJECT}`,
    { auth }
  );
  const measures = await api(
    `/api/measures/component?component=${PROJECT}&metricKeys=bugs,vulnerabilities,security_hotspots,code_smells,coverage,duplicated_lines_density,ncloc`,
    { auth }
  );
  if (!gate.ok || !measures.ok) {
    return;
  }
  console.log(`\nQuality gate: ${JSON.parse(gate.body).projectStatus.status}`);
  for (const { metric, value } of JSON.parse(measures.body).component
    .measures) {
    console.log(`  ${metric.replaceAll('_', ' ')}: ${value}`);
  }
}

const args = new Set(process.argv.slice(2));

compose(['up', '-d', 'sonarqube']);
await waitUntilUp();
const token = await ensureToken();

if (!args.has('--no-tests')) {
  // Coverage that falls below the floor fails here, before the scan.
  execFileSync('npm', ['run', 'test:coverage'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
}

let failed = false;
try {
  compose(['run', '--rm', 'scanner'], { SONAR_TOKEN: token });
} catch {
  // The quality gate failing exits non-zero; the summary still says why.
  failed = true;
}
await summary(token);
console.log(
  `\nReport: ${URL_BASE}/dashboard?id=${PROJECT}` +
    '\nSign in as admin with the password in .sonar/credentials.json.'
);
process.exitCode = failed ? 1 : 0;
