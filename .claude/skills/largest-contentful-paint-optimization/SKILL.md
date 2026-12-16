---
name: largest-contentful-paint-optimization
description: Use when a page's hero image or main content appears too late, or Largest Contentful Paint is slow, and the page can be traced with the Chrome DevTools MCP server. Not for React or Next.js code changes across all Core Web Vitals; use web-vitals-optimization.
---

# Intent

Produce LCP fixes aimed at the subpart a trace shows furthest over its share, each proven by a second trace.
When entries conflict or none applies, trust the trace over any guess about what is slow.

# Steps

FLOW: TRACE → ANALYZE → IDENTIFY → [INSPECT] → FIX → VERIFY ↺ FIX → VALIDATE

TRACE — Trace the page by navigating with `navigate_page`, then recording with `performance_start_trace` using `reload: true` and `autoStop: true`.
Done when the trace and its insight set ids are in hand. Advice given before a trace compresses an image while render delay was the real cost.

ANALYZE — Analyze LCPBreakdown, DocumentLatency, RenderBlocking, and LCPDiscovery with `performance_analyze_insight`.
Done when the subpart furthest above its share is named. Without the shares, no subpart is identifiably at fault.

IDENTIFY — Identify the LCP element with the identify-element and audit-issues snippets from `references/lcp-snippets.md`.
Done when the element tag, resource URL, lazy loading, missing `fetchpriority`, and blocking scripts are known. If you guess the element from the layout, it is often the wrong one.

INSPECT — Inspect an image or font LCP by listing requests with `resourceTypes: ["Image", "Font"]` and fetching the LCP one with `get_network_request`.
Done when its start time against the document splits load delay from load duration. Without the split, a slow server and a late discovery look alike.

FIX — Fix the failing subpart with its strategy from `references/optimization-strategies.md`, one subpart at a time.
Done when one change is applied. If you change several things at once, a moved number cannot be credited to any one change.

VERIFY — Verify the change by re-tracing with reload and comparing the new breakdown against the old.
Done when the bottleneck dropped again under `emulate` at `networkConditions: "Fast 3G"` and `cpuThrottlingRate: 4`, or the work returns to FIX. A fast machine hides the delay real users meet.

VALIDATE — Validate the result by running every check in `# Validation`, fixing each failure, and running them again until all pass.
Done when one full run passes every check.

# Reasoning Principles

CALL_LCP_BY_THRESHOLD — Call 2.5 seconds or less good, 2.5 to 4.0 seconds in need of work, and over 4.0 seconds poor.
The thresholds turn a number into a verdict. If you report a number without them, the reader has to supply the judgment themselves.

EXPECT_SUBPART_SHARES — Expect time to first byte near 40%, resource load delay under 10%, load duration near 40%, and render delay under 10% of total LCP.
These shares are what makes one subpart identifiably at fault. The cost is that these are typical values, and a text LCP with no resource will not match them.

ATTACK_WORST_SUBPART_FIRST — Attack the subpart furthest above its share, not the one easiest to change.
The subpart furthest above its share is the one at fault. If you save time anywhere else, it shifts into another subpart and the total does not move. The cost is that cheap wins elsewhere wait, even when they are safe.

CUT_FILE_SIZE_BEFORE_MARKUP — Cut load duration with WebP or AVIF, `srcset`, a CDN, and `Cache-Control` before touching the markup.
These steps make the file itself smaller or faster to deliver. If you skip them, you move tags around a file that is simply too large. The cost is build or CDN work that a markup change would avoid.

READ_EMPTY_URL_AS_TEXT — Read an empty resource URL as a text LCP, and look to fonts and blocking CSS instead.
A text LCP has nothing to preload. If you suggest a preload, it names a resource that does not exist.

REACH_FOR_FONT_DISPLAY_SWAP — Reach for `font-display: swap` and inlined critical CSS when a text LCP waits on a web font.
These let the text paint before the web font arrives. If you skip them, the text is ready but a font nobody is waiting to read holds it back. The cost is a visible change of font when the web font arrives.

KEEP_LCP_IMAGE_EAGER — Keep the LCP image in a plain `<img src>` with `fetchpriority="high"`.
A plain `<img src>` lets the browser discover the image early. If you use `loading="lazy"` or `data-src`, discovery waits for JavaScript, and load delay then dominates the measurement. The cost is bandwidth taken from other early requests.

ADD_PRELOAD_IF_HIDDEN — Add `<link rel="preload" fetchpriority="high">` when the LCP image is not visible in the initial HTML.
A preload tells the browser about the image early. If you leave it out, the browser learns about the image only after script or CSS has run. The cost is a request that competes with other early ones, so preload one image only.

# Output Shape

REPORT_ALL_FOUR_SUBPARTS — Report all four subparts with their milliseconds and their share of total LCP.
The stage at fault is the only thing the reader can act on. If you report a single total, that stage stays hidden.

NAME_LCP_ELEMENT — Name the LCP element tag and its resource URL, or state that the element is text.
The element tells the reader which node to change. If you leave it out, the advice cannot be aimed at a specific node.

REPORT_CHANGE_WITH_CAUSE — Report each change as `<subpart> | <root cause> | <change>`.
This shape ties each change to the measurement that justified it. If you use any other shape, a list of tips arrives with no link to that measurement.

SEND_DETAIL_TO_REFERENCES — Send subpart detail to `references/lcp-breakdown.md`, fixes to `references/optimization-strategies.md`, and element rules to `references/elements-and-size.md`.
The references hold the detail in one place. If you restate it inline, the same material drifts between two files.

# Validation

TRACE_CHECK — Confirm a reload trace was recorded before any advice was given.
SUBPART_CHECK — Verify all four subparts were reported and that the named bottleneck is the one furthest above its target share.
ELEMENT_CHECK — Confirm the LCP element was identified by script rather than assumed from the layout.
LAZY_CHECK — Verify the LCP image carries no `loading="lazy"` or `data-src`, and is discoverable in the initial HTML.
VERIFY_CHECK — Confirm a second trace was compared against the first after each change.
EMULATION_CHECK — Verify the fix was re-tested under a throttled network and CPU.
