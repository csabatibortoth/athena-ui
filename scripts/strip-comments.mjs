// Takes the ordinary comments out of JavaScript, for the published package (ATH-95): about a third of what the entries weighed was comments.
// The sources in Git keep them, and types/ keeps the documentation for editors.
//
// Only the comments go, found by a parser (acorn), so a "//" inside a string, a template or a regular expression is not touched. Code is not
// reprinted and every line break stays: line N of a published file is line N of the source. Kept: the header of a file that names the licence,
// the author or the version, licence notices, and the comments a bundler reads. The syntax tree before and after has to be the same.

import { parse } from "acorn";

const KEEP = /licen[cs]e\s*:|copyright|@license|@preserve|^!|[@#]__(?:PURE|NO_SIDE_EFFECTS)__|@vite-ignore|webpackIgnore|sourceMappingURL/i;
const HEADER = /licen[cs]e|copyright|author:|version:/i;

const options = comments => ({ ecmaVersion: "latest", sourceType: "module", allowHashBang: true, onComment: comments });
const shape = tree => JSON.stringify(tree, (key, value) => (key === "start" || key === "end" ? undefined : typeof value === "bigint" ? `${value}n` : value));

/** The comments at the very top of the file, one directly under the other: the header. */
function headerEnd(source, comments) {
    let end = 0;
    for (const comment of comments) {
        const between = source.slice(end, comment.start);
        if (end === 0 ? between.replace(/^#!.*/, "").trim() : !/^[ \t]*\r?\n?[ \t]*$/.test(between)) break;
        end = comment.end;
    }
    return HEADER.test(source.slice(0, end)) ? end : 0;
}

export function stripComments(source, name = "source") {
    const comments = [];
    const before = parse(source, options(comments));
    const header = headerEnd(source, comments);
    let out = "";
    let from = 0;
    for (const { start, end, value } of comments) {
        if (end <= header || KEEP.test(value)) continue;
        out += source.slice(from, start);
        from = end;
        // a comment that spans lines leaves its line breaks, so that the lines keep their numbers and `return /*\n*/ x` stays what it was
        const breaks = source.slice(start, end).replace(/[^\n]/g, "");
        const endsLine = breaks || /^[ \t]*(?:\r?\n|$)/.test(source.slice(end));
        if (endsLine) out = out.replace(/[ \t]+$/, "") + breaks;
        else out += " ";
    }
    out += source.slice(from);
    if (shape(parse(out, options([]))) !== shape(before)) throw new Error(`${name}: removing the comments changed the code`);
    return out;
}
