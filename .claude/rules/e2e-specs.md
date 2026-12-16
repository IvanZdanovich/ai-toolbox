---
paths:
  - 'dev/reqs/e2e/*.e2e.spec.js'
  - 'dev/reqs/e2e-examples/*.examples.js'
  - 'dev/reqs/support/*.selectors.js'
  - 'dev/reqs/support/*.commands.js'
  - 'dev/reqs/support/*.localization.js'
  - 'dev/reqs/support/playwright.driver.js'
  - 'dev/playwright.config.js'
---

# Intent

Produce a few e2e specs that drive the shipped side panel in a real Chrome as a person would, asserting only what they see.
When entries conflict, choose fewer cases and the reading that keeps app internals out of reach.

# Reasoning Principles

DRIVE_ONLY_USER_SURFACES — Drive the flow through clicks and typing, and import nothing from `chrome-extension/` except a constraint.
A user reaches the extension only through its UI. If a case imports a module or writes a storage key to set up or inspect state, it becomes an integration spec in disguise. A constraint may be imported, to state the boundary the UI must hold. The cost is slower setup through the UI.

KEEP_CASES_LOAD_BEARING — Keep a case only when its breakage would be an outage a user sees.
This level is the slowest and the flakiest. If you add breadth here, the widest level becomes the slowest one, and lower levels stop narrowing failures to a module. The cost is coverage that must be written lower down.

RUN_FLOW_AS_ONE_SEQUENCE — Run a flow's steps in order against one open panel, with `test.describe.configure({ mode: 'serial' })`.
Put the action in each `When` block's `beforeAll` and the assertions in its `Then` cases. A person does not start over between steps. If you rebuild the world for each case, the flow is never tested as a flow. The cost is that one failing step skips the rest.

GO_THROUGH_SUPPORT_LAYERS — Go through `dev/reqs/support/` commands, selectors, and `en.localization.js` to set up, drive, and read the panel.
These files absorb markup and wording changes in one place. If you write raw selectors, quoted UI text, or storage writes in a case, every markup rename rewrites the suite. The cost is a support entry for each new surface.

SPLIT_SUPPORT_BY_WHAT_CHANGES — Split support by what changes: addresses in `<page>.selectors.js`, deeds in `<page>.commands.js`, copy in `<language>.localization.js`, and the browser in `playwright.driver.js`.
A markup rename, a reworded flow, and a translation arrive separately and from different people. If you merge them into one page object, one file churns on every UI change. The cost is three files per page.

NAME_COMMAND_FOR_DEED — Name a command for the deed and its surface, such as `sidePanel_CreateTemplate`, and return what the case asserts on.
The command waits until the UI has settled, so the case can assert at once. If a command asserts inside itself, the requirement moves into support, where no reader looks for it. The cost is a return value per command.

KEEP_LOGIC_IN_SUPPORT — Keep branching, retry counts, and waiting in `dev/reqs/support/`, and keep each case to arrange, act, and assert.
A case should read as the flow. If a case holds loops and waits, it reads as a program, and a failure names a line rather than a rule. The cost is more support code.

USE_DEMO_PROVIDER_WITH_RETRY — Use the demo provider, and retry a run rather than assert on one attempt.
The demo provider needs no API key, and it fails a share of calls set by `MOCK_FAILURE_RATE` by design. If you use a real provider, the level depends on a secret and on someone else's uptime. If you assert on one attempt, it goes red for a fault it was built to show. The cost is slower runs.

NAME_FLOW_FOR_USER_OUTCOME — Name the file and every case for an outcome a user recognises, such as "a draft survives a reload".
The actor is the subject at this level. If you name the modules the flow passes through, the suite reads as a second integration tree. The cost is finding user words for each case.

WRITE_TITLE_FROM_ACTOR — Write the `Given` as the user's situation, the `When` as what they do, and the `Then` as what they see.
`TemplateLifecycle: Given a first-time user with the side panel open` / `When the user writes a template and saves it`. If a title names a module, the actor disappears from the one level written for them. The cost is rewording titles in user terms.

# Validation

DRIVE_ONLY_USER_SURFACES_CHECK — Search each case for imports from `chrome-extension/`, and confirm only `constraints/` files appear.
GO_THROUGH_SUPPORT_LAYERS_CHECK — Search each case for quoted CSS selectors and quoted UI copy, and confirm none appears.
RUNNER_CHECK — Run `npx playwright test --list` and `npx vitest list --filesOnly`, and confirm every `dev/reqs/e2e/` file is in the first list only.
KEEP_CASES_LOAD_BEARING_CHECK — Confirm each case names a failure a user would see, and that coverage a lower level could hold has moved there.
BREAK_E2E_CHECK — Confirm each case was seen failing against a break only the shipped UI shows, such as removing the name field's `maxlength`.
