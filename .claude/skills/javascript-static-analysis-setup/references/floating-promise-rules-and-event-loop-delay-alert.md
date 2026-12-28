# Floating-promise rules and event-loop delay alert

OXLINT_TYPE_AWARE_WHEN_ESLINT_IS_SLOW — Slow is more than a few seconds; install `oxlint-tsgolint` in the project, where oxlint looks for it.
Wrong: drop the promise rules because ESLint is slow. Unawaited promises then reach production.
Check: the promise rules run in seconds.
Why: on webpack's 790 library files, oxlint 1.88 `--type-aware` took 1.16 seconds against 16.59, and both found the same 11 floating promises.

NO_UNNECESSARY_CONDITION_AND_REQUIRE_AWAIT_OFF — They would find few real bugs.
Wrong: gate on them. An agent fixes noise or learns to ignore the output.
Check: neither rule is in the gate.
Why: on webpack, `no-unnecessary-condition` raised 1,257 findings, and `require-await` flagged Express handlers that await nothing.

REQ_BODY_QUERY_PARAMS_PARSED_TO_JSDOC_TYPES — `@types/express` types `req.body` as `any`, which hides it from type-aware rules.
Wrong: use it unparsed. Those rules miss bugs, as they missed `rows.forEach(async …)` and an unawaited `Promise.all` built from it.
Check: each handler reads a parsed value.
Why: unparsed, the rules missed `rows.forEach(async …)` and an unawaited `Promise.all`.

MONITOREVENTLOOPDELAY_P99_ALERT_IN_PRODUCTION — Use `perf_hooks`; every static check was blind to CPU-heavy code and slow regular expressions.
Wrong: trust a clean static run. You miss CPU-heavy JavaScript, slow regular expressions, and helpers reached through objects or a computed `require`. Every check measured was blind to them.
Check: the alert exists.
Why: Use `perf_hooks.monitorEventLoopDelay` and alert on the 99th percentile.
