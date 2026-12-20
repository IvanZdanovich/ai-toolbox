/**
 * Runs the starter library's usage examples (dev/evals/) on a real model, in a
 * real Chromium with the extension loaded, and writes each output beside what
 * it has to mean, for a person to judge: test-results/examples/*.md.
 *
 *   ANTHROPIC_API_KEY=... npm run examples -- [--only text]... [--budget 4]
 *
 * It costs money: it starts no further example once --budget dollars are spent.
 * The key goes to the extension's own provider code and is written nowhere.
 * `*.example` addresses are served from here; research examples use the web.
 */

import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { DEFAULT_TEMPLATES } from '../../chrome-extension/shared/library/default-templates.js';
import { DEFAULT_WORKFLOWS } from '../../chrome-extension/shared/library/default-workflows.js';
import { exampleSite } from '../evals/example-site.js';
import { TEMPLATE_EXAMPLES } from '../evals/template-usage.examples.js';
import { WORKFLOW_EXAMPLES } from '../evals/workflow-usage.examples.js';

const ROOT = resolve(import.meta.dirname, '../..');
const OUT = join(ROOT, 'test-results/examples');
const AT_ONCE = 4;
// Dollars per million tokens, in and out, of the model the examples run on.
const MODEL = 'claude-sonnet-5-5';
const PRICE = { input: 2, output: 10 };

const { values: options } = parseArgs({
  options: {
    only: { type: 'string', multiple: true, default: [''] },
    budget: { type: 'string', default: '4' },
  },
});
const key = process.env.ANTHROPIC_API_KEY;
if (!key) {
  console.error('Set ANTHROPIC_API_KEY to run the examples.');
  process.exit(1);
}

const temp = mkdtempSync(join(tmpdir(), 'ai-toolbox-examples-'));

// The extension as it ships, but with the access it asks users for already
// given, since no one is there to press Allow.
function grantedExtension() {
  const dir = join(temp, 'extension');
  cpSync(join(ROOT, 'chrome-extension'), dir, { recursive: true });
  const path = join(dir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  manifest.permissions.push(...manifest.optional_permissions);
  manifest.host_permissions = ['<all_urls>'];
  delete manifest.optional_permissions;
  delete manifest.optional_host_permissions;
  writeFileSync(path, JSON.stringify(manifest));
  return dir;
}

function certificate() {
  const files = { key: join(temp, 'key.pem'), cert: join(temp, 'cert.pem') };
  execFileSync(
    'openssl',
    [
      ...['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1'],
      ...['-subj', '/CN=example', '-keyout', files.key, '-out', files.cert],
    ],
    { stdio: 'ignore' }
  );
  return { key: readFileSync(files.key), cert: readFileSync(files.cert) };
}

async function openBrowser(extension, port, name) {
  const context = await chromium.launchPersistentContext(join(temp, name), {
    channel: 'chromium',
    headless: true,
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
      `--host-resolver-rules=MAP *.example 127.0.0.1:${port}`,
      '--ignore-certificate-errors',
    ],
  });
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent('serviceworker'));
  return { context, id: new globalThis.URL(worker.url()).host };
}

// Runs in the extension's own page, on the modules it ships.
async function runInExtension({ starter, inputs, apiKey, model }) {
  const { default: ai } = await import('/shared/ai/ai-service.js');
  await ai.ensureSettings();
  ai.settings = { provider: 'claude', apiKeys: { claude: apiKey } };
  if (!starter.steps) {
    const { result } = await ai.processTemplate(starter, inputs, {
      provider: 'claude',
      model,
    });
    return { output: result };
  }
  const { default: runtime } = await import('/shared/agent/agent-runtime.js');
  const { normalizeStep } = await import('/shared/library/workflow-schema.js');
  const log = [];
  const asked = [];
  const steps = starter.steps.map((step, index) => ({
    ...normalizeStep(step, index),
    provider: 'claude',
    model,
  }));
  try {
    const run = await runtime.runWorkflow({ ...starter, steps }, inputs, {
      confirm: async ({ question }) => {
        asked.push(question);
        return true;
      },
      onEvent: ({ type, tool, args, error }) => {
        if (type === 'tool-call') {
          log.push(`${tool} ${JSON.stringify(args)}`);
        } else if (type === 'tool-error' || type.includes('exhausted')) {
          log.push(`  ! ${error ?? type}`);
        }
      },
    });
    return { output: run.output, steps: run.steps, log, asked };
  } catch (error) {
    return {
      output: `FAILED: ${error.message}`,
      steps: error.steps,
      log,
      asked,
    };
  }
}

