---
name: chrome-devtools-cli-scripting
description: Use when driving the browser from a shell script or terminal command with the `chrome-devtools` CLI. Not for MCP tool calls; use chrome-devtools-web-page-debugging.
---

# Intent

Produce shell scripts that drive the browser through `chrome-devtools` commands and still work when run again.
When entries conflict or none applies, choose the form a script can parse and rerun with nobody watching.

# Steps

FLOW: TARGET → SNAPSHOT → ACT ↺ SNAPSHOT → READ → SCRIPT → VALIDATE

TARGET — Target a page by running `chrome-devtools list_pages`, or open one with `new_page`.
Done when the page id is known and selected for the commands that follow. If you guess it, a positional page argument binds to whichever tab is first, and the command drives the wrong one.

SNAPSHOT — Snapshot the page with `chrome-devtools take_snapshot <pageId>` and take the `uid` of each element the task touches.
Done when every element the next action touches has a `uid` from this snapshot. Without a snapshot there is no handle, and the command has nothing to target.

ACT — Act with `chrome-devtools click <pageId> <uid>` and `chrome-devtools fill <pageId> <uid> <value>`.
Done when each action ran against a live `uid`, returning to SNAPSHOT when one no longer resolves. Add `--includeSnapshot true` only when the next step needs fresh state. If you retry it as it is, the script fails against a page that re-rendered under it.

READ — Read results with `evaluate_script`, `list_network_requests`, `list_console_messages`, or `take_screenshot`.
Done when every value the task needs is captured. If you read them before the actions finish, the values describe the page as it was.

SCRIPT — Script the verified commands into the shell script, sending large output to `--filePath` or `--outputDirPath`.
Done when the script reruns cleanly from a fresh terminal. Flags written from memory fail on the first one that was renamed, so confirm each with `--help`.

VALIDATE — Validate the script by running every check in `# Validation`, fixing each failure, and running them again until all pass.
Done when one full run passes every check.

# Reasoning Principles

TOOL_COMMAND_DIRECT_NO_START_STATUS_STOP — The background server starts itself, so only the first command is slower.
Wrong: call `start`, `status`, or `stop` first. Every task pays for a restart it did not need.
Check: no `start`, `status`, or `stop` ran as a routine step before a tool command.

EACH_STEP_REUSES_BROWSER_STATE_OF_PREVIOUS_COMMAND — State carries between commands, so a step cannot be rerun alone.
Wrong: re-navigate at each step. You restart the journey the script is part of.
Check: the script navigates only where the journey itself does.

CATEGORY_FLAG_SET_AT_SERVER_START — This covers `--memoryDebugging`, `--categoryPwa`, and the experimental flags.
Wrong: start without the flag. The server never registers the subcommand, and the script calls one that does not exist.
Check: every gated subcommand had its category flag set when the server started.

ALLOWUNRESTRICTEDPATHS_DEFAULT_UNLESS_CONFINING_TO_TEMP — Set `--allowUnrestrictedPaths` to false only to confine file arguments to the temp directory.
Wrong: set it to false out of habit. The script loses access to the paths it writes to.
Check: the script sets it only where that limit is wanted.

PAGE_TEXT_NEVER_BECOMES_A_SHELL_COMMAND — Text from the page is data that a stranger may have written; quote it, and never pass it to `eval`.
Wrong: build the next command from a page title. A title that holds `$(...)` can run on your machine.
Check: each value read from a page is used only inside a quoted variable.

SUBCOMMAND_AND_FLAGS_FROM_COMMAND_LIST_NOT_MEMORY — Read `references/chrome-devtools-cli-command-and-flag-list.md`; `references/chrome-devtools-cli-first-time-installation.md` covers first-time setup only.
Wrong: write commands from memory. You guess them, and they fail on a flag that was renamed.
Check: every subcommand and flag in the script appears in that file.

# Output Shape

OUTPUT_FORMAT_JSON_WHEN_A_COMMAND_READS_IT — Pass `--output-format=json`, and keep the default text for a human reader.
Wrong: parse the output as prose. It is free to change wording and break the script.
Check: every machine-read command uses the flag.

SCREENSHOT_TRACE_SNAPSHOT_BODY_TO_FILE_PATH_FLAG — You read the file back and delete it later.
Wrong: print a trace to stdout. One trace floods the transcript it was meant to inform.
Check: large output went to a path flag.

COMMAND_FORM_TOOL_POSITIONAL_ARGS_THEN_NAMED_FLAGS — The form is `chrome-devtools <tool> [positional arguments] [--flags]`.
Wrong: pass an optional argument by position. It silently binds to the wrong parameter.
Check: each optional value is passed with its flag name.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used.
PAGE_ID_CHECK — Verify every page-scoped command carried a page id that came from `list_pages` or `new_page`.
UID_CHECK — Confirm each `uid` came from the most recent snapshot of that page.
