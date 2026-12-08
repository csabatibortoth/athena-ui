// Browser tests: timeline and sprite animation (athena-ui-js/motion, ATH-15), the media player (athena-ui-js/media, ATH-50). Loaded by ../suite.js.
// Neither is in the main entry, so this part imports the two entry points itself. The media are made by assets/make-assets.mjs.
import { test, assert, equal, tick, $1, $$, A, waitUntil, press } from "../harness.js";

const M = await import("../../../src/motion.js");
const P = await import("../../../src/media.js");

// The suite runs with the motion off; these turn it on for their own length
const withMotion = async fn => {
    A.setMotion("full");
    try {
        await fn();
    } finally {
        A.setMotion("reduce");
    }
};
const box = () => {
    const node = document.createElement("div");
    node.className = "tl-box";
    document.getElementById("wrapper").append(node);
    return node;
};
const near = (actual, expected, message, within = 0.02) => assert(Math.abs(Number(actual) - expected) <= within, `${message}: expected about ${expected}, got ${actual}`);

/* ------------------TIMELINE (ATH-15)------------------- */

test("timeline: where a step starts (a time, >, <, +=, -=, a label, a label with an offset)", () => {
    const labels = new Map([["intro", 100]]);
    const previous = { start: 200, end: 500 };
    equal(M.timelinePosition(undefined, previous, labels), 500, "default: after the step before");
    equal(M.timelinePosition(">", previous, labels), 500);
    equal(M.timelinePosition("<", previous, labels), 200, "with the step before");
    equal(M.timelinePosition(50, previous, labels), 50, "a time");
    equal(M.timelinePosition("+=100", previous, labels), 600);
    equal(M.timelinePosition("-=150", previous, labels), 350);
    equal(M.timelinePosition("-=900", previous, labels), 0, "never before 0");
    equal(M.timelinePosition("intro", previous, labels), 100);
    equal(M.timelinePosition("intro+=25", previous, labels), 125);
    equal(M.timelinePosition(undefined, undefined, labels), 0, "the first step starts at 0");
    const warn = console.warn;
    let warned = "";
    console.warn = text => { warned = text; };
    try {
        equal(M.timelinePosition("nowhere", previous, labels), 500, "an unknown label: at the end");
    } finally {
        console.warn = warn;
    }
    assert(warned.includes("nowhere"), "an unknown label is warned about");
});

test("timeline: seek draws every step at that time; a step does not touch its element before it starts; cancel gives the style back", async () => {
    const a = box();
    const b = box();
    const tl = M.timeline()
        .add(a, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: "linear" })
        .add(b, [{ translate: "0px 0px" }, { translate: "100px 0px" }], { duration: 200, at: "-=100", easing: "linear", label: "slide" })
        .label("end");
    equal(tl.duration, 500);
    equal(tl.labels.slide, 300);
    equal(tl.labels.end, 500);
    tl.seek(0);
    near(getComputedStyle(a).opacity, 0, "a at 0");
    equal(getComputedStyle(b).translate, "none", "b before its start is not touched");
    tl.seek(200);
    near(getComputedStyle(a).opacity, 0.5, "a at 200");
    tl.seek(450);
    near(getComputedStyle(a).opacity, 1, "a holds its end");
    equal(getComputedStyle(b).translate, "75px", "b at 450 (150 of its 200)");
    tl.progress = 0;
    equal(tl.time, 0, "progress seeks");
    tl.seek("slide");
    equal(tl.time, 300, "seek to a label");
    tl.cancel();
    equal(getComputedStyle(a).opacity, "1", "cancel: the element's own style");
    equal(a.getAnimations().length + b.getAnimations().length, 0, "no animation is left");
    assert(!a.hasAttribute("style"), "nothing was written to the element");
});

