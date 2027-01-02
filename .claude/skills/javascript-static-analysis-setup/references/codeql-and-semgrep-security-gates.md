# CodeQL and semgrep security gates

CODEQL_SECURITY_AND_QUALITY_ON_PR_AND_WEEKLY — Use it for money, credentials, or tenant data; private repos need a licence.
Wrong: run it after each edit. It takes minutes, and people switch it off.
Check: such a service has both runs.
Why: it caught 12 of 15 seeded security defects, one through a wrapper in another module. It took 9 seconds on 14 files and 108 on webpack.

CODEQL_GATED_BY_ALERT_COUNT_NOT_EXIT_CODE — Upload SARIF to code scanning, or count the alerts in a script.
Wrong: your CI step trusts the exit code. It passes every time.
Check: CodeQL results gate through code scanning or an alert count, not the command's exit code.
Why: `codeql database analyze` exited 0 with 25 alerts on the seeded service.

CODEQL_THREAT_MODEL_LOCAL_FOR_CLI_AND_JOBS — Pass `--threat-model=local`; the default treats only network input as untrusted.
Wrong: keep it for a CLI tool. SQL built from `process.argv` is not reported. It passed every tool until this flag was set.
Check: a planted `process.argv` case is reported.

SEMGREP_RULE_ANCHORED_TO_MODULE_AND_REQ — Follow `references/semgrep-rules.yaml`, and add patterns for renamed imports.
Wrong: leave rules unanchored. They match `decode()` from other libraries and any object's `.query`.
Check: the rule matches no other library's `decode()`.
Why: the registry missed command injection, permissive CORS, `jwt.decode`, and SSRF on the seeded service.

ASYNC_FLAG_READ_BY_ESLINT_OR_AST_NOT_SEMGREP — Use the selector `:function[async=true]` or the AST script.
Wrong: write `async (...) => {...}` in semgrep 1.181. It also matches plain arrows and `function` expressions.
Check: no semgrep rule tests for `async`.
Why: that caused 17 false alarms on webpack.

SEMGREP_ERROR_METRICS_OFF_EXPLICIT_TARGETS — Pass `--error`, `--metrics off`, and the paths; inside a git repo it scans only tracked files.
Wrong: omit `--error`. It exits 0 on findings.
Check: every semgrep command passes `--error` and explicit target paths.
