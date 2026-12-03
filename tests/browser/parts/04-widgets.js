// Browser tests: widgets. Loaded by ../suite.js, run by `npm run test:browser`.
import { tests, test, assert, equal, tick, frame, escape, key, type, pointer, $1, $$, A, waitUntil, press } from "../harness.js";

/* ------------------WIDGETS------------------- */

const widgetLog = { rendered: [], destroyed: [], updated: [] };
A.registerWidget("t-note", {
    title: "Note", defaultSize: { w: 3, h: 2 }, minSize: { w: 2, h: 1 }, maxSize: { w: 6, h: 4 }, defaultConfig: { text: "hello" },
    configForm: [{ name: "text", label: "Text", type: "text" }],
    render(context) {
        widgetLog.rendered.push(context.id);
        const text = document.createElement("p");
        text.className = "note-text";
        text.textContent = context.config.text;
        context.element.append(text);
        return {
            update(next) { widgetLog.updated.push(next.id); text.textContent = next.config.text; },
            destroy() { widgetLog.destroyed.push(context.id); }
        };
    }
});
const makeGrid = (options = {}) => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="wg"></div>');
    return A.createWidgetGrid({ element: "wg", rowHeight: 80, gap: 12, ...options });
};
const noteAt = (id, x, y, extra = {}) => ({ type: "t-note", id, x, y, ...extra });
const placeOf = (grid, id) => grid.getLayout().widgets.find(widget => widget.id === id).layouts.default;
const ptr = (type, target, x, y) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y, pointerId: 7, isPrimary: true }));
const strides = () => {
    const rect = $1("#wg").getBoundingClientRect();
    return { x: (rect.width - 12 * 11) / 12 + 12, y: 92 };
};
const widgetsCleanup = grid => {
    grid.destroy();
    $1("#wg")?.remove();
};

test("code editor: a copy typed right before a locked text does not take the lock, also through undo and redo", () => {
    const host = document.createElement("div");
    document.getElementById("wrapper").append(host);
    const editor = A.createCodeEditor({ element: host, value: "a = KEEP;", readOnlyRanges: [{ text: "KEEP" }] });
    const put = (from, to, text) => {
        editor.setSelection(from, to);
        editor.insertText(text);
        return editor.getValue();
    };
    // what the browser does for typing and pasting: beforeinput, the change, input
    const native = (from, to, text) => {
        const area = editor.textarea;
        area.setSelectionRange(from, to);
        area.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertFromPaste", data: text, bubbles: true, cancelable: true }));
        area.setRangeText(text, from, to, "end");
        area.dispatchEvent(new InputEvent("input", { inputType: "insertFromPaste", bubbles: true }));
        return area.value;
    };
    equal(put(4, 4, "KEEP "), "a = KEEP KEEP;");
    equal(put(9, 13, "gone"), "a = KEEP KEEP;", "the original stays locked");
    equal(put(4, 9, ""), "a = KEEP;", "the copy was free");
    equal(native(4, 4, "KEEP "), "a = KEEP KEEP;");
    equal(put(9, 13, "gone"), "a = KEEP KEEP;", "pasted copy");
    editor.undo();
    equal(put(4, 8, "gone"), "a = KEEP;", "after undo");
    editor.redo();
    equal(put(9, 13, "gone"), "a = KEEP KEEP;", "after redo");
    equal(put(4, 8, "free"), "a = free KEEP;");
    editor.destroy();
    host.remove();
});

// ---- ATH-39: nothing widens the page ----

test("layout: bordered containers with padding, and a hidden label in a wide table, do not widen what holds them", () => {
    const box = document.createElement("div");
    box.style.width = "300px";
    box.style.overflow = "auto";
    document.getElementById("wrapper").append(box);
    const header = document.createElement("div");
    header.className = "header-container default-cointainer-bordered";
    header.style.padding = "8px 16px";
    box.append(header);
    equal(header.getBoundingClientRect().width, 300);
    box.style.overflow = "visible";
    box.style.position = "static";
    const wrapper = document.createElement("div");
    wrapper.className = "athena-table-wrapper";
    wrapper.innerHTML = '<table class="athena-table"><tbody><tr><td>x</td><td><span class="athena-visually-hidden">label</span></td></tr></tbody></table>';
    box.append(wrapper);
    $1("td", wrapper).style.minWidth = "900px";
    equal($1("span", wrapper).offsetParent === wrapper || wrapper.contains($1("span", wrapper).offsetParent), true, "the label is positioned inside the scroll area");
    box.remove();
});

test("menu: bottom tabs that do not fit scroll inside the bar, and the current one is in view", async () => {
    const host = document.createElement("div");
    host.style.width = "300px";
    document.getElementById("wrapper").append(host);
    const menu = A.generateMenu({ parent: host, layout: "bottom-tabs", items: Array.from({ length: 30 }, (_, i) => ({ id: `t${i}`, label: `Section ${i}` })), active: "t29" });
    const list = $1(".athena-menu-list", menu.element);
    assert(list.scrollWidth > list.clientWidth, "more than fit");
    equal(getComputedStyle(list).overflowX, "auto");
    const inView = id => {
        const bar = list.getBoundingClientRect();
        const tab = $1(`[data-id="${id}"]`, menu.element).getBoundingClientRect();
        return tab.left >= bar.left - 1 && tab.right <= bar.right + 1;
    };
    assert(inView("t29"), "the active tab at the start");
    menu.select("t0");
    assert(inView("t0"), "and after select()");
    assert($$(".menu-item", menu.element).every(item => item.getBoundingClientRect().width >= 44), "finger targets");
    menu.destroy();
    host.remove();
});

test("date time range: fits a narrow place, whatever the font", () => {
    const box = document.createElement("div");
    box.style.width = "220px";
    box.style.fontFamily = "monospace";
    document.getElementById("wrapper").append(box);
    const range = A.generateDateTimeRange({ parent: box, label: "Time" });
    for (const input of $$("input", box)) {
        input.style.fontFamily = "monospace";
        input.style.fontSize = "20px";
        assert(input.getBoundingClientRect().right <= box.getBoundingClientRect().right + 0.5, `${input.type} ${input.getBoundingClientRect().width} in 220`);
    }
    range.destroy?.();
    box.remove();
});

// ---- ATH-47: a vertical menu, and the tokens for shape and type ----

test("menu: a vertical rail moves with Up and Down, opens groups beside it with Right, and can be switched", async () => {
    const host = document.createElement("div");
    host.style.width = "220px";
    document.getElementById("wrapper").append(host);
    const menu = A.generateMenu({ parent: host, layout: "vertical", items: [{ id: "a", label: "Alpha" }, { id: "g", label: "Group", children: [{ id: "x", label: "X" }, { id: "y", label: "Y" }] }, { id: "z", label: "Zulu" }] });
    const control = id => $1(`[data-id="${id}"]`, menu.element);
    const box = id => control(id).getBoundingClientRect();
    assert(box("g").top >= box("a").bottom - 1, "below each other");
    assert(box("a").height >= 44, "a finger target");
    menu.update({ items: [{ id: "a", label: "A link", href: "#a" }, { id: "g", label: "Group", children: [{ id: "x", label: "X" }, { id: "y", label: "Y" }] }, { id: "z", label: "Zulu" }] });
    for (const id of ["a", "g", "z"]) assert(box(id).right <= menu.element.getBoundingClientRect().right + 0.5, `${id} stays inside the rail`);
    control("a").focus();
    key(control("a"), "ArrowDown");
    equal(document.activeElement, control("g"), "Down moves on");
    key(control("g"), "ArrowDown");
    equal($1(".menu-sheet", menu.element).hidden, true, "Down does not open the group");
    equal(document.activeElement, control("z"));
    key(control("z"), "ArrowUp");
    key(control("g"), "ArrowRight");
    equal(document.activeElement, control("x"), "Right opens it");
    assert($1(".menu-sheet", menu.element).getBoundingClientRect().left >= box("g").right - 1, "beside the rail");
    key(control("x"), "ArrowLeft");
    equal(document.activeElement, control("g"), "Left closes it");
    menu.destroy();
    const bar = A.generateMenu({ parent: host, items: [{ id: "a", label: "A" }, { id: "b", label: "B" }] });
    const top = id => $1(`[data-id="${id}"]`, bar.element).getBoundingClientRect().top;
    equal(top("a"), top("b"));
    bar.update({ orientation: "vertical" });
    assert(top("b") > top("a"), "switched to a rail");
    bar.update({ orientation: "horizontal" });
    equal(top("a"), top("b"), "and back");
    bar.destroy();
    host.remove();
});

