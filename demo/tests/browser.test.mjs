// The demo in a real browser (headless Chrome / Chromium / Edge), under the strict Content-Security-Policy the server sends.
// One browser for all the tests, driven through the DevTools protocol (cdp.mjs). Every test fails on an exception, a console error or warning,
// a policy violation or a failed request. Skipped when no browser is found (set CHROME_PATH).

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { createDemoServer } from "../server.mjs";
import { chromePath, launch, until } from "../../tests/cdp.mjs";

const skip = chromePath ? false : "no Chrome / Chromium / Edge found (set CHROME_PATH)";
let server;
let base;
let browser;
before(async () => {
    server = createDemoServer({ log: () => {} });
    await new Promise(done => server.listen(0, "127.0.0.1", done));
    base = `http://127.0.0.1:${server.address().port}`;
    if (!skip) browser = await launch();
}, { timeout: 90000 });
after(async () => {
    await browser?.close();
    server.close();
});

let counter = 0;
// A page of its own, opened at a route (the query makes it a new document every time), and closed afterwards
async function withPage(route, body) {
    const page = await browser.newPage();
    try {
        // Every test starts as a new visitor: the browser is shared, so cookies and saved settings are cleared
        await page.send("Network.clearBrowserCookies");
        await page.send("Storage.clearDataForOrigin", { origin: base, storageTypes: "all" });
        // The tests give real clicks and keys: they run like a person who asked for less motion (a view transition in a browser that draws no frames
        // would keep its overlay over the page). The Motion test switches the motion on again.
        await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
        await page.goto(`${base}/?t=${++counter}#${route}`);
        await body(page);
        assert.deepEqual(page.problems, [], `the page had problems:\n${page.problems.join("\n")}`);
    } finally {
        await page.close();
    }
}
// location.reload() returns before the new document exists: the old one can still answer a waitFor, and in between there is no
// documentElement at all. So mark the old page and wait until a new, complete one has taken its place (ATH-54).
const reload = async (page, before = "") => {
    await page.eval(`window.__stale = true; ${before}; location.reload()`);
    await page.waitFor(`!window.__stale && document.readyState === "complete"`, { timeout: 90000 });
};

describe("every page draws, without a single error, under the strict policy", { skip }, () => {
    const pages = [
        ["/", "Athena UI"], ["/tables", "Tables"], ["/charts", "Charts"], ["/widgets", "Widgets"], ["/board", "Board"], ["/code", "Code"], ["/motion", "Motion"], ["/media", "Media"], ["/forms", "Forms"], ["/wizard", "Wizard"], ["/dialogs", "Dialogs and feedback"], ["/navigation", "Navigation"],
        ["/themes", "Themes, modes and tokens"], ["/about", "About this demo"], ["/account", "Account"],
        ["/admin", "Account"],                  // not signed in: the router sends the visitor to the sign in page
        ["/nowhere", "Page not found"]
    ];
    for (const [route, expected] of pages) {
        test(route, { timeout: 240000 }, () => withPage(route, async page => {
            await page.waitFor(`document.querySelector(".page-title")?.textContent === ${JSON.stringify(expected)}`, { timeout: 90000 });
            await page.waitFor(`document.querySelector(".athena-menu")`);
            await new Promise(resolve => setTimeout(resolve, 1200));   // the pages that poll or stream get a few ticks
            assert.match(await page.eval(`document.title`), /^Athena UI demo/, "the title of the document");
        }));
    }
});

