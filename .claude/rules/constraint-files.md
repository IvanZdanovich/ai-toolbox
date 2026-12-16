---
paths:
  - 'chrome-extension/constraints/*.constraints.js'
  - 'dev/constraints/*.constraints.js'
---

# Intent

Produce constraint files that declare each shared boundary once, as a named export the app, the specs, and the lint rules all import.
When entries conflict, choose the reading that keeps one owner per boundary and fewer variables overall.

# Reasoning Principles

KEEP_TREE_INSIDE_EXTENSION — Keep `constraints/` under `chrome-extension/`, and leave it there when it looks misplaced.
Chrome packages only `chrome-extension/`, and the app imports these files at run time. If you move the tree to the repo root, it still resolves under Vitest, but the shipped extension fails to load. This placement is a settled decision. Following this costs nothing.

PUT_LINT_ONLY_IN_DEV — Put a boundary that only lint rules and specs read in `dev/constraints/`, not `chrome-extension/constraints/`.
Everything under `chrome-extension/` ships to users. If you leave a lint-only file there, every install carries code the app never runs. The cost is checking who imports a file before choosing its folder.

EXPORT_BOUNDARY_AS_CONSTANT — Export each boundary as a named constant, such as `export const MAX_TEMPLATES = 50;`.
Every consumer can then import it. If you state a limit in a comment or repeat a literal at each use, nothing can import it, and every copy drifts alone. The cost is an import at each consumer.

PROMOTE_SHARED_VALUES_ONLY — Promote a value here only when something outside its declaration must agree with it.
That means the app and a spec, two modules, or a rule and its threshold.
A single-use value, or a descriptive one such as a label, a sample sentence, or a colour, stays where it is used. If you promote every literal, the tree fills with indirection nobody needed. The cost is judging each value by who else reads it.

IMPORT_EXISTING_CONSTANT — Import the variable that already states a boundary, rather than declaring a second one.
One boundary has one name. If you add a second variable for it, the two drift, and no reader can tell which is real. The cost is searching this folder before adding a constant.

CHECK_EVERY_CONSUMER_CAN_IMPORT — Check that each consumer imports the variable, guarding any copy that cannot with a `dev/reqs/cross/` check.
`package.json` and `manifest.json` cannot import JavaScript, so their copies need a cross check. If a copy has no guard, it agrees with the constraint only by luck. The cost is one cross check per unimportable copy.

KEEP_ONE_FILE_PER_OWNER — Keep one file per owning subject, such as `template`, `storage`, or `agent`, and split any `limits` or `config` grab-bag by owner.
A consumer that needs several boundaries composes them behind a re-export that declares nothing, as `shared/constants.js` does for `LIMITS`. If you collect unrelated boundaries in one file, no subject owns any of them. The cost is more files.

KEEP_DATA_OUT_OF_CONSTRAINTS — Keep example data and assertions out of a constraints file.
The app imports these files at run time. If a constraints file holds fixtures, the shipped extension carries spec data, and a boundary change drags that data with it. Following this costs nothing.

# Output Shape

NAME_FILE_BY_SUBJECT — Name every file `<subject>.constraints.js`, directly inside `chrome-extension/constraints/` or `dev/constraints/`, with no folders and no `index.js`.
The lint configs and the rule's glob find these files by that suffix. If you add a folder or a barrel file, the glob stops matching, and a reader cannot tell a constraints file from a module.

# Validation

NAME_FILE_BY_SUBJECT_CHECK — List both constraints folders, and confirm every file matches `<subject>.constraints.js` and no folder or `index.js` exists.
BOUNDARY_EXPORT_CHECK — Confirm every boundary in the folder is a named `export const`, and no limit appears only in a comment.
PUT_LINT_ONLY_IN_DEV_CHECK — Confirm every file in `chrome-extension/constraints/` is imported by at least one file under `chrome-extension/`, outside `constraints/`.
IMPORT_EXISTING_CONSTANT_CHECK — Confirm no two variables state the same boundary.
CONSUMER_IMPORT_CHECK — Confirm each variable is imported by every consumer that must agree with it, or a `dev/reqs/cross/` check guards the copy.
