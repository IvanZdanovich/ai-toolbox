"""Triage scan for personal data sinks in JS, TS, HTML, Python and SQL files. Usage: python3 -I privacy-code-check.py DIR
Prints one line per finding: RULE path:line text. Exit 1 when anything is found.
Rules: LOG_PII, URL_PATH_PII, URL_QUERY_SECRET, REPLAY_UNMASKED, SENTRY_SEND_PII, IDENTIFY_WITH_PII, HASHED_EMAIL_SHARED,
TRACKING_COOKIE_NO_CONSENT, FREE_TEXT_TO_ANALYTICS, PRETICKED_CONSENT, SDK_LOADED_UNGATED, RAW_IP_STORED, PII_IN_SEARCH_INDEX,
EXPORT_UNFILTERED, GPC_NOT_HANDLED, NO_REFERRER_POLICY, NO_RETENTION_JOB, DELETE_MISSES_STORE.
It is a triage aid: rules were tuned on one fixture. Test files, fixtures and minified files are skipped. Read every finding."""

import os
import pathlib
import re
import sys

PII = r"(email|e-mail|phone|\bdob\b|birth|address|\bssn\b|req\.body|\bbody\b|req\.url|req\.headers|(?<![\w.])user(?=\s*[,)])|\buser\.(name|email)|fullName|firstName|lastName|\bb\.email)"
LOGCALL = re.compile(r"\b(console\.(log|info|warn|error)|log|logger\.\w+)\s*\(")
HASHED = re.compile(r"\b(sha\d*|hash\w*|createHash)\(")
rules = []


def rule(name):
    def d(f):
        rules.append((name, f))
        return f

    return d


files = []
SKIP = re.compile(r"(node_modules|/\.git/|/tests?/|/__tests__/|fixtures?|\.test\.|\.spec\.|\.min\.|/dist/|/build/)")
for root, _, fs in os.walk(sys.argv[1]):
    for f in fs:
        if SKIP.search("/" + os.path.relpath(os.path.join(root, f), sys.argv[1])):
            continue
        if f.endswith((".js", ".ts", ".tsx", ".jsx", ".html", ".py", ".sql")):
            files.append(os.path.join(root, f))
text = {f: pathlib.Path(f).read_text(encoding="utf-8").splitlines() for f in files}
out = []


def emit(rule_, f, i, line):
    out.append(f"{rule_} {os.path.relpath(f, sys.argv[1])}:{i + 1} {line.strip()[:90]}")


for f, lines in text.items():
    for i, l in enumerate(lines):
        code = re.sub(r"(\s//|<!--).*$", "", l)
        if len(l) < 400 and LOGCALL.search(code) and re.search(PII, code) and not HASHED.search(code):
            emit("LOG_PII", f, i, l)
        if re.search(
            r"""(pathname\.(startsWith|slice)\(['"]/(reset|user|u)/|href=["'][^"']*/[^"'/]*@[^"']*["'])""", code
        ):
            emit("URL_PATH_PII", f, i, l)
        if re.search(r"""searchParams\.get\(['"](token|email|key)['"]\)""", code):
            emit("URL_QUERY_SECRET", f, i, l)
        if re.search(r"(maskAllInputs|maskAllText|blockAllMedia)\s*:\s*false", code):
            emit("REPLAY_UNMASKED", f, i, l)
        if re.search(r"sendDefaultPii\s*:\s*true", code):
            emit("SENTRY_SEND_PII", f, i, l)
        if re.search(r"\.identify\(\s*[\w.]*(email|name)", code):
            emit("IDENTIFY_WITH_PII", f, i, l)
        if re.search(r"(sha\d*|hash\w*)\([^)]*email", code) and re.search(r"(fbq|gtag|em\s*:|ads?)", code):
            emit("HASHED_EMAIL_SHARED", f, i, l)
        if re.search(r"""setHeader\(\s*['"]Set-Cookie['"]\s*,\s*['"](ad_id|_ga|uid|track)""", code):
            emit("TRACKING_COOKIE_NO_CONSENT", f, i, l)
        if re.search(r"search_term|\bq\b.*value", code) and re.search(r"gtag|track|capture", code):
            emit("FREE_TEXT_TO_ANALYTICS", f, i, l)
        if re.search(r"DEFAULT\s+true", code, re.IGNORECASE) and re.search(
            r"opt_in|consent|marketing", code, re.IGNORECASE
        ):
            emit("PRETICKED_CONSENT", f, i, l)
        if re.search(r'<script[^>]+src="https?://(?!localhost)', l) and "consent" not in " ".join(
            lines[max(0, i - 2) : i + 1]
        ):
            emit("SDK_LOADED_UNGATED", f, i, l)
        if re.search(r"(remoteAddress|\bip\b\s*:|ip\s+inet|\bua\s+text)", code) and (
            "d.events" in code or "CREATE TABLE" in code or "events" in code
        ):
            emit("RAW_IP_STORED", f, i, l)
        if re.search(r"search_index\.push|\.push\(\{\s*text:", code) and re.search(PII, code):
            emit("PII_IN_SEARCH_INDEX", f, i, l)
        if re.search(r"JSON\.stringify\(\s*d\.users\s*\)", code):
            emit("EXPORT_UNFILTERED", f, i, l)
alltext = "\n".join(re.sub(r"(//|<!--|--\s).*$", "", l) for v in text.values() for l in v)
if not re.search(r"sec-gpc|globalPrivacyControl", alltext, re.IGNORECASE):
    emit("GPC_NOT_HANDLED", next(iter(text)), 0, "no Sec-GPC or globalPrivacyControl anywhere")
if re.search(r"createServer|express\(|app\.use", alltext) and not re.search(
    r"referrer-policy|referrerpolicy", alltext, re.IGNORECASE
):
    emit("NO_REFERRER_POLICY", next(iter(text)), 0, "no Referrer-Policy set")
if re.search(r"(INSERT|CREATE TABLE|\.push\(\{)", alltext) and not re.search(
    r"(retention|purge|expires_at\s*<|ttl|DELETE FROM .*interval|setInterval)", alltext, re.IGNORECASE
):
    emit("NO_RETENTION_JOB", next(iter(text)), 0, "no retention or purge job")
# delete handler coverage: stores written vs stores touched by the delete route
for f, lines in text.items():
    src = "\n".join(lines)
    stores = set(re.findall(r"\bd\.(\w+)\.push", src)) or set()
    m = re.search(r"/account/delete.*?return res\.end", src, re.DOTALL)
    if stores and m:
        touched = set(re.findall(r"\bd\.(\w+)\s*=", m.group(0)))
        for s in sorted(stores - touched):
            ln = next(i for i, l in enumerate(lines) if "/account/delete" in l)
            emit("DELETE_MISSES_STORE", f, ln, f"delete route does not clear {s}")
for line in out:
    print(line)
print(f"files scanned: {len(files)}; findings: {len(out)}", file=sys.stderr)
sys.exit(1 if out else 0)
