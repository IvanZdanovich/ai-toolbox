---
name: javascript-memory-leak-debugging
description: Use when a user reports high memory use or out-of-memory errors in a JavaScript or Node.js application, or wants to capture, compare, or inspect heap snapshots with the Chrome DevTools MCP memory tools. Not for general Node.js speed; use nodejs-performance-optimization.
---

# Intent

Produce leak findings that each trace a class that grew and stayed high to the application code holding it.
When entries conflict or none applies, choose what the heap tools can prove over what the code suggests.

# Steps

FLOW: CONFIRM → CAPTURE → COMPARE → TRACE → FIX ↺ CAPTURE → RELEASE → VALIDATE

CONFIRM — Confirm the compare and detail tools answer, and whether the leak sits in the browser page or the Node process.
Done when the tools answer and one side is chosen, reading the MCP config for `--memoryDebugging` if they do not. If you skip this, snapshots pile up on the side that is not leaking.

CAPTURE — Capture baseline, target, and final snapshots with `take_heapsnapshot` around the suspect interaction, driven by `click` and `navigate_page` under a `pageId`.
Done when target follows 10 repeats of the interaction and final follows a revert to the starting state. One pass hides a small leak in allocation noise, and without the revert normal growth reads as a leak.

COMPARE — Compare with `get_heapsnapshot_summary` on each snapshot, then `compare_heapsnapshots` with no `classIndex`, then a class diff only where growth showed.
Done when the classes that grew from baseline to target and stayed high in final are listed. If you diff by class first, the comparison covers idle classes at length.

TRACE — Trace why each grown class lives with `get_heapsnapshot_retainers`, `get_heapsnapshot_retaining_paths`, and `get_heapsnapshot_dominators`.
Done when each class has a retaining path into application code and a category from `DRAW_CATEGORY_FROM_FILTERS`, checked on one `nodeId` with `get_heapsnapshot_object_details`. Without it the report names a class but not a cause.

FIX — Fix the application code the retaining path points at, using the patterns in `references/common-leaks.md`.
Done when the change is made, returning to CAPTURE until final shows no growth. If you blame the framework or the tool, the fix lands away from the code holding the reference.

RELEASE — Release every loaded snapshot with `close_heapsnapshot`.
Done when no snapshot stays loaded. If you keep it open, the MCP server keeps the memory the session was there to measure.

VALIDATE — Validate the findings by running every check in `# Validation`, fixing each failure, and running them again until all pass.
Done when one full run passes every check.

# Reasoning Principles

READ_HEAP_ONLY_THROUGH_TOOLS — Read a snapshot only through the MCP heap query tools rather than opening a `.heapsnapshot` file.
`get_heapsnapshot_summary`, `get_heapsnapshot_class_nodes`, `get_heapsnapshot_details`, `get_heapsnapshot_edges`, and `get_heapsnapshot_duplicate_strings` answer the questions. If you open one raw file, it fills the context window and leaves no room for the analysis. The cost is that a question the tools cannot ask stays unanswered.

LOOK_AT_FIVE_SHAPES_FIRST — Look first at detached DOM nodes, closures, globals, listeners never removed, and caches with no bound.
These five shapes cover almost every leak. If you start from the whole heap, you spend the budget before reaching them. The cost is that a rarer kind of leak is found late.

ASK_BEFORE_NULLING_DOM_NODES — Ask the user before nulling a detached DOM node.
A deliberate cache looks exactly like a leak from the heap. If you delete it, you break behaviour nobody reported. The cost is a pause in the work while the user answers.

# Output Shape

SAY_WHAT_SEPARATES_SNAPSHOTS — Say which interaction separates baseline from target, and target from final.
If you leave the captures unlabelled, a later reader cannot tell which capture to trust.

DRAW_CATEGORY_FROM_FILTERS — Draw the category from `objectsRetainedByDetachedDomNodes`, `objectsRetainedByEventHandlers`, `objectsRetainedByContexts`, or `objectsRetainedByConsole`.
These are the filters the tools accept. If you use any other name, it cannot be checked against the heap.

REPORT_CLASS_PATH_AND_FIX — Report each leak as `<class> | <retaining path> | <file and symbol to change>`.
This shape puts the place to change next to the class. If you report in any other shape, a growing class count arrives with nowhere to act on it.

SEND_FIX_PATTERNS_TO_REFERENCE — Send fix patterns to `references/common-leaks.md` rather than restating them inline.
If you restate them, the same examples drift between two files.

QUOTE_COUNTS_NOT_DUMPS — Quote the counts, sizes, and paths the tools return rather than pasting snapshot contents.
If you paste it, the answer runs longer than the investigation that produced it. The cost is that the reader must rerun the tool to see more.

# Validation

FLAG_CHECK — Confirm the memory tools answered before any snapshot was taken.
AMPLIFY_CHECK — Verify the suspect interaction ran 10 times and that a final snapshot followed a revert to the starting state.
GROWTH_CHECK — Confirm every class named in a finding grew between baseline and target and stayed high in final.
RETAINER_CHECK — Verify each finding names a retaining path reaching application code, not only a class name.
CACHE_CHECK — Confirm the user was asked before any detached DOM node was proposed for nulling.
RELEASE_CHECK — Verify `close_heapsnapshot` ran for every snapshot the session loaded.
