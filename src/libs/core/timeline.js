//timeline and sprite animation for Athena UI (athena-ui-js/motion)
//Author: Csaba Tóth https://github.com/csabatibortoth/
//LICENCE: MIT
//Repository: https://github.com/csabatibortoth/athena-ui

// Two pieces of motion that are more than one animation: a timeline (steps placed in time, played, paused, sought, reversed as one) and a sprite
// sheet played on an element. The rules of the motion module hold here too: under reduced motion a timeline jumps to its end and a sprite stands
// still on one frame, nothing needs an inline style attribute (the Web Animations API and CSS custom properties, which a strict policy allows),
// and a page that is not drawn still reaches the end of a timeline. They are exported only by athena-ui-js/motion, not by the main entry.

import { easings, onMotionChange, prefersReducedMotion } from "./motion.js";

/* ------------------TIMELINE------------------- */

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

// An element, its id or a selector (like resolveElement of dom.js, which would bring the whole DOM module into athena-ui-js/motion)
const find = target => {
    if (target instanceof Element) return target;
    if (typeof target !== "string" || !target) return null;
    try {
        return document.getElementById(target) ?? document.querySelector(target);
    } catch {
        return null;
    }
};

/**
 * Where a step starts, in ms: a number (from the start), ">" (when the step before ends, the default), "<" (when the step before starts),
 * "+=200" / "-=200" (that far after / before the end of the step before), a label, or a label with an offset ("intro+=100").
 *
 * @param {number|string|undefined} at
 * @param {{start: number, end: number}|undefined} previous the step added last
 * @param {Map<string, number>} labels
 * @returns {number}
 */
export function timelinePosition(at, previous, labels) {
    const end = previous?.end ?? 0;
    if (typeof at === "number" && Number.isFinite(at)) return Math.max(0, at);
    if (at == null || at === ">") return end;
    if (at === "<") return previous?.start ?? 0;
    const match = /^(.*?)([+-])=(-?[\d.]+)$/.exec(String(at));
    const name = match ? match[1] : String(at);
    const offset = match ? Number(match[3]) * (match[2] === "-" ? -1 : 1) : 0;
    let base = end;
    if (name) {
        if (labels.has(name)) base = labels.get(name);
        else console.warn(`Athena UI: the timeline has no label "${name}"; the step is put at the end.`);
    }
    return Math.max(0, base + (Number.isFinite(offset) ? offset : 0));
}

/**
 * A timeline: steps placed in time and played as one. A step animates an element (Web Animations keyframes) or calls a function with its
 * progress (anything that is not CSS: a canvas, a number, an SVG attribute). It can be played, paused, sought (to a time or a label),
 * reversed and repeated. Under reduced motion play() jumps to the end, so the page ends up in the same state without the motion.
 *
 *     const tl = timeline();
 *     tl.add(card, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 })
 *       .label("title")
 *       .add(heading, [{ translate: "0 12px" }, { translate: "0 0" }], { duration: 400, at: "-=150" })
 *       .add(progress => counter.textContent = Math.round(progress * 100), { duration: 800, at: "title" });
 *     await tl.play();
 *
 * An element step holds its end state after it is over (and does not touch the element before it starts) as long as the timeline lives:
 * cancel() gives the element back its own style, and `commit: true` writes the end states to the elements when the timeline ends.
 *
 * @param {object} [options]
 * @param {(state: {time: number, progress: number}) => void} [options.onUpdate] called after every drawn frame and every seek
 * @param {number} [options.repeat=0] how many more times it plays after the first (Infinity: until paused or cancelled)
 * @param {number} [options.rate=1] the speed (2: twice as fast)
 * @param {boolean} [options.commit=false] when it ends, write the end states to the elements and drop the animations
 * @param {AbortSignal} [options.signal] cancels it, for good: once aborted (also before the timeline is made) it does not play or draw again
 */
