// The dark colours have ONE source: the block :root[data-mode="dark"] in src/res/themes/tokens.css.
// This script copies it into the two places that need the same set:
//   - tokens.css, @media (prefers-color-scheme: dark) :root:not([data-mode]) (the system chooses, nothing was chosen on the page)
//   - dark/style.css, :root (the classic dark theme, setTheme({ id: 1 }))
// Run it with `npm run tokens` after changing a dark token. The test suite checks that the copies are up to date.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const TOKENS = join(root, "src/res/themes/tokens.css");
const DARK = join(root, "src/res/themes/dark/style.css");
const NOTE = "/* copied from :root[data-mode=\"dark\"] in tokens.css by `npm run tokens`: change it there */";

const read = file => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const indent = (body, by) => body.split("\n").map(line => (line ? by + line : line)).join("\n");

/** The two files as they must be: { tokens, dark } (text). Throws when a block it needs is not found. */
export function buildDarkTokens(tokens = read(TOKENS), dark = read(DARK)) {
    const source = /:root\[data-mode="dark"\] \{\n([^{}]*?)\n\}/.exec(tokens);
    if (!source) throw new Error('tokens.css: no block :root[data-mode="dark"] { ... }');
    const body = source[1].split("\n").map(line => line.replace(/^ {4}/, "")).join("\n");

    const media = /(@media \(prefers-color-scheme: dark\) \{\n {4}:root:not\(\[data-mode\]\) \{\n)[^{}]*?(\n {4}\}\n\})/;
    if (!media.test(tokens)) throw new Error("tokens.css: no block @media (prefers-color-scheme: dark) { :root:not([data-mode]) { ... } }");
    const newTokens = tokens.replace(media, (all, open, close) => `${open}${indent(`${NOTE}\n${body}`, "        ")}${close}`);

    const classic = /(\n:root \{\n)[^{}]*?(\n\}\n)/;
    if (!classic.test(dark)) throw new Error("dark/style.css: no block :root { ... }");
    const newDark = dark.replace(classic, (all, open, close) => `${open}${indent(`${NOTE}\n${body}`, "    ")}${close}`);

    return { tokens: newTokens, dark: newDark };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const { tokens, dark } = buildDarkTokens();
    writeFileSync(TOKENS, tokens);
    writeFileSync(DARK, dark);
    console.log("tokens.css and dark/style.css have the dark set of :root[data-mode=\"dark\"]");
}
