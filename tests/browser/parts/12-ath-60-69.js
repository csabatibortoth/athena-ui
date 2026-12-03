// Browser tests: ATH-60..69: tones, chips, toolbar, split, copy, secret, collapsible sidebar, scrolling table, HTML legend. Loaded by ../suite.js, run by `npm run test:browser`.
import { test, assert, equal, tick, frame, key, type, $1, $$, A } from "../harness.js";

/* ------------------ATH-60..69: tones, chips, toolbar, split, copy, secret, collapsible sidebar, scrolling table, HTML legend------------------- */

const HOSTILE = '<img src="x" onerror="window.__pwned=1"><b>bold</b>';
const luminanceOf = css => {
    const [r, g, b] = (css.match(/[\d.]+/g) ?? [0, 0, 0]).slice(0, 3).map(Number).map(v => v / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrastOf = (a, b) => { const [hi, lo] = [luminanceOf(a), luminanceOf(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const inMode = async (mode, fn) => {
    const before = document.documentElement.dataset.mode;
    document.documentElement.dataset.mode = mode;
    try { await fn(); } finally { if (before === undefined) delete document.documentElement.dataset.mode; else document.documentElement.dataset.mode = before; }
};

test("badge: a tone (1 to 8) has readable text in the light and the dark mode; another value falls back to the variant (ATH-60)", async () => {
    for (const mode of ["light", "dark"]) {
        await inMode(mode, () => {
            for (let tone = 1; tone <= 8; tone++) {
                const badge = A.generateBadge({ parent: "wrapper", text: "Doing", tone });
                assert(badge.classList.contains(`badge-tone-${tone}`) && !badge.classList.contains("badge-neutral"), `tone ${tone} class`);
                const style = getComputedStyle(badge);
                const ratio = contrastOf(style.color, style.backgroundColor);
                assert(ratio >= 4.5, `tone ${tone} in ${mode}: ${ratio.toFixed(2)}:1 (${style.color} on ${style.backgroundColor})`);
            }
        });
    }
    for (const tone of [0, 9, 2.5, "3", null]) {
        const badge = A.generateBadge({ parent: "wrapper", text: "x", tone, variant: "success" });
        assert(badge.classList.contains("badge-success") && !/badge-tone/.test(badge.className), `tone ${JSON.stringify(tone)} is ignored`);
    }
    const hostile = A.generateBadge({ parent: "wrapper", text: HOSTILE, tone: 1 });
    equal(hostile.textContent, HOSTILE, "the text stays text");
    equal(window.__pwned, undefined);
});

test("stat: with href it is a link, with onclick an in-page action, otherwise a plain tile (ATH-69)", async () => {
    const plain = A.generateStat({ parent: "wrapper", label: "Open", value: 3 });
    equal(plain.element.tagName, "DIV");
    const link = A.generateStat({ parent: "wrapper", label: "Open", value: 3, href: "#/inbox", tone: "warn" });
    equal(link.element.tagName, "A");
    equal(link.element.getAttribute("href"), "#/inbox");
    assert(link.element.classList.contains("stat-link") && link.element.classList.contains("is-warn"), "classes");
    link.element.focus();
    equal(document.activeElement, link.element, "a link tile takes the keyboard focus");
    let clicks = 0;
    const action = A.generateStat({ parent: "wrapper", label: "Open", value: 3, onclick: event => { clicks++; equal(event.defaultPrevented, true, "no address: the page does not jump"); } });
    action.element.click();
    equal(clicks, 1);
    equal(action.element.getAttribute("href"), "#");
    const bad = A.generateStat({ parent: "wrapper", label: "x", value: 1, href: "javascript:alert(1)" });
    equal(bad.element.tagName, "DIV", "an unsafe address leaves a plain tile, not a dead link");
    link.setValue(9);
    assert($1(".stat-value", link.element).textContent.startsWith("9"), "still updates");
});

test("chip: static, button and toggle; a count; remove; hostile text stays text (ATH-65)", async () => {
    const plain = A.generateChip({ parent: "wrapper", text: "backlog", count: 4, tone: 8 });
    equal($1(".chip-main", plain.element).tagName, "SPAN");
    equal($1(".chip-count", plain.element).textContent, "4");
    assert(plain.element.classList.contains("chip-tone-8"), "tone");
    plain.setCount(null);
    assert($1(".chip-count", plain.element).hidden, "no count, no number");
    const seen = [];
    const toggle = A.generateChip({ parent: "wrapper", text: "doing", pressed: false, onclick: (event, pressed) => seen.push(pressed) });
    const main = $1(".chip-main", toggle.element);
    equal(main.tagName, "BUTTON");
    equal(main.getAttribute("aria-pressed"), "false");
    main.click();
    equal(main.getAttribute("aria-pressed"), "true");
    assert(toggle.element.classList.contains("is-pressed"), "pressed class");
    equal(getComputedStyle($1(".chip-main", toggle.element), "::before").content, '"✓"', "a tick says it is on, not only the colour");
    main.click();
    equal(JSON.stringify(seen), "[true,false]");
    toggle.setPressed(true);
    equal(main.getAttribute("aria-pressed"), "true");
    let removed = 0;
    const removable = A.generateChip({ parent: "wrapper", text: HOSTILE, onRemove: () => removed++ });
    const remove = $1(".chip-remove", removable.element);
    assert(remove.getAttribute("aria-label").startsWith("Remove"), "named: " + remove.getAttribute("aria-label"));
    remove.click();
    equal(removed, 1);
    equal($1(".chip-text", removable.element).textContent, HOSTILE);
    equal(window.__pwned, undefined);
    const button = A.generateChip({ parent: "wrapper", text: "plain button", onclick: () => {} });
    equal($1(".chip-main", button.element).hasAttribute("aria-pressed"), false, "a button chip is not a toggle");
});

test("toolbar: a labelled group that wraps inside a narrow parent; no actions, no empty end (ATH-63)", async () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="tb-box"></div>');
    const box = document.getElementById("tb-box");
    box.style.width = "320px";
    const make = text => { const node = document.createElement("button"); node.className = "athena-button"; node.textContent = text + " (a filter)"; return node; };
    const bar = A.generateToolbar({ parent: "tb-box", label: "Filters", content: ["Search", "Status", "Owner", "Project"].map(make), actions: make("Apply") });
    equal(bar.element.getAttribute("role"), "group");
    equal(bar.element.getAttribute("aria-label"), "Filters");
    await tick(30);
    assert(bar.element.scrollWidth <= box.clientWidth + 1, `no sideways scrolling: ${bar.element.scrollWidth} > ${box.clientWidth}`);
    assert(bar.element.getBoundingClientRect().height > 60, "it wraps onto more rows");
    assert(getComputedStyle(bar.end).display !== "none", "actions are shown");
    const alone = A.generateToolbar({ parent: "tb-box", content: "only start" });
    equal(getComputedStyle(alone.end).display, "none", "an empty end takes no room");
    A.generateButton({ parent: alone.end, text: "added later" });
    assert(getComputedStyle(alone.end).display !== "none", "actions added later show");
    equal(alone.element.hasAttribute("aria-label"), false);
    const hostile = A.generateToolbar({ parent: "tb-box", content: HOSTILE });
    equal(hostile.start.textContent, HOSTILE);
    equal(window.__pwned, undefined);
});

test("split: two panels that stack when the split is narrow; the detail is a live region and can be replaced (ATH-64)", async () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="sp-box"></div>');
    const box = document.getElementById("sp-box");
    box.style.width = "900px";
    const split = A.generateSplit({ parent: "sp-box", list: "the list", detail: "the detail", listLabel: "Projects", detailLabel: "Project", stackAt: 600 });
    await tick(60);
    equal(split.detail.getAttribute("aria-live"), "polite");
    equal(split.list.getAttribute("aria-label"), "Projects");
    equal(split.element.classList.contains("is-stacked"), false);
    assert(split.list.getBoundingClientRect().right <= split.detail.getBoundingClientRect().left + 1, "side by side");
    assert(split.list.getBoundingClientRect().width < split.detail.getBoundingClientRect().width, "the ratio 1 : 1.3 makes the detail wider");
    box.style.width = "400px";
    await tick(120);
    equal(split.element.classList.contains("is-stacked"), true, "narrow: stacked");
    assert(split.detail.getBoundingClientRect().top >= split.list.getBoundingClientRect().bottom - 1, "the list first, the detail under it");
    split.setDetail(HOSTILE);
    equal(split.detail.textContent, HOSTILE);
    equal(window.__pwned, undefined);
    split.setDetail("next");
    equal(split.detail.textContent, "next", "replaced, not appended");
});

test("copy button and secret row: copy the text, say so, mask until shown, and keep the value as text (ATH-61)", async () => {
    const copied = [];
    const original = Object.getOwnPropertyDescriptor(Navigator.prototype, "clipboard");
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => copied.push(text) }, configurable: true });
    try {
        const button = A.generateCopyButton({ parent: "wrapper", text: "abc", label: "Copy key", ariaLabel: "Copy the key" });
        equal(button.element.getAttribute("aria-label"), "Copy the key");
        button.element.click();
        await tick(30);
        equal(copied[0], "abc");
        equal(button.element.textContent, "Copied", "the button says it worked");
        equal(button.element.getAttribute("aria-label"), "Copied", "also for a screen reader that reads the aria-label");
        const later = A.generateCopyButton({ parent: "wrapper", getText: () => "late" });
        later.element.click();
        await tick(30);
        equal(copied[1], "late", "the text is asked for when pressed");
        equal(A.generateCopyButton({ parent: "wrapper" }).element.textContent, "Copy", "default label");

        const secret = "sk-0123456789abcdef";
        const row = A.generateSecretRow({ parent: "wrapper", label: "API key", value: secret, masked: true });
        const box = $1(".secret-value", row.element);
        assert(!box.textContent.includes("sk-"), "masked: the value is not in the page");
        equal(box.textContent.length, 12, "masked: a fixed number of dots, not the length of the value");
        equal(box.getAttribute("aria-labelledby"), $1(".secret-label", row.element).id, "the box is named by its label");
        const [reveal, copy] = $$("button", row.element);
        equal(reveal.getAttribute("aria-pressed"), "false");
        copy.click();
        await tick(30);
        equal(copied[copied.length - 1], secret, "the copy button copies the real value while it is masked");
        reveal.click();
        equal(box.textContent, secret);
        equal(reveal.getAttribute("aria-pressed"), "true");
        row.setValue("new");
        equal(box.textContent, "new");
        const open = A.generateSecretRow({ parent: "wrapper", label: "Address", value: HOSTILE });
        equal($$("button", open.element).length, 1, "not masked: no show button");
        equal($1(".secret-value", open.element).textContent, HOSTILE);
        equal(window.__pwned, undefined);
        assert(getComputedStyle(box).userSelect === "all" || getComputedStyle(box).webkitUserSelect === "all", "one click selects the whole value");
    } finally {
        if (original) Object.defineProperty(Navigator.prototype, "clipboard", original);
        delete navigator.clipboard;
    }
});

