---
name: javascript-static-analysis-setup
description: Use when setting up, changing, or reviewing static analysis for plain JavaScript Node.js code - ESLint flat config, oxlint, Biome, tsc checkJs, semgrep, CodeQL, dependency-cruiser, knip, npm audit, custom checks, and the gates that run them. Not for Python; use python-static-analysis-setup.
---

# Intent

Produce a static-analysis setup for plain JavaScript that runs on every change, type-checks without TypeScript source, sees every file it claims, and fails on the defects that reach production.
When entries conflict or none applies, choose the reading backed by a run on real code over a documented claim, and one tool per layer over overlap.

# Steps

FLOW: READ → MAP → CONFIGURE → PROVE → WIRE → VALIDATE

READ — Read the installed analyser versions, `package.json`, the tsconfig, the CI workflow, and the pre-commit config before changing anything.
Done when each tool's exact version and binary path are known, and each version-dependent entry is read against them. If you skip this, advice follows memory of older releases, such as eslintrc files or a TypeScript 7 that typescript-eslint can load.

MAP — Map each analysis layer to the one tool that covers it, and list the layers no tool covers.
Done when every layer under `DEFAULT_TO_ONE_TOOL_EACH` has one tool or a named gap. If you configure before mapping, duplicate tools and missing layers both survive.

CONFIGURE — Configure one change at a time: pins, flat config, `checkJs`, type-aware promise rules, then architecture, hygiene, and project checks.
Done when each step is its own commit with its fixes. If you mix them into one change, a TypeScript 7 upgrade and new rules turn CI red with no single cause to revert.

PROVE — Prove each tool fails on a planted violation and reports a non-zero file count over its paths, then revert the plant.
Done when every gate step has been seen exiting non-zero and naming its file count. If you wire a gate before proving it, a dropped plugin, an unmatched pattern, or an ignored folder stays green forever.

WIRE — Wire each proven check into the slot its speed fits: editor, pre-commit, agent hook, CI, or schedule.
Done when CI runs the order in `ORDER_CI_BY_SPEED`, the audit and CodeQL also run weekly, and pre-commit finishes in under one second.

VALIDATE — Validate the setup by running every check in `# Validation`, fixing each failure, and running them again until all pass.
Done when one full run passes every check.

# Reasoning Principles

DEFAULT_TO_ONE_TOOL_EACH — Default to exactly one tool per layer: format, lint, types, security, architecture, hygiene, and dependency advisories.
In plain JavaScript, type checking is a layer too, through `tsc --checkJs`. If you run two tools on one layer, you double the config and the suppressions. If a layer is missing, nothing sees that defect class. The cost is one tool's blind spots, which the project checks below then cover.

TYPE_CHECK_WITH_CHECKJS — Type-check every plain-JavaScript service with `tsc --checkJs`, JSDoc on exported functions, and `@types/*` installed.
On a seeded Express service with 52 defects, `tsc` alone caught 7 that no linter saw. They were invented Node APIs, an invented named import, an API removed in Express 5, a misspelt property, and wrong argument types. It took 0.12 seconds. The cost is JSDoc to write and keep current.

START_CHECKJS_LOOSE — Start `checkJs` with `strict: false`, and turn `strict` on one directory at a time.
Loose mode kept 10 of 12 type findings with 4 false alarms. If you start strict, errors flood in: 2 more findings came with 15 implicit-`any` errors on 313 lines. A flood like that pushes teams to switch `checkJs` off. The cost is that possibly-undefined values stay unseen in loose directories.

SET_NODE_TYPES_EXPLICITLY — Set `"types": ["node"]` in the tsconfig of every Node.js project on TypeScript 7.
TypeScript 7 defaults `types` to an empty list. If you leave it unset, a file that uses `process` or `Buffer` without importing a Node module loses those globals. Following it costs nothing.

ALIAS_TS6_FOR_TYPED_ESLINT — Alias TypeScript 6.0 for typescript-eslint while `tsc` runs TypeScript 7.
TypeScript 7.0 ships no compiler API until 7.1, and typescript-eslint 8.71 needs TypeScript below 6.1. Use `@typescript/typescript6` or an npm alias, as in `references/baseline.md`. If you run `npm i -D typescript typescript-eslint`, it fails with ERESOLVE. The cost is two TypeScript installs to keep in step.

