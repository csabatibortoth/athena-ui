# Media

## A video and audio player

`generateMediaPlayer(options)` from `athena-ui-js/media` (not in the main entry): a video or audio player with Athena's controls. The native `<video>` / `<audio>` element
plays (formats, captions, buffering); the controls are Athena's, so they look like the rest of the page in every theme and mode, and are the same in every browser.

```js
import { generateMediaPlayer } from "athena-ui-js/media";

const player = generateMediaPlayer({
    parent: "#talk", caption: "The 2026 talk",
    sources: [{ src: "/media/talk.webm", type: "video/webm" }, { src: "/media/talk.mp4", type: "video/mp4" }],
    poster: "/media/talk.jpg", width: 1280, height: 720,
    tracks: [{ src: "/media/talk.en.vtt", srclang: "en", label: "English", default: true }, { src: "/media/talk.hu.vtt", srclang: "hu", label: "Magyar" }]
});
player.play(); player.pause(); player.seek(30); player.skip(-10); player.setVolume(0.5); player.setMuted(true);
player.setRate(1.5); player.setCaptions(1); player.toggleFullscreen();
player.update({ sources: [...], tracks: [] });     // new content: it stops and loads it
player.destroy();                                   // stops the download and removes it
```

- **Controls**: play / pause, a seek slider with the time, mute and volume, speed (`speeds`, default 0.5 to 2, normal speed 1 is always offered; `[]` hides it), captions (a toggle for one track, a select for
  several), picture in picture and full screen where the browser has them (a phone without element full screen gets its own video player). Audio has no picture, no
  captions control (audio shows no cues: put a transcript next to it), no full screen.
- **It never starts by itself**: there is no autoplay option. `play()` resolves with `false` when the browser refuses (a policy on sound), and throws nothing.
- **Keyboard**, while the focus is in the player: Space or K plays and pauses, J and L skip 10 seconds, ← and → skip 5 seconds (on the seek slider too; Page Up / Down a
  tenth), ↑ and ↓ change the volume, Home and End go to the start and the end, M mutes, C turns the captions on and off, F goes full screen. A control keeps its own keys
  (Space on a button, the arrows on the volume slider and in a select). The keys are described to a screen reader on the play button.
- **Accessibility**: every control has a name that says what it does now ("Play" / "Pause", "Mute" / "Unmute"); the slider says "0:42 of 3:10"; changes made with the
  keyboard are announced (a polite status); an error is an alert. A `caption` is visible and names the player; without one, `label` (default "Video player").
- **Touch**: every control is 44 × 44 px; a narrow player (a container query) puts the seek slider on a row of its own.
- **Layout**: `width` and `height` give the ratio, so the space of the video is kept before it loads (16:9 without them).
- **Addresses** (`src`, `sources`, `tracks`, `poster`) are http(s), or paths that start with `/`, `./` or `../`: a bare `media/a.webm` is refused, like every address
  in Athena's `el()`. The page's Content-Security-Policy needs `media-src` for the media and the tracks (`media-src 'self'` for your own files), `img-src` for the poster.
  Seeking needs a server that answers Range requests.
- **Texts**: English and Hungarian are built in, `athena-ui-js/locales/*` has the other European languages ([Translations](applications.md#translations)); `addMessages(locale, { "media.play": "…" })` changes or translates them (the keys are `media.*`, see the source).
- **Styling**: the classes `athena-media-*` and the state classes `is-playing`, `is-paused`, `is-waiting`, `is-started`, `is-ended`, `is-fullscreen`, `has-error`
  (see [styling.md](../styling.md)).

`formatMediaTime(seconds)` gives a time as the player shows it ("3:07", "1:02:03").
