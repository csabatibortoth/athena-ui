import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { fixActiveElement, installDom, installScrollIntoView, tick, until } from "../src/testing.js";

// jsdom is not a dependency of Athena UI: look for one next to the repositories, skip when there is none.
async function findJsdom() {
    for (const base of [process.cwd(), "../../heimdall-monitoring-system/ui", "../../../heimdall-monitoring-system/ui"]) {   // the third: from staging/
        try {
            const require = createRequire(pathToFileURL(`${process.cwd()}/${base}/`).href.replace(/\/\/\/?$/, "/") + "x.js");
            return (await import(pathToFileURL(require.resolve("jsdom")).href)).JSDOM;
        } catch { /* try the next place */ }
    }
    return null;
}

test("until: returns the value, and fails with a reason on timeout", async () => {
    let n = 0;
    assert.equal(await until(() => (++n > 3 ? "ok" : null)), "ok");
    await assert.rejects(until(() => false, { timeout: 30, message: "never" }), /never/);
    await tick();
});

test("installScrollIntoView: adds the stand-in only when it is missing", () => {
    const empty = { Element: { prototype: {} } };
    installScrollIntoView(empty);
    assert.equal(typeof empty.Element.prototype.scrollIntoView, "function");
    const existing = () => {};
    const full = { Element: { prototype: { scrollIntoView: existing } } };
    installScrollIntoView(full);
    assert.equal(full.Element.prototype.scrollIntoView, existing, "a real method is kept");
});

test("fixActiveElement: a detached active element gives the focus back", () => {
    let focused = 0;
    const fake = { activeElement: { isConnected: false }, body: { focus() { focused++; } } };
    fixActiveElement(fake);
    assert.equal(focused, 1, "detached element");
    fake.activeElement = { isConnected: true };
    fixActiveElement(fake);
    assert.equal(focused, 1, "a connected element is left alone");
    fixActiveElement({ activeElement: null, body: { focus() { focused++; } } });
    assert.equal(focused, 1, "no active element");
});

test("installDom: scrollIntoView works and focus returns to the body when an element is removed", async t => {
    const JSDOM = await findJsdom();
    if (!JSDOM) return t.skip("no jsdom found");
    const dom = installDom(JSDOM);
    try {
        assert.equal(typeof Element.prototype.scrollIntoView, "function", "stand-in installed");
        const button = document.createElement("button");
        document.getElementById("wrapper").append(button);
        button.scrollIntoView({ block: "nearest" });   // must not throw in jsdom
        button.focus();
        assert.equal(document.activeElement, button, "the button has focus");
        button.remove();
        assert.equal(document.activeElement, document.body, "focus moved to the body on removal");
    } finally {
        dom.uninstall();
    }
});

test("installDom: components run in jsdom without noise", async t => {
    const JSDOM = await findJsdom();
    if (!JSDOM) return t.skip("no jsdom found");
    const dom = installDom(JSDOM);
    try {
        const { generateDropdown } = await import("../src/libs/hephaestus/navigationGenerator/navigationGenerator.js");
        const dropdown = generateDropdown({ parent: "#wrapper", icon: "x", ariaLabel: "More", items: [{ label: "A" }] });
        assert.equal(document.querySelector("#wrapper .dropdown-toggle").getAttribute("aria-label"), "More");
        dropdown.destroy();
        assert.equal(document.querySelector(".dropdown"), null);
    } finally {
        dom.uninstall();
    }
});

test("el: text stays text, code attributes and unsafe addresses are refused", async t => {
    const JSDOM = await findJsdom();
    if (!JSDOM) return t.skip("no jsdom found");
    const dom = installDom(JSDOM);
    const warn = console.warn;
    console.warn = () => {};
    try {
        const { el } = await import("../src/libs/core/dom.js");
        const node = el("div", {
            text: "<img src=x onerror=alert(1)>",
            attrs: { onclick: "alert(1)", style: "color:red", title: "ok", srcdoc: "<b>" }
        }, ["a", [el("b", { text: "<i>" }), null, false, 0]]);
        assert.equal(node.querySelector("img"), null);
        assert.equal(node.textContent, "<img src=x onerror=alert(1)>a<i>0");
        assert.equal(node.getAttribute("onclick"), null);
        assert.equal(node.getAttribute("style"), null);
        assert.equal(node.getAttribute("srcdoc"), null);
        assert.equal(node.getAttribute("title"), "ok");
        for (const bad of ["javascript:alert(1)", " JaVa\tScRiPt:alert(1)", "data:text/html,x", "//evil.example/x"]) {
            assert.equal(el("a", { attrs: { href: bad } }).getAttribute("href"), null, bad);
        }
        for (const good of ["https://example.org", "#top", "/path", "mailto:a@b.c"]) {
            assert.equal(el("a", { attrs: { href: good } }).getAttribute("href"), good);
        }
        assert.throws(() => el("div", { on: { click: "alert(1)" } }), TypeError);
        assert.throws(() => el("div", { prop: { innerHTML: "<b>" } }), TypeError);
        let clicked = 0;
        el("button", { on: { click: () => clicked++ } }).click();
        assert.equal(clicked, 1);
    } finally {
        console.warn = warn;
        dom.uninstall();
    }
});

