---
name: cookie-debugging
description: Use when diagnosing 401/403 errors, authentication redirects, session expiry, Cookie or Set-Cookie header problems, cookie banner consent, or SameSite, third-party, and partitioned cookie warnings. Not for building login code; use authentication-implementation.
---

# Intent

Produce the one cookie attribute or browser rule that explains an auth or consent failure, read from the surface that carries it.
When entries conflict or none applies, trust the request and response headers over any client-side read.

# Steps

FLOW: SCOPE → COLLECT → (TRACE | TEST) → [AUDIT] → CLOSE → VALIDATE

SCOPE — Scope the work to the live tab for an active session fault, or to `new_page` with a unique `isolatedContext` for consent, first-visit, and zero-cookie tests.
Done when the context is chosen and named, such as `"consent-audit-1"`. A clean context discards the session state being diagnosed, and the fault stops reproducing.

COLLECT — Collect `CookieIssue` entries with `list_console_messages` and `types: ["issue"]`, then requests with `includePreservedRequests: true`.
Done when Chrome's own verdicts and the relevant requests are listed, forcing traffic with a reload or `() => fetch(window.location.href)` if none is recent. A hand audit run first re-derives a verdict Chrome already gave.

TRACE — Trace a session fault by reading the `Cookie` header the endpoint received, then `Set-Cookie` on the earlier login response.
Done when one attribute from `CHECK_FIVE_REJECTION_CAUSES` is named as the block, or the cookie is shown sent. With one header only, a rejected cookie looks the same as one the server never set.

TEST — Test consent by recording cookies before the banner, clicking Decline or Reject All from a `take_snapshot` `uid`, and reading them again.
Done when the before and after sets are recorded and the test is repeated after revoking consent. If you leave this untested, a site that ignores withdrawal passes.

AUDIT — Audit with `lighthouse_audit` in `mode: "navigation"` with an `outputDirPath` when the native issues are silent.
Done when the `third-party-cookies` audit is pulled out by query. If you skip this, a third-party finding rests on console output that said nothing.

CLOSE — Close every isolated context the session opened with `close_page`.
Done when no isolated context is left open. If you leave it open, its cookies outlive the audit and skew the next one.

VALIDATE — Validate the diagnosis by running every check in `# Validation`, fixing each failure, and running them again until all pass.
Done when one full run passes every check.

# Reasoning Principles

READ_HTTPONLY_FROM_HEADERS — Read an `HttpOnly` cookie from the `Cookie` request header through `get_network_request`.
JavaScript cannot see an `HttpOnly` cookie at all. If you read it on the client, a live session cookie looks missing, and you investigate a fault that does not exist. The cost is finding a request that carries the cookie, which takes more calls than one script.

WRAP_COOKIE_STORE_IN_ASYNC — Wrap every client read as `async () => await cookieStore.getAll()`.
If you do not await it, `evaluate_script` hands back an unresolved promise, which reads as an empty jar.

REQUIRE_SECURE_CONTEXT — Require `https://`, `localhost`, or `127.0.0.1` for `cookieStore`, falling back to `() => document.cookie` on `http://`.
Outside a secure context the `cookieStore` global is undefined. If you call it there, the result also reads as no cookies. The cost is that the fallback shows names and values only, with no attributes.

TREAT_HTTPONLY_DELETE_AS_NOOP — Treat a JavaScript delete of an `HttpOnly` cookie as a no-op and open a fresh `isolatedContext` instead.
A fresh context starts without the old cookie. If you delete it with JavaScript, the call succeeds and changes nothing, so a test believes it started logged out while the session is live. The cost is that a fresh context loses every other cookie and stored value too.

CHANGE_COOKIES_WITH_COOKIE_STORE — Change a non-`HttpOnly` cookie with `cookieStore.set` and remove it with `cookieStore.delete`.
`document.cookie = "...; max-age=0"` works only on a matching path. If you run it from any other path, the cookie silently stays in place.

CHECK_FIVE_REJECTION_CAUSES — Check the five ways a cookie that was set is not sent.
`Path=/api` against a request to `/`, a `Domain` excluding the subdomain, `Secure` over plain HTTP, `SameSite` on cross-site navigation, and an elapsed `Max-Age`.

# Output Shape

NAME_SURFACE_OF_EACH_VALUE — Name the surface behind each value as request header, response header, or `cookieStore`.
If you leave out the source, an `HttpOnly` claim cannot be told apart from a client read that saw nothing.

NAME_ISSUE_FROM_SET — Name a cookie issue as `SameSiteNoneInsecure`, `ThirdPartyCookiePhaseout`, `SchemefulSameSite`, or `PartitionedCookies`.
If you leave the rule unnamed, a blocked cookie is reported with no rule behind it and no way to look the rule up.

REPORT_CONSENT_AS_DIFF — Report a consent result as the cookie set before the click against the set after it.
If you report a single list, conformance rests on a baseline nobody recorded. The cost is two reads with a page interaction between them.

NAME_ONE_BLOCKING_ATTRIBUTE — Name the one attribute that blocked a cookie and the request it was blocked on.
If you list every attribute as a suspect, the reader picks one at random. The cost is a second problem left unnamed until the first is fixed.

PULL_AUDIT_BY_QUERY — Pull the audit score, display value, and items out of the Lighthouse JSON with a one-liner.
If you load or paste the whole report, it buries the finding it contains. The cost is that a narrow query hides a finding the full report held.

# Validation

SCOPE_CHECK — Confirm consent and first-visit work ran in a named isolated context, and live-session work on the active page.
HTTPONLY_CHECK — Verify every `HttpOnly` value came from a request header rather than a client script.
ASYNC_CHECK — Confirm each `cookieStore` call was awaited inside an async arrow function.
CONSENT_CHECK — Verify cookies were recorded both before and after the consent click, and that only necessary ones remain after a decline.
TEARDOWN_CHECK — Confirm `close_page` ran for every isolated context opened.
CAUSE_CHECK — Verify a cookie reported as blocked names the attribute and the browser issue that explains it.
