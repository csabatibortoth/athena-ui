// The text on a status colour must be readable (WCAG AA: 4.5:1) in every theme and mode that ships.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const luminance = hex => {
    const full = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, "$&$&") : hex;
    const [r, g, b] = [1, 3, 5].map(i => parseInt(full.slice(i, i + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
    const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
};

describe("themes", () => {
    for (const file of ["src/res/themes/tokens.css", "src/res/themes/appearance.css", "src/res/themes/dark/style.css", "demo/public/demo.css"]) {
        test(`${file}: every block with status colours has readable text for them`, () => {
            // without the comments: braces in a comment would hide a block from the check (it happened to the light colours)
            const css = readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
            let blocks = 0;
            for (const [block] of css.matchAll(/\{[^{}]*\}/g)) {
                const token = name => new RegExp(`--athena-${name}:\\s*(#[0-9a-fA-F]{3,6})\\b`).exec(block)?.[1];
                if (!token("success")) continue;
                blocks++;
                for (const name of ["info", "success", "warning", "danger"]) {
                    assert.ok(token(`${name}-fg`), `${name}-fg is missing in ${block.slice(0, 80)}`);
                    const ratio = contrast(token(name), token(`${name}-fg`));
                    assert.ok(ratio >= 4.5, `${name} ${token(name)} with ${token(`${name}-fg`)}: ${ratio.toFixed(2)}:1`);
                }
            }
            assert.equal(blocks, [...css.matchAll(/--athena-success:/g)].length, "every block that sets the status colours is checked");
        });
        test(`${file}: the eight tones (ATH-60) have readable text, and a block that sets one sets all`, () => {
            const css = readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
            let blocks = 0;
            for (const [block] of css.matchAll(/\{[^{}]*\}/g)) {
                if (!/--athena-tone-1:/.test(block)) continue;
                blocks++;
                for (let n = 1; n <= 8; n++) {
                    const bg = new RegExp(`--athena-tone-${n}:\\s*(#[0-9a-fA-F]{3,6})\\b`).exec(block)?.[1];
                    const fg = new RegExp(`--athena-tone-${n}-fg:\\s*(#[0-9a-fA-F]{3,6})\\b`).exec(block)?.[1];
                    assert.ok(bg && fg, `tone ${n} is incomplete in ${block.slice(0, 60)}`);
                    assert.ok(contrast(bg, fg) >= 4.5, `tone ${n} ${bg} with ${fg}: ${contrast(bg, fg).toFixed(2)}:1`);
                }
            }
            assert.equal(blocks, [...css.matchAll(/--athena-tone-1:/g)].length);
        });
        test(`${file}: the eight chart series (ATH-73) stand out from the page, 3:1 (WCAG 1.4.11), and a block that sets one sets all`, () => {
            const css = readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
            let blocks = 0;
            for (const [block] of css.matchAll(/\{[^{}]*\}/g)) {
                const prefix = /--athena-series-1:/.test(block) ? "--athena-series" : /--series-1:/.test(block) ? "--series" : null;
                if (!prefix) continue;
                blocks++;
                const bg = /--athena-bg:\s*(#[0-9a-fA-F]{3,6})\b/.exec(block)?.[1];
                assert.ok(bg, `a block with series colours has no --athena-bg: ${block.slice(0, 60)}`);
                for (let n = 1; n <= 8; n++) {
                    const colour = new RegExp(`${prefix}-${n}:\\s*(#[0-9a-fA-F]{3,6})\\b`).exec(block)?.[1];
                    assert.ok(colour, `series ${n} is missing in ${block.slice(0, 60)}`);
                    assert.ok(contrast(colour, bg) >= 3, `series ${n} ${colour} on ${bg}: ${contrast(colour, bg).toFixed(2)}:1`);
                }
            }
            assert.equal(blocks, [...css.matchAll(/--(?:athena-)?series-1:/g)].length);
        });
        test(`${file}: the edge of a field (ATH-59) is 3:1 against the page and the surface (WCAG 1.4.11), in every block that sets the lines`, () => {
            const css = readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
            let blocks = 0;
            for (const [block] of css.matchAll(/\{[^{}]*\}/g)) {
                if (!/--athena-line:/.test(block)) continue;
                blocks++;
                const token = name => new RegExp(`--athena-${name}:\\s*(#[0-9a-fA-F]{3,6})\\b`).exec(block)?.[1];
                const edge = token("field-border");
                assert.ok(edge, `--athena-field-border is missing in ${block.slice(0, 60)}`);
                for (const name of ["bg", "surface"]) {
                    if (!token(name)) continue;
                    assert.ok(contrast(edge, token(name)) >= 3, `field edge ${edge} on ${name} ${token(name)}: ${contrast(edge, token(name)).toFixed(2)}:1`);
                }
            }
            assert.ok(blocks > 0 || !/--athena-line:/.test(css));
        });
    }
});
