---
name: secrets-management
description: Use when adding or changing how code, CI, or a deployed service gets API keys, database passwords, signing keys, or tokens - settings, .env files, CI secrets, OIDC, Dockerfiles, Kubernetes, secret stores - or rotating a leaked secret. Not for dependency scanning; use software-supply-chain-security.
---

# Intent

Produce configuration where workloads get short-lived credentials by identity, every remaining secret comes from one store at run time, and no secret prints, ships to a client, or outlives a rotation.
When entries conflict or none applies, choose the credential that expires on its own over a stored one, and measured tool behavior over its documentation.

# Reasoning Principles

FEDERATE_CI_TO_CLOUD — Federate CI jobs to the cloud with OIDC instead of storing cloud keys as CI secrets.
OIDC federation trades a signed job token for cloud credentials that expire with the job. If you store a key, it can leak from logs, forks, or a compromised runner. In GitGuardian's 2025 worm data, 59% of 6,943 compromised machines were CI runners. The cost is one trust policy per cloud role and `id-token: write` on the deploy job only.

PIN_OIDC_TRUST — Pin each OIDC trust policy to the repository id, the environment, and the subject format the repository uses.
Repositories created after 2026-07-15 send `repo:OWNER@ID/REPO@ID:...` by default, as do renamed and transferred ones. If you keep old `repo:org/repo:*` patterns, they stop matching. If you set no condition, any repository can get tokens for the role, so GitHub requires one. The cost is updating the policy when a repository opts in.

LOAD_FROM_ONE_STORE — Load each environment's secrets from one managed store, the cloud's own secret manager when the team runs on one cloud.
OWASP asks for central storage, auditing, and rotation. If you keep copies in CI settings, dashboards, and chat, they drift apart, and nobody can tell which one leaked. Use Vault or OpenBao only when you need dynamic credentials or several clusters. The cost is lock-in to the platform's store.

GRANT_PER_SERVICE_ACCESS — Grant each service read access to only its own secrets in its own environment.
OWASP applies least privilege to single secrets, so one compromised service exposes only its own keys. If you share one credential across every service and environment, every breach spreads. Give tokens an expiry where the provider allows one. The cost is a policy per service.

PREFER_SHORT_LIVED_CREDENTIALS — Prefer dynamic or short-lived credentials, and automate rotation of any long-lived one.
Vault leases expire on their own, and `vault lease revoke -prefix` kills a whole path during an incident. If you keep long-lived secrets, they tend to stay valid: GitGuardian found over 64% of secrets valid in 2022 still valid in January 2026. The cost is a store that can issue credentials.

INJECT_SECRETS_AT_START — Inject secrets when the process starts, never at build time into images or bundles.
One image then serves every environment. If you put a secret into build output, which is copied, cached, and published, redeploying cannot revoke it. The cost is a start-up step that reads the store or a mounted file.

USE_BUILD_SECRET_MOUNTS — Use `RUN --mount=type=secret` for tokens a build needs, never `ARG` or `ENV`.
BuildKit writes build-arg values into the image history: the public grafana image shows `RUN |3 GF_UID=472 ...` in 5 of 22 entries. If you pass a token with `ARG` or `ENV`, it persists in the final image, as Docker's docs say. Anyone who can pull the image reads it. The cost is BuildKit and a `--secret id=...` flag.

TREAT_CLIENT_VALUES_AS_PUBLIC — Treat every `NEXT_PUBLIC_`, `EXPO_PUBLIC_`, or similar client-prefixed value as public to the world.
Next.js inlines these values into browser JavaScript at build time, and Expo says they are plain text in the compiled app. If you put a server key there, you cannot hide it later. Put the key in a backend route that the client calls. The cost is one endpoint per third-party call.

RESTRICT_BROWSER_API_KEYS — Restrict every API key shipped to a browser or app by referrer or app id and by allowed API.
Publishable keys, OAuth client ids, and Sentry DSNs stay public by design. If you leave Google keys unrestricted, enabling Gemini in a project gives them access: Truffle Security found 2,863 live ones in 2026. Google rejected unrestricted keys on the Gemini API from 2026-06-19. The cost is key restrictions per platform.

KEEP_ENV_FILES_LOCAL — Keep `.env` files on developer machines and out of git, and commit a `.env.example` with names and empty values.
This is a practitioner default. If you commit a `.env`, it is a leak. If you leave out the example, each developer guesses names. Set `PYTHON_DOTENV_DISABLED=1` in production images so no stray file loads there. The cost is copying the example on setup.