VERIFY_TSC_VERSION_IN_CI — Verify the `tsc` version in CI wherever TypeScript 6 is aliased.
The alias package depends on a package that also ships a `tsc` binary. With the documented alias, `node_modules/.bin/tsc` pointed at 6.0.3, not 7.0.2. If you trust `npx tsc`, it checks with the old compiler and shows no warning. The cost is one CI line.

MIGRATE_CHECKJS_TO_TS7_ALONE — Migrate a `checkJs` codebase to TypeScript 7 in its own change, after a dry run that counts the new errors.
webpack, 354,000 lines that TypeScript 6.0.3 checks clean, showed 609 errors under 7.0.2. 214 were JSDoc values used as types. Write `@type {typeof X}`, replace `@enum` with `@typedef`, and replace `@class` functions with `class`. The cost is the 7.9 times slower checker until the change lands.

TEST_FOR_NONZERO_EXIT — Test every analyser step for a non-zero exit, never for one exact code.
`tsc` 7 exits 1 where `tsc` 6 exits 2. dependency-cruiser exits with the number of violations, and depcheck exits 255. If your step tests for 2, it breaks on the TypeScript upgrade. Following it costs nothing.

RUN_PROMISE_RULES_TYPED — Run `no-floating-promises`, `no-misused-promises`, `await-thenable`, and `return-await` with type information on every change.
Only type-aware rules caught floating promises, async `EventEmitter` listeners, and `return` without `await` inside `try`. In Express 5, a promise that a handler neither returns nor awaits crashes the process when it rejects. The cost is a tsconfig and a TypeScript version that each engine accepts.

PREFER_OXLINT_TYPE_AWARE — Prefer oxlint `--type-aware` for the promise rules when type-aware ESLint takes more than a few seconds.
On webpack's 790 library files, oxlint 1.88 ran them in 1.16 seconds against 16.59 for typescript-eslint. Both found the same 11 floating promises. Install `oxlint-tsgolint` in the project, because oxlint looks for it only in the project's own `node_modules/.bin`. The cost is a second linter while ESLint plugins stay.

LEAVE_NOISY_TYPED_RULES_OFF — Leave `no-unnecessary-condition` and `require-await` out of the gate.
On webpack, `no-unnecessary-condition` raised 1,257 findings, and `require-await` flagged Express handlers that await nothing. If you gate on them, an agent fixes noise or learns to ignore the output. The cost is the few real bugs those rules would find.

VALIDATE_REQUEST_INPUT_TYPED — Validate `req.body`, `req.query`, and `req.params` into JSDoc-typed values before handlers use them.
`@types/express` types `req.body` as `any`, which hides it from type-aware rules. If you use it unparsed, those rules miss bugs, as they missed `rows.forEach(async …)` and an unawaited `Promise.all` built from it. The cost is a parser function for each endpoint.

ADD_ASYNC_HAZARD_CHECK — Add the check in `references/check-async-hazards.mjs` to CI on every HTTP service.
No preset in ESLint, Biome, oxlint, semgrep, njsscan, or CodeQL reported a `*Sync` call inside an async handler. The 170-line script caught all four seeded cases with zero false alarms, including a blocking helper imported from another module. It also flags `forEach(async …)`. The cost is a script to own, plus `acorn` and `acorn-walk` as dev dependencies.

KEEP_LOOP_DELAY_METRIC — Keep an event-loop delay metric in production, because a clean static run does not prove that nothing blocks.
Use `perf_hooks.monitorEventLoopDelay` and alert on the 99th percentile. If you trust a clean static run, you miss CPU-heavy JavaScript, slow regular expressions, and helpers reached through objects or a computed `require`. Every check measured was blind to them. The cost is metrics plumbing in each service.

USE_FLAT_CONFIG_ONLY — Use `eslint.config.js` as the only ESLint config, deleting every `.eslintrc.*` and `.eslintignore`.
ESLint 9 reached end of life on 2026-08-06, and ESLint 10 ignores the old files without an error. If you upgrade and keep them, the project can lint with almost no rules and stay green. The cost is shared configs that must ship flat exports.