export function timeline({ onUpdate, repeat = 0, rate = 1, commit = false, signal } = {}) {
    const steps = [];
    const labels = new Map();
    let time = 0;
    let direction = 1;
    let playing = false;
    let left = repeat;          // repeats still to play
    let frame = 0;
    let timer = 0;
    let last = 0;
    let stopWatching = null;
    let settle = null;          // resolves the promise of the running play()
    let done = Promise.resolve();

    const length = () => Math.max(0, ...steps.map(step => step.end), ...labels.values());

    // An element step is a paused Web Animation whose time we set: before its start it is in its "before" phase and (fill: forwards) not applied
    function renderStep(step) {
        const local = time - step.start;
        if (step.element) {
            step.animation ??= createAnimation(step);
            if (step.animation) step.animation.currentTime = clamp(local, -1, step.duration);
            return;
        }
        if (local < 0) {
            // a function step that ran and is sought back before its start gets its first value again
            if (step.last != null && step.last !== 0) {
                step.fn(step.ease(0), 0);
                step.last = 0;
            }
            return;
        }
        const progress = step.duration > 0 ? clamp(local / step.duration, 0, 1) : 1;
        if (progress === step.last) return;
        step.last = progress;
        step.fn(step.ease(progress), progress);
    }

    function createAnimation(step) {
        if (typeof step.element.animate !== "function") return null;
        const animation = step.element.animate(step.keyframes, { duration: Math.max(step.duration, 0.001), easing: step.easing, fill: step.fill });
        animation.pause();
        return animation;
    }

    function render() {
        // in the order they start: a later step wins over an earlier one on the same property (it was created later)
        for (const step of steps) renderStep(step);
        onUpdate?.({ time, progress: length() > 0 ? time / length() : 1 });
    }

    function stopClock() {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        stopWatching?.();
        stopWatching = null;
        playing = false;
    }

    function finish() {
        stopClock();
        if (commit && direction > 0) {
            for (const step of steps) {
                if (!step.animation) continue;
                try {
                    step.animation.commitStyles();
                } catch {
                    // an element that is no longer drawn cannot take the styles: nothing to keep
                }
                step.animation.cancel();
                step.animation = null;
            }
        }
        const resolve = settle;
        settle = null;
        resolve?.();
    }

    // The frame clock is the clock; the timer next to it keeps a timeline going (more slowly) in a page that is not drawn, so it still ends
    function schedule() {
        frame = requestAnimationFrame(tick);
        timer = setTimeout(tick, 100);
    }

    function tick() {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        if (!playing) return;
        const now = performance.now();
        const total = length();
        time += (now - last) * handle.rate * direction;
        last = now;
        const over = direction > 0 ? time >= total : time <= 0;
        if (over && left > 0) {
            left--;
            time = direction > 0 ? time - total : time + total;
            time = clamp(time, 0, total);
        } else if (over) {
            time = direction > 0 ? total : 0;
            render();
            finish();
            return;
        }
        render();
        schedule();
    }

    function start() {
        if (signal?.aborted) return done;
        if (settle == null) done = new Promise(resolve => { settle = resolve; });
        const total = length();
        if (prefersReducedMotion() || total <= 0) {
            time = direction > 0 ? total : 0;
            render();
            finish();
            return done;
        }
        if (direction > 0 && time >= total) time = 0;
        if (direction < 0 && time <= 0) time = total;
        if (!playing) {
            playing = true;
            last = performance.now();
            // reduced motion turned on while it plays: it jumps to the end
            stopWatching = onMotionChange(({ reduced }) => {
                if (!reduced || !playing) return;
                left = 0;
                time = direction > 0 ? length() : 0;
                render();
                finish();
            });
            schedule();
        }
        return done;
    }

    const handle = {
        rate,

        /**
         * Adds a step. `target` is an element (or its id or a selector) with Web Animations keyframes, or a function called with the eased
         * progress (0 to 1) and the plain one.
         * @param {Element|string|((eased: number, progress: number) => void)} target
         * @param {Keyframe[]|PropertyIndexedKeyframes|object} [keyframes] for an element; for a function this argument is the options
         * @param {{duration?: number, at?: number|string, easing?: string|((t: number) => number), label?: string, fill?: "forwards"|"both"}} [options]
         *   easing: a CSS easing for an element (default the token --athena-ease-standard), a function or a name of `easings` for a function;
         *   fill: "both" holds the first keyframe from the start of the timeline until the step starts (things that come in one after the
         *   other stay hidden until their turn), "forwards" (the default) leaves the element alone until then
         */
        add(target, keyframes, options) {
            const isFunction = typeof target === "function";
            const settings = (isFunction ? keyframes : options) ?? {};
            const duration = Math.max(0, Number(settings.duration ?? 300) || 0);
            const start = timelinePosition(settings.at, steps.at(-1), labels);
            if (settings.label) labels.set(settings.label, start);
            const step = { start, end: start + duration, duration };
            if (isFunction) {
                const ease = typeof settings.easing === "function" ? settings.easing : easings[settings.easing] ?? easings.linear;
                Object.assign(step, { fn: target, ease, last: null });
            } else {
                const element = find(target);
                if (!element) throw new TypeError("Athena UI: timeline.add() needs an element, its id or a selector that matches, or a function");
                const easing = typeof settings.easing === "string" ? settings.easing
                    : getComputedStyle(globalThis.document.documentElement).getPropertyValue("--athena-ease-standard").trim() || "ease";
                Object.assign(step, { element, keyframes, easing, fill: settings.fill === "both" ? "both" : "forwards", animation: null });
            }
            steps.push(step);
            return handle;
        },

        /** Names a time ("intro"), to seek to it or to place steps there. Default: the end of the step added last. */
        label(name, at) {
            labels.set(String(name), timelinePosition(at, steps.at(-1), labels));
            return handle;
        },

        /** Plays forwards from where it is (from the start when it is at the end). Resolves when it reaches the end, or is cancelled. */
        play() {
            direction = 1;
            return start();
        },

        /** Plays backwards from where it is (from the end when it is at the start). Resolves when it reaches the start. */
        reverse() {
            direction = -1;
            return start();
        },

        /** Stops where it is. play() goes on from there. */
        pause() {
            stopClock();
            return handle;
        },

        /** Goes to a time in ms or to a label, and draws it there. It keeps playing if it was playing. */
        seek(to) {
            if (signal?.aborted) return handle;
            const total = length();
            time = clamp(typeof to === "number" ? to : timelinePosition(to, undefined, labels), 0, total);
            render();
            return handle;
        },

        /** Stops, takes every animation off its element (they get their own style back) and resolves the promise of play(). */
        cancel() {
            stopClock();
            for (const step of steps) {
                step.animation?.cancel();
                step.animation = null;
                step.last = null;
            }
            time = 0;
            const resolve = settle;
            settle = null;
            resolve?.();
            return handle;
        },

        /** The length in ms: where the last step ends. */
        get duration() { return length(); },
        /** Where it is, in ms. */
        get time() { return time; },
        /** Where it is, from 0 to 1. Setting it seeks. */
        get progress() { return length() > 0 ? time / length() : 1; },
        set progress(value) { handle.seek(clamp(Number(value) || 0, 0, 1) * length()); },
        get playing() { return playing; },
        get reversed() { return direction < 0; },
        /** The promise of the play() that runs (or the last one). */
        get finished() { return done; },
        /** The labels and their times, in ms. */
        get labels() { return Object.fromEntries(labels); }
    };

    signal?.addEventListener("abort", () => handle.cancel(), { once: true });
    return handle;
}

