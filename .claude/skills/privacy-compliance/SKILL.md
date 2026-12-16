---
name: privacy-compliance
description: Use when building or changing features that collect, store, log, share, or delete personal data - sign-up fields, analytics, logging, exports and deletion, retention jobs, or third-party sharing - for products with EU or California users. Not for secrets; use secrets-management.
---

# Intent

Produce features that collect only the personal data their purpose needs, send nothing to third parties before consent, keep data only as long as stated, and can answer access, deletion, and opt-out requests across every copy.
When entries conflict or none applies, choose collecting and keeping less data. This guidance supports compliance work and is not legal advice.

# Reasoning Principles

RECORD_PURPOSE_PER_FIELD — Record the purpose of each new personal-data field, and collect only what that purpose needs.
GDPR Article 5 requires data "limited to what is necessary" for "specified, explicit and legitimate purposes", and Article 5(2) makes the controller show compliance. If you add a field "in case", it has no purpose to defend. The cost is a short note in the schema or the change description.

CHOOSE_LAWFUL_BASIS_PER_PURPOSE — Choose one lawful basis for each purpose before writing the code, and write it next to the field.
Usually: contract for orders and login, legal obligation for tax records, consent for marketing, ads, and non-essential cookies. Fraud and security logs use legitimate interests with a written balance test. Only consent can be withdrawn, so build the withdrawal path. If you change the basis later, it does not repair missing consent.

SET_RETENTION_PER_STORE — Set a retention period for every store of personal data, including logs, events, and exports, and enforce it with a scheduled deletion or TTL.
Article 5 forbids keeping identifiable data "longer than is necessary". If you write retention only in a policy, nothing is deleted. In a seeded app, event, log, and search stores had no purge job, and no scanner flagged them. The cost is a cleanup job per store.

LOG_PSEUDONYMOUS_IDS_ONLY — Log pseudonymous user ids, and keep names, emails, phone numbers, and full request bodies out of logs and error reports.
Logs are copied to many systems, kept long, and read by many people. If you log personal fields, each one multiplies the deletion and breach scope. The cost is joining ids to users when debugging.

STRIP_QUERY_IN_ACCESS_LOGS — Strip or hash query strings in access logs, and keep personal data out of URL paths.
uvicorn 0.54 prints the full path and query by default, and most servers and CDNs behave the same. If you keep that default, a reset link and a lookup by email both land in the log. The cost is less detail when debugging a request.

KEEP_PERSONAL_DATA_OFF_URLS — Keep emails, names, and tokens out of URL paths and query strings.
URLs go to access logs, proxies, and every analytics script on the page. Use POST bodies or opaque ids. If you put an email or token in a URL, vendors can receive it. Seven of nine tested SDKs sent the full page URL, with both, on first load. The cost is reworking some links.

SET_REFERRER_POLICY_HEADER — Set `Referrer-Policy: strict-origin-when-cross-origin` or stricter on every page that has a personal URL.
Chromium 156 and WebKit 27.2 already send only the origin cross-site by default. The header makes the safe value explicit and survives older clients. If a page uses `unsafe-url`, the full URL leaks: Chromium 156 sent it, with the email and token, to a third-party image.

TREAT_HASHES_AS_PERSONAL_DATA — Treat hashed emails, user ids, and device ids as personal data, not as anonymous.
GDPR Recital 26 and the CJEU ruling in EDPS v SRB (4 September 2025) agree on one limit. Pseudonymised data is anonymous only for a recipient who cannot re-identify the person. If you send hashed emails to an ad platform as anonymous, it matches them by design. The cost is applying retention and sharing rules to hashed fields.

USE_KEYED_HASH_FOR_IDS — Use a keyed HMAC, with the key kept on your server, to pseudonymise ids rather than a plain hash.
A 5-million-name dictionary found nothing against HMAC-SHA256 with a secret key, though the result is still personal data. If you use a plain hash, it can be reversed. One CPU core tried 3.2 million SHA-256 hashes a second and found a fake email in 0.66 seconds. The cost is key storage and rotation.

