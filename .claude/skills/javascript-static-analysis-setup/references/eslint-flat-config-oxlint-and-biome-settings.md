# ESLint flat config, oxlint, and Biome settings

SOURCETYPE_COMMONJS_FOR_CJS_MODULE_FOR_JS_MJS — This is for an ES module package.
Wrong: write a single `**/*.js` block. It skips `.cjs` and `.mjs` files, or parses them with the wrong globals.
Check: the lint config covers `.js`, `.cjs`, and `.mjs`, with `commonjs` source type for `.cjs`.
Why: The seeded `eval` in a `.cjs` job was found only when its extension was in scope.

ESLINT_PLUGIN_N_PROMISE_SECURITY_ADDED — Add them to `@eslint/js` recommended.
Wrong: keep `security/detect-non-literal-fs-filename` and `security/detect-object-injection` on. They made 4 false alarms.
Check: all three are pinned.
Why: the three took ESLint from 5 to 16 of 52 seeded defects, such as `new Buffer`, command injection, and unsafe regular expressions.

UNICORN_RULES_SINGLY_NOT_PRESET — Pick each eslint-plugin-unicorn rule for a defect it stops.
Wrong: enable the whole preset. You get mostly noise.
Check: the config does not use its preset.
Why: the preset added 62 false alarms for 1 new defect on 313 lines.

OXC_NO_ASYNC_ENDPOINT_HANDLERS_OFF_ON_EXPRESS_5 — Express 5 forwards a rejected handler promise to `next(err)`.
Wrong: keep it on. It fires on every async route, though each is safe.
Check: the rule is on only for Express 4.

OXLINT_PLUGINS_NAMES_EVERY_USED_PLUGIN — A `plugins` list replaces the defaults.
Wrong: leave out `typescript`. Every `typescript/*` rule is dropped without a warning. oxlint then exited 0 on a planted floating promise.
Check: every rule prefix in the oxlint config appears in its `plugins` list.
Why: without `typescript` in it, oxlint exited 0 on a planted floating promise.

OXLINT_ENV_REPEATED_IN_EXTENDING_CONFIG — `extends` carries plugins and rules but not `env`.
Wrong: rely on it for `env`. `no-undef` reports `process`, `Buffer`, and `fetch`.
Check: `no-undef` accepts `process`, `Buffer`, and `fetch`.

BIOME_JSON_AT_PROJECT_ROOT — Biome reads its file set and import graph from the config's folder, so avoid `--config-path`.
Wrong: place it elsewhere. Biome then checks no files, or its type-aware and import-cycle rules go silent.
Check: the run prints the expected file count.
