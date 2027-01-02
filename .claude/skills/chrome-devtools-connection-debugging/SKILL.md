---
name: chrome-devtools-connection-debugging
description: Use when `list_pages`, `new_page`, or `navigate_page` fails, or the Chrome DevTools MCP server will not start, and the setup must be diagnosed from its configuration, errors, and logs. Not for debugging the page itself; use chrome-devtools-web-page-debugging.
---

# Intent

Produce a working Chrome DevTools MCP connection through one proven configuration change at a time.
When entries conflict or none applies, choose the cause the error text supports over the one that is easiest to fix.

# Steps

FLOW: READ → TRIAGE → [DIAGNOSE] → (RECONNECT | CONFIGURE) → RETEST ↺ TRIAGE → VALIDATE

READ — Read the MCP config file before asking the user anything.
Done when wrong arguments, missing environment variables, and misplaced `--autoConnect` are named, or no file exists and the user is asked. Look in `.mcp.json`, `gemini-extension.json`, `.claude/settings.json`, `.vscode/launch.json`, and `.gemini/settings.json`. If you ask the user first, they retype what is on disk, typos included.

TRIAGE — Triage the error text against the causes in `# Reasoning Principles` and the troubleshooting doc.
Done when one cause is named with the evidence for it. `Target closed`, `Network.enable timed out`, a closed socket, and `ERR_MODULE_NOT_FOUND` each have a recorded cause in the doc. If you skip this, a documented symptom is investigated from scratch.

DIAGNOSE — Diagnose an error no cause matches with `npx chrome-devtools-mcp@latest --help`, then `DEBUG=* npx chrome-devtools-mcp@latest --logFile=/tmp/cdm-test.log`.
Done when the log names a cause, or the error goes to the issue tracker. If you change the configuration before this, the change guesses at a fault nobody has seen.

RECONNECT — Reconnect after the port error by having the user enable remote debugging at `chrome://inspect/#remote-debugging` in a running Chrome 144 or newer.
Done when the user confirms the named Chrome build runs with debugging on. A config change made here instead leaves the real cause in place.

CONFIGURE — Configure one change for the user's OS and client, adding `--logFile <absolute path>` for debug logs.
Done when one complete server block is written and its restart is stated. On Codex for Windows, also raise `startup_timeout_ms` to 20000.

RETEST — Retest with `list_pages` alone after each change.
Done when `list_pages` answers, or its new error goes back to TRIAGE. If you retest with the original complex call, a later failure hides whether the connection recovered.

VALIDATE — Validate the fix by running every check in `# Validation`, fixing each failure, and running them again until all pass.
Done when one full run passes every check.

# Reasoning Principles

DEVTOOLSACTIVEPORT_ERROR_MEANS_AUTOCONNECT_PRECONDITION — `Could not find DevToolsActivePort` means Chrome is not debuggable yet, so `--autoConnect` cannot work.
Wrong: jump to `--browserUrl`. The configuration changes while the actual cause stays.
Check: the fix enables remote debugging in Chrome.

EMPTY_PROFILE_MEANS_MISSPELLED_FLAG — Chrome ignores a flag it does not know, such as `--autoBronnect`, and starts clean.
Wrong: misspell a flag. The typo looks like a connection problem.
Check: each flag in the config matches the `--help` list letter by letter.

ONLY_READONLYHINT_TOOLS_MEANS_CLIENT_READ_ONLY_MODE — The client hides every `readOnlyHint: false` tool and shows only the `readOnlyHint: true` ones.
Wrong: treat it as breakage. A deliberate client setting gets debugged for hours.
Check: the client's read-only setting was checked before the server's config.

EXTENSION_TOOLS_NEED_CATEGORYEXTENSIONS_AND_SERVER_LAUNCH — Set `--categoryExtensions`, and let the server launch Chrome, which loses the user's logged-in session.
Wrong: attach to a running browser. Chrome before 149 cannot load an extension into a browser the server did not start.
Check: the config uses neither `--auto-connect` nor `--browserUrl` for extension work.

TOOL_NOT_FOUND_MEANS_SLIM_FLAG — `--slim` exposes only navigation and screenshot tools.
Wrong: treat it as breakage. A deliberate restriction gets reconfigured away.
Check: the config was searched for `--slim` first.

MISSING_PAGEID_IS_CALLER_MISTAKE_RUN_LIST_PAGES — `list_pages` gives the id the caller left out.
Wrong: treat it as a server fault. A working setup gets reconfigured for nothing.
Check: no config changed because of a missing `pageId`.

SEATBELT_CONTAINER_WSL_USE_BROWSER_URL_9222 — On macOS Seatbelt, Linux containers, and WSL, set `--browser-url=http://127.0.0.1:9222`; the user starts Chrome with that port.
Wrong: keep `--autoConnect`. It cannot complete its handshake across the sandbox boundary, and fails in a way that looks like a Chrome problem.
Check: no sandboxed host uses `--autoConnect`.

ONE_CONFIG_CHANGE_PER_TEST — Each change needs a restart, so this takes more rounds.
Wrong: make several edits at once. Nobody knows which one was the fix, or whether one of them broke something else.
Check: at most one change was proposed at a time, with the check that confirms it.

# Output Shape

COMPLETE_MCP_SERVER_JSON_BLOCK_FOR_NAMED_CLIENT — It repeats settings the user already has, so it can be pasted whole.
Wrong: give only a fragment. The user merges it into the wrong file or the wrong nesting level.
Check: the block is valid JSON, and the client is named.

MCP_RESTART_STATED_WITH_EVERY_CONFIG_CHANGE — A change takes effect only after the server or client restarts.
Wrong: leave this out. The user applies the fix, sees no change, and reports it as not working.
Check: each change comes with the restart it needs.

MATCHED_CAUSE_AND_EVIDENCE_BEFORE_FIX — The error text is the evidence.
Wrong: leave the reason out. The change reads as a guess and is abandoned at the first sign of trouble.
Check: the reply names the cause and quotes its evidence first.

CHROME_DEVTOOLS_MCP_ISSUES_WHEN_NO_CAUSE_MATCHES — Point to the repository's issues and discussions, or search them with `gh`.
Wrong: force the nearest cause onto the error. The user changes a config that was never at fault.
Check: an unmatched error ends with a search of the tracker.
Why: Where `gh` exists, run `gh issue list --repo ChromeDevTools/chrome-devtools-mcp --search "<error>" --state all` instead.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used.
CONFIG_CHECK — Confirm the configuration was read from disk, or that no such file exists, before the user was asked for it.
CAUSE_CHECK — Verify the reported cause matches the error text rather than a general connection failure.
RETRY_CHECK — Confirm each change was re-tested with `list_pages` rather than the original failing call.
