// Makes the media of the demo's Media page: node demo/scripts/make-media.mjs   (needs Chrome / Chromium, see tests/cdp.mjs; CHROME_PATH)
// Everything is drawn here, so it is ours (MIT, like Athena):
//   public/media/athena-demo.webm     6 s, 640 x 360: a canvas animation and a short beep every second, recorded by the browser (MediaRecorder)
//   public/media/athena-demo.png      its poster (the picture at 1.5 s)
//   public/media/athena-demo.en.vtt / .hu.vtt   captions
//   public/media/sprite.png, tone.wav from tests/browser/assets/make-assets.mjs
// MediaRecorder writes a WebM without its length (the player would show "live"): the length is written into its Segment Info here.

import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "../../tests/cdp.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const out = join(root, "demo", "public", "media");
const SECONDS = 6;

execFileSync(process.execPath, [join(root, "tests", "browser", "assets", "make-assets.mjs"), out], { stdio: "inherit" });
for (const name of ["captions-en.vtt", "captions-hu.vtt"]) rmSync(join(out, name));      // the captions of the tests: the demo has its own
writeFileSync(join(out, "athena-demo.en.vtt"), [
    "WEBVTT", "",
    "00:00.000 --> 00:02.000", "The media player of Athena UI.", "",
    "00:02.000 --> 00:04.000", "The controls follow the theme, light or dark.", "",
    "00:04.000 --> 00:06.000", "Every second a short beep: try the volume.", ""
].join("\n"));
writeFileSync(join(out, "athena-demo.hu.vtt"), [
    "WEBVTT", "",
    "00:00.000 --> 00:02.000", "Az Athena UI médialejátszója.", "",
    "00:02.000 --> 00:04.000", "A vezérlők követik a témát, világosban és sötétben.", "",
    "00:04.000 --> 00:06.000", "Másodpercenként egy rövid sípszó: próbáld ki a hangerőt.", ""
].join("\n"));

// the page that records: a canvas animation and an oscillator, both into one MediaRecorder
const RECORDER = `(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 640; canvas.height = 360;
    document.body.append(canvas);
    const g = canvas.getContext("2d");
    const audio = new AudioContext();
    await audio.resume();       // allowed: the script clicked the page first (a user activation)
    if (audio.state !== "running") throw new Error("the AudioContext did not start: " + audio.state);
    const destination = audio.createMediaStreamDestination();
    const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...destination.stream.getAudioTracks()]);
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8,opus", videoBitsPerSecond: 350000 });
    const chunks = [];
    recorder.ondataavailable = event => chunks.push(event.data);
    const draw = t => {
        const sky = g.createLinearGradient(0, 0, 640, 360);
        sky.addColorStop(0, "#1b4f8f"); sky.addColorStop(1, "#2f6db5");
        g.fillStyle = sky; g.fillRect(0, 0, 640, 360);
        // a card that comes in, a ball that bounces, a bar that fills
        const card = Math.min(1, t / 1.2);
        g.fillStyle = "rgba(255,255,255,0.95)";
        g.fillRect(60 - (1 - card) * 400, 70, 300, 150);
        g.fillStyle = "#1a1a1a"; g.font = "bold 34px sans-serif";
        g.fillText("Athena UI", 84 - (1 - card) * 400, 130);
        g.font = "22px sans-serif"; g.fillStyle = "#444";
        g.fillText("media player", 84 - (1 - card) * 400, 168);
        const bounce = Math.abs(Math.sin(t * Math.PI));
        g.fillStyle = "#d66e14";
        g.beginPath(); g.arc(470, 250 - bounce * 120, 28, 0, Math.PI * 2); g.fill();
        g.fillStyle = "rgba(255,255,255,0.35)"; g.fillRect(60, 300, 520, 12);
        g.fillStyle = "#fff"; g.fillRect(60, 300, 520 * (t / ${SECONDS}), 12);
        g.font = "bold 20px monospace"; g.fillText("0:0" + Math.floor(t), 540, 50);
    };
    draw(1.5);      // the poster: a moment when the card is in
    const poster = canvas.toDataURL("image/png");
    draw(0);
    // a beep at every whole second
    for (let s = 0; s < ${SECONDS}; s++) {
        const osc = audio.createOscillator(); const gain = audio.createGain();
        osc.frequency.value = 880; gain.gain.value = 0.15;
        osc.connect(gain).connect(destination);
        osc.start(audio.currentTime + s + 0.05); osc.stop(audio.currentTime + s + 0.2);
    }
    recorder.start(250);
    const start = performance.now();
    await new Promise(done => {
        const frame = () => {
            const t = (performance.now() - start) / 1000;
            draw(Math.min(t, ${SECONDS}));
            if (t < ${SECONDS}) requestAnimationFrame(frame); else done();
        };
        requestAnimationFrame(frame);
    });
    await new Promise(done => { recorder.onstop = done; recorder.stop(); });
    const bytes = new Uint8Array(await new Blob(chunks, { type: "video/webm" }).arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return JSON.stringify({ video: btoa(binary), poster: poster.split(",")[1], ms: performance.now() - start });
})()`;

