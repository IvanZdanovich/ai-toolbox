# Access log, referrer, and HMAC pseudonymous ids

ACCESS_LOG_WITHOUT_QUERY_NO_PERSONAL_DATA_IN_PATH — Strip or hash the query string; most servers and CDNs log it by default.
Wrong: keep that default. A reset link and a lookup by email both land in the log.
Check: a reset link leaves no token in the log.
Why: uvicorn 0.54 prints the full path and query by default, and most servers and CDNs behave the same.

REFERRER_POLICY_STRICT_ORIGIN_WHEN_CROSS_ORIGIN — Set it, or a stricter one, on every page that has a personal URL.
Wrong: a page uses `unsafe-url`. The full URL leaks.
Check: the response has the header.
Why: Chromium 156 and WebKit 27.2 already send only the origin cross-site by default, and older clients may not.

ID_PSEUDONYMISED_BY_HMAC_WITH_SERVER_KEY — Store and rotate the key; the result is still personal data.
Wrong: use a plain hash. A dictionary of common emails reverses it.
Check: no id is hashed without a key.
Why: one CPU core tried 3.2 million SHA-256 hashes a second and found a fake email in 0.66 seconds. A 5-million-name dictionary found nothing against HMAC-SHA256.
