# Vendor contracts, app store forms, and child accounts

ONE_SDK_DATA_LIST_FILLS_APPLE_AND_PLAY_FORMS — Google counts data sent by SDKs as yours.
Wrong: a form disagrees with real traffic. You risk rejection.
Check: the store privacy forms list every SDK in the app and the data it sends.
Why: Apple requires a privacy manifest for required-reason APIs since 1 May 2024, SDK use included.

ATT_PROMPT_ONLY_WHEN_LINKING_WITH_OTHER_COMPANIES_DATA — Apple counts sharing with a data broker as tracking too.
Wrong: show a prompt with no tracking behind it. It adds friction for nothing.
Check: an app without tracking shows no prompt.
Why: without permission, the advertising id is all zeros. A privacy manifest that lists tracking domains does not replace the prompt.

STANDARD_CLAUSES_SIGNED_BESIDE_US_DATA_FRAMEWORK — Do it with each US vendor, even when it lists the EU-US Data Privacy Framework.
Wrong: rely on the framework alone and the Court of Justice annuls it. Transfers need another tool the same day.
Check: each US vendor has both.
Why: the General Court upheld the framework on 3 September 2025, and the appeal (case C-703/25 P) is pending.

PROCESSING_AGREEMENT_WITH_EVERY_DATA_VENDOR — Article 28 requires a contract with each processor; list the vendor and its data.
Wrong: use a free tier with no signed agreement. It still counts as sharing.
Check: no vendor on the list lacks one.

CHILD_ACCOUNT_NO_PROFILING_ADS_OR_PUBLIC_DEFAULT — Do not collect extra data just to check age.
Wrong: give everyone the adult defaults. A child is then profiled and publicly visible.
Check: the three are off for a user who may be a child.
Why: GDPR Article 8 sets 13 to 16 depending on the country, and COPPA covers under 13, with its amended rule applied from 22 April 2026. The UK Children's Code expects high privacy by default.
