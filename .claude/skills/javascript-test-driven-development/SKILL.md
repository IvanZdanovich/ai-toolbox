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

FAIL — Fail one new test as `RUN_NEW_TEST_RED_FIRST` describes.
Done when the failure message names what is missing.

PASS — Pass the test with the smallest code change, then run the covering tests.
Done when the new and covering tests pass.

REFACTOR — Refactor code and tests, rerunning the same tests after each edit.
Done when the code is clean and the tests still pass.

VERIFY — Verify with the full suite and the linter.
Done when the suite and `no-floating-promises` pass.

# Reasoning Principles

WRITE_EXPECTATIONS_FROM_SPEC — Write the expected values from the issue, the docs, or the user before reading the implementation.
If you copy the expected value from running the code, the test passes on the bug it should catch. The Python TDD study found agents doing exactly this. The cost is working out the answer by hand.

RUN_NEW_TEST_RED_FIRST — Run the new test alone and see it fail for the reason the missing behaviour gives, before changing code.
Run it with `npx vitest run path -t "name"`. If a test passes at once, or fails on a typo or import error, it proves nothing about the behaviour. The cost is one extra run.

CHANGE_CODE_NOT_TEST — Change the production code, not the test, to turn a red test green.
State any intended test edit separately with its reason. If you edit the assertion to match the output, you delete the test's purpose. Following this costs nothing.

QUERY_BY_ROLE_FIRST — Query components by role, label, or visible text, and use `getByTestId` only when none of these can match.
Testing Library ranks `getByRole` first and test ids last, and role queries fail when a control loses its accessible name, a real defect. If you query by class or test id, the test passes despite that defect. The cost is accessible markup.

DRIVE_WITH_USER_EVENT — Drive interactions with `@testing-library/user-event` rather than `fireEvent`.
`user-event` produces the focus, key, and pointer events a real user causes, so handlers that depend on them run; this is a practitioner default. If you use `fireEvent`, it dispatches only one synthetic event. The cost is awaiting each interaction.

STUB_NETWORK_WITH_MSW — Stub HTTP with MSW handlers instead of mocking `fetch` or the API client module.
MSW intercepts at the network layer, so the real client, headers, and parsing run in the test. If you mock the module, the test passes even when the client sends the wrong URL. The cost is handler definitions.

FAKE_TIME_WITH_RUNNER — Fake time with `vi.useFakeTimers()` and `vi.setSystemTime()`, or Jest's equivalents, and restore real timers after.
In Vitest 5, fake timers also fix `new Date()`. If code reads the real clock, tests fail at midnight or month end. The cost is advancing timers by hand.

AWAIT_EVERY_ASYNC_STEP — Await every async assertion and interaction, and lint tests with `@typescript-eslint/no-floating-promises`.
Vitest 5 fails an un-awaited `expect(...).resolves`. If you leave `userEvent.click` floating, nothing reports it, so the test checks the state before the click. The cost is a typed lint config.

ADD_PROPERTY_FOR_INVARIANT — Add a fast-check property for each rule that must hold for all inputs, such as round trips or totals.
Properties search for cases the author missed and shrink failures to a minimal input. If you write only example tests, they cover just the cases you thought of. The cost is stating the invariant precisely.

READ_SURVIVING_MUTANTS — Read the Stryker mutants that survive in the modules you changed, rather than chasing a mutation score.
A surviving mutant marks a line whose change no assertion notices. The Python study found the same signal more useful than coverage. The cost is a slower run, so scope it to changed files.

ASSERT_WITH_STRICT_EQUALITY — Assert objects with `toStrictEqual` when the shape matters, such as API payloads and reducer results.
`toEqual` ignores properties set to `undefined`: in a Vitest 5.0 probe, `{ a: 1, b: undefined }` passed `toEqual({ a: 1 })` and failed `toStrictEqual`. If you use `toEqual`, a response that sends `"b": undefined`, or a missing class type, passes the test. Following this costs nothing.

INJECT_COLLABORATORS_TO_MOCK — Inject a collaborator as a parameter, or mock its whole module, instead of spying on a function called inside the same module.
A call between two functions in one ES module uses the local binding, not the export. If you spy with `vi.spyOn(price, "tax").mockReturnValue(0)`, `total(100)` stays 120 in the probe, because `total` calls its own `tax`. The test then checks real code while claiming to mock it. The cost is a parameter or a module split.

DECLARE_MOCK_VALUES_WITH_HOISTED — Declare values used inside a `vi.mock` factory with `vi.hoisted`.
Vitest moves `vi.mock` above every import and statement, and `const { fake } = vi.hoisted(() => ({ fake: vi.fn() }))` runs early too. If a factory references a top-level `const fake = vi.fn()`, it fails with "Cannot access 'fake' before initialization", as in the probe. Jest has the same hoisting with `mock`-prefixed names. The cost is a wrapper.

ADVANCE_TIMERS_ASYNCHRONOUSLY — Advance fake timers with `vi.advanceTimersByTimeAsync` or `runAllTimersAsync` when the code awaits between timers.
If you advance synchronously, only scheduled timers run, and retry loops with backoff behave this way. In the probe, two chained `await sleep(100)` calls stayed unfinished after 500 ms but finished with the async advance. With user-event, pass `advanceTimers: vi.advanceTimersByTime` to `userEvent.setup`, or typing hangs. The cost is awaiting each advance.

WRITE_EXPLICIT_ASSERTIONS_FIRST — Write explicit assertions for a new behaviour before any snapshot, since a new snapshot cannot fail.
Use inline snapshots for small values, so the expected value is in review. If you snapshot first, the first local Vitest run writes it and passes, skipping the `RUN_NEW_TEST_RED_FIRST` red step, though CI fails a missing snapshot. A snapshot of wrong output becomes the specification. The cost is writing expected values by hand.

TEST_THE_PUBLIC_BEHAVIOUR — Test through the module's public functions or the rendered UI, never private helpers, internal state, or call order inside the unit.
Mock only at boundaries the code does not own, such as HTTP, time, and randomness; this is practitioner consensus. If you tie tests to internals, they fail on every refactor that keeps behaviour, so refactoring stops or tests get rewritten to match. The cost is fewer, larger test seams.

SEED_RANDOMNESS_AND_IDS — Seed or inject random values, ids, and locale-dependent formatting so a test gives the same result on every machine.
`crypto.randomUUID()`, `Math.random()`, and `Intl` output change between runs or between a developer laptop and a UTC, en-US runner, so set `TZ=UTC` in the test script. If you leave them unfixed, a test passes locally then fails only in CI. The cost is injection points in the code.

# Output Shape

WRITE_COMPONENT_TEST_LIKE_THIS — Write component tests in the shape below: MSW for the network, role queries, awaited user events.
The test reads as the user's steps and checks what the user sees. The cost is a server setup per test file.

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

WRITE_EXPECTATIONS_FROM_SPEC_CHECK — Confirm each new test's expected values come from the spec, not from running the code.
FAIL_CHECK — Confirm each new test has a recorded failing run whose message names the missing behaviour.
CHANGE_CODE_NOT_TEST_CHECK — Confirm no assertion or snapshot changed in the edit that turned a test green.
AWAIT_EVERY_ASYNC_STEP_CHECK — Run the linter with `no-floating-promises` on the tests and confirm no error.
INJECT_COLLABORATORS_TO_MOCK_CHECK — Confirm no test spies on a function that the code under test calls from inside the same module.
ADVANCE_TIMERS_ASYNCHRONOUSLY_CHECK — Confirm tests of code that awaits between timers use the async advance functions.