test("tokens: control shape and heading type are unset by default and apply when a theme sets them", () => {
    const host = document.createElement("div");
    document.getElementById("wrapper").append(host);
    const button = A.generateButton({ parent: host, text: "Go" }).element;
    const card = A.generateCard({ parent: host, title: "Title", content: "c" });
    const title = () => $1(".card-title", host);
    const radius = getComputedStyle(button).borderTopLeftRadius;
    equal(getComputedStyle(title()).textTransform, "none");
    host.style.setProperty("--athena-radius-control", "999px");
    host.style.setProperty("--athena-heading-transform", "uppercase");
    equal(getComputedStyle(button).borderTopLeftRadius, "999px");
    equal(getComputedStyle(title()).textTransform, "uppercase");
    assert(radius !== "999px");
    host.remove();
});

// ---- ATH-37: folding, minimap, multiple cursors ----

const FOLDABLE = "function a() {\n    one();\n    two();\n}\nconst x = 1;";
const featureEditor = options => {
    const host = document.createElement("div");
    host.style.width = "700px";
    document.getElementById("wrapper").append(host);
    const changes = [];
    const editor = A.createCodeEditor({ element: host, language: "js", value: FOLDABLE, onChange: value => changes.push(value), ...options });
    return { host, editor, changes, done: () => { editor.destroy(); host.remove(); } };
};
const chord = (editor, name, extra = {}) => key(editor.textarea, name, { ctrlKey: true, ...extra });
// what the browser does when a person types or deletes: beforeinput, and only if that is let through, the change and input
const personEdit = (editor, from, to, text, inputType = "insertText") => {
    const area = editor.textarea;
    area.setSelectionRange(from, to);
    if (!area.dispatchEvent(new InputEvent("beforeinput", { inputType, data: text || null, bubbles: true, cancelable: true }))) return false;
    area.setRangeText(text, from === to && inputType === "deleteContentBackward" ? from - 1 : from, to, "end");
    area.dispatchEvent(new InputEvent("input", { inputType, bubbles: true }));
    return true;
};

test("code folding: the lines leave the view, never the value; numbers go on; the gutter folds", async () => {
    const { host, editor, done } = featureEditor({ folding: true });
    assert($1(".code-line.is-foldable", host));
    assert(editor.fold(1));
    equal(editor.textarea.value, "function a() {\n}\nconst x = 1;");
    equal(editor.getValue(), FOLDABLE);
    const header = $1(".code-line.is-folded", host);
    equal(header.style.getPropertyValue("--code-hidden"), "2");
    assert(Math.abs(header.getBoundingClientRect().height - $$(".code-line", host)[1].getBoundingClientRect().height) < 1, "one line");
    editor.textarea.setSelectionRange(editor.textarea.value.length, editor.textarea.value.length);
    equal(editor.getSelection().line, 5, "the line of the whole text");
    equal(editor.getSelection().end, FOLDABLE.length);
    editor.unfold(1);
    equal(editor.textarea.value, FOLDABLE);
    const box = editor.textarea.getBoundingClientRect();
    const first = $$(".code-line", host)[0].getBoundingClientRect();
    const click = () => editor.textarea.dispatchEvent(new PointerEvent("pointerdown", { button: 0, clientX: box.left + 8, clientY: first.top + 5, bubbles: true, cancelable: true }));
    click();
    equal(editor.textarea.value.split("\n").length, 3, "folded by the arrow");
    click();
    equal(editor.textarea.value, FOLDABLE);
    done();
});

test("code folding: typing around a fold keeps it; what would touch hidden text opens it instead", () => {
    const { editor, changes, done } = featureEditor({ folding: true });
    editor.fold(1);
    const area = editor.textarea;
    assert(personEdit(editor, 0, 0, "\n", "insertText"));
    assert(personEdit(editor, 0, 0, "//"));
    equal(area.value.split("\n").length, 4, "still folded, one line further down");
    equal(editor.getValue(), `//\n${FOLDABLE}`);
    equal(changes.at(-1), editor.getValue(), "onChange gets the whole text");
    const end = area.value.indexOf("{") + 1;
    assert(personEdit(editor, end, end, " "), "typing at the end of the folded line");
    equal(editor.getValue().split("\n")[1], "function a() { ");
    const before = editor.getValue();
    equal(personEdit(editor, end + 2, end + 2, "", "deleteContentBackward"), false, "Backspace over the fold is stopped");
    equal(editor.getValue(), before);
    equal(area.value, before, "and opens it");
    editor.fold(2);
    equal(personEdit(editor, 0, area.value.length, "x"), false, "replacing everything only opens");
    equal(editor.getValue(), before);
    editor.fold(2);
    editor.undo();
    equal(editor.textarea.value, editor.getValue(), "undo shows the whole text");
    editor.fold(2);
    editor.openFind();
    equal(editor.textarea.value, editor.getValue(), "find looks at everything");
    editor.closeFind();
    editor.fold(2);
    editor.setReadOnlyRanges([{ from: 1, to: 1 }]);
    equal(editor.textarea.value, editor.getValue(), "no folding with locked ranges");
    equal(editor.fold(2), false);
    done();
});

test("code folding: a copy of the folded line typed or inserted above it does not take the fold", () => {
    const { editor, done } = featureEditor({ folding: true });
    for (const typed of [true, false]) {
        editor.setValue(FOLDABLE);
        editor.fold(1);
        const line = "function a() {\n";
        if (typed) personEdit(editor, 0, 0, line);
        else {
            editor.textarea.setSelectionRange(0, 0);
            editor.insertText(line);
        }
        equal(editor.getValue(), line + FOLDABLE, typed ? "typed" : "inserted");
    }
    done();
});

test("code folding with several cursors: Alt+click opens the folds, and nothing is ever reordered", async () => {
    const source = "a:\n  a1\n  a2\nmid\nb:\n  b1\n  b2\nend";
    const { editor, done } = featureEditor({ language: "yaml", folding: true, multipleCursors: true, value: source });
    editor.fold(1);
    editor.fold(5);
    const area = editor.textarea;
    equal(area.value, "a:\nmid\nb:\nend");
    // a click, then an Alt+click: the browser moves the caret between the two events
    area.focus();
    area.setSelectionRange(2, 2);
    area.dispatchEvent(new PointerEvent("pointerdown", { button: 0, altKey: true, clientX: 500, clientY: 5, bubbles: true, cancelable: true }));
    area.setSelectionRange(6, 6);
    area.dispatchEvent(new PointerEvent("pointerup", { button: 0, altKey: true, bubbles: true }));
    await frame();
    equal(editor.getCursorCount(), 2);
    equal(area.value, source, "opened");
    key(area, "Delete");
    equal(editor.getValue(), "a:  a1\n  a2\nmidb:\n  b1\n  b2\nend");
    // an edit nobody can cancel (composition): the line break after a folded line goes, with another fold below
    editor.setValue(source);
    editor.fold(1);
    editor.fold(5);
    area.setSelectionRange(3, 3);
    area.dispatchEvent(new InputEvent("beforeinput", { inputType: "deleteContentBackward", bubbles: true, cancelable: false }));
    equal(area.value, "a:\nmid\nb:\nend", "not opened under the browser's feet");
    area.setRangeText("", 2, 3, "end");
    area.dispatchEvent(new InputEvent("input", { inputType: "deleteContentBackward", bubbles: true }));
    equal(editor.getValue(), "a:  a1\n  a2\nmid\nb:\n  b1\n  b2\nend".replace("a:  a1\n  a2\nmid", "a:mid\n  a1\n  a2"));
    done();
});

