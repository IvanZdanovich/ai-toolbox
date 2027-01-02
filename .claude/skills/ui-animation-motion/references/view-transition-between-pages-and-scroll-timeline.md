# View transitions between pages, and scroll-driven animation

VIEW_TRANSITION_NAVIGATION_AUTO_IN_CSS_OF_BOTH_PAGES — Both pages also need the same origin; Firefox joined in December 2026, so older versions just navigate.
Wrong: add `@view-transition { navigation: auto; }` to the new page only. In a Chromium 160 probe there was no transition and no error.
Check: `event.viewTransition` in a `pagereveal` listener is not null.

AT_VIEW_TRANSITION_INSIDE_REDUCED_MOTION_NO_PREFERENCE — Put the rule inside `@media (prefers-reduced-motion: no-preference)`.
Wrong: write it at the top level. In a Chromium 160 probe, the transition still ran with reduced motion turned on.
Check: with reduced motion on, `event.viewTransition` is null.

ANIMATION_TIMELINE_DECLARED_AFTER_ANIMATION_SHORTHAND — `animation` resets the timeline to `auto`, so the order of the two lines matters.
Wrong: put `animation-timeline: view()` first. The animation ignores the scroll and plays once at load.
Check: the computed `animation-timeline` of the element is not `auto`.

SCROLL_TIMELINE_START_STATE_ONLY_INSIDE_SUPPORTS — Put the hidden state and the animation in `@supports (animation-timeline: view())`.
Wrong: write `opacity: 0` in the base rule. A browser without scroll timelines never shows the text.
Check: with the `@supports` block removed, all content is visible.
Why: Firefox has had scroll timelines only since version 159, from October 2026.
