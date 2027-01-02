---
name: web-security-development
description: Use when adding or changing a web app or HTTP API route, auth or token code, cookies, CORS, security headers, uploads, or outbound URL calls, or writing security tests or schemathesis or ZAP scans. Not for designing threats, use threat-modeling; or for checking a running app from outside, use web-app-security-testing.
---

# Intent

Produce web changes where every defence the change relies on has a test in the project's suite that fails when the defence is removed.
When entries conflict or none applies, choose the reading that tests with a second identity or a rejected input over trusting a scanner, coverage, or a review.

# Steps

FLOW: LIST → TEST → FAIL → SCAN → REPORT ↺ TEST

LIST — List the threats in the diff: callers and object owners of each route, where each input goes, each outbound call, and each changed trust setting.
Done when each threat names the defence that stops it. Tests written before the list cover the code that was easy to test, not the threats.

TEST — Test each defence with a test named after it, using a second tenant, an admin, a bad token, or a hostile input.
Done when every threat on the list has a test and all tests pass.

FAIL — Fail each new test once by disabling only its defence, run that test alone, then restore the defence.
Done when every new test failed without its defence and passes with it. A security test that never failed may pass on any code.

SCAN — Scan with `ruff check --select S`, schemathesis with two peers, and any ZAP plan, then compare the findings with the main branch.
Done when every finding that the main branch lacks is fixed, turned into a test, or suppressed with a reason. Return to TEST for each finding a test can reproduce.

REPORT — Report each new test with its defence and the failing line from the FAIL run, and list every security test, scanner rule, or suppression changed.
Done when a reviewer can see each defence's red line and each weakened check.

# References

The change decodes tokens, logs users in, or uses OAuth: `references/token-rejection-pkce-cookie-and-login-limit-tests.md`
The app sends pages or sets cookies: `references/content-security-policy-headers-and-csrf-tests.md`
The app stores files from users: `references/file-upload-size-name-and-image-metadata-tests.md`
Setting up ZAP or schemathesis, or judging a review or coverage: `references/zap-schemathesis-and-security-review-limits.md`

# Reasoning Principles

AUTHORIZATION_TESTED_FIRST_WITH_TWO_TENANTS — Broken access control is first in the OWASP Top 10 of 2025.
Wrong: start with XSS and headers. The route that shows another customer's orders stays untested.
Check: the first security test uses two tenants.

EVERY_ID_ROUTE_CALLED_AS_OTHER_TENANT_PER_VERB — Do it once for each verb the route supports.
Wrong: rely on scanners. ZAP, schemathesis, ruff, and semgrep all missed a removed owner check on update or delete.
Check: every route with an object id appears in the matrix once per verb it supports.

OBJECT_ID_IN_BODY_OR_QUERY_ALSO_IN_MATRIX — Search the request models for fields that name another object.
Wrong: list only routes with an id in the path. A POST with `order_id` in its body added a line to another tenant's order.
Check: each id field in a body, query, or file import has a call with another tenant's id.

OBJECT_UNCHANGED_ASSERTED_AFTER_REFUSED_WRITE — Read the stored state in the test, as well as the refusal status.
Wrong: check only the status. A handler can return 404 after it applied the update.
Check: every refused-write test asserts the stored object is unchanged.

LIST_AND_SEARCH_COMPARED_BY_EXACT_IDS_PER_CALLER — schemathesis probes reads by id only, so lists need their own test.
Wrong: check only the length. A list route that dropped its owner filter passed a length check and every scanner.
Check: every list or search route has a test comparing the exact ids returned to each tenant.

ADMIN_ROUTE_CALLED_AS_USER_EXPECTS_403 — Put it in the same test that calls it as an admin.
Wrong: trust scanners. Every scanner tried missed a removed role check.
Check: every admin route has both calls.

AUTHZ_IN_HANDLER_OR_DATA_LAYER_NOT_ONLY_MIDDLEWARE — A shared dependency keeps the repeated check short.
Wrong: check only in middleware. In Next.js, CVE-2025-29927 let one request header skip it, until 14.2.25 and 15.2.3.
Check: the route refuses with the middleware off.