test("multiple cursors: Ctrl+D, typing, Backspace, paste and one undo", () => {
    const { host, editor, done } = featureEditor({ multipleCursors: true, value: "aa = aa + b\naa" });
    editor.focus();
    editor.setSelection(0, 0);
    chord(editor, "d");
    equal(editor.textarea.selectionEnd, 2, "the first press selects the word");
    chord(editor, "d");
    chord(editor, "d");
    equal(editor.getCursorCount(), 3);
    equal($$(".code-editor-cursor", host).length, 2);
    personEdit(editor, editor.textarea.selectionStart, editor.textarea.selectionEnd, "z");
    equal(editor.getValue(), "z = z + b\nz");
    personEdit(editor, editor.textarea.selectionStart, editor.textarea.selectionEnd, "w");
    equal(editor.getValue(), "zw = zw + b\nzw");
    key(editor.textarea, "Backspace");
    equal(editor.getValue(), "z = z + b\nz");
    const data = new DataTransfer();
    data.setData("text/plain", "1\n2\n3");
    editor.textarea.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    equal(editor.getValue().replace(/[^123]/g, "").length, 3, "one line for each cursor");
    editor.undo();
    equal(editor.getValue(), "z = z + b\nz", "one step");
    equal(editor.getCursorCount(), 1);
    editor.setSelection(0, 0);        // a line below is needed (undo left the caret on the last one)
    chord(editor, "ArrowDown", { altKey: true });
    equal(editor.getCursorCount(), 2);
    key(editor.textarea, "Escape");
    equal(editor.getCursorCount(), 1);
    done();
});

test("multiple cursors: a cursor in something locked stops the whole edit", () => {
    const { editor, done } = featureEditor({ multipleCursors: true, value: "aa aa", readOnlyRanges: [{ text: " aa" }] });
    editor.setSelection(0, 2);
    chord(editor, "d");
    personEdit(editor, editor.textarea.selectionStart, editor.textarea.selectionEnd, "z");
    equal(editor.getValue(), "aa aa");
    done();
});

test("minimap: a picture beside the text, not for screen readers; without the options nothing changes", async () => {
    const { host, editor, done } = featureEditor({ minimap: true });
    await frame();
    const map = $1(".code-minimap", host);
    equal(map.getAttribute("aria-hidden"), "true");
    const canvas = $1("canvas", map);
    assert(canvas.getContext("2d").getImageData(0, 0, canvas.width, 20).data.some(value => value > 0), "something is drawn");
    done();
    const plain = featureEditor({});
    equal($1(".code-minimap", plain.host), null);
    equal($1(".code-editor-cursors", plain.host), null);
    equal($1(".code-line.is-foldable", plain.host), null);
    equal(plain.editor.fold(1), false);
    plain.done();
});

test("code editor: the textarea text starts where the highlighted text does, with any number of lines (it was off from 100 lines)", async () => {
    for (const options of [{}, { folding: true }, { wrap: true }]) {
        for (const lines of [50, 150, 1500]) {
            const { host, editor, done } = featureEditor({ value: Array(lines).fill("abc").join("\n"), ...options });
            await frame();
            const area = editor.textarea;
            const typed = area.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(area).paddingLeft);
            const range = new Range();
            range.selectNodeContents($1(".code-line", host));
            const shown = range.getClientRects()[0].left;
            assert(Math.abs(typed - shown) < 1, `${JSON.stringify(options)} ${lines} lines: ${(typed - shown).toFixed(1)} px apart`);
            done();
        }
    }
});

// ---- ATH-42: a redrawn line knows what stands around it ----

test("code editor: a line that is redrawn is coloured as in a fresh editor, whatever depends on the lines around it", () => {
    const hosts = [document.createElement("div"), document.createElement("div")];
    document.getElementById("wrapper").append(...hosts);
    const drawn = host => $$(".code-line", host).map(line => [...line.childNodes].map(node => `${node.className ?? ""}:${node.textContent}`).join("|")).join("\n");
    const cases = [
        ["js", "a\n/ 2 /", " c", "end", "a division, because of the line before"],
        ["js", "a\n\n/x/.test(s)", ";", "end", "over an empty line"],
        ["js", "a\n/x/", "=", 1, "the line before changes: now a regular expression"],
        ["js", "foo\nx", "(", 4, "the line after changes: now a function name"],
        ["ts", "b = 1;\n/(\n\nlet a;", "/*", 4, "a comment opened above an empty line runs on"],
        ["js", "x\na\n\n(", "b", 3, "a function name whose ( is further down"]
    ];
    for (const [language, value, text, at, what] of cases) {
        const typed = A.createCodeEditor({ element: hosts[0], language, value });
        const position = at === "end" ? value.length : at;
        typed.setSelection(position, position);
        typed.insertText(text);
        const fresh = A.createCodeEditor({ element: hosts[1], language, value: typed.getValue() });
        equal(drawn(hosts[0]), drawn(hosts[1]), what);
        typed.destroy();
        fresh.destroy();
    }
    for (const host of hosts) host.remove();
});

// ---- ATH-38: two older editor bugs ----

test("code editor: typing on the empty last line of an open comment draws it as a fresh editor does", () => {
    const hosts = [document.createElement("div"), document.createElement("div")];
    document.getElementById("wrapper").append(...hosts);
    const drawn = host => $$(".code-line", host).map(line => [...line.childNodes].map(node => `${node.className ?? ""}:${node.textContent}`).join("|")).join("\n");
    for (const [language, opening] of [["js", "/*\n"], ["js", "a\n/* b\n"], ["html", "<script>\n"], ["js", "`\n"]]) {
        const typed = A.createCodeEditor({ element: hosts[0], language, value: opening });
        typed.setSelection(opening.length, opening.length);
        typed.insertText("\" let");
        const fresh = A.createCodeEditor({ element: hosts[1], language, value: `${opening}" let` });
        equal(drawn(hosts[0]), drawn(hosts[1]), `${language} ${JSON.stringify(opening)}`);
        typed.destroy();
        fresh.destroy();
    }
    for (const host of hosts) host.remove();
});

test("code editor: Replace all changes everything that is not locked, and the locks stay where they are", () => {
    const host = document.createElement("div");
    document.getElementById("wrapper").append(host);
    const editor = A.createCodeEditor({ element: host, value: "ab KEEP ab\nab\nfixed ab\nab", readOnlyRanges: [{ text: "KEEP ab" }, { from: 3, to: 3 }] });
    editor.openFind({ replace: true });
    type($1('input[name="find"]', host), "ab");
    type($1('input[name="replace"]', host), "longer");
    $$(".code-find-replace button", host).at(-1).click();
    equal(editor.getValue(), "longer KEEP ab\nlonger\nfixed ab\nlonger");
    const at = editor.getValue().indexOf("KEEP");
    editor.setSelection(at, at + 4);
    editor.insertText("gone");
    equal(editor.getValue(), "longer KEEP ab\nlonger\nfixed ab\nlonger", "still locked after the shift");
    editor.undo();
    equal(editor.getValue(), "ab KEEP ab\nab\nfixed ab\nab", "one undo step");
    editor.setSelection(3, 7);
    editor.insertText("gone");
    equal(editor.getValue(), "ab KEEP ab\nab\nfixed ab\nab", "and locked after undo");
    editor.destroy();
    host.remove();
});

// ---- ATH-10: charts morph on update ----

test("charts: update({ series }) moves from the old shape to the new one; reduced motion, a resize and animate:false do not", async () => {
    const heights = chart => $$(".chart-bar", chart.element).map(bar => Number(bar.getAttribute("height")));
    const make = (extra = {}) => A.generateChart({ parent: "wrapper", type: "bar", labels: ["a", "b"], series: [{ data: [10, 5] }], ...extra });
    let chart = make();
    chart.update({ series: [{ data: [5, 10] }] });
    const final = heights(chart);
    assert(final[0] < final[1], "reduced motion: at once");
    chart.destroy();
    A.setMotion("full");
    try {
        chart = make();
        const first = heights(chart);
        chart.update({ series: [{ data: [5, 10] }] });
        equal(heights(chart).join(), first.join(), "starts where it was");
        await tick(900);
        equal(heights(chart).join(), final.join(), "and ends where it belongs");
        chart.update({ width: 500 });
        const resized = heights(chart);
        await tick(50);
        equal(heights(chart).join(), resized.join(), "a resize is not animated");
        chart.destroy();
        chart = make({ animate: false });
        chart.update({ series: [{ data: [5, 10] }] });
        equal(heights(chart).join(), final.join(), "animate: false");
        chart.destroy();
        const line = A.generateChart({ parent: "wrapper", type: "area", labels: ["a", "b", "c"], series: [{ data: [1, 5, 2] }] });
        const points = () => $1("polyline.chart-line", line.element).getAttribute("points");
        const old = points();
        line.update({ series: [{ data: [5, 1, 4] }] });
        equal(points(), old, "a line starts where it was");
        await tick(900);
        assert(points() !== old, "and moves");
        line.destroy();
    } finally {
        A.setMotion("reduce");
    }
});

// ---- ATH-6: embedded languages, bracket matching, locked text ----