/* ------------------SPRITE ANIMATION------------------- */

/**
 * The frames of a state as a list of frame numbers: a list ([0, 1, 2, 1]), a range ({ from: 4, to: 7 }), or a count (frames 0 to count - 1).
 * @param {number[]|{from: number, to: number}|number} spec
 * @returns {number[]}
 */
export function spriteFrames(spec) {
    if (Array.isArray(spec)) return spec.map(Number).filter(n => Number.isInteger(n) && n >= 0);
    if (typeof spec === "number") return Array.from({ length: Math.max(0, Math.floor(spec)) }, (_, index) => index);
    if (spec && typeof spec === "object") {
        const from = Math.max(0, Math.floor(Number(spec.from) || 0));
        const to = Math.floor(Number(spec.to));
        if (!Number.isFinite(to) || to < from) return [from];
        const step = from <= to ? 1 : -1;
        return Array.from({ length: Math.abs(to - from) + 1 }, (_, index) => from + index * step);
    }
    return [0];
}

/**
 * Where a frame is in the sheet, as a CSS background-position in percent. The sheet is a grid of `columns` x `rows` frames of the same size,
 * numbered from the top left, row by row. Percentages make it scale with the element: the frame fills the element at any size.
 * @returns {string} e.g. "33.3333% 0%"
 */
export function spriteFramePosition(index, columns, rows) {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const percent = (value, count) => (count > 1 ? `${+((value / (count - 1)) * 100).toFixed(4)}%` : "0%");
    return `${percent(column, columns)} ${percent(row, rows)}`;
}

// A url() in CSS with quotes, backslashes and line breaks escaped, so the address cannot end the string and add CSS. An address in a CSS
// url() is only ever loaded as an image (a javascript: address does not run there); the img-src of the policy decides what may load.
const cssUrl = address => `url("${String(address).replace(/["\\\n\r\f]/g, char => `\\${char.charCodeAt(0).toString(16)} `)}")`;