NEXTJS_SERVER_ACTION_CHECKS_USER_AND_OWNER_INSIDE — The Next.js docs say each `"use server"` function can be reached by a direct POST request.
Wrong: rely on the login redirect of the page that shows the button. That redirect only decides what is drawn, so a direct call still runs.
Check: each Server Action reads the session and checks the object's owner before it changes data.

RESPONSE_MODEL_DECLARED_AND_WHOLE_BODY_ASSERTED — Do it on every route that returns user data.
Wrong: return the stored dict, as one FastAPI route did. Fields leak, and a status assertion still passes.
Check: every route returning user data declares a response model and its test asserts the whole body.
Why: FastAPI skips the model when the handler returns a `JSONResponse`, so a password hash went out despite it.

UNKNOWN_WRITE_FIELDS_FORBIDDEN — Set `extra="forbid"` in a base class for every write model, because nested models do not inherit it.
Wrong: allow unknown fields. A PATCH that accepts a `tenant` field can move an order to another tenant.
Check: an unknown field gets 422, at the top level and inside a nested object.

JWT_ALGORITHMS_FIXED_IN_CODE_NOT_FROM_HEADER — RFC 8725 and the PyJWT docs both warn about this.
Wrong: read the algorithm from the token header. An attacker can pick a weak one.
Check: the decode call passes a constant list.

JWT_AUD_EXP_SUB_REQUIRED_ON_DECODE — Pass `audience=` and `options={"require": [...]}` in PyJWT 2.15.
Wrong: turn off `verify_aud` to make a failing token work, as agents do. The audience goes unchecked.
Check: no token decode passes `verify_aud`, `verify_signature`, or `verify_exp` as false.

UNKNOWN_ORIGIN_GETS_NO_ALLOW_ORIGIN_HEADER — Assert too that the app origin does get `Access-Control-Allow-Origin`.
Wrong: accept any origin with credentials to fix a browser error. Every scanner tried passed that policy.
Check: `https://evil.example`, `null`, and a lookalike such as `https://appXexample.com` get no such header.
Why: the regex `https://app.example.com` refused the first origin and accepted the lookalike, because its dots match any character.

OUTBOUND_URL_ALLOWLISTED_AND_CHECKED_ADDRESS_USED — Resolve the name, check every address, connect to the checked one, and check each redirect again.
Wrong: check only the first URL. `requests` followed a redirect from an allowed host to an internal server; httpx did not.
Check: tests send private and non-https targets, and a redirect to a private one.
Why: Python's `is_private` is False for 100.64.0.1. `is_global` is True for 224.0.0.1 and for 64:ff9b::a9fe:a9fe, which holds 169.254.169.254.

# Output Shape

ROUTE_MATRIX_PARAMETRIZED_LIST — A new route is then one new line, and the owner's call proves that the route exists, as below.
Wrong: assert only the 404. A row with a misspelt path passes forever, because every unknown path gives 404.
Check: every id route is a row.

```python
OBJECT_ROUTES = [("GET", "/orders/{id}", None), ("PATCH", "/orders/{id}", {"qty": 9}), ("DELETE", "/orders/{id}", None)]


@pytest.mark.parametrize(("method", "path", "body"), OBJECT_ROUTES)
def test_other_tenant_cannot_touch_order(client, method, path, body):
    response = client.request(method, path.format(id=ALICE_ORDER), headers=auth("bob"), json=body)
    assert response.status_code == 404
    assert ORDERS[ALICE_ORDER] == ORIGINAL_ALICE_ORDER
    owner = client.request(method, path.format(id=ALICE_ORDER), headers=auth("alice"), json=body)
    assert owner.is_success
```

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used, here and in the reference files read.
TEST_WEAKENED_CHECK — Confirm no security test, assertion, scanner rule, or suppression was loosened together with the code it guards without a stated reason.
RUN_BASICS_SCRIPT_CHECK — Run `python3 -I references/check_basics.py <changed paths>`, and fix each rule it reports or write the reason beside `basics-ok`.