test("sidebar: collapsible narrows to icons on a wide screen, keeps the text for screen readers, is the tooltip, and is remembered (ATH-66)", async () => {
    localStorage.removeItem("athena-test-menu");
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="sb-box"></div>');
    const build = () => { document.getElementById("sb-box").replaceChildren(); return A.generateSidebar({ parent: "sb-box", collapsible: true, storageKey: "athena-test-menu", items: [{ id: "home", label: "Home", icon: "H", href: "#/home" }, { id: "inbox", label: "Inbox", href: "#/inbox" }] }); };
    let sidebar = build();
    const button = $1(".sidebar-collapse", sidebar.element);
    equal(button.getAttribute("aria-label"), "Collapse the menu");
    equal(button.getAttribute("aria-expanded"), "true");
    equal($$(".sidebar-icon", sidebar.element)[1].textContent, "I", "no icon: the first letter");
    const wide = window.innerWidth >= 769;
    const before = sidebar.element.getBoundingClientRect().width;
    button.click();
    equal(sidebar.element.classList.contains("sidebar-collapsed"), true);
    equal(button.getAttribute("aria-label"), "Expand the menu");
    equal(localStorage.getItem("athena-test-menu"), "collapsed");
    assert(sidebar.element.textContent.includes("Home") && sidebar.element.textContent.includes("Inbox"), "the text is still in the page");
    equal($$(".sidebar-link", sidebar.element).map(link => link.title).join(","), "Home,Inbox", "the tooltip is the label");
    if (wide) {
        const after = sidebar.element.getBoundingClientRect().width;
        assert(after < before && after <= 64, `narrower: ${before} -> ${after}`);
        const text = $1(".sidebar-text", sidebar.element);
        assert(text.getBoundingClientRect().width <= 1, "the text is not drawn");
    }
    sidebar = build();
    equal(sidebar.element.classList.contains("sidebar-collapsed"), true, "the choice is remembered");
    sidebar.collapse(false);
    equal(localStorage.getItem("athena-test-menu"), null);
    equal($$(".sidebar-link", sidebar.element).some(link => link.hasAttribute("title")), false, "wide again: no tooltips");
    const plain = A.generateSidebar({ parent: "sb-box", items: [{ id: "a", label: "A" }] });
    equal($1(".sidebar-collapse", plain.element), null, "not collapsible unless asked");
    localStorage.removeItem("athena-test-menu");
});

