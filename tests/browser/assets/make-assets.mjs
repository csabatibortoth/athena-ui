// Makes the media of the browser tests (and of the demo): node tests/browser/assets/make-assets.mjs [folder]
// Everything is drawn or computed here, so it is ours (MIT, like Athena): a 2 second tone, captions in two languages, a sprite sheet.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const out = resolve(process.argv[2] ?? dirname(fileURLToPath(import.meta.url)));
mkdirSync(out, { recursive: true });

/* ------------------tone.wav: 2 s, 440 Hz, 8 kHz, 8 bit, mono------------------- */
const rate = 8000;
const samples = rate * 2;
const wav = Buffer.alloc(44 + samples);
wav.write("RIFF", 0);
wav.writeUInt32LE(36 + samples, 4);
wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);           // PCM
wav.writeUInt16LE(1, 22);           // mono
wav.writeUInt32LE(rate, 24);
wav.writeUInt32LE(rate, 28);        // bytes per second
wav.writeUInt16LE(1, 32);
wav.writeUInt16LE(8, 34);
wav.write("data", 36);
wav.writeUInt32LE(samples, 40);
for (let i = 0; i < samples; i++) wav[44 + i] = Math.round(128 + 40 * Math.sin((2 * Math.PI * 440 * i) / rate));
writeFileSync(join(out, "tone.wav"), wav);

/* ------------------captions------------------- */
writeFileSync(join(out, "captions-en.vtt"), "WEBVTT\n\n00:00.000 --> 00:01.000\nA tone starts.\n\n00:01.000 --> 00:02.000\nThe tone goes on.\n");
writeFileSync(join(out, "captions-hu.vtt"), "WEBVTT\n\n00:00.000 --> 00:01.000\nMegszólal egy hang.\n\n00:01.000 --> 00:02.000\nA hang folytatódik.\n");

/* ------------------sprite.png: 8 x 2 frames of 32 x 32------------------- */
// Row 0: a ball that bounces (squashed when it touches the ground). Row 1: a square that turns. Transparent background.
const FRAME = 32;
const COLUMNS = 8;
const ROWS = 2;
const width = FRAME * COLUMNS;
const height = FRAME * ROWS;
const pixels = Buffer.alloc(width * height * 4);
const set = (x, y, [r, g, b]) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const at = (y * width + x) * 4;
    pixels[at] = r; pixels[at + 1] = g; pixels[at + 2] = b; pixels[at + 3] = 255;
};
const BLUE = [47, 109, 181];
const ORANGE = [214, 110, 20];
const DARK = [26, 26, 26];
for (let frame = 0; frame < COLUMNS; frame++) {
    const ox = frame * FRAME;
    // the ball: height from a bounce curve, wider and flatter on the ground
    const t = frame / COLUMNS;
    const lift = Math.abs(Math.sin(Math.PI * t)) * 14;
    const ground = frame === 0;
    const rx = ground ? 9 : 7;
    const ry = ground ? 5 : 7;
    const cy = 30 - ry - lift;
    for (let y = 0; y < FRAME; y++) for (let x = 0; x < FRAME; x++) {
        const d = ((x - 16) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d <= 1) set(ox + x, y, d > 0.7 ? DARK : BLUE);
    }
    for (let x = 4; x < 28; x++) set(ox + x, 31, DARK);
    // the square: turned by 90 / 8 degrees a frame
    const angle = (Math.PI / 2) * (frame / COLUMNS);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    for (let y = 0; y < FRAME; y++) for (let x = 0; x < FRAME; x++) {
        const u = (x - 15.5) * cos + (y - 15.5) * sin;
        const v = -(x - 15.5) * sin + (y - 15.5) * cos;
        const edge = Math.max(Math.abs(u), Math.abs(v));
        if (edge <= 10) set(ox + x, FRAME + y, edge > 8.5 ? DARK : ORANGE);
    }
}
const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});
const crc = buffer => {
    let c = 0xffffffff;
    for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
};
const header = Buffer.alloc(13);
header.writeUInt32BE(width, 0);
header.writeUInt32BE(height, 4);
header[8] = 8;      // bits per channel
header[9] = 6;      // RGBA
const rows = Buffer.concat(Array.from({ length: height }, (_, y) => Buffer.concat([Buffer.from([0]), pixels.subarray(y * width * 4, (y + 1) * width * 4)])));
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
writeFileSync(join(out, "sprite.png"), png);
console.log(`written to ${out}: tone.wav, captions-en.vtt, captions-hu.vtt, sprite.png`);
