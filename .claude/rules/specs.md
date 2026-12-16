---
paths:
  - 'dev/reqs/unit/*.spec.js'
  - 'dev/reqs/integration/*.spec.js'
  - 'dev/reqs/e2e/*.spec.js'
  - 'dev/reqs/cross/*.spec.js'
  - 'dev/reqs/*-examples/*.examples.js'
---

# Intent

Produce specs whose level, file name, and title tell a reader which modules stay real and which rule each case holds.
When entries conflict, choose the lower, faster level and the reading that gives each requirement one owner.

# Steps

FLOW: PICK → WRITE → BREAK → RESTORE

PICK — Pick the level by which app modules the case keeps real, before you name the file.
Done when the case has a level and its file name carries that level's infix. Does the case need a real Chrome? If a person's flow, use `dev/reqs/e2e/`. If only the install, use `dev/reqs/browser/`. Must two real app modules agree? If yes, use `dev/reqs/integration/`. Must many modules hold one property? If yes, use `dev/reqs/cross/`. Otherwise use `dev/reqs/unit/`.

WRITE — Write the case in the file its level names, and run it until it passes.
Done when the new case passes and the rest of the file still passes. If you write the case before picking the level, it lands where its runner cannot host it.

BREAK — Break the behaviour the case covers, and watch the case fail.
Done when the run shows the new case red for the reason its title states. If you skip this, a case that inspects nothing ships green. Here a renamed container id, removed output escaping, and a changed menu cap were each caught only this way.

RESTORE — Restore the behaviour, and run the case again.
Done when the break is gone from the diff and the case passes. If you forget this, the deliberate break ships with the spec.

# Reasoning Principles

IMPORT_APP_INTO_REQS_ONLY — Import from `chrome-extension/` into `dev/reqs/` freely, and import nothing from `dev/reqs/` into `chrome-extension/`.
Chrome packages only `chrome-extension/`, so nothing under `dev/reqs/` ships. If an app file imports from `dev/reqs/`, the extension loads a path that exists only at test time and fails on the user's machine. Following this costs nothing.

IMPORT_SUBJECT_FOR_REAL — Import the module the spec is named after for real, and double only its collaborators.
A case proves something only about the code it runs. If you mock the subject or rebuild it inside the spec, the suite passes while the subject shows 0% coverage. Two suites here once did this across a thousand lines. The cost is setting up the subject's collaborators or their doubles.

END_CASE_WITH_ASSERTION — End every case with at least one assertion about the subject.
A case that only arranges state proves nothing. If you keep a case that concedes the outcome "may vary", it reads as coverage it never had. The cost is deleting cases that look busy.

COVER_EVERY_SCENARIO — Cover the happy path, each branch, empty and missing inputs, each error path, and each boundary value.
One passing example says nothing about the other paths. If you stop at the happy path, a null input or a rejected promise reaches users untested. The cost is more cases per module.

ASSERT_ONE_RULE_PER_CASE — Assert one independently testable rule per case, splitting a compound one.
A failure then names exactly one broken rule. If a case checks several rules, its failure points at none of them. The cost is more, shorter cases.

CAPTURE_DECIDED_RULES_ONLY — Capture a requirement as a case only when someone decided it: a stated business rule, an agreed tradeoff, or a found edge case.
A decided rule is worth guarding against a later change. If you write a case for an assumption, the suite pins a guess, and the next person cannot tell it from a decision. The cost is asking before writing a case for an open question.

CARRY_BOUNDARY_THROUGH_CHAIN — Carry a boundary from its constraint variable through a named example into the case, referencing it at each step.
The chain is `chrome-extension/constraints/` → `dev/reqs/<level>-examples/` → `dev/reqs/<level>/`. If you retype the number anywhere in between, a later boundary change misses that copy. The spec then passes against a limit the app no longer holds. The cost is an import in each file.

NAME_CONSTRAINT_IN_TITLE — Name the constraint variable in the title when the case exists because of it.
`When a value exceeds STORAGE_CHUNK_SIZE` tells the reader which boundary the case guards. If you write the number instead, nobody finds the case when the boundary changes. The cost is longer titles.

BUILD_INPUTS_FROM_NAMED_EXAMPLES — Build a case's inputs from a named example, not an inline literal.
The example name states the scenario. If you inline the fields, the reader rebuilds the scenario from values, and the title is the only statement of intent. The cost is one more file to open. A short single-use string, such as the message a double throws, may stay inline.

TRACE_ORIGIN_IN_HEADER — Trace a spec that exists because of a decision to that decision, with `Origin: <scope>.adr-<n>` in its header.
A reader can then tell broken code from a retired rule. If you leave the origin out, a later reader deletes a guard that a decision still needs. Following this costs nothing.

KEEP_LEVELS_FLAT — Keep every level and examples directory one level deep, naming each file for its subject.
`ls dev/reqs/unit` then lists what is covered, and moving a module between app folders does not move its spec. If you mirror `chrome-extension/` inside `dev/reqs/`, two trees must be kept in step, and a source move looks like a coverage change. The cost is a qualified name when two subjects share a base name.

NAME_LEVEL_IN_SUFFIX — Name the level in every spec's suffix: `.spec.js` for unit, then `.integration.spec.js`, `.e2e.spec.js`, and `.cross.spec.js`.
The runners collect files by this suffix. If the infix disagrees with the directory, the file is collected by the wrong runner or by none. The cost is renaming the file when its level changes.

