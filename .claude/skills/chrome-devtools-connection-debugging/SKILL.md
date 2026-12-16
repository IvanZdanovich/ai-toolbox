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

READ_PORT_ERROR_AS_AUTOCONNECT — Read `Could not find DevToolsActivePort` as a failed `--autoConnect` precondition.
Chrome is simply not debuggable yet. If you jump to `--browserUrl`, the configuration changes while the actual cause stays.

READ_EMPTY_PROFILE_AS_TYPO — Read a new empty profile as a misspelled flag, such as `--autoBronnect`.
Chrome ignores what it does not recognise and starts clean. If you misspell a flag, the typo looks like a connection problem.

READ_TRIMMED_TOOLS_AS_READONLY — Read a tool list cut to the `readOnlyHint: true` subset as the client enforcing read-only mode.
It hides every `readOnlyHint: false` tool. If you treat it as breakage, a deliberate client setting gets debugged for hours.

REQUIRE_LAUNCH_FOR_EXTENSIONS — Require `--categoryExtensions` and a server that launches Chrome itself, rather than attaching over `--auto-connect` or `--browserUrl`.
Chrome before 149 cannot load an extension into a browser it did not start. The cost is losing the user's own logged-in browser session.

READ_MISSING_TOOL_AS_SLIM — Read "tool not found" as `--slim`, which exposes only navigation and screenshot tools.
If you treat it as breakage, a deliberate restriction gets reconfigured away.

READ_MISSING_ID_AS_CALLER — Read a missing `pageId` as a caller mistake that `list_pages` settles.
If you treat it as a server fault, a working setup gets reconfigured for nothing.

TREAT_SANDBOXES_AS_BROWSER_URL — Treat macOS Seatbelt, Linux containers, and WSL as hosts needing `--browser-url=http://127.0.0.1:9222`.
`--autoConnect` cannot complete its handshake across the sandbox boundary. If you keep using it, it keeps failing in a way that looks like a Chrome problem. The cost is that the user must start Chrome with a debugging port by hand.

PROPOSE_ONE_CHANGE_PER_TEST — Propose a single configuration change with the check that confirms it.
If you make several edits at once, nobody knows which one was the fix, or whether one of them broke something else. The cost is more rounds with the user, each needing a restart.

# Output Shape

RETURN_COMPLETE_CONFIG_BLOCK — Return a complete MCP server JSON block to paste, naming the client it targets.
If you give only a fragment, the user merges it into the wrong file or the wrong nesting level. The cost is a longer reply that repeats settings the user already has.

STATE_REQUIRED_RESTART — State that the MCP server or client must restart before a config change takes effect.
A config change takes effect only after a restart. If you leave this out, the user applies the fix, sees no change, and reports it as not working.

NAME_CAUSE_BEFORE_FIX — Name the matched cause and the evidence for it before the fix.
If you leave the reason out, the change reads as a guess and is abandoned at the first sign of trouble. The cost is a few more lines before the user reaches the fix.

POINT_TO_ISSUE_TRACKER — Point to the repository issues and discussions when no cause matches.
Where `gh` exists, run `gh issue list --repo ChromeDevTools/chrome-devtools-mcp --search "<error>" --state all` instead.

# Validation

CONFIG_CHECK — Confirm the configuration was read from disk, or that no such file exists, before the user was asked for it.
CAUSE_CHECK — Verify the reported cause matches the error text rather than a general connection failure.
RETRY_CHECK — Confirm each change was re-tested with `list_pages` rather than the original failing call.
SINGLE_CHANGE_CHECK — Verify at most one configuration change was proposed at a time.
RESTART_CHECK — Confirm every configuration change was paired with the restart it needs.