test("timeline: fill both holds the first keyframe until the step starts", () => {
    const a = box();
    const tl = M.timeline().add(a, [{ opacity: 1 }], { duration: 100 }).add(box(), [{ opacity: 1 }], { duration: 100 });
    const late = box();
    tl.add(late, [{ opacity: 0 }, { opacity: 1 }], { duration: 100, at: 300, fill: "both", easing: "linear" });
    tl.seek(0);
    near(getComputedStyle(late).opacity, 0, "hidden before its turn");
    tl.seek(350);
    near(getComputedStyle(late).opacity, 0.5, "half way");
    tl.cancel();
});

test("timeline: plays a function step to its end, reverses to its start, repeats; onUpdate follows", async () => {
    await withMotion(async () => {
        const seen = [];
        const times = [];
        const tl = M.timeline({ onUpdate: ({ time }) => times.push(time) }).add(value => seen.push(value), { duration: 80 });
        const played = tl.play();
        assert(tl.playing, "it plays");
        await played;
        equal(seen.at(-1), 1, "the function got its end value");
        equal(tl.time, 80);
        assert(!tl.playing, "it stopped at the end");
        await tl.reverse();
        assert(tl.reversed, "it went backwards");
        equal(seen.at(-1), 0, "and got its start value");
        equal(times.at(-1), 0);

        const wraps = [];
        let before = 0;
        const looping = M.timeline({ repeat: 2, onUpdate: ({ time }) => { if (time < before) wraps.push(time); before = time; } }).add(() => {}, { duration: 60 });
        await looping.play();
        equal(wraps.length, 2, "it played three times (two repeats)");
        equal(looping.time, 60, "and ended at its end");
    });
});

test("timeline: under reduced motion play() jumps to the end at once; commit writes the end state; an abort cancels", async () => {
    const a = box();
    let last = null;
    const tl = M.timeline({ commit: true }).add(a, [{ opacity: 0 }, { opacity: 0.25 }], { duration: 5000 }).add(value => { last = value; }, { duration: 5000, at: "<" });
    const started = performance.now();
    await tl.play();
    assert(performance.now() - started < 500, "no waiting under reduced motion");
    equal(last, 1, "the function step got its end value");
    equal(a.getAnimations().length, 0, "commit: the animation is dropped");
    equal(getComputedStyle(a).opacity, "0.25", "commit: the end state stays");

    await withMotion(async () => {
        const controller = new AbortController();
        const b = box();
        const long = M.timeline({ signal: controller.signal }).add(b, [{ opacity: 0 }, { opacity: 1 }], { duration: 5000 });
        const playing = long.play();
        await tick(50);
        controller.abort();
        await playing;
        assert(!long.playing, "aborted");
        equal(b.getAnimations().length, 0, "the animation is taken off");
    });
});

test("timeline: an aborted signal keeps it cancelled, also one aborted before it was made", async () => {
    await withMotion(async () => {
        const early = new AbortController();
        early.abort();
        const late = new AbortController();
        for (const controller of [early, late]) {
            const node = box();
            let calls = 0;
            const tl = M.timeline({ signal: controller.signal }).add(node, [{ opacity: 0 }, { opacity: 1 }], { duration: 60 }).add(() => calls++, { duration: 60 });
            controller.abort();
            await tl.play();
            await tl.reverse();
            tl.seek(30);
            assert(!tl.playing, "it does not play");
            equal(calls, 0, "no callback");
            equal(node.getAnimations().length, 0, "no animation");
        }
    });
});

test("timeline: turning reduced motion on while it plays jumps to the end; a bad target throws", async () => {
    await withMotion(async () => {
        let last = null;
        const tl = M.timeline().add(value => { last = value; }, { duration: 5000 });
        const playing = tl.play();
        await tick(30);
        A.setMotion("reduce");
        await playing;
        equal(last, 1, "at its end");
    });
    let thrown = null;
    try {
        M.timeline().add("#no-such-element", [{ opacity: 0 }]);
    } catch (error) {
        thrown = error;
    }
    assert(thrown instanceof TypeError, "an element that is not there is a TypeError");
});

/* ------------------SPRITE ANIMATION (ATH-15)------------------- */

