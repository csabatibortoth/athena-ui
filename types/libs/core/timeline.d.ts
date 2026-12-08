/**
 * Where a step starts, in ms: a number (from the start), ">" (when the step before ends, the default), "<" (when the step before starts),
 * "+=200" / "-=200" (that far after / before the end of the step before), a label, or a label with an offset ("intro+=100").
 *
 * @param {number|string|undefined} at
 * @param {{start: number, end: number}|undefined} previous the step added last
 * @param {Map<string, number>} labels
 * @returns {number}
 */
export function timelinePosition(at: number | string | undefined, previous: {
    start: number;
    end: number;
} | undefined, labels: Map<string, number>): number;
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
export function timeline({ onUpdate, repeat, rate, commit, signal }?: {
    onUpdate?: (state: {
        time: number;
        progress: number;
    }) => void;
    repeat?: number;
    rate?: number;
    commit?: boolean;
    signal?: AbortSignal;
}): {
    rate: number;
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
    add(target: Element | string | ((eased: number, progress: number) => void), keyframes?: Keyframe[] | PropertyIndexedKeyframes | object, options?: {
        duration?: number;
        at?: number | string;
        easing?: string | ((t: number) => number);
        label?: string;
        fill?: "forwards" | "both";
    }): /*elided*/ any;
    /** Names a time ("intro"), to seek to it or to place steps there. Default: the end of the step added last. */
    label(name: any, at: any): /*elided*/ any;
    /** Plays forwards from where it is (from the start when it is at the end). Resolves when it reaches the end, or is cancelled. */
    play(): Promise<void>;
    /** Plays backwards from where it is (from the end when it is at the start). Resolves when it reaches the start. */
    reverse(): Promise<void>;
    /** Stops where it is. play() goes on from there. */
    pause(): /*elided*/ any;
    /** Goes to a time in ms or to a label, and draws it there. It keeps playing if it was playing. */
    seek(to: any): /*elided*/ any;
    /** Stops, takes every animation off its element (they get their own style back) and resolves the promise of play(). */
    cancel(): /*elided*/ any;
    /** The length in ms: where the last step ends. */
    readonly duration: number;
    /** Where it is, in ms. */
    readonly time: number;
    /** Where it is, from 0 to 1. Setting it seeks. */
    progress: number;
    readonly playing: boolean;
    readonly reversed: boolean;
    /** The promise of the play() that runs (or the last one). */
    readonly finished: Promise<void>;
    /** The labels and their times, in ms. */
    readonly labels: any;
};
/**
 * The frames of a state as a list of frame numbers: a list ([0, 1, 2, 1]), a range ({ from: 4, to: 7 }), or a count (frames 0 to count - 1).
 * @param {number[]|{from: number, to: number}|number} spec
 * @returns {number[]}
 */
export function spriteFrames(spec: number[] | {
    from: number;
    to: number;
} | number): number[];
/**
 * Where a frame is in the sheet, as a CSS background-position in percent. The sheet is a grid of `columns` x `rows` frames of the same size,
 * numbered from the top left, row by row. Percentages make it scale with the element: the frame fills the element at any size.
 * @returns {string} e.g. "33.3333% 0%"
 */
export function spriteFramePosition(index: any, columns: any, rows: any): string;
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
export function spriteAnimation(target: Element | string, options?: {
    image?: string;
    frameWidth: number;
    frameHeight: number;
    columns?: number;
    rows?: number;
    states?: {
        [x: string]: {
            frames: number[] | {
                from: number;
                to: number;
            } | number;
            fps?: number;
            loop?: boolean;
            still?: number;
        };
    };
    frames?: number[] | {
        from: number;
        to: number;
    } | number;
    fps?: number;
    loop?: boolean;
    state?: string;
    pixelated?: boolean;
    label?: string;
}): {
    element: Element;
    /**
     * Plays a state (by default the one shown) from its first frame. Resolves when a state that does not loop is over, and when it is
     * stopped or another state is played. Under reduced motion it shows the still frame and resolves at once.
     * @param {string} [state]
     */
    play(state?: string): Promise<any>;
    /** Stops on the frame it shows. resume() goes on from there. */
    pause(): void;
    /** Goes on after pause(). */
    resume(): void;
    /** Stops and shows the still frame of the state. */
    stop(): void;
    /** Shows one frame of the sheet (a frame number of the sheet, not of the state) and stops there. */
    showFrame(frame: any): void;
    /** The state it plays or shows. */
    readonly state: string;
    /** The names of its states. */
    readonly states: string[];
    /** Whether it is moving now. */
    readonly playing: boolean;
    /** The frame shown when it is not moving (the last one shown by stop, showFrame or a state that ended). */
    readonly frame: any;
    /** Stops it and gives the element back the classes, properties and ARIA it had before. The element stays. */
    destroy(): void;
};
