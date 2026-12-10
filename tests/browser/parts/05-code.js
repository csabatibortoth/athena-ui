// Browser tests: code. Loaded by ../suite.js, run by `npm run test:browser`.
import { test, assert, equal, tick, key, $1, $$, A, waitUntil } from "../harness.js";

/* ------------------CODE------------------- */

const codeHost = () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="ed"></div>');
    return $1("#ed");
};
const makeEditor = (options = {}) => A.createCodeEditor({ element: codeHost(), language: "js", ...options });
const keydown = (editor, name, options = {}) => {
    const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...options });
    editor.textarea.dispatchEvent(event);
    return event;
};
// types text the way a browser does: beforeinput first (the editor may handle it), then the character and an input event
const typeText = (editor, text) => {
    const area = editor.textarea;
    for (const character of text) {
        const before = new InputEvent("beforeinput", { inputType: "insertText", data: character, bubbles: true, cancelable: true });
        area.dispatchEvent(before);
        if (before.defaultPrevented) continue;
        const { selectionStart: start, selectionEnd: end, value } = area;
        area.value = value.slice(0, start) + character + value.slice(end);
        area.setSelectionRange(start + 1, start + 1);
        area.dispatchEvent(new InputEvent("input", { inputType: "insertText", data: character, bubbles: true }));
    }
};
const backspace = editor => {
    const area = editor.textarea;
    const before = new InputEvent("beforeinput", { inputType: "deleteContentBackward", bubbles: true, cancelable: true });
    area.dispatchEvent(before);
    if (before.defaultPrevented) return;
    const { selectionStart: start, selectionEnd: end, value } = area;
    const from = start === end ? Math.max(0, start - 1) : start;
    area.value = value.slice(0, from) + value.slice(end);
    area.setSelectionRange(from, from);
    area.dispatchEvent(new InputEvent("input", { inputType: "deleteContentBackward", bubbles: true }));
};
const destroyEditor = editor => {
    editor.destroy();
    $1("#ed")?.remove();
};

test("code: highlightCode builds lines and token spans, code stays text, line numbers and highlighted lines work", () => {
    const pre = A.highlightCode('const a = "x";\n// <img src=x onerror=alert(1)>\nfoo(1)', "js", { lineNumbers: true, highlightLines: [2, "3-3"] });
    document.getElementById("wrapper").append(pre);
    equal(pre.tagName, "PRE");
    assert(pre.classList.contains("athena-code") && pre.classList.contains("has-line-numbers"));
    equal($1("code", pre).className, "language-javascript");
    equal($$(".code-line", pre).length, 3);
    equal($$(".code-line.is-highlighted", pre).length, 2);
    equal($1(".tok-keyword", pre).textContent, "const");
    equal($1(".tok-string", pre).textContent, '"x"');
    equal($$("img", pre).length, 0, "an <img> in a comment is text");
    assert($1(".tok-comment", pre).textContent.includes("<img src=x"));
    assert(getComputedStyle($1(".code-line", pre), "::before").content.includes("counter(line)"), "line numbers are CSS counters, not text");
    assert(!pre.textContent.includes("1const"), "the numbers are not in the text");
    equal(pre.hasAttribute("style") || $$("[style]", pre).length > 0, false, "no style attribute");
    equal($1(".tok-keyword", pre).textContent, "const");
    const colour = getComputedStyle($1(".tok-keyword", pre)).color;
    const plain = getComputedStyle($1("code", pre)).color;
    assert(colour !== plain, "tokens have their own colour: " + colour);
    const unknown = A.highlightCode("x = 1", "nonsense");
    equal($$(".code-line > span", unknown).length, 0, "an unknown language is plain text");
    equal(unknown.textContent, "x = 1");
});

test("code: a code block has the language, the copy button and the code; setCode redraws", async () => {
    const block = A.generateCodeBlock({ parent: "wrapper", code: "select 1;", language: "sql", lineNumbers: true });
    equal($1(".code-block-language", block.element).textContent, "SQL");
    equal(block.getCode(), "select 1;");
    equal($1(".tok-keyword", block.element).textContent, "select");
    const done = await block.copy();
    equal(typeof done, "boolean");
    assert(/Cop/.test($1(".code-block-copy", block.element).textContent), "the button says what happened: " + $1(".code-block-copy", block.element).textContent);
    block.setCode("let x = 1", "ts");
    equal($1(".code-block-language", block.element).textContent, "TypeScript");
    equal($1(".tok-keyword", block.element).textContent, "let");
    equal(A.generateCodeBlock({ parent: "wrapper", code: "x", copy: false }).element.querySelector(".code-block-copy"), null, "copy: false");
    equal($1("pre", block.element).getAttribute("tabindex"), "0", "a scrollable block can be reached with the keyboard");
});

test("code: the diff view shows added and removed lines, hides long unchanged parts, and has a split mode", () => {
    const old = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join("\n");
    const changed = old.replace("line 10", "line TEN").replace("line 11\n", "");
    const view = A.createDiffView({ parent: "wrapper", original: old, modified: changed, language: "js", context: 2 });
    equal(view.getStats().added, 1);
    equal(view.getStats().removed, 2);
    equal($$(".code-diff-cell.is-added", view.element).length, 1);
    equal($$(".code-diff-cell.is-removed", view.element).length, 2);
    assert($$(".code-diff-skip", view.element).length === 2, "unchanged lines before and after are folded");
    assert($1(".code-diff-skip", view.element).textContent.includes("Unchanged"));
    assert($1(".code-diff-cell.is-added .athena-visually-hidden", view.element).textContent.includes("added"), "a screen reader is told");
    $1(".code-diff-skip", view.element).click();
    equal($$(".code-diff-skip", view.element).length, 0, "everything is shown after the click");
    equal($$(".code-diff-cell.is-equal", view.element).length, 18);
    view.setMode("split");
    equal(view.element.dataset.mode, "split");
    assert($$(".code-diff-row", view.element).every(row => $$(".code-diff-cell", row).length === 2 || row.classList.contains("is-skip")), "two cells per row");
    view.setTexts("same", "same");
    assert($1(".code-diff-empty", view.element), "no differences");
    view.setTexts("a", "b");
    equal(view.getStats().added + view.getStats().removed, 2);
});

