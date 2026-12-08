/**
 * A time in seconds as the player shows it: "0:05", "3:07", "1:02:03". Not a number (no metadata yet) is "0:00", Infinity is a live stream.
 * @param {number} seconds
 * @returns {string}
 */
export function formatMediaTime(seconds: number): string;
/**
 * A video or audio player with Athena's controls: play and pause, a seek slider with the time, mute and volume, speed, captions, picture in
 * picture and full screen (the ones the browser and the media allow). It does not start by itself.
 *
 * Keyboard, while the focus is in the player: Space or K plays and pauses, J and L skip 10 seconds, the arrows skip 5 seconds and change the
 * volume, Home and End go to the start and the end, M mutes, C turns the captions on and off, F goes full screen.
 *
 *     const player = generateMediaPlayer({
 *         parent: "#talk", caption: "The 2026 talk",
 *         sources: [{ src: "./media/talk.webm", type: "video/webm" }, { src: "./media/talk.mp4", type: "video/mp4" }],
 *         poster: "./media/talk.jpg", width: 1280, height: 720,
 *         tracks: [{ src: "./media/talk.en.vtt", srclang: "en", label: "English", default: true }]
 *     });
 *
 * @param {object} options
 * @param {Element|string} [options.parent] where it is added (default: the body)
 * @param {"video"|"audio"} [options.type="video"]
 * Addresses (src, sources, tracks, poster) are http(s), or paths that start with "/", "./" or "../" (a bare "media/a.webm" is refused, like
 * every address in Athena's el()). The page's Content-Security-Policy needs media-src for the media and the tracks, img-src for the poster.
 *
 * @param {string} [options.src] one address; or `sources` for several formats
 * @param {{src: string, type?: string}[]} [options.sources] the browser plays the first it can
 * @param {{src: string, kind?: string, srclang?: string, label?: string, default?: boolean}[]} [options.tracks] WebVTT files; kind
 *   "captions" (the default) and "subtitles" are offered in the captions control, others ("descriptions", "chapters") are only added
 * @param {string} [options.poster] the picture shown before a video plays
 * @param {number} [options.width] with `height`: the size of the video, so its space is kept before it loads (default 16:9)
 * @param {number} [options.height]
 * @param {string} [options.caption] a visible caption under the player, which also names it
 * @param {string} [options.label] the name of the player for a screen reader, when there is no caption
 * @param {"none"|"metadata"|"auto"} [options.preload="metadata"]
 * @param {boolean} [options.loop=false]
 * @param {boolean} [options.muted=false]
 * @param {"anonymous"|"use-credentials"} [options.crossOrigin] needed for tracks or media from another origin
 * @param {number[]} [options.speeds] the speeds offered (default 0.5 to 2; 1 is always among them); an empty list hides the control
 * @param {string} [options.class]
 * @param {(error: MediaError|null) => void} [options.onError] when the media cannot be played
 * @returns {{element: HTMLElement, media: HTMLMediaElement, play: () => Promise<boolean>, pause: () => void, toggle: () => void,
 *   seek: (seconds: number) => void, skip: (seconds: number) => void, setVolume: (volume: number) => void, setMuted: (muted: boolean) => void,
 *   setRate: (rate: number) => void, setCaptions: (index: number) => void, toggleFullscreen: () => Promise<void>,
 *   update: (options: object) => any, destroy: () => void}}
 */
export function generateMediaPlayer(options?: {
    parent?: Element | string;
    type?: "video" | "audio";
    src?: string;
    sources?: {
        src: string;
        type?: string;
    }[];
    tracks?: {
        src: string;
        kind?: string;
        srclang?: string;
        label?: string;
        default?: boolean;
    }[];
    poster?: string;
    width?: number;
    height?: number;
    caption?: string;
    label?: string;
    preload?: "none" | "metadata" | "auto";
    loop?: boolean;
    muted?: boolean;
    crossOrigin?: "anonymous" | "use-credentials";
    speeds?: number[];
    class?: string;
    onError?: (error: MediaError | null) => void;
}): {
    element: HTMLElement;
    media: HTMLMediaElement;
    play: () => Promise<boolean>;
    pause: () => void;
    toggle: () => void;
    seek: (seconds: number) => void;
    skip: (seconds: number) => void;
    setVolume: (volume: number) => void;
    setMuted: (muted: boolean) => void;
    setRate: (rate: number) => void;
    setCaptions: (index: number) => void;
    toggleFullscreen: () => Promise<void>;
    update: (options: object) => any;
    destroy: () => void;
};
