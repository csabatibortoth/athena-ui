// The Media page: generateMediaPlayer (athena-ui-js/media) with a video and an audio file. The media were made by demo/scripts/make-media.mjs.

import { generateMediaPlayer } from "/athena/media.js";
import { generatePageHeader } from "/athena/components.js";
import { el } from "/athena/dom.js";
import { block, code } from "/util.js";

export default async function media(context, { app }) {
    const root = app.wrapper;
    generatePageHeader({
        parent: root, title: "Media",
        description: "A video and audio player with Athena's controls: they follow the theme, work with the keyboard, are 44 px targets, and the media never starts by itself."
    });

    const videoBlock = block(root, "Video", "Captions in two languages (WebVTT), five speeds, picture in picture and full screen where the browser has them. Its space is kept before it loads.");
    const video = generateMediaPlayer({
        parent: videoBlock, class: "media-video", caption: "Athena UI: a six second demo, with a beep every second",
        sources: [{ src: "/media/athena-demo.webm", type: "video/webm" }],
        poster: "/media/athena-demo.png", width: 640, height: 360,
        tracks: [
            { src: "/media/athena-demo.en.vtt", srclang: "en", label: "English", default: true },
            { src: "/media/athena-demo.hu.vtt", srclang: "hu", label: "Magyar" }
        ]
    });
    video.element.id = "media-video";
    code(videoBlock, [
        "import { generateMediaPlayer } from \"athena-ui-js/media\";",
        "",
        "generateMediaPlayer({",
        "    parent: \"#talk\", caption: \"Athena UI: a six second demo\",",
        "    sources: [{ src: \"/media/athena-demo.webm\", type: \"video/webm\" }],",
        "    poster: \"/media/athena-demo.png\", width: 640, height: 360,",
        "    tracks: [{ src: \"/media/athena-demo.en.vtt\", srclang: \"en\", label: \"English\", default: true }, ...]",
        "});"
    ].join("\n"));

    const audioBlock = block(root, "Audio", "The same controls without a picture. Audio shows no captions, so put a transcript next to it.");
    const audio = generateMediaPlayer({ parent: audioBlock, type: "audio", class: "media-audio", src: "/media/tone.wav", caption: "A 440 Hz tone, two seconds" });
    audio.element.id = "media-audio";
    audioBlock.append(el("p", { class: "demo-note", text: "Transcript: a steady tone of 440 Hz for two seconds, then silence." }));

    const keys = block(root, "Keyboard", "While the focus is in a player:");
    keys.append(el("ul", { class: "media-keys" },
        ["Space or K: play and pause", "J and L: 10 seconds back and forward", "← and →: 5 seconds (on the slider too)", "↑ and ↓: the volume",
            "Home and End: the start and the end", "M: mute", "C: captions on and off", "F: full screen"].map(text => el("li", { text }))));

    return () => {
        video.destroy();
        audio.destroy();
    };
}