test("code editor: a textarea over highlighted lines, the same font and padding, line numbers, current line, position", async () => {
    const editor = makeEditor({ value: "const a = 1;\nfoo(a);\n" });
    equal(editor.getValue(), "const a = 1;\nfoo(a);\n");
    equal($$(".code-line", editor.element).length, 3, "two lines and the empty last one");
    equal($1(".tok-keyword", editor.element).textContent, "const");
    const area = editor.textarea;
    const pre = $1(".code-editor-highlight", editor.element);
    for (const property of ["fontFamily", "fontSize", "lineHeight", "paddingTop", "tabSize", "whiteSpace"]) {
        equal(getComputedStyle(area)[property], getComputedStyle(pre)[property], property + " is the same in the textarea and the highlighted text");
    }
    equal(Math.round(area.getBoundingClientRect().height), Math.round(pre.getBoundingClientRect().height), "same height");
    const textStart = $1(".tok-keyword", pre).getBoundingClientRect().left - pre.getBoundingClientRect().left;
    assert(Math.abs(textStart - parseFloat(getComputedStyle(area).paddingLeft)) < 1.5, "the text starts where the textarea's text starts: " + textStart + " / " + getComputedStyle(area).paddingLeft);
    equal(area.getAttribute("spellcheck"), "false");
    assert(area.getAttribute("aria-label"), "a name");
    assert($1(`#${area.getAttribute("aria-describedby")}`, editor.element).textContent.includes("Escape"), "the way out is described");
    editor.setSelection(14);
    assert($$(".code-line", editor.element)[1].classList.contains("is-current"), "line 2 is the current line");
    assert($1(".code-editor-position", editor.element).textContent.includes("Line 2, column 2"), $1(".code-editor-position", editor.element).textContent);
    equal($$("#ed [style]").length, 0, "no style attribute");
    editor.setLanguage("json");
    editor.setValue("{\"a\": 1}");
    equal($1(".tok-property", editor.element).textContent, '"a"');
    editor.setLanguage("css");
    equal($$(".tok-property", editor.element).length, 0, "a new language is drawn again");
    destroyEditor(editor);
});

test("code editor: Tab indents, Shift+Tab outdents, Escape then Tab leaves, Enter keeps and adds indentation", () => {
    const editor = makeEditor({ value: "a\nb" });
    editor.setSelection(0);
    const tab = keydown(editor, "Tab");
    assert(tab.defaultPrevented, "Tab is taken by the editor");
    equal(editor.getValue(), "    a\nb");
    editor.setSelection(0, editor.getValue().length);
    keydown(editor, "Tab");
    equal(editor.getValue(), "        a\n    b", "all selected lines are indented");
    keydown(editor, "Tab", { shiftKey: true });
    equal(editor.getValue(), "    a\nb", "and outdented");
    keydown(editor, "Escape");
    const leave = keydown(editor, "Tab");
    assert(!leave.defaultPrevented, "Escape, then Tab, goes to the next control");
    assert(keydown(editor, "Tab").defaultPrevented, "and the next Tab indents again");
    editor.setValue("if (x) {");
    editor.setSelection(8);
    keydown(editor, "Enter");
    equal(editor.getValue(), "if (x) {\n    ", "a line that opens a block makes the next one deeper");
    editor.setValue("    foo();");
    editor.setSelection(10);
    keydown(editor, "Enter");
    equal(editor.getValue(), "    foo();\n    ", "the indentation is kept");
    editor.setValue("f({})");
    editor.setSelection(3);
    keydown(editor, "Enter");
    equal(editor.getValue(), "f({\n    \n})", "between a pair, the closing one goes to its own line");
    equal(editor.getSelection().line, 2);
    destroyEditor(editor);
});

test("code editor: brackets and quotes are closed, stepped over, wrapped around a selection and deleted together", () => {
    const editor = makeEditor({ value: "" });
    typeText(editor, "foo(");
    equal(editor.getValue(), "foo()", "the bracket is closed");
    typeText(editor, ")");
    equal(editor.getValue(), "foo()", "typing the closing one steps over it");
    equal(editor.getSelection().start, 5);
    editor.setValue("");
    typeText(editor, '"');
    equal(editor.getValue(), '""');
    backspace(editor);
    equal(editor.getValue(), "", "Backspace between a pair removes both");
    editor.setValue("it");
    editor.setSelection(2);
    typeText(editor, "'");
    equal(editor.getValue(), "it'", "a quote after a word is an apostrophe: not closed");
    editor.setValue("word");
    editor.setSelection(0, 4);
    typeText(editor, "(");
    equal(editor.getValue(), "(word)", "a selection is wrapped");
    equal(editor.getSelection().start, 1);
    equal(editor.getSelection().end, 5, "and stays selected");
    editor.setValue("");
    editor.setLanguage("json");
    typeText(editor, "[");
    equal(editor.getValue(), "[]");
    editor.setLanguage("nonsense");
    editor.setValue("");
    typeText(editor, "(");
    equal(editor.getValue(), "(", "no language, no closing");
    destroyEditor(editor);
});

test("code editor: undo and redo are the editor's own (typing is grouped), comments toggle, lines move", () => {
    const changes = [];
    const editor = makeEditor({ value: "one\ntwo\nthree", onChange: (value, reason) => changes.push(reason) });
    editor.setSelection(3);
    typeText(editor, " more");
    equal(editor.getValue(), "one more\ntwo\nthree");
    keydown(editor, "Enter");
    keydown(editor, "z", { ctrlKey: true });
    equal(editor.getValue(), "one more\ntwo\nthree", "Ctrl+Z took back the Enter, not the typing");
    keydown(editor, "z", { ctrlKey: true });
    equal(editor.getValue(), "one\ntwo\nthree", "the typed word is one step");
    equal(editor.canUndo(), false);
    equal(editor.canRedo(), true);
    keydown(editor, "z", { ctrlKey: true, shiftKey: true });
    equal(editor.getValue(), "one more\ntwo\nthree", "Ctrl+Shift+Z redoes");
    keydown(editor, "y", { ctrlKey: true });
    assert(editor.getValue().includes("\n"), "Ctrl+Y redoes");
    assert(changes.includes("undo") && changes.includes("redo"), "reported: " + changes);
    // comments
    editor.setValue("a();\n  b();\n\nc();");
    editor.setSelection(0, editor.getValue().length);
    keydown(editor, "/", { ctrlKey: true });
    equal(editor.getValue(), "// a();\n//   b();\n\n// c();", "comments go at the start of the lines that have text");
    keydown(editor, "/", { ctrlKey: true });
    equal(editor.getValue(), "a();\n  b();\n\nc();", "toggled back");
    editor.setLanguage("html");
    editor.setValue("<p>x</p>");
    editor.setSelection(0);
    keydown(editor, "/", { ctrlKey: true });
    equal(editor.getValue(), "<!-- <p>x</p> -->", "a language with only block comments wraps the line");
    keydown(editor, "/", { ctrlKey: true });
    equal(editor.getValue(), "<p>x</p>");
    // move lines
    editor.setLanguage("js");
    editor.setValue("1\n2\n3");
    editor.setSelection(2);
    keydown(editor, "ArrowDown", { altKey: true });
    equal(editor.getValue(), "1\n3\n2");
    keydown(editor, "ArrowUp", { altKey: true });
    equal(editor.getValue(), "1\n2\n3");
    equal(editor.getSelection().line, 2, "the caret went along");
    destroyEditor(editor);
});

