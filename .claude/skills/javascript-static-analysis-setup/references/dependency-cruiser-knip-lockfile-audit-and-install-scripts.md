# dependency-cruiser, knip, lockfile audit, and install scripts

DEPCRUISE_DOMAIN_WITHOUT_FRAMEWORK_AND_NO_CYCLES — The domain imports no framework or infrastructure.
Wrong: keep the rule in a README. The next import breaks it, and no step fails.
Check: Run dependency-cruiser with a planted framework import in the domain folder, and confirm it fails.
Why: dependency-cruiser caught the import, the cycle, and an orphan file with no false alarm. It checked 1,406 modules in 1.3 seconds.

BOUNDARIES_CHECKALLORIGINS_AND_NO_UNKNOWN_FILES — Set both wherever eslint-plugin-boundaries is used.
Wrong: leave them out. Policies on npm packages do nothing, or a pattern that matches no file lets every import through.
Check: any eslint-plugin-boundaries config sets `checkAllOrigins: true` and `boundaries/no-unknown-files: "error"`.
Why: both runs of 7.2.0 exited 0.

KNIP_FOR_UNUSED_FILES_EXPORTS_DEPENDENCIES — Declare every entry point, and use no second tool.
Wrong: use depcheck or madge. depcheck flags every `@types/*` package, and madge breaks installs on TypeScript 6 and 7.
Check: knip runs in CI with all entries.
Why: depcheck was last released in 2023, and madge in 2024.

LOCKFILE_AUDIT_ON_CHANGE_AND_WEEKLY — Use `npm audit` or osv-scanner; neither says whether the vulnerable code is reachable.
Wrong: audit only when the lockfile changes. A new advisory for an old version stays unseen.
Check: the audit runs on lockfile changes and on a weekly schedule.
Why: Both flagged the seeded vulnerable `lodash` and `jsonwebtoken` in under a second.

INSTALL_SCRIPTS_ALLOWED_PER_PACKAGE_ONLY — npm 12 and pnpm 10 block them by default; code that runs on `import` still runs.
Wrong: pass a blanket `--allow-scripts` to silence the warning. You undo that protection.
Check: no config allows all scripts.

PNPM_MINIMUMRELEASEAGE_1440 — List urgent fixes in `minimumReleaseAgeExclude`; most malicious releases are removed within an hour.
Wrong: keep pnpm's default of 0. A version published a minute ago installs at once.
Check: the setting is in the pnpm config.
