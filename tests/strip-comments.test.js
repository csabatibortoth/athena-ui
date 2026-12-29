import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { stripComments } from "../scripts/strip-comments.mjs";

describe("removing comments for the published package (ATH-95)", () => {
    test("keeps the header, licence notices and bundler comments, drops the rest", () => {
        const out = stripComments("//x for Athena UI\n//LICENCE: MIT\n//Version: 1.0.0\n\n// why\n/** docs */\nexport const a = /* @__PURE__ */ make(); // note\n/*! keep */\n");
        assert.equal(out, "//x for Athena UI\n//LICENCE: MIT\n//Version: 1.0.0\n\n\n\nexport const a = /* @__PURE__ */ make();\n/*! keep */\n");
    });

    test("leaves strings, templates and regular expressions, and the line numbers", () => {
        const code = 'const u = "http://x/*y*/";\nconst t = `// ${u /* c */} /*`;\nconst r = /\\/\\*.*\\/\\//g;\n';
        assert.equal(stripComments(code), code.replace("/* c */", " "));
        assert.equal(stripComments("function f() {\n    return /*\n    */ 1;\n}\n"), "function f() {\n    return\n 1;\n}\n");
    });

    test("every source file parses the same without its comments and keeps its number of lines", () => {
        const src = fileURLToPath(new URL("../src", import.meta.url));
        for (const name of readdirSync(src, { recursive: true }).filter(path => path.endsWith(".js"))) {
            const source = readFileSync(`${src}/${name}`, "utf8");
            const out = stripComments(source, name);       // throws when the syntax tree differs
            assert.equal(out.split("\n").length, source.split("\n").length, name);
        }
    });
});