/**
 * Plays a sprite sheet on an element: an image of frames in a grid, shown one frame at a time. A sprite has states ("idle", "run") with their
 * frames, speed and whether they loop. Under reduced motion it stands still on one frame of the state (`still`, by default its first).
 *
 *     const hero = spriteAnimation("#hero", {
 *         image: "img/hero.png", frameWidth: 32, frameHeight: 32, columns: 8, pixelated: true, label: "The hero",
 *         states: { idle: { frames: { from: 0, to: 3 }, fps: 6 }, run: { frames: { from: 8, to: 15 }, fps: 12 }, jump: { frames: [16, 17, 18], fps: 10, loop: false } }
 *     });
 *     hero.play("run");
 *     await hero.play("jump");       // a state that does not loop resolves when it is over
 *
 * The element keeps its size from CSS: by default it is `frameWidth` wide with the frame's aspect ratio; set a width in your CSS to scale it.
 * Without `image` your CSS gives the sheet: `.hero { --athena-sprite-image: url(img/hero.png); }`. A sprite is decorative (aria-hidden) unless
 * it has a `label`. A loop that lasts more than five seconds needs a way to stop it in the page (WCAG 2.2.2): call pause() from a button.
 *
 * @param {Element|string} target the element (or its id or a selector)
 * @param {object} options
 * @param {string} [options.image] the address of the sheet (same origin or allowed by the img-src of the policy)
 * @param {number} options.frameWidth px
 * @param {number} options.frameHeight px
 * @param {number} [options.columns] frames in a row of the sheet; with `image` and without it, it is read from the width of the image
 * @param {number} [options.rows] rows of the sheet; with `image` and without it, it is read from the height of the image (before the image
 *   has loaded, and without `image`: as many as the highest frame of the states needs, which is too few when the states use only some rows)
 * @param {Object<string, {frames: number[]|{from: number, to: number}|number, fps?: number, loop?: boolean, still?: number}>} [options.states]
 * @param {number[]|{from: number, to: number}|number} [options.frames] the frames when there are no states (one state, "default")
 * @param {number} [options.fps=12] frames per second, when a state does not say
 * @param {boolean} [options.loop=true] whether a state loops, when it does not say
 * @param {string} [options.state] the state shown first (default: the first)
 * @param {boolean} [options.pixelated=false] keep the pixels sharp when it is scaled (pixel art)
 * @param {string} [options.label] what it shows, for a screen reader (it then has role="img")
 */