/* ------------------EBML: the length into the Segment Info------------------- */

const vintLength = first => { for (let i = 0; i < 8; i++) if (first & (0x80 >> i)) return i + 1; throw new Error("bad EBML size"); };
function readSize(buffer, at) {
    const length = vintLength(buffer[at]);
    let value = buffer[at] & (0xff >> length);
    let unknown = value === (0xff >> length);
    for (let i = 1; i < length; i++) {
        value = value * 256 + buffer[at + i];
        if (buffer[at + i] !== 0xff) unknown = false;
    }
    return { length, value, unknown };
}
const idLength = first => vintLength(first);
const sizeBytes = value => {
    for (let length = 1; length <= 8; length++) {
        if (value < 2 ** (7 * length) - 1) {
            const bytes = Buffer.alloc(length);
            let rest = value;
            for (let i = length - 1; i >= 0; i--) { bytes[i] = rest % 256; rest = Math.floor(rest / 256); }
            bytes[0] |= 0x80 >> (length - 1);
            return bytes;
        }
    }
    throw new Error("too big");
};

export function withDuration(webm, milliseconds) {
    // EBML header, then the Segment (MediaRecorder: unknown size); its first child that matters is Info (0x1549A966)
    let at = idLength(webm[0]);
    const header = readSize(webm, at);
    at += header.length + header.value;
    const segmentId = webm.readUInt32BE(at);
    if (segmentId !== 0x18538067) throw new Error("no Segment");
    at += 4;
    const segment = readSize(webm, at);
    if (!segment.unknown) throw new Error("the Segment has a size: write its length with a real muxer");
    at += segment.length;
    while (at < webm.length) {
        const id = webm.readUIntBE(at, idLength(webm[at]));
        const idBytes = idLength(webm[at]);
        const size = readSize(webm, at + idBytes);
        const body = at + idBytes + size.length;
        if (id === 0x1549a966) {
            const info = webm.subarray(body, body + size.value);
            const duration = Buffer.alloc(11);
            duration.writeUInt16BE(0x4489, 0);
            duration[2] = 0x88;                       // 8 bytes
            duration.writeDoubleBE(milliseconds, 3);  // in TimecodeScale units: MediaRecorder writes 1 ms
            const newInfo = Buffer.concat([info, duration]);
            return Buffer.concat([webm.subarray(0, at), webm.subarray(at, at + idBytes), sizeBytes(newInfo.length), newInfo, webm.subarray(body + size.value)]);
        }
        at = body + size.value;
    }
    throw new Error("no Info in the Segment");
}

/* ------------------record------------------- */

const server = createServer((request, response) => {
    response.setHeader("Content-Type", "text/html");
    response.end("<!doctype html><title>recorder</title><body></body>");
});
await new Promise(done => server.listen(0, "127.0.0.1", done));
const browser = await launch();
try {
    const page = await browser.newPage({ front: true });
    await page.send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/` });
    await new Promise(done => setTimeout(done, 500));
    // a click, so the page may start its audio
    for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x: 5, y: 5, button: "left", clickCount: 1 });
    const { video, poster, ms } = JSON.parse(await page.eval(RECORDER));
    const raw = Buffer.from(video, "base64");
    console.log(`recorded ${raw.length} bytes, starts ${raw.subarray(0, 8).toString("hex")}`);
    const webm = withDuration(raw, SECONDS * 1000);
    writeFileSync(join(out, "athena-demo.webm"), webm);
    writeFileSync(join(out, "athena-demo.png"), Buffer.from(poster, "base64"));
    console.log(`athena-demo.webm ${webm.length} bytes (recorded in ${Math.round(ms)} ms), athena-demo.png`);
} finally {
    await browser.close?.();
    server.close();
}
process.exit(0);
