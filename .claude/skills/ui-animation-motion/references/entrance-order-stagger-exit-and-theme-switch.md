# Entrance order, stagger, exit, and theme switch

PANEL_OR_ITS_ITEMS_ANIMATE_NOT_BOTH — When a panel slides in, its content is already inside it; this is a practitioner default.
Wrong: slide the panel, then fade in each item. The user waits through two entrances to press one button.
Check: no child of an entering element has its own entrance.

STAGGER_MAX_300MS_TOTAL_AND_ONLY_ON_RARE_VIEWS — A stagger starts items one after another; 30 to 80 ms between them is a starting point.
Wrong: use `delay: i * 0.1` on a list. Item 20 appears two seconds late, each time the list opens.
Check: the last item starts within 300 ms, and menus and tables have no stagger.

VISIBLE_ELEMENT_CLICKABLE_DURING_SEQUENCE — An entrance must never hold back work.
Wrong: turn on the buttons when the sequence ends. A fast user clicks, and nothing happens.
Check: a click in the first 100 ms on a visible button works.

DELAYED_KEYFRAME_HAS_FILL_MODE_BOTH — Without it, the element shows its final state until the delay ends.
Wrong: set `animation: fade-in 300ms 500ms`. In a Chromium 160 probe, opacity was 1 during the delay, so the text flashed and then faded in.
Check: each animation with a delay sets `both` or `backwards`.

REMOVED_ITEM_LEAVES_LAYOUT_BEFORE_ITS_FADE — Use `mode="popLayout"` on Motion's `AnimatePresence`, or set `position: absolute` first.
Wrong: fade the item out in place. The gap stays until the fade ends, and then the list jumps.
Check: the other items start to move at the same moment as the fade.

EXIT_USES_ENTRANCE_PATH_IN_LESS_TIME — A panel from the right leaves to the right, for example in 200 ms after a 250 ms entrance.
Wrong: slide in from the right and drop out at the bottom. The user cannot tell where the panel went.
Check: each exit runs along the entrance's axis and is shorter.

BACK_MOVES_OPPOSITE_TO_NEXT — Next brings content from the right, and Back brings it from the left; mirror both in right-to-left languages.
Wrong: use one direction for both. The motion says "forward" while the user goes back.
Check: Next and Back move in opposite directions, also when pressed quickly one after the other.
Why: in Motion, pass the direction by `custom` to `AnimatePresence` as well, or the leaving view keeps the old one.

THEME_SWITCH_WITH_TRANSITIONS_OFF_FOR_ONE_FRAME — Turn off all transitions, change the theme, force a style read, then turn them on again.
Wrong: only change the class. In a probe, an element with a 300 ms colour transition was still light grey after 60 ms beside a black one.
Check: in a screenshot taken right after the switch, every surface has its new colour.

MOTION_REPLAYED_SLOW_AND_INTERRUPTED_BEFORE_DONE — Use the Animations panel in Chrome DevTools at 10% speed, then press the control twice quickly.
Wrong: watch it once at full speed. Jumps, double images, and wrong origins last only a few frames.
Check: each changed animation was seen at 10% speed and stopped halfway.
