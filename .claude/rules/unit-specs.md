---
paths:
  - 'dev/reqs/unit/*.spec.js'
  - 'dev/reqs/unit-examples/*.examples.js'
---

# Intent

Produce unit specs that run one source item with every collaborator doubled, so a failure points at one module.
When entries conflict, choose the reading that keeps the spec faster and narrower.

# Reasoning Principles

DOUBLE_EVERY_COLLABORATOR — Double every collaborator of the source item, and send a case that needs two real modules to `dev/reqs/integration/`.
The unit level stays fast, and its failures name one module. If you let a second real module in, the two levels converge, the suite slows to integration speed, and a failure stops pointing anywhere. The cost is a double for each collaborator.

REACH_PRIVATE_THROUGH_PUBLIC — Reach a private helper through the public entry that uses it, not by importing the helper's file.
Consumers see only the public entry. If you import an internal file, the suite pins an internal shape, and every refactor breaks specs that no consumer would notice. The cost is setting up the public call. A helper that is itself the spec's named subject is imported directly.

COVER_BRANCHES_HERE — Cover every conditional, guard, default, and throw of the item at the unit level.
Only the unit level reaches every branch cheaply. If you leave a branch to integration or e2e, it goes untested, because reaching it there needs setup that multiplies. The cost is more cases in the unit file.

PASS_CLOCK_AND_NETWORK_IN — Pass the clock, randomness, network, and file system in from the spec, through doubles or `vi.useFakeTimers()`.
A real clock or network makes the case depend on the machine. If you use the real ones, the suite flakes, and its failures stop being about the module. The cost is a fake for each one. A case that needs the real ones belongs at integration or e2e.

NAME_DIRECTORY_MODULE_BY_FOLDER — Name the spec for a directory module after its folder, not `index`.
`shared/components/editor-tab/index.js` is covered by `dev/reqs/unit/editor-tab.spec.js`. If you name it `index.spec.js`, a second directory module cannot get a spec of its own. Following this costs nothing.

QUALIFY_CLASHING_NAMES — Qualify a spec's name with its parent folder when two source files share a base name.
`shared/components/toast.js` and a later `content/toast.js` become `toast.spec.js` and `content-toast.spec.js`. If you reuse the name, the flat folder holds only one of the two specs. The cost is a longer name for the second file. The title's subject follows the file name.

PUT_SHARED_DOUBLE_IN_SUPPORT — Put a collaborator's double in `dev/reqs/support/` when a second spec needs it, and keep a single-use stub inline.
The support rule owns where a shared double lives and how it is named. If you copy a double into a second spec, the two copies drift. Following this costs nothing until the second consumer arrives.

SPLIT_TEST_DATA_BY_SUBJECT — Split test data by subject, giving a new subject its own `<subject>.examples.js` with named exports, rather than a new key in `test-data.examples.js`.
`test-data.examples.js` already serves four subjects behind one `fixtures` object, the one exception to named examples. If you add a fifth key, a file that is already too costly to split grows further. The cost is a new file per subject.

# Validation

DOUBLE_EVERY_COLLABORATOR_CHECK — Confirm the only real app import is the item the spec is named after.
COVER_BRANCHES_HERE_CHECK — Run `npx vitest run --coverage <spec>` and confirm the item's branch coverage reaches every conditional.
QUALIFY_CLASHING_NAMES_CHECK — Confirm no two source items covered here would share a spec file name.
SPLIT_TEST_DATA_BY_SUBJECT_CHECK — Confirm no new top-level key was added to `fixtures` in `test-data.examples.js`.
