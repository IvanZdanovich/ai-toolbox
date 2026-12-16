---
paths:
  - 'dev/reqs/cross/*.cross.spec.js'
---

# Intent

Produce one cross check per requirement that must hold across many modules, finding its own targets so a new module cannot escape it.
When entries conflict, choose the reading that fails loudly over the one that stays green on nothing.

# Reasoning Principles

CHECK_PROPERTY_OF_MANY — Check a requirement that holds across many modules, such as a version three files share, not a behaviour one module performs.
A cross check never mirrors the app tree and never names a module in its path. If you check one module's behaviour here, the file drifts into a unit spec with a wide import list. The cost is a separate unit spec for that behaviour.

DECLARE_REQUIREMENT_ONCE — Declare the requirement once: one variable in `chrome-extension/constraints/<concern>.constraints.js` and one check in `dev/reqs/cross/<concern>.cross.spec.js`.
One owner keeps the requirement in one place. If you copy it into module specs, the copies diverge, and a module added later escapes it. The cost is that a module's own spec does not show the requirement.

FIND_TARGETS_BY_SELECTOR — Find the check's targets at run time with a stated selector, such as a glob, a name pattern, or a manifest field.
A selector picks up a new module without anyone editing the check. If you list targets by hand, a new module is missed, and a path typo makes the check pass on nothing. The cost is writing and naming the selector.

FAIL_ON_EMPTY_SELECTION — Fail the check when the selector matches fewer targets than the expected minimum.
`expect(MANIFESTS.length).toBeGreaterThanOrEqual(2)` fails when a manifest moves. If you skip this, a stale selector matches nothing, and every per-target case vanishes while the run stays green. The cost is updating the minimum when targets are removed on purpose.

GUARD_UNIMPORTABLE_COPIES — Guard every copy of a constraint that its consumer cannot import, such as values in `package.json` or `manifest.json`.
JSON files cannot import JavaScript, so their copies agree with the constraint only by luck. If you leave a copy unguarded, a release ships with a version or host list that disagrees with the code. `version.cross.spec.js` and `host-permissions.cross.spec.js` show the pattern. The cost is one check per copied value.

READ_TARGETS_AS_FILES — Read targets with `fs` and parse them, rather than importing them.
The copies a cross check guards are `.json`, `.html`, `.css`, and `.md` as often as `.js`. If you rely on `import`, the check sees only files an ES import can load. The cost is parsing each format.

REPORT_EACH_TARGET — Report one case per resolved target with `it.each`, naming the target in the case title.
A failure then names the offending file. If you assert over all targets in one case, a failure names only the requirement, and someone must hunt for the file. The cost is a longer run report.

NAME_SELECTOR_IN_GIVEN — Name the selector in the `Given`, with the concern as the title subject.
`Version: Given the files matched by the selector "JSON manifests declaring a version field"` says over what set the check ran. If you omit the selector, a failure says a requirement broke without saying where it looked. The cost is a long `Given`.

RECORD_EXEMPTION_AS_CONSTANT — Record an exemption as a named entry in the concern's constraints file, citing the decision-log entry that granted it.
A reader of the requirement then sees every exception. If you exempt a target with `it.skip` or an inline condition, the exemption is invisible to anyone reading the requirement. The cost is a decision-log entry for each exemption.

# Validation

DECLARE_REQUIREMENT_ONCE_CHECK — Confirm one constraint variable and one cross check exist per requirement, and no module spec restates it.
FAIL_ON_EMPTY_SELECTION_CHECK — Change the selector to match nothing, and confirm the check fails.
REPORT_EACH_TARGET_CHECK — Break one target, and confirm the failing case names that target's file.
FIND_TARGETS_BY_SELECTOR_CHECK — Add a file the selector should match, and confirm the check covers it without being edited.