test("sprite: frames of a state and where a frame is in the sheet", () => {
    equal(M.spriteFrames(4).join(), "0,1,2,3", "a count");
    equal(M.spriteFrames({ from: 8, to: 11 }).join(), "8,9,10,11", "a range");
    equal(M.spriteFrames([3, 1, 2, -1, 1.5]).join(), "3,1,2", "a list (not whole or negative numbers dropped)");
    equal(M.spriteFramePosition(0, 8, 2), "0% 0%");
    equal(M.spriteFramePosition(7, 8, 2), "100% 0%");
    equal(M.spriteFramePosition(10, 8, 2), "28.5714% 100%");
    equal(M.spriteFramePosition(0, 1, 1), "0% 0%", "one frame");
});

const SHEET = { image: "assets/sprite.png", frameWidth: 32, frameHeight: 32, columns: 8, states: { bounce: { frames: 8, fps: 8 }, turn: { frames: { from: 8, to: 15 }, fps: 40, loop: false } } };

test("sprite: sizes itself from the frame, names itself, and stands still under reduced motion", async () => {
    const node = box();
    const sprite = M.spriteAnimation(node, { ...SHEET, label: "A bouncing ball" });
    assert(node.classList.contains("athena-sprite"), "the class");
    equal(node.getAttribute("role"), "img");
    equal(node.getAttribute("aria-label"), "A bouncing ball");
    const style = getComputedStyle(node);
    equal(style.width, "32px");
    equal(style.height, "32px", "the height comes from the frame's ratio");
    equal(style.backgroundSize, "800% 200%");
    assert(style.backgroundImage.includes("assets/sprite.png"), "the sheet");
    equal(sprite.states.join(), "bounce,turn");
    equal(sprite.state, "bounce");
    await sprite.play("turn");
    equal(sprite.frame, 8, "reduced motion: the first frame of the state");
    equal(node.getAnimations().length, 0, "nothing moves");
    equal(getComputedStyle(node).backgroundPosition, "0% 100%");
    sprite.showFrame(15);
    equal(getComputedStyle(node).backgroundPosition, "100% 100%", "showFrame");
    sprite.destroy();
    assert(!node.classList.contains("athena-sprite") && !node.hasAttribute("role") && !node.hasAttribute("aria-label"), "destroy takes away what it added");
    equal(node.style.length, 0, "and its properties");
});

test("sprite: destroy() gives back what the element had before", () => {
    const node = box();
    node.classList.add("athena-sprite", "mine");
    node.setAttribute("aria-label", "My own name");
    node.style.setProperty("--athena-sprite-width", "64px", "important");
    node.style.setProperty("--athena-sprite-x", "50%");
    const sprite = M.spriteAnimation(node, { ...SHEET, label: "A ball", pixelated: true });
    equal(node.getAttribute("aria-label"), "A ball");
    sprite.showFrame(3);
    sprite.destroy();
    equal(node.className, "tl-box athena-sprite mine", "its own classes stay");
    equal(node.getAttribute("aria-label"), "My own name");
    assert(!node.hasAttribute("role"), "the added role is gone");
    equal(node.style.getPropertyValue("--athena-sprite-width"), "64px");
    equal(node.style.getPropertyPriority("--athena-sprite-width"), "important");
    equal(node.style.getPropertyValue("--athena-sprite-x"), "50%");
    equal(node.style.length, 2, "nothing else is left");
});

