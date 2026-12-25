---
name: ui-animation-motion
description: Use when adding or changing animation, transitions, parallax, carousels, auto-playing media, or page and view transitions in a web app or a React Native or Flutter app. Not for 3D scenes; use web-3d-scene-development.
---

# Intent

Produce motion that runs smoothly, follows the user's reduced-motion setting, and can be paused when it plays on its own.
When entries conflict or none applies, choose less motion over more.

# Reasoning Principles

GIVE_AUTOPLAY_A_PAUSE_CONTROL — Give any motion that starts by itself and lasts more than five seconds, such as a carousel or background video, a visible pause control.
WCAG 2.2 criterion 2.2.2 requires a way to pause, stop, or hide such content at level A. Auto-updating content such as a live ticker needs a control whatever its length. The cost is a pause button.

REPLACE_MOTION_WHEN_REDUCED — Replace movement triggered by interaction with a fade or an instant change when the user has turned on reduced motion.
Use `@media (prefers-reduced-motion: reduce)` in CSS, and keep feedback such as a colour change. If you keep motion such as parallax, WCAG 2.3.3 notes it can cause dizziness, nausea, and headaches in people with vestibular disorders. The cost is a second, calmer version of each animation.

CHECK_REDUCED_MOTION_IN_JS — Check reduced motion in JavaScript and native animation code too, not only in CSS.
Use `useReducedMotion` in Motion, `matchMedia`, or `AccessibilityInfo.isReduceMotionEnabled()`. Reanimated has its own `ReduceMotion` setting per animation. If you rely on a CSS media query, it does not reach JavaScript or React Native animations. Libraries that skip the check animate for everyone. The cost is one hook per animated component.

ANIMATE_TRANSFORM_AND_OPACITY — Animate `transform` and `opacity` on the web, and a layout property only where no transform gives the effect.
The browser can run transforms and opacity on the compositor, without new layout. If you change `top`, `left`, `width`, or `height`, the browser lays out the page again on every frame. The cost is that neighbours do not move along, which an expanding panel needs.

RUN_NATIVE_ANIMATIONS_OFF_JS — Run React Native animations on the UI thread with Reanimated worklets or `useNativeDriver: true`.
UI-thread animations keep running while JavaScript is busy. If you animate on the JavaScript thread, animations freeze while it is busy, such as during a fetch. The cost is the property limits of the native driver.

DETECT_VIEW_TRANSITION_SUPPORT — Detect `document.startViewTransition` and apply the DOM change directly when it is missing.
View transitions animate between states with `startViewTransition` in single-page apps and `@view-transition { navigation: auto; }` across pages. If you skip detection, browsers without them may not get the change. The cost is a two-branch call.

GIVE_UNIQUE_TRANSITION_NAMES — Give each element a unique `view-transition-name` on the page at the moment the transition starts, such as `card-${id}` in lists.
Set the name inline per item, or with `view-transition-name: match-element` where supported. If two elements share a name, `startViewTransition` rejects with `InvalidStateError`, as in a Chromium 156 and WebKit probe. The DOM still updates, so the bug shows only as missing motion. The cost is generated names.

USE_TRANSITIONS_FOR_TOGGLES — Use CSS transitions, not keyframe animations, for states the user can toggle quickly, such as open and closed panels.
A transition interrupted midway reverses from where it is: in the probe it turned back at 89 pixels of 300. If you use a keyframe animation, it restarts from its first frame, jumping from 50% to 0%, so rapid toggles flicker. The cost is expressing the motion as two states.

ANIMATE_AUTO_HEIGHT_AS_EXTRA — Animate to `height: auto` with `interpolate-size: allow-keywords` only as an enhancement, and accept an instant change elsewhere.
For motion every browser must show, animate a `grid-template-rows` change from `0fr` to `1fr` instead. If you depend on `interpolate-size`, some browsers jump: Chromium animated the height, but WebKit 27 jumped straight to the full 84 pixels. The cost is a wrapper element.

ANIMATE_ENTRY_WITH_START_STYLE — Animate elements entering the page, or leaving `display: none`, with `@starting-style` and `transition-behavior: allow-discrete`.
`@starting-style` gives the browser a "before" state. Exits in React still need the element kept mounted until the animation ends, such as with `AnimatePresence`. If you skip it, a popover or dialog shown with `display: block` just pops in, because first styles never transition. The cost is extra rules per component.

NAME_TRANSITION_PROPERTIES — Name the properties in each `transition`, never `transition: all`.
Named properties limit what can animate. If you write `transition: all`, `all` animates later changes by accident, such as `width` or theme colours. Layout then runs on each frame. Following this costs a longer declaration.

ANIMATE_SHADOW_THROUGH_OPACITY — Animate shadows and blurs by fading a pseudo-element that already has the final shadow, instead of animating `box-shadow` or `filter: blur()`.
`opacity` runs on the compositor. If you animate `box-shadow`, it repaints on every frame, and on a list of cards with hover lift, low-end phones drop frames. The cost is an extra pseudo-element.

KEEP_DURATIONS_UNDER_500MS — Keep interface transitions between about 100 and 500 ms, shorter for small elements and exits.
NN/g advises 100 to 500 ms for UI animations, and Material 3's motion tokens use 50 to 200 ms for small changes. Use ease-out for entering elements and ease-in for leaving ones. If you make motion longer, every repeated action feels slow. The cost is less dramatic motion.

SET_WILL_CHANGE_TEMPORARILY — Set `will-change` only on elements about to animate, and remove it afterwards.
MDN calls `will-change` a last resort and warns that wide use takes memory and can slow the page. If you set `will-change: transform` on every list row, each gets its own compositing layer. That can exhaust GPU memory on phones. The cost is toggling a class.

# Output Shape

GUARD_MOTION_LIKE_EXAMPLE — Guard motion in CSS as below, keeping a short fade for reduced motion.
The default plays the slide, and the media query swaps it for a fade. The cost is one more rule per animation.

```css
.panel { transition: transform 200ms ease-out, opacity 200ms ease-out; }
@media (prefers-reduced-motion: reduce) {
  .panel { transition: opacity 150ms linear; transform: none; }
}
```

# Validation

GIVE_AUTOPLAY_A_PAUSE_CONTROL_CHECK — Confirm every auto-playing animation longer than five seconds has a pause control.
REPLACE_MOTION_WHEN_REDUCED_CHECK — Confirm each changed animation has a reduced-motion version in CSS, JavaScript, or native code.
ANIMATE_TRANSFORM_AND_OPACITY_CHECK — Confirm no web animation targets a layout property where `transform` gives the same effect.
GIVE_UNIQUE_TRANSITION_NAMES_CHECK — Confirm no `view-transition-name` value is shared by two elements rendered at the same time.
NAME_TRANSITION_PROPERTIES_CHECK — Confirm no stylesheet uses `transition: all`.
