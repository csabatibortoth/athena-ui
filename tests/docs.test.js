import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildStylingDocs } from "../scripts/styling-docs.mjs";
import { buildDarkTokens } from "../scripts/dark-tokens.mjs";

test("docs/styling.md is up to date (run `npm run docs`)", () => {
    const written = readFileSync(new URL("../docs/styling.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");
    assert.equal(written, buildStylingDocs());
});

test("the dark tokens have one source: the media block of tokens.css and dark/style.css are copies of :root[data-mode=dark] (run `npm run tokens`)", () => {
    const read = path => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
    const tokens = read("../src/res/themes/tokens.css");
    const dark = read("../src/res/themes/dark/style.css");
    const built = buildDarkTokens(tokens, dark);
    assert.equal(tokens, built.tokens, "tokens.css");
    assert.equal(dark, built.dark, "dark/style.css");
});