test("code editor: read-only mode and read-only lines cannot be changed", () => {
    const editor = makeEditor({ value: "locked\nfree\nalso free", readOnlyRanges: [{ from: 1, to: 1 }] });
    assert($$(".code-line", editor.element)[0].classList.contains("is-locked-line"), "locked lines are drawn differently");
    editor.setSelection(3);
    const attempt = new InputEvent("beforeinput", { inputType: "insertText", data: "x", bubbles: true, cancelable: true });
    editor.textarea.dispatchEvent(attempt);
    assert(attempt.defaultPrevented, "typing in a locked line is refused");
    equal(editor.insertText("x"), false);
    editor.setSelection(7);
    const join = new InputEvent("beforeinput", { inputType: "deleteContentBackward", bubbles: true, cancelable: true });
    editor.textarea.dispatchEvent(join);
    assert(join.defaultPrevented, "Backspace at the start of the next line would join it to the locked one");
    editor.setSelection(11);
    typeText(editor, "!");
    equal(editor.getValue(), "locked\nfree!\nalso free", "other lines can be edited");
    editor.setSelection(0, editor.getValue().length);
    keydown(editor, "Tab");
    equal(editor.getValue().split("\n")[0], "locked", "indenting everything leaves the locked line alone");
    editor.setReadOnlyRanges([]);
    editor.setReadOnly(true);
    assert(editor.element.classList.contains("is-readonly") && editor.textarea.readOnly);
    editor.setSelection(0);
    keydown(editor, "Tab");
    equal(editor.getValue().startsWith("locked"), true, "read only: Tab does nothing");
    equal(editor.insertText("x"), false);
    editor.setReadOnly(false);
    equal(editor.insertText("x"), true);
    destroyEditor(editor);
});

test("code editor: find and replace", () => {
    const editor = makeEditor({ value: "Foo foo FOO bar\nfoo" });
    editor.focus();
    keydown(editor, "f", { ctrlKey: true });
    const bar = $1(".code-find", editor.element);
    assert(bar && !bar.hidden, "the find bar is open");
    const find = $1('input[name="find"]', bar);
    const replace = $1('input[name="replace"]', bar);
    find.value = "foo";
    find.dispatchEvent(new Event("input", { bubbles: true }));
    equal($1(".code-find-count", bar).textContent, "1 of 4", "case-insensitive: four matches, the first is selected");
    equal(editor.getSelection().start, 0);
    find.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    equal(editor.getSelection().start, 4, "Enter goes to the next one");
    $$(".code-find-button", bar).find(button => button.title === "Match case").click();
    equal($1(".code-find-count", bar).textContent.endsWith("of 2"), true, "match case: two matches");
    $$(".code-find-button", bar).find(button => button.title === "Match case").click();
    replace.value = "baz";
    replace.dispatchEvent(new Event("input", { bubbles: true }));
    $$(".code-find-button", bar).find(button => button.title === "Replace").click();
    assert(editor.getValue().includes("baz"), "one replaced: " + editor.getValue());
    $$(".code-find-button", bar).find(button => button.title === "Replace all").click();
    equal(editor.getValue(), "baz baz baz bar\nbaz");
    equal(editor.canUndo(), true);
    keydown(editor, "z", { ctrlKey: true });
    assert(editor.getValue().includes("foo") || editor.getValue().includes("Foo"), "replace all is one undo step");
    // a regular expression, and a broken one
    $$(".code-find-button", bar).find(button => button.title === "Regular expression").click();
    find.value = "(";
    find.dispatchEvent(new Event("input", { bubbles: true }));
    equal(find.getAttribute("aria-invalid"), "true");
    equal($1(".code-find-count", bar).textContent, "Invalid pattern");
    find.value = "ba[rz]";
    find.dispatchEvent(new Event("input", { bubbles: true }));
    equal(find.getAttribute("aria-invalid"), "false");
    // Escape closes and the focus goes back to the text
    find.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    assert(bar.hidden, "closed");
    equal(document.activeElement, editor.textarea);
    destroyEditor(editor);
});

test("code editor: markers, the status line, and decorations that survive typing", () => {
    const editor = makeEditor({ value: "a\nb\nc", markers: [{ line: 2, message: "Boom", level: "error" }, { line: 3, message: "Careful", level: "warning" }] });
    const lines = () => $$(".code-line", editor.element);
    assert(lines()[1].classList.contains("marker-error") && lines()[2].classList.contains("marker-warning"));
    equal(lines()[0].classList.contains("has-marker"), false);
    editor.setSelection(2);
    assert($1(".code-editor-note", editor.element).textContent.includes("Boom"), "the message of the marker is in the status line");
    editor.setSelection(0);
    equal($1(".code-editor-note", editor.element).textContent, "");
    editor.setSelection(0);
    typeText(editor, "x");
    assert(lines()[1].classList.contains("marker-error"), "the marker is still there after typing");
    editor.setMarkers([]);
    equal($$(".has-marker", editor.element).length, 0);
    destroyEditor(editor);
});

test("code editor: completions come from the application, with the keyboard", async () => {
    const asked = [];
    const editor = makeEditor({
        value: "con", provideCompletions: context => {
            asked.push(context);
            return ["console", "const", "constructor"].filter(word => word.startsWith(context.prefix)).map(label => ({ label, detail: "js" }));
        }
    });
    editor.focus();
    editor.setSelection(3);
    keydown(editor, " ", { ctrlKey: true });
    await waitUntil(() => $1(".code-completions:not([hidden]) li", editor.element), "the list is open");
    equal(asked.at(-1).prefix, "con");
    equal(asked.at(-1).explicit, true);
    equal($$(".code-completions li", editor.element).length, 3);
    equal(editor.textarea.getAttribute("aria-activedescendant"), $1(".code-completion.is-active", editor.element).id);
    keydown(editor, "ArrowDown");
    equal($1(".code-completion.is-active .code-completion-label", editor.element).textContent, "const");
    keydown(editor, "Enter");
    equal(editor.getValue(), "const", "the typed part is replaced by the choice");
    assert($1(".code-completions", editor.element).hidden, "closed");
    keydown(editor, "Backspace");
    editor.setSelection(5);
    keydown(editor, " ", { ctrlKey: true });
    await waitUntil(() => !$1(".code-completions", editor.element).hidden, "open again");
    const escape = keydown(editor, "Escape");
    assert(escape.defaultPrevented && $1(".code-completions", editor.element).hidden, "Escape closes the list first");
    // typing asks by itself
    typeText(editor, "s");
    await waitUntil(() => asked.some(context => context.explicit === false), "asked while typing");
    destroyEditor(editor);
});

