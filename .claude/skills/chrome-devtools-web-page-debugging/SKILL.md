---
name: chrome-devtools-web-page-debugging
description: Use when debugging a web page, automating browser interactions, analyzing performance, or inspecting network requests through the Chrome DevTools MCP server. Not for `--slim` mode, shell scripts, or a server that will not connect; use chrome-devtools-cli-scripting or chrome-devtools-connection-debugging.
---

# Intent

Produce observations about a live page, each traced to the tool call and the page that produced it.
When entries conflict or none applies, choose the call that costs the least context and is scoped to one page.

# Steps

FLOW: OPEN → [WAIT] → SNAPSHOT → ACT ↺ SNAPSHOT → [EXTEND] → EXTRACT → VALIDATE

OPEN — Open the page with `navigate_page` or `new_page` and keep the `pageId` it returns for every later call.
Done when a `pageId` is in hand. Without it, later calls land on whichever page the browser focuses.

WAIT — Wait with `wait_for` on content that proves the page is ready, whenever that content is known.
Done when that content is present. If you take the snapshot earlier, the page is still half-loaded.

SNAPSHOT — Snapshot the page with `take_snapshot` and its `pageId` to collect element `uid`s.
Done when every element the next action touches has a `uid`. Without one, `click` and `fill` have no handle to aim at.

ACT — Act with `click` and `fill` on `uid`s from that snapshot, passing `includeSnapshot: false` unless fresh page state is needed.
Done when each action ran against a live `uid`, returning to SNAPSHOT when one misses. If you leave it on, every action brings a full snapshot back.

EXTEND — Extend into an extension by installing it with `install_extension`, reading its id from `list_extensions`, and opening it with `trigger_extension_action`.
Done when the extension surface is open and its worker and a page it modifies are checked. If you check before the install, the tools report on an extension that is not there.

EXTRACT — Extract what the snapshot does not carry with `evaluate_script`.
Done when every value the task needs is captured, with large output in `filePath` and lists narrowed by `pageIdx`, `pageSize`, and `types`. If you read the values before the actions, they describe the earlier page.

VALIDATE — Validate the session by running every check in `# Validation`, fixing each failure, and running them again until all pass.
Done when one full run passes every check.

# Reasoning Principles

LET_FIRST_CALL_START_BROWSER — Let the first tool call start the browser on its persistent profile.
The server's settings are the arguments that `npx chrome-devtools-mcp@latest --help` lists. If you start Chrome by hand, it runs on a profile the server does not drive. The cost is that the profile is the server's own, without the user's logins.

REQUIRE_FLAGS_FOR_GATED_TOOLS — Require `--categoryExtensions` for extension tools and `--memoryDebugging` for memory tools, asking the user to add an absent flag.
Without the flag the tool is not registered. If you build a plan on that tool, you assume a capability the session does not have. The cost is a stop while the user edits the config and restarts.

PASS_PAGE_ID_EVERYWHERE — Pass a `pageId` from `list_pages` or `new_page` to every page-scoped tool.
If you leave it out, the call lands on whichever page the browser happens to focus. The cost is one `list_pages` call before the first page tool.

PASS_WORKER_ID_FOR_WORKERS — Pass `serviceWorkerId` rather than `pageId` to `evaluate_script` when reading an extension worker.
If you pass a page id instead, the read returns state from a context that does not hold it, and the absence reads as a bug in the extension.

READ_STRUCTURE_FROM_SNAPSHOT — Read structure from `take_snapshot`, reaching for `take_screenshot` only when the user needs to see the page.
A snapshot is text, which answers a structure question with far less context than an image. If you take a screenshot for it, you spend that extra context. The cost is that a snapshot shows no color, spacing, or overlap, so a visual bug still needs the screenshot.

HOLD_ORDER_WHEN_BATCHING — Hold the Steps order even when calls are batched.
If you batch the calls out of order, the snapshot races the navigation and describes the previous page. The cost is fewer calls per batch, and so more turns.

SEND_USER_TO_DEVTOOLS_DOCS — Send the user to `developer.chrome.com/docs/devtools` when the MCP server cannot answer.
For a launch failure, send them to the `chrome-devtools-mcp` troubleshooting doc instead.

# Output Shape

WRITE_LARGE_OUTPUT_TO_FILE — Write screenshots, snapshots, and traces to `filePath` rather than into the reply.
A file keeps large output out of the reply. If you inline one trace, it fills the answer it was meant to support. The cost is a file to read back and later delete.

REPORT_MISSING_FLAG_AS_ARGUMENT — Report a missing flag as the exact server argument to add, plus a restart of the MCP server or client.
The new argument takes effect only after a restart. If you leave out the restart, the user edits config, sees the tools still missing, and concludes the advice was wrong.

NAME_TOOL_BEHIND_OBSERVATION — Name the tool and `pageId` behind each reported observation.
A named source lets anyone re-check the claim. If you leave out the source, nobody can re-check a claim about the page. The cost is a longer report.

# Validation

FLAG_CHECK — Confirm every extension or memory tool used was available, and that a missing one was reported as a config change rather than worked around.
PAGE_ID_CHECK — Verify each page-scoped call carried a `pageId`, and that each worker call carried a `serviceWorkerId` instead.
ORDER_CHECK — Confirm navigation, waiting, snapshotting, and interaction ran in that order for every page touched.
UID_CHECK — Verify each `uid` used came from the most recent snapshot of that page.
OUTPUT_SIZE_CHECK — Confirm screenshots, traces, and long lists went to `filePath` or were paginated.
