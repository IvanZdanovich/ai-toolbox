---
paths:
  - 'chrome-extension/**/*.js'
  - 'chrome-extension/**/*.css'
  - 'chrome-extension/**/*.html'
  - 'chrome-extension/manifest.json'
---

# Intent

Produce extension source that Chrome loads unchanged from `chrome-extension/`, with each module reached only through its public entry.
When entries conflict, choose the reading that works in the shipped extension over the one that only passes under Vitest.

# Steps

FLOW: MEASURE → [SPLIT] → [COVER] → EDIT

MEASURE — Measure the file's length against `MAX_FILE_LINES` before you change its logic.
Done when you know whether the edit keeps the file at or under the limit. The `max-lines` lint covers all of `chrome-extension/`. If you edit first, the change lands red and must be redone as a split.

SPLIT — Split a file that the edit would push over `MAX_FILE_LINES`, moving one concern into a new file beside it.
Done when both files are under the limit and every importer is updated. If you trim comments or blank lines to fit, the file returns to the limit at the next edit.

COVER — Cover a module that has no spec before you change its logic.
Done when a spec runs the code you are about to change. If you edit an uncovered module, it grows unverified, as `settings.js` and `content.js` did until the coverage floor was raised.

EDIT — Edit the code, then run `npm run lint` and `npx vitest run`.
Done when both pass. If you skip the run, a missing `.js` in an import or a broken path passes review and fails only in Chrome.

# Reasoning Principles

KEEP_RUNTIME_CODE_IN_PACKAGE — Keep every file the app imports at run time inside `chrome-extension/`, which Chrome loads as the unpacked extension.
That is why `chrome-extension/constraints/` sits here and not at the repo root. If the app imports a file from outside, it resolves under Vitest and is missing from the shipped extension. The cost is shared code living in the package folder.

WRITE_PLAIN_ES_MODULES — Write plain ES modules with no bundler, transpiler, or framework.
Chrome loads the repo's source as it is. If you use syntax or packages that need a build, shipping a one-line change first needs a build step this project does not have. The cost is giving up TypeScript, JSX, and npm packages at run time.

END_IMPORTS_WITH_JS — End every relative import, including `import()`, with `.js`, such as `from './storage.js'`.
Chrome's module loader guesses no extension and opens no folder index. If you write `./storage` or `./components`, ESLint stays green, but the extension fails with a 404 once loaded. The cost is typing the extension.

IMPORT_BY_RELATIVE_PATH — Import run-time code by relative path, and vendor a needed library into `chrome-extension/` as a `.js` file.
The package has no bundler, no import map, and no `node_modules`. If you import a package by name, it resolves under Vitest and fails in Chrome. The cost is updating vendored files by hand.

WIDEN_SHARED_ENTRY_ON_NEED — Widen `shared/index.js` or `shared/components/index.js` with an export when outside code needs something internal, rather than importing the internal file.
`dev/reqs/rules/shared.boundary.js` fails the lint on imports past those entries. If you work around it, the public surface grows where nobody reviews it. The cost is a visible change to the entry file.

EXPORT_ONLY_WHAT_CALLERS_USE — Export from a public entry only what an outside caller uses, by name, never with `export *`.
If you re-export everything, the surface grows without anyone deciding it, and it cannot shrink later without breaking callers. The cost is editing the entry for each new caller.

IMPORT_SIBLINGS_INSIDE_SHARED — Import files inside a `shared/` concept folder, such as `shared/ai/` or `shared/library/`, from each other directly.
These folders have no `index.js`, because `library/` and `agent/` use each other and folder entries would form an import cycle. If you add an `index.js` to one, an import between them reads a binding before it is set, and Chrome throws a `ReferenceError` at load. The cost is that the folder boundary is a convention, not a lint rule.

IMPORT_LIMITS_FROM_CONSTRAINTS — Import every limit, size, or count from `chrome-extension/constraints/`, rather than writing the number.
`shared/constants.js` re-exports them as `LIMITS` for existing callers and declares none itself. If you write the number in a module, it drifts from the constraint that the specs and lint rules check. The cost is an import line.

REQUEST_ACCESS_BEFORE_AWAIT — Request site access with `chrome.permissions.request()` in a click handler, before any other `await`.
Chrome grants the request only while it still counts the click. If you await storage or a fetch first, the request can fail with "must be called during a user gesture". The cost is ordering the handler around the request.