INJECT_LOCAL_SECRETS_WITH_CLI — Inject local secrets with `op run` or `doppler run` where the team already uses 1Password or Doppler.
The CLI fetches values into the child process only, so no plaintext file sits on disk. `op run` masks secrets in its output by default. Its env files override shell variables, the opposite of dotenv loaders. The cost is a login per developer.

KNOW_DOTENV_PRECEDENCE — Know that dotenv loaders keep a variable already in the environment, and pass `override=True` only where the file must win.
python-dotenv 1.2.4, dotenv 18.0.8, Node 26 `--env-file`, `process.loadEnvFile()`, and dotenvx 2.38.0 all kept an exported value over the file, even an empty string. If you expect the file to win, a stale shell export or CI variable silently beats a rotated `.env` value. The cost is deciding precedence per environment.

REJECT_UNKNOWN_SETTING_KEYS — Reject at start every environment variable under the service's prefix that no setting declares, so a misspelt name fails instead of using its default.
Of four settings readers given a misspelt key, only a strict schema over the prefixed keys failed. If you rely on hand-written readers or pydantic-settings 2.16 `extra="forbid"`, the default runs: that check covers `.env` files, not the environment. With one settings class per feature, check against all their declared names. The cost is one prefix for all of the service's variables.

PASS_DOTENV_PATH_EXPLICITLY — Pass the `.env` path to `load_dotenv`, rather than calling it with no arguments.
An explicit path loads only that file. If you give none, python-dotenv 1.2.4 walks up from the script's folder; it loaded a `.env` two levels higher, although the process ran elsewhere. A parent folder's production values then load into a test or tool. The cost is nothing.

DISABLE_DOTENV_INTERPOLATION — Disable interpolation with `interpolate=False` when a python-dotenv file holds generated secrets.
dotenv for Node and Node's `--env-file` keep `${...}` literally. If you keep interpolation, python-dotenv 1.2.4 expands `${ab}`, even inside single quotes, and drops it when unset. A generated password containing `${` silently changes. The cost is losing variable references in that file.

MASK_DERIVED_SECRETS_IN_CI — Mask every value derived from a secret with `::add-mask::` before any step can print it.
The Actions runner 2.338.0 masks exact strings per output line, plus base64 and URL or JSON escapes of each secret. If you rely on that alone, derived values leak. A port of its masker leaked 12 of 22 forms, such as base64 of a JSON object, base64url, hex, and wrapped base64. The cost is one line per derived value.

STORE_ONE_VALUE_PER_SECRET — Store one value per CI secret, never a JSON object of several values.
The runner registers the whole value and each line. If you store a JSON object, one of its fields prints unmasked. GitHub's docs say to avoid structured data as secret values. The cost is more secrets to manage.

RUN_FORK_CODE_WITHOUT_SECRETS — Run pull request code from forks only under `pull_request`, never by checking it out under `pull_request_target`.
GitHub withholds secrets from `pull_request` runs triggered by forks and Dependabot. If you build fork code under `pull_request_target`, which has the base repository's secrets, you hand them to the fork. This rests on documented trigger semantics and practitioner reports. The cost is a separate trusted workflow for labels or comments.

DISABLE_SHELL_TRACING — Disable shell tracing with `set +x` around every command that expands a secret.
A value the callee reads from a file was not printed. If you leave tracing on, `sh -x` prints an expanded `$TOKEN` in a header to stderr, which CI keeps in its log. The cost is less trace detail in deploy scripts.

PASS_SECRETS_OUTSIDE_ARGV — Pass secrets to commands by environment, stdin, or file, never as command-line arguments.
Use flags such as `--password-stdin`. If you pass a token as an argument, other users can see it: on macOS 27 it showed in `ps -ax`. On Linux, `/proc/PID/cmdline` is readable by all users, while `environ` is limited to the owner. The cost is tools that only take arguments.

PASS_MINIMAL_ENV_TO_SUBPROCESSES — Pass an explicit, minimal environment to subprocesses and third-party CLIs that do not need the service's secrets.
`env -i` cleared the variables in the probe. If you pass nothing explicit, a child inherits every parent variable, so a converter, plugin, or telemetry agent receives every database password and API key. The cost is building the env mapping.

TYPE_SECRETS_AS_SECRETSTR — Type secret settings as `SecretStr` in pydantic-settings, and call `get_secret_value()` inside the call that uses it.
With pydantic-settings 2.16.0, a `SecretStr` printed `**********` in repr, JSON, and Sentry frame locals. If you use a plain `str` field, it prints the value, and so does a local holding the unwrapped value. The cost is one call at each use.

