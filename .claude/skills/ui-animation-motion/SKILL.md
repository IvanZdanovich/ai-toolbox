---
name: ui-animation-motion
description: Use when adding or changing animation, transitions, parallax, carousels, auto-playing media, drag and swipe gestures, or page and view transitions in a web app or a React Native or Flutter app. Not for 3D scenes; use web-3d-scene-development.
---

# Intent

Produce motion that runs smoothly, follows the user's reduced-motion setting, and can be paused when it plays on its own.
When entries conflict or none applies, choose less motion over more.

# References

Building a drag, swipe, flick, or hold-to-confirm on the web: `references/drag-swipe-flick-and-hold-gestures.md`
Several elements move together, or an exit, Back, or theme switch: `references/entrance-order-stagger-exit-and-theme-switch.md`
Animating between two pages of a site, or along with the scroll: `references/view-transition-between-pages-and-scroll-timeline.md`

# Reasoning Principles

MOTION_PURPOSE_NAMED_OR_ANIMATION_DROPPED — Valid ones are feedback, showing where something came from, or softening a jump; this is a practitioner default.
Wrong: fade in each section on scroll because the page feels static. Readers wait for text that was already loaded.
Check: you can name the purpose of each new animation in one of these words.

AUTOPLAY_OVER_5S_HAS_VISIBLE_PAUSE_CONTROL — WCAG 2.2 criterion 2.2.2 (level A) covers carousels and video; a live ticker needs a control at any length.
Wrong: let a carousel run with no control. A user who is distracted by motion cannot stop it.
Check: every auto-playing animation longer than five seconds has a pause control.

PREFERS_REDUCED_MOTION_GETS_FADE_OR_INSTANT_CHANGE — Use `@media (prefers-reduced-motion: reduce)`, and keep feedback such as a colour change.
Wrong: keep motion such as parallax. WCAG 2.3.3 notes it can cause dizziness, nausea, and headaches in people with vestibular disorders.
Check: each changed animation has a reduced-motion version in CSS, JavaScript, or native code.

REDUCED_MOTION_CHECKED_IN_JS_AND_NATIVE_CODE_TOO — Use `useReducedMotion` in Motion, `matchMedia`, `AccessibilityInfo.isReduceMotionEnabled()`, or Reanimated's `ReduceMotion`.
Wrong: rely on a CSS media query. It does not reach JavaScript or React Native animations. Libraries that skip the check animate for everyone.
Check: every animation started from JavaScript or native code reads the setting.

RN_ANIMATION_ON_UI_THREAD_REANIMATED_OR_USENATIVEDRIVER — Use Reanimated worklets or `useNativeDriver: true`, within the property limits of the native driver.
Wrong: animate on the JavaScript thread. Animations freeze while it is busy, such as during a fetch.
Check: no `Animated` call sets `useNativeDriver: false` without a reason.

STARTVIEWTRANSITION_DETECTED_WITH_DIRECT_DOM_FALLBACK — Test for `document.startViewTransition`, and apply the DOM change directly when it is missing.
Wrong: skip detection. Browsers without them may not get the change.
Check: the change still happens in a browser without view transitions.
Why: View transitions animate between states with `startViewTransition` in single-page apps and `@view-transition { navigation: auto; }` across pages.

VIEW_TRANSITION_NAME_UNIQUE_AT_TRANSITION_START — Use `card-${id}` in lists, or `view-transition-name: match-element` where supported.
Wrong: two elements share a name. `startViewTransition` rejects with `InvalidStateError`, as in a Chromium 156 and WebKit probe. The DOM still updates, so the bug shows only as missing motion.
Check: no `view-transition-name` value is shared by two elements rendered at the same time.

CSS_TRANSITION_NOT_KEYFRAMES_FOR_QUICK_TOGGLES — An interrupted transition reverses from where it is, as open and closed panels need.
Wrong: use a keyframe animation. It restarts from its first frame, jumping from 50% to 0%, so rapid toggles flicker.
Check: no state the user can toggle quickly uses a keyframe animation.
Why: A transition interrupted midway reverses from where it is: in the probe it turned back at 89 pixels of 300.