test("table: scroll gives a wide table its own focusable, named frame that scrolls sideways (ATH-67)", async () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="ts-box"></div>');
    const box = document.getElementById("ts-box");
    box.style.width = "300px";
    const columns = Array.from({ length: 8 }, (_, i) => ({ key: `c${i}`, label: `Column number ${i}` }));
    const row = Object.fromEntries(columns.map(col => [col.key, "a fairly long value"]));
    A.generateTable({ parent: "ts-box", id: "ts-table", scroll: true, caption: "Zones", columns, rows: [row, row] });
    A.generateTable({ parent: "ts-box", id: "ts-plain", columns, rows: [row] });
    A.generateTable({ parent: "ts-box", id: "ts-unnamed", scroll: true, columns, rows: [row] });
    await tick(60);
    const root = document.getElementById("ts-table");
    equal(root.tabIndex, 0);
    equal(root.getAttribute("role"), "region");
    equal(root.getAttribute("aria-label"), "Zones");
    assert(root.scrollWidth > root.clientWidth, "it is wider than its frame");
    assert(document.documentElement.scrollWidth <= window.innerWidth + 1, "the page does not scroll sideways");
    assert(getComputedStyle(root).borderTopWidth !== "0px", "a frame");
    assert(getComputedStyle(root).backgroundImage.includes("gradient"), "the edge shadow");
    root.focus();
    equal(document.activeElement, root);
    root.scrollLeft = 40;
    assert(root.scrollLeft > 0, "it scrolls");
    equal(document.getElementById("ts-unnamed").tabIndex, 0, "unnamed: still focusable");
    equal(document.getElementById("ts-unnamed").hasAttribute("role"), false, "unnamed: not announced as a region called \"ts-unnamed\"");
    equal(document.getElementById("ts-plain").tabIndex, -1, "without the option nothing changes");
    equal(document.getElementById("ts-plain").classList.contains("athena-table-scrollable"), false);
    A.generateTable({ parent: "ts-box", id: "ts-virtual", scroll: true, virtual: { height: 120, rowHeight: 30 }, columns: [{ key: "a" }], rows: [{ a: 1 }] });
    equal(document.getElementById("ts-virtual").classList.contains("athena-table-scrollable"), false, "virtual tables have their own frame");
});

