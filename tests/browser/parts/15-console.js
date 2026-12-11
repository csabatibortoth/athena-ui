// Browser tests: ATH-94, the console parts (window, eyebrow, kicker, tag, status line, check list, backdrop, headline word) and the board column tone.
// Loaded by ../suite.js, run by `npm run test:browser`.
import { test, assert, equal, $1, $$, A } from "../harness.js";

const C = await import("../../../src/components.js");
const HOSTILE = '<img src="x" onerror="window.__pwned=1"><b>bold</b>';
const THEMES = [undefined, "athena", "contrast"];   // the default tokens and the named themes of appearance.css
const MODES = ["light", "dark"];

const luminanceOf = css => {
    const [r, g, b] = (css.match(/[\d.]+/g) ?? [0, 0, 0]).slice(0, 3).map(Number).map(v => v / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrastOf = (a, b) => { const [hi, lo] = [luminanceOf(a), luminanceOf(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
// the colour a token has now, as rgb() (a probe element, set through the CSSOM: the page's policy forbids style attributes)
const tokenColour = token => {
    const probe = document.createElement("span");
    probe.style.color = `var(${token})`;
    document.getElementById("wrapper").append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
};
const inAppearance = async (theme, mode, fn) => {
    const root = document.documentElement;
    const before = { theme: root.dataset.theme, mode: root.dataset.mode };
    if (theme) root.dataset.theme = theme; else delete root.dataset.theme;
    root.dataset.mode = mode;
    try { await fn(); } finally {
        for (const name of ["theme", "mode"]) { if (before[name] === undefined) delete root.dataset[name]; else root.dataset[name] = before[name]; }
    }
};
const box = width => {
    const node = document.createElement("div");
    node.className = "athena-test-box";
    document.getElementById("wrapper").append(node);
    node.style.width = `${width}px`;
    return node;
};

test("window: a group named by its title, a note, dots, a body and a foot; text stays text (ATH-94)", () => {
    const win = C.generateWindow({ parent: "wrapper", title: "src/theme.css", note: "preview", content: "Hello", foot: "ok" });
    const element = win.element;
    equal(element.getAttribute("role"), "group");
    equal(document.getElementById(element.getAttribute("aria-labelledby"))?.textContent, "src/theme.css", "the title names the group");
    assert(win.bar.classList.contains("has-dots"), "dots by default");
    equal($1(".athena-window-note", element).textContent, "preview");
    equal(win.body.textContent, "Hello");
    equal(win.foot.textContent, "ok");
    equal(getComputedStyle(win.bar, "::before").content, '""', "the dots are drawn by CSS, not read out");
    assert(getComputedStyle(win.bar).fontFamily.toLowerCase().includes("mono"), "the bar is mono: " + getComputedStyle(win.bar).fontFamily);

    const plain = C.generateWindow({ parent: "wrapper", label: "Example", dots: false });
    assert(!plain.bar.classList.contains("has-dots"), "dots: false");
    equal(plain.element.getAttribute("aria-label"), "Example", "no title: the label names it");
    assert($1(".athena-window-title", plain.element).hidden && $1(".athena-window-note", plain.element).hidden, "empty parts are hidden");
    equal(plain.foot, null, "no foot unless asked");
    plain.setTitle("now titled");
    assert(plain.element.hasAttribute("aria-labelledby") && !plain.element.hasAttribute("aria-label"), "a title replaces the label");
    plain.setTitle(null);
    equal(plain.element.getAttribute("aria-label"), "Example", "and the label comes back");
    const bare = C.generateWindow({ parent: "wrapper", content: "x" });
    equal(bare.element.getAttribute("role"), null, "neither title nor label: no unnamed group, a plain frame");
    bare.setTitle("named now");
    equal(bare.element.getAttribute("role"), "group", "a title makes it a named group");
    bare.setTitle("");
    equal(bare.element.getAttribute("role"), null, "and without it the role goes again");

    const hostile = C.generateWindow({ parent: "wrapper", title: HOSTILE, note: HOSTILE, content: HOSTILE, foot: HOSTILE });
    equal($1(".athena-window-title", hostile.element).textContent, HOSTILE);
    equal(hostile.body.textContent, HOSTILE);
    equal($$("img, b", hostile.element).length, 0, "nothing parsed");
    equal(window.__pwned, undefined);
});

test("window: a long title and note wrap inside a 280 px box; nothing sticks out (ATH-94)", () => {
    const parent = box(280);
    const win = C.generateWindow({ parent, title: "src/res/themes/default/a-very-long-file-name-without-spaces-for-the-test.css", note: "example, made-up data", content: "x", foot: ["left part of the foot", " right part"] });
    for (const node of [win.element, win.bar, win.foot]) assert(node.scrollWidth <= node.clientWidth + 1, `${node.className}: ${node.scrollWidth} > ${node.clientWidth}`);
    assert(win.element.getBoundingClientRect().right <= parent.getBoundingClientRect().right + 0.5, "inside its box");
    parent.remove();
});

test("eyebrow, kicker, tag, status line, check list: classes, options and hostile text (ATH-94)", () => {
    const eyebrow = C.generateEyebrow({ parent: "wrapper", text: "v2.18 · MIT", tone: 3 });
    equal(eyebrow.tagName, "P");
    assert(eyebrow.classList.contains("athena-eyebrow") && eyebrow.classList.contains("athena-dot-tone-3"), "eyebrow classes");
    equal(getComputedStyle(eyebrow, "::before").backgroundColor, tokenColour("--athena-tone-3-fg"), "the dot takes the tone");
    assert(!/tone/.test(C.generateEyebrow({ parent: "wrapper", text: "x", tone: 9 }).className), "an unknown tone is ignored");
    const column = box(600);
    column.style.display = "flex";                                         // a column flex item would stretch: the pill keeps the width of its text
    column.style.flexDirection = "column";
    const pill = C.generateEyebrow({ parent: column, text: "short" });
    assert(pill.getBoundingClientRect().width < 300, "the eyebrow is as wide as its text, not the row: " + pill.getBoundingClientRect().width);
    column.remove();

    equal(C.generateKicker({ parent: "wrapper", text: "Components" }).className, "athena-kicker");
    equal(getComputedStyle($1(".athena-kicker")).textTransform, "uppercase");

    assert(C.generateTag({ parent: "wrapper", text: "core", accent: true }).classList.contains("is-accent"), "accent tag");
    const toned = C.generateTag({ parent: "wrapper", text: "done", tone: 3, accent: true });
    assert(toned.classList.contains("athena-tag-tone-3") && !toned.classList.contains("is-accent"), "a tone replaces accent");

    const status = C.generateStatusLine({ parent: "wrapper", text: "All systems normal", live: true });
    equal(status.element.getAttribute("role"), "status");
    assert(status.element.classList.contains("is-ok"), "ok by default");
    status.setStatus("error");
    assert(status.element.classList.contains("is-error") && !status.element.classList.contains("is-ok"), "one state at a time");
    equal(getComputedStyle(status.element, "::before").backgroundColor, tokenColour("--athena-danger"), "the dot follows the state");
    status.setStatus("bogus");
    assert(status.element.classList.contains("is-ok"), "an unknown state is ok");
    equal(C.generateStatusLine({ parent: "wrapper", text: "x" }).element.getAttribute("role"), null, "not live unless asked");

    const list = C.generateChecklist({ parent: "wrapper", items: ["MIT", "No dependencies", HOSTILE], label: "Facts" });
    equal(list.tagName, "UL");
    equal($$("li", list).length, 3);
    equal(list.getAttribute("aria-label"), "Facts");
    assert(getComputedStyle($1("li", list), "::before").content.includes("✓"), "a tick before each item");

    for (const node of [C.generateEyebrow({ parent: "wrapper", text: HOSTILE }), C.generateKicker({ parent: "wrapper", text: HOSTILE }), C.generateTag({ parent: "wrapper", text: HOSTILE }), C.generateStatusLine({ parent: "wrapper", text: HOSTILE }).element]) {
        equal(node.textContent, HOSTILE, "text stays text");
    }
    equal($$("img", document.getElementById("wrapper")).length, 0);
    equal(window.__pwned, undefined);
});

test("console parts: text contrast at least 4.5:1 in every built-in theme, light and dark (ATH-94)", async () => {
    // the named themes are an opt-in stylesheet: load it for this test (the page's policy allows 'self')
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = new URL("../../../src/res/themes/appearance.css", import.meta.url).href;
    const loaded = new Promise((resolve, reject) => { link.onload = resolve; link.onerror = reject; });
    document.head.append(link);
    await loaded;
    const accents = new Set();
    const win = C.generateWindow({ parent: "wrapper", title: "file.css", note: "preview", content: "", foot: "foot" });
    const kicker = C.generateKicker({ parent: win.body, text: "Kicker" });
    const tag = C.generateTag({ parent: win.body, text: "tag" });
    const accentTag = C.generateTag({ parent: win.body, text: "tag", accent: true });
    const tones = [1, 2, 3, 4, 5, 6, 7, 8].map(tone => C.generateTag({ parent: win.body, text: "tone", tone }));
    const eyebrow = C.generateEyebrow({ parent: win.body, text: "eyebrow" });
    const status = C.generateStatusLine({ parent: win.body, text: "status" }).element;
    const list = C.generateChecklist({ parent: win.body, items: ["fact"] });
    const hl = document.createElement("span");
    hl.className = "athena-hl";
    hl.textContent = "word";
    win.body.append(hl);
    const failures = [];
    for (const theme of THEMES) {
        for (const mode of MODES) {
            await inAppearance(theme, mode, () => {
                const bg = tokenColour("--athena-bg");
                const surface = tokenColour("--athena-surface");
                const check = (name, colour, background) => {
                    const ratio = contrastOf(colour, background);
                    if (ratio < 4.5) failures.push(`${theme ?? "default"}/${mode} ${name}: ${ratio.toFixed(2)}:1 (${colour} on ${background})`);
                };
                check("window title", getComputedStyle($1(".athena-window-title", win.element)).color, surface);
                check("window note", getComputedStyle($1(".athena-window-note", win.element)).color, surface);
                check("window foot", getComputedStyle(win.foot).color, bg);
                check("kicker", getComputedStyle(kicker).color, bg);
                check("tag", getComputedStyle(tag).color, surface);
                check("accent tag", getComputedStyle(accentTag).color, surface);
                tones.forEach((node, index) => check(`tone tag ${index + 1}`, getComputedStyle(node).color, getComputedStyle(node).backgroundColor));
                check("eyebrow", getComputedStyle(eyebrow).color, surface);
                check("status line", getComputedStyle(status).color, bg);
                check("check list", getComputedStyle(list).color, bg);
                check("headline word (start)", tokenColour("--athena-accent"), bg);
                accents.add(`${tokenColour("--athena-accent")} ${bg}`);
            });
        }
    }
    equal(failures.join("\n"), "", "all readable");
    // the theme "athena" has the default colours; "contrast" has its own: 4 different pairs prove the stylesheet was applied
    assert(accents.size >= 4, "the named themes were applied: " + [...accents].join(" | "));
    win.destroy();
    link.remove();
});

test("backdrop and headline word: drawn by CSS only; the word keeps its colour in forced colours (ATH-94)", () => {
    const section = document.createElement("section");
    section.className = "athena-backdrop";
    document.getElementById("wrapper").append(section);
    const image = getComputedStyle(section).backgroundImage;
    equal((image.match(/gradient/g) ?? []).length, 3, "a glow and a grid of two line sets: " + image);
    const hl = document.createElement("span");
    hl.className = "athena-hl";
    hl.textContent = "Athena";
    section.append(hl);
    const style = getComputedStyle(hl);
    assert(style.backgroundImage.includes("gradient") && (style.backgroundClip === "text" || style.webkitBackgroundClip === "text"), "a gradient in the letters");
    section.remove();
});

test("console parts are in the layer athena: an application's own rule wins (ATH-94)", () => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(".athena-kicker { color: rgb(1, 2, 3); }");
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const kicker = C.generateKicker({ parent: "wrapper", text: "x" });
    equal(getComputedStyle(kicker).color, "rgb(1, 2, 3)");
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(item => item !== sheet);
});

test("board: a column tone puts a dot of that tone before the heading; another value adds nothing (ATH-94)", () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="bd-tone"></div>');
    const board = A.createBoard({ element: "bd-tone", columns: [{ id: "doing", title: "Doing", tone: 1 }, { id: "done", title: "Done", tone: 3 }, { id: "todo", title: "To do", tone: 12 }], cards: [] });
    const columns = $$(".board-column", document.getElementById("bd-tone"));
    assert(columns[0].classList.contains("board-tone-1") && columns[1].classList.contains("board-tone-3"), "tone classes");
    assert(!/board-tone/.test(columns[2].className), "tone 12 is ignored");
    equal(getComputedStyle($1(".board-column-header", columns[1]), "::before").backgroundColor, tokenColour("--athena-tone-3-fg"), "the dot has the tone colour");
    equal(getComputedStyle($1(".board-column-header", columns[2]), "::before").content, "none", "no tone, no dot");
    board.destroy?.();
    document.getElementById("bd-tone")?.remove();
});