UPDATE_MANIFEST_ON_RENAME — Update every path in `manifest.json` in the same change that moves or renames the file it names.
The manifest names `.js`, `.html`, `.css`, and `.png` files as plain strings that no import or lint rule follows. If you rename a file without it, every gate passes, and the extension fails to load. The cost is checking the manifest on every rename.

GUARD_MANIFEST_COPIES — Guard every value `manifest.json` copies from code with a `dev/reqs/cross/*.cross.spec.js` check.
The manifest cannot import JavaScript, so its version and host list agree with the code only by luck. `version.cross.spec.js` and `host-permissions.cross.spec.js` show the pattern. If you add a copied value without a guard, a release ships with a mismatch. The cost is one cross check per copied value.

POSITION_SCROLL_CONTAINERS — Position a scroll container with `position: relative` when it holds an absolutely positioned child, such as an `.sr-only` element.
The child is placed against the nearest positioned ancestor. If the scroll container is not positioned, the child escapes it, and the whole page scrolls instead, as the side panel did. Following this costs nothing.

STOP_HIDDEN_ANIMATIONS — Stop an endless animation with `animation: none` while its element is hidden, rather than relying on `opacity: 0`.
A transparent element is still redrawn on every frame. If you leave hidden animations running, an idle side panel burns CPU, as it did with 14 of 17 animations unseen. The cost is a selector for each hidden state.

NAME_FILES_IN_KEBAB_CASE — Name every source file in kebab-case with a single `.js`, `.css`, or `.html` extension, after the thing it holds.
`template-manager.js` and `icon-helper.js` follow this, with `index.js` kept for public entries. If you add `.mjs`, `.ts`, or `.jsx`, the package needs a build step it does not have. The cost is a rename for files from other conventions.

KEEP_ONLY_SHIPPING_FILES — Keep only `.js`, `.css`, `.html`, `manifest.json`, and `icons/*.png` in `chrome-extension/`.
Everything here ships to users. If you add a README, a `.json` fixture, or notes, they ship too, with no tool checking them. Generated `chrome-extension/coverage/` is the one exception and is never edited. The cost is keeping docs in `dev/reqs/` or the repo root.

LOAD_PAGE_SCRIPTS_AS_MODULES — Load page scripts with `<script type="module" src="<name>.js"></script>`, with no inline script body.
The extension's content security policy rejects inline code. If you write a classic or inline script, it loses `import` or is blocked outright. Following this costs nothing.

PUT_SHARED_STYLES_IN_STYLES — Put a rule two pages share in `chrome-extension/styles/`, leaving a page's own CSS beside its HTML.
`sidepanel/sidepanel.css` holds the side panel's styles, and `styles/components.css` holds what both pages use. If you copy a shared rule into both pages, they drift apart. The cost is deciding which file owns a rule.

ADD_FILES_WHEN_NEEDED — Add a module's `.css`, `constants.js`, or `helpers.js` only once the module needs it.
If you scaffold files by convention, empty files pile up that nobody maintains. Following this costs nothing.

WRITE_WHY_IN_COMMENTS — Write in a module's comments why it exists, its contract, and its traps, not what the code already says.
If a comment restates a signature, it duplicates the code and goes stale at the next edit. The cost is fewer, longer comments.

RECORD_PIVOT_IN_DECISION_LOG — Record a decision-log entry in `dev/reqs/adr/` when you create, split, or merge a module, change a contract between modules, or choose a technology.
If you skip the entry, the next reader cannot tell why the module has its shape, and may undo it. Routine choices get no entry. The cost is a few minutes per pivot.

# Validation

END_IMPORTS_WITH_JS_CHECK — Search `chrome-extension/` for relative imports and `import()` calls, and confirm every specifier ends in `.js`.
IMPORT_BY_RELATIVE_PATH_CHECK — Confirm no import under `chrome-extension/` uses a bare package name.
WIDEN_SHARED_ENTRY_ON_NEED_CHECK — Run `npx eslint chrome-extension`, and confirm `shared.boundary.js` reports nothing.
EXPORT_STAR_CHECK — Search each `index.js` for `export *`, and confirm none appears.
LIMIT_LITERAL_CHECK — Confirm no limit, size, or count literal appears outside `chrome-extension/constraints/`.
UPDATE_MANIFEST_ON_RENAME_CHECK — Confirm every path string in `manifest.json` names a file that exists.
KEEP_ONLY_SHIPPING_FILES_CHECK — List `chrome-extension/` outside `coverage/`, and confirm it holds only the allowed file kinds.
MEASURE_CHECK — Run `npm run lint`, and confirm `max-lines` reports no file touched in the change.