SET_SOURCE_TYPE_PER_EXTENSION — Set `sourceType: 'commonjs'` for `.cjs` files and `'module'` for `.js` and `.mjs` files in an ES module package.
The seeded `eval` in a `.cjs` job was found only when its extension was in scope. If you write a single `**/*.js` block, it skips `.cjs` and `.mjs` files, or parses them with the wrong globals. Following it costs nothing.

ADD_NODE_PROMISE_SECURITY — Add eslint-plugin-n, eslint-plugin-promise, and eslint-plugin-security to `@eslint/js` recommended.
They took ESLint from 5 to 16 of 52 seeded defects: unlisted imports, `new Buffer`, `.then` without `catch`, command injection, and unsafe regular expressions. Turn off `security/detect-non-literal-fs-filename` and `security/detect-object-injection`, which made 4 false alarms. The cost is three more plugins to pin.

PICK_UNICORN_RULES_SINGLY — Pick single eslint-plugin-unicorn rules instead of its recommended preset.
If you enable the whole preset, you get mostly noise: it added 62 false alarms for 1 new defect on 313 lines. The cost is lost modernisation hints.

DISABLE_ASYNC_HANDLER_RULE — Disable `oxc/no-async-endpoint-handlers` on Express 5 services.
Express 5 forwards a rejected handler promise to `next(err)`, so `async` handlers are safe there. The rule fired on every async route of the seeded service. The cost is a lost warning in Express 4 code.

LIST_EVERY_OXLINT_PLUGIN — List in oxlint's `plugins` every plugin whose rules the config sets.
A `plugins` list replaces the defaults. If you leave out `typescript`, every `typescript/*` rule is dropped without a warning. oxlint then exited 0 on a planted floating promise. Following it costs nothing.

REPEAT_ENV_IN_EXTENDING_CONFIG — Repeat `env` in an oxlint config that `extends` another.
`extends` carried plugins and rules but not `env`. If you rely on it for `env`, `no-undef` reports `process`, `Buffer`, and `fetch`. The cost is a few repeated lines.

PLACE_BIOME_CONFIG_AT_ROOT — Place `biome.json` at the project root rather than behind a `--config-path` outside it.
Biome reads its file set and import graph from the config's folder. If you place it elsewhere, Biome may process no files. Or its type-aware and import-cycle rules go silent while other rules still run. Following it costs nothing.

FAIL_LINT_ON_WARNINGS — Fail CI on lint warnings with oxlint `--deny-warnings` and ESLint `--max-warnings 0`.
oxlint's default severity is warning. If you run it without the flag, it can pass with findings: it exited 0 with 7 findings on the seeded service. The cost is that every warning must be fixed or turned off.

CHOOSE_CODEQL_FOR_DEEP_TAINT — Choose CodeQL `security-and-quality` on pull requests and weekly for services that handle money, credentials, or tenant data.
It caught 12 of 15 seeded security defects, including SQL injection through a wrapper in another module. It took 9 seconds on 14 files and 108 on webpack, so it stays out of per-edit loops. The cost is minutes per run, and licensing on private repos.

GATE_CODEQL_BY_ALERTS — Gate CodeQL through code-scanning alerts or an alert count, not its exit code.
`codeql database analyze` exited 0 with 25 alerts on the seeded service. If your CI step trusts the exit code, it passes every time. The cost is a SARIF upload or a counting script.

ADD_LOCAL_THREAT_MODEL — Add `--threat-model=local` to CodeQL for CLI tools, jobs, and scripts.
The default model treats only network input as untrusted. If you keep it for a CLI tool, SQL built from `process.argv` is not reported. It passed every tool until this flag was set. The cost is more alerts on code that trusts its own arguments.

ANCHOR_SEMGREP_RULES — Anchor custom semgrep rules to the imported module and to `req` or `request` sources, as in `references/semgrep-rules.yaml`.
The semgrep registry missed command injection, permissive CORS, `jwt.decode`, and SSRF (a request URL chosen by the caller) on the seeded service. If you leave rules unanchored, they match `decode()` from other libraries and any object's `.query`. The cost is extra patterns for renamed imports.