test("code editor: wrap, line numbers off, tab size, huge texts stay plain, and the large file is fast enough", () => {
    const wrapped = makeEditor({ value: "x ".repeat(400), wrap: true });
    assert(wrapped.element.classList.contains("code-wrap"));
    equal(wrapped.textarea.getAttribute("wrap"), "soft");
    equal(Math.round(wrapped.textarea.getBoundingClientRect().height), Math.round($1(".code-editor-highlight", wrapped.element).getBoundingClientRect().height), "a wrapped line is as high in both");
    assert(wrapped.textarea.getBoundingClientRect().height > 40, "it wraps");
    destroyEditor(wrapped);

    const bare = makeEditor({ value: "\tx", lineNumbers: false, tabSize: 2 });
    assert(!$1(".code-editor-highlight", bare.element).classList.contains("has-line-numbers"));
    equal(getComputedStyle(bare.textarea).tabSize, "2");
    destroyEditor(bare);

    const huge = makeEditor({ value: "x\n".repeat(200000), maxHighlightLength: 1000 });
    assert($1(".code-editor-highlight", huge.element).classList.contains("is-plain"), "too long: shown without highlighting");
    equal($$(".code-line", huge.element).length, 0);
    destroyEditor(huge);

    const source = "const value = foo(1, 'two', [3, 4]);\n".repeat(5000);
    let started = performance.now();
    const large = makeEditor({ value: source });
    const created = performance.now() - started;
    equal($$(".code-line", large.element).length, 5001);
    large.setSelection(0);
    started = performance.now();
    for (let i = 0; i < 5; i++) typeText(large, "x");
    const perKey = (performance.now() - started) / 5;
    assert(created < 4000, "5,000 lines built in " + Math.round(created) + " ms");
    assert(perKey < 1500, "a key press in 5,000 lines took " + Math.round(perKey) + " ms");
    large.setSelection(source.length);
    started = performance.now();
    typeText(large, "y");
    assert(performance.now() - started < 1500, "a key press at the end took " + Math.round(performance.now() - started) + " ms");
    destroyEditor(large);
});

test("code editor: tokenizing only the lines around a change gives exactly what tokenizing everything gives (random edits, four languages)", () => {
    const samples = {
        js: "const a = 1; /* one\ntwo */ const b = `x\ny`;\n// line\nfunction f(x) {\n    return x + 'z';\n}\n/* three */\nlet c = \"s\";",
        css: "/* a\nb */\na { color: red; }\n.b::after { content: 'x'; }\n@media (x) {\n  p { margin: 0 }\n}",
        python: 'def f(x):\n    """doc\n    more"""\n    return x  # c\n\nclass A:\n    pass\ns = \'\'\'t\nu\'\'\'',
        html: "<!-- a\nb -->\n<div class=\"x\">\n  <p>t &amp; u</p>\n</div>"
    };
    const pieces = ["/*", "*/", "`", '"', "'", "\n", "//", "x", " ", "'''", '"""', "{", "}", "\n  ", "<!--", "-->", "\\", "#", "(", ")", ";", "<p>", "</p>", "1"];
    let seed = 12345;
    const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const serialize = lines => lines.map(line => line.map(token => `${token.type ?? "_"}:${token.text}`).join("|"));
    for (const [language, source] of Object.entries(samples)) {
        const editor = makeEditor({ value: source, language });
        const code = $1("code", editor.element);
        for (let round = 0; round < 120; round++) {
            const value = editor.getValue();
            const at = Math.floor(random() * (value.length + 1));
            const remove = random() < 0.4 ? Math.floor(random() * 6) : 0;
            const piece = random() < 0.15 ? "" : pieces[Math.floor(random() * pieces.length)];
            editor.setSelection(at, Math.min(value.length, at + remove));
            editor.insertText(piece);
            const drawn = [...code.children].map(line => [...line.childNodes].map(node => (node.nodeType === Node.TEXT_NODE ? `_:${node.data}` : `${node.className.replace("tok-", "")}:${node.textContent}`)).join("|"));
            const expected = serialize(A.tokensToLines(A.tokenize(editor.getValue(), language)));
            if (JSON.stringify(drawn) !== JSON.stringify(expected)) {
                const line = drawn.findIndex((entry, index) => entry !== expected[index]);
                assert(false, `${language}, edit ${round} (${JSON.stringify(piece)} at ${at}, removed ${remove}): line ${line + 1} drawn ${drawn[line]} but ${expected[line]}`);
            }
            equal(drawn.length, editor.getValue().split("\n").length, "one span per line");
        }
        destroyEditor(editor);
    }
});

test("toasts: position and offset, and the stack does not cover the page", async () => {
    const wide = window.innerWidth;
    const top = A.showToast({ message: "top right", duration: 0 });
    const bottom = A.showToast({ message: "bottom left", position: "bottom-left", duration: 0 });
    const middle = A.showToast({ message: "bottom centre", position: "bottom-center", offset: { y: 40 }, duration: 0 });
    const left = A.showToast({ message: "top left", position: "top-left", offset: { x: 30 }, duration: 0 });
    const box = id => document.getElementById(id).getBoundingClientRect();
    assert(box("athena-toasts").right > wide - 20 && box("athena-toasts").top < 20, "the default is the top right corner");
    assert(box("athena-toasts-bottom-left").left < 20 && box("athena-toasts-bottom-left").bottom > window.innerHeight - 20, "bottom left");
    const centre = box("athena-toasts-bottom-center");
    assert(Math.abs((centre.left + centre.right) / 2 - wide / 2) < 2 && Math.abs(window.innerHeight - centre.bottom - 40) < 2, "bottom centre, 40 px from the edge: " + JSON.stringify(centre));
    assert(Math.abs(box("athena-toasts-top-left").left - 30) < 2, "an offset in x");
    equal(getComputedStyle(document.getElementById("athena-toasts")).pointerEvents, "none", "the stack lets clicks through");
    equal(getComputedStyle(document.querySelector("#athena-toasts .toast")).pointerEvents, "auto", "the toast takes them");
    // a click next to a toast reaches the page: the element under the point is not the container
    const button = document.createElement("button");
    button.textContent = "Add zone";
    document.getElementById("wrapper").append(button);
    button.style.position = "fixed";
    button.style.top = "8px";
    button.style.right = "8px";
    button.style.zIndex = "1";
    const point = button.getBoundingClientRect();
    assert(document.elementFromPoint(point.left + 4, point.top + 4) === button, "a button under the empty part of the stack can be clicked");
    button.remove();
    // an unknown position is the default
    const odd = A.showToast({ message: "odd", position: "middle", duration: 0 });
    assert(document.querySelector("#athena-toasts").textContent.includes("odd"), "an unknown position falls back to the top right");
    for (const toast of [top, bottom, middle, left, odd]) toast.close();
});