const list = (items) => items.map((item) => `- ${item}`).join('\n');

function report(example, run, { cost, seconds, sent }) {
  const parts = [
    `# ${example.for}: ${example.title}`,
    `For: ${example.audience}`,
    `\n## Has to mean\n\n${list(example.means)}`,
    `\n## Would be wrong\n\n${list(example.wrong)}`,
    `\n## Output (${seconds} s, $${cost.toFixed(3)})\n\n${run.output}`,
  ];
  if (run.log?.length) {
    parts.push(`\n## Tool calls\n\n${list(run.log)}`);
  }
  const shown = run.steps?.flatMap(({ showcase = [] }) => showcase) ?? [];
  if (shown.length) {
    parts.push(
      `\n## Shown\n\n${list(shown.map(({ target, note, click }) => `${target.role} "${target.name}"${click ? ' (clicked)' : ''}: ${note}`))}`
    );
  }
  if (example.site) {
    parts.push(
      `\n## What the site received\n\n${sent.length ? JSON.stringify(sent) : 'Nothing'}\n\nAsked to allow: ${JSON.stringify(run.asked)}`
    );
  }
  for (const step of run.steps?.slice(0, -1) ?? []) {
    parts.push(`\n## Step: ${step.name}\n\n${step.output ?? step.error}`);
  }
  return `${parts.join('\n')}\n`.split(key).join('[key]');
}

async function runExample(example, starter, { extension, tls }) {
  const name = `${example.for} ${example.title}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  const sent = [];
  const server = createServer(tls, exampleSite(example, sent));
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const { context, id } = await openBrowser(
    extension,
    server.address().port,
    name
  );
  let cost = 0;
  const counting = [];
  const started = Date.now();
  try {
    const userPage = await context.newPage();
    const open = example.site
      ? `https://homely.example${example.site}`
      : example.page?.url;
    if (open) {
      await userPage.goto(open);
      await userPage.bringToFront();
    }
    const panel = await context.newPage();
    await panel.goto(`chrome-extension://${id}/sidepanel/sidepanel.html`);
    context.on('response', (response) => {
      if (response.url().startsWith('https://api.anthropic.com/')) {
        counting.push(
          response
            .json()
            .then(({ usage }) => {
              cost +=
                ((usage?.input_tokens ?? 0) * PRICE.input +
                  (usage?.output_tokens ?? 0) * PRICE.output) /
                1e6;
            })
            .catch(() => {})
        );
      }
    });
    const run = await panel.evaluate(runInExtension, {
      starter,
      inputs: example.inputs,
      apiKey: key,
      model: MODEL,
    });
    await Promise.all(counting);
    const seconds = Math.round((Date.now() - started) / 1000);
    writeFileSync(
      join(OUT, `${name}.md`),
      report(example, run, { cost, seconds, sent })
    );
    console.log(`${name}: ${seconds} s, $${cost.toFixed(3)}`);
  } finally {
    await context.close();
    server.close();
  }
  return cost;
}

const starters = new Map(
  [...DEFAULT_TEMPLATES, ...DEFAULT_WORKFLOWS].map((s) => [s.name, s])
);
const queue = [...TEMPLATE_EXAMPLES, ...WORKFLOW_EXAMPLES].filter((example) =>
  options.only.some((text) =>
    `${example.for}: ${example.title}`
      .toLowerCase()
      .includes(text.toLowerCase())
  )
);
const setup = { extension: grantedExtension(), tls: certificate() };
mkdirSync(OUT, { recursive: true });
let spent = 0;
let failed = 0;

async function work() {
  while (queue.length > 0 && spent < Number(options.budget)) {
    const example = queue.shift();
    try {
      // Not `spent += await ...`: that adds to the total from before the wait,
      // and loses what the other examples cost meanwhile.
      const cost = await runExample(example, starters.get(example.for), setup);
      spent += cost;
    } catch (error) {
      failed += 1;
      console.error(
        `${example.for}: ${example.title}: ${error.message.split(key).join('[key]')}`
      );
    }
  }
}

try {
  await Promise.all(Array.from({ length: AT_ONCE }, work));
} finally {
  rmSync(temp, { recursive: true, force: true });
}
console.log(
  `Spent $${spent.toFixed(2)}; ${failed} failed to run, ${queue.length} not started. Outputs are in ${OUT}`
);
process.exitCode = failed || queue.length ? 1 : 0;