test("chart: legend html is a list of buttons beside the drawing that hide and show series, survives a redraw and names no colour only (ATH-68)", async () => {
    const hooked = [];
    const chart = A.generateChart({
        parent: "wrapper", type: "line", legend: "html", width: 400, height: 200, labels: ["a", "b", "c"],
        series: [{ name: "CPU", data: [1, 3, 2] }, { name: "Memory", data: [2, 1, 4] }]
    });
    const svg = chart.element ?? chart;
    assert(!svg.querySelector(".chart-legend-item"), "no legend inside the drawing");
    const list = svg.nextElementSibling;
    equal(list.className, "chart-legend-list");
    equal(list.getAttribute("aria-label"), "Series");
    const buttons = $$("button", list);
    equal(buttons.map(b => b.textContent).join(","), "CPU,Memory");
    equal(getComputedStyle($1(".chart-legend-swatch .s2", list)).color, getComputedStyle($1(".s2", svg)).color, "legend swatch and line share the series colour");
    assert(buttons.every(b => b.getAttribute("aria-pressed") === "true"), "all shown");
    equal(svg.querySelectorAll(".chart-hidden").length, 0);
    buttons[1].click();
    equal(buttons[1].getAttribute("aria-pressed"), "false");
    assert(svg.querySelectorAll('[data-series="1"].chart-hidden').length > 0, "the series is hidden");
    equal(getComputedStyle(buttons[1]).textDecorationLine, "line-through", "hidden is shown by more than the swatch");
    chart.update({ series: [{ name: "CPU", data: [1, 3, 2, 5] }, { name: "Memory", data: [2, 1, 4, 3] }], labels: ["a", "b", "c", "d"] });
    await tick(30);
    const again = (chart.element ?? svg).nextElementSibling;
    equal(again.className, "chart-legend-list", "the legend is redrawn next to the new drawing");
    equal($$("button", again)[1].getAttribute("aria-pressed"), "false", "a hidden series stays hidden after a redraw");
    assert(!document.querySelector(".chart-legend-list + .chart-legend-list"), "one legend only");
    for (const button of $$("button", again)) assert(button.getBoundingClientRect().height >= 20, "a real button: " + button.getBoundingClientRect().height);
    const swatchStyle = getComputedStyle($1(".chart-swatch", again));
    assert(swatchStyle.fill !== "none" && swatchStyle.fill !== "rgb(0, 0, 0)", "the swatch has the colour of the series: " + swatchStyle.fill);
    chart.destroy();
    equal(document.querySelectorAll(".chart-legend-list").length, 0, "destroy takes the legend away");
    void hooked;
    const classic = A.generateChart({ parent: "wrapper", type: "bar", width: 300, height: 160, labels: ["a"], series: [{ name: "X", data: [1] }, { name: "Y", data: [2] }] });
    assert((classic.element ?? classic).querySelector(".chart-legend-item"), "the default legend is unchanged");
});