test("code editor: editing inside a script keeps its colours, removing the closing tag takes the rest along, untouched lines stay", () => {
    const host = document.createElement("div");
    document.getElementById("wrapper").append(host);
    const editor = A.createCodeEditor({ element: host, language: "html", value: "<script>\nconst a = 1;\nconst b = 2;\n</script>\n<p>let</p>" });
    const lines = () => $$(".code-line", host);
    const keywords = index => $$(".tok-keyword", lines()[index]).map(node => node.textContent).join();
    equal(keywords(1), "const");
    const kept = lines()[2];
    const at = editor.getValue().indexOf("1");
    editor.setSelection(at, at + 1);
    editor.insertText("7");
    equal(keywords(1), "const", "still JavaScript");
    assert(lines()[2] === kept, "the line below was not drawn again");
    const close = editor.getValue().indexOf("</script>");
    editor.setSelection(close, close + 9);
    editor.insertText("");
    equal(keywords(4), "let", "the paragraph is script now");
    editor.destroy();
    host.remove();
});

test("code editor: brackets in strings and comments do not count", () => {
    if (!("highlights" in CSS)) return;
    const host = document.createElement("div");
    document.getElementById("wrapper").append(host);
    const source = "f(')', /* ) */ 1)";
    const editor = A.createCodeEditor({ element: host, language: "js", value: source });
    editor.focus();
    editor.setSelection(2, 2);
    editor.textarea.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowRight", bubbles: true }));
    document.dispatchEvent(new Event("selectionchange"));
    const found = [...(CSS.highlights.get("athena-code-bracket") ?? [])].map(range => range.toString());
    equal(found.join(""), "()");
    const second = [...CSS.highlights.get("athena-code-bracket")][1];
    const before = new Range();
    before.setStart($1(".code-line", host), 0);
    before.setEnd(second.startContainer, second.startOffset);
    equal(before.toString().length, source.length - 1, "the last one");
    editor.destroy();
    host.remove();
});

test("code editor: a locked text cannot be changed and stays locked while the text around it changes", () => {
    const host = document.createElement("div");
    document.getElementById("wrapper").append(host);
    const editor = A.createCodeEditor({ element: host, language: "js", value: "a = KEEP;\nb", readOnlyRanges: [{ text: "KEEP" }, { text: "absent" }] });
    const put = (from, to, text) => {
        editor.setSelection(from, to);
        editor.insertText(text);
        return editor.getValue();
    };
    equal(put(5, 6, "x"), "a = KEEP;\nb", "inside");
    equal(put(3, 5, ""), "a = KEEP;\nb", "overlapping");
    equal(put(0, 0, "KEEP "), "KEEP a = KEEP;\nb", "typing a copy before it");
    equal(put(0, 4, "gone"), "gone a = KEEP;\nb", "the copy is not locked");
    equal(put(13, 13, "!"), "gone a = KEEP!;\nb", "right after it one may type");
    equal(put(10, 11, "x"), "gone a = KEEP!;\nb", "the original still is");
    assert($1(".code-line.has-locked-text", host), "and the line shows it");
    editor.setReadOnlyRanges([]);
    equal(put(10, 11, "x"), "gone a = KxEP!;\nb");
    editor.destroy();
    host.remove();
});

// ---- ATH-5: swap, placeholder, gallery, drag from outside ----

A.registerWidget("t-gallery", { title: "<b>Gallery note</b>", description: "A <img src=x> description", defaultSize: { w: 3, h: 2 }, render() {} });

test("widgets: a drag shows a placeholder, the widget follows the pointer, and no style attribute is written", async () => {
    const grid = makeGrid({ editable: true, collision: "swap", widgets: [noteAt("a", 0, 0), noteAt("b", 3, 0)] });
    $1("#wg").style.width = "1000px";
    const handle = $1('[data-widget-id="a"] .widget-handle');
    const rect = handle.getBoundingClientRect();
    const stride = (1000 + 12) / 12;
    ptr("pointerdown", handle, rect.x + 2, rect.y + 2);
    ptr("pointermove", handle, rect.x + 2 + 3 * stride, rect.y + 12);
    assert($1("#wg .widget-placeholder"), "a placeholder");
    equal(placeOf(grid, "a").x, 3);
    equal(placeOf(grid, "b").x, 0, "swapped");
    const node = $1('[data-widget-id="a"]');
    equal(node.getAttribute("style"), null);
    assert(Math.abs(node.getBoundingClientRect().top - $1("#wg .widget-placeholder").getBoundingClientRect().top - 10) < 2, "10px under the finger");
    ptr("pointerup", handle, rect.x + 2 + 3 * stride, rect.y + 12);
    equal($1("#wg .widget-placeholder"), null);
    equal(node.getAnimations().length, 0, "nothing holds the offset (reduced motion in the tests)");
    widgetsCleanup(grid);
});

test("widgets: beginDrop previews, cancel restores, drop adds once at the place shown", () => {
    const calls = [];
    const grid = makeGrid({ widgets: [noteAt("a", 0, 0)], onChange: (layout, reason) => calls.push(reason) });
    $1("#wg").style.width = "1000px";
    const box = $1("#wg").getBoundingClientRect();
    let session = grid.beginDrop("t-gallery");
    equal(grid.beginDrop("t-gallery"), null, "one gesture at a time");
    assert(session.move(box.left + 40, box.top + 10), "over the grid");
    equal(placeOf(grid, "a").y, 2, "the widget there makes room");
    session.cancel();
    equal(placeOf(grid, "a").y, 0);
    equal($1("#wg .widget-placeholder"), null);
    session = grid.beginDrop("t-gallery");
    equal(session.move(box.left - 50, box.top), false, "outside");
    equal(session.drop(), null, "a drop outside adds nothing");
    equal(calls.length, 0);
    session = grid.beginDrop("t-gallery");
    session.move(box.left + 700, box.top + 10);
    const id = session.drop();
    equal(grid.getWidgets().length, 2);
    equal(placeOf(grid, id).y, 0);
    assert(placeOf(grid, id).x >= 6, "where the pointer was");
    equal(calls.join(), "add");
    equal(grid.beginDrop("nope"), null);
    widgetsCleanup(grid);
});

test("widgets: a new widget aimed at a locked one does not overlap it", () => {
    const grid = makeGrid({ widgets: [noteAt("a", 0, 0, { locked: true })] });
    const id = grid.addWidget("t-gallery", { x: 0, y: 0 });
    const a = placeOf(grid, "a");
    const b = placeOf(grid, id);
    assert(b.x >= a.x + a.w || b.y >= a.y + a.h, "beside or below");
    widgetsCleanup(grid);
});

test("widgets: the gallery adds by click and by drag, text only, one widget per action", async () => {
    const added = [];
    const grid = makeGrid({ widgets: [] });
    $1("#wg").style.width = "1000px";
    const host = document.createElement("div");
    document.getElementById("wrapper").append(host);
    const gallery = A.createWidgetGallery({ element: host, grid, types: ["t-gallery", "nope"], onAdd: id => added.push(id) });
    equal($$("button", host).length, 1, "unknown types are left out");
    const button = $1("button", host);
    equal($1("b, img", host), null, "titles are text");
    assert(button.getBoundingClientRect().height >= 44, "a finger target");
    assert($1(".widget-gallery-grip", host).getBoundingClientRect().width >= 44);
    button.click();
    await tick();
    equal(grid.getWidgets().length, 1);
    const box = $1("#wg").getBoundingClientRect();
    const from = button.getBoundingClientRect();
    ptr("pointerdown", button, from.x + 60, from.y + 10);
    ptr("pointermove", document.body, box.left + 700, box.top + 10);
    assert($1("#wg .widget-placeholder"), "the grid shows where it goes");
    ptr("pointerup", document.body, box.left + 700, box.top + 10);
    button.click();      // the click a browser sends after a drag on the same button
    await tick();
    equal(grid.getWidgets().length, 2);
    equal(added.length, 2);
    ptr("pointerdown", button, from.x + 60, from.y + 10);
    ptr("pointermove", document.body, box.left + 100, box.top + 10);
    press(document.body, "Escape");
    equal($1("#wg .widget-placeholder"), null, "Escape cancels");
    ptr("pointerup", document.body, box.left + 100, box.top + 10);
    equal(grid.getWidgets().length, 2);
    gallery.destroy();
    host.remove();
    widgetsCleanup(grid);
});

// ---- 2.7.0: what the migration of Heimdall showed ----

