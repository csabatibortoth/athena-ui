//media player of Athena UI (athena-ui-js/media)
//Author: Csaba Tóth https://github.com/csabatibortoth/
//LICENCE: MIT
//Repository: https://github.com/csabatibortoth/athena-ui

// A video or audio player with the controls of Athena: the native <video> / <audio> element does the playing (formats, captions, buffering),
// the controls are Athena buttons, sliders and a select, so they look like the rest of the page in every theme and are the same on every
// browser. It never starts by itself (no autoplay), every control has a name, works with the keyboard and is a 44 px target on a touch screen,
// and captions come from WebVTT tracks. The addresses go through el(), which refuses javascript: and data:; the policy needs media-src for them.

import { asHandle, el, mount, uid } from "../../core/dom.js";
import { getLocale, translate as athenaTranslate } from "../../core/i18n.js";
import { isSafeUrl } from "../../core/sanitize.js";

// The texts of the player. They are here and not in i18n.js, so the main entry does not carry them: an application changes or translates them with
// addMessages(locale, { "media.play": "..." }) as usual, and what it adds wins over these.
const TEXTS = {
    en: {
        videoPlayer: "Video player", audioPlayer: "Audio player", play: "Play", pause: "Pause", seek: "Seek", time: "{current} of {total}", live: "live",
        mute: "Mute", unmute: "Unmute", volume: "Volume", speed: "Speed", captions: "Captions", captionsOff: "Off", captionsOn: "Captions on: {label}",
        captionsOffNow: "Captions off", pip: "Picture in picture", exitPip: "Leave picture in picture", fullscreen: "Full screen",
        exitFullscreen: "Leave full screen", error: "This media cannot be played.", playing: "Playing", paused: "Paused", ended: "Ended",
        mutedNow: "Muted", unmutedNow: "Sound on", speedNow: "Speed {rate}×",
        keys: "Keys: Space or K plays and pauses, J and L skip 10 seconds, the left and right arrows skip 5 seconds, the up and down arrows change the volume, M turns sound off or back on, C turns the captions on and off, F goes full screen."
    },
    hu: {
        videoPlayer: "Videólejátszó", audioPlayer: "Hanglejátszó", play: "Lejátszás", pause: "Szünet", seek: "Tekerés", time: "{current}, összesen {total}", live: "élő",
        mute: "Némítás", unmute: "Hang bekapcsolása", volume: "Hangerő", speed: "Sebesség", captions: "Feliratok", captionsOff: "Ki", captionsOn: "Feliratok bekapcsolva: {label}",
        captionsOffNow: "Feliratok kikapcsolva", pip: "Kép a képben", exitPip: "Kilépés a kép a képben módból", fullscreen: "Teljes képernyő",
        exitFullscreen: "Kilépés a teljes képernyőből", error: "Ez a média nem játszható le.", playing: "Lejátszás", paused: "Szüneteltetve", ended: "Vége",
        mutedNow: "Némítva", unmutedNow: "Hang bekapcsolva", speedNow: "Sebesség: {rate}×",
        keys: "Billentyűk: a szóköz vagy a K elindítja és megállítja, a J és az L 10 másodpercet ugrik, a bal és a jobb nyíl 5 másodpercet ugrik, a fel és a le nyíl a hangerőt állítja, az M ki- vagy bekapcsolja a hangot, a C a feliratokat kapcsolja, az F teljes képernyőre vált."
    }
};

/** A text of the player: what the application added with addMessages, else the player's own (English, Hungarian). */
function translate(key, params = {}) {
    const found = athenaTranslate(key, params);
    if (found !== key) return found;
    const texts = TEXTS[getLocale().split("-")[0]] ?? TEXTS.en;
    const text = texts[key.slice("media.".length)] ?? TEXTS.en[key.slice("media.".length)] ?? key;
    return text.replace(/\{(\w+)\}/g, (match, name) => (params[name] == null ? match : String(params[name])));
}

