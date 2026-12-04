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

### Timelines

`timeline()` places steps in time and plays them as one: it can be played, paused, sought (to a time or a label), reversed and repeated. A step animates an element
(Web Animations keyframes) or calls a function with its progress (a canvas, a counter, an SVG attribute). Under reduced motion `play()` jumps to the end at once, so the
page ends in the same state without the motion; turning reduced motion on while it plays does the same.

```js
import { timeline } from "athena-ui-js/motion";      // only in athena-ui-js/motion, not in the main entry

const tl = timeline({ onUpdate: ({ time, progress }) => slider.value = progress });
tl.add(card, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: "both" })
  .label("title")
  .add(heading, [{ translate: "0 12px" }, { translate: "0 0" }], { duration: 400, at: "-=150", fill: "both" })
  .add(progress => counter.textContent = Math.round(progress * 100), { duration: 800, at: "title", easing: "easeOutCubic" });
await tl.play();          // tl.pause(), tl.reverse(), tl.seek("title"), tl.seek(250), tl.progress = 0.5, tl.cancel()
```

- **Where a step starts (`at`)**: a time in ms, `">"` (after the step before: the default), `"<"` (with the step before), `"+=200"` / `"-=200"` (after / before the end of the
  step before), a label, or a label with an offset (`"title+=100"`). `timelinePosition()` is that rule on its own.
- **`fill`**: an element step holds its end state after it is over. Before it starts it leaves the element alone (`"forwards"`, the default); `"both"` shows its first
  keyframe from the start of the timeline, so things that come in one after the other stay hidden until their turn.
- **Options**: `onUpdate`, `repeat` (more plays after the first; `Infinity` until paused), `rate` (also `tl.rate = 2`), `commit` (write the end states to the elements when it
  ends and drop the animations), `signal` (an `AbortSignal` cancels it).
- The steps hold their state as long as the timeline lives: `cancel()` gives the elements their own style back.

### Sprite animation

`spriteAnimation(element, options)` plays a sprite sheet on an element: an image of frames of the same size in a grid, numbered from the top left, row by row. A sprite has
states with their frames, speed and whether they loop. Under reduced motion it stands still on one frame of the state (`still`, by default its first).

```js
import { spriteAnimation } from "athena-ui-js/motion";

const hero = spriteAnimation("#hero", {
    image: "/img/hero.png", frameWidth: 32, frameHeight: 32, columns: 8, pixelated: true, label: "The hero",
    states: { idle: { frames: { from: 0, to: 3 }, fps: 6 }, run: { frames: { from: 8, to: 15 }, fps: 12 }, jump: { frames: [16, 17, 18], fps: 10, loop: false } }
});
hero.play("run");
await hero.play("jump");      // a state that does not loop resolves on its last frame
hero.pause(); hero.resume(); hero.stop(); hero.showFrame(4); hero.destroy();
```

- **Size**: the element is `frameWidth` wide with the frame's ratio; a `width` in your CSS scales it (the sheet is sized in percent, so a frame always fills the element).
  `pixelated: true` keeps pixel art sharp.
- **The sheet**: `image` is put in a CSS `url()` (escaped, so it cannot add CSS); the `img-src` of your policy decides what may load. Without `image` your CSS gives it:
  `.hero { --athena-sprite-image: url(/img/hero.png); }`.
- **Accessibility**: a sprite is decorative (`aria-hidden`) unless it has a `label` (then `role="img"`). A loop that lasts more than five seconds needs a way to stop it in
  the page (WCAG 2.2.2): call `pause()` or `stop()` from a button, or start it only when the person asks.
- `spriteFrames()` and `spriteFramePosition()` are the frame maths on their own.

The game loop, a canvas and one clock for many sprites belong to the 2D work (6.3) and are not here yet.