test("sprite: plays a looping state, pauses, stops; a state that does not loop resolves on its last frame; reduced motion stops it", async () => {
    await withMotion(async () => {
        const node = box();
        const sprite = M.spriteAnimation(node, SHEET);
        equal(node.getAttribute("aria-hidden"), "true", "without a label it is decorative");
        sprite.play("bounce");
        const [animation] = node.getAnimations();
        assert(animation, "it animates");
        equal(animation.effect.getTiming().iterations, Infinity, "a looping state");
        equal(animation.effect.getTiming().duration, 1000, "8 frames at 8 fps");
        assert(sprite.playing, "playing");
        sprite.pause();
        equal(animation.playState, "paused");
        sprite.resume();
        equal(animation.playState, "running");
        sprite.stop();
        equal(node.getAnimations().length, 0, "stop takes the animation off");
        equal(sprite.frame, 0);

        await sprite.play("turn");
        equal(sprite.frame, 15, "it ends on the last frame");
        equal(getComputedStyle(node).backgroundPosition, "100% 100%");

        sprite.play("bounce");
        A.setMotion("reduce");
        equal(node.getAnimations().length, 0, "reduced motion stops it");
        A.setMotion("full");
        equal(node.getAnimations().length, 1, "and full motion starts it again");
        sprite.destroy();
        equal(node.getAnimations().length, 0);
    });
});

test("sprite: without rows and columns the grid comes from the size of the sheet", async () => {
    const node = box();
    const sprite = M.spriteAnimation(node, { image: "assets/sprite.png", frameWidth: 32, frameHeight: 32, states: { bounce: { frames: 8 } } });
    await waitUntil(() => getComputedStyle(node).backgroundSize === "800% 200%", `the sheet is 8 x 2 frames: ${getComputedStyle(node).backgroundSize}`);
    sprite.showFrame(7);
    equal(getComputedStyle(node).backgroundPosition, "100% 0%", "the last frame of the first row");
    sprite.destroy();
});

test("sprite: an address cannot break out of its url(); a bad call throws", () => {
    const node = box();
    M.spriteAnimation(node, { image: 'x.png") ; background-color: red; ("', frameWidth: 10, frameHeight: 10 });
    const value = node.style.getPropertyValue("--athena-sprite-image");
    assert(value.startsWith('url("') && value.endsWith('")'), `one url(): ${value}`);
    assert(getComputedStyle(node).backgroundColor !== "rgb(255, 0, 0)", "no CSS was added");
    let thrown = null;
    try {
        M.spriteAnimation(node, { image: "x.png" });
    } catch (error) {
        thrown = error;
    }
    assert(thrown instanceof TypeError, "frameWidth and frameHeight are needed");
});

/* ------------------MEDIA PLAYER (ATH-50)------------------- */

const TRACKS = [
    { src: "./assets/captions-en.vtt", srclang: "en", label: "English", default: true },
    { src: "./assets/captions-hu.vtt", srclang: "hu", label: "Magyar" }
];
const ready = async player => {
    try {
        await waitUntil(() => !$1(".athena-media-seek", player.element).disabled, "the metadata loaded", 5000);
    } catch (error) {
        const m = player.media;
        throw new Error(`${error.message} (readyState ${m.readyState}, networkState ${m.networkState}, duration ${m.duration}, error ${m.error?.code ?? "none"} ${m.error?.message ?? ""}, currentSrc ${m.currentSrc})`);
    }
};

test("media: times as the player shows them", () => {
    equal(P.formatMediaTime(0), "0:00");
    equal(P.formatMediaTime(5.9), "0:05");
    equal(P.formatMediaTime(187), "3:07");
    equal(P.formatMediaTime(3723), "1:02:03");
    equal(P.formatMediaTime(NaN), "0:00");
    equal(P.formatMediaTime(Infinity), "0:00");
});