TURN_OFF_LOCALS_CAPTURE — Turn off local-variable capture with `include_local_variables=False` in Python error reporters.
With locals off, one sentry-sdk 2.72.0 event carried 4 of 14 seeded fake secrets. If you keep the defaults, it sends 9. Its name denylist scrubbed `api_key` but not `secret_key`, not nested `headers`, and not the WSGI `environ` dict. The cost is less context in reports.

SCRUB_EVENTS_BY_VALUE — Scrub error events in `before_send` by replacing the values of loaded secrets, not only fields with known names.
A value-based hook catches what name lists miss. If you rely on names, sentry-sdk 2.72.0 with locals off still sends `api_key=` in the query string and an unknown `X-Custom-Token` header. The Node SDK 11.8.0 filtered both, so defaults differ by SDK. The cost is a hook that knows the loaded secrets.

KEEP_SECRETS_OUT_OF_MESSAGES — Keep secret values out of exception messages, log lines, and breadcrumbs, logging a key id or last four characters instead.
Logs and error trackers are read by more people than the secret store. If you put a secret in a message, it is sent. In every setting tried, sentry-sdk 2.72.0 and @sentry/node 11.8.0 sent exception messages and log breadcrumbs unscrubbed. The cost is vaguer error text.

SEND_KEYS_IN_HEADERS — Send API keys in request headers, never in URL query strings.
Proxy and access logs keep full URLs. If you put a key in the query string, sentry-sdk 2.72.0 sends `api_key=` in `request.query_string` with default settings. Scanning will not catch it: none of 13 scanner setups found a 32-character hex key in a proxy log. The cost is nothing where the API accepts a header.

REDACT_SECRETS_IN_ERRORS — Redact secrets from error pages and debug endpoints, and keep debug mode off in production.
Debug pages and crash reporters often dump the environment or request headers. If you leave them unredacted, secrets travel: a Python WSGI frame's `environ` dict carried the `Authorization` header into the error event. The cost is less detail when debugging production.

MOUNT_ROTATING_SECRETS_AS_FILES — Mount secrets that rotate as whole-volume files, and reload them from disk, rather than as environment variables or `subPath` mounts.
Kubernetes updates mounted Secret volumes eventually. If you use a `subPath` mount, it never updates, and environment variables are fixed at container start. The Secrets Store CSI driver docs say pods need a restart for env vars from synced Secrets. The cost is file-watching or reload-on-failure code.

SET_SYNC_BELOW_ROTATION_OVERLAP — Set the sync interval of External Secrets or the CSI driver below the time old and new values both work.
External Secrets refreshes every hour by default, and `0` syncs only once. CSI driver rotation is off by default and polls every 2 minutes when on. If the sync gap is longer than the overlap, logins fail after each rotation. The cost is more calls to the store.

BOUND_SECRET_CACHE_TTL — Bound every cached secret's lifetime below the rotation overlap, and refetch once on an authentication failure.
Set `SECRETS_MANAGER_TTL` and `SECRETS_MANAGER_TIMEOUT_MILLIS` explicitly. If you keep defaults, the AWS Lambda secrets extension caches up to 300 seconds and never refreshes early. Its request timeout defaults to 0, meaning no timeout. The cost is more fetches.

ROTATE_WITH_OVERLAP — Rotate shared credentials with an overlap in which the old and new values both work.
Alternating users keeps the current and previous user valid. For API keys, issue the new key, deploy it, then revoke the old one. If you use AWS's single-user rotation, it can briefly deny the new database password. The cost is a second user or key.

AUTOMATE_NOTIFY_ONLY_ROTATION — Automate rotation with a handler where the store only sends a notification.
GCP Secret Manager only sends `SECRET_ROTATE` to Pub/Sub, with a minimum period of one hour. Azure Key Vault only raises `SecretNearExpiry` 30 days before expiry. If you add no handler, nothing rotates. The cost is a function to own.

ENABLE_ETCD_ENCRYPTION — Enable etcd encryption at rest and remove `list` and `watch` on Secrets from every role that does not need them.
Kubernetes docs warn that `list` access lets the subject fetch Secret contents. If you keep the default, Secrets sit unencrypted in etcd. Anyone who can create a Pod that mounts a Secret can read it. The cost is a KMS key and stricter roles.

ENCRYPT_SECRETS_IN_GIT — Encrypt any secret that must live in git with SOPS or Sealed Secrets, never as plain or base64 text.
With SOPS 3.13.3, age 1.3.2, and `encrypted_regex`, the file kept 0 plaintext secret values and readable keys. Editing a readable value failed decryption with a MAC (integrity check) mismatch. If you commit base64 in a Kubernetes manifest, that is encoding, not encryption. The cost is key management.