test("menu: breakpoint of the responsive layout, colours through tokens", async () => {
    const items = [{ id: "a", label: "A", href: "#a" }, { id: "b", label: "B", href: "#b" }];
    const wide = A.generateMenu({ parent: "wrapper", id: "m-default", layout: "responsive", items });
    equal(wide.element.classList.contains("is-tabs"), false, "a window of 1200 px is wider than the default 700 px: a bar");
    equal(getComputedStyle(wide.element).position, "static");
    const tabs = A.generateMenu({ parent: "wrapper", id: "m-late", layout: "responsive", breakpoint: 5000, items });
    equal(tabs.element.classList.contains("is-tabs"), true, "under the breakpoint: tabs");
    equal(getComputedStyle(tabs.element).position, "fixed", "the style of the tabs applies");
    equal(getComputedStyle($1(".menu-control", tabs.element)).flexDirection, "column");
    tabs.destroy();
    wide.destroy();
    // the colours of a menu on a coloured header
    const header = A.generateMenu({ parent: "wrapper", id: "m-colour", items });
    header.element.style.setProperty("--athena-menu-bg", "rgb(10, 20, 30)");
    header.element.style.setProperty("--athena-menu-fg", "rgb(250, 250, 250)");
    header.element.style.setProperty("--athena-menu-hover", "rgb(40, 50, 60)");
    header.element.style.setProperty("--athena-menu-active", "rgb(255, 0, 0)");
    equal(getComputedStyle(header.element).backgroundColor, "rgb(10, 20, 30)");
    equal(getComputedStyle(header.element).color, "rgb(250, 250, 250)");
    header.select("a");
    assert(getComputedStyle($1(".menu-control.is-active", header.element)).boxShadow.includes("rgb(255, 0, 0)"), "the line under the active item: " + getComputedStyle($1(".menu-control.is-active", header.element)).boxShadow);
    // hover and :focus-visible cannot be forced in a page (headless Chrome does not apply :focus-visible to a programmatic focus): read the rule
    const rules = [...document.styleSheets].flatMap(sheet => { try { return [...sheet.cssRules]; } catch { return []; } })
        .flatMap(rule => (rule.cssRules ? [...rule.cssRules] : [rule]));
    const hoverRule = rules.find(rule => rule.selectorText?.includes(".athena-menu .menu-control:hover"));
    assert(hoverRule && hoverRule.style.backgroundColor.includes("--athena-menu-hover"), "the hover / focus colour is read from --athena-menu-hover: " + hoverRule?.cssText);
    header.destroy();
    const plain = A.generateMenu({ parent: "wrapper", id: "m-plain", items });
    equal(getComputedStyle(plain.element).backgroundColor, "rgba(0, 0, 0, 0)", "without the tokens the bar is transparent as before");
    plain.destroy();
});

test("charts: timeFormat, points: false, a lone point has a tooltip, the arrow keys read the values", async () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="cr"></div>');
    const start = 1700000000000;
    const times = [0, 1, 2, 3, 4, 5].map(i => start + i * 60000);
    const handles = {};
    const chart = (id, options) => (handles[id] = A.generateChart({ parent: "cr", id, type: "line", times, interactive: true, table: true, ...options }));
    const tableCell = id => handles[id].dataTable.querySelector("tbody th");
    // timeFormat: a function, or the options of Intl
    chart("t-fn", { timeFormat: ms => "T" + (ms - start) / 60000, series: [{ name: "v", data: [1, 2, 3, 4, 5, 6] }] });
    assert($1("#t-fn .chart-point").getAttribute("aria-label").includes("T0"), "the tooltip uses the function: " + $1("#t-fn .chart-point").getAttribute("aria-label"));
    equal(tableCell("t-fn").textContent, "T0", "so does the table of values");
    chart("t-intl", { timeFormat: { hour: "2-digit", minute: "2-digit", hour12: false }, series: [{ name: "v", data: [1, 2, 3, 4, 5, 6] }] });
    assert(/\b\d\d:\d\d$/.test(tableCell("t-intl").textContent), "Intl options: " + tableCell("t-intl").textContent);
    chart("t-default", { series: [{ name: "v", data: [1, 2, 3, 4, 5, 6] }] });
    assert(tableCell("t-default").textContent.length > 12, "the default is the long form");
    // no dots
    chart("p-on", { series: [{ name: "v", data: [1, 2, 3, 4, 5, 6] }] });
    chart("p-off", { points: false, series: [{ name: "v", data: [1, 2, 3, 4, 5, 6] }] });
    equal($$("#p-on .chart-point").length, 6);
    equal($$("#p-off .chart-point").length, 0, "points: false draws no dots");
    assert($1("#p-off .chart-hit"), "the pointer layer is still there");
    // a lone point after a gap: a tooltip of its own, also without dots
    chart("l-1", { gaps: true, points: false, series: [{ name: "v", data: [1, 2, NaN, 4, NaN, 6] }] });
    const lone = $$("#l-1 .chart-lone-point");
    equal(lone.length, 2);
    assert(lone[0].getAttribute("tabindex") === "0" && lone[0].getAttribute("aria-label").includes("4"), "the lone point is named: " + lone[0].getAttribute("aria-label"));
    // the keyboard: arrows move the tooltip from point to point
    chart("k-1", { series: [{ name: "v", data: [10, 20, 30, 40, 50, 60] }] });
    const hit = $1("#k-1 .chart-hit");
    equal(hit.getAttribute("tabindex"), "0", "the plot can be focused without zoom");
    const shown = () => [...document.querySelectorAll("#k-1 text")].filter(t => t.closest(".is-visible")).map(t => t.textContent).join("|");
    key(hit, "ArrowRight");
    assert(shown().includes("10"), "the first point: " + shown());
    key(hit, "ArrowRight");
    assert(shown().includes("20"), "the next point: " + shown());
    key(hit, "End");
    assert(shown().includes("60"), "End: " + shown());
    key(hit, "ArrowRight");
    assert(shown().includes("60"), "stays at the last point: " + shown());
    key(hit, "ArrowLeft");
    assert(shown().includes("50"), "Left: " + shown());
    key(hit, "Home");
    assert(shown().includes("10"), "Home: " + shown());
    key(hit, "Escape");
    equal(shown(), "", "Escape hides it");
    // with zoom the arrows still pan: Alt + arrow reads
    const zooms = [];
    chart("k-2", { zoom: true, onZoom: range => zooms.push(range), series: [{ name: "v", data: [10, 20, 30, 40, 50, 60] }] });
    const hit2 = $1("#k-2 .chart-hit");
    key(hit2, "ArrowRight");
    assert([...document.querySelectorAll("#k-2 .is-visible")].length === 0, "a plain arrow pans, it does not read");
    key($1("#k-2 .chart-hit"), "ArrowRight", { altKey: true });      // the pan drew the chart again: the plot is a new node
    assert([...document.querySelectorAll("#k-2 .is-visible")].length === 1, "Alt + arrow reads");
    equal(zooms.length, 1, "and did not pan again");
});