const NS = "http://www.w3.org/2000/svg";
// The icons: our own simple shapes on a 24 x 24 grid, painted with currentColor
const ICONS = {
    play: "M8 5v14l11-7z",
    pause: "M6 5h4v14H6zM14 5h4v14h-4z",
    sound: "M4 9v6h4l5 4V5L8 9zM15 8.2v7.6a4.2 4.2 0 0 0 0-7.6z",
    muted: "M4 9v6h4l5 4V5L8 9zM15.6 9.4 17 8l2 2 2-2 1.4 1.4-2 2 2 2L21 14.8l-2-2-2 2-1.4-1.4 2-2z",
    captions: "M3 5h18v14H3zM5 7v10h14V7zM7 10h4v1.5H8.5v1H11V14H7zM13 10h4v1.5h-2.5v1H17V14h-4z",
    pip: "M3 5h18v14H3zM5 7v10h14V7zM12 11h6v5h-6z",
    fullscreen: "M4 4h6v2H6v4H4zM14 4h6v6h-2V6h-4zM4 14h2v4h4v2H4zM18 14h2v6h-6v-2h4z",
    exitFullscreen: "M8 4h2v6H4V8h4zM14 4h2v4h4v2h-6zM4 14h6v6H8v-4H4zM14 14h6v2h-4v4h-2z"
};

const icon = name => {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.setAttribute("class", "athena-media-icon");
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", ICONS[name]);
    path.setAttribute("fill-rule", "evenodd");
    svg.append(path);
    return svg;
};

/**
 * A time in seconds as the player shows it: "0:05", "3:07", "1:02:03". Not a number (no metadata yet) is "0:00", Infinity is a live stream.
 * @param {number} seconds
 * @returns {string}
 */
export function formatMediaTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const whole = Math.floor(seconds);
    const h = Math.floor(whole / 3600);
    const m = Math.floor((whole % 3600) / 60);
    const s = String(whole % 60).padStart(2, "0");
    return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const CAPTION_KINDS = new Set(["captions", "subtitles"]);