REQUIRE_IMDSV2_WITH_HOP_LIMIT — Require IMDSv2 on cloud instances, with the response hop limit at 1 on nodes whose pods use their own identity.
EKS guidance sets 1 and gives each workload its own role through Pod Identity. If you allow IMDSv1 (the instance metadata service, version 1), a server-side request forgery can send its plain GET. If you keep hop limit 2, which AWS sets for AMIs marked `ImdsSupport: v2.0`, containers reach the node role. The cost is per-workload roles.

REVOKE_AT_PROVIDER_ON_EXPOSURE — Revoke an exposed secret at the provider before rewriting git history.
A rewrite never reaches clones or forks, and GitHub keeps old commits reachable by SHA and through pull requests. If you only rewrite or restart, the key stays valid: Truffle Security found 40 valid keys in deleted forks of 3 public repositories. A restart reloads the same value. The cost is clients failing until they get the new value.

SCAN_HISTORY_WITH_TWO_SCANNERS — Scan full git history with betterleaks or gitleaks plus `trufflehog filesystem`, rather than with one scanner.
On 29 seeded leaks, betterleaks 1.9.0 and trufflehog filesystem together found 26. If you run one scanner, you find fewer. Alone, betterleaks found 24 and gitleaks 8.30.1 found 21. trufflehog 3.99.2 git found 21, and trivy 11. gitleaks missed a password inside a `postgres://` URL. The cost is two baselines to review.

SCAN_ALL_REFS_AND_OBJECTS — Scan all refs, stashes, commit messages, and loose objects when checking whether a key ever leaked.
Only trufflehog found a key in a commit message, and only its filesystem mode found an amended-away commit in `.git/objects`. Amending does not delete the object. If you scan only the directory, you miss all history: gitleaks found 17 of 29 seeds that way, against 21 in git mode. The cost is a slower scan.

SCAN_IMAGE_LAYERS — Scan every image layer and the image config, not only the final filesystem.
On 5 seeded image secrets, scans of unpacked layers found 5, and the trufflehog `docker --image` mode found 4. If you rely on trivy 0.76.0, it found 3 and missed a file that a later layer deleted. The cost is a slower scan per image.

RUN_SCANNERS_OFFLINE — Run secret scanners with provider verification off, using `--no-verify` or `--no-verification`, unless live verification is the goal.
If you leave verification on, detect-secrets 1.5.0 sends Stripe, Slack, AWS, and other candidates to the provider and drops keys that fail. It found 17 of 29 seeds that way against 19 offline, and a revoked real key vanishes the same way. The cost is more unverified findings to triage.

TREAT_UNVERIFIED_AS_LIVE — Treat an unverified finding in history as live until its owner confirms revocation.
Verified-only output hides revoked, rate-limited, and unverifiable keys, which make up most old leaks. If you triage by automatic validation alone, you miss secrets: GitGuardian reports it missed 46% of critical ones. The cost is rotating some keys that were already dead.

CHECK_SECRET_PRESENCE_NOT_VALUE — Check that a secret is set by testing its presence and length, never by printing, echoing, or reading the file into the session.
Use `test -n "$TOKEN" && echo "set, ${#TOKEN} chars"`. If you print a secret, agents and their tools feed it into the model's context, logs, and transcripts. In 17,022 agent skills, debug logging caused 73.5% of the credential leaks found. The cost is nothing.

REFERENCE_SECRETS_BY_NAME — Reference secrets by variable or secret name in code, workflows, and tool configs, never by pasting the value.
If you paste a value into config, it is committed with the next change. GitGuardian counted 24,008 secrets in public MCP configuration files and a 3.2% leak rate in Claude Code co-authored commits against 1.5% overall. Vendor data; method unpublished. The cost is wiring each environment's store.

KEEP_PROD_CREDS_FROM_AGENTS — Keep production credentials out of the shell and files a coding agent can reach.
An agent's tools read whatever the session can read. If you leave credentials there, an attack can take them. In the 2025 s1ngularity attack, a malicious package drove installed agent CLIs with permission-skipping flags to sweep machines for tokens. This is a practitioner default built on that report. The cost is separate shells or sandboxes for production work.

# Output Shape

DECLARE_SETTINGS_LIKE_EXAMPLE — Declare service settings as below, with secrets typed so they never print.
The example reads from the environment or a mounted file, and fails at start when a secret is missing or an `APP_` variable is unknown. The cost is one settings class per service or feature.

