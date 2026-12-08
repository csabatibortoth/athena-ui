// ATH-83: every rule of the default theme is in the cascade layer "athena", so that an application's own CSS wins.
// A browser closes an open block at the end of a file by itself, so the braces are counted here.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("style.css: the braces are balanced and nothing but @import stands outside @layer athena", () => {
    const css = readFileSync(new URL("../src/res/themes/default/style.css", import.meta.url), "utf8")
        .replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, match => (match.startsWith("/*") ? "" : '""'));
    const outside = [];
    let depth = 0;
    let start = 0;
    for (let at = 0; at < css.length; at++) {
        const char = css[at];
        if (char === "{") {
            if (depth === 0) outside.push(css.slice(start, at).trim());
            depth++;
        } else if (char === "}") {
            depth--;
            assert.ok(depth >= 0, "a } without its {");
            if (depth === 0) start = at + 1;
        } else if (char === ";" && depth === 0) {
            const statement = css.slice(start, at).trim();
            if (!statement.startsWith("@import")) outside.push(statement);
            start = at + 1;
        }
    }
    assert.equal(depth, 0, "a block is not closed");
    assert.deepEqual(outside, ["@layer athena"]);
    assert.equal(css.slice(start).trim(), "", "something stands after the layer");
});