export function spriteAnimation(target, options = {}) {
    const element = find(target);
    if (!element) throw new TypeError("Athena UI: spriteAnimation() needs an element, its id or a selector that matches");
    const { image, frameWidth, frameHeight, fps = 12, loop = true, pixelated = false, label } = options;
    if (!(frameWidth > 0 && frameHeight > 0)) throw new TypeError("Athena UI: spriteAnimation() needs frameWidth and frameHeight");
    const definitions = options.states && Object.keys(options.states).length ? options.states : { default: { frames: options.frames ?? options.columns ?? 1 } };
    const states = {};
    for (const [name, state] of Object.entries(definitions)) {
        const frames = spriteFrames(state.frames);
        states[name] = { frames: frames.length ? frames : [0], fps: state.fps > 0 ? state.fps : fps > 0 ? fps : 12, loop: state.loop ?? loop, still: state.still };
    }
    const highest = Math.max(...Object.values(states).flatMap(state => state.frames));
    let cols = Math.max(1, Math.floor(options.columns ?? highest + 1));
    let rows = Math.max(1, Math.floor(options.rows ?? Math.floor(highest / cols) + 1));
    let destroyed = false;

    // What was there before we change it, so destroy() puts it back
    const before = new Map();
    const setProperty = (name, value) => {
        if (!before.has(name)) before.set(name, [element.style.getPropertyValue(name), element.style.getPropertyPriority(name)]);
        element.style.setProperty(name, value);
    };
    const classes = ["athena-sprite", ...(pixelated ? ["athena-sprite-pixelated"] : [])].filter(name => !element.classList.contains(name));
    element.classList.add(...classes);
    if (image) setProperty("--athena-sprite-image", cssUrl(image));
    setProperty("--athena-sprite-columns", String(cols));
    setProperty("--athena-sprite-rows", String(rows));
    setProperty("--athena-sprite-ratio", `${frameWidth} / ${frameHeight}`);
    setProperty("--athena-sprite-width", `${frameWidth}px`);
    const attributes = new Map();
    const setAttribute = (name, value) => {
        attributes.set(name, element.getAttribute(name));
        element.setAttribute(name, value);
    };
    if (label) {
        if (!element.hasAttribute("role")) setAttribute("role", "img");
        setAttribute("aria-label", label);
    } else if (!element.hasAttribute("aria-hidden") && !element.hasAttribute("aria-label")) {
        setAttribute("aria-hidden", "true");
    }

    let current = options.state in states ? options.state : Object.keys(states)[0];
    let animation = null;
    let wanted = false;         // play() was asked for (and not paused or stopped): it starts again when reduced motion is turned off
    let settle = null;
    let shown = states[current].frames[0];

    const show = frame => {
        shown = frame;
        const [x, y] = spriteFramePosition(frame, cols, rows).split(" ");
        setProperty("--athena-sprite-x", x);
        setProperty("--athena-sprite-y", y);
    };
    const stillFrame = state => (Number.isInteger(state.still) ? state.still : state.frames[0]);
    const end = () => {
        const resolve = settle;
        settle = null;
        resolve?.();
    };
    const drop = () => {
        animation?.cancel();
        animation = null;
    };

    function run() {
        const state = states[current];
        drop();
        if (prefersReducedMotion() || typeof element.animate !== "function" || state.frames.length < 2) {
            show(stillFrame(state));
            end();
            return;
        }
        // One keyframe per frame; steps(1, end) holds each frame for its share of the time (a sheet in any order, over several rows)
        const keyframes = state.frames.map((frame, index) => ({
            backgroundPosition: spriteFramePosition(frame, cols, rows),
            offset: index / state.frames.length,
            easing: "steps(1, end)"
        }));
        keyframes.push({ backgroundPosition: spriteFramePosition(state.frames.at(-1), cols, rows), offset: 1 });
        animation = element.animate(keyframes, { duration: (state.frames.length / state.fps) * 1000, iterations: state.loop ? Infinity : 1, fill: "forwards" });
        if (!state.loop) {
            const mine = animation;
            mine.finished.then(() => {
                if (animation !== mine) return;     // stopped, or another state was played meanwhile
                show(state.frames.at(-1));
                drop();
                wanted = false;
                end();
            }).catch(() => {});
        }
    }

    show(stillFrame(states[current]));

    // The grid of the sheet from the size of the image, when columns or rows were not given (a state may use only some of the rows)
    if (image && (options.columns == null || options.rows == null) && typeof Image === "function") {
        const probe = new Image();
        probe.onload = () => {
            if (destroyed || !probe.naturalWidth) return;
            if (options.columns == null) cols = Math.max(1, Math.round(probe.naturalWidth / frameWidth));
            if (options.rows == null) rows = Math.max(1, Math.round(probe.naturalHeight / frameHeight));
            element.style.setProperty("--athena-sprite-columns", String(cols));
            element.style.setProperty("--athena-sprite-rows", String(rows));
            if (animation) run();
            else show(shown);
        };
        probe.src = image;
    }

    const stopWatching = onMotionChange(({ reduced }) => {
        if (reduced) {
            if (animation) {
                drop();
                show(stillFrame(states[current]));
            }
        } else if (wanted) {
            run();
        }
    });

    return {
        element,

        /**
         * Plays a state (by default the one shown) from its first frame. Resolves when a state that does not loop is over, and when it is
         * stopped or another state is played. Under reduced motion it shows the still frame and resolves at once.
         * @param {string} [state]
         */
        play(state = current) {
            if (!(state in states)) {
                console.warn(`Athena UI: the sprite has no state "${state}"`);
                return Promise.resolve();
            }
            end();
            current = state;
            wanted = true;
            const promise = new Promise(resolve => { settle = resolve; });
            run();
            return promise;
        },

        /** Stops on the frame it shows. resume() goes on from there. */
        pause() {
            wanted = false;
            animation?.pause();
        },

        /** Goes on after pause(). */
        resume() {
            wanted = true;
            if (animation) animation.play();
            else run();
        },

        /** Stops and shows the still frame of the state. */
        stop() {
            wanted = false;
            drop();
            show(stillFrame(states[current]));
            end();
        },

        /** Shows one frame of the sheet (a frame number of the sheet, not of the state) and stops there. */
        showFrame(frame) {
            wanted = false;
            drop();
            show(Math.max(0, Math.floor(Number(frame) || 0)));
            end();
        },

        /** The state it plays or shows. */
        get state() { return current; },
        /** The names of its states. */
        get states() { return Object.keys(states); },
        /** Whether it is moving now. */
        get playing() { return animation?.playState === "running"; },
        /** The frame shown when it is not moving (the last one shown by stop, showFrame or a state that ended). */
        get frame() { return shown; },

        /** Stops it and gives the element back the classes, properties and ARIA it had before. The element stays. */
        destroy() {
            destroyed = true;
            stopWatching();
            drop();
            end();
            element.classList.remove(...classes);
            for (const [name, [value, priority]] of before) element.style.setProperty(name, value, priority);      // "" removes it
            for (const [name, value] of attributes) {
                if (value === null) element.removeAttribute(name);
                else element.setAttribute(name, value);
            }
        }
    };
}