test("charts: gaps break the line, timeRange sets the axis, format writes the numbers, margin moves the plot, responsive follows the parent", async () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="cg"></div>');
    const start = 1700000000000;
    const times = [0, 1, 2, 3, 4, 5].map(i => start + i * 60000);
    const chart = (id, options) => A.generateChart({ parent: "cg", id, type: "line", times, interactive: true, ...options });

    // gaps
    chart("c-skip", { series: [{ name: "v", data: [1, 2, NaN, 4, 5, 6] }] });
    equal($$("#c-skip .chart-line").length, 1, "without gaps the line goes on over the missing value");
    chart("c-gap", { gaps: true, series: [{ name: "v", data: [1, 2, NaN, 4, NaN, 6] }] });
    equal($$("#c-gap .chart-line").length, 1, "with gaps: one line for the two values that follow each other");
    equal($$("#c-gap .chart-lone-point").length, 2, "and a dot for each value on its own");
    chart("c-gap2", { gaps: true, type: "area", series: [{ name: "v", data: [1, 2, null, 4, 5, 6] }] });
    equal($$("#c-gap2 .chart-area").length, 2, "an area is broken too");

    // the time axis
    const x0 = id => Number($1(`#${id} .chart-point`).getAttribute("cx"));
    chart("c-fit", { series: [{ name: "v", data: [1, 2, 3, 4, 5, 6] }] });
    chart("c-range", { timeRange: { from: start - 5 * 60000, to: start + 5 * 60000 }, series: [{ name: "v", data: [1, 2, 3, 4, 5, 6] }] });
    equal(x0("c-fit"), 55, "the data starts at the left edge of the plot");
    assert(x0("c-range") > 150, "with a wider range the data starts later: " + x0("c-range"));

    // the number format and the margin
    chart("c-format", { format: value => `${value} ms`, margin: { top: 10, left: 30 }, series: [{ name: "v", data: [10, 20, 30, 40, 50, 60] }] });
    assert($$("#c-format .chart-tick").some(tick => tick.textContent.endsWith(" ms")), "the axis uses the format");
    assert($1("#c-format .chart-point").getAttribute("aria-label").includes("60 ms") || $$("#c-format .chart-point").some(dot => dot.getAttribute("aria-label").includes(" ms")), "so do the tooltips");
    equal($1("#c-format .chart-hit").getAttribute("x"), "30");
    equal($1("#c-format .chart-hit").getAttribute("y"), "10");
    chart("c-ticks", { format: value => `${value} ms`, tickFormat: value => `~${value}`, series: [{ name: "v", data: [10, 20, 30, 40, 50, 60] }] });
    assert($$("#c-ticks .chart-tick").some(tick => tick.textContent.startsWith("~")) && !$$("#c-ticks .chart-tick").some(tick => tick.textContent.endsWith(" ms")), "tickFormat is for the axis");
    assert($$("#c-ticks .chart-point").some(dot => dot.getAttribute("aria-label").includes(" ms")), "format stays for the values");
    const withTable = chart("c-table", { format: value => `#${value}`, table: true, series: [{ name: "v", data: [1, 2, 3, 4, 5, 6] }] });
    assert(withTable.dataTable.textContent.includes("#3"), "and the table of values");

    // responsive
    $1("#cg").replaceChildren();
    const sheet = new CSSStyleSheet();
    sheet.replaceSync("#cg { width: 420px; }");
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    try {
        const wide = chart("c-wide", { responsive: true, height: 200, series: [{ name: "v", data: [1, 2, 3, 4, 5, 6] }] });
        equal($1("#c-wide").getAttribute("width"), "420", "as wide as the parent from the start");
        equal($1("#c-wide").getAttribute("height"), "200");
        sheet.replaceSync("#cg { width: 300px; }");
        await waitUntil(() => $1("#c-wide")?.getAttribute("width") === "300", "follows the parent when it gets narrower");
        wide.destroy();
        sheet.replaceSync("#cg { width: 500px; }");
        await tick(150);
        equal($$("#c-wide").length, 0, "destroyed: gone, and nothing draws it again");
    } finally {
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter(item => item !== sheet);
        $1("#cg")?.remove();
    }
});

