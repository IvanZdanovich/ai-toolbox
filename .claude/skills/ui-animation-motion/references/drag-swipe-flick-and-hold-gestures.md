# Drag, swipe, flick, and hold gestures on the web

DRAWER_LIBRARY_BEFORE_HAND_WRITTEN_SWIPE — Base UI Drawer and Vaul already handle swipes, focus, and Escape; use what the project has.
Wrong: write a bottom sheet from pointer events. Focus, scroll inside the sheet, and cancelled swipes each become a bug.
Check: a hand-written gesture exists only where no installed or headless library covers it.

DRAGGED_ELEMENT_HAS_NO_TRANSITION_WHILE_POINTER_DOWN — The element moves exactly as far as the finger, with no easing or spring.
Wrong: leave the open and close transition on. The panel trails behind the finger.
Check: during a drag, the computed `transition-duration` of the element is 0.

DRAG_WRITES_TRANSFORM_ON_ELEMENT_NOT_PARENT_VARIABLE — A CSS variable is inherited, so a change recalculates the style of every child.
Wrong: update `--y` on the parent at each move. In a Chromium 160 probe with 3,000 rows, each step took 1.92 ms, against 0.02 ms.
Check: the move handler sets `style.transform` on the dragged element, or a motion value.

GRAB_STARTS_FROM_COMPUTED_TRANSFORM_NOT_STATE — State holds the target, but a moving element is somewhere on the way.
Wrong: start the drag from the saved position. In a probe, a panel on its way to 400 px was at 183 px, so it would jump 217 px.
Check: `pointerdown` reads `getComputedStyle(el).transform`, and a panel caught halfway does not jump.

DISMISS_BY_HALF_DISTANCE_OR_FLICK_SAME_DIRECTION — A flick is a short, fast swipe; about 500 px per second is a starting point.
Wrong: test distance only. A quick flick does nothing. If you test only speed, a flick back to cancel closes the panel.
Check: tests cover a slow long drag, a short flick, and a flick back.

RELEASE_SPEED_FROM_LAST_MOVE_ZERO_AFTER_50MS_REST — A finger that stops sends no more moves, so the last speed still looks fast.
Wrong: use the last speed without its age. The user drags, stops to think, lets go, and the panel flies away.
Check: a drag that rests before release returns or stays by distance alone.

POINTERCANCEL_RETURNS_TO_REST_NEVER_DISMISSES — The browser sends it when it takes the touch over, usually to scroll.
Wrong: listen for `pointerup` only. In a Chromium 160 touch probe with the default `touch-action`, `pointercancel` came and `pointerup` never did.
Check: `pointercancel` has a handler, and it never runs the action.

HOLD_TO_CONFIRM_FIRED_BY_TIMER_NOT_TRANSITIONEND — Browsers shorten a transition that is reversed and started again.
Wrong: delete when the fill's `transitionend` arrives. In a Chromium 160 probe, a second press ended a 2-second hold after 0.94 seconds.
Check: a test that presses, lets go, and presses again still needs the full time.

FINGER_LEAVING_HOLD_BUTTON_CHECKED_ON_POINTERMOVE — On touch, the browser ties the pointer to the pressed element.
Wrong: cancel on `pointerleave`. In a probe, a finger moved 280 px off the button, and `pointerleave` came only after `pointerup`.
Check: the handler compares the pointer position with the button's box.

DRAG_ACTION_ALSO_WORKS_BY_BUTTON_AND_KEYBOARD — WCAG 2.2 criterion 2.5.7 (level AA) asks for a way without dragging.
Wrong: allow sorting only by drag. People who use a switch, a head pointer, or a keyboard cannot sort.
Check: each drag has a button or menu that gives the same result.