test("field: hideLabel keeps the label for screen readers and the browser, and hides it visually", () => {
    const select = A.generateField({ parent: "wrapper", type: "select", name: "org-h", label: "Organization", hideLabel: true, options: ["a", "b"] });
    const label = $1("label.field-label", select.element);
    assert(label, "the label is still there");
    assert(label.classList.contains("athena-visually-hidden"), "and hidden by the class of the library");
    equal(label.control, $1("select", select.element), "it still names the select");
    assert(label.getBoundingClientRect().width <= 1, "it takes no room");
    const shown = A.generateField({ parent: "wrapper", type: "select", name: "org-s", label: "Organization", options: ["a"] });
    assert(!$1("label.field-label", shown.element).classList.contains("athena-visually-hidden"), "without the option it is shown as before");
    const toggle = A.generateField({ parent: "wrapper", type: "switch", name: "sw", label: "Refresh", hideLabel: true });
    assert($1(".switch-track", toggle.element), "a switch keeps its track");
    assert($1(".field-label-text", toggle.element).classList.contains("athena-visually-hidden"), "and loses only its words");
    const group = A.generateField({ parent: "wrapper", type: "radio", name: "rg", label: "Mode", hideLabel: true, options: ["a", "b"] });
    assert($1("legend", group.element).classList.contains("athena-visually-hidden"), "the legend of a group is hidden too");
    equal($$("input[type=radio]", group.element).length, 2);
    for (const field of [select, shown, toggle, group]) field.destroy();
});

test("charts: a legend gets room under the time labels, whatever margin was asked for", () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="lg"></div>');
    const start = 1700000000000;
    const times = [0, 1, 2, 3].map(i => start + i * 60000);
    const make = options => A.generateChart({ parent: "lg", type: "line", times, height: 240, series: [{ name: "a", data: [1, 2, 3, 4] }, { name: "b", data: [2, 3, 4, 5] }], ...options });
    const small = make({ margin: { bottom: 28 } });
    const ticks = $$("text.chart-tick", small).filter(tick => tick.getAttribute("text-anchor") === "middle");
    const legends = $$("text.chart-legend", small);
    assert(ticks.length && legends.length, "time labels and a legend are drawn");
    const tickBottom = Math.max(...ticks.map(tick => tick.getBoundingClientRect().bottom));
    const legendTop = Math.min(...legends.map(legend => legend.getBoundingClientRect().top));
    assert(tickBottom <= legendTop + 0.5, "the time labels end above the legend: " + tickBottom + " > " + legendTop);
    equal(Number($1(".chart-hit", small).getAttribute("height")), 240 - 40 - 48, "the margin was raised to 48");
    small.destroy();
    const noLegend = make({ margin: { bottom: 24 }, legend: false });
    equal(Number($1(".chart-hit", noLegend).getAttribute("height")), 240 - 40 - 24, "without a legend the small margin stays as it was asked for");
    noLegend.destroy();
    $1("#lg")?.remove();
});

test("page header: a long description does not push the actions to a row of their own, and a button stands on the line of a labelled field", () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="ph"></div>');
    $1("#ph").style.width = "1000px";
    const action = document.createElement("button");
    action.textContent = "Add";
    const header = A.generatePageHeader({ parent: "ph", title: "Zones", description: "A long sentence about this page. ".repeat(20), actions: [action] });
    const title = $1(".page-title", header.element).getBoundingClientRect();
    const actions = header.actions.getBoundingClientRect();
    assert(actions.top < title.bottom, "the actions are on the row of the title: " + actions.top + " / " + title.bottom);
    assert(getComputedStyle($1(".page-description", header.element)).maxWidth !== "none", "the description has a line length");
    assert(["flex-end", "flow-end", "end"].includes(getComputedStyle(header.actions).alignItems), "the actions stand on the bottom line of their row (" + getComputedStyle(header.actions).alignItems + ")");
    header.destroy();
    $1("#ph")?.remove();
});

test("theme picker: previewModes both shows the light and the dark picture of every theme, current shows one", () => {
    const manager = A.createThemeManager({ themes: [{ id: "ocean", name: "Ocean" }, { id: "forest", name: "Forest" }], storageKey: "athena.test.picker-both" });
    const both = A.generateThemePicker({ parent: "wrapper", manager, previewModes: "both" });
    const previews = $$(".theme-preview-both", both.element);
    equal(previews.length, 2, "one picture per theme");
    for (const [index, preview] of previews.entries()) {
        const halves = $$(".theme-preview-half", preview);
        equal(halves.map(half => half.dataset.mode).join(), "light,dark", "a light and a dark half");
        equal(halves[0].dataset.theme, ["ocean", "forest"][index], "each in the colours of its own theme");
    }
    manager.setMode("dark");
    equal($$(".theme-preview-half", both.element).map(half => half.dataset.mode).join(), "light,dark,light,dark", "the halves do not follow the mode in use: they show both");
    const current = A.generateThemePicker({ parent: "wrapper", manager });
    equal($$(".theme-preview-both", current.element).length, 0, "by default there is one picture, as before");
    equal($$(".theme-preview", current.element).every(preview => preview.dataset.mode === "dark"), true, "in the mode in use");
    both.destroy();
    current.destroy();
    manager.destroy();
    document.documentElement.removeAttribute("data-mode");           // the manager put them on the page: the next test starts clean
    document.documentElement.removeAttribute("data-theme");
    localStorage.removeItem("athena.test.picker-both");
});

A.registerWidget("t-measure", {
    title: "Measure", defaultSize: { w: 4, h: 2 },
    render(context) {
        widgetLog.sizes.push({ ...context.size, content: { ...context.contentSize } });
        return { destroy() {} };
    },
    resize(context, size) { widgetLog.resized.push({ size: { ...size }, content: { ...context.contentSize }, now: { ...context.size } }); }
});
widgetLog.sizes = [];
widgetLog.resized = [];

test("widgets: contentSize is the room inside the padding, and a resize is told the size the widget has now", async () => {
    widgetLog.sizes.length = 0;
    widgetLog.resized.length = 0;
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="wg"></div>');
    $1("#wg").style.width = "900px";
    const grid = A.createWidgetGrid({ element: "wg", rowHeight: 80, gap: 12, widgets: [{ type: "t-measure", id: "m", x: 0, y: 0 }] });
    await waitUntil(() => widgetLog.sizes.length === 1, "the widget rendered");
    const first = widgetLog.sizes[0];
    const padding = Number.parseFloat(getComputedStyle($1('[data-widget-id="m"] .widget-body')).paddingLeft);
    assert(padding > 0, "the body has a padding in the default theme");
    equal(first.content.width, first.width - 2 * padding, "the content is the box less the padding on both sides");
    assert(first.content.height > 0 && first.content.height < first.height, "and the height too");
    $1("#wg").style.width = "500px";
    await waitUntil(() => widgetLog.resized.length >= 1, "the resize callback");
    const last = widgetLog.resized.at(-1);
    assert(last.size.width < first.width, "the size it was told is the new, smaller one: " + last.size.width + " < " + first.width);
    equal(last.content.width, last.size.width - 2 * padding, "and the content size follows it");
    widgetsCleanup(grid);
});

test("widgets: addWidgetWithSettings is one step: saved, it is added once; dismissed, nothing happened", async () => {
    const calls = [];
    const grid = makeGrid({ widgets: [noteAt("a", 0, 0)], onChange: (layout, reason) => calls.push(reason) });
    await tick();
    equal(grid.getWidgets().length, 1);
    // dismissed
    let pending = grid.addWidgetWithSettings("t-note");
    await waitUntil(() => $1("dialog.dialog[open]"), "the settings of the new widget");
    equal(grid.getWidgets().length, 2, "the widget is in the grid while the person decides");
    escape($1("dialog.dialog[open]"));
    equal(await pending, null, "dismissed: no id");
    equal(grid.getWidgets().length, 1, "and the widget is gone");
    equal(calls.length, 0, "onChange was never called");
    equal(grid.canUndo(), false, "and there is nothing to undo");
    // saved
    pending = grid.addWidgetWithSettings("t-note", { title: "New" });
    await waitUntil(() => $1("dialog.dialog[open]"), "the settings again");
    type($1("dialog.dialog[open] [name=text]"), "typed");
    $1("dialog.dialog[open] form").requestSubmit();
    const id = await pending;
    assert(typeof id === "string" && grid.getWidgets().includes(id), "saved: the id of the new widget");
    equal(grid.getWidget(id).config.text, "typed", "with what was typed");
    equal(calls.join(), "add", "one call of onChange, with the reason add");
    equal(grid.canUndo(), true, "one step to undo");
    grid.undo();
    equal(grid.getWidgets().length, 1, "and one undo takes the whole widget away");
    widgetsCleanup(grid);
});