DISABLE_IP_CAPTURE_IN_SDKS — Disable IP address capture in analytics and error SDKs unless the product needs it.
An IP address is personal data. If you keep the defaults, Sentry browser sends the IP address, and an Amplitude event carries `ip: $remote`, which its server fills in. The cost is coarser location reports.

LOAD_SDKS_AFTER_CONSENT — Load analytics, replay, and ad SDKs only after consent, not with an opt-out flag set at startup.
If you only set an opt-out flag at startup, requests still leave. With `opt_out_capturing_by_default`, posthog-js 1.438.12 sent a device id and time zone in a flags request. It also wrote a cookie and local storage. Google consent mode denied still sent a ping with the full URL and a client id. The cost is a small loader.

GET_CONSENT_FOR_TRACKERS — Get consent before setting non-essential cookies or local storage for analytics and ads in the EU and UK, whatever GDPR basis the processing uses.
ePrivacy Article 5(3) covers any access to the user's device, and EDPB Guidelines 2/2023 (16 October 2024) apply it to pixels and identifiers. If you rely on "legitimate interest", it does not cover an analytics cookie. The cost is lost data from users who decline.

USE_STATS_EXEMPTION_NARROWLY — Use the UK consent exemption for statistics only when data stays first-party and serves site statistics alone.
The Data (Use and Access) Act 2025 added PECR exemptions, and the ICO published final guidance on 29 April 2026. Users need a free way to object. EU law has no such general exemption. If you use data for advertising, cross-site tracking, or sharing with a vendor, it stays outside the exemption.

MAKE_REJECT_EQUAL_TO_ACCEPT — Make rejecting and withdrawing consent take no more steps than accepting, and show both on the first layer.
California rules in force from 1 January 2026 require equal choice. If you hide the reject option, regulators can fine you. On 3 September 2025 the CNIL fined Google 325 million euros and Shein 150 million euros over cookie consent; Shein hid it. The cost is a lower opt-in rate.

STORE_CONSENT_WITH_PROOF — Store each consent decision with its time, notice version, and purposes, and re-ask when the purposes change.
Article 7(1) makes the controller able to show consent. If you store a bare boolean, it cannot show what the user saw. The cost is one small table and a version number on the notice.

GATE_SERVER_TAGS_ON_CONSENT — Gate server-side tag forwarding on the same consent state as client tags.
ePrivacy covers storing or reading anything on the user's device. Forwarding personal data to a vendor still needs a lawful basis. If you move the call to your server, that does not remove the need for consent; server-side tagging mostly hides the endpoint from blockers.

DECIDE_TRACKING_BY_NEED — Decide tracking in this order: no tracking, then first-party aggregate counts, then consent-gated tools.
Each step down collects less and removes a banner duty. First-party counts from server logs with the query string removed need no third party. Pick a consent-gated vendor only for a question the first two cannot answer. The cost is slower product analysis.

TREAT_GPC_AS_OPT_OUT — Treat a `Sec-GPC: 1` header or `navigator.globalPrivacyControl === true` as an opt-out of sale and sharing for California users.
The California Attorney General says GPC must be honoured, and California requires browsers to offer the signal from 1 January 2027. Gate each integration in your own code. If you leave it to SDKs, little changes: seven of eight tested SDKs that sent requests did not change their traffic. Only the Clarity library stopped.

ACCEPT_OPT_OUT_UNVERIFIED — Accept opt-out and do-not-sell requests without asking the person to verify an email or create an account.
Verification fits access and deletion requests, where a false requester gets data. An opt-out gives a requester nothing to steal. If you require verification first, regulators may act. Reports say the CPPA fined Ford 375,703 dollars in March 2026, partly for requiring email verification before an opt-out.

