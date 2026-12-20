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

READ_TREE_AS_SCREEN_READER — Read the accessibility tree from `take_snapshot` as what assistive technology sees.
If you read the DOM instead, `opacity: 0`, `display: none`, and `aria-hidden="true"` look like one thing, though each reaches a screen reader differently. The cost is that the tree shows no layout, so size and contrast still need a script.

PASS_PAGE_ID_EVERYWHERE — Pass a `pageId` from `list_pages` or `new_page` to every page-scoped tool.
If you leave it out, the audit reports on whichever page the server had open, not the one anybody asked about. The cost is one `list_pages` call before the first page tool.

FILTER_REPORT_BY_QUERY — Filter the Lighthouse JSON with `jq` or a Node one-liner, quoting only the selector and snippet of failing elements.
If you read or paste the whole report, it floods the context and the failures are lost among the passes. The cost is that a filter written too narrowly hides a failure the full report held.

MEASURE_TAP_TARGETS_BY_SCRIPT — Measure tap targets with a script against 24x24 CSS pixels, the WCAG 2.2 SC 2.5.8 threshold.
The accessibility tree carries no geometry. If you rely on the snapshot, a target too small to hit passes unnoticed. The 48x48 figure is Lighthouse and Android guidance; report it apart, not as a WCAG failure.

FALL_BACK_TO_SCREENSHOT — Fall back to `take_screenshot` for legibility a script cannot compute, such as text over a gradient, and mark the result as an estimate.
If you quote it as a ratio, a visual guess reads as a measured value and gets acted on as one. The cost is an image in context and a result nobody can reproduce exactly.

APPEND_MD_TXT_TO_DOCS — Append `.md.txt` to a web.dev article URL to read raw markdown.
`https://web.dev/articles/accessible-tap-targets.md.txt`. Without it the page arrives wrapped in navigation.

# Output Shape

SOURCE_PROBES_FROM_SNIPPETS — Source every probe from `references/a11y-snippets.md` through `evaluate_script`, naming the snippet behind each number.
If you write a fresh probe, each session measures the same thing a different way and the numbers stop comparing. If you leave out the snippet name, a measurement cannot be reproduced. The cost is that a case no snippet covers needs a new snippet added first.

REPORT_ELEMENT_GUIDELINE_FIX — Report each failure as `<selector or uid> | <guideline> | <fix>`.
The form keeps each violation with its element and remedy. If you use any other shape, a violation arrives without them. The cost is a fixed form with no room for a finding that spans several elements.

# Validation

PAGE_ID_CHECK — Verify every page-scoped call carried a `pageId`.
BASELINE_CHECK — Confirm a Lighthouse audit ran before the manual probes and that its failures were read by query rather than whole.
ISSUE_CHECK — Verify console issues were read with preserved messages on, so load-time problems are included.
FOCUS_CHECK — Confirm every interactive element was reachable by keyboard and that an open modal held focus.
SIZE_CHECK — Verify each tap target was measured against 24x24 CSS pixels by script rather than judged from the tree.
SNIPPET_CHECK — Confirm every number names its snippet and every contrast call from a screenshot is marked as an estimate.
FINDING_CHECK — Confirm each finding names an element, the guideline it breaks, and a fix.