const SKIP = 10;        // J and L
const STEP = 5;         // the arrow keys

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
export function generateMediaPlayer(options = {}) {
    let settings = { ...options };
    const isVideo = settings.type !== "audio";
    const id = uid("athena-media");
    const status = el("span", { class: "athena-visually-hidden", attrs: { role: "status" } });
    const keysHint = el("span", { class: "athena-visually-hidden", id: `${id}-keys`, text: translate("media.keys") });
    const media = el(isVideo ? "video" : "audio", {
        class: "athena-media-element",
        attrs: { preload: settings.preload ?? "metadata", playsinline: isVideo, crossorigin: settings.crossOrigin ?? false }
    });
    media.loop = Boolean(settings.loop);
    media.muted = Boolean(settings.muted);

    const button = (name, label, onclick, keys) => {
        return el("button", { class: "athena-media-button", attrs: { type: "button", "aria-label": label, "aria-keyshortcuts": keys ?? false }, on: { click: onclick } }, icon(name));
    };
    const setIcon = (node, name) => node.firstElementChild.replaceWith(icon(name));

    const playButton = button("play", translate("media.play"), () => handle.toggle(), "k");
    playButton.setAttribute("aria-describedby", `${id}-keys`);     // the keys of the player are told once, on its first control
    const seek = el("input", {
        class: "athena-media-seek",
        attrs: { type: "range", min: 0, max: 0, step: "any", value: 0, "aria-label": translate("media.seek"), disabled: true }
    });
    const time = el("span", { class: "athena-media-time", attrs: { "aria-hidden": "true" }, text: "0:00 / 0:00" });
    const muteButton = button("sound", translate("media.mute"), () => handle.setMuted(!media.muted), "m");
    const volume = el("input", {
        class: "athena-media-volume",
        attrs: { type: "range", min: 0, max: 1, step: 0.05, value: 1, "aria-label": translate("media.volume") }
    });
    const bar = el("div", { class: "athena-media-bar" }, playButton, seek, time, muteButton, volume);

    let speed = null;
    const speeds = Array.isArray(settings.speeds) ? settings.speeds.filter(value => value > 0) : [...SPEEDS];
    if (speeds.length) {
        // the media starts at 1: it is offered, so the select never shows another speed than the one that plays
        if (!speeds.includes(1)) speeds.splice(speeds.filter(value => value < 1).length, 0, 1);
        speed = el("select", { class: "athena-media-select", attrs: { "aria-label": translate("media.speed") }, on: { change: () => handle.setRate(Number(speed.value)) } },
            speeds.map(value => el("option", { attrs: { value }, prop: { selected: value === 1 }, text: `${value}×` })));
        bar.append(speed);
    }

    // captions: a toggle for one track, a select for several (rebuilt by update)
    const captionsSlot = el("span", { class: "athena-media-captions" });
    let captionTracks = [];
    let captionsButton = null;
    let captionsSelect = null;
    let lastCaption = 0;
    let wantedCaption = -1;
    if (isVideo) bar.append(captionsSlot);

    let pipButton = null;
    if (isVideo && document.pictureInPictureEnabled) {
        pipButton = button("pip", translate("media.pip"), () => (document.pictureInPictureElement === media ? document.exitPictureInPicture() : media.requestPictureInPicture()).catch(() => {}));
        bar.append(pipButton);
    }

    const element = el("figure", { class: ["athena-media", isVideo ? "athena-media-video" : "athena-media-audio", "is-paused", settings.class].filter(Boolean).join(" ") });
    let fullscreenButton = null;
    if (isVideo && (document.fullscreenEnabled || typeof media.webkitEnterFullscreen === "function")) {
        fullscreenButton = button("fullscreen", translate("media.fullscreen"), () => handle.toggleFullscreen(), "f");
        bar.append(fullscreenButton);
    }

    const error = el("p", { class: "athena-media-error", attrs: { role: "alert", hidden: true } });
    const spinner = el("span", { class: "spinner athena-media-spinner", attrs: { "aria-hidden": "true" } });
    if (isVideo) {
        const stage = el("div", { class: "athena-media-stage", on: { click: () => handle.toggle(), dblclick: () => handle.toggleFullscreen() } }, media, spinner);
        element.append(stage, error, bar);
    } else {
        element.append(media, error, bar);
    }
    const caption = el("figcaption", { class: "athena-media-caption" });
    element.append(caption, status, keysHint);

    /* ------------------the content: sources, tracks, poster, size, name------------------- */

    function fill() {
        media.replaceChildren();
        media.removeAttribute("src");
        const sources = settings.sources ?? (settings.src ? [{ src: settings.src }] : []);
        for (const source of sources) media.append(el("source", { attrs: { src: source.src, type: source.type ?? false } }));
        captionTracks = [];
        for (const track of settings.tracks ?? []) {
            const kind = track.kind ?? "captions";
            const node = el("track", { attrs: { kind, src: track.src, srclang: track.srclang ?? false, label: track.label ?? track.srclang ?? false } });
            media.append(node);
            if (isVideo && CAPTION_KINDS.has(kind)) captionTracks.push({ node, label: track.label ?? track.srclang ?? kind, on: Boolean(track.default) });
        }
        if (isVideo) {
            // the poster is set here, not by el(), so it gets the same check
            if (settings.poster && isSafeUrl(settings.poster)) media.setAttribute("poster", settings.poster);
            else media.removeAttribute("poster");
            if (settings.poster && !media.hasAttribute("poster")) console.warn("Athena UI: an unsafe address was refused as the poster of the media player");
            // the space of the video is kept before it loads: its own ratio when it is given, else 16:9
            if (settings.width > 0 && settings.height > 0) element.style.setProperty("--athena-media-ratio", `${settings.width} / ${settings.height}`);
            else element.style.removeProperty("--athena-media-ratio");
        }
        caption.textContent = settings.caption ?? "";
        caption.hidden = !settings.caption;
        if (settings.caption) {
            caption.id = `${id}-caption`;
            element.setAttribute("aria-labelledby", caption.id);
            element.removeAttribute("aria-label");
        } else {
            element.removeAttribute("aria-labelledby");
            element.setAttribute("aria-label", settings.label ?? translate(isVideo ? "media.videoPlayer" : "media.audioPlayer"));
        }
        buildCaptions();
        // the tracks are set after they are in the element: only the chosen one shows
        const chosen = captionTracks.findIndex(track => track.on);
        lastCaption = Math.max(0, chosen);
        showCaption(chosen, false);
        // the browser chooses tracks itself once they are added (its own preferences): ours is set again after that, and when the metadata is there
        setTimeout(applyCaptions, 0);
        error.hidden = true;
        element.classList.remove("has-error", "is-started", "is-ended");
        media.load();
    }

    function buildCaptions() {
        captionsSlot.replaceChildren();
        captionsButton = null;
        captionsSelect = null;
        captionsSlot.hidden = captionTracks.length === 0;
        if (captionTracks.length === 1) {
            captionsButton = button("captions", translate("media.captions"), () => handle.setCaptions(wantedCaption === 0 ? -1 : 0), "c");
            captionsButton.setAttribute("aria-pressed", "false");
            captionsSlot.append(captionsButton);
        } else if (captionTracks.length > 1) {
            captionsSelect = el("select", { class: "athena-media-select", attrs: { "aria-label": translate("media.captions") }, on: { change: () => handle.setCaptions(Number(captionsSelect.value)) } },
                el("option", { attrs: { value: -1 }, text: translate("media.captionsOff") }),
                captionTracks.map((track, index) => el("option", { attrs: { value: index }, text: track.label })));
            captionsSlot.append(captionsSelect);
        }
    }

    function applyCaptions() {
        captionTracks.forEach((track, i) => {
            const mode = i === wantedCaption ? "showing" : "disabled";
            if (track.node.track.mode !== mode) track.node.track.mode = mode;
        });
    }

    function showCaptionControl() {
        if (wantedCaption >= 0) lastCaption = wantedCaption;
        captionsButton?.setAttribute("aria-pressed", String(wantedCaption >= 0));
        if (captionsSelect) captionsSelect.value = String(wantedCaption);
    }

    function showCaption(index, announceIt = true) {
        wantedCaption = index;
        applyCaptions();
        showCaptionControl();
        if (announceIt) announce(index >= 0 ? translate("media.captionsOn", { label: captionTracks[index].label }) : translate("media.captionsOffNow"));
    }

    // A track turned on or off outside the player (the native full screen player of a phone has its own captions menu): the control follows it.
    // Before the metadata it is the browser's own first choice, and ours is put back.
    media.textTracks.addEventListener?.("change", () => {
        if (!captionTracks.length) return;
        if (media.readyState < 1) {
            applyCaptions();
            return;
        }
        const showing = captionTracks.findIndex(track => track.node.track.mode === "showing");
        if (showing !== wantedCaption) {
            wantedCaption = showing;
            applyCaptions();        // one track at a time
            showCaptionControl();
        }
    });

    /* ------------------what the media says------------------- */

    let scrubbing = false;
    const announce = text => {
        status.textContent = "";
        // a moment later, so the same text twice is read twice
        setTimeout(() => { status.textContent = text; }, 50);
    };
    const live = () => media.duration === Infinity;

    function showTime() {
        const duration = media.duration;
        const current = media.currentTime;
        const known = Number.isFinite(duration) && duration > 0;
        seek.disabled = !known;
        seek.max = known ? String(duration) : "0";
        if (!scrubbing) seek.value = String(known ? current : 0);
        const total = live() ? translate("media.live") : formatMediaTime(duration);
        time.textContent = `${formatMediaTime(current)} / ${total}`;
        seek.setAttribute("aria-valuetext", translate("media.time", { current: formatMediaTime(current), total }));
    }

    function showVolume() {
        const muted = media.muted || media.volume === 0;
        setIcon(muteButton, muted ? "muted" : "sound");
        muteButton.setAttribute("aria-label", translate(muted ? "media.unmute" : "media.mute"));
        volume.value = String(media.muted ? 0 : media.volume);
        volume.setAttribute("aria-valuetext", `${Math.round((media.muted ? 0 : media.volume) * 100)}%`);
    }

    function showPlaying() {
        const paused = media.paused;
        element.classList.toggle("is-playing", !paused);
        element.classList.toggle("is-paused", paused);
        setIcon(playButton, paused ? "play" : "pause");
        playButton.setAttribute("aria-label", translate(paused ? "media.play" : "media.pause"));
    }

    const listeners = {
        loadedmetadata: () => { applyCaptions(); showTime(); },
        durationchange: showTime,
        timeupdate: showTime,
        seeked: showTime,
        play: () => { element.classList.add("is-started"); element.classList.remove("is-ended"); showPlaying(); },
        pause: showPlaying,
        playing: () => { element.classList.remove("is-waiting"); showPlaying(); },
        waiting: () => element.classList.add("is-waiting"),
        canplay: () => element.classList.remove("is-waiting"),
        ended: () => { element.classList.add("is-ended"); showPlaying(); announce(translate("media.ended")); },
        volumechange: showVolume,
        ratechange: () => { if (speed) speed.value = String(media.playbackRate); },
        enterpictureinpicture: () => pipButton?.setAttribute("aria-label", translate("media.exitPip")),
        leavepictureinpicture: () => pipButton?.setAttribute("aria-label", translate("media.pip"))
    };
    for (const [name, listener] of Object.entries(listeners)) media.addEventListener(name, listener);

    // An error of the media, or of its last <source> (a source's error does not bubble, so it is caught on the way down)
    const onError = event => {
        const source = event.target instanceof HTMLSourceElement ? event.target : null;
        if (source && source !== media.querySelector("source:last-of-type")) return;
        if (event.target instanceof HTMLTrackElement) return;
        element.classList.add("has-error");
        element.classList.remove("is-waiting");
        error.textContent = translate("media.error");
        error.hidden = false;
        settings.onError?.(media.error);
    };
    media.addEventListener("error", onError, true);

    const onFullscreen = () => {
        const on = document.fullscreenElement === element;
        element.classList.toggle("is-fullscreen", on);
        if (!fullscreenButton) return;
        setIcon(fullscreenButton, on ? "exitFullscreen" : "fullscreen");
        fullscreenButton.setAttribute("aria-label", translate(on ? "media.exitFullscreen" : "media.fullscreen"));
        fullscreenButton.setAttribute("aria-pressed", String(on));
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    fullscreenButton?.setAttribute("aria-pressed", "false");

    /* ------------------the controls------------------- */

    seek.addEventListener("pointerdown", () => { scrubbing = true; });
    const endScrub = () => { scrubbing = false; showTime(); };
    seek.addEventListener("pointerup", endScrub);
    seek.addEventListener("pointercancel", endScrub);
    seek.addEventListener("input", () => {
        media.currentTime = Number(seek.value);
        showTime();
    });
    seek.addEventListener("keydown", event => {
        const tenth = (media.duration || 0) / 10;
        const by = { ArrowLeft: -STEP, ArrowDown: -STEP, ArrowRight: STEP, ArrowUp: STEP, PageDown: -tenth, PageUp: tenth }[event.key];
        if (by === undefined) return;
        event.preventDefault();
        event.stopPropagation();
        handle.skip(by);
    });
    volume.addEventListener("input", () => {
        media.volume = Number(volume.value);
        media.muted = media.volume === 0;
        showVolume();
    });

    element.addEventListener("keydown", event => {
        if (event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented) return;
        const target = event.target;
        const control = target.closest?.("input, select, button");
        const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
        // a control keeps the keys it uses itself
        if (control?.matches("button") && (key === " " || key === "Enter")) return;
        if (control?.matches("input, select") && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown", " "].includes(key)) return;
        const actions = {
            " ": () => handle.toggle(),
            k: () => handle.toggle(),
            j: () => handle.skip(-SKIP),
            l: () => handle.skip(SKIP),
            ArrowLeft: () => handle.skip(-STEP),
            ArrowRight: () => handle.skip(STEP),
            ArrowUp: () => handle.setVolume(media.volume + 0.05),
            ArrowDown: () => handle.setVolume(media.volume - 0.05),
            Home: () => handle.seek(0),
            End: () => handle.seek(media.duration),
            m: () => handle.setMuted(!media.muted),
            c: () => { if (captionTracks.length) handle.setCaptions(wantedCaption >= 0 ? -1 : lastCaption); },
            f: () => { if (fullscreenButton) handle.toggleFullscreen(); }
        };
        const action = actions[key];
        if (!action) return;
        event.preventDefault();
        action();
    });

    const handle = asHandle({
        element,
        media,

        /** Starts playing. Resolves with false when the browser refused (for example a policy on sound): nothing is thrown. */
        async play() {
            try {
                await media.play();
                announce(translate("media.playing"));
                return true;
            } catch {
                showPlaying();
                return false;
            }
        },
        pause() {
            media.pause();
            announce(translate("media.paused"));
        },
        toggle() {
            if (element.classList.contains("has-error")) return;
            if (media.paused) handle.play();
            else handle.pause();
        },
        /** Goes to a time in seconds. */
        seek(seconds) {
            if (!Number.isFinite(media.duration) || !Number.isFinite(seconds)) return;
            media.currentTime = Math.min(Math.max(seconds, 0), media.duration);
            showTime();
            announce(formatMediaTime(media.currentTime));
        },
        /** Skips forwards (or backwards with a negative number) by seconds. */
        skip(seconds) {
            handle.seek(media.currentTime + seconds);
        },
        setVolume(value) {
            media.volume = Math.min(Math.max(Number(value) || 0, 0), 1);
            media.muted = media.volume === 0;
            showVolume();     // at once: volumechange comes a moment later
            announce(`${translate("media.volume")} ${Math.round(media.volume * 100)}%`);
        },
        setMuted(muted) {
            media.muted = Boolean(muted);
            if (!muted && media.volume === 0) media.volume = 0.5;
            showVolume();
            announce(translate(media.muted ? "media.mutedNow" : "media.unmutedNow"));
        },
        setRate(rate) {
            if (!(rate > 0)) return;
            media.playbackRate = rate;
            announce(translate("media.speedNow", { rate }));
        },
        /** Shows the captions of a track (an index of the caption tracks), or none with -1. */
        setCaptions(index) {
            showCaption(index >= 0 && index < captionTracks.length ? index : -1);
        },
        /** The player goes full screen (a phone without that gets the full screen of its own video player), or comes back. */
        async toggleFullscreen() {
            if (!fullscreenButton) return;
            try {
                if (document.fullscreenElement === element) await document.exitFullscreen();
                else if (element.requestFullscreen && document.fullscreenEnabled) await element.requestFullscreen();
                else media.webkitEnterFullscreen?.();
            } catch {
                // refused (not started by the person, or not allowed in a frame): it stays as it is
            }
        },
        /** New content: sources, tracks, poster, size, caption, label. It stops and loads the new media. */
        update(changes = {}) {
            settings = { ...settings, ...changes };
            media.pause();
            fill();
            showTime();
            return handle;
        },
        destroy() {
            media.pause();
            document.removeEventListener("fullscreenchange", onFullscreen);
            if (document.pictureInPictureElement === media) document.exitPictureInPicture().catch(() => {});
            // stop the download: no source, then load()
            media.replaceChildren();
            media.removeAttribute("src");
            media.load();
            element.remove();
        }
    });

    fill();
    showTime();
    showVolume();
    showPlaying();
    mount(settings.parent, element);
    return handle;
}
