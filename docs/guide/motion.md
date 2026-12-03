# Motion

Part of the [Athena UI guide](../../README.md#guide). Current version: see the [README](../../README.md).

## Motion: animations and transitions

Motion is an enhancement. Every transition and animation of Athena UI reads the tokens `--athena-duration-fast` (120 ms), `--athena-duration-base` (200 ms) and `--athena-duration-slow` (360 ms),
and `--athena-ease-standard`, `-in`, `-out` and `-spring`, so one variable slows down or switches off all of it. They are **0 under reduced motion**: when the system asks for it
(`prefers-reduced-motion`), or the person does (`data-motion="reduce"` on `<html>`, which `setMotion("reduce")` sets; `"full"` keeps the motion although the system asks for less).
Nothing waits for a transition before it works, and nothing needs an inline style (a strict Content-Security-Policy is fine: CSS classes, custom properties and the Web Animations API).

What the components do by themselves:
- a **dialog** fades and rises in and fades out; the **dropdown menu** and the **tooltip** fade; a **toast** slides in and out; an **accordion** opens smoothly;
  a **progress bar** moves smoothly; a **skeleton** (`generateSkeleton`) shimmers;
- a **chart** draws itself the first time (bars grow, the line is drawn, slices pop in; `animate: false` turns it off, and it never replays while streaming or zooming);
- the **theme manager** cross-fades colours when the theme or the mode changes (`createThemeManager({ transition: false })` turns it off);
- a **table** with `animateRows: true` slides its rows to their new place when sorted, filtered or paged (at most 60 rows, not in a virtual table);
- the **router** with `transition: true` makes a page change a view transition (`document.startViewTransition`): the old page cross-fades into the new one, and elements with a
  `view-transition-name` move from one page to the next. The old page stays until the page function of the new one has finished, so a page that needs long should draw something first.

`athena-ui-js/motion` has the same tools for your own code; all of them resolve at once under reduced motion:

```js
import { animate, flip, stagger, spring, tween, easings, transition, viewTransition, setMotion, prefersReducedMotion } from "athena-ui-js/motion";

await animate(card, [{ opacity: 0, translate: "0 16px" }, { opacity: 1, translate: "0 0" }]);   // the Web Animations API, with the tokens as defaults; resolves at the end
await flip(list, () => list.append(...sorted));                    // rows slide from where they were to where they are; new ones fade in
await stagger(items, (item, index, delay) => animate(item, frames, { delay }), { step: 40 });   // one after the other
const { easing, duration } = spring({ stiffness: 220, damping: 12 });                           // a spring as a CSS easing (linear()), it overshoots
await animate(ball, [{ translate: "0 0" }, { translate: "240px 0" }], { easing, duration });
tween({ from: 0, to: 100, duration: 600, easing: easings.easeOutCubic, onUpdate: value => counter.textContent = Math.round(value) });   // numbers over time (games, counters)
await transition(panel, () => panel.classList.add("open"));        // a change made with CSS: resolves when its transition is over
await viewTransition(() => swapContent());                         // cross-fades the change where the browser can
setMotion("reduce");                                                // "system" | "reduce" | "full"
```

In a page that is not drawn (a hidden tab) there are no frames: `animate` and `tween` finish by a timer, so nothing hangs. Dialogs and toasts stay in the page for the length of their
exit transition (none under reduced motion); in your tests call `setMotion("reduce")` first, so they are gone at once.