SEND_MINIMAL_ANALYTICS_EVENTS — Send analytics events with pseudonymous ids and coarse values, never raw emails, names, or free-text input.
Analytics tools copy events to third parties, and Amplitude 2.48 sends page-view and form-start events by default. If you send a search box value as `search_term`, it carries whatever the user typed. The cost is less detail in product analytics.

DEFAULT_PUSH_TEXT_TO_GENERIC — Default push titles and bodies to generic text, such as "New message", keep only ids in `data`, and make previews opt-in.
Push text passes through Expo, FCM, or APNs and shows on a locked screen, and the server cannot see the device's preview setting. If an agent works unguided, previews can default on: one did so in two runs, and kept the sender as the title with previews off. The cost is plainer notifications until the user opts in.

STRIP_QUERY_FROM_SDK_URLS — Strip the query string and fragment from the page URL before any SDK reports it.
GA4 `page_location` without the query worked. If you skip this, the URL leaks: seven of nine tested SDKs sent it with the seeded email and token on first load. A posthog-js sanitiser for `$current_url` alone left `$session_entry_url`; rewriting every string property cleaned it. The cost is lost campaign parameters unless you allowlist them.

MASK_TEXT_IN_SESSION_REPLAY — Mask rendered text, not only inputs, in session replay tools, or exclude screens that show personal data.
If you rely on input masking, page text still leaks. posthog-js 1.438.12 sent the seeded name, address, and card text, but not the typed note. LogRocket 12.4 sent all of them, including the typed input. The cost is less useful replays.

KEEP_SENTRY_REPLAY_MASKED — Keep Sentry Replay `maskAllText`, `maskAllInputs`, and `blockAllMedia` at their default true values.
In the test, default Sentry Replay uploaded 31 KB with no seeded name, address, card, or typed text. Unmask single elements with a selector instead. If you set all three to false, every one of those values is sent. The cost is replays full of masked blocks.

SCRUB_ERROR_EVENT_PARTS — Scrub URLs, messages, and breadcrumbs in the error tracker hook, not only the request body.
In @sentry/node 11.8.0, `sendDefaultPii: true` added the query string. If your `beforeSend` only deletes the request, an email stays in the HTTP breadcrumb query and the error message. In the browser, a deep scrub hook missed the replay event, which kept the page URL. The cost is a hook to maintain.

LIST_SDKS_FOR_STORE_FORMS — List every SDK and the data it sends, and fill the Apple and Google Play privacy forms from that one list.
Google counts data sent by SDKs as yours, and you alone answer for the form. Apple requires a privacy manifest for required-reason APIs since 1 May 2024, SDK use included. If a form disagrees with real traffic, you risk rejection. The cost is keeping the list current.

ASK_ATT_ONLY_WHEN_TRACKING — Ask for App Tracking Transparency permission only when the app links data with other companies' data for advertising or measurement.
Apple also counts sharing data with a data broker as tracking, and requires the prompt to read the advertising id. Without permission, that id is all zeros. A privacy manifest that lists tracking domains does not replace the prompt. If you show a prompt with no tracking behind it, it adds friction for nothing.

KEEP_TRANSFER_FALLBACK_READY — Keep standard contractual clauses signed with each US vendor, even when it lists the EU-US Data Privacy Framework.
The General Court upheld the framework on 3 September 2025, and the appeal (case C-703/25 P) is pending. If you rely on the framework alone and the Court of Justice annuls it, transfers need another tool the same day. The cost is paperwork per vendor.

SIGN_AGREEMENT_PER_VENDOR — Sign a data processing agreement with every vendor that receives personal data, and list the vendor and its data.
Article 28 requires a contract with each processor, and replay, analytics, and error tools are processors. If you use a free tier with no signed agreement, it still counts as sharing. The cost is reading each vendor's terms.

