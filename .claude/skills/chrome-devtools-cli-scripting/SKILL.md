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
Done when each action ran against a live `uid`, returning to SNAPSHOT when one no longer resolves; add `--includeSnapshot true` only when the next step needs fresh state. If you retry it as it is, the script fails against a page that re-rendered under it.

READ — Read results with `evaluate_script`, `list_network_requests`, `list_console_messages`, or `take_screenshot`.
Done when every value the task needs is captured. If you read them before the actions finish, the values describe the page as it was.

SCRIPT — Script the verified commands into the shell script, sending large output to `--filePath` or `--outputDirPath`.
Done when the script reruns cleanly from a fresh terminal. Flags written from memory fail on the first one that was renamed, so confirm each with `--help`.

VALIDATE — Validate the script by running every check in `# Validation`, fixing each failure, and running them again until all pass.
Done when one full run passes every check.

# Reasoning Principles

RUN_COMMANDS_WITHOUT_START — Run the tool command directly and let the background server start itself.
The background server starts itself. If you call `start`, `status`, or `stop` first, every task pays for a restart it did not need. The cost is a slower first command while the server starts.

BUILD_ON_PREVIOUS_STATE — Build each step on the browser state the previous command left behind.
State carries between commands. If you re-navigate at each step, you restart the journey the script is part of. The cost is that a step cannot be rerun alone, since it depends on the steps before it.

SET_CATEGORY_FLAGS_AT_START — Set `--memoryDebugging`, `--categoryPwa`, or the matching experimental flag at start time.
If you start without the flag, the server never registers the subcommand, and the script calls one that does not exist.

LEAVE_PATH_ACCESS_DEFAULT — Leave `--allowUnrestrictedPaths` at its default, setting it false only to confine file arguments to the temp directory.
If you set it to false out of habit, the script loses access to the paths it writes to.

READ_COMMANDS_REFERENCE — Read `references/commands.md` for the exact subcommand and flags.
`references/installation.md` covers first-time setup only. If you write commands from memory, you guess them, and they fail on a flag that was renamed. The cost is one file read per session.

# Output Shape

PASS_JSON_FOR_PARSING — Pass `--output-format=json` whenever another command consumes the output, leaving the default text for a human reader.
If you parse the output as prose, it is free to change wording and break the script. The cost is output a human cannot read at a glance.

SEND_LARGE_OUTPUT_TO_FILE — Send screenshots, traces, snapshots, and response bodies to a path flag rather than the terminal.
One trace on stdout floods the transcript it was meant to inform. The cost is a file to read back and later delete.

WRITE_COMMAND_IN_FIXED_FORM — Write each command as `chrome-devtools <tool> [positional arguments] [--flags]`.
If you pass it by position, an optional argument silently binds to the wrong parameter. The cost is longer commands, since each optional value needs its flag name.

# Validation

PAGE_ID_CHECK — Verify every page-scoped command carried a page id that came from `list_pages` or `new_page`.
UID_CHECK — Confirm each `uid` came from the most recent snapshot of that page.
SERVICE_CHECK — Verify no `start`, `status`, or `stop` ran as a routine step before a tool command.
FLAG_CHECK — Confirm every gated subcommand had its category flag set when the server started.
OUTPUT_CHECK — Verify machine-read commands used `--output-format=json` and that large output went to a file path.
