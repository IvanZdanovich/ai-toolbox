#!/usr/bin/env node
// Report event-loop hazards in async code: blocking Node *Sync calls reached directly or through
// helpers in any module, and async callbacks handed to forEach.
//
//   node <scripts-dir>/check-async-hazards.mjs <src-dir>    (needs devDependencies acorn and acorn-walk)
//
// BLK000: a file could not be parsed, so it was not checked.
// BLK001: an async function calls a blocking *Sync API of fs, child_process, crypto or zlib.
// BLK002: an async function calls a function (same module, or imported through ESM or CommonJS,
//         named or namespace) that reaches such a call.
// BLK003: an async function is passed to forEach, which ignores the promise it returns.
// Prints `path:line:col CODE message` per finding and `files checked: N`; exits 1 on findings,
// 2 when the source directory is missing.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parse } = require('acorn');
const walk = require('acorn-walk');

// The blocking APIs of the running Node version, rather than any name that ends in "Sync".
const BLOCKING = new Set(
  ['fs', 'child_process', 'crypto', 'zlib'].flatMap((m) =>
    Object.entries(require(`node:${m}`)).filter(([k, v]) => k.endsWith('Sync') && typeof v === 'function').map(([k]) => k)),
);
const SKIPPED_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage']);

const root = path.resolve(process.argv[2] ?? 'src');
if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error(`not a directory: ${root}`);
  process.exit(2);
}

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return SKIPPED_DIRS.has(e.name) ? [] : sourceFiles(full);
    return e.isFile() && /\.(js|mjs|cjs)$/.test(e.name) ? [full] : [];
  });
}

const files = sourceFiles(root);
const findings = [];
const where = (file, node) => `${path.relative(process.cwd(), file)}:${node.loc.start.line}:${node.loc.start.column + 1}`;
const calleeName = (call) => (call.callee.type === 'Identifier' ? call.callee.name : call.callee.property?.name);
const isFunction = (node) => /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node?.type);
const isLocal = (spec) => typeof spec === 'string' && spec.startsWith('.');
const requireOf = (node) => node?.type === 'CallExpression' && node.callee.name === 'require' && node.arguments[0]?.type === 'Literal' ? node.arguments[0].value : null;

function resolveModule(file, spec) {
  const base = path.resolve(path.dirname(file), spec);
  const candidates = [base, ...['.js', '.cjs', '.mjs'].map((x) => base + x), ...['index.js', 'index.cjs', 'index.mjs'].map((x) => path.join(base, x))];
  return candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile()) ?? base;
}

function parseFile(file, text) {
  const options = { ecmaVersion: 'latest', locations: true, allowHashBang: true, allowReturnOutsideFunction: true };
  const order = file.endsWith('.cjs') ? ['script', 'module'] : ['module', 'script'];
  let first = null;
  for (const sourceType of order) {
    try {
      return parse(text, { ...options, sourceType });
    } catch (err) {
      first ??= err;
    }
  }
  findings.push(`${path.relative(process.cwd(), file)}:${first.loc?.line ?? 1}:${(first.loc?.column ?? 0) + 1} BLK000 not checked: ${first.message}`);
  return null;
}

// Every top-level named function in a module: declarations, `const f = () => …`, `exports.f = …`.
function topFunctions(ast) {
  const fns = new Map();
  for (let node of ast.body) {
    if (node.type.startsWith('Export') && node.declaration) node = node.declaration;
    if (node.type === 'FunctionDeclaration' && node.id) fns.set(node.id.name, node);
    if (node.type === 'VariableDeclaration') {
      for (const d of node.declarations) if (d.id.type === 'Identifier' && isFunction(d.init)) fns.set(d.id.name, d.init);
    }
    const e = node.type === 'ExpressionStatement' && node.expression.type === 'AssignmentExpression' ? node.expression : null;
    if (e && e.left.type === 'MemberExpression' && !e.left.computed && isFunction(e.right) && !fns.has(e.left.property.name)) fns.set(e.left.property.name, e.right);
  }
  return fns;
}