HEIGHT_AUTO_INTERPOLATE_SIZE_ONLY_AS_ENHANCEMENT — For `height: auto`, use `interpolate-size: allow-keywords` where a jump is fine; else animate `grid-template-rows` from `0fr` to `1fr`.
Wrong: depend on `interpolate-size`. Some browsers jump: Chromium animated the height, but WebKit 27 jumped straight to the full 84 pixels.
Check: the panel opens correctly in a browser without `interpolate-size`.

STARTING_STYLE_AND_ALLOW_DISCRETE_FOR_DISPLAY_NONE_ENTRY — Use `@starting-style` with `transition-behavior: allow-discrete`; in React, `AnimatePresence` keeps an exiting element mounted.
Wrong: skip it. A popover or dialog shown with `display: block` just pops in, because first styles never transition.
Check: elements that enter from `display: none` have a starting style.

TRANSITION_NAMES_PROPERTIES_NEVER_ALL — Named properties limit what can animate.
Wrong: write `transition: all`. `all` animates later changes by accident, such as `width` or theme colours. Layout then runs on each frame.
Check: no stylesheet uses `transition: all`.

SHADOW_AND_BLUR_FADE_BY_PSEUDO_ELEMENT_OPACITY — The pseudo-element already has the final shadow, and `opacity` runs on the compositor.
Wrong: animate `box-shadow`. It repaints on every frame, and on a list of cards with hover lift, low-end phones drop frames.
Check: no transition or animation changes `box-shadow` or `filter: blur()`.

UI_TRANSITION_100_TO_500MS_EASE_OUT_IN_EASE_IN_OUT — A starting point; use 50 to 200 ms for small changes, ease-out to enter, and ease-in to leave.
Wrong: make motion longer. Every repeated action feels slow.
Check: every interface transition is within the range.
Why: Material 3's motion tokens are 50 to 200 ms for short, 250 to 400 ms for medium, and 450 to 600 ms for long changes.

CLOSED_PANEL_KEPT_IN_DOM_HAS_INERT — Transparent or off-screen content still takes focus; `inert` removes it from the tab order and from screen readers.
Wrong: hide a drawer with only `opacity: 0`, a transform, and `pointer-events: none`. In a Chromium 160 probe, Tab landed on its hidden Delete button.
Check: Tab skips every control inside a closed panel.

TRANSITION_VARIABLE_DEFINED_OR_HAS_FALLBACK — Write `var(--ease-out, ease-out)`; one undefined variable makes the whole declaration invalid.
Wrong: use a misspelled variable for one property. In a Chromium 160 probe, the opacity transition beside it was lost too, with no error.
Check: every variable in a `transition` or `animation` value is defined or has a fallback.

POPOVER_TRANSFORM_ORIGIN_AT_TRIGGER_DIALOG_AT_CENTER — Radix and Base UI expose the point as a CSS variable; this is a practitioner default.
Wrong: scale a menu from its own centre, which is the CSS default. It seems to appear from nowhere, not from the button that opened it.
Check: each popover, menu, and tooltip that scales sets `transform-origin` to its trigger side.

KEYBOARD_SHORTCUT_ACTION_HAS_NO_ANIMATION — Command menus and list navigation run many times a day; this is a practitioner default.
Wrong: animate the selected row as the arrow keys move it. The highlight lags behind fast key presses.
Check: an action started by a shortcut or an arrow key shows its result at once.

# Output Shape

MOTION_CSS_WITH_REDUCED_MOTION_FADE — The default plays the slide, and the media query swaps it for a short fade, as below.
Wrong: remove all feedback under reduced motion. The panel then appears with no sign of what changed.
Check: each slide in the stylesheet has its fade.

```css
.panel { transition: transform 200ms ease-out, opacity 200ms ease-out; }
@media (prefers-reduced-motion: reduce) {
  .panel { transition: opacity 150ms linear; transform: none; }
}
```

# Validation

POINT_CHECKS_PASS_CHECK — Confirm the `Check:` line passes for each point used.
RUN_BASICS_SCRIPT_CHECK — Run `python3 -I references/check_basics.py <changed paths>`, and fix each rule it reports or write the reason beside `basics-ok`.
