# User erasure, backups, and access requests

REQUEST_REACHES_ALL_STORES_AND_VENDORS_IN_ONE_MONTH — GDPR Article 12 sets the time, extendable by two months with notice; keep each vendor's route in the runbook.
Wrong: delete only in your database. Replay, analytics, and error vendors still hold copies.
Check: the runbook covers each listed store.

PHYSICAL_ERASURE_BY_REWRITE_AND_LOG_ROTATION — A database DELETE only hides a row.
Wrong: run only a plain VACUUM. It stays in the table and index files; only VACUUM FULL removed it from them. The log kept it longer.
Check: a search of the table and index files finds no deleted value.
Why: in PostgreSQL 18.6, a deleted email stayed in the table file, the index file, and the write-ahead log. Only VACUUM FULL removed it from the first two.

BACKUPS_BEYOND_USE_UNTIL_EXPIRY_AND_SAID_SO — Delete live data now, and replay deletions after a restore.
Wrong: a restore brings deleted users back. It breaks the promise, so replay deletions after a restore.
Check: the answer to the user names the backups.

ACCESS_REQUEST_VERIFIED_BY_ACCOUNT_LOGIN — A signed-in session needs no more proof.
Wrong: reply to an email address alone. The reply can itself be a breach.
Check: no export goes to an unverified address.

CANARY_USER_DELETED_THEN_SEARCHED_IN_ALL_STORES_AND_LOGS — Send known fake values through the running app, delete the account, and search.
Wrong: rely on code reading or secret scanners. Defects stay hidden, such as a store the delete route skips.
Check: the search finds none of the values.
Why: on a seeded app with 25 defects, this found 11, and no secret scanner found any.