test("theme-boot.js paints the same mode the manager will choose, also for themes with a default mode", async () => {
    const { readFileSync } = await import("node:fs");
    const { runInNewContext } = await import("node:vm");
    const source = readFileSync(new URL("../src/theme-boot.js", import.meta.url), "utf8");
    const paint = (saved, theme, systemDark) => {
        const attributes = { "data-theme": theme, "data-dark-themes": "night", "data-light-themes": "paper chalk" };
        const result = {};
        runInNewContext(source, {
            document: { currentScript: { getAttribute: name => attributes[name] ?? null }, documentElement: { setAttribute: (name, value) => { result[name] = value; } } },
            localStorage: { getItem: () => saved && JSON.stringify(saved) },
            window: { matchMedia: () => ({ matches: systemDark }) }
        });
        return result["data-mode"];
    };
    for (const system of [true, false]) {
        assert.equal(paint(null, "night", system), "dark");
        assert.equal(paint(null, "chalk", system), "light");
        assert.equal(paint(null, "plain", system), system ? "dark" : "light");
        assert.equal(paint({ theme: "paper", mode: "system" }, "plain", system), "light", "saved with the theme by an older version: no choice");
        assert.equal(paint({ theme: "night", mode: "system", chosen: true }, "plain", system), system ? "dark" : "light", "chosen");
        assert.equal(paint({ theme: "night", mode: "light" }, "plain", system), "light");
        assert.equal(paint({ theme: "paper", mode: "dark" }, "plain", system), "dark");
    }
});

test("createThemeManager: saves the choice, follows the system, ignores unknown ids", async t => {
    const JSDOM = await findJsdom();
    if (!JSDOM) return t.skip("no jsdom found");
    const dom = installDom(JSDOM);
    try {
        const { createThemeManager } = await import("../src/libs/core/theme.js");
        const themes = [{ id: "ocean" }, { id: "forest" }];
        const storage = new Map();
        const store = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) };
        const root = document.documentElement;
        const manager = createThemeManager({ themes, storageKey: "k", storage: store });
        assert.equal(root.dataset.theme, "ocean");
        assert.equal(root.dataset.mode, "light");   // jsdom has no matchMedia: "system" is light
        const seen = [];
        const stop = manager.onChange(state => seen.push(`${state.theme}/${state.mode}/${state.dark}`));
        assert.equal(manager.setTheme("forest"), true);
        assert.equal(manager.setMode("dark"), true);
        assert.equal(manager.setTheme("nope"), false);
        assert.equal(manager.setMode("nope"), false);
        assert.equal(root.dataset.theme, "forest");
        assert.equal(root.dataset.mode, "dark");
        assert.deepEqual(JSON.parse(storage.get("k")), { theme: "forest", mode: "dark" });
        assert.deepEqual(seen, ["ocean/system/false", "forest/system/false", "forest/dark/true"]);
        stop();
        manager.destroy();
        // A saved value that is not valid falls back to the defaults
        storage.set("k", "{not json");
        const again = createThemeManager({ themes, storageKey: "k", storage: store });
        assert.deepEqual(again.appearance(), { theme: "ocean", mode: "system", dark: false });
        again.destroy();
        assert.throws(() => createThemeManager({ themes: [] }));
    } finally {
        dom.uninstall();
    }
});