test("form: fields that depend on others, labels that follow, nested names, empty values, details of an error at their fields", async () => {
    const calls = [];
    const form = A.generateForm({
        parent: "wrapper", nested: true, submitText: "Send",
        fields: [
            { name: "type", label: "Type", type: "select", options: ["A", "MX"], value: "A" },
            { name: "data.target", label: values => (values.type === "MX" ? "Mail server" : "Address"), required: true, show: values => values.type !== "MX", trim: true },
            { name: "data.exchange", label: "Exchange", required: true, show: values => values.type === "MX" },
            { name: "soa.host", label: "Name server", trim: true, empty: "omit" },
            { name: "ttl", label: "TTL", type: "number", empty: "null" },
            { name: "note", label: "Note", empty: "empty" },
            { name: "again", label: "Again", send: false }
        ],
        onSubmit: values => { calls.push(values); }
    });
    const field = name => form.fields[name];
    equal(field("data.target").element.hidden, false);
    equal(field("data.exchange").element.hidden, true, "the field for MX is not shown for A");
    const labelOf = name => $1(".field-label-text", field(name).element).firstChild.nodeValue;     // the star of a required field is another node
    equal(labelOf("data.target"), "Address");
    const select = $1("select", field("type").element);
    select.value = "MX";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    equal(field("data.target").element.hidden, true);
    equal(field("data.exchange").element.hidden, false, "shown for MX");
    equal(labelOf("data.target"), "Mail server", "the label followed (it is hidden now, but it is kept up to date)");
    // a field that is not shown is not validated: its required rule does not stop the form
    form.element.requestSubmit();
    await tick();
    equal(calls.length, 0, "the exchange is required");
    equal(Object.keys(form.validate()).join(), "data.exchange");
    $1("input", field("data.exchange").element).value = "mail.example.test";
    $1("input", field("soa.host").element).value = "  ns1.example.test  ";
    $1("input", field("again").element).value = "x";
    form.element.requestSubmit();
    await tick();
    equal(JSON.stringify(calls.at(-1)), JSON.stringify({ type: "MX", data: { exchange: "mail.example.test" }, soa: { host: "ns1.example.test" }, ttl: null, note: "" }),
        "nested, trimmed, hidden and not sent fields left out, empty ones as asked: " + JSON.stringify(calls.at(-1)));
    equal(form.getRawValues()["data.target"], "", "the raw values hold everything");
    // the details of an error
    const failing = A.generateForm({
        parent: "wrapper", fields: [{ name: "name", label: "Name" }, { name: "soa.host", label: "Host" }],
        onSubmit: () => { throw Object.assign(new Error("Check the marked fields"), { details: { name: "Taken", "soa.host": "Not a name", other: "Something else" } }); }
    });
    failing.element.requestSubmit();
    await tick(30);
    equal($1(".field-error", failing.fields.name.element).textContent, "Taken");
    equal($1(".field-error", failing.fields["soa.host"].element).textContent, "Not a name");
    equal($1(".form-message", failing.element).textContent, "Check the marked fields: Something else", "what has no field goes to the message");
    const onlyFields = A.generateForm({
        parent: "wrapper", fields: [{ name: "name", label: "Name" }],
        onSubmit: () => { throw Object.assign(new Error("Check the marked fields"), { details: { name: "Taken" } }); }
    });
    onlyFields.element.requestSubmit();
    await tick(30);
    equal($1(".form-message", onlyFields.element).textContent, "Check the marked fields", "when the fields show everything the form only says where to look");
    // without the new options nothing changes
    const plain = A.generateForm({ parent: "wrapper", fields: [{ name: "a", label: "A", value: " x " }, { name: "b", label: "B" }], onSubmit: values => calls.push(values) });
    plain.element.requestSubmit();
    await tick();
    equal(JSON.stringify(calls.at(-1)), JSON.stringify({ a: " x ", b: "" }), "defaults as before");
    // the dialog focuses the first control that is shown
    const dialog = A.showFormDialog({
        title: "Dependent", fields: [{ name: "t", label: "T", show: () => false }, { name: "u", label: "U" }], onSubmit: () => {}
    });
    equal(document.activeElement?.name ?? document.activeElement?.closest?.(".field")?.dataset.name, "u", "the focus is in the first field that is shown");
    dialog.close();
    const seen = [];
    const nestedDialog = A.showFormDialog({ title: "Nested", nested: true, fields: [{ name: "soa.host", label: "Host", value: "ns1" }], onSubmit: values => seen.push(values) });
    nestedDialog.form.element.requestSubmit();
    await tick(30);
    equal(JSON.stringify(seen[0]), JSON.stringify({ soa: { host: "ns1" } }), "showFormDialog passes nested on");
});

test("form: a label function that answers nothing first still gets its caption; setValues takes the nested shape", async () => {
    const form = A.generateForm({
        parent: "wrapper", nested: true,
        fields: [
            { name: "type", label: "Type", type: "select", options: ["A", "MX"], value: "A" },
            { name: "data.value", label: values => (values.type === "MX" ? "Mail server" : values.type === "A" ? "Address" : undefined), required: true },
            { name: "soa.host", label: "Host", show: values => values.type === "MX" }
        ],
        onSubmit: () => {}
    });
    const labelOf = name => $1(".field-label-text", form.fields[name].element);
    assert(labelOf("data.value"), "the caption exists");
    equal(labelOf("data.value").firstChild.nodeValue, "Address");
    const later = A.generateForm({ parent: "wrapper", fields: [{ name: "x", label: values => (values.go ? "Now" : null), }, { name: "go", label: "Go" }] });
    assert($1(".field-label-text", later.fields.x.element), "a function that first answers null still gets a caption");
    equal($1(".field-label-text", later.fields.x.element).textContent, "");
    $1("input", later.fields.go.element).value = "1";
    $1("input", later.fields.go.element).dispatchEvent(new Event("input", { bubbles: true }));
    equal($1(".field-label-text", later.fields.x.element).textContent, "Now", "and writes it when the values change");
    form.setValues({ type: "MX", data: { value: "mail.example.test" }, soa: { host: "ns1" } });
    equal($1("select", form.fields.type.element).value, "MX");
    equal($1("input", form.fields["data.value"].element).value, "mail.example.test", "a nested object sets the field with the dotted name");
    equal($1("input", form.fields["soa.host"].element).value, "ns1");
    equal(labelOf("data.value").firstChild.nodeValue, "Mail server", "setValues arranges the labels and the fields that follow");
    equal(form.fields["soa.host"].element.hidden, false);
    form.setValues({ "data.value": "x" });
    equal($1("input", form.fields["data.value"].element).value, "x", "the dotted name works too");
    const flat = A.generateForm({ parent: "wrapper", fields: [{ name: "a", label: "A" }] });
    flat.setValues({ a: "1", b: { c: 2 } });
    equal($1("input", flat.fields.a.element).value, "1", "without nested an object is not unpacked and unknown names are ignored");
});

test("table: stack shows a narrow table as blocks with the label next to each value, and follows the width of the table", async () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="stack-box"></div>');
    document.getElementById("stack-box").style.width = "900px";       // set from script: an inline style attribute is blocked by the CSP of the test page
    const table = A.generateTable({
        parent: "stack-box", id: "stacked", stack: true, caption: "Zones",
        columns: [{ key: "name", label: "Name" }, { key: "type", label: "Type" }],
        rows: [{ name: "example.test", type: "A" }, { name: "mail.example.test", type: "MX" }],
        rowActions: [{ label: "Edit", onclick: () => {} }]
    });
    await tick(60);
    const root = document.getElementById("stacked");
    equal(root.classList.contains("is-stacked"), false, "wide: a normal table");
    equal(getComputedStyle($1("thead", root)).display !== "none", true, "wide: the header is there");
    document.getElementById("stack-box").style.width = "320px";
    await tick(120);
    equal(root.classList.contains("is-stacked"), true, "narrow: stacked");
    equal(getComputedStyle($1("thead", root)).display, "none", "the header is hidden");
    const cell = $1("tbody td[data-label]", root);
    equal(getComputedStyle(cell).display, "flex", "a cell is a flex row");
    equal(getComputedStyle(cell, "::before").content, '"Name"', "the label comes from data-label: " + getComputedStyle(cell, "::before").content);
    assert(root.scrollWidth <= root.clientWidth + 1, "nothing to scroll sideways: " + root.scrollWidth + " > " + root.clientWidth);
    document.getElementById("stack-box").style.width = "900px";
    await tick(120);
    equal(root.classList.contains("is-stacked"), false, "wide again");
    // a number is the breakpoint; not set: never stacked; virtual tables are left alone
    document.getElementById("stack-box").style.width = "700px";
    A.generateTable({ parent: "stack-box", id: "stack-700", stack: 800, columns: [{ key: "a" }], rows: [{ a: 1 }] });
    A.generateTable({ parent: "stack-box", id: "stack-off", columns: [{ key: "a" }], rows: [{ a: 1 }] });
    A.generateTable({ parent: "stack-box", id: "stack-virtual", stack: true, virtual: { height: 200, rowHeight: 30 }, columns: [{ key: "a" }], rows: [{ a: 1 }] });
    await tick(120);
    equal(document.getElementById("stack-700").classList.contains("is-stacked"), true, "stack: 800 stacks a table of 700 px");
    equal(document.getElementById("stack-off").classList.contains("athena-table-stackable"), false, "no option, no change");
    equal(document.getElementById("stack-virtual").classList.contains("athena-table-stackable"), false, "virtual tables are not stacked");
    table.destroy();
});

