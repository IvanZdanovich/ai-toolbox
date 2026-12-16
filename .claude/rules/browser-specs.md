---
paths:
  - 'dev/reqs/browser/*.smoke.js'
  - 'dev/reqs/support/chrome-cli.driver.js'
---

# Intent

Produce a short smoke suite that installs the unpacked extension in a real Chrome and fails for the reasons an install breaks on a user's machine.
When entries conflict, choose the shorter suite and the case jsdom cannot replace.

# Reasoning Principles

CHECK_ONLY_THE_INSTALL — Check only what concerns the install: Chrome accepting `manifest.json`, module paths resolving, the service worker registering, and pages booting without console errors.
Every other level doubles `chrome.*` and resolves modules like a bundler, so none of them fails the way a real install does. If you add a user flow here, the two browser levels grow the same suite twice. Send flows to `dev/reqs/e2e/`, and anything jsdom can answer lower down. The cost is a gap jsdom must cover.

KEEP_SUITE_UNDER_A_MINUTE — Keep the whole `npm run test:smoke` run under one minute.
The suite is in neither `npm test` nor CI, so it runs only when someone runs it by hand. If it grows slow, nobody runs it, and it stops being a check. The cost is leaving some install paths unchecked.

USE_DEMO_PROVIDER_WITH_RETRY — Use the demo provider, and retry a provider call rather than assert on one attempt.
The demo provider needs no API key and fails one call in ten by design. If you use a configured provider, the only real-browser check needs a secret and someone else's uptime. If you assert on one attempt, it goes red for a fault it was built to show. The cost is a retry helper.

SKIP_WHEN_CLI_IS_MISSING — Skip the suite when the `chrome-devtools` CLI is not installed, rather than fail.
The CLI is an opt-in tool. If the suite fails without it, a machine that never installed the CLI reports a red build it cannot fix. The cost is that a missing CLI hides the suite silently.

CALL_BROWSER_THROUGH_DRIVER — Call the browser only through `dev/reqs/support/chrome-cli.driver.js`, never by running `chrome-devtools` from a case.
The driver absorbs the CLI's output format. If a case parses CLI output itself, every CLI upgrade rewrites the suite. The cost is a driver function for each new browser action.

KEEP_ASSERTIONS_OUT_OF_DRIVER — Keep `chrome-cli.driver.js` to launching, installing, opening, evaluating, and waiting, with no assertion.
The cases state the requirements. If the driver asserts, a requirement hides in support, where no reader looks for it. Following this costs nothing.

RUN_FILES_ONE_AT_A_TIME — Run the suite with `--test-concurrency=1`.
`chrome-devtools start` restarts one shared browser process. If two files run at once, the second launch kills the first file's browser. That file then fails with "Not connected". The cost is a slower run.

NAME_SMOKE_FILES_BY_FLOW — Name each file `dev/reqs/browser/<flow>.smoke.js`, never `.spec.js`.
Vitest and Playwright collect `.spec.js` files between them. If a smoke file ends in `.spec.js`, a runner that cannot host it tries to run it. The cost is a suffix no other level uses.

# Validation

NAME_SMOKE_FILES_BY_FLOW_CHECK — Run `npx vitest list --filesOnly`, and confirm it names no file under `dev/reqs/browser/`.
CHECK_ONLY_THE_INSTALL_CHECK — Confirm each case says what it catches that jsdom cannot; a case jsdom could answer moves down a level.
DRIVER_ASSERTIONS_CHECK — Search `dev/reqs/support/chrome-cli.driver.js` for `assert`, `it(`, and `test(`, and confirm none appears.
BREAK_INSTALL_CHECK — Point `sidepanel.html`'s `<script src>` at a missing file, and confirm the suite fails while `npm test` stays green.
