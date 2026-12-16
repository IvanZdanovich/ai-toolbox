---
paths:
  - 'dev/reqs/integration/*.integration.spec.js'
  - 'dev/reqs/integration-examples/*.examples.js'
---

# Intent

Produce integration specs that check the contract between real app modules, named for the module a failure would blame.
When entries conflict, choose the reading that keeps more app modules real and fewer user flows in this folder.

# Reasoning Principles

ASSERT_ON_THE_SEAM — Assert on what passes between real modules: the shapes they exchange, the order of their calls, and the errors they pass on.
Unit specs cannot see a renamed field, an unawaited promise, or an event with the wrong payload. If you re-assert one module's own logic here, both modules pass alone, and the seam between them ships unchecked. The cost is designing cases around contracts rather than functions.

DOUBLE_ONLY_THE_PLATFORM — Double only the platform, meaning `chrome.*`, network, clock, and storage from `dev/reqs/support/chrome-api.mock.js`.
The platform is what jsdom lacks. Every app module in the contract stays real. If you double one of them, the spec becomes a unit spec that asserts against its own mock. The cost is slower setup through real modules.

NAME_FILE_FOR_PRIMARY_MODULE — Name the file for the module whose contract a failure would blame, not the one it calls.
`background.js` is verified by `background.integration.spec.js`, even though storage is real too. If you name it for a collaborator, a failure points at the wrong owner. The cost is deciding ownership before writing.

NAME_PRIMARY_IN_TITLE — Name the primary module as the title subject, and say in the `Given` which modules are real.
`TemplateManager: Given the template manager against the real storage module` tells the reader the setup. If the subject is the collaborator, the run output names a module the failure only passed through. The cost is a longer `Given`.

JUSTIFY_FLOW_WITHOUT_PRIMARY — Justify in its header a spec named for a flow because it has no primary module.
`workflows.integration.spec.js` holds one library flow through four shared services. If you file such a spec under whichever module its first case touched, its other cases look misplaced. The cost is a header note. A second spec like this suggests the cases have a primary after all.

SEND_USER_JOURNEYS_TO_E2E — Send a multi-screen user journey to `dev/reqs/e2e/`, even when every module in it is real.
This level stops at the module contract. If you keep journeys here, `dev/reqs/integration/` slowly absorbs the e2e suite and stops naming a contract's owner. The cost is a slower Playwright case.

BOOT_MODULE_AS_CHROME_DOES — Boot a self-starting module with `vi.resetModules()`, then import it, fire its start event, and `vi.waitFor` a sign that it started.
`background.js` starts on import, and `sidepanel.js` on `DOMContentLoaded`, which exposes `window.aiToolboxSidePanel`. If you wait a fixed time instead, the spec races the module's own start and flakes. The cost is finding a sign to wait for.

LOAD_REAL_PAGE_MARKUP — Load the page's real `.html` with `fs`, mount its `<body>` without `<script>` tags, then import the page module.
`chrome-extension/sidepanel/sidepanel.html` is the markup the page module expects. If you write a DOM string by hand, a renamed container passes the spec against stale markup. The cost is reading a file in setup.

# Validation

DOUBLE_ONLY_THE_PLATFORM_CHECK — Confirm every app module the contract touches is imported for real, and only `chrome.*`, network, clock, and storage are doubled.
ASSERT_ON_THE_SEAM_CHECK — Confirm each case needs at least two real modules to agree; a case one module satisfies moves to `dev/reqs/unit/`.
PRIMARY_MODULE_CHECK — Confirm the file names one primary module, or names a flow and explains why in its header.
LOAD_REAL_PAGE_MARKUP_CHECK — Search the spec for `innerHTML =` with a literal page body, and confirm none appears.
