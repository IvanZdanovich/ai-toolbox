---
name: privacy-compliance
description: Use when building or changing features that collect, store, log, share, or delete personal data - sign-up fields, analytics, logging, exports and deletion, retention jobs, or third-party sharing - for products with EU or California users. Not for secrets; use secrets-management.
---

# Intent

Produce features that collect only the personal data their purpose needs, send nothing to third parties before consent, keep data only as long as stated, and can answer access, deletion, and opt-out requests across every copy.
When entries conflict or none applies, choose collecting and keeping less data. This guidance supports compliance work and is not legal advice.

# References

| Situation                                                     | File                                                                |
| ------------------------------------------------------------- | ------------------------------------------------------------------- |
| Adding analytics, ads, cookies, or a consent banner           | `references/consent-records-tracking-choice-and-opt-outs.md`        |
| Configuring an SDK that sends data out                        | `references/analytics-session-replay-and-sentry-data-masking.md`    |
| Logging, building links, or hashing ids                       | `references/access-log-referrer-and-hmac-pseudonymous-ids.md`       |
| Building erasure, export, or access requests                  | `references/user-erasure-backups-and-access-requests.md`            |
| Adding a vendor, publishing a mobile app, or serving children | `references/vendor-contracts-app-store-forms-and-child-accounts.md` |
| Data was exposed, or a feature needs a privacy review         | `references/breach-72-hour-notice-and-privacy-review-questions.md`  |

# Reasoning Principles

PERSONAL_FIELD_HAS_RECORDED_PURPOSE — Collect only what that purpose needs, and write it in the schema or the change description.
Wrong: add a field "in case". It has no purpose to defend.
Check: each new personal-data field has a stated purpose.
Why: GDPR Article 5 requires data "limited to what is necessary" for "specified, explicit and legitimate purposes", and Article 5(2) makes the controller show compliance.

ONE_LAWFUL_BASIS_PER_PURPOSE_WRITTEN_BEFORE_CODE — Usually contract for orders, legal obligation for tax records, consent for marketing and non-essential cookies.
Wrong: change the basis later. It does not repair missing consent.
Check: each new purpose names a lawful basis, and consent purposes have a withdrawal path.
Why: fraud and security logs use legitimate interests with a written balance test. Only consent can be withdrawn, so build the withdrawal path.

RETENTION_ENFORCED_BY_JOB_OR_TTL_IN_EVERY_STORE — Include logs, events, search indexes, and exports.
Wrong: write retention only in a policy. Nothing is deleted.
Check: each new store of personal data has an enforced retention period.
Why: Article 5 forbids keeping identifiable data "longer than is necessary". In a seeded app, three stores had no purge job, and no scanner flagged them.

HASHED_EMAIL_OR_DEVICE_ID_IS_STILL_PERSONAL_DATA — Apply retention and sharing rules to it.
Wrong: send hashed emails to an ad platform as anonymous. It matches them by design.
Check: no text calls a hashed id anonymous.
Why: GDPR Recital 26 and the CJEU ruling in EDPS v SRB (4 September 2025) agree: it is anonymous only for a recipient who cannot re-identify the person.

SDK_CODE_LOADED_ONLY_AFTER_CONSENT — Do not load it with an opt-out flag.
Wrong: set only the flag. Requests still leave, with a device id and the full URL.
Check: Run a browser test on the changed page and confirm it makes no third-party request before consent.
Why: posthog-js 1.438.12 did so with `opt_out_capturing_by_default`, and Google consent mode with consent denied.

EU_UK_CONSENT_BEFORE_NON_ESSENTIAL_COOKIE_OR_STORAGE — ePrivacy Article 5(3) covers any access to the user's device, whatever GDPR basis you use.
Wrong: rely on "legitimate interest". It does not cover an analytics cookie.
Check: no analytics or ad key exists before consent.
Why: EDPB Guidelines 2/2023 (16 October 2024) apply it to pixels and identifiers.

REJECT_AND_WITHDRAW_AS_FEW_STEPS_AS_ACCEPT — Show both on the first layer.
Wrong: hide the reject option. Regulators can fine you.
Check: the first banner layer offers reject with no more clicks than accept.
Why: California rules in force from 1 January 2026 require equal choice. On 3 September 2025 the CNIL fined Google 325 million euros and Shein 150 million euros over cookie consent.

SEC_GPC_1_IS_OPT_OUT_OF_SALE_AND_SHARING — Honour the header and `navigator.globalPrivacyControl === true` for California users, in your own code.
Wrong: leave it to SDKs. Little changes: seven of eight tested SDKs that sent requests did not change their traffic. Only the Clarity library stopped.
Check: sale or sharing integrations are disabled when the GPC signal is present.
Why: the California Attorney General says GPC must be honoured, and browsers must offer it from 1 January 2027. Seven of eight tested SDKs did not change their traffic.

PUSH_TEXT_GENERIC_IDS_IN_DATA_PREVIEW_OPT_IN — Write "New message"; the text passes through Expo, FCM, or APNs, and shows on a locked screen.
Wrong: put the sender in the title. The server cannot see the device's preview setting.
Check: a new user's push payload carries no message text or sender name.

PAGE_URL_WITHOUT_QUERY_AND_FRAGMENT_TO_SDKS — Allowlist the campaign parameters you need.
Wrong: clean `$current_url` alone in posthog-js. `$session_entry_url` still holds the query, so rewrite every string property.
Check: each SDK on the page reports a URL without its query string.
Why: seven of nine tested SDKs sent the URL with the seeded email and token on first load. GA4 `page_location` without the query worked.

STORE_AND_VENDOR_LIST_IN_REPO_CHECKED_BY_BUILD — Deletion and access requests depend on knowing every copy.
Wrong: the build does not check it. Agents and developers add tables and SDKs without telling anyone.
Check: a new table or SDK that is not listed fails the build.

NEW_STORE_SHIPS_WITH_DELETION_AND_EXPORT — Write both paths in the same change.
Wrong: add the path later. You miss the event log and the search index, and nobody notices.
Check: each new store of personal data is cleared by the account deletion path and listed in the export.

PRECONSENT_AUDIT_SCRIPT_PER_PAGE_TYPE — Run `node references/preconsent-audit.mjs <url>` before any consent click.
Wrong: rely on review and vendor dashboards. They miss config and flags calls that leave before any event.
Check: the build fails on a third-party request or a stored key.
Why: it hides the bot signals that make posthog-js send nothing.

# Output Shape

GPC_AND_CONSENT_LOADER_CODE — The server sees the header on every request, and the page loads vendor code from the consent state, as below.
Wrong: load the vendor script first and pass it the signal. The request has already left.
Check: each integration has the condition.

```ts
// server
const optedOut = req.headers["sec-gpc"] === "1" || user.optedOutOfSale;
// browser: load vendor code only when consent exists and GPC is off
function loadAnalyticsWithConsent(state: { analytics: boolean }) {
  if (navigator.globalPrivacyControl === true) return;
  if (state.analytics) import("./analytics-loader").then((m) => m.start());
}
```

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used, here and in the reference files read.
LOG_PSEUDONYMOUS_IDS_ONLY_CHECK — Confirm changed logging and error reporting emit no names, emails, or request bodies.
KEEP_PERSONAL_DATA_OFF_URLS_CHECK — Confirm no new route or link carries an email, name, or token in its URL.
RUN_BASICS_SCRIPT_CHECK — Run `python3 -I references/check_basics.py <changed paths>`, and fix each rule it reports or write the reason beside `basics-ok`.