test("media: a video player has named controls, does not start by itself, reads the length, and shows the chosen captions", async () => {
    const player = P.generateMediaPlayer({ parent: "wrapper", src: "./assets/tone.wav", tracks: TRACKS, caption: "A test tone" });
    const { element, media } = player;
    equal(element.tagName, "FIGURE");
    equal(element.getAttribute("aria-labelledby"), $1("figcaption", element).id, "the caption names it");
    equal($1("figcaption", element).textContent, "A test tone");
    assert(media.paused && !media.autoplay && !media.hasAttribute("autoplay"), "no autoplay");
    assert(!media.controls, "the native controls are not shown");
    equal(media.getAttribute("preload"), "metadata");
    assert(media.hasAttribute("playsinline"), "plays in the page on a phone");
    for (const control of $$("button, input, select", element)) {
        assert(control.getAttribute("aria-label"), `a control without a name: ${control.className}`);
    }
    const play = $1(".athena-media-button", element);
    equal(play.getAttribute("aria-label"), "Play");
    equal(play.getAttribute("aria-keyshortcuts"), "k");
    assert($1(`#${play.getAttribute("aria-describedby")}`).textContent.includes("Space or K"), "the keys are described on the play button");
    await ready(player);
    const seek = $1(".athena-media-seek", element);
    near(seek.max, 2, "the length", 0.1);
    equal($1(".athena-media-time", element).textContent, "0:00 / 0:02");
    equal(seek.getAttribute("aria-valuetext"), "0:00 of 0:02");
    const select = $1(".athena-media-captions select", element);
    assert(select, "two tracks: a select");
    equal(select.value, "0", "the default track");
    const modes = () => [...media.textTracks].map(track => track.mode).join();
    equal(modes(), "showing,disabled", "the default track shows");
    player.setCaptions(1);
    equal(modes(), "disabled,showing", "the chosen track shows");
    equal(select.value, "1");
    await tick(80);
    equal($1("[role=status]", element).textContent, "Captions on: Magyar", "the change is announced");
    player.setCaptions(-1);
    equal(select.value, "-1");
    player.destroy();
    assert(!element.isConnected, "destroy removes it");
    equal(media.querySelectorAll("source").length, 0, "and stops the download");
});

test("media: the keyboard plays, skips, mutes, turns the captions on; a control keeps its own keys", async () => {
    const player = P.generateMediaPlayer({ parent: "wrapper", src: "./assets/tone.wav", tracks: [TRACKS[0]], muted: true });
    const { element, media } = player;
    await ready(player);
    const [play] = $$(".athena-media-button", element);
    const captions = $1(".athena-media-captions button", element);
    assert(captions, "one track: a toggle button");
    equal(captions.getAttribute("aria-pressed"), "true", "the default track is on");
    press(play, "c");
    equal(captions.getAttribute("aria-pressed"), "false", "C turns the captions off");
    equal(media.textTracks[0].mode, "disabled");
    press(play, "C", { shiftKey: true });
    equal(captions.getAttribute("aria-pressed"), "true", "and on again (a capital C too)");

    press(play, "l");
    near(media.currentTime, 2, "L skips 10 s (to the end of a 2 s tone)", 0.05);
    press(play, "Home");
    near(media.currentTime, 0, "Home goes to the start", 0.05);
    press(play, "ArrowRight");
    near(media.currentTime, 2, "an arrow on a button skips (5 s, here to the end)", 0.05);
    press(play, "j");
    near(media.currentTime, 0, "J goes back", 0.05);

    const seek = $1(".athena-media-seek", element);
    press(seek, "ArrowRight");
    near(media.currentTime, 2, "the seek slider steps 5 s with an arrow", 0.05);

    media.volume = 1;
    press(play, "ArrowDown");
    near(media.volume, 0.95, "down: the volume", 0.001);
    const space = press(play, " ");
    assert(space, "Space on a button is left to the button (no preventDefault)");

    // muted media may play without a gesture of the person (the change of the volume above unmuted it)
    player.setMuted(true);
    press(play, "Home");
    press(play, "k");
    await waitUntil(() => element.classList.contains("is-playing"), "K plays", 3000);
    equal(play.getAttribute("aria-label"), "Pause");
    press(play, "k");
    await waitUntil(() => element.classList.contains("is-paused"), "and K pauses");
    equal(play.getAttribute("aria-label"), "Play");

    const mute = $$(".athena-media-button", element)[1];
    equal(mute.getAttribute("aria-label"), "Unmute", "muted: the button says what it does");
    press(play, "m");
    assert(!media.muted, "M unmutes");
    equal(mute.getAttribute("aria-label"), "Mute");
    player.destroy();
});

