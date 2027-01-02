# CheckJS strictness and TypeScript 7 migration

CHECKJS_STRICT_FALSE_THEN_STRICT_PER_DIRECTORY — Loose directories do not report possibly-undefined values.
Wrong: start strict. Errors flood in. A flood like that pushes teams to switch `checkJs` off.
Check: `strict` is on for each finished directory.
Why: loose mode kept 10 of 12 type findings with 4 false alarms. Strict gave 2 more, with 15 implicit-`any` errors on 313 lines.

TSCONFIG_TYPES_NODE_ON_TYPESCRIPT_7 — Set `"types": ["node"]`, because TypeScript 7 defaults `types` to an empty list.
Wrong: leave it unset. A file that uses `process` or `Buffer` without importing a Node module loses those globals.
Check: `process` and `Buffer` resolve without an import.

TS6_ALIAS_FOR_TYPESCRIPT_ESLINT_TSC_ON_7 — Use `@typescript/typescript6` or an npm alias, as in `references/new-service-tsconfig-eslint-oxlint-and-ci-configs.md`.
Wrong: run `npm i -D typescript typescript-eslint`. It fails with ERESOLVE.
Check: both versions are pinned.
Why: TypeScript 7.0 ships no compiler API until 7.1, and typescript-eslint 8.71 needs TypeScript below 6.1.

TSC_VERSION_PRINTED_IN_CI_WHEN_ALIASED — The alias package brings its own `tsc` binary.
Wrong: trust `npx tsc`. It checks with the old compiler and shows no warning.
Check: Run the CI type-check command with `--version`, and confirm it prints the TypeScript major the project chose.
Why: with the documented alias, `node_modules/.bin/tsc` pointed at 6.0.3, not 7.0.2.

CHECKJS_TO_TS7_IN_OWN_CHANGE_AFTER_ERROR_COUNT — Write `@type {typeof X}`, and replace `@enum` with `@typedef` and `@class` functions with `class`.
Wrong: upgrade together with other work. Hundreds of new errors hide the real change.
Check: the dry run's error count is in the change.
Why: webpack, 354,000 lines, showed 609 errors under 7.0.2, and 214 were JSDoc values used as types. The old checker is 7.9 times slower.
