---
paths:
  - 'dev/reqs/adr/*/*.adr.md'
  - 'dev/reqs/adr/*/*.wip.md'
---

# Intent

Produce decision-log entries that record why the system is shaped as it is, one pivot per entry, in the scope that fully contains it.
When entries conflict, choose fewer entries and the reading that leaves accepted history unchanged.

# Steps

FLOW: SCOPE → NUMBER → DRAFT → [PROMOTE]

SCOPE — Scope the decision to the smallest unit that fully contains the decision: one module, one feature, or one cross-cutting concern.
Done when the entry has a file `dev/reqs/adr/<scope>/<scope>.adr.md`, or `.wip.md` for intent not yet built. If you file a system-wide decision under one module, or a local one in a system file, the next reader looks in the wrong place.

NUMBER — Number the entry with the next free id, `<scope>.adr-<n>`, or extend its parent's id, such as `extension.adr-9.1`.
Done when the id appears nowhere else in `dev/reqs/adr/`. If you reuse or renumber an id, every spec header and commit that cites it points at the wrong decision.

DRAFT — Draft the entry in the shape below, with status `proposed`.
Done when the entry has at least `status`, `date`, `context`, `decision`, `consequences`, and `links`. If you wait for every field before writing, real pivots ship unrecorded, which is why this log once sat empty.

PROMOTE — Promote a built WIP entry into the scope's `.adr.md` under a new `adr` id that links the `wip` id.
Then delete it from the WIP file.
Done when the entry exists in the `.adr.md` only. If you keep both copies, they drift, and readers cite the provisional one.

# Reasoning Principles

RECORD_ONLY_PIVOTS — Record a decision only when it changes a module boundary, a module's job, a contract between modules, a cross-cutting target, or the technology used.
Pivots create, split, merge, or delete a module, change an API, schema, or event, or set a performance or security target. If you record an internal implementation choice, the log fills with entries that bury the decisions that matter. The cost is leaving useful local notes to code comments.

KEEP_ENTRY_IF_COSTLY_TO_MISS — Keep an entry only when missing it would cost the next person real time or cause a defect.
The entry must also say something the code does not make plain.
If you keep an entry that the code already makes plain, nobody rereads the log. The cost is judging each candidate on all three counts.

STATE_WHY_NOT_HOW — State the problem, the choice, and the reason for it, and leave the implementation steps to the code and its commit.
If you narrate the implementation, the entry is out of date as soon as the code changes. The cost is a shorter entry that a newcomer must pair with the code.

LIST_REJECTED_ALTERNATIVES — List the alternatives considered in `decision`, each with the reason it lost.
A later reader then sees the options were weighed. If you omit them, someone proposes a rejected option again, and the team repeats the debate. The cost is a sentence per alternative.

WRITE_ONE_CONCERN_PER_ENTRY — Write one concern and one change per entry, splitting a decision with several consequences into child entries.
If one entry holds several decisions, superseding one part disturbs the others filed with it. The cost is more ids.

REJECT_ACCIDENTAL_COMPLEXITY — Reject a proposed entry that adds hidden coupling, implicit or random behaviour, lock-in, or a design that cannot be tested, unless the domain requires it.
If you accept it, accidental complexity enters the system as a recorded decision that others then defend. The cost is redesigning the proposal.

SUPERSEDE_ACCEPTED_ENTRIES — Supersede an `accepted` entry with a new entry that marks it `superseded` and links it, rather than editing it.
The log is the history of why the system looks as it does. If you edit an accepted entry in place, that history is lost. A rename of a cited tag or path may be updated in place, since it changes no decision. The cost is more entries over time.

TREAT_WIP_AS_PROVISIONAL — Treat a WIP entry as provisional, citing only an `adr` id as a settled decision.
A WIP entry states current intent for something not yet built, and may be rewritten or dropped freely. If you cite a `wip` id as a commitment, readers trust a plan nobody agreed to. The cost is promoting before citing.

DELETE_ABANDONED_WIP — Delete an abandoned WIP entry, and delete the WIP file once every entry is promoted or dropped.
If a stale plan stays, it reads as pending work. Following this costs nothing.

LINK_BY_FULL_ID — Link entries by full id, such as `storage.adr-2`, in chains that never return to their start.
If links cycle, no entry reads as current. The cost is checking the chain when adding a link.

NAME_CONSTRAINTS_NOT_VALUES — Name constraint variables in an entry, rather than their values.
If you write the number, the entry is stale as soon as the boundary changes. The cost is a reader opening the constraints file to see the value.

# Output Shape

SHAPE_ENTRY_AS_BELOW — Shape every `accepted` entry with all the fields below, in this order.
A `proposed` entry needs only `status`, `date`, `context`, `decision`, `consequences`, and `links`. If an accepted entry lacks a field, a reader cannot tell which specs or rules it changed.

```markdown
## checkout.adr-1.1 — Short name of one decision

- **status:** proposed | accepted | rejected | deprecated | superseded
- **date:** YYYY-MM-DD
- **context:** the problem · constraints · what it affects
- **decision:** the choice · alternatives considered and why each lost
- **consequences:** good outcomes · bad outcomes · risks · mitigations
- **constraints:** variables this decision governs, with their `chrome-extension/constraints/<subject>.constraints.js` file, or none
- **rules:** `dev/reqs/rules/*.rules.js` or `*.boundary.js` files it adds or changes, or none
- **spec_changes:** domain · architecture · workflows · functional · implementation
- **specs_affected:** unit · integration · e2e · cross, naming the files
- **links:** parent, child, superseded, upstream, and downstream ids, or none
```

KEEP_ONLY_LOG_FILES — Keep only `<scope>/<scope>.adr.md` and `<scope>/<scope>.wip.md` under `dev/reqs/adr/`, with `<scope>` in kebab-case.
If a `README.md` or `notes.md` appears, the log splits, and no file reads as the one to trust.

# Validation

NUMBER_CHECK — Search `dev/reqs/adr/` for each new id, and confirm it appears once as a heading.
SHAPE_ENTRY_AS_BELOW_CHECK — Confirm every `accepted` entry has all ten fields, and every `proposed` entry has at least the six draft fields.
LIST_REJECTED_ALTERNATIVES_CHECK — Confirm every `decision` field names at least one rejected alternative with its reason.
RECORD_ONLY_PIVOTS_CHECK — Confirm each new entry changes a boundary, a module's job, a contract, a cross-cutting target, or a technology.
KEEP_ONLY_LOG_FILES_CHECK — List `dev/reqs/adr/`, and confirm every file is `<scope>/<scope>.adr.md` or `<scope>/<scope>.wip.md`.
PROMOTE_CHECK — Confirm no id appears in both a `.wip.md` and an `.adr.md` file.
LINK_BY_FULL_ID_CHECK — Follow `links` from each new entry, and confirm the chain ends without returning to it.
