---
paths:
  - 'dev/reqs/support/*.js'
---

# Intent

Produce support files that serve specs (doubles, harnesses, drivers, and e2e addresses, deeds, and copy) without stating a requirement themselves.
When entries conflict, choose the reading that keeps requirements in specs and scaffolding here.

# Reasoning Principles

KEEP_ASSERTIONS_OUT_OF_SUPPORT — Keep every assertion, every `it` or `test` case, and every boundary number out of a support file.
Support files are scaffolding, and the gate counts only specs as coverage. If a requirement sits here, nobody looks for it, and the gate cannot tell coverage from setup. Import a boundary from `chrome-extension/constraints/` when a double needs one. Following this costs nothing.

MOVE_HERE_ON_SECOND_USE — Move a double or harness here when a second spec needs it, and leave a single-use one beside its spec.
`chrome-api.mock.js` serves ten suites across two levels. If you move a double here for its first consumer, shared scaffolding piles up for consumers that never arrive. If you copy it into a second spec instead, the copies drift. The cost is one move when the second consumer appears.

EXPOSE_PLAIN_FUNCTIONS — Expose a shared double's methods as plain functions and its events as `_trigger(...)` and `_listeners`.
A spec that asserts on calls wraps a method itself with `vi.spyOn(chromeMock.<area>, '<method>')`. If a shared double ships its own spies, each suite inherits the call history of the one before it. A factory that builds a fresh double per call, such as `installChromeModel()`, may use `vi.fn`. The cost is a `vi.spyOn` line in each spec that asserts on calls.

NAME_FILE_BY_SUBJECT_AND_KIND — Name each file for what it doubles or drives, ending in `.mock.js`, `.setup.js`, `.driver.js`, `.selectors.js`, `.commands.js`, or `.localization.js`.
`chrome-api.mock.js` says both the subject and the kind. If you name a file by role, such as `helpers.js`, or add a `utils/` folder, the directory fills with unrelated code, as `dev/reqs/mocks/` once did. The cost is a rename when a file's role changes.

KEEP_SPEC_SUFFIX_OUT — Keep `.spec.js` out of `dev/reqs/support/`.
The runners collect `.spec.js` from the four spec levels. If a support file carries the suffix, a runner treats scaffolding as a suite, or the gate counts it as coverage. Following this costs nothing.

RETURN_SETTLED_UI_FROM_COMMANDS — Return from an e2e command only after the UI has settled, with the value the case asserts on.
A settled UI means the section is active, the card is rendered, or the run has finished. If a command returns as soon as it clicks, every case adds its own waiting, and the suite flakes one case at a time. The cost is a wait condition in each command.

# Validation

SUPPORT_ASSERTIONS_CHECK — Search `dev/reqs/support/` for `expect(`, `assert`, `it(`, and `test(`, and confirm none appears.
SUPPORT_NAMES_CHECK — List `dev/reqs/support/`, and confirm every file ends in one of the six suffixes and no folder sits inside it.
MOVE_HERE_ON_SECOND_USE_CHECK — Confirm each file is imported by at least two specs, except e2e files while `dev/reqs/e2e/` holds one flow.
EXPOSE_PLAIN_FUNCTIONS_CHECK — Search shared doubles for `vi.fn(` outside a per-call factory, and confirm none appears.