test("widgets: changeDelay turns the steps of a drag into one call of onChange, flush() and destroy() deliver it at once", async () => {
    const calls = [];
    const grid = makeGrid({ changeDelay: 60, widgets: [noteAt("a", 0, 0)], onChange: (layout, reason) => calls.push([reason, layout.widgets.length]) });
    await tick();
    grid.addWidget("t-note");
    grid.addWidget("t-note");
    grid.removeWidget(grid.getWidgets().at(-1));
    equal(calls.length, 0, "nothing is reported while the changes come");
    await tick(150);
    equal(JSON.stringify(calls), '[["remove",2]]', "one call after the last, with its reason and the layout as it is then");
    grid.addWidget("t-note");
    grid.flush();
    equal(calls.length, 2, "flush() reports a waiting change now");
    grid.flush();
    equal(calls.length, 2, "and only when there is one");
    grid.addWidget("t-note");
    grid.destroy();
    equal(calls.length, 3, "destroy() does not lose a change that waits");
    $1("#wg")?.remove();
    const immediate = makeGrid({ widgets: [noteAt("a", 0, 0)], onChange: (layout, reason) => calls.push([reason]) });
    const before = calls.length;
    immediate.addWidget("t-note");
    equal(calls.length, before + 1, "without the option every change is reported at once, as before");
    widgetsCleanup(immediate);
});

test("widgets: getLayout({ breakpoint }) gives the place of every widget in that breakpoint as flat numbers", async () => {
    const grid = makeGrid({ widgets: [noteAt("a", 2, 0, { w: 3, h: 2 })] });      // (a widget that is put lower than there is something above it falls upwards)
    await tick();
    const plain = grid.getLayout().widgets[0];
    assert(!("x" in plain), "without the option the layout is as before");
    const flat = grid.getLayout({ breakpoint: "default" }).widgets[0];
    equal([flat.x, flat.y, flat.w, flat.h].join(), "2,0,3,2");
    equal(JSON.stringify(flat.layouts.default), JSON.stringify({ x: 2, y: 0, w: 3, h: 2 }), "next to the layouts of every breakpoint");
    equal("x" in grid.getLayout({ breakpoint: "nowhere" }).widgets[0], false, "a breakpoint that does not exist adds nothing");
    widgetsCleanup(grid);
});

test("widgets: places are classes (no style attribute), widgets render when visible, the registry decides what can be added", async () => {
    widgetLog.rendered.length = 0;
    widgetLog.destroyed.length = 0;
    const grid = makeGrid({ widgets: [noteAt("a", 0, 0), noteAt("b", 3, 0, { title: "Second", config: { text: "two" } })] });
    await waitUntil(() => widgetLog.rendered.length === 2, "both widgets rendered");
    equal($$("#wg [style]").length + ($1("#wg").hasAttribute("style") ? 1 : 0), 0, "no style attribute anywhere");
    const a = $1('[data-widget-id="a"]');
    const b = $1('[data-widget-id="b"]');
    equal(getComputedStyle(a).gridColumnStart, "1");
    equal(getComputedStyle(b).gridColumnStart, "4");
    equal(getComputedStyle(a).gridColumnEnd, "span 3");
    equal(getComputedStyle(a).gridRowEnd, "span 2");
    const container = $1("#wg").getBoundingClientRect();
    assert(Math.abs(a.getBoundingClientRect().width - (container.width - 132) / 12 * 3 - 24) < 2, "a is three columns wide: " + a.getBoundingClientRect().width);
    equal(a.getBoundingClientRect().height, 80 * 2 + 12, "two rows high");
    equal($1(".widget-title", b).textContent, "Second");
    equal($1(".note-text", b).textContent, "two");
    equal($1(".note-text", a).textContent, "hello", "the default config");
    equal(grid.getBreakpoint(), "default");
    let failure = "";
    try { grid.addWidget("nobody"); } catch (error) { failure = error.message; }
    assert(failure.includes("not registered"), "an unknown type is refused: " + failure);
    assert(A.getWidgetTypes().includes("t-note"));
    widgetsCleanup(grid);
    equal(widgetLog.destroyed.sort().join(), "a,b", "destroy cleans up every widget");
});

test("widgets: the keyboard picks up, moves, resizes, drops and cancels; the position is announced; undo and redo", async () => {
    const changes = [];
    const grid = makeGrid({ editable: true, widgets: [noteAt("a", 0, 0), noteAt("b", 3, 0)], onChange: (layout, reason) => changes.push(reason) });
    changes.length = 0;
    await tick(50);
    const live = $1("#wg").nextElementSibling;
    equal(live.getAttribute("role"), "status");
    const handle = $1('[data-widget-id="a"] .widget-handle');
    handle.focus();
    press(handle, " ");
    equal(handle.getAttribute("aria-pressed"), "true");
    assert(live.textContent.includes("picked up"), "announced: " + live.textContent);
    press(handle, "ArrowRight");
    equal(placeOf(grid, "a").x, 1);
    equal(placeOf(grid, "b").y, 2, "b is pushed down, out of the way");
    assert(/Column 2, row 1, 3 wide, 2 high/.test(live.textContent), "the position is read out: " + live.textContent);
    press(handle, "Enter");
    assert(!handle.hasAttribute("aria-pressed"), "dropped");
    equal(changes.join(), "move");
    // undo / redo
    equal(grid.canUndo(), true);
    grid.undo();
    equal(placeOf(grid, "a").x, 0);
    equal(placeOf(grid, "b").y, 0);
    equal(grid.canRedo(), true);
    grid.redo();
    equal(placeOf(grid, "a").x, 1);
    // cancel
    press(handle, " ");
    press(handle, "ArrowRight");
    press(handle, "ArrowRight");
    equal(placeOf(grid, "a").x, 3);
    press(handle, "Escape");
    equal(placeOf(grid, "a").x, 1, "Escape puts it back");
    equal(changes.filter(reason => reason === "move").length, 1, "a cancelled move is not a change");
    // resize: Shift + arrows, within the limits of the type (2..6 wide)
    press(handle, " ");
    for (let i = 0; i < 6; i++) press(handle, "ArrowRight", { shiftKey: true });
    equal(placeOf(grid, "a").w, 6, "at most 6 wide");
    for (let i = 0; i < 6; i++) press(handle, "ArrowLeft", { shiftKey: true });
    equal(placeOf(grid, "a").w, 2, "at least 2 wide");
    press(handle, "Enter");
    assert(changes.includes("resize"), "the drop of a resize says resize: " + changes);
    widgetsCleanup(grid);
});

test("widgets: a locked widget does not move and is not pushed; a move that would land on it is refused", async () => {
    const grid = makeGrid({ editable: true, widgets: [noteAt("a", 0, 0, { locked: true }), noteAt("b", 3, 0)] });
    await tick(50);
    const live = $1("#wg").nextElementSibling;
    const handleA = $1('[data-widget-id="a"] .widget-handle');
    press(handleA, " ");
    assert(!handleA.hasAttribute("aria-pressed"), "a locked widget cannot be picked up");
    const handleB = $1('[data-widget-id="b"] .widget-handle');
    handleB.focus();
    press(handleB, " ");
    press(handleB, "ArrowLeft");
    equal(placeOf(grid, "b").x, 3, "b cannot go onto the locked widget");
    assert(live.textContent.includes("Not possible"), "announced: " + live.textContent);
    press(handleB, "Escape");
    equal(getComputedStyle($1('[data-widget-id="a"] .widget-handle')).display, "none", "no handle on a locked widget");
    grid.lockWidget("a", false);
    assert(getComputedStyle($1('[data-widget-id="a"] .widget-handle')).display !== "none", "the handle is back when it is unlocked");
    widgetsCleanup(grid);
});