PROTECT_CHILD_ACCOUNTS — Protect users who may be children by turning off profiling, ad tracking, and public visibility by default.
GDPR Article 8 sets 13 to 16 as the age for consent depending on the country, COPPA covers under 13, and the UK Children's Code expects high privacy by default. The amended COPPA rule applied from 22 April 2026. Do not collect extra data just to check age.

KEEP_STORES_LIST_IN_REPO — Keep the list of personal-data stores and vendors in the repository, and fail the build when a new table or SDK is missing from it.
Deletion and access requests depend on knowing every copy, and a list in code is reviewed with the change. If the build does not check it, agents and developers add tables and SDKs without telling anyone. The cost is a small check and a file to edit.

ADD_DELETION_WITH_NEW_STORE — Add the deletion and export path in the same change that adds a store of personal data.
If you add the path later, you miss the copies nobody remembers. In the seeded app, the delete route left the event log and the search index. It cleared only the user table, and only a canary test saw it. The cost is a larger first change.

MAKE_REQUESTS_REACH_ALL_STORES — Make access and deletion requests reach every store that holds the user's data, including vendors, within one month.
GDPR Article 12 sets one month, extendable by two with notice. Keep each vendor's deletion route in the runbook. If you delete only in your database, replay, analytics, and error vendors still hold copies. The cost is an inventory and a path per store.

PLAN_PHYSICAL_ERASURE — Plan physical erasure: a database DELETE hides a row, and the bytes stay until a rewrite and until the log files rotate.
In PostgreSQL 18.6, a deleted email stayed in the table file, the index file, and the write-ahead log. If you run only a plain VACUUM, it stays in the table and index files; only VACUUM FULL removed it from them. The log kept it longer. The cost is a rewrite job.

ANSWER_ERASURE_INCLUDING_BACKUPS — Answer erasure requests by deleting live data and putting backup copies beyond use until they expire on schedule, and say so in the response.
The UK ICO accepts that backups cannot always be overwritten at once, but expects the data to be unused until normal rotation replaces it. If a restore brings deleted users back, it breaks the promise, so replay deletions after a restore. The cost is a deletion log to re-apply.

VERIFY_REQUESTER_IDENTITY — Verify the requester's identity before answering an access request, using the account's own login rather than details anyone can find.
An access request is a way to obtain someone's full data by impersonation. Requests from a signed-in session need no more proof. If you reply to an email address alone, the reply can itself be a breach. The cost is friction for users who lost account access.

TEST_DELETION_WITH_CANARY_USER — Test deletion and logging with a canary user: send known fake values through the app, delete the account, then search every store and log for them.
The probe needs a running app. If you rely on code reading or secret scanners, defects stay hidden, such as a store the delete route skips. On a seeded app with 25 defects, this probe found 11, and no secret scanner found any. The cost is a test environment.

SCAN_CODE_FOR_PII_SINKS — Scan code with `python3 -I references/privacy-code-check.py <dir>` for personal data in logs, URLs, analytics, replay, and cookies, and read each finding.
A rules script found 24 of 25 seeded defects with no false alarms on the fixture, but its rules were written for that fixture. If you expect the same on real code, you will be disappointed. On Ghost (4,644 files, 3.3 seconds), about three of 11 findings deserved a look. The cost is review time, so treat it as triage.

RUN_PRECONSENT_NETWORK_AUDIT — Run `node references/preconsent-audit.mjs <url>` on each page type before any consent click, and fail the build on any third-party request or stored key.
The script passed a clean page, and failed pages with a tag, a PostHog opt-out flag, and a cookie. It hides the bot signals that make posthog-js send nothing. If you rely on review and vendor dashboards, they miss config and flags calls that leave before any event. The cost is one browser test per page type.

TREAT_EXPOSURE_AS_BREACH — Treat any exposure of personal data, including a wrong recipient or a log leak, as a possible breach to assess.
Article 4(12) covers accidental disclosure, not only attacks. The assessment is the step that fits inside 72 hours, so assign an owner now. The cost is more incidents to record.