CHECK_ASYNC_OUTSIDE_SEMGREP — Check whether a function is async with an ESLint selector or the AST script, not with a semgrep pattern.
ESLint's `:function[async=true]` and the AST script read the `async` flag exactly. If you use a semgrep 1.181 pattern, `async (...) => {...}` also matches plain arrows and `function` expressions. That caused 17 false alarms on webpack. The cost is async checks that live outside semgrep.

PASS_SEMGREP_ERROR_AND_TARGETS — Pass semgrep `--error`, `--metrics off`, and explicit target paths on every run.
Inside a git repo, semgrep scans only tracked files. If you omit `--error`, it exits 0 on findings. If you target an ignored path, it scans nothing. The cost is a longer command.

RUN_NEW_RULE_REPO_WIDE — Run every new custom rule on the whole codebase and read its findings before it gates CI.
The first custom semgrep set was clean on its seeded examples and raised 22 false alarms on a real 354,000-line codebase. If you gate on a noisy rule, everyone learns to ignore the gate. The cost is minutes per rule.

ENFORCE_LAYERS_WITH_DEPCRUISE — Enforce "the domain imports no framework or infrastructure" and "no import cycles" with dependency-cruiser.
It caught the framework import, the cycle, and the orphan file with zero false alarms. It checked 1,406 webpack modules in 1.3 seconds. The cost is a second config beside the linter.

SET_BOUNDARIES_FAIL_CLOSED — Set `checkAllOrigins: true` and `boundaries/no-unknown-files: "error"` wherever eslint-plugin-boundaries is used.
In 7.2.0, policies on npm packages did nothing without `checkAllOrigins`. If element patterns match no file, every import gets through. Both runs exited 0. Following it costs nothing.

USE_KNIP_FOR_HYGIENE — Use knip, with every entry point declared, as the one tool for unused files, exports, and dependencies.
knip found the unused file, export, and dependency with zero false alarms, and also the unlisted package. depcheck was last released in 2023. If you use it, it flags every `@types/*` package that `checkJs` uses. madge (last released 2024) breaks installs on TypeScript 6 and 7. The cost is entry points to keep current.

FAIL_ON_UNLISTED_IMPORTS — Fail CI when code imports a package that `package.json` does not list.
In a 2025 study, code models named packages that do not exist in 21.3% of JavaScript samples, against 15.8% for Python. `n/no-missing-import`, knip, and `tsc` each caught the seeded one. Following it costs nothing.

AUDIT_LOCKFILE_ON_SCHEDULE — Audit the lockfile with `npm audit` or osv-scanner on every dependency change and weekly.
Both flagged the seeded vulnerable `lodash` and `jsonwebtoken` in under a second. New advisories arrive without any code change. The cost is triage, since neither tool reports whether the vulnerable code is reachable.

ALLOWLIST_INSTALL_SCRIPTS — Allowlist the dependencies whose install scripts may run, instead of allowing all of them.
npm 12 and pnpm 10 block dependency install scripts by default, though blocking does not stop code that runs on `import`. If you pass a blanket `--allow-scripts` to silence the warning, you undo that protection. The cost is approving native packages by hand.

DEFAULT_TO_DAY_RELEASE_AGE — Default to a one-day `minimumReleaseAge` of 1440 minutes in pnpm projects.
pnpm's docs say most malicious releases are removed within an hour. If you keep pnpm's default of 0, a version published a minute ago installs at once. The cost is that urgent fixes wait a day unless listed in `minimumReleaseAgeExclude`.

ADOPT_WITH_BULK_SUPPRESSIONS — Adopt a new ESLint rule at `"error"` with `--suppress-rule`, and commit `eslint-suppressions.json`.
A fixed violation makes ESLint exit non-zero until `--prune-suppressions` runs, so the baseline only shrinks. If you leave a rule at `"warn"`, it is never read. The cost is that only error-level rules can be suppressed.

GIVE_SUPPRESSIONS_RULE_REASON — Give every `eslint-disable` and `@ts-expect-error` comment a rule name and a reason.
When webpack's code met a new config, 79 errors came from disable comments naming rules that config lacked. If you write a bare disable, it hides every later finding on its line. The cost is longer comments.

