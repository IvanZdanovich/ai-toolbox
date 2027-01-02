---
name: javascript-test-driven-development
description: Use when writing or changing JavaScript or TypeScript code test-first with Vitest or Jest, including React component tests with Testing Library, network stubs with MSW, fake timers, or property tests with fast-check. Not for browser flows; use end-to-end-testing.
---

# Intent

Produce JavaScript changes where each behaviour has a test written from the spec that failed for the right reason first, passes through the public interface, and fails again if the behaviour breaks.
When entries conflict or none applies, choose the test that a refactor leaves passing and a bug makes fail.

# Steps

FLOW: SPECIFY → FAIL → PASS → REFACTOR → VERIFY

SPECIFY — Specify the next behaviour in one line with concrete inputs and expected outputs from the spec.
Done when the expected values are written down before any code is read.

FAIL — Fail one new test as `NEW_TEST_RUN_ALONE_FAILS_FOR_MISSING_BEHAVIOUR_FIRST` describes.
Done when the failure message names what is missing.

PASS — Pass the test with the smallest code change, then run the covering tests.
Done when the new and covering tests pass.

REFACTOR — Refactor code and tests, rerunning the same tests after each edit.
Done when the code is clean and the tests still pass.

VERIFY — Verify with the full suite and the linter.
Done when the suite and `no-floating-promises` pass.

# Reasoning Principles

EXPECTED_VALUE_FROM_SPEC_BEFORE_READING_CODE — Take it from the issue, the docs, or the user.
Wrong: copy the expected value from running the code. The test passes on the bug it should catch. The Python TDD study found agents doing exactly this.
Check: each new test's expected values come from the spec, not from running the code.

NEW_TEST_RUN_ALONE_FAILS_FOR_MISSING_BEHAVIOUR_FIRST — Run `npx vitest run path -t "name"` before you change code.
Wrong: a test passes at once, or fails on a typo or import error. It proves nothing about the behaviour.
Check: the failing run's message names the missing behaviour.

RED_TEST_FIXED_IN_PRODUCTION_CODE_NOT_ASSERTION — State any intended test edit separately, with its reason.
Wrong: edit the assertion to match the output. You delete the test's purpose.
Check: no assertion or snapshot changed in the edit that turned a test green.

AWAIT_EVERY_ASYNC_ASSERTION_AND_USEREVENT — Lint tests with `@typescript-eslint/no-floating-promises`, which needs a typed config.
Wrong: leave `userEvent.click` floating. Nothing reports it, so the test checks the state before the click.
Check: Run the linter with `no-floating-promises` on the tests and confirm no error.
Why: Vitest 5 fails an un-awaited `expect(...).resolves`.

FAST_CHECK_PROPERTY_PER_INVARIANT — It fits round trips and totals, and shrinks a failure to a minimal input.
Wrong: write only example tests. They cover just the cases you thought of.
Check: each rule that must hold for all inputs has a property.

SURVIVING_STRYKER_MUTANTS_IN_CHANGED_MODULES_NOT_SCORE — A surviving mutant marks a line whose change no assertion notices; scope the slow run to changed files.
Wrong: chase a mutation score or coverage. The Python study found the surviving mutants more useful.
Check: each survivor in a changed module was read.

TOSTRICTEQUAL_FOR_PAYLOAD_AND_REDUCER_SHAPE — `toEqual` ignores properties set to `undefined`.
Wrong: use `toEqual`. A response that sends `"b": undefined`, or a missing class type, passes the test.
Check: tests of API payloads and reducer results use `toStrictEqual`.
Why: `toEqual` ignores properties set to `undefined`: in a Vitest 5.0 probe, `{ a: 1, b: undefined }` passed `toEqual({ a: 1 })` and failed `toStrictEqual`.

COLLABORATOR_INJECTED_OR_MODULE_MOCKED_NOT_SAME_MODULE_SPY — A call between two functions in one ES module uses the local binding, not the export.
Wrong: spy with `vi.spyOn(price, "tax").mockReturnValue(0)`. The test then checks real code while claiming to mock it.
Check: no test spies on a function that the code under test calls from inside the same module.
Why: with that spy, `total(100)` stayed 120 in the probe, because `total` calls its own `tax`.

VI_HOISTED_FOR_VALUES_IN_VI_MOCK_FACTORY — Vitest moves `vi.mock` above every import; `vi.hoisted` runs early too, and Jest uses `mock`-prefixed names.
Wrong: a factory references a top-level `const fake = vi.fn()`. It fails with "Cannot access 'fake' before initialization", as in the probe.
Check: every value used in a `vi.mock` factory comes from `vi.hoisted`.
Why: Vitest moves `vi.mock` above every import and statement, and `const { fake } = vi.hoisted(() => ({ fake: vi.fn() }))` runs early too.

ADVANCETIMERSBYTIMEASYNC_WHEN_CODE_AWAITS_BETWEEN_TIMERS — Use `vi.advanceTimersByTimeAsync` or `runAllTimersAsync`, as retry loops with backoff need.
Wrong: advance synchronously. Only scheduled timers run, and retry loops with backoff behave this way. In the probe, two chained `await sleep(100)` calls stayed unfinished after 500 ms but finished with the async advance. With user-event, pass `advanceTimers: vi.advanceTimersByTime` to `userEvent.setup`, or typing hangs.
Check: tests of code that awaits between timers use the async advance functions.

STUBBED_API_RESPONSE_COPIED_FROM_REAL_CALL — Record one response, remove personal data, and note its date beside the fixture.
Wrong: write the stub from memory. The test passes on a field name that the real API does not send, and production fails.
Check: each stubbed response of an outside service names the call or the API document it came from.

EXPLICIT_ASSERTION_BEFORE_ANY_SNAPSHOT — A new snapshot cannot fail; use inline snapshots for small values.
Wrong: snapshot first. The first local Vitest run writes it and passes, skipping the `NEW_TEST_RUN_ALONE_FAILS_FOR_MISSING_BEHAVIOUR_FIRST` red step, though CI fails a missing snapshot. A snapshot of wrong output becomes the specification.
Check: each new behaviour has an explicit assertion that failed first.

# Output Shape

COMPONENT_TEST_MSW_ROLE_QUERIES_AWAITED_USER_EVENTS — The test reads as the user's steps and checks what the user sees, as below.
Wrong: mock the component's own hooks and query by class. The test passes while the real form is broken.
Check: component tests follow the shape.

```tsx
const server = setupServer(http.post("/api/invites", () => HttpResponse.json({ ok: true })));
beforeAll(() => server.listen());
afterAll(() => server.close());

test("sends an invite", async () => {
  const user = userEvent.setup();
  render(<InviteForm />);
  await user.type(screen.getByLabelText("Email"), "ana@example.com");
  await user.click(screen.getByRole("button", { name: "Send invite" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Invite sent");
});
```

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used.
FAIL_CHECK — Confirm each new test has a recorded failing run whose message names the missing behaviour.
RUN_BASICS_SCRIPT_CHECK — Run `python3 -I references/check_basics.py <changed paths>`, and fix each rule it reports or write the reason beside `basics-ok`.
