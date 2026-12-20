---
name: end-to-end-testing
description: Use when writing, fixing, or de-flaking end-to-end tests with Playwright for web apps or Maestro or Detox for mobile apps, including locators, waits, login setup, test data, and CI traces. Not for screenshot tests; use visual-regression-testing.
---

# Intent

Produce end-to-end tests that act like a user, wait on the page instead of the clock, run independently in parallel, and leave a trace when they fail in CI.
When entries conflict or none applies, choose the test that would still pass after a harmless markup change.

# Reasoning Principles

LOCATE_BY_ROLE_AND_LABEL — Locate elements by role, label, or visible text with `getByRole`, `getByLabel`, or `getByText`, not by CSS classes or XPath.
Playwright's best practices prefer user-facing locators, and a role locator also fails when an element loses its accessible name, which is a real bug. If you locate by CSS or XPath, tests break when the DOM changes. Use `getByTestId` only when nothing user-facing is stable. The cost is accessible markup, which the app needs anyway.

ASSERT_WITH_AUTO_WAITING — Assert with auto-waiting assertions such as `await expect(locator).toBeVisible()`, and never wait with `waitForTimeout`.
Web-first assertions retry until the condition holds or the timeout ends. If you write `expect(await locator.isVisible())`, it checks once and fails on slow renders. If you use a fixed sleep, it is either too short in CI or wastes time everywhere. Following this costs nothing.

LINT_FLOATING_PROMISES — Lint end-to-end tests with `@typescript-eslint/no-floating-promises` and run `tsc --noEmit` in CI.
Playwright recommends this rule. If you miss an `await`, the action or assertion runs after the test has finished, so the test passes without checking anything. The cost is a typed lint setup.

ISOLATE_EACH_TEST — Isolate each test with its own browser context, storage, and seeded data.
Playwright gives each test a fresh context; data in the backend must be seeded per test or per worker. If tests share state, they fail in parallel or in a different order. The cost is a seeding helper.

LOG_IN_ONCE_IN_SETUP — Log in once in a setup project, save the state to `playwright/.auth/`, reuse it, and add that folder to `.gitignore`.
The state file holds live session cookies, so Playwright strongly discourages committing it. If you log in through the UI in every test, the tests are slow and fragile. The cost is one setup project.

USE_ACCOUNT_PER_WORKER — Use a separate test account per parallel worker when tests change server-side state.
Playwright's guide names the account with `testInfo.parallelIndex`. If two workers edit the same account's data, they break each other. The cost is several test accounts.

STUB_THIRD_PARTY_SERVICES — Stub external services such as payment, maps, and analytics with `page.route`.
Playwright advises testing only what you control. If you call live third parties, they add rate limits, outages, and costs to every run. The cost is keeping stub responses realistic.

RECORD_TRACE_ON_FIRST_RETRY — Record a Playwright trace on the first retry in CI with `trace: "on-first-retry"`.
The trace shows each action, the DOM, network, and console at failure, which a screenshot cannot. If you record on every test, it is expensive. The cost is trace storage for failed tests.

SAVE_INDEXEDDB_IN_AUTH_STATE — Save auth state with `storageState({ indexedDB: true })` when the app keeps its session in IndexedDB, and log in per test when it uses `sessionStorage`.
In a Playwright 1.64 probe, the saved state held `localStorage` only: IndexedDB appeared only with the option, and `sessionStorage` never. Firebase Auth and several SDKs keep tokens in IndexedDB. If you reuse a state without those tokens, tests start logged out and fail with confusing redirects. The cost is a different login path for those apps.

ASSERT_STATE_WITH_EXPECT — Assert visibility, text, and URL with `await expect(...)` matchers, never `expect(await locator.isVisible()).toBe(true)`.
`isVisible()`, `textContent()`, and `page.url()` read the state once; for non-DOM state, use `expect.poll`. If you use the one-shot form, it passes on a fast laptop and fails on a loaded runner. In the probe, a button that appeared after 300 ms gave `isVisible()` false, while `toBeVisible()` waited and passed. Following this costs nothing.

FAIL_CI_ON_FLAKY_TESTS — Fail CI on tests that pass only on retry, with `failOnFlakyTests: true` or `--fail-on-flaky-tests`.
The option turns a flaky test into a failed run. If you only retry, with `retries: 1`, a test that fails then passes is reported as "1 flaky" and the run exits 0, not 1. Retries then hide real races until they break production. The cost is fixing flaky tests at once.

SET_SERVICE_WORKERS_TO_BLOCK — Set `serviceWorkers: "block"` when tests stub requests with `page.route` on an app that registers a service worker.
Playwright's docs say requests handled by a service worker bypass `page.route`. If you leave workers on, a PWA or a browser MSW setup serves cached or mocked data while the test thinks its stub ran. The cost is not testing the service worker in those tests.

RUN_AGAINST_PRODUCTION_BUILD — Run end-to-end tests against a production build served locally, not the dev server.
Use the `webServer` option with the build and start commands; this is practitioner consensus. If you test the dev server, it compiles each route on first request. The first test in a route then hits timeouts that production never has, and dev builds add extra checks and warnings. The cost is a build before each run.

CREATE_DATA_THROUGH_API — Create test data through the API or database with the `request` fixture, and use the UI only for the flow under test.
Playwright's `request` context shares cookies with the browser context. If you click through three screens to create an order before testing refunds, each test loses seconds and can fail for unrelated reasons. The cost is an API or seed helper for each entity.

SHARD_WITH_BLOB_REPORTS — Shard long suites across CI machines with `--shard=1/4` and the `blob` reporter, then join them with `merge-reports`.
Set `fullyParallel: true` so shards balance by test, not by file. If you skip blob reports, each shard writes its own HTML report and failures are spread across artifacts. The cost is a merge job.

INSTALL_CLOCK_BEFORE_NAVIGATION — Install the fake clock with `page.clock.install()` before `page.goto` when testing timers, idle logouts, or countdowns.
After the install, `page.clock.runFor("30:00")` moves a 30-minute session timeout in milliseconds. If you install late, timers created earlier run on real time and cannot be fast-forwarded. If you use only `setFixedTime`, `Date` freezes but timers stay real. The cost is one call in the right place.

# Output Shape

WRITE_TEST_LIKE_EXAMPLE — Write a test with user-facing locators and auto-waiting assertions, as below.
The test reads like the user's steps and waits on the page state. The cost is accessible names on the controls.

```ts
test("user archives a project", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("row", { name: /Atlas/ }).getByRole("button", { name: "Archive" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Archive project" }).click();
  await expect(page.getByRole("status")).toHaveText("Atlas archived");
  await expect(page.getByRole("row", { name: /Atlas/ })).toHaveCount(0);
});
```

# Validation

LOCATE_BY_ROLE_AND_LABEL_CHECK — Confirm changed tests use no CSS or XPath selectors except where a comment explains why.
ASSERT_WITH_AUTO_WAITING_CHECK — Confirm no test calls `waitForTimeout` or asserts on an awaited `isVisible()` result.
LOG_IN_ONCE_IN_SETUP_CHECK — Confirm the auth state folder is git-ignored.
RECORD_TRACE_ON_FIRST_RETRY_CHECK — Confirm the CI config records traces on retry.
SAVE_INDEXEDDB_IN_AUTH_STATE_CHECK — Run a reused-auth test in a fresh context and confirm it starts logged in.
FAIL_CI_ON_FLAKY_TESTS_CHECK — Confirm the CI config sets `failOnFlakyTests` or passes `--fail-on-flaky-tests`.