KEEP_LEVEL_IN_ONE_RUNNER — Keep each level in exactly one runner's file set: Vitest for unit, integration and cross, Playwright for e2e, and `node:test` for browser.
Each runner hosts one environment. If `dev/vitest.config.js` collects `dev/reqs/e2e/` or `dev/reqs/browser/`, `npm test` runs a file it cannot host and fails for reasons unrelated to the extension. The cost is three commands to run every level.

WRITE_RELATIVE_SPEC_IMPORTS — Write app imports as relative paths ending in `.js`, such as `'../../chrome-extension/shared/ai/providers.js'`.
Every level directory sits two folders below the repo root, so the prefix is always `../../`. If you use the `@app` or `@constraints` aliases, the import resolves only under Vitest and hides a path the extension itself cannot load. The cost is longer import lines.

WRITE_TITLES_AS_GHERKIN — Write the outer `describe` as `Subject: Given …`, each nested `describe` as `Subject: When …`, and each case as `Subject: Then …`.
`dev/reqs/rules/spec-titles.rules.js` fails the lint on any other shape, on a subject that differs from the file's base name, and on a repeated title. If you write titles another way, the lint fails before review. Following this costs nothing.

PUT_STATE_IN_GIVEN — Put what is already true in `Given`, the action in `When`, and what must hold in `Then`.
The lint checks the keywords, not their meaning. If you split one sentence across the three, the keywords only decorate it, and the reader still has to open the body. The cost is rewording titles that read naturally as one sentence.

STATE_OUTCOME_AFTER_THEN — State after `Then` the rule the case enforces, not the call it makes.
"Then it escapes a template name rather than rendering it as markup" survives a refactor. If you write "Then it calls sanitizeText", renaming the function makes the title wrong. The cost is naming the rule before naming the case.

PAIR_LEVEL_WITH_EXAMPLES — Pair each spec with `dev/reqs/<level>-examples/<subject>.examples.js`, matching the spec's base name.
`unit-examples/foo.examples.js` backs `unit/foo.spec.js`, so the pair is found by swapping the suffix. If you put examples elsewhere, a reader cannot tell which spec uses them. The cost is a second directory per level.

EXPORT_EXAMPLES_AS_CONSTANTS — Export each example as a named constant that describes its case, such as `templateAtTheLimit`.
The name tells the reader the scenario before they read its fields. If you put examples in an anonymous array, each case refers to "the third one", and its intent lives only in the title. The cost is a name for every example.

KEEP_EXAMPLES_TO_DATA — Keep an examples file to data, importing boundary fields from `chrome-extension/constraints/`.
Descriptive values, such as a display name or a sample sentence, stay literal. If you put logic or a retyped boundary in an examples file, a requirement hides in a fixture, and a boundary change misses it. The cost is an import for each boundary field.

NAME_EXAMPLE_FOR_DOMAIN — Name an example for what it is in the domain, not for the case that first used it.
`emailTemplate` serves any case that needs one. If you write `templateForSearchTest`, the second user renames it or, more often, copies it. The cost is finding a domain name.

# Output Shape

NAME_FILE_BY_LEVEL — Name each file for the level that holds it, as below.
The runners and the lint rules find files by these names. If you invent another suffix, the file is collected by no runner and checked by no rule.

```text
unit          dev/reqs/unit/<module>.spec.js                     one module, collaborators doubled
integration   dev/reqs/integration/<module>.integration.spec.js  two or more modules, platform doubled
e2e           dev/reqs/e2e/<flow>.e2e.spec.js                    the shipped UI in a real Chrome
cross         dev/reqs/cross/<concern>.cross.spec.js             a property every module must hold
browser       dev/reqs/browser/<flow>.smoke.js                   the install in a real Chrome
examples      dev/reqs/<level>-examples/<subject>.examples.js
support       dev/reqs/support/<subject>.{mock,setup,driver,selectors,commands,localization}.js
lint rules    dev/reqs/rules/<concern>.rules.js and dev/reqs/rules/<module>.boundary.js
decisions     dev/reqs/adr/<scope>/<scope>.adr.md and <scope>.wip.md
```

# Validation

PICK_CHECK — Confirm each spec's level matches which modules it keeps real.
NAME_LEVEL_IN_SUFFIX_CHECK — Verify every file under `dev/reqs/` has a name from `NAME_FILE_BY_LEVEL`, its infix agrees with its directory, and no `.test.js` exists.
KEEP_LEVEL_IN_ONE_RUNNER_CHECK — Run `npx vitest list --filesOnly` and `npx playwright test --list`, and confirm every spec appears in exactly one of them.
WRITE_TITLES_AS_GHERKIN_CHECK — Run `npx eslint "dev/reqs/**/*.js"` and confirm it reports no title problem.
IMPORT_SUBJECT_FOR_REAL_CHECK — Confirm the module named by the file name is imported for real and no mock replaces it.
END_CASE_WITH_ASSERTION_CHECK — Confirm every case contains an `expect` or `assert` about the subject.
RETYPED_BOUNDARY_CHECK — Search each spec and examples file for numbers a constraint variable already states, and confirm none appears.
BREAK_CHECK — Confirm each new case was seen failing against a deliberate break before it was trusted.