KEEP_72_HOUR_BREACH_RUNBOOK — Keep a breach runbook that identifies affected data and users fast enough to notify the authority within 72 hours.
Article 33 sets 72 hours from awareness, and processors must tell controllers without undue delay. Knowing which stores hold which fields makes the deadline reachable. The cost is keeping the data inventory current.

LOG_ACCESS_TO_PERSONAL_DATA — Log who read or exported personal data, with a pseudonymous id, a time, and a count, and keep the log short.
A breach assessment needs to know whose data was read. The audit log must not copy the data it protects. If you rely on application logs, they rarely say whose data was read. The cost is a write on each sensitive read.

RUN_PRIVACY_REVIEW_FIRST — Run a short privacy review before any feature that adds sensitive data, tracking, profiling, or a new vendor.
GDPR Article 35 requires a risk assessment for large-scale monitoring or sensitive data. For smaller changes, answer five questions: why, which lawful basis, who receives it, how long, how deleted. The cost is a written page per feature.

REVIEW_AGENT_PRIVACY_CODE — Review agent-written changes to logging, analytics, error reports, and deletion against the sink list, not the model's own review.
No published measurement shows how often agents add personal data to logs. Combine a scanner, the canary test, and a human check. If you trust a model's own review, it can miss problems. In a 2026 study, models detected logging security issues with 12.9 to 52.5 percent accuracy.

# Output Shape

CHECK_GPC_LIKE_EXAMPLE — Check the opt-out signal on the server and in the browser, and load vendor scripts only from the consent state, as below.
The server sees the header on every request, and the page can skip loading sharing scripts. The cost is one condition per integration.

```ts
// server
const optedOut = req.headers["sec-gpc"] === "1" || user.optedOutOfSale;
// browser: load vendor code only when consent exists and GPC is off
function onConsent(state: { analytics: boolean }) {
  if (navigator.globalPrivacyControl === true) return;
  if (state.analytics) import("./analytics-loader").then((m) => m.start());
}
```

# Validation

RECORD_PURPOSE_PER_FIELD_CHECK — Confirm each new personal-data field has a stated purpose.
CHOOSE_LAWFUL_BASIS_PER_PURPOSE_CHECK — Confirm each new purpose names a lawful basis, and consent purposes have a withdrawal path.
SET_RETENTION_PER_STORE_CHECK — Confirm each new store of personal data has an enforced retention period.
LOG_PSEUDONYMOUS_IDS_ONLY_CHECK — Confirm changed logging and error reporting emit no names, emails, or request bodies.
KEEP_PERSONAL_DATA_OFF_URLS_CHECK — Confirm no new route or link carries an email, name, or token in its URL.
LOAD_SDKS_AFTER_CONSENT_CHECK — Run a browser test on the changed page and confirm it makes no third-party request before consent.
STRIP_QUERY_FROM_SDK_URLS_CHECK — Confirm each SDK on the page reports a URL without its query string.
TREAT_GPC_AS_OPT_OUT_CHECK — Confirm sale or sharing integrations are disabled when the GPC signal is present.
MASK_TEXT_IN_SESSION_REPLAY_CHECK — Confirm session replay masks text on screens that show personal data.
SCRUB_ERROR_EVENT_PARTS_CHECK — Confirm the error tracker hook removes personal data from messages, URLs, and breadcrumbs.
ADD_DELETION_WITH_NEW_STORE_CHECK — Confirm each new store of personal data is cleared by the account deletion path and listed in the export.
MAKE_REJECT_EQUAL_TO_ACCEPT_CHECK — Confirm the first banner layer offers reject with no more clicks than accept.
LIST_SDKS_FOR_STORE_FORMS_CHECK — Confirm the store privacy forms list every SDK in the app and the data it sends.
DEFAULT_PUSH_TEXT_TO_GENERIC_CHECK — Confirm a new user's push payload carries no message text or sender name.
