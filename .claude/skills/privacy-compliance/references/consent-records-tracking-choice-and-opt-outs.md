# Consent records, tracking choice, and opt-outs

UK_STATISTICS_EXEMPTION_ONLY_FIRST_PARTY — It covers site statistics alone, and users need a free way to object.
Wrong: use data for advertising, cross-site tracking, or sharing with a vendor. It stays outside the exemption.
Check: no exempt data reaches a vendor or an ad.
Why: the Data (Use and Access) Act 2025 added it to PECR, and the ICO published final guidance on 29 April 2026. EU law has no such general exemption.

CONSENT_STORED_WITH_TIME_NOTICE_VERSION_PURPOSES — Ask again when the purposes change; Article 7(1) makes the controller able to show consent.
Wrong: store a bare boolean. It cannot show what the user saw.
Check: each record holds all three.

SERVER_SIDE_TAGS_FOLLOW_SAME_CONSENT — Forwarding personal data to a vendor still needs a lawful basis.
Wrong: move the call to your server. That does not remove the need for consent; server-side tagging mostly hides the endpoint from blockers.
Check: no event is forwarded for a user who declined.

NO_TRACKING_THEN_FIRST_PARTY_COUNTS_THEN_CONSENT_TOOL — Count from server logs with the query string removed.
Wrong: start with a consent-gated vendor. You add a banner for a number the server log already holds.
Check: a vendor is used only for a question that counts cannot answer.

OPT_OUT_ACCEPTED_WITHOUT_EMAIL_OR_ACCOUNT — Verification fits access and deletion requests, not an opt-out.
Wrong: require verification first. Regulators may act.
Check: a signed-out person can opt out.
Why: reports say the CPPA fined Ford 375,703 dollars in March 2026, partly for requiring email verification.