test("createSafeBuilder: only the allowed tags and attributes get through", async t => {
    const JSDOM = await findJsdom();
    if (!JSDOM) return t.skip("no jsdom found");
    const dom = installDom(JSDOM);
    const warn = console.warn;
    console.warn = () => {};
    try {
        const { createSafeBuilder } = await import("../src/libs/core/dom.js");
        const h = createSafeBuilder({ tags: ["div", "a", "span"], attributes: ["class", "href"] });
        const node = h("div", { class: "x", attrs: { href: "#a", title: "no", "data-id": "7", "aria-label": "ok", id: "no" } }, h("span", { text: "hi" }));
        assert.equal(node.getAttribute("title"), null);
        assert.equal(node.getAttribute("href"), "#a");
        assert.equal(node.getAttribute("data-id"), "7");
        assert.equal(node.getAttribute("aria-label"), "ok");
        assert.equal(node.textContent, "hi");
        assert.throws(() => h("img"), TypeError);
        assert.throws(() => h("script"), TypeError);
        // the rules of el() still apply on top of the list
        const link = createSafeBuilder({ attributes: ["href", "onclick"] })("a", { attrs: { href: "javascript:alert(1)", onclick: "x()" } });
        assert.equal(link.getAttribute("href"), null);
        assert.equal(link.getAttribute("onclick"), null);
    } finally {
        console.warn = warn;
        dom.uninstall();
    }
});

test("el and createSafeBuilder: DOM properties can not carry unsafe addresses (ATH-85)", async t => {
    const JSDOM = await findJsdom();
    if (!JSDOM) return t.skip("no jsdom found");
    const dom = installDom(JSDOM);
    const warn = console.warn;
    console.warn = () => {};
    try {
        const { el, createSafeBuilder } = await import("../src/libs/core/dom.js");
        for (const bad of ["javascript:alert(1)", "java\tscript:alert(1)", "data:text/html,x"]) {
            for (const [tag, name, attribute] of [["a", "href", "href"], ["iframe", "src", "src"], ["form", "action", "action"],
                ["button", "formAction", "formaction"], ["video", "poster", "poster"], ["object", "data", "data"]]) {
                assert.equal(el(tag, { prop: { [name]: bad } }).getAttribute(attribute), null, `${tag}.${name} = ${bad}`);
            }
        }
        // a value that changes between the check and the assignment
        let reads = 0;
        const shifty = { toString: () => (reads++ ? "javascript:alert(1)" : "#ok") };
        assert.equal(el("a", { prop: { href: shifty } }).getAttribute("href"), "#ok");
        // "mailto:..." could be turned into "javascript:..." afterwards
        assert.throws(() => el("a", { prop: { href: "mailto:alert(1)", protocol: "javascript" } }), TypeError);
        assert.equal(el("a", { prop: { href: "/docs" } }).getAttribute("href"), "/docs");
        assert.deepEqual(el("div", { prop: { data: [1, 2] } }).data, [1, 2], "data is only an address on <object>");

        const h = createSafeBuilder({ attributes: ["href"] });
        assert.equal(h("a", { prop: { href: "javascript:alert(1)" } }).getAttribute("href"), null);
        assert.equal(h("a", { prop: { title: "no" } }).title, "", "a property that is not on a list is skipped");
        assert.equal(h("input", { prop: { value: "v", checked: true, disabled: true } }).value, "v");
        assert.equal(createSafeBuilder({ properties: ["title"] })("a", { prop: { title: "yes" } }).title, "yes");
    } finally {
        console.warn = warn;
        dom.uninstall();
    }
});

