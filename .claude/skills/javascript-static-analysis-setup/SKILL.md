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
Done when every layer under `ONE_TOOL_PER_LAYER_CHECKJS_INCLUDED` has one tool or a named gap. If you configure before mapping, duplicate tools and missing layers both survive.

CONFIGURE — Configure one change at a time: pins, flat config, `checkJs`, type-aware promise rules, then architecture, hygiene, and project checks.
Done when each step is its own commit with its fixes. If you mix them into one change, a TypeScript 7 upgrade and new rules turn CI red with no single cause to revert.

PROVE — Prove each tool fails on a planted violation and reports a non-zero file count over its paths, then revert the plant.
Done when every gate step has been seen exiting non-zero and naming its file count. If you wire a gate before proving it, a dropped plugin, an unmatched pattern, or an ignored folder stays green forever.

WIRE — Wire each proven check into the slot its speed fits: editor, pre-commit, agent hook, CI, or schedule.
Done when CI runs the order in `CI_FASTEST_FIRST_EACH_STEP_FAILS`, the audit and CodeQL also run weekly, and pre-commit finishes in under one second.

VALIDATE — Validate the setup by running every check in `# Validation`, fixing each failure, and running them again until all pass.
Done when one full run passes every check.

# References

| Situation                                                    | File                                                                       |
| ------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Starting a new service's analyser configs                    | `references/new-service-tsconfig-eslint-oxlint-and-ci-configs.md`          |
| Turning on `checkJs`, or moving to TypeScript 7              | `references/checkjs-strictness-and-typescript-7-migration.md`              |
| Catching unawaited promises or blocking calls                | `references/floating-promise-rules-and-event-loop-delay-alert.md`          |
| Writing or upgrading a linter config                         | `references/eslint-flat-config-oxlint-and-biome-settings.md`               |
| Adding a security scan or a custom rule                      | `references/codeql-and-semgrep-security-gates.md`                          |
| Guarding layers, unused code, installs, or advisories        | `references/dependency-cruiser-knip-lockfile-audit-and-install-scripts.md` |
| Adopting a rule in old code, suppressing one, or ordering CI | `references/eslint-rule-adoption-suppressions-and-ci-order.md`             |

# Reasoning Principles

ONE_TOOL_PER_LAYER_CHECKJS_INCLUDED — The layers are format, lint, types, security, architecture, hygiene, and dependency advisories.
Wrong: run two tools on one layer. You double the config and the suppressions. If a layer is missing, nothing sees that defect class.
Check: no layer has two tools, and an empty one is named.
Why: In plain JavaScript, type checking is a layer too, through `tsc --checkJs`.

TSC_CHECKJS_WITH_JSDOC_AND_TYPES_PACKAGES — Do it for every plain-JavaScript service, with JSDoc on exported functions.
Wrong: rely on linters. They miss invented Node APIs, invented named imports, and wrong argument types.
Check: the tsconfig sets `allowJs`, `checkJs`, `noEmit`, and `"types": ["node"]`, and CI runs `tsc` on it.
Why: on a seeded Express service with 52 defects, `tsc` alone caught 7 that no linter saw, in 0.12 seconds.

ANALYSER_STEP_FAILS_ON_ANY_NON_ZERO_EXIT — Never compare with one exact code.
Wrong: your step tests for 2. It breaks on the TypeScript upgrade.
Check: no CI step compares an analyser's exit code to one fixed value.
Why: `tsc` 7 exits 1 where `tsc` 6 exits 2. dependency-cruiser exits with the number of violations, and depcheck exits 255.

TYPED_FLOATING_MISUSED_AWAIT_THENABLE_RETURN_AWAIT — Run `no-floating-promises`, `no-misused-promises`, `await-thenable`, and `return-await` with type information.
Wrong: run them without types. Floating promises and async `EventEmitter` listeners pass.
Check: Run the linter on a planted unawaited call to an async function, and confirm it exits non-zero.
Why: in Express 5, a promise that a handler neither returns nor awaits crashes the process when it rejects.

ASYNC_HAZARD_SCRIPT_IN_CI_FOR_SYNC_CALLS — Add `references/check-async-hazards.mjs` on every HTTP service, with `acorn` and `acorn-walk`.
Wrong: rely on a preset. None in ESLint, Biome, oxlint, semgrep, njsscan, or CodeQL reports a `*Sync` call inside an async handler.
Check: Run the async hazard check on a planted `readFileSync` inside an async handler, and confirm it exits non-zero.
Why: the script caught all four seeded cases with no false alarm, one through a helper in another module. It also flags `forEach(async …)`.

ESLINT_CONFIG_JS_ONLY_ESLINTRC_DELETED — Delete every `.eslintrc.*` and `.eslintignore`; ESLint 9 reached end of life on 2026-08-06.
Wrong: upgrade and keep the old files. ESLint 10 ignores them without an error, and the project lints with almost no rules.
Check: no `.eslintrc.*` or `.eslintignore` file exists in the repo.

DENY_WARNINGS_AND_MAX_WARNINGS_0 — oxlint's default severity is warning.
Wrong: run it without the flag. It can pass with findings.
Check: CI runs oxlint with `--deny-warnings` and ESLint with `--max-warnings 0`.
Why: without `--deny-warnings`, it exited 0 with 7 findings on the seeded service.

NEW_RULE_RUN_ON_WHOLE_REPO_BEFORE_GATE — Read each finding first.
Wrong: gate on a noisy rule. Everyone learns to ignore the gate.
Check: each custom rule has been run on the whole codebase and every finding read.
Why: a semgrep set that was clean on its examples raised 22 false alarms on a real 354,000-line codebase.

IMPORT_MISSING_FROM_PACKAGE_JSON_FAILS_CI — Use `n/no-missing-import`, knip, or `tsc`.
Wrong: trust that an import exists. Code models invent package names, and an attacker can register one.
Check: Run the gate with a planted import of a package missing from `package.json`, and confirm it fails.
Why: in a 2025 study, 21.3% of JavaScript samples named a package that does not exist, against 15.8% for Python.

DISABLE_COMMENT_NAMES_RULE_AND_REASON — This covers `eslint-disable` and `@ts-expect-error`.
Wrong: write a bare disable. It hides every later finding on its line.
Check: Run a search for `eslint-disable` and `@ts-expect-error` comments without a rule name and reason, and confirm it finds none.
Why: when webpack's code met a new config, 79 errors came from disable comments naming rules that config lacked.

# Output Shape

NEW_SERVICE_COPIES_PINNED_STARTER_CONFIGS — Copy the configs in `references/new-service-tsconfig-eslint-oxlint-and-ci-configs.md`, adjust folders and entry points, and refresh the pins.
Wrong: type a config from memory. You drop one of the settings that fail silently.
Check: the configs hold every setting of the baseline.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used, here and in the reference files read.
PROVE_CHECK — Confirm every gate step was seen failing on a planted violation and printing a non-zero file count.
BUILD_CHECK — Run every configured analyser over the project, and confirm each exits 0 on the clean tree.
