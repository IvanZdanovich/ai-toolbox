---
name: web-accessibility-debugging
description: Use when testing semantic HTML, ARIA labels, focus states, keyboard navigation, tap targets, or color contrast in a web page through the Chrome DevTools MCP server, against web.dev guidance. Not for mobile apps, use mobile-accessibility-testing; or for a full WCAG audit of an app, use web-accessibility-testing.
---

# Intent

Produce accessibility findings that each name an element, the guideline it breaks, and a fix, backed by a measurement.
When entries conflict or none applies, trust what assistive technology receives over what the page looks like.

# Steps

FLOW: AUDIT → COLLECT → SNAPSHOT → PROBE → VALIDATE

AUDIT — Audit the page with `lighthouse_audit` in `"navigation"` mode with an `outputDirPath`, then read `scores` and `audits.failed` by query.
Done when every score below 1 is listed as a violation to follow up. If you probe by hand first, manual checks repeat findings one call would have listed.

COLLECT — Collect Chrome's own issues with `list_console_messages`, `types: ["issue"]`, and `includePreservedMessages: true`.
Done when the missing labels, invalid ARIA, and low contrast it names are listed. If you collect without preserved messages, errors raised during load are already gone.

SNAPSHOT — Snapshot the page with `take_snapshot` and keep the `uid` of each element the probes need.
Done when every element to probe has a `uid` from this snapshot. Probes run without one aim at elements by guess.

PROBE — Probe structure, names, focus, and size in any order.
Done when headings descend without a skipped level and every control and image has a name. `Tab` and `Shift+Tab` must reach every element and stay inside an open modal. Tap targets and contrast are measured by snippet with the element's `uid`.

VALIDATE — Validate the findings by running every check in `# Validation`, fixing each failure, and running them again until all pass.
Done when one full run passes every check.

# Reasoning Principles

ACCESSIBILITY_TREE_FROM_TAKE_SNAPSHOT_NOT_DOM — The tree from `take_snapshot` is what assistive technology sees; size and contrast still need a script.
Wrong: read the DOM instead. `opacity: 0`, `display: none`, and `aria-hidden="true"` look like one thing, though each reaches a screen reader differently.
Check: each claim about a screen reader cites the tree.

PAGEID_ON_EVERY_PAGE_SCOPED_TOOL — Take it from `list_pages` or `new_page`.
Wrong: leave it out. The audit reports on whichever page the server had open, not the one anybody asked about.
Check: every page-scoped call carried a `pageId`.

LIGHTHOUSE_JSON_FILTERED_BY_JQ_TO_FAILING_SELECTORS — Quote only the selector and snippet of each failing element; use `jq` or a Node one-liner.
Wrong: read or paste the whole report. It floods the context and the failures are lost among the passes.
Check: no whole report was read or pasted.
Cost: a filter written too narrowly hides a failure the full report held.

TAP_TARGET_24X24_CSS_PX_MEASURED_BY_SCRIPT — This is the threshold of WCAG 2.2 SC 2.5.8; the tree carries no geometry.
Wrong: rely on the snapshot. A target too small to hit passes unnoticed. The 48x48 figure is Lighthouse and Android guidance; report it apart, not as a WCAG failure.
Check: each tap target was measured by script rather than judged from the tree.

SCREENSHOT_LEGIBILITY_MARKED_AS_ESTIMATE — Use `take_screenshot` only for what a script cannot compute, such as text over a gradient.
Wrong: quote it as a ratio. A visual guess then reads as a measured value and gets acted on as one.
Check: every contrast call from a screenshot is marked as an estimate.

WEB_DEV_ARTICLE_URL_WITH_MD_TXT_SUFFIX — It returns raw markdown, as in `https://web.dev/articles/accessible-tap-targets.md.txt`.
Wrong: fetch the plain URL. The page arrives wrapped in navigation.
Check: each web.dev URL you fetch ends in `.md.txt`.

# Output Shape

PROBES_ONLY_FROM_SNIPPET_FILE_NAMED_PER_NUMBER — Run each from `references/accessibility-probe-devtools-snippets.md` through `evaluate_script`; add a snippet first when none fits.
Wrong: write a fresh probe. Each session measures the same thing a different way and the numbers stop comparing. If you leave out the snippet name, a measurement cannot be reproduced.
Check: every number names its snippet.

FINDING_AS_ELEMENT_GUIDELINE_FIX — Write `<selector or uid> | <guideline> | <fix>`.
Wrong: use any other shape. A violation arrives without them.
Check: each finding names an element, the guideline it breaks, and a fix.

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used.
BASELINE_CHECK — Confirm a Lighthouse audit ran before the manual probes and that its failures were read by query rather than whole.
ISSUE_CHECK — Verify console issues were read with preserved messages on, so load-time problems are included.
FOCUS_CHECK — Confirm every interactive element was reachable by keyboard and that an open modal held focus.