describe("no page scrolls sideways", { skip }, () => {
    const routes = ["/", "/tables", "/charts", "/forms", "/wizard", "/dialogs", "/navigation", "/widgets", "/board", "/code", "/motion", "/media", "/themes", "/about", "/account"];
    // the last run has a wide font: how wide text is differs from machine to machine, and a page must not depend on it
    for (const [width, font] of [[320, ""], [375, ""], [768, ""], [1440, ""], [320, "monospace"]]) {
        test(`at ${width} px${font ? ` with a ${font} font` : ""}`, { timeout: 240000 }, async () => {
            const wide = [];
            for (const route of routes) {
                await withPage(route, async page => {
                    await page.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
                    await page.waitFor(`document.querySelector(".page-title")`, { timeout: 90000 });
                    if (font) await page.eval(`(() => { const sheet = new CSSStyleSheet(); sheet.replaceSync("*, *::before { font-family: ${font} !important }"); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; })()`);
                    await new Promise(resolve => setTimeout(resolve, 600));
                    const over = await page.eval(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
                    if (over > 0) wide.push(`${route}: ${over}px`);
                });
            }
            assert.deepEqual(wide, []);
        });
    }
});

describe("what a person does", { skip }, () => {
    test("the newer options are on their pages and work", { timeout: 240000 }, async () => {
        await withPage("/charts", async page => {
            await page.waitFor(`[...document.querySelectorAll(".chart-title")].some(title => title.textContent.includes("broken sensor"))`, { timeout: 90000 });
            assert.equal(await page.eval(`[...document.querySelectorAll("svg")].find(svg => svg.textContent.includes("broken sensor")).querySelectorAll("polyline.chart-line").length`), 3, "two gaps, three pieces");
        });
        await withPage("/tables", async page => {
            await page.waitFor(`document.querySelector("#expanding tbody tr")`, { timeout: 90000 });
            await page.eval(`document.querySelector("#expanding [aria-expanded]").click()`);
            await page.waitFor(`document.querySelector("#expanding tbody").textContent.includes("looked after by")`);
            await page.eval(`[...document.querySelectorAll("button")].find(button => button.textContent === "Hide the owner").click()`);
            await page.waitFor(`![...document.querySelectorAll("#expanding thead th")].some(th => th.textContent.includes("Owner"))`);
        });
        await withPage("/forms", async page => {
            await page.waitFor(`document.getElementById("free-text-result")`, { timeout: 90000 });
            await page.eval(`(() => { const input = document.getElementById("free-text-result").parentElement.querySelector("input"); input.scrollIntoView({ block: "center" }); input.focus(); })()`);
            await page.type("mine");
            await page.press("Enter", "Enter", 13);
            await page.waitFor(`document.getElementById("free-text-result").textContent === "Entered: mine"`);
        });
        await withPage("/code", async page => {
            await page.waitFor(`document.querySelector(".athena-jt-hit")?.textContent === "timeout"`, { timeout: 90000 });
        });
        await withPage("/navigation", async page => {
            await page.waitFor(`document.querySelector(".demo-banner .athena-menu")`, { timeout: 90000 });
            assert.equal(await page.eval(`getComputedStyle(document.querySelector(".demo-banner .athena-menu")).color`), "rgb(255, 255, 255)");
        });
    });

    test("touch screens: the expand arrow and the JSON tree buttons are at least 44 px", { timeout: 240000 }, async () => {
        for (const [route, ready, selector] of [["/tables", "#expanding [aria-expanded]", "#expanding [aria-expanded]"], ["/code", ".athena-jt-btn", ".athena-jt-btn, .athena-jt-tree summary"]]) {
            await withPage(route, async page => {
                await page.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 800, deviceScaleFactor: 1, mobile: true });
                await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
                await page.waitFor(`document.querySelector(${JSON.stringify(ready)})`, { timeout: 90000 });
                await new Promise(resolve => setTimeout(resolve, 600));
                const small = await page.eval(`[...document.querySelectorAll(${JSON.stringify(selector)})].map(node => node.getBoundingClientRect()).filter(box => box.width && (box.height < 44 || box.width < 44)).map(box => Math.round(box.width) + "x" + Math.round(box.height))`);
                assert.deepEqual(small, [], route);
                if (route === "/tables") {
                    // the arrow shares its line with the first value of the row
                    const gap = await page.eval(`(() => { const row = document.querySelector("#expanding tbody tr"); const [toggle, first] = row.children; return Math.abs(toggle.getBoundingClientRect().top - first.getBoundingClientRect().top); })()`);
                    assert.ok(gap < 8, `the arrow stands ${gap}px apart`);
                }
                assert.equal(await page.eval(`document.documentElement.scrollWidth - document.documentElement.clientWidth`), 0, `${route} scrolls sideways`);
            });
        }
    });

    test("touch screens (ATH-83): an application's own class rule wins over the 44 px field", { timeout: 240000 }, async () => {
        await withPage("/forms", async page => {
            await page.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 800, deviceScaleFactor: 1, mobile: true });
            await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
            await page.waitFor(`document.querySelector("input[type=text], input:not([type])")`, { timeout: 90000 });
            const sizes = await page.eval(`(() => {
                const input = document.querySelector("input[type=text], input:not([type])");
                const size = () => [getComputedStyle(input).minHeight, getComputedStyle(input).fontSize];
                const before = size();
                const sheet = new CSSStyleSheet();
                sheet.replaceSync(".app-compact { min-height: 20px; font-size: 12px }");
                document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
                input.classList.add("app-compact");
                return { before, after: size() };
            })()`);
            assert.deepEqual(sizes, { before: ["44px", "16px"], after: ["20px", "12px"] });
        });
    });

    test("touch screens (ATH-81): buttons, tabs, pagers, fields, sort headers, list entries and close buttons are at least 44 px; with a mouse they stay compact", { timeout: 240000 }, async () => {
        // the controls of Athena; a box or a radio button counts by its label, the box of a table row is drawn 24 px (it has no label)
        const controls = [".athena-button", ".tab", ".page-button", ".athena-table-pager button", ".rt-button", ".board-fold", ".code-block-copy", ".dialog-close", ".alert-close",
            ".athena-menu .menu-control", ".sidebar-link", ".accordion-header", ".choice", ".theme-picker-option", ".dropdown-item", ".combobox-option", ".athena-table th.sortable",
            "input:not([type=checkbox], [type=radio], [type=hidden]):not(.combobox-multiple .combobox-input)", "select", "textarea", ".combobox-multiple"].join(", ");
        const small = `[...document.querySelectorAll(${JSON.stringify(controls)})].filter(node => { const box = node.getBoundingClientRect(); return box.width && (box.height < 44 || box.width < 44); })
            .map(node => node.localName + "." + [...node.classList].join(".") + " " + Math.round(node.getBoundingClientRect().width) + "x" + Math.round(node.getBoundingClientRect().height))`;
        const open = {
            "/tables": "",
            "/forms": `document.querySelector(".combobox:not(.combobox-multiple) .combobox-input").focus()`,
            "/board": "",
            "/code": "",
            "/themes": "",
            "/navigation": `document.querySelector(".dropdown-toggle").click()`,
            "/dialogs": `[...document.querySelectorAll(".athena-button")].find(node => node.textContent === "Open small").click()`
        };
        for (const [route, action] of Object.entries(open)) {
            await withPage(route, async page => {
                await page.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 800, deviceScaleFactor: 1, mobile: true });
                await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
                await page.waitFor(`document.querySelector(".page-title") && document.querySelector(".athena-button")`, { timeout: 90000 });
                await new Promise(resolve => setTimeout(resolve, 800));
                assert.equal(await page.eval(`matchMedia("(pointer: coarse)").matches`), true, "a touch screen");
                if (action) {
                    await page.eval(action);
                    await new Promise(resolve => setTimeout(resolve, 400));
                }
                assert.deepEqual(await page.eval(small), [], route);
                assert.equal(await page.eval(`document.documentElement.scrollWidth - document.documentElement.clientWidth`), 0, `${route} scrolls sideways`);
            });
        }
        await withPage("/dialogs", async page => {
            await page.waitFor(`document.querySelector(".athena-button")`, { timeout: 90000 });
            assert.equal(await page.eval(`matchMedia("(pointer: coarse)").matches`), false, "a mouse");
            assert.ok(await page.eval(`document.querySelector(".athena-button").getBoundingClientRect().height`) < 44, "with a mouse a button keeps its compact size");
        });
    });

    test("code: a real click folds a block, the minimap scrolls, and a phone does not scroll sideways", { timeout: 240000 }, () => withPage("/code", async page => {
        await page.waitFor(`document.querySelector("#code-large .code-line.is-foldable")`, { timeout: 90000 });
        await page.eval(`document.getElementById("code-large").scrollIntoView({ block: "center", behavior: "instant" })`);
        await new Promise(resolve => setTimeout(resolve, 300));
        const arrow = await page.eval(`(() => { const area = document.querySelector("#code-large textarea").getBoundingClientRect(); const line = document.querySelector("#code-large .code-line").getBoundingClientRect(); return { x: area.left + 10, y: line.top + line.height / 2 }; })()`);
        for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x: arrow.x, y: arrow.y, button: "left", clickCount: 1 });
        await page.waitFor(`document.querySelector("#code-large .code-line").classList.contains("is-folded")`);
        const map = await page.eval(`(() => { const box = document.querySelector("#code-large .code-minimap").getBoundingClientRect(); return { x: box.left + 20, y: box.top + Math.min(box.height, 250) }; })()`);
        for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x: map.x, y: map.y, button: "left", clickCount: 1 });
        await page.waitFor(`document.querySelector("#code-large .code-editor-scroll").scrollTop > 100`);
        await page.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 800, deviceScaleFactor: 1, mobile: true });
        await page.waitFor(`getComputedStyle(document.querySelector("#code-large .code-minimap")).display === "none"`);
        assert.equal(await page.eval(`document.documentElement.scrollWidth - document.documentElement.clientWidth`), 0);
    }));

    test("the Bridge theme: a rail at the side on wide screens, tabs on a phone, readable, and back again", { timeout: 240000 }, async () => {
        const contrast = `(selector => [...document.querySelectorAll(selector)].map(node => {
            const channel = text => text.match(/[0-9.]+/g).slice(0, 3).map(v => v / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
            const light = text => { const [r, g, b] = channel(text); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
            const style = getComputedStyle(node);
            const [high, low] = [light(style.color), light(style.backgroundColor)].sort((a, b) => b - a);
            return (high + 0.05) / (low + 0.05);
        }))`;
        for (const mode of ["dark", "light"]) {
            await withPage("/about", async page => {
                await page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
                await reload(page, `localStorage.setItem("athena.demo.appearance", JSON.stringify({ theme: "bridge", mode: "${mode}" }))`);
                await page.waitFor(`document.documentElement.dataset.theme === "bridge" && document.querySelector("#header .athena-menu-vertical .menu-control.is-active")`, { timeout: 90000 });
                const [first, second] = await page.eval(`[...document.querySelectorAll("#header .athena-menu-list > li > .menu-control")].slice(0, 2).map(node => node.getBoundingClientRect().top)`);
                assert.ok(second > first, "the items are below each other");
                assert.deepEqual(await page.eval(`[...document.querySelectorAll("#header .athena-menu-list > li > .menu-control")].filter(node => node.getBoundingClientRect().right > document.getElementById("header").getBoundingClientRect().right + 0.5).map(node => node.textContent)`), [], "the buttons stay in the rail");
                const [rail, content] = await page.eval(`[document.getElementById("header").getBoundingClientRect().bottom, document.getElementById("wrapper").getBoundingClientRect().bottom]`);
                assert.ok(rail >= content - 1, `the rail ends at ${rail}, the page content at ${content}`);
                assert.ok(await page.eval(`document.getElementById("wrapper").getBoundingClientRect().left >= document.getElementById("header").getBoundingClientRect().right`), "the content is beside the rail");
                const ratios = await page.eval(`${contrast}("#header .athena-menu-vertical > .athena-menu-list > .menu-item > .menu-control, .demo-brand")`);
                assert.ok(ratios.length > 10 && Math.min(...ratios) >= 4.5, `${mode}: ${Math.min(...ratios).toFixed(2)}:1`);
                for (const width of [320, 375, 768, 1024, 1920]) {
                    await page.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: width < 700 });
                    await new Promise(resolve => setTimeout(resolve, 250));
                    assert.equal(await page.eval(`document.documentElement.scrollWidth - document.documentElement.clientWidth`), 0, `${mode} ${width}px scrolls sideways`);
                    assert.equal(await page.eval(`Boolean(document.querySelector("#header .athena-menu.is-tabs"))`), width <= 700, `${width}px tabs`);
                    assert.equal(await page.eval(`Boolean(document.querySelector("#header .athena-menu-vertical"))`), width > 700, `${width}px rail`);
                }
            });
        }
        // picked by a person who has chosen no mode: dark, also on a light system; a chosen mode stays; and on a reload the same
        await withPage("/themes", async page => {
            await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }, { name: "prefers-reduced-motion", value: "reduce" }] });
            await page.waitFor(`[...document.querySelectorAll(".theme-picker-option")].some(option => option.textContent.includes("Bridge"))`, { timeout: 90000 });
            const choose = value => page.eval(`[...document.querySelectorAll(".theme-picker input")].find(input => input.value === "${value}").click()`);
            // the default theme (Aegis) is dark by itself: start from a theme that follows the light system
            await choose("athena");
            await page.waitFor(`document.documentElement.dataset.theme === "athena" && document.documentElement.dataset.mode === "light"`);
            await choose("bridge");
            await page.waitFor(`document.documentElement.dataset.theme === "bridge" && document.documentElement.dataset.mode === "dark"`);
            await reload(page);
            await page.waitFor(`document.documentElement.dataset.theme === "bridge" && document.documentElement.dataset.mode === "dark" && document.querySelector(".theme-picker")`, { timeout: 90000 });
            await choose("athena");
            await page.waitFor(`document.documentElement.dataset.mode === "light"`);
            await choose("light");
            await choose("bridge");
            await page.waitFor(`document.documentElement.dataset.theme === "bridge" && document.documentElement.dataset.mode === "light"`);
        });
        // wide screens: the content starts at the rail; the animations are there with motion on and take no time without
        await withPage("/charts", async page => {
            await page.send("Emulation.setDeviceMetricsOverride", { width: 2560, height: 1200, deviceScaleFactor: 1, mobile: false });
            await reload(page, `localStorage.setItem("athena.demo.appearance", JSON.stringify({ theme: "bridge" }))`);
            await page.waitFor(`document.documentElement.dataset.theme === "bridge" && document.querySelector("#header .athena-menu-vertical") && document.querySelector(".page-title")`, { timeout: 90000 });
            const [gap, rest] = await page.eval(`(() => { const rail = document.getElementById("header").getBoundingClientRect(); const content = document.getElementById("wrapper").getBoundingClientRect(); return [content.left - rail.right, innerWidth - content.right]; })()`);
            assert.ok(gap <= 12 && rest <= 40, `gap ${gap}px, left over ${rest}px`);
            const durations = () => page.eval(`getComputedStyle(document.querySelector("#header .athena-menu-vertical .menu-item")).animationName + " " + getComputedStyle(document.querySelector("#header .athena-menu-vertical .menu-item")).animationDuration`);
            assert.equal(await durations(), "bridge-slide 0s", "reduced motion");
            await page.eval(`document.documentElement.dataset.motion = "full"`);
            assert.match(await durations(), /^bridge-slide 0\.[1-9]/);
        });
        await withPage("/themes", async page => {
            await page.waitFor(`[...document.querySelectorAll(".theme-picker-option")].some(option => option.textContent.includes("Bridge"))`, { timeout: 90000 });
            const pick = name => page.eval(`[...document.querySelectorAll(".theme-picker-option")].find(option => option.textContent.includes("${name}")).querySelector("input").click()`);
            await pick("Bridge");
            await page.waitFor(`document.querySelector("#header .athena-menu-vertical")`);
            await pick("Ocean");
            await page.waitFor(`!document.querySelector("#header .athena-menu-vertical")`);
        });
    });

    // The frame of a demo theme: a header on one line that stays on top, tabs at the bottom of a phone, readable text and field edges
    const checkFrame = async (page, theme) => {
        const ratio = `((a, b) => {
            const channel = text => text.match(/[0-9.]+/g).slice(0, 3).map(v => v / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
            const light = text => { const [r, g, b] = channel(text); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
            const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
            return (high + 0.05) / (low + 0.05);
        })`;
        for (const mode of ["light", "dark"]) {
            await page.eval(`document.documentElement.dataset.mode = "${mode}"`);
            await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
            await new Promise(resolve => setTimeout(resolve, 250));
            assert.ok(await page.eval(`document.getElementById("header").getBoundingClientRect().height`) < 70, `${theme} ${mode}: the header is one line at 1440 px`);
            await page.eval(`scrollTo(0, 600)`);
            await new Promise(resolve => setTimeout(resolve, 100));
            assert.equal(await page.eval(`Math.round(document.getElementById("header").getBoundingClientRect().top)`), 0, `${mode}: the header stays on top`);
            const canvas = await page.eval(`getComputedStyle(document.body).backgroundColor`);
            const texts = await page.eval(`[...document.querySelectorAll("#header .menu-control, .page-description, .demo-block > p")].map(node => getComputedStyle(node).color)`);
            const lowest = Math.min(...await page.eval(`${JSON.stringify(texts)}.map(color => ${ratio}(color, ${JSON.stringify(canvas)}))`));
            assert.ok(lowest >= 4.5, `${mode}: text ${lowest.toFixed(2)}:1`);
            const edge = await page.eval(`${ratio}(getComputedStyle(document.querySelector("form input")).borderTopColor, ${JSON.stringify(canvas)})`);
            assert.ok(edge >= 3, `${mode}: the edge of a field ${edge.toFixed(2)}:1`);
            await page.eval(`scrollTo(0, 0)`);
        }
        // a backdrop-filter on the header would make it the box of the fixed tab bar: the tabs would stand at the top of the page
        await page.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 800, deviceScaleFactor: 1, mobile: true });
        await page.waitFor(`document.querySelector("#header .athena-menu.is-tabs")`);
        await new Promise(resolve => setTimeout(resolve, 250));
        assert.equal(await page.eval(`Math.round(document.querySelector("#header .athena-menu.is-tabs").getBoundingClientRect().bottom)`), 800, "the tabs are at the bottom");
        assert.equal(await page.eval(`document.documentElement.scrollWidth - document.documentElement.clientWidth`), 0);
    };

    test("the Aegis theme (ATH-93): the default, dark until a mode is chosen; the frame of a theme", { timeout: 240000 }, () => withPage("/forms", async page => {
        await page.waitFor(`document.querySelector(".page-title") && document.querySelector("form input")`, { timeout: 90000 });
        assert.equal(await page.eval(`document.documentElement.dataset.theme`), "aegis", "a new visitor sees Aegis");
        assert.equal(await page.eval(`document.documentElement.dataset.mode`), "dark", "dark while no mode was chosen");
        assert.equal(await page.eval(`getComputedStyle(document.querySelector(".demo-block > h2"), "::before").content`), '"//\u00a0" / ""', "the mark before a section title is not read out");
        await checkFrame(page, "aegis");
    }));

    test("the Studio theme (ATH-80): a header on one line that stays on top, tabs at the bottom of a phone, readable", { timeout: 240000 }, () => withPage("/forms", async page => {
        await reload(page, `localStorage.setItem("athena.demo.appearance", JSON.stringify({ theme: "studio" }))`);
        await page.waitFor(`document.querySelector(".page-title") && document.querySelector("form input")`, { timeout: 90000 });
        assert.equal(await page.eval(`document.documentElement.dataset.theme`), "studio");
        await checkFrame(page, "studio");
    }));

    test("the overview (ATH-93): a live window that streams, the pages as cards with a link each, no overflow on a phone", { timeout: 240000 }, () => withPage("/", async page => {
        await page.waitFor(`document.querySelector(".demo-live .athena-status-line.is-ok")`, { timeout: 90000 });
        assert.equal(await page.eval(`document.querySelector(".demo-live").getAttribute("role")`), "group");
        assert.equal(await page.eval(`document.getElementById(document.querySelector(".demo-live").getAttribute("aria-labelledby")).textContent`), "live · /api/metrics", "the window is named by its title");
        const links = await page.eval(`[...document.querySelectorAll(".demo-pages a")].map(a => a.getAttribute("href"))`);
        assert.equal(links.length, 8);
        assert.ok(links.every(href => href.startsWith("#/")), "only pages of the demo");
        const { readFileSync } = await import("node:fs");
        const exported = Object.keys(JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).exports);
        const tags = await page.eval(`[...document.querySelectorAll(".demo-pages .athena-tag")].map(t => t.textContent)`);
        assert.equal(tags.length, 9, "one tag per entry, two on Widgets and board");
        for (const tag of tags) assert.ok(exported.includes(tag.replace("athena-ui-js/", "./")), `${tag} is an export of the package`);
        await page.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 800, deviceScaleFactor: 1, mobile: true });
        await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
        await new Promise(resolve => setTimeout(resolve, 300));
        assert.equal(await page.eval(`matchMedia("(pointer: coarse)").matches`), true, "the emulation is a touch screen");
        assert.equal(await page.eval(`document.documentElement.scrollWidth - document.documentElement.clientWidth`), 0);
        const small = await page.eval(`[...document.querySelectorAll(".demo-pages a, .demo-hero-actions a")].filter(a => a.getBoundingClientRect().height < 44).length`);
        assert.equal(small, 0, "the links of the cards and the buttons are 44 px high");
    }));

    test("the router with keepPage (ATH-52): the Navigation page stays, busy, until the slow page is ready; without it the page is blank meanwhile", { timeout: 240000 }, () => withPage("/navigation", async page => {
        const open = label => page.eval(`[...document.querySelectorAll(".athena-button")].find(button => button.textContent === ${JSON.stringify(label)}).click()`);
        const state = () => page.eval(`(() => { const w = document.getElementById("wrapper"); return [location.hash, document.querySelector(".page-title")?.textContent ?? "", w.getAttribute("aria-busy")]; })()`);
        await page.waitFor(`[...document.querySelectorAll(".athena-button")].some(button => button.textContent === "Open it with keepPage")`, { timeout: 90000 });
        await open("Open it with keepPage");
        await new Promise(resolve => setTimeout(resolve, 600));
        assert.deepEqual(await state(), ["#/slow", "Navigation", "true"], "kept and busy");
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "A slow page"`, { timeout: 20000 });
        assert.equal((await state())[2], null, "not busy any more");
        await page.eval(`location.hash = "#/navigation"`);
        await page.waitFor(`[...document.querySelectorAll(".athena-button")].some(button => button.textContent === "Open the slow page")`, { timeout: 20000 });
        await open("Open the slow page");
        await new Promise(resolve => setTimeout(resolve, 300));
        assert.deepEqual(await state(), ["#/slow", "", null], "blank without keepPage");
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "A slow page"`, { timeout: 20000 });
    }));

    test("widgets: a statistic fits its widget at the default size", { timeout: 240000 }, () => withPage("/widgets", async page => {
        await page.waitFor(`document.querySelectorAll("#dashboard .widget .stat").length === 2`, { timeout: 90000 });
        const over = await page.eval(`[...document.querySelectorAll("#dashboard .widget .stat")].map(stat => stat.parentElement.scrollHeight - stat.parentElement.clientHeight)`);
        assert.deepEqual(over, [0, 0]);
    }));

    test("widgets on a touch screen: every control is at least 44 px, and the corner resizes", { timeout: 240000 }, () => withPage("/widgets", async page => {
        await page.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 800, deviceScaleFactor: 1, mobile: true });
        await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
        await page.waitFor(`document.querySelectorAll("#dashboard .widget").length === 5`, { timeout: 90000 });
        assert.equal(await page.eval(`matchMedia("(pointer: coarse)").matches`), true, "the emulation is a touch screen");
        // not a click at coordinates: while the emulated phone lays the page out again, the fixed tab bar can be where the button was a moment ago
        await page.eval(`[...document.querySelectorAll("#widget-bar button")].find(button => button.textContent === "Edit mode: off").click()`);
        await page.waitFor(`document.getElementById("dashboard").classList.contains("is-editable")`);
        const small = await page.eval(`[...document.querySelectorAll("#dashboard .widget-handle, #dashboard .widget-action, #dashboard .widget-resize")]
            .map(node => ({ name: node.className, box: node.getBoundingClientRect() })).filter(({ box }) => box.width && (box.width < 44 || box.height < 44)).map(({ name, box }) => name + " " + box.width + "x" + box.height)`);
        assert.deepEqual(small, []);
        const shown = await page.eval(`[...document.querySelector('#dashboard [data-widget-id="hosts"]').querySelectorAll(".widget-resize")].filter(node => node.getBoundingClientRect().width).map(node => node.dataset.dir)`);
        assert.deepEqual(shown, ["se"]);
        const outside = await page.eval(`[...document.querySelectorAll("#dashboard .widget")].filter(widget => [...widget.querySelectorAll(".widget-action, .widget-handle")].some(node => node.getBoundingClientRect().right > widget.getBoundingClientRect().right + 1)).map(widget => widget.dataset.widgetId)`);
        assert.deepEqual(outside, [], "no button is cut off");
    }));

    test("sign in: a wrong password is told in the form, a right one opens the page that was asked for, and the cookie is out of reach of scripts", { timeout: 240000 }, () => withPage("/admin", async page => {
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "Account"`, { timeout: 90000 });
        assert.match(await page.eval("location.hash"), /^#\/account\?next=%2Fadmin/, "sent to sign in, with the place to come back to");
        await page.waitFor(`document.querySelector("input[name=username]")`);
        await page.fill("input[name=username]", "admin");
        await page.fill("input[name=password]", "not-the-password");
        await page.eval(`document.querySelector("form.athena-form").requestSubmit()`);
        await page.waitFor(`document.querySelector(".form-message")?.textContent.includes("Wrong user name or password")`);
        await page.fill("input[name=password]", "admin-pass");
        await page.eval(`document.querySelector("form.athena-form").requestSubmit()`);
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "Administration"`, { timeout: 60000 });
        assert.equal(await page.eval("location.hash"), "#/admin", "back where the person wanted to go");
        await page.waitFor(`document.querySelector(".menu-avatar")`);
        assert.ok(!(await page.eval("document.cookie")).includes("athena_demo"), "the session cookie is HttpOnly");
        await page.waitFor(`document.body.textContent.includes("Server numbers") && document.body.textContent.includes("Node.js")`);
        // sign out through the user menu
        await page.eval(`document.querySelector("[data-id=user]").click()`);
        await page.clickText("Sign out");
        await page.waitFor(`!document.querySelector(".menu-avatar") && location.hash === "#/"`);
        page.problems.length = 0;   // the sign in attempt with the wrong password is a 401 of the server, which Chrome may log as a failed request
    }));

    test("a viewer is turned away from the admin page by the router, and the server says no as well", { timeout: 240000 }, () => withPage("/account", async page => {
        await page.waitFor(`document.querySelector("input[name=username]")`);
        await page.fill("input[name=username]", "demo");
        await page.fill("input[name=password]", "demo-pass");
        await page.eval(`document.querySelector("form.athena-form").requestSubmit()`);
        await page.waitFor(`document.body.textContent.includes("You are signed in")`);
        await page.eval(`location.hash = "#/admin"`);
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "Not allowed"`);
        const status = await page.eval(`fetch("/api/admin/stats", { credentials: "same-origin" }).then(r => r.status)`);
        assert.equal(status, 403, "the server checks the role too");
        page.problems.length = 0;   // the 403 is on purpose
    }));

    test("dialogs: opens as a modal, Esc closes it, the focus returns; typing the name confirms a deletion", { timeout: 240000 }, () => withPage("/dialogs", async page => {
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "Dialogs and feedback"`, { timeout: 90000 });
        await page.clickText("Open small");
        await page.waitFor(`document.querySelector("dialog.dialog[open]")?.matches(":modal")`);
        assert.ok(await page.eval(`document.activeElement.closest("dialog") !== null`), "the focus is inside the dialog");
        assert.ok(await page.eval(`getComputedStyle(document.querySelector("dialog.dialog")).width === "360px" || document.querySelector("dialog.dialog").getBoundingClientRect().width <= 360.5`), "the small width");
        await page.press("Escape", "Escape", 27);
        await page.waitFor(`!document.querySelector("dialog.dialog[open]")`);
        assert.ok((await page.eval(`document.activeElement.textContent`)).includes("Open small"), "the focus went back to the button");

        await page.clickText("Delete (type to confirm)");
        await page.waitFor(`document.querySelector("dialog.dialog[open] .confirm-input")`);
        await page.clickText("Delete", "dialog.dialog");
        await page.waitFor(`document.querySelector("dialog.dialog .field-error")?.textContent === "The text does not match."`);
        await page.fill("dialog.dialog .confirm-input", "host-00042");
        await page.clickText("Delete", "dialog.dialog");
        await page.waitFor(`!document.querySelector("dialog.dialog[open]") && document.querySelector(".toast-container")?.textContent.includes("Deleted")`);
    }));

    test("confirmations with the keyboard: Enter cancels a dangerous one, deleting takes a deliberate step (ATH-58)", { timeout: 240000 }, () => withPage("/dialogs", async page => {
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "Dialogs and feedback"`, { timeout: 90000 });
        // a real Enter, with its text: without it Chrome does not press the button
        const enter = async () => {
            const key = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 };
            await page.send("Input.dispatchKeyEvent", { type: "keyDown", ...key, text: "\r" });
            await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
        };
        await page.eval(`(() => { const opener = document.createElement("button"); opener.id = "opener"; opener.textContent = "opener"; document.querySelector(".page-title").after(opener); })()`);
        const open = async options => {
            await page.eval(`(async () => {
                const { showConfirm } = await import("/athena/dialog.js");
                document.getElementById("opener").focus();
                window.__answer = "open";
                showConfirm({ message: "Sure?", confirmText: "Delete", ...${JSON.stringify(options)} }).then(value => { window.__answer = value; });
            })()`);
            await page.waitFor(`document.querySelector("dialog.dialog[open]")`);
        };
        const answered = async value => {
            await page.waitFor(`window.__answer === ${value} && !document.querySelector("dialog.dialog")`, { timeout: 10000 });
            assert.equal(await page.eval(`document.activeElement.id`), "opener", "the focus went back to the opener");
        };
        const focus = () => page.eval(`document.activeElement.className + " " + document.activeElement.textContent`);

        await open({ danger: true });
        assert.match(await focus(), /button-secondary.*Cancel/, "Cancel has the first focus");
        await enter();
        await answered(false);

        await open({ danger: true });
        await page.press("Tab", "Tab", 9);
        assert.match(await focus(), /button-danger.*Delete/);
        await enter();
        await answered(true);

        await open({ danger: true });
        await page.press("Escape", "Escape", 27);
        await answered(false);

        await open({ danger: true, typeToConfirm: "prod" });
        assert.match(await focus(), /confirm-input/, "the text field has the first focus");
        await page.type("pro");
        await enter();
        assert.equal(await page.eval(`window.__answer`), "open", "Enter in the field does not delete");
        await page.eval(`document.querySelector("dialog.dialog .button-danger").focus()`);
        await enter();
        await page.waitFor(`document.querySelector("dialog.dialog .field-error")?.textContent === "The text does not match."`);
        assert.equal(await page.eval(`window.__answer`), "open", "a mismatch leaves the dialog open");
        await page.type("d");      // the focus is back in the field
        await page.eval(`document.querySelector("dialog.dialog .button-danger").focus()`);
        await enter();
        await answered(true);

        await open({});
        assert.match(await focus(), /button-primary.*Delete/, "a harmless confirmation still starts on the confirm button");
        await enter();
        await answered(true);
    }));

    test("the form dialog keeps what the server says: not signed in, then a bad name", { timeout: 240000 }, () => withPage("/dialogs", async page => {
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "Dialogs and feedback"`, { timeout: 90000 });
        await page.clickText("Add a host");
        await page.waitFor(`document.querySelector("dialog.dialog[open] input")`);
        await page.fill("dialog.dialog input", "host-brand-new");
        await page.eval(`document.querySelector("dialog.dialog form").requestSubmit()`);
        await page.waitFor(`document.querySelector("dialog.dialog .form-message")?.textContent.includes("Sign in to add a host")`);
        assert.ok(await page.eval(`Boolean(document.querySelector("dialog.dialog[open]"))`), "the dialog stays open after an error");
        await page.press("Escape", "Escape", 27);
        await page.waitFor(`!document.querySelector("dialog.dialog[open]")`);
        page.problems.length = 0;   // the 401 is on purpose
    }));

    test("tables: a page from the server, a filter, and 100,000 rows that scroll", { timeout: 240000 }, () => withPage("/tables", async page => {
        await page.waitFor(`document.querySelector("#hosts-pages tbody tr td")?.textContent === "1"`, { timeout: 90000 });
        assert.equal(await page.eval(`document.querySelectorAll("#hosts-pages tbody tr").length`), 10, "one page of ten");
        await page.fill("#hosts-pages .athena-table-filter", "freebsd");
        await page.waitFor(`[...document.querySelectorAll("#hosts-pages tbody tr")].length > 0 && [...document.querySelectorAll("#hosts-pages tbody tr")].every(tr => tr.children[2]?.textContent === "FreeBSD")`);
        // the long list: only a window is in the page, and a far away place is asked for
        await page.waitFor(`document.querySelector("#hosts-virtual tbody tr td")?.textContent === "1"`, { timeout: 90000 });
        const rows = await page.eval(`document.querySelectorAll("#hosts-virtual tbody tr").length`);
        assert.ok(rows < 60, `only a window of rows: ${rows}`);
        await page.eval(`(() => { const box = document.querySelector("#hosts-virtual .athena-table-scroll"); box.scrollTop = 34 * 50000; box.dispatchEvent(new Event("scroll")); })()`);
        await page.waitFor(`[...document.querySelectorAll("#hosts-virtual tbody tr td:first-child")].some(td => td.textContent === "50001")`, { timeout: 60000 });
        assert.ok(await page.eval(`document.querySelector("#hosts-virtual .athena-table-scroll").scrollHeight > 34 * 99000`), "the scroll bar is as long as the whole list");
    }));

    test("charts: the live chart grows, zooms with the keyboard and hides a series", { timeout: 240000 }, () => withPage("/charts", async page => {
        await page.waitFor(`document.querySelector("svg .chart-line")`, { timeout: 90000 });
        // The line has its 300 points soon, and then it moves: the newest row of the table of values is a new time every second
        const newest = () => page.eval(`document.querySelector("details.chart-data tbody tr:last-child th")?.textContent`);
        await page.waitFor(`document.querySelector("details.chart-data tbody tr:last-child th")?.textContent`);
        const first = await newest();
        await until(async () => (await newest()) !== first, { timeout: 60000, message: "a new point" });
        await page.eval(`document.querySelector("svg .chart-hit").focus()`);
        await page.press("+", "Equal", 187);
        await page.waitFor(`document.querySelector("svg .chart-reset")`);
        await page.press("0", "Digit0", 48);
        await page.waitFor(`!document.querySelector("svg .chart-reset")`);
        await page.eval(`document.querySelector("svg .chart-legend-item").dispatchEvent(new MouseEvent("click", { bubbles: true }))`);
        assert.ok(await page.eval(`document.querySelector("svg .chart-hidden") !== null`), "a series is hidden");
    }));

    test("themes: a theme and a mode are chosen, kept, and applied before the page is drawn on the next visit", { timeout: 240000 }, () => withPage("/themes", async page => {
        await page.waitFor(`document.querySelector(".theme-picker")`, { timeout: 90000 });
        await page.click(`.theme-picker-theme [data-id=ocean]`);
        await page.click(`.theme-picker-mode [data-id=dark]`);
        await page.waitFor(`document.documentElement.dataset.theme === "ocean" && document.documentElement.dataset.mode === "dark"`);
        assert.equal(await page.eval(`getComputedStyle(document.body).backgroundColor`), "rgb(8, 24, 30)", "the dark colours of the ocean theme");
        await page.goto(`${base}/?again#/about`);
        assert.equal(await page.eval(`document.documentElement.dataset.theme + "/" + document.documentElement.dataset.mode`), "ocean/dark", "remembered");
        await page.waitFor(`document.querySelector(".page-title")`);
        await page.eval(`localStorage.clear()`);
    }));

    test("popovers: the dropdown opens, a real click outside closes it, Esc returns the focus; a tooltip shows on a real hover", { timeout: 240000 }, () => withPage("/navigation", async page => {
        await page.waitFor(`document.querySelector(".dropdown-toggle")`, { timeout: 90000 });
        const open = () => page.eval(`document.querySelector(".dropdown-menu").matches(":popover-open")`);
        await page.clickText("Actions▾");
        await page.waitFor(`document.querySelector(".dropdown-menu").matches(":popover-open")`);
        assert.equal(await page.eval(`document.querySelector(".dropdown-toggle").getAttribute("aria-expanded")`), "true");
        // the menu sits right below the button, in the window
        const place = await page.eval(`(() => { const t = document.querySelector(".dropdown-toggle").getBoundingClientRect(); const m = document.querySelector(".dropdown-menu").getBoundingClientRect(); return { dy: Math.round(m.top - t.bottom), dx: Math.round(m.left - t.left), inside: m.left >= 0 && m.right <= innerWidth && m.bottom <= innerHeight }; })()`);
        assert.ok(place.dy >= 0 && place.dy < 12 && Math.abs(place.dx) < 4 && place.inside, `placed next to the button: ${JSON.stringify(place)}`);
        // a real click somewhere else is a light dismiss
        await page.click(".page-title");
        await page.waitFor(`!document.querySelector(".dropdown-menu").matches(":popover-open")`);
        assert.equal(await page.eval(`document.querySelector(".dropdown-toggle").getAttribute("aria-expanded")`), "false");
        // click the button again: it opens (and the click on the button is not a click outside that closes it at once)
        await page.clickText("Actions▾");
        await page.waitFor(`document.querySelector(".dropdown-menu").matches(":popover-open")`);
        await page.press("ArrowDown", "ArrowDown", 40);
        await page.waitFor(`document.activeElement?.classList.contains("dropdown-item")`);
        await page.press("Escape", "Escape", 27);
        await page.waitFor(`!document.querySelector(".dropdown-menu").matches(":popover-open")`);
        assert.ok(await page.eval(`document.activeElement === document.querySelector(".dropdown-toggle")`), "the focus is back on the button");
        assert.equal(await open(), false);
        // the tooltip: a real mouse over the button
        const box = await page.eval(`(() => { const b = [...document.querySelectorAll("button")].find(x => x.querySelector(".button-text")?.textContent === "Hover or focus me"); b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: box.x, y: box.y });
        await page.waitFor(`document.querySelector(".tooltip-text").matches(":popover-open")`);
        assert.ok(await page.eval(`document.querySelector(".tooltip-text").getBoundingClientRect().bottom <= [...document.querySelectorAll("button")].find(x => x.querySelector(".button-text")?.textContent === "Hover or focus me").getBoundingClientRect().top + 1`), "above the button");
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2 });
        await page.waitFor(`!document.querySelector(".tooltip-text").matches(":popover-open")`);
    }));

    test("motion: things move when motion is on, stand still when it is off, and the switch is respected by the page change", { timeout: 240000 }, () => withPage("/motion", async page => {
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "Motion"`, { timeout: 90000 });
        // An animation of 200 ms can be over between two looks: count the calls of Element.animate instead
        await page.eval(`(() => { window.__animated = 0; const real = Element.prototype.animate; Element.prototype.animate = function (...args) { window.__animated++; return real.apply(this, args); }; })()`);
        const animated = () => page.eval("window.__animated");
        // Wait for the effect of a click, never read the counter right after it: under load (this test came right after the browser suite) the handler can
        // run a moment after the click was reported, and the old reads of the counter failed there although the page was right.
        const waitAnimated = (calls, more, what) => page.waitFor(`window.__animated - ${calls} >= ${more}`, { timeout: 15000 }).catch(() => assert.fail(what));
        const items = () => page.eval(`document.querySelectorAll(".motion-item").length`);
        // full motion: the choice is on <html>, the tokens follow
        await page.eval(`(() => { const select = document.querySelector("select[name=motion]"); select.value = "full"; select.dispatchEvent(new Event("change", { bubbles: true })); })()`);
        await page.waitFor(`document.documentElement.dataset.motion === "full"`);
        assert.match(await page.eval(`document.getElementById("motion-status").textContent`), /off: everything below moves/);
        assert.equal(await page.eval(`getComputedStyle(document.documentElement).getPropertyValue("--athena-duration-base").trim()`), "200ms");
        // a list: shuffled, the rows slide
        let calls = await animated();
        await page.clickText("Add one");                      // a new row fades in, the others slide down
        await waitAnimated(calls, 1, "the list animates");
        calls = await animated();
        // stagger: every chip has its own animation, one after the other
        await page.clickText("Play");
        await waitAnimated(calls, 8, "eight chips, eight animations");
        calls = await animated();
        // a spring, and a tween that counts
        await page.clickText("Move");
        await waitAnimated(calls, 1, "the spring animates");
        const before = await page.eval(`document.querySelector(".stat-value").textContent`);
        await page.clickText("Count");
        await page.waitFor(`document.querySelector(".stat-value").textContent.trim() !== "0" && document.querySelector(".stat-value").textContent !== ${JSON.stringify(before)}`, { timeout: 15000 });
        // a dialog fades: after Close it is still there for a moment, then gone
        await page.clickText("Open a dialog");
        await page.waitFor(`document.querySelector("dialog.dialog[open]")`);
        await page.press("Escape", "Escape", 27);
        await page.waitFor(`!document.querySelector("dialog.dialog[open]")`);
        await page.waitFor(`!document.querySelector("dialog.dialog")`, { timeout: 5000 });
        // a page change is a view transition when motion is on
        await page.eval(`(() => { window.__transitions = 0; const real = document.startViewTransition.bind(document); document.startViewTransition = update => { window.__transitions++; return real(update); }; })()`);
        await page.eval(`location.hash = "#/about"`);
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "About this demo"`);
        assert.ok((await page.eval("window.__transitions")) >= 1, "the page change was a view transition");

        // reduced motion: nothing moves, and the page change is not a view transition
        await page.eval(`location.hash = "#/motion"`);
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "Motion"`);
        await page.eval(`(() => { const select = document.querySelector("select[name=motion]"); select.value = "reduce"; select.dispatchEvent(new Event("change", { bubbles: true })); })()`);
        await page.waitFor(`document.documentElement.dataset.motion === "reduce"`);
        assert.match(await page.eval(`document.getElementById("motion-status").textContent`), /ON: nothing below moves/);
        assert.equal(await page.eval(`getComputedStyle(document.documentElement).getPropertyValue("--athena-duration-base").trim()`), "0ms");
        // The page change above ran as a view transition (motion was still on). A click at coordinates can hit nothing then: the overlay of the transition
        // takes it, or the page is still being scrolled to the top. That failed on CI (the new row never came). This half is about what moves, not
        // about clicking, so the buttons are pressed themselves. The wait for the new row below proves that the presses did something.
        await page.waitFor(`!document.documentElement.getAnimations({ subtree: true }).some(animation => String(animation.effect?.pseudoElement ?? "").startsWith("::view-transition"))`, { timeout: 15000 });
        const press = text => page.eval(`[...document.querySelectorAll("button")].find(button => button.textContent.trim() === ${JSON.stringify(text)}).click()`);
        calls = await animated();
        const rows = await items();
        await press("Add one");
        await page.waitFor(`document.querySelectorAll(".motion-item").length === ${rows + 1}`, { timeout: 15000 });
        await press("Play");
        await press("Move");
        // "nothing moved" can only be asserted once the click has had its effect: the new row is there; then one more turn of the event loop
        await page.eval(`new Promise(resolve => setTimeout(resolve, 0))`);
        assert.equal(await animated(), calls, "reduced: nothing is animated (no call of Element.animate)");
        const count = await page.eval("window.__transitions");
        await page.eval(`location.hash = "#/about"`);
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "About this demo"`);
        assert.equal(await page.eval("window.__transitions"), count, "reduced: no view transition");
    }));

    test("motion: the timeline is drawn where its slider is, and a sprite plays a state when asked (ATH-15)", { timeout: 240000 }, () => withPage("/motion", async page => {
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "Motion"`, { timeout: 90000 });
        const opacity = index => page.eval(`Number(getComputedStyle(document.querySelectorAll(".motion-piece")[${index}]).opacity)`);
        assert.equal(await opacity(2), 1, "the page opens at the end: every piece is in");
        await page.eval(`(() => { const s = document.getElementById("motion-scrub"); s.value = "0"; s.dispatchEvent(new Event("input", { bubbles: true })); })()`);
        assert.equal(await opacity(2), 0, "at the start the third piece waits for its turn (fill both)");
        assert.equal(await opacity(0), 0, "and the first starts hidden");
        // reduced motion (the tests run like that): Play jumps to the end at once, the slider follows
        await page.eval(`[...document.querySelectorAll("button")].filter(button => button.textContent.trim() === "Play")[1].click()`);
        await page.waitFor(`document.getElementById("motion-scrub").value === "1000"`, { timeout: 5000 });
        // the sprites: named images, the size of three frames; under reduced motion a state shows its still frame and nothing moves
        assert.equal(await page.eval(`document.getElementById("motion-sprite-ball").getAttribute("aria-label")`), "A bouncing ball");
        assert.equal(await page.eval(`getComputedStyle(document.getElementById("motion-sprite-ball")).height`), "96px");
        await page.eval(`[...document.querySelectorAll("button")].find(button => button.textContent.trim() === "Bounce").click()`);
        assert.equal(await page.eval(`document.getElementById("motion-sprite-ball").getAnimations().length`), 0, "reduced motion: the ball stands still");
        // with motion on it moves
        await page.eval(`document.documentElement.dataset.motion = "full"`);
        await page.eval(`[...document.querySelectorAll("button")].find(button => button.textContent.trim() === "Bounce").click()`);
        await page.waitFor(`document.getElementById("motion-sprite-ball").getAnimations().length === 1`, { timeout: 5000 });
        await page.eval(`document.documentElement.dataset.motion = "reduce"`);
    }));

    test("media: the video loads its length and captions, the keyboard works it, the audio player has no picture (ATH-50)", { timeout: 240000 }, () => withPage("/media", async page => {
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "Media"`, { timeout: 90000 });
        await page.waitFor(`!document.querySelector("#media-video .athena-media-seek").disabled`, { timeout: 30000 });
        assert.equal(await page.eval(`Math.round(document.querySelector("#media-video video").duration)`), 6, "the length of the video (written by make-media.mjs)");
        assert.equal(await page.eval(`document.querySelector("#media-video .athena-media-time").textContent`), "0:00 / 0:06");
        assert.equal(await page.eval(`[...document.querySelector("#media-video video").textTracks].map(track => track.mode).join()`), "showing,disabled", "English captions");
        assert.ok(await page.eval(`!document.querySelector("#media-video video").hasAttribute("autoplay") && document.querySelector("#media-video video").paused`), "it does not start by itself");
        // keys: C turns the captions off, L skips, M mutes
        await page.eval(`document.querySelector("#media-video .athena-media-button").focus()`);
        await page.press("c", "KeyC", 67);
        await page.waitFor(`document.querySelector("#media-video .athena-media-captions select").value === "-1"`, { timeout: 5000 });
        await page.press("l", "KeyL", 76);
        await page.waitFor(`document.querySelector("#media-video video").currentTime > 5.5`, { timeout: 5000 });
        await page.press("m", "KeyM", 77);
        await page.waitFor(`document.querySelector("#media-video video").muted`, { timeout: 5000 });
        assert.equal(await page.eval(`document.querySelector("#media-audio audio") !== null && !document.querySelector("#media-audio .athena-media-stage")`), true, "audio: no picture");
        await page.waitFor(`!document.querySelector("#media-audio .athena-media-seek").disabled`, { timeout: 30000 });
        assert.equal(await page.eval(`document.querySelector("#media-audio .athena-media-time").textContent`), "0:00 / 0:02");
    }));

    test("board: a real drag moves a card, the keyboard moves one, a refused move goes back, a column folds, and the other cards keep the focus when one is added", { timeout: 240000 }, () => withPage("/board", async page => {
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "Board"`, { timeout: 90000 });
        await page.waitFor(`document.querySelectorAll("#board .board-card").length === 6`);
        const lane = id => page.eval(`[...document.querySelectorAll('#board .board-cards[data-column-id="${id}"] .board-card')].map(card => card.dataset.cardId).join()`);
        assert.equal(await lane("todo"), "T-1,T-2,T-3");
        // a real mouse drag of T-1 by its body into the Doing column (about two columns to the right)
        const columnWidth = await page.eval(`document.querySelector('#board .board-column').getBoundingClientRect().width + 16`);
        await page.drag('#board [data-card-id="T-1"]', columnWidth, 10);
        await page.waitFor(`document.querySelectorAll("#board .board-card.is-pending").length === 0`, { timeout: 10000 });
        assert.ok((await lane("doing")).includes("T-1"), `T-1 is in Doing: ${await lane("doing")}`);
        assert.equal(await page.eval(`document.querySelectorAll(".board-card.is-ghost, .board-placeholder").length`), 0, "no ghost and no placeholder are left");
        assert.ok((await page.eval(`document.getElementById("board-log").textContent`)).includes("T-1: todo 1 to doing"), "the application was told");
        // the keyboard: focus T-2, Space picks it up, ArrowRight moves it to Doing, Enter drops it
        await page.eval(`document.querySelector('#board [data-card-id="T-2"]').focus()`);
        await page.press(" ", "Space", 32);
        await page.waitFor(`document.querySelector('#board [data-card-id="T-2"]').classList.contains("is-picked")`);
        await page.press("ArrowRight", "ArrowRight", 39);
        await page.press("Enter", "Enter", 13);
        await page.waitFor(`!document.querySelector('#board [data-card-id="T-2"]').classList.contains("is-picked")`);
        await page.waitFor(`document.querySelectorAll("#board .board-card.is-pending").length === 0`, { timeout: 10000 });
        assert.ok((await lane("doing")).includes("T-2"), `T-2 moved by the keyboard: ${await lane("doing")}`);
        assert.equal(await page.eval(`document.activeElement.dataset.cardId`), "T-2", "the focus stays on the card that moved");
        // a refused move: T-3 (needs a review) to Done: three columns to the right with the keyboard; the server says no after half a second
        await page.eval(`document.querySelector('#board [data-card-id="T-3"]').focus()`);
        await page.press(" ", "Space", 32);
        for (let i = 0; i < 3; i++) await page.press("ArrowRight", "ArrowRight", 39);
        await page.press("Enter", "Enter", 13);
        await page.waitFor(`document.getElementById("board-log").textContent.includes("T-3: the server refused")`, { timeout: 10000 });
        await page.waitFor(`document.querySelectorAll("#board .board-card.is-pending").length === 0`, { timeout: 10000 });
        assert.equal(await lane("todo"), "T-3", "the refused card is back in To do");
        assert.ok((await page.eval(`document.querySelector("#board").nextElementSibling.textContent`)).includes("could not be moved"), "and a screen reader is told");
        // folding a column
        await page.eval(`document.querySelector('#board .board-column[data-column-id="done"] .board-fold').click()`);
        assert.equal(await page.eval(`document.querySelector('#board .board-cards[data-column-id="done"]').hidden`), true);
        // adding a card keeps the elements and the focus of the others
        // (the button is pressed from the script: a real click would move the focus to the button itself)
        await page.eval(`document.querySelector('#board [data-card-id="T-3"]').focus(); window.__kept = document.querySelector('#board [data-card-id="T-3"]'); [...document.querySelectorAll("button")].find(button => button.textContent.trim() === "Add card").click()`);
        await page.waitFor(`document.querySelectorAll("#board .board-card").length === 7`);
        assert.equal(await page.eval(`window.__kept === document.querySelector('#board [data-card-id="T-3"]') && document.activeElement === window.__kept`), true, "the same element, still focused");
    }));

    test("widgets: a real drag moves a widget, a real resize changes its size, the layout is saved and survives a reload", { timeout: 240000 }, () => withPage("/widgets", async page => {
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "Widgets"`, { timeout: 90000 });
        await page.waitFor(`document.querySelectorAll("#dashboard .widget").length === 5`);
        await page.waitFor(`document.querySelector('#dashboard [data-widget-id="hosts"] .stat')`, { timeout: 30000 });
        const column = id => page.eval(`getComputedStyle(document.querySelector('#dashboard [data-widget-id="${id}"]')).gridColumnStart`);
        const span = id => page.eval(`getComputedStyle(document.querySelector('#dashboard [data-widget-id="${id}"]')).gridColumnEnd`);
        const stride = await page.eval(`(() => { const columns = getComputedStyle(document.getElementById("dashboard")).gridTemplateColumns.split(" "); return parseFloat(columns[0]) + 12; })()`);
        assert.equal(await page.eval(`getComputedStyle(document.querySelector('#dashboard .widget-handle')).display`), "none", "no handles until edit mode");
        await page.clickText("Edit mode: off");
        await page.waitFor(`document.getElementById("dashboard").classList.contains("is-editable")`);
        assert.equal(await column("hosts"), "1");
        // a real drag by the handle, one column to the right
        await page.drag('#dashboard [data-widget-id="hosts"] .widget-handle', stride + 4, 0);
        await page.waitFor(`getComputedStyle(document.querySelector('#dashboard [data-widget-id="hosts"]')).gridColumnStart === "2"`);
        // a real resize by the south-east corner, one column wider
        const before = await span("hosts");
        await page.drag('#dashboard [data-widget-id="hosts"] .widget-resize-se', stride + 4, 0);
        await page.waitFor(`getComputedStyle(document.querySelector('#dashboard [data-widget-id="hosts"]')).gridColumnEnd !== ${JSON.stringify(before)}`);
        // saved
        const saved = JSON.parse(await page.eval(`localStorage.getItem("athena-demo-dashboard")`));
        assert.equal(saved.version, 1);
        const hosts = saved.widgets.find(widget => widget.id === "hosts");
        const place = Object.values(hosts.layouts)[0];
        assert.equal(place.x, 1);
        assert.equal(place.w, 4);
        // undo is a button; it puts the size back
        await page.clickText("Undo");
        await page.waitFor(`getComputedStyle(document.querySelector('#dashboard [data-widget-id="hosts"]')).gridColumnEnd === ${JSON.stringify(before)}`);
        await page.clickText("Redo");
        await page.waitFor(`getComputedStyle(document.querySelector('#dashboard [data-widget-id="hosts"]')).gridColumnEnd !== ${JSON.stringify(before)}`);
        // adding a widget with the button
        await page.clickText("Add clock");
        await page.waitFor(`document.querySelectorAll("#dashboard .widget").length === 6`);
        // keyboard: the handle of a widget, Space, ArrowDown ... Enter
        await page.eval(`document.querySelector('#dashboard [data-widget-id="alerts"] .widget-handle').focus()`);
        await page.press(" ", "Space", 32);
        await page.waitFor(`document.querySelector('#dashboard [data-widget-id="alerts"] .widget-handle').getAttribute("aria-pressed") === "true"`);
        await page.press("Escape", "Escape", 27);
        await page.waitFor(`!document.querySelector('#dashboard [data-widget-id="alerts"] .widget-handle').hasAttribute("aria-pressed")`);
        // a locked widget has no handle
        assert.equal(await page.eval(`getComputedStyle(document.querySelector('#dashboard [data-widget-id="pinned"] .widget-handle')).display`), "none");
        // the layout comes back after a reload
        await reload(page);
        await page.waitFor(`document.querySelectorAll("#dashboard .widget").length === 6`, { timeout: 90000 });
        assert.equal(await column("hosts"), "2");
    }));

    test("widgets: a widget is dragged from the gallery onto the dashboard with a real mouse", { timeout: 240000 }, () => withPage("/widgets", async page => {
        await page.waitFor(`document.querySelectorAll("#dashboard .widget").length === 5`, { timeout: 90000 });
        await page.waitFor(`document.querySelector("#widget-gallery button")`);
        const [dx, dy] = await page.eval(`(() => { document.getElementById("widget-gallery").scrollIntoView(); const from = document.querySelector('#widget-gallery [data-widget-type="clock"]').getBoundingClientRect(); const to = document.getElementById("dashboard").getBoundingClientRect(); return [to.left + to.width / 2 - (from.left + from.width / 2), to.top + 40 - (from.top + from.height / 2)]; })()`);
        await page.drag('#widget-gallery [data-widget-type="clock"]', dx, dy);
        await page.waitFor(`document.querySelectorAll("#dashboard .widget").length === 6`);
        await new Promise(resolve => setTimeout(resolve, 300));
        assert.equal(await page.eval(`document.querySelectorAll("#dashboard .widget").length`), 6, "one widget, not two");
        assert.equal(await page.eval(`document.querySelector("#dashboard .widget-placeholder")`), null);
    }));

    test("code: real typing in the editor closes brackets and keeps indentation, Tab indents and Escape then Tab leaves, undo works, locked lines refuse", { timeout: 240000 }, () => withPage("/code", async page => {
        await page.waitFor(`document.querySelector(".page-title")?.textContent === "Code"`, { timeout: 90000 });
        await page.waitFor(`document.querySelector("#code-editor textarea") && document.querySelectorAll("#code-editor .code-line").length > 5`, { timeout: 30000 });
        const value = () => page.eval(`document.querySelector("#code-editor textarea").value`);
        // blocks: the language picker redraws the block, the text of a comment stays text
        await page.eval(`(() => { const select = document.querySelector("select[name=language]"); select.value = "html"; select.dispatchEvent(new Event("change", { bubbles: true })); })()`);
        await page.waitFor(`document.querySelector("#code-shown .code-block-language")?.textContent === "HTML"`);
        assert.equal(await page.eval(`document.querySelectorAll("#code-shown .tok-tag").length > 0`), true);
        // go to the end of the text (a real click in the editor, then Ctrl+End) and type
        await page.click("#code-editor .code-editor-input");
        await page.press("End", "End", 35, 2);
        const before = await value();
        await page.type("foo(");
        assert.equal((await value()).slice(before.length), "foo()", "the bracket was closed by a real key press");
        await page.type("1");
        await page.press("Enter", "Enter", 13);
        assert.match((await value()).slice(before.length), /foo\(1\)?\n/, "Enter in the middle of a line breaks it");
        // Ctrl+Z takes back the last step, then Ctrl+Z again takes back the typing
        await page.press("z", "KeyZ", 90, 2);
        await page.press("z", "KeyZ", 90, 2);
        assert.ok((await value()).length < before.length + 8, "undo took steps back: " + JSON.stringify((await value()).slice(before.length)));
        // a line that is locked cannot be typed in: put the caret in line 1 and type
        await page.eval(`document.querySelector("#code-editor textarea").setSelectionRange(5, 5)`);
        const locked = await value();
        await page.type("zzz");
        assert.equal((await value()).split("\n")[0], locked.split("\n")[0], "the locked first line did not change");
        // Escape, then Tab, leaves the editor; a Tab without the Escape does not
        await page.eval(`document.querySelector("#code-editor textarea").setSelectionRange(document.querySelector("#code-editor textarea").value.length, document.querySelector("#code-editor textarea").value.length)`);
        await page.press("Tab", "Tab", 9);
        assert.equal(await page.eval(`document.activeElement === document.querySelector("#code-editor textarea")`), true, "Tab stays in the editor");
        await page.press("Escape", "Escape", 27);
        await page.press("Tab", "Tab", 9);
        assert.equal(await page.eval(`document.activeElement !== document.querySelector("#code-editor textarea")`), true, "Escape, then Tab, goes on to the next control");
        // find with a real Ctrl+F
        await page.click("#code-editor .code-editor-input");
        await page.press("f", "KeyF", 70, 2);
        await page.waitFor(`document.querySelector("#code-editor .code-find:not([hidden])")`);
        assert.equal(await page.eval(`document.activeElement.name`), "find");
        // the diff view
        await page.clickText("Split");
        await page.waitFor(`document.querySelector(".code-diff")?.dataset.mode === "split"`);
        assert.equal(await page.eval(`document.querySelectorAll(".code-diff-cell.is-added").length > 0`), true);
    }));

    test("navigation: the menu with groups inside groups works with the keyboard", { timeout: 240000 }, () => withPage("/navigation", async page => {
        await page.waitFor(`document.querySelector("[data-id=reports]")`, { timeout: 90000 });
        await page.eval(`document.querySelector("[data-id=reports]").focus()`);
        await page.press("ArrowDown", "ArrowDown", 40);
        await page.waitFor(`document.activeElement?.dataset.id === "daily"`);
        await page.press("ArrowDown", "ArrowDown", 40);
        await page.press("ArrowDown", "ArrowDown", 40);
        await page.waitFor(`document.activeElement?.dataset.id === "export"`);
        await page.press("ArrowRight", "ArrowRight", 39);
        await page.waitFor(`document.activeElement?.dataset.id === "csv"`);
        await page.press("ArrowLeft", "ArrowLeft", 37);
        await page.waitFor(`document.activeElement?.dataset.id === "export"`);
        await page.press("Escape", "Escape", 27);
        await page.waitFor(`document.querySelector("[data-id=reports]").getAttribute("aria-expanded") === "false"`);
    }));
});

// Chromium closes a <dialog> on a second Escape although "cancel" was prevented: only real key presses show it (ATH-89)
describe("dialogs that refuse to close stay open after repeated Escape presses", { skip }, () => {
    const cases = {
        "dismissible: false": "{ dismissible: false }",
        "beforeClose says no": "{ beforeClose: value => value === 'yes' }",
        "beforeClose is still deciding": "{ beforeClose: () => new Promise(resolve => { window.__decide = resolve; }) }"
    };
    for (const [name, options] of Object.entries(cases)) {
        test(name, { timeout: 240000 }, () => withPage("/dialogs", async page => {
            await page.eval(`import("/athena/dialog.js").then(({ showDialog }) => { window.__result = "open"; window.__dialog = showDialog({ title: "Stay", content: "x", ...${options} }); window.__dialog.then(value => { window.__result = value; }); })`);
            const isOpen = () => page.eval(`window.__dialog.element.matches(":modal")`);
            for (let press = 1; press <= 4; press++) {
                await page.press("Escape", "Escape", 27);
                await new Promise(done => setTimeout(done, 150));
                assert.equal(await isOpen(), true, `open after ${press} Escape`);
            }
            // even a close that no key asked for (the back gesture of a phone) does not lose the dialog
            await page.eval(`window.__dialog.element.close()`);
            await page.waitFor(`window.__dialog.element.matches(":modal")`, { timeout: 5000 });
            assert.equal(await page.eval(`window.__result`), "open");
            if (options.includes("__decide")) {
                await page.eval(`window.__decide(true)`);
                await page.waitFor(`window.__result === null`, { timeout: 5000 });
            } else {
                await page.eval(`window.__dialog.element.remove()`);
            }
        }));
    }
    test("an ordinary dialog still closes on one Escape", { timeout: 240000 }, () => withPage("/dialogs", async page => {
        await page.eval(`import("/athena/dialog.js").then(({ showDialog }) => { window.__result = "open"; showDialog({ title: "Go", content: "x" }).then(value => { window.__result = value; }); })`);
        await page.press("Escape", "Escape", 27);
        await page.waitFor(`window.__result === null && !document.querySelector("dialog.dialog")`, { timeout: 5000 });
    }));
});

describe("view transitions", { skip }, () => {
    test("(ATH-91) a transition that a newer one interrupts leaves no uncaught error", { timeout: 240000 }, () => withPage("/", async page => {
        await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
        const ran = await page.eval(`import("/athena/motion.js").then(async ({ viewTransition }) => { let ran = 0; await Promise.all([viewTransition(() => { ran++; }), viewTransition(() => { ran++; })]); await new Promise(done => setTimeout(done, 200)); return ran; })`);
        assert.equal(ran, 2);
    }));
});
