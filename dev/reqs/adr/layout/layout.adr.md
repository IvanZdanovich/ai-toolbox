# Layout — decisions

## layout.adr-2 — Constraints the app imports sit under `chrome-extension/`

- **status:** accepted
- **date:** 2026-09-14
- **context:** Constraint files are read by the app, the specs and the lint rules. Chrome loads only `chrome-extension/`, so a file the app imports from outside it resolves under Vitest but fails in the installed extension.
- **decision:** keep every constraints file the app imports in `chrome-extension/constraints/`; specs and rules import across into it. Rejected: a root `constraints/` copied in by a build step, which adds a build and a generated copy that can drift;
  repeating values in both places, which breaks one owner per boundary.
- **consequences:** one declaration per boundary, read at run time and at test time. Values that `package.json` and `manifest.json` copy are guarded by cross checks. Lint-only constraints are covered by layout.adr-8.
- **constraints:** every file in `chrome-extension/constraints/`
- **rules:** `dev/reqs/rules/shared.boundary.js`, `dev/reqs/rules/complexity.rules.js` read their values from constraints files
- **spec_changes:** architecture
- **specs_affected:** cross (`version.cross.spec.js`, `shortcut-commands.cross.spec.js`, `host-permissions.cross.spec.js`)
- **links:** downstream layout.adr-8

## layout.adr-5 — A browser smoke level under `dev/reqs/browser/`, run outside Vitest

- **status:** accepted
- **date:** 2026-09-14
- **context:** Every Vitest level runs in jsdom with `chrome.*` doubled, so none fails the way a real install does: a manifest Chrome refuses, a module path that resolves under Vitest but not in Chrome, a worker that never registers, a panel that
  boots with a console error.
- **decision:** add `dev/reqs/browser/<flow>.smoke.js`, driving a real Chrome with the unpacked extension through `dev/reqs/support/chrome-cli.driver.js`, run by Node's test runner (`npm run test:smoke`). The e2e flows use the same real-Chrome
  approach through `dev/reqs/support/playwright.driver.js`. Rejected: putting the cases in a folder Vitest collects, where they cannot run; relying on loading the extension by hand.
- **consequences:** install failures that jsdom cannot see now fail a check. The smoke run needs a local Chrome and the `chrome-devtools` CLI, so it is not in CI; the e2e suite is. The level is kept to a few load-bearing flows so it stays fast.
- **constraints:** none
- **rules:** `.claude/rules/browser-specs.md`
- **spec_changes:** architecture
- **specs_affected:** browser · e2e
- **links:** none

## layout.adr-7 — One `.spec.js` suffix, and case titles that name their subject in Gherkin

- **status:** accepted
- **date:** 2026-09-15
- **context:** specs used two suffixes, and case titles were free prose with no subject, so a failing line in the run output did not say which module owned it, and nothing enforced the convention.
- **decision:** every collected spec ends `.spec.js` with the level as an infix (bare for unit, `.integration.`, `.e2e.`, `.cross.`). Every title reads `Subject[.Component]: Given|When|Then <clause>` by depth, and the subject must match the file's
  base name. A lint rule enforces this, taking the subject from the file path. Rejected: a hand-kept list of module names, which falls behind the tree; stating the convention only in prose.
- **consequences:** the run output names the owner of every failure and can be filtered by module. Titles repeat the subject on every line; that repetition is what makes them searchable.
- **constraints:** none; the title patterns live in the rule, since nothing that ships must agree with them
- **rules:** `dev/reqs/rules/spec-titles.rules.js`
- **spec_changes:** architecture · implementation
- **specs_affected:** unit · integration · e2e · cross
- **links:** none

## layout.adr-8 — Only `chrome-extension/` ships; everything else sits in `dev/`

- **status:** accepted
- **date:** 2026-12-16
- **context:** specs, decisions, tools, test and Sonar configs sat at the repo root beside the extension, and two constraints files read only by lint rules (`complexity`, `shared`) sat inside `chrome-extension/`, so every install carried them.
- **decision:** `chrome-extension/` holds only what Chrome loads. `dev/` holds `reqs/` (specs, support, lint rules, decisions), `tools/`, `constraints/` for lint-only boundaries, `sonar/`, and the Vitest and Playwright configs, run through
  `--config`. Files that tools or the editor find only at the root stay there: `package.json`, `eslint.config.js`, and the Prettier, Stylelint, HTMLHint and editor settings. `npm run package` zips `chrome-extension/` into `dist/` for the store.
  Rejected: moving the extension to `src/`, which renames every path for no gain; moving every config into `dev/`, which stops the editor finding them.
- **consequences:** what ships and what does not is one folder apart, and the package holds only shipped files. The ai-core rule `lint-rule-files.md` is edited here to point at `dev/reqs/rules/`, so it differs from ai-core's copy and must be fixed
  again after an ai-core update.
- **constraints:** `MAX_FILE_LINES`, `MAX_FILE_LINES_SCOPE`, `SHARED_PUBLIC_ENTRIES`, `SHARED_CONSUMERS` (now in `dev/constraints/`)
- **rules:** `dev/reqs/rules/complexity.rules.js`, `dev/reqs/rules/shared.boundary.js` (import path only)
- **spec_changes:** architecture
- **specs_affected:** every spec moves from `reqs/` to `dev/reqs/`
- **links:** upstream layout.adr-2