GIVE_AGENTS_QUIET_FEEDBACK — Give coding agents an after-edit hook that runs `tsc` and type-aware oxlint, with the noisy rules off.
Together they took about 2.5 seconds on 354,000 lines. They catch what agents get wrong most: invented APIs, invented imports, and floating promises. Name the enforcing command next to each convention in the agent instructions. The cost is curating rules before handing them to the agent.

# Output Shape

START_FROM_BASELINE — Start a new service from the configs in `references/baseline.md`, adjusting the source folder, layer folders, and entry points.
It holds the pins, the tsconfig, the oxlint and ESLint configs, the dependency-cruiser rules, and the knip entries measured for this skill. If you type a config from memory, you drop one of the settings that fail silently. The cost is pins that need refreshing.

ORDER_CI_BY_SPEED — Order CI steps from fastest to slowest, each failing the job: oxlint, the async hazard check, `tsc`, ESLint, knip, dependency-cruiser, semgrep, audit.
oxlint takes about 0.1 seconds and semgrep's registry rules took 38 seconds on webpack, so a cheap failure is reported first. If a step only warns, nobody reads it. The cost is a longer CI file with one step per tool.

COPY_CHECKS_INTO_PROJECT — Copy each shipped check from `references/` into the project's own scripts directory, and run it from there by path.
The AST script resolves `acorn` from its own folder. If you run a check from the skill folder, that script fails, and the folder may be absent on CI runners and in other clones. The cost is a copy to update when the shipped check improves.

# Validation

TYPE_CHECK_WITH_CHECKJS_CHECK — Verify the tsconfig sets `allowJs`, `checkJs`, `noEmit`, and `"types": ["node"]`, and CI runs `tsc` on it.
VERIFY_TSC_VERSION_IN_CI_CHECK — Run the CI type-check command with `--version`, and confirm it prints the TypeScript major the project chose.
RUN_PROMISE_RULES_TYPED_CHECK — Run the linter on a planted unawaited call to an async function, and confirm it exits non-zero.
ADD_ASYNC_HAZARD_CHECK_CHECK — Run the async hazard check on a planted `readFileSync` inside an async handler, and confirm it exits non-zero.
USE_FLAT_CONFIG_ONLY_CHECK — Confirm no `.eslintrc.*` or `.eslintignore` file exists in the repo.
SET_SOURCE_TYPE_PER_EXTENSION_CHECK — Verify the lint config covers `.js`, `.cjs`, and `.mjs`, with `commonjs` source type for `.cjs`.
LIST_EVERY_OXLINT_PLUGIN_CHECK — Verify every rule prefix in the oxlint config appears in its `plugins` list.
FAIL_LINT_ON_WARNINGS_CHECK — Verify CI runs oxlint with `--deny-warnings` and ESLint with `--max-warnings 0`.
TEST_FOR_NONZERO_EXIT_CHECK — Confirm no CI step compares an analyser's exit code to one fixed value.
GATE_CODEQL_BY_ALERTS_CHECK — Confirm CodeQL results gate through code scanning or an alert count, not the command's exit code.
PASS_SEMGREP_ERROR_AND_TARGETS_CHECK — Verify every semgrep command passes `--error` and explicit target paths.
RUN_NEW_RULE_REPO_WIDE_CHECK — Confirm each custom rule has been run on the whole codebase and every finding read.
ENFORCE_LAYERS_WITH_DEPCRUISE_CHECK — Run dependency-cruiser with a planted framework import in the domain folder, and confirm it fails.
SET_BOUNDARIES_FAIL_CLOSED_CHECK — Verify any eslint-plugin-boundaries config sets `checkAllOrigins: true` and `boundaries/no-unknown-files: "error"`.
FAIL_ON_UNLISTED_IMPORTS_CHECK — Run the gate with a planted import of a package missing from `package.json`, and confirm it fails.
AUDIT_LOCKFILE_ON_SCHEDULE_CHECK — Verify the audit runs on lockfile changes and on a weekly schedule.
GIVE_SUPPRESSIONS_RULE_REASON_CHECK — Run a search for `eslint-disable` and `@ts-expect-error` comments without a rule name and reason, and confirm it finds none.
PROVE_CHECK — Confirm every gate step was seen failing on a planted violation and printing a non-zero file count.
BUILD_CHECK — Run every configured analyser over the project, and confirm each exits 0 on the clean tree.
