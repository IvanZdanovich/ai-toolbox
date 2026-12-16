---
paths:
  - 'dev/reqs/rules/**/*.js'
  - 'eslint.config.js'
  - '.stylelintrc.json'
  - '.htmlhintrc'
  - 'dev/vitest.config.js'
---

# Intent

Produce lint rules under `dev/reqs/rules/` that fail the build on the patterns they name.
When entries conflict or none applies, choose the rule that is proven to fail over the one that looks complete.

# Steps

FLOW: LAND → PROVE → WIDEN

LAND — Land a new rule scoped to one directory.
Done when the rule is on in that directory and passes there. A rule scoped to one directory has fewer files to break it. If you turn on a new rule repo-wide, it lands red on files that already break it, and it gets disabled instead of fixed.

PROVE — Prove the rule by writing a violation, confirming a non-zero exit, and reverting the violation.
Done when you have seen the rule fail on the violation, and its printed file set matches what it claims to cover. An override of `include`, `exclude`, or `thresholds` replaces the defaults. If you trust an untested rule, it may check nothing: a coverage threshold under a key Vitest never reads exited 0 far under its floor.

WIDEN — Widen the rule to sibling directories once it is green, and record the directories still to cover.
Done when the rule covers every directory it fits, or the rest are listed. If you stop after the first directory, the rest of the tree stays unprotected with no record of the gap. The cost is fixing each sibling's existing violations.

# Reasoning Principles

ROUTE_RULE_TO_EXTENSION_OWNER — Route a rule to the tool that owns the extension it targets, and give a new file type an owner before it spreads.
ESLint owns `.js` through `dev/reqs/rules/*.js`, Stylelint `.css`, HTMLHint `.html`, and Prettier formats those plus `.json` and `.md`. If you declare a rule under the wrong tool, it never sees its files. The cost is one more tool to configure for each new file type.

AIM_RULES_AT_REQS_TOO — Aim a lint rule at `dev/reqs/` for every spec convention a reviewer checks by eye, taking the expected subject from the file's path.
A spec-title rule can hold every spec to the subject its base name gives. If nothing enforces the convention, it lasts only as long as the reviewer's attention. If you keep a hand-written list of module names, it falls behind the tree. The cost is rules to maintain for code that never ships.

TAKE_THRESHOLDS_FROM_CONSTRAINTS — Take thresholds and enumerations from the `constraints/` directory.
A line limit or a list of public entries is imported and never retyped. If you type a literal into the rule config, the rule and the app can enforce different numbers. The cost is a lint config that imports app code and breaks when that code does.

SET_RULES_TO_ERROR — Set every rule to `"error"`, and make the run fail when its pattern matches zero files.
An error level and a failure on zero files make a broken rule visible. If a rule is on warn or matches nothing, it can inspect nothing and stay green forever. The cost is that a rule cannot land before the code passes it, which the `LAND` step softens.

COVER_EVERY_SYNTACTIC_FORM — Cover every syntactic form of what a rule blocks: static and dynamic import, `require` and `import()`, re-export and direct export.
Record any form the rule cannot see as a known gap in that boundary's ADR entry. If you cover only one form, the boundary can leak through another. In one repo `no-restricted-imports` passed for months while the boundary leaked through `import()`. The cost is a second selector, such as `no-restricted-syntax` on `ImportExpression`, for each extra form.

PAIR_ALLOW_LIST_WITH_DENY — Pair a module's public-entry allow-list with a reverse deny blocking external files from importing its internals.
The allow-list constrains only the module's own imports. If you add it without the reverse deny, everything outside the module reaches in freely. The cost is two rules to keep in step for each module.

REQUIRE_ADR_TO_WEAKEN_RULE — Require a superseding ADR entry in the same change that deletes or weakens a file under `dev/reqs/rules/`.
The ADR entry records who decided that the guardrail should go. If you delete or weaken a rule without one, the guardrail disappears with no such record. The cost is paperwork before a rule that is plainly wrong can go.

RUN_RULES_IN_CI — Run every rule under `dev/reqs/rules/` from the CI workflow on each push.
CI runs the rule without anyone having to remember it. If you invoke a rule only by hand, it is checked only when someone remembers it. The cost is CI time on every push.

# Output Shape

KEEP_RULES_UNDER_REQS — Keep every lint, dependency-graph, and boundary rule under `dev/reqs/rules/` as a `.js` module named for what it governs.
Use `<module>.boundary.js` for one module's allow-list and reverse deny, and `<concern>.rules.js` for a code-writing rule spanning the codebase. If you spread rules across tool configs, they cannot be listed or reviewed as one set. The cost is a loader config for each tool that expects its own file.

LEAVE_LOADER_CONFIG_THIN — Leave `eslint.config.js` importing and composing `dev/reqs/rules/*`, declaring no rule of its own.
It exists only because ESLint discovers that path. If you let it declare rules, they split across two homes. The cost is one hop from the config to the rule a reader is looking for.

WRITE_QUOTED_EXTENSION_GLOBS — Write every lint target as a quoted glob that ends in an extension.
`"src/**/*.js"` and `"src/**/*.css"` reach the tool unexpanded. If a glob is unquoted or has no extension, it collapses to one directory level or pulls in `.json` and generated files. In one repo less than half the tree was linted this way. Following this costs nothing.

ESCAPE_ESQUERY_REGEX — Escape every dot and slash inside the regex literal of an esquery selector.
esquery (the selector language ESLint uses to match syntax) ends the literal at the first bare `/`. If you leave a selector unescaped, it silently matches nothing, and the rule stays green. The cost is a selector that is harder to read.

# Validation

KEEP_RULES_UNDER_REQS_CHECK — Verify every rule is declared under `dev/reqs/rules/` as a `.js` module.
LEAVE_LOADER_CONFIG_THIN_CHECK — Confirm `eslint.config.js` and the other loader configs declare no rule of their own.
ROUTE_RULE_TO_EXTENSION_OWNER_CHECK — Run `npm run lint` after adding a deliberate violation to one `.js`, one `.css`, and one `.html` file, and confirm all three tools exit non-zero.
WRITE_QUOTED_EXTENSION_GLOBS_CHECK — Verify every lint target is a quoted glob ending in an extension, and every tool's file set leaves out `coverage/**` and `node_modules/**`.
TAKE_THRESHOLDS_FROM_CONSTRAINTS_CHECK — Confirm every threshold and enumeration a rule config uses is imported from `constraints/`.
SET_RULES_TO_ERROR_CHECK — Confirm every rule is set to `"error"` and the run fails when its pattern matches zero files.
PROVE_CHECK — Confirm each rule has been seen exiting non-zero on a deliberate violation, and its printed file set matches what it claims to cover.
RUN_RULES_IN_CI_CHECK — Verify the CI workflow invokes every rule under `dev/reqs/rules/`.