test("table: stack \"fit\" stacks while the table can not fit its box at its narrowest, in the words it shows (ATH-92)", async () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="fit-box"></div>');
    const box = document.getElementById("fit-box");
    box.style.width = "600px";
    // a short and a long language: long words that can not break make the long table wider than its box. The two are far apart
    // (here about 220 and 900 px at their narrowest in a box of 600; two of the long columns about 390), so another font (CI) does not change the answer
    const make = (id, labels, values, actions, stack) => A.generateTable({
        parent: "fit-box", id, stack, sortable: false,
        columns: labels.map((label, i) => ({ key: "c" + i, label })),
        rows: [Object.fromEntries(values.map((value, i) => ["c" + i, value]))],
        rowActions: actions.map((label) => ({ label, onclick: () => {} }))
    });
    const longTable = (id, stack) => make(id, ["Πρωτεύων διακομιστής ονομάτων", "Σειριακός αριθμός", "Τροποποιήθηκε", "Κατάσταση", "Δημιουργήθηκε", "Επιβεβαιωμένο"],
        ["ns1.example.test", "2026121007", "10/12/2026, 8:31", "Ενεργό", "09/12/2026", "Ναι"], ["Επεξεργασία", "Διαγραφή"], stack);
    const en = make("fit-en", ["Name", "Type", "On"], ["a.test", "A", "yes"], ["Edit"], "fit");
    const el = longTable("fit-el", "fit");
    const fixed = longTable("fit-fixed", 500);
    await tick(120);
    equal(en.element.classList.contains("is-stacked"), false, `short words fit: a table (${$1("table", en.element).scrollWidth} px in ${en.element.clientWidth})`);
    equal(el.element.classList.contains("is-stacked"), true, "long words do not fit: blocks");
    equal(fixed.element.classList.contains("is-stacked"), false, "a fixed number alone does not see it");
    assert(fixed.element.scrollWidth > fixed.element.clientWidth + 1, "... and that table scrolls sideways (the case fit is for)");
    assert(el.element.scrollWidth <= el.element.clientWidth + 1, "the stacked one does not: " + el.element.scrollWidth + " > " + el.element.clientWidth);
    // wider box: room enough, a table again; stays so after the next frames (no flip-flop)
    box.style.width = "1400px";
    await tick(150);
    equal(el.element.classList.contains("is-stacked"), false, "room enough: a table");
    await tick(150);
    equal(el.element.classList.contains("is-stacked"), false, "and it stays one");
    // other labels (a new language): measured again when the table is drawn again
    box.style.width = "600px";
    await tick(150);
    equal(el.element.classList.contains("is-stacked"), true, "narrow again: blocks");
    el.setColumns(["c1", "c3"]);
    equal(el.element.classList.contains("is-stacked"), false, `fewer columns fit: a table at once (${$1("table", el.element).scrollWidth} px in ${el.element.clientWidth})`);
    // widths the user chose (here restored from storage) wider than the box: still a table with its header and handles, it scrolls sideways
    const resized = A.generateTable({
        parent: "fit-box", id: "fit-resized", stack: "fit", resizableColumns: true, sortable: false,
        columns: [{ key: "a", label: "Name", width: 300 }, { key: "b", label: "Type", width: 400 }], rows: [{ a: "x", b: "A" }]
    });
    await tick(120);
    resized.update();
    await tick(120);
    equal(resized.element.classList.contains("is-stacked"), false, "a resized table that fits by itself is not stacked");
    assert(getComputedStyle($1("thead", resized.element)).display !== "none", "its header with the handles stays");
    assert(resized.element.scrollWidth > resized.element.clientWidth, "it scrolls sideways at the chosen widths");
    resized.destroy();
    // { at, fit }: the number still counts
    const both = A.generateTable({ parent: "fit-box", id: "fit-both", stack: { at: 700, fit: true }, columns: [{ key: "a", label: "A" }], rows: [{ a: 1 }] });
    await tick(120);
    equal(both.element.classList.contains("is-stacked"), true, "{ at: 700 } stacks a box of 600 px, although it fits");
    for (const t of [en, el, fixed, both]) t.destroy();
    box.remove();
});

test("table: a column can render an element (a badge, a link, buttons) and every cell carries the label of its column", () => {
    const clicks = [];
    const table = A.generateTable({
        parent: "wrapper", sortable: false,
        columns: [
            { key: "name", label: "Name", render: row => Object.assign(document.createElement("a"), { href: "#/" + row.name, textContent: row.name }) },
            { key: "state", label: "State", align: "right", render: row => { const badge = document.createElement("span"); badge.className = "badge"; badge.textContent = row.state; return badge; } },
            { key: "n", label: "Number", format: value => "#" + value },
            { key: "go", label: "", render: row => Object.assign(document.createElement("button"), { textContent: "Go", onclick: () => clicks.push(row.name) }) }
        ],
        rows: [{ name: "alpha", state: "up", n: 1 }, { name: "beta", state: "down", n: 2 }]
    });
    const cells = $$("tbody tr:first-child td", table.element);
    equal($1("a", cells[0]).getAttribute("href"), "#/alpha", "an element in a cell");
    equal($1(".badge", cells[1]).textContent, "up");
    equal(cells[2].textContent, "#1", "format still writes text");
    cells[3].querySelector("button").click();
    equal(clicks.join(), "alpha", "and it works");
    equal(cells.map(cell => cell.dataset.label).join("|"), "Name|State|Number|", "the label of the column is on every cell (an empty label, as of a column of buttons, stays empty)");
    assert(cells[1].classList.contains("athena-align-right"));
});

test("modal: focus moves in, Esc closes and restores the focus", () => {
    document.body.insertAdjacentHTML("beforeend", '<div class="modal" id="myModal"><div class="modal-content"><span class="close">x</span><button>in</button></div></div>');
    const opener = A.generateButton({ parent: "wrapper", text: "open" }).element;
    opener.focus();
    A.openModal();
    assert($1("#myModal").contains(document.activeElement), "focus not inside");
    key($1("#myModal"), "Escape");
    assert($1("#myModal").style.display === "none" && document.activeElement === opener, "not closed or focus lost");
});