test("widgets: the pointer moves by the handle and resizes by the edges, snapping to cells", async () => {
    const changes = [];
    const grid = makeGrid({ editable: true, widgets: [noteAt("a", 0, 0), noteAt("c", 9, 0)], onChange: (layout, reason) => changes.push(reason) });
    changes.length = 0;
    await tick(50);
    const { x: stepX, y: stepY } = strides();
    const handle = $1('[data-widget-id="a"] .widget-handle');
    const start = handle.getBoundingClientRect();
    ptr("pointerdown", handle, start.left + 5, start.top + 5);
    assert($1('[data-widget-id="a"]').classList.contains("is-dragging"), "is dragging");
    ptr("pointermove", handle, start.left + 5 + stepX * 2.2, start.top + 5 + stepY * 1.1);
    equal(placeOf(grid, "a").x, 2, "two columns to the right (snapped)");
    ptr("pointermove", handle, start.left + 5 + stepX * 30, start.top + 5);
    equal(placeOf(grid, "a").x, 9, "stops at the right edge: 12 columns - 3 wide");
    ptr("pointerup", handle, start.left, start.top);
    assert(!$1('[data-widget-id="a"]').classList.contains("is-dragging"));
    equal(changes.join(), "move");
    equal($$("#wg [style]").length, 0, "the drag wrote no style attribute");
    // resize by the south-east corner
    const corner = $1('[data-widget-id="a"] .widget-resize-se');
    const at = corner.getBoundingClientRect();
    ptr("pointerdown", corner, at.left + 3, at.top + 3);
    ptr("pointermove", corner, at.left + 3 + stepX, at.top + 3 + stepY);
    ptr("pointerup", corner, at.left + 3, at.top + 3);
    equal(placeOf(grid, "a").w, 4);
    equal(placeOf(grid, "a").h, 3);
    // the west edge: grows to the left, the right edge stays
    const west = $1('[data-widget-id="a"] .widget-resize-w');
    const edge = west.getBoundingClientRect();
    const right = placeOf(grid, "a").x + placeOf(grid, "a").w;
    ptr("pointerdown", west, edge.left + 2, edge.top + 20);
    ptr("pointermove", west, edge.left + 2 - stepX, edge.top + 20);
    ptr("pointerup", west, edge.left + 2 - stepX, edge.top + 20);
    equal(placeOf(grid, "a").w, 5);
    equal(placeOf(grid, "a").x + placeOf(grid, "a").w, right, "the right edge did not move");
    equal(changes.join(), "move,resize,resize");
    // not editable: nothing happens
    grid.setEditable(false);
    const before = JSON.stringify(grid.getLayout());
    const h2 = $1('[data-widget-id="a"] .widget-handle');
    ptr("pointerdown", h2, 10, 10);
    ptr("pointermove", h2, 10 + stepX * 3, 10);
    ptr("pointerup", h2, 10, 10);
    equal(JSON.stringify(grid.getLayout()), before, "not editable: no move");
    widgetsCleanup(grid);
});

test("widgets: settings dialog, duplicate and remove from the buttons of the edit mode", async () => {
    const changes = [];
    const grid = makeGrid({ editable: true, widgets: [noteAt("a", 0, 0)], onChange: (layout, reason) => changes.push(reason) });
    changes.length = 0;
    await waitUntil(() => $1('[data-widget-id="a"] .note-text'), "rendered");
    $1('[data-widget-id="a"] .widget-action[data-action="settings"]').click();
    await waitUntil(() => $1('dialog.dialog[open] input[name="widgetTitle"]'), "the settings dialog is open");
    const title = $1('dialog.dialog[open] input[name="widgetTitle"]');
    const text = $1('dialog.dialog[open] input[name="text"]');
    equal(title.value, "Note");
    equal(text.value, "hello");
    title.value = "Renamed";
    text.value = "changed";
    $1("dialog.dialog[open] form").requestSubmit();
    await waitUntil(() => $1('[data-widget-id="a"] .widget-title').textContent === "Renamed" && $1('[data-widget-id="a"] .note-text').textContent === "changed", "title and text changed");
    assert(widgetLog.updated.includes("a"), "the widget got update(), not a new render");
    assert(changes.includes("settings"), "reported: " + changes);
    $1('[data-widget-id="a"] .widget-action[data-action="duplicate"]').click();
    equal(grid.getWidgets().length, 2);
    const copy = grid.getLayout().widgets.find(widget => widget.id !== "a");
    equal(copy.title, "Renamed (copy)");
    equal(copy.config.text, "changed");
    const one = placeOf(grid, "a");
    const two = copy.layouts.default;
    assert(two.y >= one.y + one.h || two.x >= one.x + one.w, "the copy does not overlap the original");
    $1(`[data-widget-id="${copy.id}"] .widget-action[data-action="remove"]`).click();
    equal(grid.getWidgets().join(), "a");
    assert(changes.includes("duplicate") || changes.includes("add"), "the copy was reported");
    assert(changes.includes("remove"));
    widgetsCleanup(grid);
});

test("widgets: layouts are plain versioned JSON; a hostile layout is cleaned, unknown types are placeholders", async () => {
    const grid = makeGrid({ widgets: [noteAt("a", 0, 0)] });
    const saved = grid.getLayout();
    equal(saved.version, 1);
    equal(JSON.parse(JSON.stringify(saved)).widgets[0].type, "t-note", "plain JSON");
    const hostile = {
        version: 1,
        widgets: [
            { id: "x1", type: "t-note", title: "<img src=x onerror=alert(1)>", config: JSON.parse('{"text":"ok","__proto__":{"polluted":"yes"}}'), layouts: { default: { x: 0, y: 0, w: 3, h: 2 } } },
            { id: "x1", type: "t-note", layouts: { default: { x: 0, y: 0, w: 3, h: 2 } } },
            { type: "ghost", title: "Ghost", config: { keep: 1 }, layouts: { default: { x: 6, y: 0, w: 3, h: 2 } } },
            { type: "<script>", layouts: {} },
            "text", null,
            { type: "t-note", layouts: { default: { x: "a", y: 0, w: 1, h: 1 } } }
        ]
    };
    const warn = console.warn;
    console.warn = () => {};
    let result;
    try { result = grid.setLayout(hostile); } finally { console.warn = warn; }
    equal(result.loaded, 4);
    equal(result.skipped.length, 3);
    equal(({}).polluted, undefined, "no prototype pollution");
    const widgets = grid.getLayout().widgets;
    equal(new Set(widgets.map(widget => widget.id)).size, 4, "ids are unique");
    const places = widgets.map(widget => ({ id: widget.id, ...widget.layouts.default }));
    for (const one of places) for (const other of places) assert(!A.collides(one, other), "no overlap between " + one.id + " and " + other.id);
    await waitUntil(() => $$("#wg .widget-note").length === 1, "the ghost is a placeholder");
    assert($1("#wg .widget-note").textContent.includes('"ghost"'), $1("#wg .widget-note").textContent);
    equal(widgets.find(widget => widget.type === "ghost").config.keep, 1, "the data of an unknown type is kept");
    equal($$("#wg img").length, 0, "a title is text, not markup");
    assert($$("#wg .widget-title").some(node => node.textContent.includes("<img")), "it is shown as the text it is");
    let failure = "";
    try { grid.setLayout({ version: 2, widgets: [] }); } catch (error) { failure = error.message; }
    assert(failure.includes("version"), "an unknown version is refused: " + failure);
    grid.setLayout(saved);
    equal(grid.getWidgets().join(), "a", "the saved layout loads again");
    equal(grid.canUndo(), false, "loading starts a new history");
    widgetsCleanup(grid);
});

test("widgets: breakpoints give every width a layout; widgets below the fold render only when they are seen", async () => {
    widgetLog.rendered.length = 0;
    const narrow = makeGrid({ breakpoints: { wide: { minWidth: 100000, columns: 12 }, narrow: { minWidth: 0, columns: 4 } }, widgets: [noteAt("a", 0, 0), noteAt("b", 3, 0), noteAt("c", 6, 0)] });
    equal(narrow.getBreakpoint(), "narrow");
    const places = narrow.getLayout().widgets.map(widget => ({ id: widget.id, ...widget.layouts.narrow }));
    for (const one of places) {
        assert(one.x >= 0 && one.x + one.w <= 4, "inside four columns: " + JSON.stringify(one));
        for (const other of places) assert(!A.collides(one, other), "no overlap");
    }
    equal(getComputedStyle($1("#wg")).gridTemplateColumns.split(" ").length, 4, "four columns");
    widgetsCleanup(narrow);

    widgetLog.rendered.length = 0;
    const far = makeGrid({ compact: false, widgets: [noteAt("near", 0, 0), noteAt("far", 0, 40)] });
    await waitUntil(() => widgetLog.rendered.includes("near"), "the visible one is rendered");
    await tick(150);
    assert(!widgetLog.rendered.includes("far"), "the one far below is not rendered yet");
    $1('[data-widget-id="far"]').scrollIntoView();
    await waitUntil(() => widgetLog.rendered.includes("far"), "rendered when scrolled into view");
    window.scrollTo(0, 0);
    widgetsCleanup(far);
});