```python
import os
from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="APP_", env_file=".env", secrets_dir="/run/secrets")
    database_url: SecretStr
    stripe_api_key: SecretStr
    log_level: Literal["debug", "info", "warning", "error"] = "info"


def reject_unknown_settings(environ=os.environ) -> None:
    declared = {f"APP_{name.upper()}" for name in Settings.model_fields}
    unknown = sorted(k for k in environ if k.startswith("APP_") and k not in declared)
    if unknown:
        raise SystemExit(f"Unknown settings: {', '.join(unknown)}")
```

WRITE_DEPLOY_JOB_LIKE_EXAMPLE — Write a deploy job like the one below: OIDC for the cloud, a build secret mount, and no stored cloud key.
The job grants `id-token: write` only where it deploys, and the token reaches the build as a mounted secret, not a build argument. The cost is a trust policy keyed to this repository and environment.

```yaml
jobs:
  deploy:
    environment: production
    permissions: { id-token: write, contents: read }
    steps:
      - uses: actions/checkout@v5
      - uses: aws-actions/configure-aws-credentials@v6
        with: { role-to-assume: "arn:aws:iam::111122223333:role/deploy", aws-region: eu-west-1 }
      - run: docker buildx build --secret id=npm_token,env=NPM_TOKEN -t app .
        env: { NPM_TOKEN: "${{ secrets.NPM_READ_TOKEN }}" }
```

# Validation

FEDERATE_CI_TO_CLOUD_CHECK — Confirm no CI secret holds a cloud access key where the cloud supports OIDC federation.
PIN_OIDC_TRUST_CHECK — Verify every OIDC trust policy conditions on the repository and environment in the format the repository sends.
INJECT_SECRETS_AT_START_CHECK — Confirm no image layer, image config, client bundle, or committed file holds a secret value.
USE_BUILD_SECRET_MOUNTS_CHECK — Confirm no Dockerfile `ARG` or `ENV` carries a token, password, or key.
TREAT_CLIENT_VALUES_AS_PUBLIC_CHECK — Confirm no `NEXT_PUBLIC_`, `EXPO_PUBLIC_`, or similar variable holds a server-side secret.
KEEP_ENV_FILES_LOCAL_CHECK — Confirm `.env` is ignored by git and a `.env.example` lists every setting with empty values.
PASS_DOTENV_PATH_EXPLICITLY_CHECK — Verify every `load_dotenv` call names its path and its `override` choice.
MASK_DERIVED_SECRETS_IN_CI_CHECK — Verify every value derived from a secret in a workflow is registered with `::add-mask::` before use.
STORE_ONE_VALUE_PER_SECRET_CHECK — Confirm no CI secret holds a JSON object or several values.
DISABLE_SHELL_TRACING_CHECK — Confirm no CI step runs with `set -x` while it expands a secret.
PASS_SECRETS_OUTSIDE_ARGV_CHECK — Confirm no command line in scripts or workflows carries a secret value as an argument.
TYPE_SECRETS_AS_SECRETSTR_CHECK — Verify every secret setting is typed so its string form is masked.
TURN_OFF_LOCALS_CAPTURE_CHECK — Confirm the error reporter disables or scrubs local-variable capture.
SEND_KEYS_IN_HEADERS_CHECK — Confirm no outgoing request puts an API key or token in the URL.
MOUNT_ROTATING_SECRETS_AS_FILES_CHECK — Confirm rotating secrets are not injected through env vars or `subPath` mounts.
BOUND_SECRET_CACHE_TTL_CHECK — Verify every secret cache and sync interval is shorter than the rotation overlap.
ENCRYPT_SECRETS_IN_GIT_CHECK — Confirm every secret in the repo is encrypted with SOPS or Sealed Secrets.
GRANT_PER_SERVICE_ACCESS_CHECK — Verify each service's store policy grants read access only to that service's secrets.
SCAN_HISTORY_WITH_TWO_SCANNERS_CHECK — Run betterleaks or gitleaks `git` and `trufflehog filesystem --no-verification` on the repo, and confirm every finding is baselined or rotated.
SCAN_IMAGE_LAYERS_CHECK — Run a layer-aware secret scan on each built image, and confirm it reports no finding.
CHECK_SECRET_PRESENCE_NOT_VALUE_CHECK — Confirm no command run in the session printed a secret value or a secret file.
REJECT_UNKNOWN_SETTING_KEYS_CHECK — Confirm a test starts the service with a misspelt prefixed variable and sees startup fail naming it.