// Local names bound to another module: named imports (name → export) and namespaces (name → module).
function moduleBindings(file, ast) {
  const named = new Map();
  const namespaces = new Map();
  for (const node of ast.body) {
    if (node.type === 'ImportDeclaration' && isLocal(node.source.value)) {
      const target = resolveModule(file, node.source.value);
      for (const s of node.specifiers) {
        if (s.type === 'ImportSpecifier') named.set(s.local.name, { target, name: s.imported.name ?? s.imported.value });
        else namespaces.set(s.local.name, target);
      }
    }
    if (node.type !== 'VariableDeclaration') continue;
    for (const d of node.declarations) {
      const spec = requireOf(d.init);
      if (!isLocal(spec)) continue;
      const target = resolveModule(file, spec);
      if (d.id.type === 'Identifier') namespaces.set(d.id.name, target);
      if (d.id.type !== 'ObjectPattern') continue;
      for (const p of d.id.properties) {
        if (p.type === 'Property' && p.value.type === 'Identifier') named.set(p.value.name, { target, name: p.key.name ?? p.key.value });
      }
    }
  }
  return { named, namespaces };
}

const modules = new Map();
for (const file of files) {
  const ast = parseFile(file, fs.readFileSync(file, 'utf8'));
  if (ast) modules.set(file, { ast, fns: topFunctions(ast), ...moduleBindings(file, ast), blocking: new Map() });
}

// What a call reaches: a blocking API by name, or a function in this or another module that blocks.
function reached(mod, call) {
  const callee = calleeName(call);
  if (!callee) return null;
  if (BLOCKING.has(callee)) return { code: 'BLK001', text: `${callee}() blocks the event loop inside an async function` };
  let via = null;
  if (call.callee.type === 'Identifier') {
    if (mod.fns.has(callee)) via = mod.blocking.get(callee);
    else if (mod.named.has(callee)) via = modules.get(mod.named.get(callee).target)?.blocking.get(mod.named.get(callee).name);
  } else if (call.callee.object?.type === 'Identifier' && mod.namespaces.has(call.callee.object.name)) {
    via = modules.get(mod.namespaces.get(call.callee.object.name))?.blocking.get(callee);
  }
  return via ? { code: 'BLK002', text: `${callee}() reaches ${via} inside an async function`, via } : null;
}

// A function blocks when its body reaches a blocking call; repeat until nothing changes.
for (let changed = true; changed;) {
  changed = false;
  for (const mod of modules.values()) {
    for (const [name, fn] of mod.fns) {
      if (mod.blocking.has(name)) continue;
      walk.simple(fn.body, {
        CallExpression(call) {
          if (mod.blocking.has(name)) return;
          const hit = reached(mod, call);
          if (hit) mod.blocking.set(name, hit.code === 'BLK001' ? calleeName(call) : `${calleeName(call)} → ${hit.via}`);
        },
      });
      if (mod.blocking.has(name)) changed = true;
    }
  }
}

// Report each call once when any function around it is async: a sync callback such as
// `.map(() => readFileSync(f))` still runs on the event loop inside the async function.
for (const [file, mod] of modules) {
  walk.ancestor(mod.ast, {
    CallExpression(call, _state, ancestors) {
      if (calleeName(call) === 'forEach' && call.arguments.some((a) => isFunction(a) && a.async)) {
        findings.push(`${where(file, call)} BLK003 forEach() ignores the promise its async callback returns`);
      }
      const insideAsync = ancestors.slice(0, -1).some((n) => isFunction(n) && n.async);
      const hit = insideAsync ? reached(mod, call) : null;
      if (hit) findings.push(`${where(file, call)} ${hit.code} ${hit.text}`);
    },
  });
}

if (findings.length) console.log(findings.join('\n'));
console.log(`files checked: ${modules.size}`);
process.exitCode = findings.length ? 1 : 0;