test("widgets: the grid maths is exported with the grid", () => {
    const items = [{ id: "a", x: 0, y: 0, w: 2, h: 2 }, { id: "b", x: 2, y: 0, w: 2, h: 2 }];
    equal(A.collides(items[0], items[1]), false);
    const moved = A.placeItem(items, "a", { x: 1 }, 4);
    equal(moved.find(item => item.id === "b").y, 2, "the one in the way is pushed down");
    equal(items[0].x, 0, "the argument is not changed");
    equal(JSON.stringify(A.findFreeSpot(items, 2, 2, 4)), JSON.stringify({ x: 0, y: 2 }));
});

test("json tree: details, types, copy value / path, expand all and the limits", async () => {
    const { generateJsonTree, MAX_CHILDREN, MAX_DEPTH, MAX_TEXT } = await import("../../../src/json-tree.js");
    const written = [];
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => written.push(text) }, configurable: true });
    const tree = generateJsonTree({ level: 50, msg: "upstream timeout", ok: false, none: null, req: { id: "abc", deep: { x: 1 } }, list: [1, "two"] }, { parent: "wrapper" });
    assert(tree.element.classList.contains("athena-json-tree"), "the root has a prefixed class");
    equal($$("details", tree.element).length, 4, "root, req, deep and list are expandable");
    equal($$(".athena-jt-val", tree.element).map(node => `${node.className.replace("athena-jt-val athena-jt-", "")}=${node.textContent}`).join("\n"),
        ["number=50", 'string="upstream timeout"', "boolean=false", "null=null", 'string="abc"', "number=1", "number=1", 'string="two"'].join("\n"), "types by shape and class");
    equal(JSON.stringify($$("details", tree.element).map(node => node.open)), JSON.stringify([true, true, false, true]), "two levels open");
    assert(tree.element.textContent.includes("{6}") && tree.element.textContent.includes("[2]"), "entry counts");
    const [expand, collapse] = $$(".athena-jt-bar button", tree.element);
    expand.click();
    assert($$("details", tree.element).every(node => node.open), "expand all");
    collapse.click();
    assert($$("details", tree.element).every(node => !node.open), "collapse all");
    const row = $$(".athena-jt-row", tree.element).find(node => node.textContent.includes('"abc"'));
    $1('[aria-label="Copy the value"]', row).click();
    $1('[aria-label^="Copy the path"]', row).click();
    const nested = $$(".athena-jt-row", tree.element).find(node => node.querySelector(".athena-jt-key")?.textContent === "0");
    $1('[aria-label^="Copy the path"]', nested).click();
    await tick(10);
    equal(JSON.stringify(written), JSON.stringify(["abc", "req.id", "list[0]"]), "copy value and copy path");
    equal(tree.element.querySelectorAll("[style]").length, 0, "no inline styles under the strict CSP");
    tree.destroy();
    assert(!$1(".athena-json-tree", document.getElementById("wrapper")), "destroy removes the tree");

    let deepValue = { end: true };
    for (let i = 0; i < MAX_DEPTH + 5; i++) deepValue = { n: deepValue };
    const deep = generateJsonTree(deepValue, { open: 100 });
    assert(deep.element.textContent.includes("Too deep to show here"), "depth limit");
    deep.destroy();

    const many = generateJsonTree(Object.fromEntries(Array.from({ length: MAX_CHILDREN + 50 }, (_, i) => [`k${i}`, i])));
    equal($$(".athena-jt-row", many.element).length, MAX_CHILDREN, "children limit");
    assert(many.element.textContent.includes("50 more"), "the rest is counted");
    many.destroy();

    const longValue = { s: "x".repeat(MAX_TEXT + 500) };
    const long = generateJsonTree(longValue);
    assert(long.element.textContent.includes("500 more characters"), "text limit");
    const copyLong = $1('[aria-label="Copy the value"]', $1(".athena-jt-row", long.element));
    copyLong.click();
    await tick(10);
    equal(written.at(-1), "x".repeat(MAX_TEXT + 500), "copy gets the whole string");
    long.destroy();

    const bad = '<img src=x onerror="window.__pwned=1">';
    const hostile = generateJsonTree({ [bad]: bad, __proto__: { polluted: 1 } }, { open: 9 });
    equal(hostile.element.querySelectorAll("img, script, iframe, a").length, 0, "no elements from the data");
    assert(hostile.element.textContent.includes(bad), "hostile text stays text");
    equal(window.__pwned, undefined, "no handler ran");
    equal({}.polluted, undefined, "no prototype pollution");
    hostile.destroy();
});

test("json tree: update keeps the defaults, depth is capped and the node budget holds", async () => {
    const { generateJsonTree, MAX_CHILDREN, MAX_DEPTH, MAX_NODES } = await import("../../../src/json-tree.js");
    const data = Array.from({ length: 1000 }, (_, index) => index);
    const tree = generateJsonTree(data, { open: 0, maxChildren: 50, maxDepth: 4 });
    const count = () => $$(".athena-jt-row, details", tree.element).length;
    equal(count(), 51, "root plus 50 children");
    assert($$("details", tree.element).every(node => !node.open), "open: 0");
    tree.update(data);
    equal(count(), 51, "update keeps maxChildren and does not grow to 6001 nodes");
    assert($$("details", tree.element).every(node => !node.open), "update keeps open: 0");
    tree.update(data, { maxChildren: 10 });
    equal(count(), 11, "options passed to update override the original ones");
    tree.destroy();

    let deep = { end: true };
    for (let i = 0; i < MAX_DEPTH + 5; i++) deep = { n: deep };
    const capped = generateJsonTree(deep, { maxDepth: 1000, open: 1000 });
    assert($$("details", capped.element).length <= MAX_DEPTH + 1, "maxDepth cannot exceed MAX_DEPTH");
    assert(capped.element.textContent.includes("Too deep"), "the depth note");
    capped.destroy();

    const big = {};
    for (let i = 0; i < 200; i++) {
        big[`a${i}`] = {};
        for (let j = 0; j < 200; j++) big[`a${i}`][`b${j}`] = { x: 1, y: 2, z: 3 };
    }
    const budget = generateJsonTree(big, { open: 1000, maxChildren: MAX_CHILDREN });
    const nodes = $$(".athena-jt-row, details", budget.element).length;
    assert(nodes <= MAX_NODES, `the global budget holds: ${nodes}`);
    assert(budget.element.textContent.includes("node limit"), "the node-limit note");
    budget.destroy();
});

test("json tree: term marks text without changing it or parsing markup", async () => {
    const { generateJsonTree, findTerm, markedText, MAX_TEXT } = await import("../../../src/json-tree.js");
    equal(JSON.stringify(findTerm("upstream Timeout here", "timeout")), JSON.stringify([[9, 16]]), "case-insensitive positions");
    equal(JSON.stringify(findTerm("a.b a.b", "a.b")), JSON.stringify([[0, 3], [4, 7]]), "regex characters are literal");
    equal(markedText("a.b a.b", "a.b").textContent, "a.b a.b", "marked text keeps its content");
    const tree = generateJsonTree({ msg: "upstream Timeout here", bad: '<img src=x onerror="window.__pwned=1">' }, { term: "timeout" });
    const marks = $$("mark.athena-jt-hit", tree.element);
    equal(marks.length, 1, "one mark");
    equal(marks[0].textContent, "Timeout", "the original case is kept");
    assert(tree.element.textContent.includes("upstream Timeout here"), "text content is unchanged");
    const hostile = $$(".athena-jt-val", tree.element).find(node => node.textContent.includes("<img"));
    equal(hostile.querySelectorAll("*").length, 0, "hostile text stays text");
    equal(window.__pwned, undefined, "no handler ran");
    tree.destroy();
    const other = generateJsonTree({ n: 123, ok: true, none: null, msg: "123" }, { term: "123" });
    equal($$("mark.athena-jt-hit", other.element).length, 1, "only the string value is marked");
    other.destroy();
    const long = generateJsonTree({ s: `timeout ${"x".repeat(MAX_TEXT)}` }, { term: "timeout", maxText: 100 });
    assert($1("mark.athena-jt-hit", long.element), "a hit inside a truncated string is marked");
    assert(long.element.textContent.includes("more characters"), "the rest is still counted");
    long.destroy();
});
