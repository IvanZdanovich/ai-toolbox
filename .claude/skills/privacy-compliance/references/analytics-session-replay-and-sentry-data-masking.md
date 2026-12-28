# Analytics, session replay, and Sentry data masking

SDK_IP_CAPTURE_OFF — Do it in analytics and error SDKs unless the product needs the address, which is personal data.
Wrong: keep the defaults. Sentry browser sends the IP address, and an Amplitude event carries `ip: $remote`, which its server fills in.
Check: no event carries an IP address.
Why: Sentry browser sends it by default, and an Amplitude event carries `ip: $remote`, which its server fills in.

ANALYTICS_EVENT_PSEUDONYMOUS_ID_COARSE_VALUES — Never send raw emails, names, or free-text input.
Wrong: send a search box value as `search_term`. It carries whatever the user typed.
Check: no event has a free-text property.
Why: Amplitude 2.48 sends page-view and form-start events by default.

SESSION_REPLAY_MASKS_RENDERED_TEXT_NOT_ONLY_INPUTS — Or exclude screens that show personal data.
Wrong: rely on input masking. Page text still leaks. posthog-js 1.438.12 sent the seeded name, address, and card text, but not the typed note. LogRocket 12.4 sent all of them, including the typed input.
Check: session replay masks text on screens that show personal data.
Why: with input masking, posthog-js 1.438.12 sent the seeded name, address, and card text. LogRocket 12.4 sent the typed input too.

SENTRY_REPLAY_MASKALLTEXT_INPUTS_BLOCKMEDIA_TRUE — Keep `maskAllText`, `maskAllInputs`, and `blockAllMedia` at their defaults, and unmask single elements with a selector.
Wrong: set all three to false. Every one of those values is sent.
Check: none of the three is set to false.
Why: In the test, default Sentry Replay uploaded 31 KB with no seeded name, address, card, or typed text.

ERROR_EVENT_URL_MESSAGE_BREADCRUMBS_SCRUBBED — Do it in the tracker's hook, and check the replay event too.
Wrong: delete only the request in `beforeSend`. An email stays in the breadcrumb query and the error message.
Check: the error tracker hook removes personal data from messages, URLs, and breadcrumbs.
Why: in @sentry/node 11.8.0, `sendDefaultPii: true` added the query string.