test("media: a missing file shows an error; an unsafe address is refused; audio has only what audio can do", async () => {
    let reported = false;
    const broken = P.generateMediaPlayer({ parent: "wrapper", src: "./assets/missing.wav", onError: () => { reported = true; } });
    await waitUntil(() => broken.element.classList.contains("has-error"), "the error is shown", 5000);
    const alert = $1(".athena-media-error", broken.element);
    assert(!alert.hidden && alert.getAttribute("role") === "alert", "an alert");
    equal(alert.textContent, "This media cannot be played.");
    assert(reported, "onError was called");
    broken.destroy();

    const warn = console.warn;
    console.warn = () => {};
    let unsafe;
    try {
        unsafe = P.generateMediaPlayer({ parent: "wrapper", src: "javascript:alert(1)", poster: "javascript:alert(2)" });
    } finally {
        console.warn = warn;
    }
    assert(!$1("source", unsafe.media).hasAttribute("src"), "the source address was refused");
    assert(!unsafe.media.hasAttribute("poster"), "the poster was refused");
    unsafe.destroy();

    const audio = P.generateMediaPlayer({ parent: "wrapper", type: "audio", src: "./assets/tone.wav", tracks: TRACKS });
    equal(audio.media.tagName, "AUDIO");
    equal(audio.element.getAttribute("aria-label"), "Audio player");
    assert(!$1(".athena-media-stage", audio.element), "no picture");
    assert(!$1(".athena-media-captions", audio.element), "no captions control (audio does not show cues)");
    assert(!$1("[aria-keyshortcuts=f]", audio.element), "no full screen");
    audio.destroy();
});

test("media: speeds without 1 still show the speed that plays", () => {
    for (const [speeds, offered] of [[[0.5, 2], "0.5,1,2"], [[1.5, 2], "1,1.5,2"], [[0.5, 0.75], "0.5,0.75,1"]]) {
        const player = P.generateMediaPlayer({ parent: "wrapper", type: "audio", src: "./assets/tone.wav", speeds });
        const select = $1(".athena-media-select", player.element);
        equal([...select.options].map(option => option.value).join(), offered);
        equal(select.value, "1", "the shown speed");
        equal(player.media.playbackRate, 1, "is the playing one");
        equal(speeds.length, 2, "the caller's list is not changed");
        player.destroy();
    }
});

test("media: update() changes the content; the controls are 44 px; a narrow player puts the seek slider on its own row", async () => {
    const holder = document.createElement("div");
    holder.className = "tl-narrow";
    document.getElementById("wrapper").append(holder);
    const player = P.generateMediaPlayer({ parent: holder, src: "./assets/tone.wav", tracks: TRACKS, width: 4, height: 3, speeds: [1, 2] });
    const { element } = player;
    equal(element.style.getPropertyValue("--athena-media-ratio"), "4 / 3", "the space of the video is kept in its ratio");
    equal($$(".athena-media-select option", element).length, 2 + 3, "two speeds, captions off + two tracks");
    player.update({ tracks: [], caption: "Now with no captions" });
    assert($1(".athena-media-captions", element).hidden, "no tracks: no captions control");
    equal($1("figcaption", element).textContent, "Now with no captions");
    for (const control of $$(".athena-media-button, .athena-media-seek, .athena-media-volume, .athena-media-select", element)) {
        const { width, height } = control.getBoundingClientRect();
        if (control.closest("[hidden]")) continue;
        assert(height >= 44 && (control.matches(".athena-media-button") ? width >= 44 : true), `${control.className}: ${width} x ${height}`);
    }
    holder.style.width = "300px";      // CSSOM: allowed by the policy
    const seek = $1(".athena-media-seek", element);
    const play = $1(".athena-media-button", element);
    assert(seek.getBoundingClientRect().bottom <= play.getBoundingClientRect().top + 1, "the seek slider is above the buttons");
    assert(element.scrollWidth <= element.clientWidth + 1, "nothing runs out sideways");
    player.destroy();
});