test("HTMLElementGenerator and HTMLControlGenerator work from Athena without jQuery", async t => {
    const JSDOM = await findJsdom();
    if (!JSDOM) return t.skip("no jsdom found");
    const dom = installDom(JSDOM);
    const error = console.error;
    console.error = () => {};
    try {
        const { HTMLElementGenerator, supportedElements } = await import("../src/libs/core/elementGenerator.js");
        const { HTMLControlGenerator, registerControl } = await import("../src/libs/core/controls.js");
        const { registerHungarianInputControls } = await import("../src/libs/core/hungarianControls.js");
        // elements
        assert.deepEqual([...supportedElements].slice(0, 3), ["div", "span", "p"]);
        let seen = null;
        const box = HTMLElementGenerator({ elementType: "div", parent: "wrapper", id: "box", class: "c", text: "<b>x</b>", data: 7, onclick: d => { seen = d; } });
        assert.equal(box.parentElement.id, "wrapper");
        assert.equal(box.textContent, "<b>x</b>");
        box.click();
        assert.equal(seen, 7);
        assert.equal(HTMLElementGenerator({ elementType: "marquee" }), null);
        assert.equal(HTMLElementGenerator(undefined), null);
        const image = HTMLElementGenerator({ elementType: "img", parent: "wrapper", src: "a.png", alt: "A" });
        assert.equal(image.getAttribute("alt"), "A");
        // controls
        const changes = [];
        HTMLControlGenerator({ inputType: "text", parent: "wrapper", id: "t", class: "k", value: "v", onchange() { changes.push("t"); } });
        const text = document.getElementById("t");
        assert.equal(text.value, "v");
        assert.equal(text.className, "k");
        text.dispatchEvent(new window.Event("change"));
        assert.deepEqual(changes, ["t"]);
        HTMLControlGenerator({ inputType: "checkbox", parent: "wrapper", id: "c", checked: true });
        assert.equal(document.getElementById("c").checked, true);
        HTMLControlGenerator({ inputType: "select", parent: "wrapper", id: "s", items: [{ value: "a", text: "A" }, { value: "b", text: "B", selected: true }] });
        assert.equal(document.getElementById("s").value, "b");
        const clicks = [];
        HTMLControlGenerator({ inputType: "ul", parent: "wrapper", id: "u", items: [{ id: "i1", text: "one", onclick() { clicks.push("one"); } }, { id: "i2", text: "two" }], onclick() { clicks.push("list"); } });
        document.getElementById("i1").click();
        document.getElementById("i2").click();
        assert.deepEqual(clicks, ["one", "list"]);
        // an unknown parent puts it in a div on the body; no parent is an error; a wrong type is an error
        HTMLControlGenerator({ inputType: "text", parent: "nowhere", id: "orphan" });
        assert.equal(document.getElementById("orphan").parentElement.parentElement, document.body);
        const before = document.querySelectorAll("input").length;
        HTMLControlGenerator({ inputType: "text" });
        HTMLControlGenerator({ inputType: "banana", parent: "wrapper" });
        assert.equal(document.querySelectorAll("input").length, before);
        // create: the plain element, even when the page has jQuery
        const plain = HTMLControlGenerator.create({ inputType: "number", id: "n", min: 1, max: 5 });
        assert.equal(plain.tagName, "INPUT");
        assert.equal(plain.max, "5");
        assert.equal(HTMLControlGenerator.create({ inputType: "banana" }), undefined);
        globalThis.jQuery = element => ({ jquery: "4.0.0", 0: element, length: 1 });
        assert.equal(HTMLControlGenerator.create({ inputType: "text", id: "w" }).tagName, "INPUT");
        delete globalThis.jQuery;
        // register: a factory returns the element
        HTMLControlGenerator.register("pair", options => { const s = document.createElement("span"); s.id = options.id; return s; });
        assert.equal(HTMLControlGenerator.create({ inputType: "pair", id: "p" }).id, "p");
        registerControl("tag", options => Object.assign(document.createElement("i"), { id: options.id }));
        assert.equal(HTMLControlGenerator.create({ inputType: "tag", id: "q" }).id, "q");
        // the Hungarian addon
        registerHungarianInputControls();
        const pin = HTMLControlGenerator.create({ inputType: "hunPIN", id: "pin", value: "123456789", inputClass: "seg" });
        assert.equal(pin.querySelectorAll("input").length, 3);
        assert.deepEqual([...pin.querySelectorAll("input")].map(i => i.value), ["123", "456", "789"]);
        assert.equal(pin.querySelectorAll("input")[0].max, "999");
        assert.equal(pin.querySelectorAll("span").length, 2);
        const tid = HTMLControlGenerator.create({ inputType: "hunTID", id: "tid", value: "1234567812" });
        assert.deepEqual([...tid.querySelectorAll("input")].map(i => i.value), ["12345678", "1", "2"]);
    } finally {
        console.error = error;
        dom.uninstall();
    }
});

test("showDialog works in jsdom through installDom (a stand-in for showModal)", async t => {
    const JSDOM = await findJsdom();
    if (!JSDOM) return t.skip("no jsdom found");
    const dom = installDom(JSDOM);
    try {
        const { showDialog, confirmDialog } = await import("../src/libs/hephaestus/dialogGenerator/dialogGenerator.js");
        const dialog = showDialog({ title: "T", content: "hello", size: "small", buttons: [{ text: "Yes", value: "y" }] });
        assert.equal(dialog.element.tagName, "DIALOG");
        assert.ok(dialog.element.hasAttribute("open"));
        assert.equal(document.querySelector(".dialog-title").textContent, "T");
        document.querySelector(".dialog-footer button").click();
        assert.equal(await dialog, "y");
        assert.equal(document.querySelector("dialog"), null);
        const asked = confirmDialog("Sure?");
        document.querySelector("dialog").dispatchEvent(new window.Event("cancel", { cancelable: true }));
        assert.equal(await asked, false);
    } finally {
        dom.uninstall();
    }
});
