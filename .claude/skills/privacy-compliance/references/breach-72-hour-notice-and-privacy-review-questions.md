# Breach 72-hour notice and privacy review questions

PRIVACY_CODE_CHECK_SCRIPT_AS_TRIAGE — Run `python3 -I references/privacy-code-check.py <dir>`, and read each finding.
Wrong: take a clean run as compliance. Its rules were written for one fixture.
Check: each finding was judged.
Why: it found 24 of 25 seeded defects there. On Ghost (4,644 files, 3.3 seconds), about three of 11 findings deserved a look.

WRONG_RECIPIENT_OR_LOG_LEAK_ASSESSED_AS_BREACH — Article 4(12) covers accidental disclosure; assign an owner now.
Wrong: call it a bug and fix it. The 72 hours pass, and nobody decided whether to notify.
Check: the exposure has an owner and an assessment.

BREACH_RUNBOOK_FOR_72_HOUR_NOTICE — Article 33 counts from awareness; the runbook finds the affected data and users.
Wrong: start the inventory after a breach. The deadline passes while you look for the data.
Check: a drill gives both in time.

PERSONAL_DATA_READS_LOGGED_BY_ID_TIME_COUNT — Use a pseudonymous id, and keep the log short.
Wrong: rely on application logs. They rarely say whose data was read.
Check: the log does not copy the data it protects.

REVIEW_WHY_BASIS_RECIPIENTS_DURATION_DELETION — Do it before sensitive data, tracking, profiling, or a new vendor.
Wrong: review after launch. The data is collected, and the vendor already has it.
Check: the five answers are written.
Why: GDPR Article 35 requires a full risk assessment for large-scale monitoring or sensitive data.

AGENT_CHANGE_TO_LOGS_ANALYTICS_DELETION_HUMAN_REVIEWED — Use a scanner, the canary test, and a person.
Wrong: trust a model's own review. It can miss problems.
Check: the change names its reviewer.
Why: in a 2026 study, models detected logging security issues with 12.9 to 52.5 percent accuracy.
