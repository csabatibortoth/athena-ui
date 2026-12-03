// Browser tests for Athena UI. Run with `npm run test:browser` (see run.mjs).

const results = [];
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const assert = (condition, message = "assertion failed") => {
    if (!condition) throw new Error(message);
};
const equal = (actual, expected, message = "") => {
    if (actual !== expected) throw new Error(`${message} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`.trim());
};
const tick = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));
// Waits for two animation frames (a scroll event, then the handler's frame); the timer is a fallback.
const frame = () => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
    setTimeout(resolve, 500);
});
// What the browser sends to a modal <dialog> when Esc is pressed
const escape = dialog => dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
const key = (node, name, extra = {}) => node.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...extra }));
const type = (input, value) => {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
};
const pointer = (node, name, clientX) => node.dispatchEvent(new PointerEvent(name, { clientX, pointerId: 1, bubbles: true, cancelable: true }));
const $1 = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// The page runs under a strict Content-Security-Policy (see run.mjs). Every violation the browser reports is attributed to the test that was running.
const violations = [];
// These tests feed the sanitizer markup that is hostile on purpose (onclick and onerror attributes, a style attribute, a <style> element). The sanitizer
// reads it in an inert document and none of it runs or reaches the page, but Chrome still reports the inline handler or style it meets while parsing.
// Only those three kinds of report are let through, and only for these tests.
const INERT_PARSE_REPORT = /^(script-src-attr|style-src-attr|style-src-elem)/;
const HOSTILE_INPUT = new Set(["wysiwyg: source view round trips and sanitizes", "rich text: unsafe markup never survives", "rich text: paste is sanitized, empty content reads as empty", "sanitizer: malformed markup, namespaces, clobbering names, and URL schemes"]);
document.addEventListener("securitypolicyviolation", event => violations.push(`${event.violatedDirective} blocked ${event.blockedURI || "inline"} ${event.sample ?? ""}`.trim()));

window.addEventListener("error", event => results.push(`FAIL uncaught error: ${event.message}`));
window.addEventListener("unhandledrejection", event => results.push(`FAIL unhandled rejection: ${event.reason}`));

const A = await import("../../src/athena-ui.js");
A.setMotion("reduce");     // no motion in the tests: a dialog that fades out would still be in the page for a moment. The motion tests turn it on.
const navCalls = [];
const submitted = [];
await A.init({
    theme: { id: 0 },
    config: { registration_enabled: true, login_enabled: true, login_remember_me: true },
    menuItems: {
        headerMenu: [
            { id: "menu-plain", class: "menu-item", text: "", inner_text: "Plain" },
            { id: "menu-more", class: "menu-item", text: "", inner_text: "More", children: [{ inner_text: "Sub A" }, { inner_text: "Sub B", disabled: true }, { inner_text: "Sub C" }] }
        ],
        footerMenu: []
    },
    nav: name => { if (typeof name === "string") navCalls.push(name); },
    register: data => submitted.push(data),
    login: data => submitted.push(data)
});

async function reset() {
    A.clearWrapper();
    $$(".toast-container, dialog.dialog, #myModal").forEach(node => node.remove());
    document.body.focus();
}

/* ------------------API------------------- */

test("importing the ES module has no side effects: nothing on globalThis", () => {
    for (const name of ["generateTable", "generateChart", "showDialog", "HTMLControlGenerator", "AthenaUI", "Cookies", "el"]) {
        assert(!(name in globalThis), `${name} was put on globalThis`);
    }
});

test("every entry point loads and exports what it says", async () => {
    const expected = {
        table: "generateTable", chart: "generateChart", dialog: "showFormDialog", menu: "generateMenu", navigation: "generateDropdown", forms: "generateSignInForm",
        widgets: "createWidgetGrid", board: "createBoard", code: "createCodeEditor", feedback: "showToast", components: "generatePageHeader", inputs: "generateDateTimeRange", router: "createRouter", session: "createAuthState", theme: "createThemeManager",
        app: "createApp", i18n: "translate", format: "formatDuration", validation: "validateValue", sanitize: "sanitizeHtml", csv: "toCsv", dom: "createSafeBuilder", controls: "HTMLControlGenerator"
    };
    for (const [entry, name] of Object.entries(expected)) {
        const module = await import(`../../src/${entry}.js`);
        assert(typeof module[name] === "function", `${entry}.js does not export ${name}`);
        assert(module[name] === A[name], `${entry}.js and athena-ui.js export different ${name}`);
    }
    assert(typeof (await import("../../src/session.js")).Cookies?.get === "function", "session.js exports Cookies");
    const app = await import("../../src/app.js");
    equal(Object.keys(app).sort().join(), "config,createApp,init,loadScript,setTheme", "the app entry holds only the start of a page");
    assert(app.init === A.init && app.setTheme === A.setTheme, "and the root file re-exports the same functions");
});

test("every public function is exported and global (classic build)", async () => {
    await import("../../src/classic.js");
    const names = ["generateForm", "generateButton", "generateField", "showToast", "confirmDialog", "generateTabs", "createRouter",
        "generateAutocomplete", "generateMultiSelect", "generateFileUpload", "generateStepper", "generateDateRange", "generateRichText",
        "createRichText", "generateWysiwyg", "createWysiwyg", "generateDropZone", "createDropZone", "sanitizeHtml", "setSession", "translate", "toCsv", "setTheme", "generateChangePasswordForm", "generateTable", "generateChart", "HTMLElementGenerator", "HTMLControlGenerator", "registerHungarianInputControls"];
    for (const name of names) assert(typeof A[name] === "function" && typeof globalThis[name] === "function", `${name} missing`);
});

/* ------------------FORM BUILDER------------------- */

test("form: validation blocks the submit and focuses the first invalid field", async () => {
    const calls = [];
    const form = A.generateForm({ parent: "wrapper", fields: [{ name: "name", label: "Name", required: true, minLength: 2 }], onSubmit: v => calls.push(v) });
    form.element.requestSubmit();
    await tick();
    equal(calls.length, 0);
    assert($1(".field-error", form.fields.name.element).textContent.includes("required"));
    equal(document.activeElement, $1("input", form.fields.name.element));
    equal($1("input", form.fields.name.element).getAttribute("aria-invalid"), "true");
});

test("form: every field type reads and writes its value", async () => {
    const calls = [];
    const form = A.generateForm({
        parent: "wrapper",
        fields: [
            { name: "name", required: true }, { name: "pw", type: "password", required: true },
            { name: "pw2", type: "password", match: "pw" }, { name: "age", type: "number", min: 18 },
            { name: "bio", type: "textarea" }, { name: "c", type: "select", options: ["a", "b"], placeholder: "pick", required: true },
            { name: "plan", type: "radio", options: ["x", "y"], value: "x" }, { name: "tags", type: "checkboxes", options: ["t1", "t2"] },
            { name: "on", type: "switch", value: true }, { name: "terms", type: "checkbox", required: true },
            { name: "multi", type: "multiselect", options: ["m1", "m2"] }, { name: "auto", type: "autocomplete", options: ["Alpha", "Beta"] },
            { name: "period", type: "daterange" }, { name: "notes", type: "richtext" }
        ],
        onSubmit: v => calls.push(v)
    });
    form.setValues({ name: "Al", pw: "secret", pw2: "different", age: 20, c: "b", terms: true });
    form.element.requestSubmit();
    await tick();
    assert(calls.length === 0 && $1(".field-error", form.fields.pw2.element).textContent.includes("do not match"), "match rule");
    form.setValues({ pw2: "secret", tags: ["t2"], multi: ["m1"], auto: "Beta", period: { from: "2026-01-01", to: "2026-01-31" }, notes: "<p>Hello <b>there</b></p>" });
    form.element.requestSubmit();
    await tick(20);
    const v = calls[0];
    assert(v, "not submitted");
    assert(v.name === "Al" && v.age === 20 && v.c === "b" && v.plan === "x" && v.on === true && v.terms === true, "basic values");
    equal(JSON.stringify(v.tags), '["t2"]');
    equal(JSON.stringify(v.multi), '["m1"]');
    equal(v.auto, "Beta");
    equal(JSON.stringify(v.period), '{"from":"2026-01-01","to":"2026-01-31"}');
    equal(v.notes, "<p>Hello <strong>there</strong></p>");
});

test("form: a rejected onSubmit shows a message and releases the button", async () => {
    const form = A.generateForm({ parent: "wrapper", fields: [{ name: "a" }], onSubmit: async () => { throw new Error("Server said no"); } });
    form.element.requestSubmit();
    await tick(20);
    equal($1(".form-message", form.element).textContent, "Server said no");
    assert(!form.submitButton.element.disabled, "button stuck");
    form.setErrors({ a: "Taken" });
    equal($1(".field-error", form.fields.a.element).textContent, "Taken");
});

test("form: daterange and richtext fields validate", async () => {
    const form = A.generateForm({ parent: "wrapper", fields: [{ name: "period", type: "daterange", required: true }, { name: "notes", type: "richtext", required: true }], onSubmit: () => {} });
    form.setValues({ period: { from: "2026-01-01", to: "" } });
    const errors = form.validate();
    assert(errors.period?.includes("required"), "half a range counts as empty");
    assert(errors.notes?.includes("required"), "empty rich text is required");
    form.setValues({ period: { from: "2026-02-01", to: "2026-01-01" } });
    assert(form.validate().period?.includes("must not be before"), "reversed range");
});

test("button: loading blocks clicks", () => {
    let clicks = 0;
    const button = A.generateButton({ parent: "wrapper", text: "Go", onclick: () => clicks++ });
    button.element.click();
    button.setLoading(true);
    button.element.click();
    button.setLoading(false);
    button.element.click();
    equal(clicks, 2);
    assert(!$1(".spinner", button.element), "spinner left behind");
});

/* ------------------FEEDBACK AND DIALOGS------------------- */

test("toast, alert, progress", () => {
    const toast = A.showToast({ message: "hi", type: "error", duration: 0 });
    equal($1(".toast").getAttribute("role"), "alert");
    toast.close();
    assert(!$1(".toast"), "toast not closed");
    const progress = A.generateProgress({ parent: "wrapper", value: 50 });
    equal($1("[role=progressbar]", progress.element).getAttribute("aria-valuenow"), "50");
    progress.setValue(250);
    equal($1(".progress-fill", progress.element).style.width, "100%");
});

test("dialogs: confirm, Esc, prompt validation, backdrop semantics", async () => {
    let promise = A.confirmDialog("Sure?", { title: "T" });
    await tick();
    assert($1(".dialog").contains(document.activeElement), "focus not inside");
    assert($1(".dialog").matches(":modal"), "not a modal dialog");
    escape($1(".dialog"));
    equal(await promise, false);
    promise = A.confirmDialog("Sure?");
    await tick();
    $1(".dialog-footer button:last-child").click();
    equal(await promise, true);
    promise = A.promptDialog("Name?", { validate: value => (value ? "" : "need") });
    await tick();
    $1(".dialog-footer button:last-child").click();
    await tick();
    equal($1(".dialog .field-error").textContent, "need");
    $1(".dialog input").value = "Zed";
    $1(".dialog .field-error").textContent = "";
    key($1(".dialog input"), "Enter", { isComposing: true });
    await tick();
    assert($1(".dialog")?.open, "Enter during IME composition does not submit the prompt");
    equal($1(".dialog .field-error").textContent, "", "no validation ran during composition");
    $1(".dialog-footer button:last-child").click();
    equal(await promise, "Zed");
});

test("dialogs: size, class, handle and no inline style", async () => {
    const promise = A.showDialog({ title: "Wide", content: "x", size: "large", class: "mine" });
    assert(promise.element.classList.contains("dialog-large") && promise.element.classList.contains("mine"), "classes missing");
    equal(promise.element.tagName, "DIALOG");
    assert(promise.element.open && promise.element.matches(":modal"), "opened as a modal dialog (top layer)");
    assert(!promise.element.hasAttribute("style"), "the dialog has an inline style");
    assert(promise.element.getBoundingClientRect().width > 480, "large dialog is not wider than 480px");
    promise.close("done");
    equal(await promise, "done");
    assert(!$1("dialog.dialog"), "dialog still open");
});

test("dropdown: icon only with an aria-label, caret and toggle class", () => {
    const dropdown = A.generateDropdown({ parent: "wrapper", icon: "⋮", ariaLabel: "More", toggleClass: "mine", caret: true, items: [{ label: "A" }] });
    const button = $1(".dropdown-toggle", dropdown.element);
    equal(button.getAttribute("aria-label"), "More");
    assert(button.classList.contains("mine") && button.classList.contains("dropdown-icon-only"), "classes missing");
    equal($1(".dropdown-caret", button).getAttribute("aria-hidden"), "true");
});

test("table: cell and row classes, focusable rows, render nodes, one page hides the pager", () => {
    const opened = [];
    const table = A.generateTable({
        parent: "wrapper", id: "hooks", pageSize: 5, focusableRows: true, density: "compact", rowLabel: row => `Row ${row.n}`,
        cellClass: (row, col) => (col.key === "n" && row.n > 1 ? "big" : null),
        rowClass: row => (row.n === 1 ? ["first", "x"] : null),
        onRowClick: row => opened.push(row.n),
        columns: [{ key: "n", align: "right" }, { key: "t", render: row => { const b = document.createElement("b"); b.textContent = row.t; return b; } }],
        rows: [{ n: 1, t: "<i>a</i>" }, { n: 2, t: "b" }]
    });
    const rows = $$("tbody tr", table.element);
    assert(rows[0].classList.contains("first") && rows[0].classList.contains("x"), "rowClass");
    assert(!rows[1].classList.contains("first"), "rowClass leaked");
    assert($$("td", rows[1])[0].classList.contains("big") && !$$("td", rows[0])[0].classList.contains("big"), "cellClass");
    assert($$("td", rows[0])[0].classList.contains("athena-align-right"), "align");
    equal($1("td b", rows[0]).textContent, "<i>a</i>");
    equal(rows[0].getAttribute("aria-label"), "Row 1");
    equal(rows[0].tabIndex, 0);
    key(rows[1], "Enter");
    key(rows[0], " ");
    equal(opened.join(), "2,1");
    assert($1(".athena-table-pager", table.element).hidden, "pager should be hidden for one page");
    assert($1("table", table.element).classList.contains("athena-table-compact"), "density");
});

test("table: virtual list that starts empty fills the window when it gets rows and room", async () => {
    const table = A.generateTable({ parent: "wrapper", id: "empty-first", columns: [{ key: "id" }], virtual: { height: 300, rowHeight: 30 }, rows: [] });
    table.setRows(Array.from({ length: 500 }, (_, i) => ({ id: i })));
    const count = () => $$("tbody tr:not(.athena-table-spacer)", table.element).length;
    for (let i = 0; i < 40 && count() < 10; i++) await tick(50);
    assert(count() >= 10, "window too small: " + count());
});

test("table: rows expand in place and columns change without replacing the table", () => {
    const rows = [{ id: 1, name: "Alpha", note: "first" }, { id: 2, name: "Beta", note: "second" }];
    const table = A.generateTable({
        parent: "wrapper", id: "expand-table",
        columns: [{ key: "id" }, { key: "name" }, { key: "note" }],
        rows, selectable: true, expandRow: row => `Detail of ${row.name}`
    });
    const tbody = () => $1("tbody", table.element);
    equal($$("tr:not(.athena-table-detail)", tbody()).length, 2, "two rows");
    equal($1(".athena-table-expand-btn", tbody()).getAttribute("aria-expanded"), "false", "closed first");
    const toggle = $1(".athena-table-expand-btn", tbody());
    toggle.focus();
    equal(document.activeElement, toggle, "the toggle has focus");
    toggle.click();
    assert(document.activeElement?.classList.contains("athena-table-expand-btn"), "focus stays on the toggle after the redraw");
    const detail = $1(".athena-table-detail", tbody());
    assert(detail, "a detail row is there");
    assert(detail.previousElementSibling.textContent.includes("Alpha"), "directly below its own row");
    equal($1("td", detail).textContent, "Detail of Alpha", "the content is text");
    equal($1(".athena-table-expand-btn", tbody()).getAttribute("aria-expanded"), "true", "open now");
    $1(".athena-table-expand-btn", tbody()).click();
    assert(!$1(".athena-table-detail", tbody()), "closed again");

    const box = $1('input[type=checkbox]', $1("tbody tr", tbody()));
    box.checked = true;
    box.dispatchEvent(new Event("change", { bubbles: true }));
    equal(table.getSelected().length, 1, "one row selected");
    const before = table.element;
    equal(JSON.stringify(table.getColumns()), JSON.stringify(["id", "name", "note"]), "initial columns");
    table.setColumns(["name", "id"]);
    assert(table.element === before, "the table itself was not replaced");
    equal(JSON.stringify(table.getColumns()), JSON.stringify(["name", "id"]), "columns hidden and reordered");
    equal($$("thead th:not(.athena-table-expand):not(.athena-table-select)", table.element).map(th => th.textContent).join(","), "name,id", "the head follows");
    equal($$("tbody tr", table.element).length, 2, "rows kept");
    assert(tbody().textContent.includes("Alpha") && tbody().textContent.includes("Beta"), "row data kept");
    equal(table.getSelected().length, 1, "selection kept");
    table.destroy();
});

test("table: a virtual row expands in place at its real height", async () => {
    const rows = Array.from({ length: 1000 }, (_, i) => ({ id: i, name: `row ${i}` }));
    const table = A.generateTable({
        parent: "wrapper", id: "virtual-expand",
        columns: [{ key: "id" }, { key: "name" }],
        virtual: { height: 120, rowHeight: 30 }, rows,
        expandRow: row => {
            const box = A.el("div");
            box.append(document.createTextNode(`detail ${row.id}`));
            for (let i = 0; i < 12; i++) box.append(A.el("br"));   // a real height, not one line
            return box;
        }
    });
    const first = () => $1("tbody tr:not(.athena-table-spacer):not(.athena-table-detail)", table.element);
    $1(".athena-table-expand-btn", first()).click();
    const detail = $1(".athena-table-detail", table.element);
    assert(detail, "a detail row is rendered in the virtual window");
    assert(detail.previousElementSibling.textContent.includes("row 0"), "directly below the row");
    equal($1("td", detail).textContent, "detail 0", "the content is text");
    assert($$(".athena-table-spacer", table.element).length > 0, "the rest of the list stays in the scroll height");
    $1(".athena-table-expand-btn", first()).click();
    assert(!$1(".athena-table-detail", table.element), "closed again");

    for (let i = 0; i < 3; i++) $$(".athena-table-expand-btn", table.element)[i].click();
    const height = Math.round($1(".athena-table-detail", table.element).getBoundingClientRect().height);
    assert(height > 150, `the detail has a real height: ${height}`);
    $1(".athena-table-scroll", table.element).scrollTop = 1500;
    table.update();
    const indices = $$("tbody tr[aria-rowindex]", table.element).map(tr => Number(tr.getAttribute("aria-rowindex")) - 2);
    const expected = Math.max(0, Math.floor((1500 - 3 * height) / 30));
    const start = Math.min(...indices);
    assert(start <= expected && start >= expected - 6, `window start ${start} near the real position ${expected}`);
    equal(indices.at(-1) - indices[0] + 1, indices.length, "no gap in the rendered window");
    const spacer = parseFloat($1(".athena-table-spacer", table.element).style.height);
    assert(Math.abs(spacer - (start * 30 + 3 * height)) <= 30, `top spacer follows the real heights: ${spacer}`);
    table.destroy();
});

test("table: a wrapped virtual cell has its own line height and keeps the fixed row", async () => {
    const long = "A long message that has to wrap inside a row of a virtual table and must not inherit the row height as its line box";
    const table = A.generateTable({
        parent: "wrapper", id: "wrap-virtual",
        columns: [{ key: "msg", title: "Message" }],
        virtual: { height: 120, rowHeight: 30 },
        wrap: true,
        rows: [{ msg: long }]
    });
    const cell = $1("tbody td", table.element);
    const style = getComputedStyle(cell);
    const row = $1("tbody tr:not(.athena-table-spacer)", table.element);
    assert($1("table", table.element).classList.contains("athena-table-wrap"), "wrap class");
    equal(style.whiteSpace, "normal", "wrapped text");
    assert(parseFloat(style.lineHeight) < 30, "line box must be smaller than the row: " + style.lineHeight);
    equal(style.overflow, "hidden", "clipping is kept");
    equal(Math.round(row.getBoundingClientRect().height), 30, "fixed row height kept");
    table.element.style.setProperty("--athena-table-wrap-line-height", "1.2");
    assert(parseFloat(style.lineHeight) < 30 * 0.8, "wrap line height is a knob: " + style.lineHeight);
    table.element.style.removeProperty("--athena-table-wrap-line-height");
});

test("handles: parent as element, id or selector; update and destroy", () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="slot-a" class="slot"><span class="inner"></span></div><div id="slot-b"></div>');
    const byId = A.generateStat({ parent: "slot-b", label: "L", value: 1 });
    const bySelector = A.generateStat({ parent: "#slot-a > .inner", label: "L", value: 2 });
    const byElement = A.generateStat({ parent: $1("#slot-b"), label: "L", value: 3 });
    assert($1("#slot-b").contains(byId.element) && $1("#slot-b").contains(byElement.element), "id / element parent");
    assert($1("#slot-a .inner").contains(bySelector.element), "selector parent");
    bySelector.update({ value: 9 });
    equal($1(".stat-value", bySelector.element).textContent, "9");
    const chart = A.generateChart({ parent: "#slot-a", type: "bar", labels: ["a"], series: [{ data: [1] }] });
    assert($1("#slot-a").contains(chart.element), "chart in selector parent");
    chart.update({ series: [{ data: [5] }] });
    assert($1("#slot-a svg") && $$("#slot-a svg").length === 1, "chart updated in place");
    const tabs = A.generateTabs({ parent: $1("#slot-b"), tabs: [{ id: "t", label: "T", content: "x" }] });
    tabs.destroy();
    assert(!$1("#slot-b .tab-list"), "destroy removes the element");
    A.generateTable({ parent: "#slot-b", id: "sel-table", columns: [{ key: "a" }], rows: [{ a: 1 }] }).destroy();
    assert(!$1("#sel-table"), "table destroy");
});

test("showConfirm: danger style and typeToConfirm", async () => {
    let promise = A.showConfirm({ title: "Delete", message: "Really?", confirmText: "Delete", danger: true, typeToConfirm: "prod" });
    await tick();
    const confirm = $1(".dialog-footer button:last-child");
    assert(confirm.classList.contains("button-danger"), "danger style");
    assert($1(".dialog .confirm-input").matches(":focus") || $1(".dialog").contains(document.activeElement), "focus in the dialog");
    confirm.click();
    await tick();
    equal($1(".dialog .field-error").textContent, "The text does not match.");
    $1(".dialog .confirm-input").value = "prod";
    confirm.click();
    equal(await promise, true);
    promise = A.showConfirm({ message: "Sure?" });
    await tick();
    escape($1(".dialog"));
    equal(await promise, false);
});

test("showConfirm: the first focus is Cancel for danger, the text field to type, else the confirm button", async () => {
    const focused = () => document.activeElement;
    const cases = [
        [{ danger: true }, () => $1(".dialog-footer button:first-child")],
        [{ danger: true, typeToConfirm: "prod" }, () => $1(".dialog .confirm-input")],
        [{ typeToConfirm: "prod" }, () => $1(".dialog .confirm-input")],
        [{}, () => $1(".dialog-footer button:last-child")]
    ];
    for (const [options, expected] of cases) {
        const promise = A.showConfirm({ message: "Sure?", ...options });
        await tick();
        assert(focused() === expected(), `first focus with ${JSON.stringify(options)}`);
        escape($1(".dialog"));
        equal(await promise, false);
        $$("dialog.dialog").forEach(dialog => dialog.remove());
    }
});

test("showFormDialog: a failed save keeps the dialog open, field errors, then it closes", async () => {
    let calls = 0;
    const dialog = A.showFormDialog({
        title: "Add", intro: "Name it", size: "small", submitText: "Add",
        fields: [{ name: "name", label: "Name", required: true }],
        onSubmit: (values, form) => {
            calls++;
            if (calls === 1) throw new Error("Server said no");
            if (calls === 2) { form.setErrors({ name: "Already taken" }); throw new Error("Fix the name"); }
        }
    });
    assert(dialog.element.classList.contains("dialog-small"), "size");
    equal($1(".dialog-intro", dialog.element).textContent, "Name it");
    const input = $1("input[name=name], input", dialog.form.fields.name.element);
    input.value = "x";
    dialog.form.element.requestSubmit();
    for (let i = 0; i < 40 && !$1(".form-message", dialog.element).textContent; i++) await tick(25);
    equal($1(".form-message", dialog.element).textContent, "Server said no");
    assert($1(".dialog"), "dialog closed after an error");
    dialog.form.element.requestSubmit();
    for (let i = 0; i < 40 && calls < 2; i++) await tick(25);
    await tick(50);
    equal($1(".field-error", dialog.form.fields.name.element).textContent, "Already taken");
    assert($1(".dialog"), "dialog closed after an error 2");
    input.value = "y";
    dialog.form.element.requestSubmit();
    equal(await dialog, true);
    assert(!$1(".dialog"), "dialog still open after a save");
    const cancelled = A.showFormDialog({ fields: [{ name: "a" }], onSubmit() {} });
    $1(".form-actions button[type=button]", cancelled.element).click();
    equal(await cancelled, false);
});

test("theme picker: choosing a theme and a mode sets the attributes, previews follow", () => {
    const root = document.documentElement;
    const saved = { theme: root.dataset.theme, mode: root.dataset.mode };
    const manager = A.createThemeManager({ themes: [{ id: "ocean", name: "Ocean", description: "Blue" }, { id: "forest", name: "Forest" }], storageKey: "athena.test.appearance" });
    const picker = A.generateThemePicker({ parent: "wrapper", manager });
    const radio = value => $1(`input[value=${value}]`, picker.element);
    assert(radio("ocean").checked && radio("system").checked, "defaults checked");
    radio("forest").click();
    equal(root.dataset.theme, "forest");
    radio("dark").click();
    equal(root.dataset.mode, "dark");
    equal($1(".theme-preview", picker.element).dataset.mode, "dark");
    equal($1(".theme-preview", picker.element).dataset.theme, "ocean");
    equal($$(".theme-picker-option", picker.element).length, 5);
    picker.destroy();
    manager.destroy();
    localStorage.removeItem("athena.test.appearance");
    root.dataset.theme = saved.theme ?? "";
    root.dataset.mode = saved.mode ?? "";
    if (!saved.theme) delete root.dataset.theme;
    if (!saved.mode) delete root.dataset.mode;
});

test("table: data source with pages, sort, filter, errors and row actions", async () => {
    const all = Array.from({ length: 45 }, (_, i) => ({ id: i + 1, name: i % 2 ? "odd " + (i + 1) : "even " + (i + 1) }));
    const calls = [];
    let fail = false;
    const removed = [];
    const table = A.generateTable({
        parent: "wrapper", id: "remote", pageSize: 10, filter: true, filterDelay: 10,
        columns: [{ key: "id" }, { key: "name" }],
        rowActions: [{ label: "Delete", danger: true, onclick: row => removed.push(row.id), ariaLabel: row => "Delete " + row.id }, { label: "Never", onclick() {}, hidden: row => row.id > 0 }],
        dataSource: async query => {
            calls.push(JSON.stringify(query));
            if (fail) throw new Error("Server down");
            let rows = all.filter(r => r.name.includes(query.filter));
            if (query.sort) rows = [...rows].sort((a, b) => (a[query.sort.key] > b[query.sort.key] ? 1 : -1) * (query.sort.descending ? -1 : 1));
            return { rows: rows.slice(query.page * query.pageSize, (query.page + 1) * query.pageSize), total: rows.length };
        }
    });
    const rowsOf = () => $$("#remote tbody tr");
    const until = async check => { for (let i = 0; i < 60 && !check(); i++) await tick(25); assert(check(), "timed out: " + calls.join(" | ")); };
    assert(table.element.hasAttribute("aria-busy") || rowsOf().length, "loading or loaded");
    await until(() => rowsOf().length === 10 && !table.element.hasAttribute("aria-busy"));
    equal($1("td", rowsOf()[0]).textContent, "1");
    equal($$("td button", rowsOf()[0]).length, 1);
    equal($1("td button", rowsOf()[0]).getAttribute("aria-label"), "Delete 1");
    $1("td button", rowsOf()[2]).click();
    equal(removed.join(), "3");
    assert(!$1("#remote .athena-table-pager").hidden, "pager visible for 5 pages");
    $$("#remote .athena-table-pager button")[1].click();
    await until(() => $1("td", rowsOf()[0]).textContent === "11");
    $$("#remote thead th.sortable")[0].click();
    await until(() => JSON.parse(calls.at(-1)).sort?.key === "id" && JSON.parse(calls.at(-1)).page === 0);
    $$("#remote thead th.sortable")[0].click();
    await until(() => $1("td", rowsOf()[0]).textContent === "45");   // descending by id
    type($1("#remote .athena-table-filter"), "odd");
    await until(() => JSON.parse(calls.at(-1)).filter === "odd" && !table.element.hasAttribute("aria-busy"));
    equal(rowsOf().length, 10);
    type($1("#remote .athena-table-filter"), "zzz");
    await until(() => rowsOf().length === 1 && $1("td", rowsOf()[0]).classList.contains("athena-table-empty"));
    assert($1("#remote .athena-table-pager").hidden, "pager hidden when empty");
    fail = true;
    await table.reload();
    await until(() => $1("#remote .athena-table-error"));
    equal($1("#remote .athena-table-error").textContent.startsWith("Server down"), true);
    fail = false;
    $1("#remote .athena-table-error button").click();
    await until(() => $1("#remote .athena-table-empty"));
});

test("table: data source with a cursor appends rows", async () => {
    const cursors = [];
    A.generateTable({
        parent: "wrapper", id: "cursor", pageSize: 3, columns: [{ key: "n" }],
        dataSource: async ({ cursor }) => {
            cursors.push(cursor);
            const start = cursor ?? 0;
            return { rows: [start, start + 1, start + 2].map(n => ({ n })), nextCursor: start + 3 < 9 ? start + 3 : null };
        }
    });
    const count = () => $$("#cursor tbody tr").length;
    for (let i = 0; i < 60 && count() < 3; i++) await tick(25);
    equal(count(), 3);
    $1("#cursor .athena-table-pager button").click();
    for (let i = 0; i < 60 && count() < 6; i++) await tick(25);
    equal(count(), 6);
    $1("#cursor .athena-table-pager button").click();
    for (let i = 0; i < 60 && count() < 9; i++) await tick(25);
    equal(count(), 9);
    assert($1("#cursor .athena-table-pager").hidden, "no more to load");
    equal(cursors.join(), ",3,6");
});

test("charts: types, theme colours, tooltip, legend toggle, time axis, table of values, no inline style", async () => {
    const host = document.getElementById("wrapper");
    host.insertAdjacentHTML("beforeend", '<div id="charts"></div>');
    const common = { parent: "charts", labels: ["a", "b", "c"], series: [{ name: "One", data: [1, 5, 3] }, { name: "Two", data: [2, 2, 8] }] };
    for (const type of ["bar", "line", "area", "pie", "donut"]) {
        const chart = A.generateChart({ ...common, type, title: type, id: "c-" + type });
        assert(chart.matches("svg.athena-chart"), type + " svg");
        equal(chart.getAttribute("role"), "img");
        assert(chart.getAttribute("aria-label").length > 0, "aria-label");
        equal(chart.querySelectorAll("[style]").length, 0, type + " has an inline style");
        assert(chart.querySelector(".s1"), type + " uses series classes");
    }
    // theme colours: a series colour comes from --series-N
    document.documentElement.style.setProperty("--series-1", "rgb(1, 2, 3)");
    equal(getComputedStyle($1("#c-bar .chart-bar.s1")).fill, "rgb(1, 2, 3)");
    document.documentElement.style.removeProperty("--series-1");
    // without --series-N the token --athena-series-N of the mode is used (ATH-73)
    const probe = A.el("span", { class: "probe" });
    document.body.append(probe);
    probe.style.color = "var(--athena-series-2)";
    assert(getComputedStyle(probe).color !== "rgb(0, 0, 0)" && getComputedStyle(probe).color !== "", "the token --athena-series-2 is set");
    equal(getComputedStyle($1("#c-bar .chart-bar.s2")).fill, getComputedStyle(probe).color, "series 2 is the token by default");
    probe.remove();
    // area draws a path under the line
    assert($1("#c-area .chart-area") && $1("#c-line .chart-area") === null, "area only in the area chart");
    // tooltip on focus and hover, named points
    const point = $1("#c-line .chart-point");
    equal(point.getAttribute("tabindex"), "0");
    assert(point.getAttribute("aria-label").includes("One"), "point name");
    point.dispatchEvent(new Event("focus"));
    assert($1("#c-line .chart-tooltip").classList.contains("is-visible"), "tooltip shown");
    assert($1("#c-line .chart-tooltip-text").textContent.includes("1"), "tooltip text");
    point.dispatchEvent(new Event("blur"));
    assert(!$1("#c-line .chart-tooltip").classList.contains("is-visible"), "tooltip hidden");
    // legend toggles a series
    const entry = $1("#c-bar .chart-legend-item");
    entry.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    assert($$("#c-bar .chart-hidden").length === 3 && entry.getAttribute("aria-pressed") === "false", "series hidden");
    key(entry, "Enter");
    equal($$("#c-bar .chart-hidden").length, 0);
    // sparkline: small, no axes, no legend
    const spark = A.generateChart({ parent: "charts", type: "sparkline", series: [{ data: [3, 1, 4, 1, 5] }], id: "spark" });
    equal(spark.getAttribute("width"), "120");
    assert(!$1("#spark .chart-axis") && !$1("#spark .chart-legend-item"), "sparkline is bare");
    // time axis: points at their real distance, labels at round times
    const t0 = Date.UTC(2026, 10, 19, 10, 0, 0);
    const timed = A.generateChart({ parent: "charts", type: "line", id: "timed", table: true, title: "Load",
        times: [t0, t0 + 60000, t0 + 3600000], series: [{ name: "cpu", data: [1, 2, 3] }] });
    const xs = $$("#timed .chart-point").map(c => Number(c.getAttribute("cx")));
    assert(xs[2] - xs[1] > (xs[1] - xs[0]) * 20, "points follow the real time: " + xs.join());
    assert($$("#timed .chart-tick").length > 6, "time ticks");
    // table of values
    const details = timed.dataTable;
    assert(details && details.matches("details.chart-data"), "data table");
    equal($$("tbody tr", details).length, 3);
    equal($1("tbody tr td", details).textContent, "1");
    // update redraws in place, destroy takes svg and table away
    const before = $$("#charts svg").length;
    timed.update({ series: [{ name: "cpu", data: [9, 8, 7] }] });
    equal($$("#charts svg").length, before);
    equal($1("#timed ~ details tbody td").textContent, "9");
    document.getElementById("timed").element.destroy();
    assert(!$1("#timed") && !$1("#charts details"), "destroy takes both away");
    $1("#charts").remove();
});

test("menu: links and buttons, active item, navigation only by people, group with keyboard, user avatar", async () => {
    const calls = [];
    const menu = A.generateMenu({
        parent: "wrapper", layout: "responsive", followHash: true, label: "Main",
        onNavigate: (item, event) => { calls.push(item.id); event.preventDefault(); },
        items: [
            { id: "home", label: "Home", icon: "H", href: "#/home" },
            { id: "tools", label: "Tools", children: [{ id: "a", label: "Tool A", href: "#/a" }, { id: "b", label: "Tool B", disabled: true }, { id: "c", label: "Tool C" }] },
            { id: "user", label: "Anna Kiss", avatar: { name: "Anna Kiss" }, align: "end", children: [{ id: "out", label: "Sign out" }] }
        ]
    });
    const nav = menu.element;
    equal(nav.tagName, "NAV");
    equal(nav.getAttribute("aria-label"), "Main");
    assert(nav.classList.contains("athena-menu-responsive"), "layout class");
    equal($1("[data-id=home]", nav).tagName, "A");
    equal($1("[data-id=home]", nav).getAttribute("href"), "#/home");
    equal($1("[data-id=tools]", nav).tagName, "BUTTON");
    equal($1("[data-id=home] .menu-icon", nav).getAttribute("aria-hidden"), "true");
    equal($1(".menu-avatar", nav).textContent, "AK");
    equal(calls.length, 0, "onNavigate was called while building");
    // select() marks the item, but does not navigate
    menu.select("home");
    equal($1("[data-id=home]", nav).getAttribute("aria-current"), "page");
    equal(calls.length, 0, "select() navigated");
    // follows the hash
    location.hash = "#/a";
    for (let i = 0; i < 40 && menu.getActive() !== "a"; i++) await tick(25);
    equal(menu.getActive(), "a");
    assert($1("[data-id=tools]", nav).closest("li").classList.contains("has-active"), "group of the active child");
    equal(calls.length, 0);
    location.hash = "";
    await tick(60);   // let the hashchange of the reset pass, so a router of a later test does not see it
    // a person clicking
    $1("[data-id=home]", nav).click();
    equal(calls.join(), "home");
    // group: opens with the arrow key, skips disabled, Esc closes and returns the focus
    const toggle = $1("[data-id=tools]", nav);
    equal(toggle.getAttribute("aria-expanded"), "false");
    toggle.focus();
    key(toggle, "ArrowDown");
    equal(toggle.getAttribute("aria-expanded"), "true");
    equal(document.activeElement.getAttribute("data-id"), "a");
    key(document.activeElement, "ArrowDown");
    equal(document.activeElement.getAttribute("data-id"), "c", "the disabled item is skipped");
    key(document.activeElement, "Escape");
    equal(toggle.getAttribute("aria-expanded"), "false");
    equal(document.activeElement, toggle);
    toggle.click();
    $1("[data-id=c]", nav).click();
    equal(calls.join(), "home,c");
    equal(toggle.getAttribute("aria-expanded"), "false", "choosing closes the group");
    // arrow keys along the top level
    const home = $1("[data-id=home]", nav);
    home.focus();
    key(home, "ArrowRight");
    equal(document.activeElement, toggle);
    key(toggle, "End");
    equal(document.activeElement, $1("[data-id=user]", nav), "End goes to the last item of the top level (ATH-56)");
    key(document.activeElement, "Home");
    equal(document.activeElement, home, "Home goes to the first item of the top level (ATH-56)");
    menu.update({ items: [{ id: "only", label: "Only" }] });
    equal($$(".menu-item", nav).length, 1);
    menu.destroy();
    assert(!document.querySelector("nav.athena-menu"), "destroyed");
});

test("menu: groups inside groups, keyboard in and out, active path, badges", async () => {
    const calls = [];
    const menu = A.generateMenu({
        parent: "wrapper", active: "deep",
        onNavigate: item => calls.push(item.id),
        items: [
            { id: "inbox", label: "Inbox", badge: 120, badgeLabel: "120 unread" },
            { id: "quiet", label: "Quiet", badge: 0 },
            { id: "more", label: "More", children: [
                { id: "one", label: "One" },
                { id: "sub", label: "Sub", children: [{ id: "deep", label: "Deep" }, { id: "deeper", label: "Deeper", children: [{ id: "deepest", label: "Deepest" }] }] }
            ] }
        ]
    });
    const nav = menu.element;
    equal($1("[data-id=inbox] .menu-badge", nav).textContent, "99+");
    equal($1("[data-id=inbox]", nav).getAttribute("aria-label"), "Inbox, 120 unread");
    assert(!$1("[data-id=quiet] .menu-badge", nav), "0 shows no badge");
    menu.setBadge("quiet", { text: 3, tone: "bad" });
    assert($1("[data-id=quiet] .menu-badge-bad", nav), "badge set later");
    menu.setBadge("quiet", null);
    assert(!$1("[data-id=quiet] .menu-badge", nav), "badge removed");
    // every group around the active item is marked
    assert($1("[data-id=more]", nav).closest("li").classList.contains("has-active"), "level 1");
    assert($1("[data-id=sub]", nav).closest("li").classList.contains("has-active"), "level 2");
    equal($1("[data-id=deep]", nav).getAttribute("aria-current"), "page");
    // keyboard: open the first level, go into the second, into the third, and back out
    const more = $1("[data-id=more]", nav);
    more.focus();
    key(more, "ArrowDown");
    equal(document.activeElement.getAttribute("data-id"), "one");
    key(document.activeElement, "ArrowDown");
    const sub = document.activeElement;
    equal(sub.getAttribute("data-id"), "sub");
    equal(sub.getAttribute("aria-haspopup"), "menu");
    key(sub, "ArrowRight");
    equal(sub.getAttribute("aria-expanded"), "true");
    equal(document.activeElement.getAttribute("data-id"), "deep");
    key(document.activeElement, "ArrowDown");
    const deeper = document.activeElement;
    equal(deeper.getAttribute("data-id"), "deeper");
    key(deeper, "ArrowRight");
    equal(document.activeElement.getAttribute("data-id"), "deepest");
    // ArrowLeft closes only the innermost group and returns to its toggle
    key(document.activeElement, "ArrowLeft");
    equal(document.activeElement, deeper);
    equal(deeper.getAttribute("aria-expanded"), "false");
    equal(sub.getAttribute("aria-expanded"), "true", "the outer group stays open");
    key(deeper, "ArrowLeft");
    equal(document.activeElement, sub);
    equal(more.getAttribute("aria-expanded"), "true");
    // choosing a deep item closes everything, returns the focus to the top toggle, and navigates
    key(sub, "ArrowRight");
    $1("[data-id=deep]", nav).click();
    equal(calls.join(), "deep");
    equal(more.getAttribute("aria-expanded"), "false");
    equal(sub.getAttribute("aria-expanded"), "false");
    equal(document.activeElement, more);
    // Escape closes the innermost group first
    more.click();
    $1("[data-id=sub]", nav).click();
    equal($1("[data-id=sub]", nav).getAttribute("aria-expanded"), "true");
    key($1("[data-id=deep]", nav), "Escape");
    equal($1("[data-id=sub]", nav).getAttribute("aria-expanded"), "false");
    equal(more.getAttribute("aria-expanded"), "true");
    menu.destroy();
});

test("table: data source with virtual scrolling asks for chunks while scrolling", async () => {
    const asked = [];
    let failChunk = null;
    const table = A.generateTable({
        parent: "wrapper", id: "rv", chunkSize: 50, virtual: { height: 200, rowHeight: 30 }, filter: true, filterDelay: 10,
        columns: [{ key: "id" }, { key: "name" }],
        dataSource: async ({ page, pageSize, sort, filter }) => {
            asked.push(page);
            if (failChunk === page) throw new Error("Chunk failed");
            const total = filter ? 120 : 10000;
            const rows = Array.from({ length: Math.min(pageSize, total - page * pageSize) }, (_, i) => ({ id: page * pageSize + i, name: (filter ? filter + " " : "row ") + (page * pageSize + i) }));
            return { rows: sort?.descending ? rows.reverse() : rows, total };
        }
    });
    const scroller = $1("#rv .athena-table-scroll");
    const rendered = () => $$("#rv tbody tr:not(.athena-table-spacer)");
    const until = async check => { for (let i = 0; i < 80 && !check(); i++) await tick(25); assert(check(), "timed out, asked " + asked.join()); };
    await until(() => rendered().length > 0 && !rendered()[0].classList.contains("athena-table-placeholder"));
    equal($1("#rv table").getAttribute("aria-rowcount"), "10001");
    assert(scroller.scrollHeight >= 10000 * 30, "scroll height of all the rows: " + scroller.scrollHeight);
    assert(rendered().length < 40, "only a window in the DOM");
    equal($1("td", rendered()[0]).textContent, "0");
    // scrolling far away: the rows around it are asked for, nothing in between
    scroller.scrollTop = 30 * 5000;
    scroller.dispatchEvent(new Event("scroll"));
    await until(() => rendered().some(tr => $1("td", tr).textContent === "5000"));
    assert(asked.includes(100), "chunk of row 5000 was asked: " + asked.join());
    assert(!asked.includes(50) && !asked.includes(60), "chunks in between were skipped: " + asked.join());
    // a chunk that fails shows a message with Retry, then recovers
    failChunk = 152;
    scroller.scrollTop = 30 * 7600;
    scroller.dispatchEvent(new Event("scroll"));
    await until(() => $1("#rv .athena-table-status button"));
    assert(!$1("#rv .athena-table-status").hidden, "status visible");
    failChunk = null;
    $1("#rv .athena-table-status button").click();
    await until(() => rendered().some(tr => $1("td", tr).textContent === "7600"));
    assert($1("#rv .athena-table-status").hidden, "status hidden after the retry");
    // filter and sort start again from the top with a new total
    type($1("#rv .athena-table-filter"), "x");
    await until(() => $1("#rv table").getAttribute("aria-rowcount") === "121");
    equal(scroller.scrollTop, 0);
    $$("#rv thead th.sortable")[0].click();
    $$("#rv thead th.sortable")[0].click();
    await until(() => rendered().length > 0 && $1("td", rendered()[0]).textContent === "49");
});

test("charts: zoom with the keyboard, the pointer and code; long series; streaming push", async () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="zc"></div>');
    const t0 = Date.UTC(2026, 10, 19, 0, 0, 0);
    const n = 2000;
    const times = Array.from({ length: n }, (_, i) => t0 + i * 60000);
    const data = Array.from({ length: n }, (_, i) => Math.sin(i / 50) * 10 + (i === 1000 ? 40 : 0));
    const zooms = [];
    const chart = A.generateChart({ parent: "zc", id: "zoomable", type: "line", zoom: true, times, series: [{ name: "wave", data }], onZoom: r => zooms.push(r) });
    // a long series: few DOM nodes, no dots, the peak is kept
    assert($$("#zoomable .chart-point").length === 0, "no dots for a long series");
    const points = $1("#zoomable .chart-line").getAttribute("points").split(" ").length;
    assert(points < 1200, "decimated to the width of the plot: " + points);
    assert($$("#zoomable .chart-tick").length > 5, "ticks");
    const peakY = Math.min(...$1("#zoomable .chart-line").getAttribute("points").split(" ").map(p => Number(p.split(",")[1])));
    assert(peakY < 100, "the single peak survives the decimation: " + peakY);
    // keyboard: + zooms in, arrows pan, 0 resets
    const hit = $1("#zoomable .chart-hit");
    equal(hit.getAttribute("tabindex"), "0");
    key(hit, "+");
    const z1 = chart.getZoom();
    assert(z1 && z1.to - z1.from < (n * 60000) * 0.6, "zoomed in");
    equal(zooms.length, 1);
    assert($1("#zoomable .chart-reset"), "reset button while zoomed");
    key($1("#zoomable .chart-hit"), "ArrowRight");
    const z2 = chart.getZoom();
    assert(z2.from > z1.from, "panned right");
    key($1("#zoomable .chart-hit"), "0");
    equal(chart.getZoom(), null);
    assert(!$1("#zoomable .chart-reset"), "no reset button when not zoomed");
    // by code, and the axis follows: fewer points, so the dots come back
    chart.zoom(t0 + 10 * 60000, t0 + 30 * 60000);
    equal($$("#zoomable .chart-point").length > 0, true, "dots when few points are in view");
    // dragging over the plot
    chart.resetZoom();
    const box = $1("#zoomable .chart-hit").getBoundingClientRect();
    const fire = (type, x) => $1("#zoomable .chart-hit").dispatchEvent(new PointerEvent(type, { clientX: x, clientY: box.top + 20, pointerId: 3, bubbles: true, button: 0 }));
    fire("pointerdown", box.left + box.width * 0.25);
    fire("pointermove", box.left + box.width * 0.5);
    assert(!$1("#zoomable .chart-selection").hasAttribute("display"), "selection shown while dragging");
    fire("pointerup", box.left + box.width * 0.5);
    const dragged = chart.getZoom();
    assert(dragged && dragged.from > t0 + n * 60000 * 0.2 && dragged.to < t0 + n * 60000 * 0.55, "zoomed to the dragged range");
    // double click resets
    $1("#zoomable .chart-hit").dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    equal(chart.getZoom(), null);
    // streaming: pushes are batched, old points drop out
    const live = A.generateChart({ parent: "zc", id: "live", type: "area", maxPoints: 5, times: [t0, t0 + 1000], series: [{ name: "v", data: [1, 2] }] });
    for (let i = 0; i < 20; i++) live.push({ x: t0 + (i + 2) * 1000, values: i });
    const data5 = () => $$("#live ~ details tbody tr").length;
    for (let i = 0; i < 60 && !$1("#live").getAttribute("aria-label").includes("v"); i++) await tick(25);
    await tick(250);
    const svgNow = document.getElementById("live");
    assert(svgNow, "chart still there");
    equal($$("#live .chart-point").length, 5, "only the last 5 points are kept");
    equal(svgNow.querySelector(".chart-point").getAttribute("aria-label").includes("15"), true, "the oldest kept point is number 15");
    void data5;
    live.destroy();
    chart.destroy();
    $1("#zc").remove();
});

test("router: auth rules, roles, guard, hooks and onChange", async () => {
    const wrapper = document.getElementById("wrapper");
    const log = [];
    let signedIn = false;
    let roles = [];
    const page = name => () => { wrapper.textContent = name; log.push("page:" + name); };
    const router = A.createRouter({
        mode: "hash", outlet: "wrapper", focusContent: true,
        auth: { isSignedIn: () => signedIn, hasRole: role => roles.includes(role), loginPath: "/login", homePath: "/home", forbiddenPath: "/denied" },
        onRender: ctx => log.push("render:" + ctx.path),
        onShown: ctx => log.push("shown:" + ctx.path),
        routes: {
            "/home": page("home"),
            "/login": { handler: page("login"), guestOnly: true },
            "/denied": page("denied"),
            "/account": { handler: page("account"), auth: true },
            "/admin": { handler: page("admin"), auth: true, roles: ["admin"] },
            "/custom": { handler: page("custom"), guard: ctx => (ctx.query.ok === "1" ? undefined : "/home") },
            "/stay": { handler: page("stay"), guard: () => false }
        }
    });
    const seen = [];
    const stop = router.onChange(ctx => seen.push(ctx.path));
    const go = async path => {
        location.hash = path;
        for (let i = 0; i < 40; i++) { await tick(25); if (router.current() && "#" + router.current().path === location.hash.split("?")[0] && wrapper.textContent) break; }
        await tick(30);
    };
    router.start();
    await go("/account");
    // not signed in: sent to the login page with the place to come back to
    equal(router.current().path, "/login");
    equal(location.hash, "#/login?next=%2Faccount");
    equal(wrapper.textContent, "login");
    // signed in: a guest only page sends them home, the account opens
    signedIn = true;
    await go("/login");
    equal(router.current().path, "/home");
    await go("/account");
    equal(wrapper.textContent, "account");
    // roles
    await go("/admin");
    equal(router.current().path, "/denied");
    roles = ["admin"];
    await go("/admin");
    equal(wrapper.textContent, "admin");
    // the own guard: redirect, and false stays where it is
    await go("/custom");
    equal(router.current().path, "/home");
    await go("/custom?ok=1");
    equal(wrapper.textContent, "custom");
    await go("/stay");
    equal(wrapper.textContent, "custom", "guard returning false keeps the page");
    // hooks and the focus
    assert(log.includes("render:/account") && log.includes("shown:/account"), "hooks: " + log.join());
    equal(document.activeElement, wrapper, "the outlet got the focus");
    assert(seen.includes("/admin") && seen.includes("/home"), "onChange: " + seen.join());
    stop();
    router.stop();
    location.hash = "";
    await tick(60);
    wrapper.removeAttribute("tabindex");
});

test("small parts: page header, facts, empty state, loading, stat tone and note, format helpers", async () => {
    const header = A.generatePageHeader({ parent: "wrapper", title: "<b>Hosts</b>", description: "All of them", breadcrumbs: [{ label: "Home", href: "#/" }, { label: "Hosts" }],
        actions: [A.generateButton({ text: "Add" }).element] });
    equal(header.element.tagName, "HEADER");
    equal($1("h1", header.element).textContent, "<b>Hosts</b>");
    assert(!$1("h1 b", header.element), "title is text");
    equal($$(".breadcrumb-item", header.element).length, 2);
    equal($1(".page-actions button", header.element).textContent, "Add");
    header.setDescription("");
    assert($1(".page-description", header.element).hidden, "empty description hidden");
    const facts = A.generateFacts({ parent: "wrapper", inline: true, items: [{ term: "OS", description: "Linux" }, { term: "Tags", description: [A.generateBadge({ text: "a" })] }] });
    equal($$("dt", facts.element).length, 2);
    equal($1("dd", facts.element).textContent, "Linux");
    facts.update({ items: [{ term: "Only", description: "<i>x</i>" }] });
    equal($1("dd", facts.element).textContent, "<i>x</i>");
    let clicked = 0;
    const empty = A.generateEmptyState({ parent: "wrapper", title: "Nothing here", message: "Add one", icon: "∅", action: { text: "Add host", onclick: () => clicked++ } });
    equal($1(".empty-title", empty.element).textContent, "Nothing here");
    $1("button", empty.element).click();
    equal(clicked, 1);
    const loading = A.generateLoading({ parent: "wrapper" });
    equal(loading.element.getAttribute("role"), "status");
    equal($1(".loading-text", loading.element).textContent, "Loading...");
    const stat = A.generateStat({ parent: "wrapper", label: "CPU", value: 91, tone: "bad", note: "of 100" });
    assert(stat.element.classList.contains("is-bad"), "tone class");
    equal($1(".stat-note", stat.element).textContent, "of 100");
    assert($1(".stat-value", stat.element).textContent.startsWith("91"), "value");
    assert($1(".stat-value", stat.element).textContent.includes("("), "tone word for screen readers");
    stat.update({ value: 12, tone: "ok", note: "" });
    assert(stat.element.classList.contains("is-ok") && !stat.element.classList.contains("is-bad"), "tone changed");
    assert($1(".stat-note", stat.element).hidden, "empty note hidden");
    // format helpers
    equal(A.formatDuration(350), "350 ms");
    assert(A.formatDuration(7500000).startsWith("2 hr"), "duration: " + A.formatDuration(7500000));
    const now = Date.UTC(2026, 10, 19, 12, 0, 0);
    equal(A.formatRelativeTime(now - 2 * 60000, now), "2 minutes ago");
    equal(A.formatRelativeTime(now + 3 * 86400000, now), "in 3 days");
    equal(A.formatRelativeTime(now - 86400000, now), "yesterday");
    equal(A.formatNumber(1234567.891), "1,234,567.89");
    assert(A.formatDate(Date.UTC(2026, 10, 19, 12)).includes("2026"), "date");
    equal(A.formatRelativeTime("nonsense"), "");
});

test("date and time range: presets fill the inputs, custom edits clear the preset, getRange moves with the clock", async () => {
    const seen = [];
    const range = A.generateDateTimeRange({ parent: "wrapper", label: "Time", onChange: v => seen.push(v.preset) });
    const [select, from, to] = range.inputs;
    equal(from.type, "datetime-local");
    equal(select.options.length, 6);
    select.value = "1h";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    equal(seen.join(), "1h");
    const a = new Date(from.value);
    const b = new Date(to.value);
    assert(Math.abs((b - a) - 3600000) < 61000, "one hour apart: " + (b - a));
    const r1 = range.getRange();
    assert(Math.abs(r1.to.getTime() - Date.now()) < 5000, "ends now");
    await tick(30);
    assert(range.getRange().to.getTime() > r1.to.getTime(), "a preset moves with the clock");
    // editing an input makes it a custom range
    from.value = "2026-01-01T08:00";
    from.dispatchEvent(new Event("change", { bubbles: true }));
    equal(seen.join(), "1h,");
    equal(select.value, "");
    equal(range.getValue().preset, "");
    equal(range.getRange().from.getFullYear(), 2026);
    // reversed range is reported
    to.value = "2025-12-31T08:00";
    to.dispatchEvent(new Event("change", { bubbles: true }));
    assert(range.validate().length > 0, "reversed range reported");
    assert($1(".field-error", range.element.parentElement).textContent.length > 0, "error text shown");
    range.setValue({ preset: "7d" });
    equal(select.value, "7d");
    assert(Math.abs(new Date(to.value) - new Date(from.value) - 7 * 86400000) < 61000, "7 days");
    equal(A.toLocalInput(new Date(2026, 10, 19, 9, 5)), "2026-11-19T09:05");
    equal(A.fromLocalInput("nope"), null);
    range.destroy();
});

test("auth: sign in form with autocomplete tokens, server errors, auth state in memory", async () => {
    let attempt = 0;
    const form = A.generateSignInForm({
        parent: "wrapper", remember: true,
        onSubmit: async values => {
            attempt++;
            if (attempt === 1) throw new Error("Wrong password");
            if (attempt === 2) throw Object.assign(new Error("Check the fields"), { fields: { username: "Unknown user" } });
            submitted.push(values);
        }
    });
    const inputs = name => $1("[name=" + name + "]", form.element);
    equal(form.element.tagName, "FORM");
    equal(inputs("username").getAttribute("autocomplete"), "username");
    equal(inputs("password").getAttribute("autocomplete"), "current-password");
    equal(inputs("password").type, "password");
    equal(inputs("remember").type, "checkbox");
    inputs("username").value = "anna";
    inputs("password").value = "secret!!";
    form.element.requestSubmit();
    for (let i = 0; i < 40 && !$1(".form-message", form.element).textContent; i++) await tick(25);
    equal($1(".form-message", form.element).textContent, "Wrong password");
    form.element.requestSubmit();
    for (let i = 0; i < 40 && !$1(".field-error", form.fields.username.element).textContent; i++) await tick(25);
    equal($1(".field-error", form.fields.username.element).textContent, "Unknown user");
    form.element.requestSubmit();
    for (let i = 0; i < 40 && attempt < 3; i++) await tick(25);
    await tick(30);
    equal(submitted.at(-1).password, "secret!!", "the password is sent as typed, not hashed");
    form.destroy();

    const signUp = A.generateSignUpForm({ parent: "wrapper", onSubmit: values => { submitted.push(values); } });
    equal(signUp.fields.password.element.querySelector("input").getAttribute("autocomplete"), "new-password");
    $1("[name=username]", signUp.element).value = "bela";
    $1("[name=email]", signUp.element).value = "bela@example.org";
    $1("[name=password]", signUp.element).value = "longenough1";
    $1("[name=confirmPassword]", signUp.element).value = "different11";
    signUp.element.requestSubmit();
    await tick(40);
    assert($1(".field-error", signUp.fields.confirmPassword.element).textContent.length > 0, "confirmation mismatch");
    $1("[name=confirmPassword]", signUp.element).value = "longenough1";
    signUp.element.requestSubmit();
    await tick(60);
    assert(!("confirmPassword" in submitted.at(-1)) && submitted.at(-1).email === "bela@example.org", "the confirmation is not sent");
    signUp.destroy();

    const change = A.generatePasswordChangeForm({ parent: "wrapper", username: "anna", onSubmit() {} });
    equal($1("[name=username]", change.element).hidden, true);
    equal($1("[name=newPassword]", change.element).getAttribute("autocomplete"), "new-password");
    change.destroy();
    equal($1("[name=email]", A.generatePasswordResetForm({ parent: "wrapper", onSubmit() {} }).element).type, "email");

    // the state of who is signed in lives in memory: nothing is written to a cookie or the storage
    const cookiesBefore = document.cookie;
    const auth = A.createAuthState({ restore: async () => ({ name: "Anna", roles: ["admin"] }) });
    const changes = [];
    auth.onChange(user => changes.push(user?.name ?? null));
    assert(!auth.isSignedIn(), "nobody at the start");
    await auth.restore();
    assert(auth.isSignedIn() && auth.hasRole("admin") && !auth.hasRole("root"), "restored from the server answer");
    auth.signOut();
    auth.signIn({ name: "Bela", role: "viewer" });
    assert(auth.hasRole("viewer"), "single role");
    equal(changes.join(), "Anna,,Bela");
    equal(document.cookie, cookiesBefore, "no cookie written");
    const failing = A.createAuthState({ restore: async () => { throw new Error("offline"); } });
    equal(await failing.restore(), null);
    assert(typeof auth.routerRules().isSignedIn === "function", "router rules");
});

test("appearance.css: themes and modes change the tokens, also on a preview element", async () => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = new URL("../../src/res/themes/appearance.css", location.href).href;
    document.head.append(link);
    await new Promise((resolve, reject) => { link.onload = resolve; link.onerror = () => reject(new Error("appearance.css did not load")); });
    const root = document.documentElement;
    const saved = { theme: root.dataset.theme, mode: root.dataset.mode };
    const manager = A.createThemeManager({ themes: [{ id: "athena" }, { id: "contrast" }], storageKey: "athena.test.appearance2" });
    const token = (node, name) => getComputedStyle(node).getPropertyValue(name).trim();
    manager.setTheme("athena");
    manager.setMode("light");
    equal(token(root, "--athena-bg"), "#fff");
    manager.setMode("dark");
    equal(token(root, "--athena-bg"), "#16181d");
    equal(getComputedStyle(document.body).backgroundColor, "rgb(22, 24, 29)");
    manager.setTheme("contrast");
    equal(token(root, "--athena-accent"), "#ffe14d");
    equal(token(root, "--series-1"), "#80d8ff");
    // an element with the two attributes has its own tokens (this is what the preview of the picker uses)
    const probe = document.createElement("div");
    probe.dataset.theme = "athena";
    probe.dataset.mode = "light";
    document.body.append(probe);
    equal(token(probe, "--athena-bg"), "#fff", "a light panel on a dark page");
    probe.remove();
    manager.destroy();
    localStorage.removeItem("athena.test.appearance2");
    link.remove();
    if (saved.theme) root.dataset.theme = saved.theme; else delete root.dataset.theme;
    if (saved.mode) root.dataset.mode = saved.mode; else delete root.dataset.mode;
});

test("text from data is only ever inserted as text, in every component that takes strings", async () => {
    // If any of these became markup there would be an <img src="x"> (or a <b>, <i>) in the page, and the handler would be reported by the CSP check.
    const H = '<img src="x" onerror="window.__pwned=1"><b>bold</b>';
    const bad = () => ({ hostile: H });
    void bad;
    const parent = "wrapper";
    const calls = {
        generateButton: () => A.generateButton({ parent, text: H }),
        generateField: () => A.generateField({ parent, name: "a", label: H, help: H, placeholder: H }),
        generateFieldSelect: () => A.generateField({ parent, name: "b", type: "select", label: H, options: [{ value: "1", text: H }], placeholder: H }),
        generateFieldChoices: () => A.generateField({ parent, name: "c", type: "radio", label: H, options: [{ value: H, text: H }] }),
        generateForm: () => A.generateForm({ parent, submitText: H, fields: [{ name: "d", label: H }] }),
        generateTabs: () => A.generateTabs({ parent, tabs: [{ id: "t1", label: H, content: H }, { id: "t2", label: H, content: H }] }),
        generateAccordion: () => A.generateAccordion({ parent, items: [{ title: H, content: H, open: true }] }),
        generateDropdown: () => A.generateDropdown({ parent, label: H, items: [{ label: H }] }),
        generateBreadcrumbs: () => A.generateBreadcrumbs({ parent, items: [{ label: H, href: "#/" }, { label: H }] }),
        generateSidebar: () => A.generateSidebar({ parent, items: [{ id: "s1", label: H, children: [{ id: "s2", label: H }] }] }),
        generateMenu: () => A.generateMenu({ parent, items: [{ id: "m1", label: H, icon: H, badge: H, avatar: { name: H }, children: [{ id: "m2", label: H }] }] }),
        generateCard: () => A.generateCard({ parent, title: H, content: H }),
        generateSection: () => A.generateSection({ parent, title: H, content: H }),
        generateBadge: () => A.generateBadge({ parent, text: H }),
        generateAvatar: () => A.generateAvatar({ parent, name: H }),
        generateStat: () => A.generateStat({ parent, label: H, value: H, note: H }),
        generateStatLink: () => A.generateStat({ parent, label: H, value: H, note: H, href: "#/x" }),
        generateChip: () => A.generateChip({ parent, text: H, count: H, onRemove: () => {} }),
        generateToolbar: () => A.generateToolbar({ parent, label: H, content: H, actions: H }),
        generateSplit: () => A.generateSplit({ parent, list: H, detail: H, listLabel: H, detailLabel: H }),
        generateCopyButton: () => A.generateCopyButton({ parent, label: H, ariaLabel: H, text: H }),
        generateSecretRow: () => A.generateSecretRow({ parent, label: H, value: H, masked: true }),
        generateLink: () => A.generateLink({ parent, text: H, href: "#/" }),
        generatePageHeader: () => A.generatePageHeader({ parent, title: H, description: H, breadcrumbs: [{ label: H }] }),
        generateFacts: () => A.generateFacts({ parent, items: [{ term: H, description: H }] }),
        generateEmptyState: () => A.generateEmptyState({ parent, title: H, message: H, icon: H, action: { text: H, onclick() {} } }),
        generateLoading: () => A.generateLoading({ parent, text: H }),
        generateAlert: () => A.generateAlert({ parent, message: H, title: H }),
        generateProgress: () => A.generateProgress({ parent, label: H, value: 5 }),
        generateTable: () => A.generateTable({ parent, caption: H, emptyText: H, columns: [{ key: "a", label: H }], rows: [{ a: H }, { a: H }],
            rowActions: [{ label: H, onclick() {} }], filter: true }),
        generateTableEmpty: () => A.generateTable({ parent, emptyText: H, columns: [{ key: "a", label: H }], rows: [] }),
        generateChart: () => A.generateChart({ parent, type: "bar", title: H, labels: [H], series: [{ name: H, data: [1] }], table: true }),
        generateChartPie: () => A.generateChart({ parent, type: "pie", title: H, labels: [H, H], series: [{ name: H, data: [1, 2] }] }),
        generateStepper: () => A.generateStepper({ parent, steps: [{ title: H, content: H }] }),
        generateAutocomplete: () => A.generateAutocomplete({ parent, label: H, options: [H] }),
        generateMultiSelect: () => A.generateMultiSelect({ parent, label: H, options: [{ value: "1", text: H }], value: ["1"] }),
        generateDateTimeRange: () => A.generateDateTimeRange({ parent, label: H }),
        generateDateRange: () => A.generateDateRange({ parent, label: H }),
        generateThemePicker: () => A.generateThemePicker({ parent, themeLabel: H, modeLabel: H,
            manager: A.createThemeManager({ themes: [{ id: "x", name: H, description: H }], storageKey: "athena.test.xss" }) }),
        generateTooltip: () => A.generateTooltip(A.generateButton({ parent, text: "t" }).element, H),
        generateSignIn: () => A.generateSignInForm({ parent, submitText: H, onSubmit() {} }),
        generateDropZone: () => A.generateDropZone({ parent, label: H }),
        generateFileUpload: () => A.generateFileUpload({ parent, label: H })
    };
    const failed = [];
    for (const [name, make] of Object.entries(calls)) {
        try {
            make();
        } catch (error) {
            failed.push(name + ": " + error.message);
        }
    }
    assert(!failed.length, "could not build: " + failed.join(" | "));
    A.showToast({ title: H, message: H });
    const dialogs = [
        A.showDialog({ title: H, content: [H, H], buttons: [{ text: H, value: 1 }] }),
        A.showConfirm({ title: H, message: H, confirmText: H, cancelText: H, typeToConfirm: H }),
        A.showFormDialog({ title: H, intro: H, fields: [{ name: "z", label: H }], submitText: H, cancelText: H, onSubmit() {} })
    ];
    A.alertDialog(H, { title: H, okText: H });
    A.promptDialog(H, { title: H, placeholder: H });
    await tick(30);
    assert(!document.querySelector("img[src=x]"), "a string became an <img>");
    assert(!document.querySelector("b"), "a string became a <b>");
    equal(window.__pwned, undefined, "a handler ran");
    // and it IS on the page, as text
    const text = document.body.textContent;
    assert(text.includes('<img src="x" onerror="window.__pwned=1"><b>bold</b>'), "the text is not shown");
    for (const dialog of dialogs) dialog.close?.(null);
    localStorage.removeItem("athena.test.xss");
});

test("Cookies: set, get, remove, encoding, expiry and the attributes", () => {
    const { Cookies } = A;
    Cookies.set("athena_t1", "a b;c=d&é", { sameSite: "strict" });
    equal(Cookies.get("athena_t1"), "a b;c=d&é");
    assert("athena_t1" in Cookies.get(), "all cookies include it");
    Cookies.set("athena_t2", "x", { expires: 1 });
    equal(Cookies.get("athena_t2"), "x");
    // The page may run in virtual time (see run.mjs), whose clock is ahead of the real one: the date has to be clearly in the past
    Cookies.set("athena_t2", "y", { expires: new Date(0) });
    equal(Cookies.get("athena_t2"), undefined, "a past date removes it");
    Cookies.remove("athena_t1");
    equal(Cookies.get("athena_t1"), undefined);
    equal(Cookies.get("never_set"), undefined);
});

test("CSS: Athena is in a cascade layer, so a plain rule of the application wins; tokens and dark mode", () => {
    const table = A.generateTable({ parent: "wrapper", columns: [{ key: "a" }], rows: [{ a: 1 }] });
    const cell = $1("td", table.element);
    equal(getComputedStyle(cell).paddingTop, "6px", "Athena's own padding");
    // a constructed style sheet is allowed by the strict policy of this page; its rules are not in a layer
    const sheet = new CSSStyleSheet();
    sheet.replaceSync("td { padding: 1px; }   :root { --athena-radius: 1px; }");
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    equal(getComputedStyle(cell).paddingTop, "1px", "a rule of the application with a low specificity beats .athena-table td");
    equal(getComputedStyle(document.documentElement).getPropertyValue("--athena-radius").trim(), "1px", "a token is set by the application");
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(item => item !== sheet);
    equal(getComputedStyle(cell).paddingTop, "6px");
    // tokens in use
    const dialog = A.showDialog({ title: "t", content: "x", size: "small" });
    equal(getComputedStyle(dialog.element).getPropertyValue("--dialog-width").trim(), "360px", "dialog width comes from --athena-dialog-small");
    dialog.close();
    // dark mode of the default theme: the attribute switches the colours
    const root = document.documentElement;
    const before = getComputedStyle(root).getPropertyValue("--athena-bg").trim();
    root.dataset.mode = "dark";
    equal(getComputedStyle(root).getPropertyValue("--athena-bg").trim(), "#16181d");
    equal(getComputedStyle(document.body).backgroundColor, "rgb(22, 24, 29)");
    root.dataset.mode = "light";
    equal(getComputedStyle(root).getPropertyValue("--athena-bg").trim(), before);
    delete root.dataset.mode;
});

test("createApp: the layout is built into any element, header and footer are optional", async () => {
    // the page of the tests already has an app from init(): take it away first (one app per page)
    const old = document.getElementById("container");
    const oldParent = old.parentElement;
    old.remove();
    try {
    document.body.insertAdjacentHTML("beforeend", '<section id="part-of-a-page"><h2 id="mine">Mine</h2></section>');
    const app = await A.createApp({ root: "#part-of-a-page", config: { generateHeader: false, generateFooter: false, generateWrappercontent: false } });
    equal(app.element.id, "part-of-a-page");
    assert(app.element.contains(app.container) && app.container.id === "container", "container inside the root");
    assert(app.element.contains(app.wrapper) && app.wrapper.id === "wrapper", "the wrapper is inside the root");
    equal(app.header, null);
    equal(app.footer, null);
    equal($1("#mine").textContent, "Mine", "what was in the root stays");
    A.generateButton({ parent: "wrapper", text: "in the app" });
    assert(app.wrapper.querySelector("button"), "components go into the wrapper by default");
    equal(app.container.parentElement, app.element, "not in the body");
    app.destroy();
    equal(document.getElementById("container"), null);
    $1("#part-of-a-page").remove();
    // with a header
    document.body.insertAdjacentHTML("beforeend", '<div id="app-two"></div>');
    const second = await A.createApp({ root: $1("#app-two"), config: { generateHeader: true, generateFooter: false, generateHeadercontent: false, generateWrappercontent: false } });
    assert(second.header && second.element.contains(second.header), "header inside the root");
    second.destroy();
    $1("#app-two").remove();
    let failed = false;
    try { await A.createApp({ root: "#nothing-here" }); } catch { failed = true; }
    assert(failed, "a missing root is an error");
    } finally {
        document.getElementById("container")?.remove();
        oldParent.append(old);
    }
});

test("charts: a redraw (streaming, zoom) keeps the keyboard focus and the series a person hid", async () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="fc"></div>');
    const t0 = Date.UTC(2026, 10, 19, 0, 0, 0);
    const chart = A.generateChart({ parent: "fc", id: "focus-chart", type: "line", zoom: true, times: [t0, t0 + 1000, t0 + 2000], series: [{ name: "a", data: [1, 2, 3] }, { name: "b", data: [3, 2, 1] }] });
    // the plot has the focus; zooming redraws the chart, and the focus stays on the plot of the new SVG
    const hit = () => $1("#focus-chart .chart-hit");
    hit().focus();
    assert(document.activeElement === hit(), "focus on the plot");
    key(hit(), "+");
    assert(chart.getZoom(), "zoomed");
    assert(document.activeElement === hit(), "the focus is on the plot of the new chart");
    key(hit(), "0");
    assert(document.activeElement === hit() && !chart.getZoom(), "still there after the reset");
    // a legend entry has the focus: it keeps it, and what was hidden stays hidden through a push
    const entry = () => $1("#focus-chart .chart-legend-item[data-legend='1']");
    entry().focus();
    key(entry(), "Enter");
    assert($$("#focus-chart [data-series='1'].chart-hidden").length > 0, "series 1 hidden");
    chart.push({ x: t0 + 3000, values: [4, 0] });
    for (let i = 0; i < 40 && $$("#focus-chart .chart-point").length < 4; i++) await tick(25);
    assert($$("#focus-chart [data-series='1'].chart-hidden").length > 0, "series 1 is still hidden after the redraw");
    equal(entry().getAttribute("aria-pressed"), "false");
    assert(document.activeElement === entry(), "the legend entry still has the focus");
    key(entry(), "Enter");
    assert($$("#focus-chart [data-series='1'].chart-hidden").length === 0, "shown again");
    chart.destroy();
    $1("#fc").remove();
});

test("dropdown: a native popover in the top layer, placed next to the button, keyboard, flips above near the bottom", async () => {
    const host = document.getElementById("wrapper");
    const dropdown = A.generateDropdown({ parent: host, label: "Actions", items: [{ label: "One" }, { label: "Two" }, { divider: true }, { label: "Three" }] });
    const toggle = $1(".dropdown-toggle", dropdown.element);
    const menu = $1("[role=menu]", dropdown.element);
    equal(menu.getAttribute("popover"), "auto");
    equal(toggle.getAttribute("popovertarget"), menu.id, "the browser toggles it");
    assert(!menu.matches(":popover-open") && getComputedStyle(menu).display === "none", "closed: not drawn");
    equal(toggle.getAttribute("aria-expanded"), "false");
    // open with the button: in the top layer, aria-expanded follows (synchronously), the menu sits just below the button
    toggle.click();
    assert(menu.matches(":popover-open"), "opened");
    equal(toggle.getAttribute("aria-expanded"), "true");
    await tick(30);
    const t = toggle.getBoundingClientRect();
    const m = menu.getBoundingClientRect();
    assert(Math.abs(m.top - (t.bottom + 4)) < 3 && Math.abs(m.left - t.left) < 3, `next to the button: menu ${Math.round(m.left)},${Math.round(m.top)} button ${Math.round(t.left)},${Math.round(t.bottom)}`);
    equal(getComputedStyle(menu).position, "fixed");
    // the keyboard: arrows move, Esc closes and the focus goes back to the button
    key(toggle, "ArrowDown");
    equal(document.activeElement.textContent, "One");
    key(document.activeElement, "ArrowDown");
    equal(document.activeElement.textContent, "Two");
    key(document.activeElement, "Escape");
    assert(!menu.matches(":popover-open"), "closed by Esc");
    equal(toggle.getAttribute("aria-expanded"), "false");
    equal(document.activeElement, toggle, "the focus is back on the button");
    // open() and close() of the handle
    dropdown.open();
    assert(menu.matches(":popover-open"), "open()");
    dropdown.close();
    assert(!menu.matches(":popover-open"), "close()");
    // right aligned: the right edges line up
    // (in the middle of the window: near an edge the menu is pushed back inside, which is another test)
    const middle = document.createElement("div");
    middle.id = "middle-box";
    host.append(middle);
    middle.style.marginLeft = "600px";
    const right = A.generateDropdown({ parent: middle, label: "Right", align: "right", items: [{ label: "A long enough item to be wider than the button" }] });
    const rightToggle = $1(".dropdown-toggle", right.element);
    rightToggle.click();
    await tick(30);
    const rm = $1("[role=menu]", right.element).getBoundingClientRect();
    assert(Math.abs(rm.right - rightToggle.getBoundingClientRect().right) < 3, "right edges line up");
    right.close();
    // near the left edge of the window a menu that does not fit is pushed back inside
    const edge = A.generateDropdown({ parent: host, label: "Edge", align: "right", items: [{ label: "An item that is far wider than the room to the left of this button" }] });
    $1(".dropdown-toggle", edge.element).click();
    await tick(30);
    assert($1("[role=menu]", edge.element).getBoundingClientRect().left >= 3, "kept inside the window");
    edge.close();
    middle.remove();
    // near the bottom of the window there is no room below: it opens above
    const low = el => { el.style.position = "fixed"; el.style.left = "20px"; el.style.bottom = "6px"; };
    const lowDropdown = A.generateDropdown({ parent: document.body, label: "Low", items: [{ label: "x" }, { label: "y" }, { label: "z" }] });
    low(lowDropdown.element);
    $1(".dropdown-toggle", lowDropdown.element).click();
    await tick(30);
    const lm = $1("[role=menu]", lowDropdown.element).getBoundingClientRect();
    const lt = $1(".dropdown-toggle", lowDropdown.element).getBoundingClientRect();
    assert(lm.bottom <= lt.top + 1, `above the button: menu bottom ${Math.round(lm.bottom)}, button top ${Math.round(lt.top)}`);
    lowDropdown.element.remove();
    // destroy
    dropdown.destroy();
    assert(!document.contains(menu), "destroyed");
});

test("tooltip: a popover that shows on hover and focus, hides on leave, blur and Esc, never on touch", async () => {
    const lane = document.createElement("div");
    document.getElementById("wrapper").append(lane);
    lane.style.marginLeft = "500px";     // away from the edge: near it a centred tooltip is pushed back inside
    const button = A.generateButton({ parent: lane, text: "Help" }).element;
    const tip = A.generateTooltip(button, "Opens the help");
    equal(tip.getAttribute("role"), "tooltip");
    equal(tip.getAttribute("popover"), "manual");
    equal(button.getAttribute("aria-describedby"), tip.id);
    assert(!tip.matches(":popover-open"), "hidden at the start");
    const host = button.closest(".has-tooltip");
    host.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "touch" }));
    assert(!tip.matches(":popover-open"), "a touch does not show it");
    host.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    assert(tip.matches(":popover-open"), "shown on hover");
    await tick(30);
    const b = button.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    assert(t.bottom <= b.top + 1 && Math.abs((t.left + t.width / 2) - (b.left + b.width / 2)) < 3, "above the button, centred");
    host.dispatchEvent(new PointerEvent("pointerleave"));
    assert(!tip.matches(":popover-open"), "hidden on leave");
    // (a headless window does not always have the focus, so the focusin event may not come by itself)
    button.focus();
    button.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    assert(tip.matches(":popover-open"), "shown on focus");
    key(button, "Escape");
    assert(!tip.matches(":popover-open"), "Esc hides it");
    button.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    // not cut off by a parent that hides what overflows
    const box = document.createElement("div");
    box.id = "clip";
    document.getElementById("wrapper").append(box);
    const inner = A.generateButton({ parent: box, text: "In a box" }).element;
    const innerTip = A.generateTooltip(inner, "Not cut off");
    inner.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    assert(innerTip.matches(":popover-open") && innerTip.getBoundingClientRect().height > 0, "drawn in the top layer");
    inner.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    box.remove();
    lane.remove();
});

test("dropdown and tooltip without the popover API: the plain fallback (hidden, a click outside, CSS)", async () => {
    // A browser without the popover API is made up by taking the method away for a moment
    const real = HTMLElement.prototype.showPopover;
    HTMLElement.prototype.showPopover = undefined;
    try {
        const dropdown = A.generateDropdown({ parent: "wrapper", label: "Old browser", items: [{ label: "One" }, { label: "Two" }] });
        const toggle = $1(".dropdown-toggle", dropdown.element);
        const menu = $1("[role=menu]", dropdown.element);
        assert(!menu.hasAttribute("popover") && menu.hidden, "a plain, hidden menu");
        assert(!toggle.hasAttribute("popovertarget"), "no popovertarget");
        toggle.click();
        assert(!menu.hidden, "opened by the click");
        equal(toggle.getAttribute("aria-expanded"), "true");
        document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
        assert(menu.hidden, "a click outside closes it");
        equal(toggle.getAttribute("aria-expanded"), "false");
        toggle.click();
        $1("[role=menuitem]", dropdown.element).click();
        assert(menu.hidden && document.activeElement === toggle, "choosing closes it and the focus goes back");
        key(toggle, "ArrowDown");
        assert(!menu.hidden && document.activeElement.textContent === "One", "ArrowDown opens it and goes to the first item");
        key(document.activeElement, "Escape");
        assert(menu.hidden, "Esc closes it");

        const button = A.generateButton({ parent: "wrapper", text: "Old help" }).element;
        const tip = A.generateTooltip(button, "A tooltip");
        assert(!tip.hasAttribute("popover") && tip.classList.contains("tooltip-text"), "a CSS tooltip");
        const short = tip.getBoundingClientRect().height;
        const long = A.generateTooltip(A.generateButton({ parent: "wrapper", text: "Long help" }).element, "A long tooltip text ".repeat(12));
        const box = long.getBoundingClientRect();
        assert(box.width <= 320.5 && box.height > short * 1.5, `a long CSS tooltip wraps within 20rem (ATH-73): ${box.width} x ${box.height}`);
        equal(button.getAttribute("aria-describedby"), tip.id);
    } finally {
        HTMLElement.prototype.showPopover = real;
    }
});

// The motion tests turn the motion on for their own length (the rest of the suite runs with it off)
const withMotion = async (fn, mode = "full") => {
    A.setMotion(mode);
    try {
        await fn();
    } finally {
        A.setMotion("reduce");
    }
};
const waitUntil = async (check, message, ms = 3000) => {
    for (let i = 0; i < ms / 25 && !(await check()); i++) await tick(25);
    assert(await check(), message);
};

test("motion: the preference lives on <html>, the tokens follow it, the functions read it", async () => {
    const root = document.documentElement;
    const seen = [];
    const stop = A.onMotionChange(state => seen.push(state.preference + ":" + state.reduced));
    A.setMotion("full");
    equal(root.dataset.motion, "full");
    equal(A.getMotion(), "full");
    equal(A.prefersReducedMotion(), false);
    equal(A.readDuration("--athena-duration-base"), 200);
    equal(A.readDuration("--athena-duration-slow"), 360);
    A.setMotion("reduce");
    equal(root.dataset.motion, "reduce");
    equal(A.prefersReducedMotion(), true);
    equal(A.readDuration("--athena-duration-base"), 0, "the tokens are 0 under reduced motion");
    equal(A.readDuration("--athena-duration-fast"), 0);
    equal(A.setMotion("sideways"), false, "an unknown value is refused");
    A.setMotion("system");
    assert(!("motion" in root.dataset), "system: no attribute");
    const systemReduced = A.prefersReducedMotion();     // what the system says (the machine of the test decides)
    A.setMotion("reduce");
    stop();
    equal(seen.join(), "full:false,reduce:true,system:" + systemReduced + ",reduce:true");
});

test("motion: animate() runs a Web Animation and resolves at the end; under reduced motion it does nothing", async () => {
    const box = document.createElement("div");
    document.getElementById("wrapper").append(box);
    await withMotion(async () => {
        const running = A.animate(box, [{ opacity: 0 }, { opacity: 1 }], { duration: 120 });
        equal(box.getAnimations().length, 1, "an animation is running");
        const animation = await running;
        assert(animation && animation.playState === "finished", "it finished: " + animation?.playState);
        // cancelling with a signal: resolves, does not reject
        const controller = new AbortController();
        const cancelled = A.animate(box, [{ translate: "0 0" }, { translate: "40px 0" }], { duration: 2000, signal: controller.signal });
        controller.abort();
        await cancelled;
        equal(box.getAnimations().length, 0, "cancelled");
        // fadeOut removes the element
        const gone = document.createElement("div");
        document.getElementById("wrapper").append(gone);
        await A.fadeOut(gone, { duration: 60 });
        assert(!gone.isConnected, "fadeOut removed it");
    });
    equal(await A.animate(box, [{ opacity: 0 }, { opacity: 1 }], { duration: 5000 }), null, "reduced: nothing");
    equal(box.getAnimations().length, 0);
    const other = document.createElement("div");
    document.getElementById("wrapper").append(other);
    await A.fadeOut(other);
    assert(!other.isConnected, "reduced: fadeOut removes at once");
});

test("motion: transition() waits for the CSS transition (and not longer than it lasts), flip() slides what moved, tween() counts", async () => {
    // a constructed style sheet is allowed by the strict policy of this page
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(".mt { opacity: 1; transition: opacity 90ms linear; } .mt.off { opacity: 0; } .flip-list { display: flex; flex-direction: column; } .flip-list > div { height: 20px; }");
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const box = document.createElement("div");
    box.className = "mt";
    document.getElementById("wrapper").append(box);
    try {
        await withMotion(async () => {
            const t0 = performance.now();
            await A.transition(box, () => box.classList.add("off"));
            const took = performance.now() - t0;
            assert(took >= 60 && took < 1000, "waited for the transition: " + Math.round(took) + " ms");
            equal(A.transitionTime(box), 90);
            // flip: reverse a list, the children that moved are animated, the promise resolves when they are over
            const list = document.createElement("div");
            list.className = "flip-list";
            list.innerHTML = "<div>a</div><div>b</div><div>c</div>";
            document.getElementById("wrapper").append(list);
            const kids = [...list.children];
            const done = A.flip(list, () => list.append(...[...list.children].reverse()), { duration: 150 });
            assert(kids[0].getAnimations().length === 1 && kids[2].getAnimations().length === 1, "the first and the last moved and slide");
            equal(kids[1].getAnimations().length, 0, "the one in the middle did not move");
            await done;
            equal(kids[0].getAnimations().length, 0, "over");
            // a new child fades in
            const fresh = document.createElement("div");
            await A.flip(list, () => list.prepend(fresh), { duration: 60 });
            assert(!fresh.getAnimations().length, "the new one has faded in");
            list.remove();
        });
        // reduced motion: flip only does the change (nothing slides)
        const list2 = document.createElement("div");
        list2.className = "flip-list";
        list2.innerHTML = "<div>a</div><div>b</div>";
        document.getElementById("wrapper").append(list2);
        const first = list2.children[0];
        await A.flip(list2, () => list2.append(first));
        equal(list2.lastElementChild, first, "the change was done");
        equal(first.getAnimations().length, 0, "and nothing slides");
        list2.remove();
    } finally {
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter(item => item !== sheet);
        box.remove();
    }
});

test("motion: spring, easings, stagger, sequence, parallel, tween", async () => {
    const { easing, duration } = A.spring();
    assert(/^linear\(0, /.test(easing) && easing.endsWith("1)"), "a linear() easing: " + easing.slice(0, 40));
    assert(duration > 150 && duration < 3000, "a duration: " + duration);
    assert(A.spring({ stiffness: 400, damping: 40 }).duration < duration, "a stiffer, damped spring settles sooner");
    equal(A.easings.linear(0.3), 0.3);
    equal(A.easings.easeOutCubic(0), 0);
    equal(A.easings.easeOutCubic(1), 1);
    assert(A.easings.easeOutBack(0.7) > 1 || A.easings.easeOutBack(0.9) > 1, "back overshoots");
    equal(A.staggerDelays(5, 40).join(), "0,40,80,120,160");
    equal(A.staggerDelays(5, 40, "end").join(), "160,120,80,40,0");
    equal(A.staggerDelays(5, 40, "center").join(), "80,40,0,40,80");
    const log = [];
    await A.sequence([async () => { await tick(30); log.push("a"); }, async () => { log.push("b"); }]);
    equal(log.join(), "a,b", "one after the other");
    log.length = 0;
    await A.parallel([async () => { await tick(40); log.push("slow"); }, async () => { log.push("fast"); }]);
    equal(log.join(), "fast,slow", "together");
    const calls = [];
    await A.stagger(["x", "y", "z"], (item, index, delay) => calls.push(item + index + ":" + delay), { step: 10 });
    equal(calls.join(), "x0:0,y1:10,z2:20");
    // tween
    await withMotion(async () => {
        const values = [];
        const running = A.tween({ from: 0, to: 100, duration: 120, onUpdate: value => values.push(value) });
        await running;
        assert(values.length >= 2 && values.at(-1) === 100, "ends on the value: " + values.at(-1));
        assert(values.every((value, index) => index === 0 || value >= values[index - 1]), "never goes back");
        const point = [];
        await A.tween({ from: { x: 0, y: 10 }, to: { x: 4, y: 0 }, duration: 60, onUpdate: value => point.push(value) });
        assert(point.at(-1).x === 4 && point.at(-1).y === 0, "objects too");
        const stopped = [];
        const slow = A.tween({ from: 0, to: 1, duration: 5000, onUpdate: value => stopped.push(value) });
        await tick(60);
        slow.cancel();
        await slow;
        assert(stopped.length > 0 && stopped.at(-1) < 1, "cancelled on the way");
    });
    const jump = [];
    await A.tween({ from: 0, to: 7, duration: 5000, onUpdate: value => jump.push(value) });
    equal(jump.join(), "7", "reduced: one jump to the end");
});

test("motion: viewTransition() uses the API when there is one and motion is wanted", async () => {
    const real = document.startViewTransition;
    const calls = [];
    document.startViewTransition = update => {
        calls.push("start");
        const done = Promise.resolve(update());
        return { updateCallbackDone: done, finished: done };
    };
    try {
        let ran = 0;
        await withMotion(async () => {
            await A.viewTransition(() => { ran++; });
        });
        equal(calls.length, 1, "used in full motion");
        equal(ran, 1);
        await A.viewTransition(() => { ran++; });
        equal(calls.length, 1, "not used under reduced motion");
        equal(ran, 2, "but the update was run");
        let failure = null;
        try {
            await withMotion(() => A.viewTransition(() => { throw new Error("page failed"); }));
        } catch (error) {
            failure = error.message;
        }
        equal(failure, "page failed", "an error of the update comes out");
        document.startViewTransition = undefined;
        await withMotion(async () => { await A.viewTransition(() => { ran++; }); });
        equal(ran, 3, "without the API the update is just run");
    } finally {
        document.startViewTransition = real;
    }
});

test("motion: a dialog and a toast fade out before they are taken away; at once under reduced motion", async () => {
    await withMotion(async () => {
        const dialog = A.showDialog({ title: "Fading", content: "x" });
        assert(getComputedStyle(dialog.element).transitionDuration.includes("0.2s"), "the dialog has a transition: " + getComputedStyle(dialog.element).transitionDuration);
        await tick(300);
        dialog.close("done");
        assert(dialog.element.isConnected && !dialog.element.open, "closed, but still there while it fades");
        equal(await dialog, "done", "the promise does not wait for the fade");
        await waitUntil(() => !dialog.element.isConnected, "taken away after the fade");
        const toast = A.showToast({ message: "Bye", duration: 0 });
        const node = $1(".toast");
        toast.close();
        assert(node.classList.contains("is-leaving") && node.isConnected, "leaving");
        await waitUntil(() => !node.isConnected, "removed after the fade");
    });
    const quick = A.showDialog({ title: "Quick", content: "x" });
    quick.close();
    assert(!quick.element.isConnected, "reduced: removed at once");
    A.showToast({ message: "Quick", duration: 0 }).close();
    assert(!$1(".toast"), "reduced: the toast is gone at once");
});

test("motion: a chart animates its first drawing only, a skeleton shimmers, both stand still under reduced motion", async () => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="mc"></div>');
    await withMotion(async () => {
        const chart = A.generateChart({ parent: "mc", id: "m-chart", type: "bar", labels: ["a", "b"], series: [{ data: [3, 5] }] });
        assert($1("#m-chart").classList.contains("athena-chart-animated"), "the first drawing animates");
        equal(getComputedStyle($1("#m-chart .chart-bar")).animationName, "athena-grow");
        equal(getComputedStyle($1("#m-chart .chart-bar")).animationDuration, "0.36s");
        chart.update({ series: [{ data: [4, 6] }] });
        assert(!$1("#m-chart").classList.contains("athena-chart-animated"), "a redraw does not animate again");
        chart.destroy();
        const still = A.generateChart({ parent: "mc", id: "m-still", type: "line", animate: false, labels: ["a", "b"], series: [{ data: [3, 5] }] });
        assert(!$1("#m-still").classList.contains("athena-chart-animated"), "animate: false");
        still.destroy();
        const line = A.generateChart({ parent: "mc", id: "m-line", type: "line", labels: ["a", "b", "c"], series: [{ data: [1, 3, 2] }] });
        equal(getComputedStyle($1("#m-line .chart-line")).animationName, "athena-draw");
        equal($1("#m-line .chart-line").getAttribute("pathLength"), "1");
        line.destroy();
        const skeleton = A.generateSkeleton({ parent: "mc", lines: 3 });
        equal($$(".athena-skeleton-line", skeleton.element).length, 3);
        equal(skeleton.element.getAttribute("role"), "status");
        equal(getComputedStyle($1(".athena-skeleton-line", skeleton.element)).animationName, "athena-shimmer");
        skeleton.destroy();
    });
    const chart = A.generateChart({ parent: "mc", id: "m-reduced", type: "bar", labels: ["a"], series: [{ data: [3] }] });
    equal(getComputedStyle($1("#m-reduced .chart-bar")).animationDuration, "0s", "reduced: the animation has no length");
    chart.destroy();
    const skeleton = A.generateSkeleton({ parent: "mc" });
    equal(getComputedStyle($1(".athena-skeleton-line", skeleton.element)).animationName, "none");
    $1("#mc").remove();
});

test("motion: a theme change cross-fades, the router can use a view transition, a table slides its rows", async () => {
    // the theme manager
    const root = document.documentElement;
    const saved = { theme: root.dataset.theme, mode: root.dataset.mode };
    const manager = A.createThemeManager({ themes: [{ id: "a" }, { id: "b" }], storageKey: "athena.test.motion" });
    await withMotion(async () => {
        manager.setTheme("b");
        assert(root.classList.contains("athena-switching"), "crossfading");
        await waitUntil(() => !root.classList.contains("athena-switching"), "the class goes away again", 2000);
    });
    manager.setMode("dark");
    assert(!root.classList.contains("athena-switching"), "reduced: no cross-fade");
    manager.destroy();
    localStorage.removeItem("athena.test.motion");
    if (saved.theme) root.dataset.theme = saved.theme; else delete root.dataset.theme;
    if (saved.mode) root.dataset.mode = saved.mode; else delete root.dataset.mode;

    // the router
    const real = document.startViewTransition;
    let started = 0;
    document.startViewTransition = update => {
        started++;
        const done = Promise.resolve(update());
        return { updateCallbackDone: done, finished: done };
    };
    const host = document.getElementById("wrapper");
    const router = A.createRouter({ mode: "hash", outlet: "wrapper", transition: true, routes: { "/m1": () => { host.textContent = "page one"; }, "/m2": () => { host.textContent = "page two"; } } });
    try {
        await withMotion(async () => {
            router.start();
            location.hash = "#/m1";
            await waitUntil(() => host.textContent === "page one", "page one is drawn");
            location.hash = "#/m2";
            await waitUntil(() => host.textContent === "page two", "page two is drawn");
            assert(started >= 2, "both changes were view transitions: " + started);
        });
        const before = started;
        location.hash = "#/m1";
        await waitUntil(() => host.textContent === "page one", "reduced: page one again");
        equal(started, before, "reduced: no view transition");
    } finally {
        router.stop();
        document.startViewTransition = real;
        location.hash = "";
        await tick(60);
    }

    // the table
    const table = A.generateTable({ parent: "wrapper", id: "anim-table", animateRows: true, columns: [{ key: "n", label: "N" }], rows: [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }] });
    await withMotion(async () => {
        $1("#anim-table thead th").click();     // sort ascending: nothing moves
        $1("#anim-table thead th").click();     // descending: the rows change places
        const moving = $$("#anim-table tbody tr").filter(tr => tr.getAnimations().length > 0);
        assert(moving.length >= 2, "rows slide: " + moving.length);
        equal($1("#anim-table tbody tr td").textContent, "4");
    });
    table.destroy();
});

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
const press = (target, name, options = {}) => target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...options }));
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
    const { generateJsonTree, MAX_CHILDREN, MAX_DEPTH, MAX_TEXT } = await import("../../src/json-tree.js");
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
    const { generateJsonTree, MAX_CHILDREN, MAX_DEPTH, MAX_NODES } = await import("../../src/json-tree.js");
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
    const { generateJsonTree, findTerm, markedText, MAX_TEXT } = await import("../../src/json-tree.js");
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
    assert($1(".code-diff-skip", view.element).textContent.includes("unchanged"));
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

/* ------------------NAVIGATION------------------- */

test("tabs: lazy content and arrow keys", () => {
    let lazy = 0;
    const tabs = A.generateTabs({ parent: "wrapper", tabs: [{ id: "a", label: "A", content: "AA" }, { id: "b", label: "B", content: () => { lazy++; return "BB"; } }] });
    assert(tabs.getActive() === "a" && lazy === 0);
    key($1("[role=tablist]", tabs.element), "ArrowRight");
    assert(tabs.getActive() === "b" && lazy === 1);
    assert($$("[role=tabpanel]", tabs.element)[0].hidden && !$$("[role=tabpanel]", tabs.element)[1].hidden);
});

test("accordion, dropdown, pagination, sidebar", async () => {
    const accordion = A.generateAccordion({ parent: "wrapper", items: [{ title: "1", content: "c1", open: true }, { title: "2", content: "c2" }] });
    const items = $$("details.accordion-item", accordion.element);
    assert(items[0].open && !items[1].open, "the item marked open starts open");
    $1("summary", items[1]).click();
    for (let i = 0; i < 20 && items[0].open; i++) await tick(10);   // the toggle event comes as a task of its own
    assert(!items[0].open && items[1].open, "single open");
    accordion.toggle(0, true);
    for (let i = 0; i < 20 && items[1].open; i++) await tick(10);
    assert(items[0].open && !items[1].open, "toggle(index, true) opens one and closes the other");
    const several = A.generateAccordion({ parent: "wrapper", multiple: true, items: [{ title: "a", content: "x", open: true }, { title: "b", content: "y", open: true }] });
    assert($$("details[open]", several.element).length === 2, "several open when multiple");

    let picked = "";
    const dropdown = A.generateDropdown({ parent: "wrapper", label: "Menu", items: [{ label: "One", onclick: item => { picked = item.label; } }, { divider: true }, { label: "Two", disabled: true }] });
    const menuOpen = () => $1("[role=menu]", dropdown.element).matches(":popover-open");
    $1(".dropdown-toggle", dropdown.element).click();
    assert(menuOpen(), "dropdown closed");
    $1("[role=menuitem]", dropdown.element).click();
    assert(picked === "One" && !menuOpen(), "pick");

    const pagination = A.generatePagination({ parent: "wrapper", total: 95, pageSize: 10 });
    pagination.setPage(10);
    equal($1("[aria-current=page]", pagination.element).textContent, "10");
    pagination.setTotal(20);
    equal(pagination.getPage(), 2);

    const sidebar = A.generateSidebar({ parent: "wrapper", items: [{ id: "a", label: "A" }, { id: "g", label: "G", children: [{ id: "c", label: "C" }] }], active: "c" });
    assert(!$1(".sidebar-sublist", sidebar.element).hidden, "parent of the active item is closed");
});

test("header menu: submenu opens, picks, closes", async () => {
    const parent = $1("#menu-more .menu-parent");
    assert(parent, "no submenu parent");
    equal(parent.getAttribute("aria-expanded"), "false");
    parent.click();
    equal(parent.getAttribute("aria-expanded"), "true");
    const list = $1("#menu-more .submenu");
    assert(!list.hidden, "submenu hidden");
    key(parent, "ArrowDown");
    equal(document.activeElement.textContent, "Sub A");
    key(list, "ArrowDown");
    equal(document.activeElement.textContent, "Sub C", "disabled entry is skipped");
    $$(".submenu-item", list)[1].click();
    assert(!navCalls.includes("Sub B"), "disabled entry fired");
    key(list, "Enter");
    equal(navCalls.at(-1), "Sub C");
    assert(list.hidden && document.activeElement === parent, "not closed after choosing");
    parent.click();
    key(list, "Escape");
    assert(list.hidden, "Esc did not close");
    parent.click();
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    assert(list.hidden, "outside click did not close");
    $1("#menu-plain span").click();
    equal(navCalls.at(-1), "Plain");
});

test("router: params, query, redirect guard, not found", async () => {
    const seen = [];
    const router = A.createRouter({
        routes: { "/": () => seen.push("home"), "/u/:id": c => seen.push(`u${c.params.id}${c.query.x}`), "/priv": () => seen.push("priv"), "/login": () => seen.push("login") },
        beforeEach: c => (c.path === "/priv" ? "/login" : undefined),
        notFound: c => seen.push(`404${c.path}`)
    });
    router.start();
    await tick(20);
    router.navigate("/u/5?x=1");
    await tick(20);
    router.navigate("/nope");
    await tick(20);
    router.navigate("/priv");
    await tick(20);
    router.stop();
    location.hash = "";
    equal(seen.join(","), "home,u51,404/nope,login");
});

/* ------------------INPUTS------------------- */

test("a form reports one change per action of an autocomplete or multiselect: a keystroke, a choice, a removed chip", async () => {
    const changes = [];
    const form = A.generateForm({
        parent: "wrapper",
        fields: [{ name: "city", type: "autocomplete", label: "City", options: ["Hungary", "Hungary2", "Italy"], onChange: value => changes.push(["city", value]) },
            { name: "tags", type: "multiselect", label: "Tags", options: ["a", "b"], onChange: value => changes.push(["tags", [...value]]) }],
        onChange: (values, field) => changes.push(["form", field.name])
    });
    const city = form.fields.city.element.querySelector("input");
    type(city, "h");
    equal(changes.filter(c => c[0] === "city").length, 1, "one keystroke, one report of the field: " + JSON.stringify(changes));
    equal(changes.filter(c => c[0] === "form").length, 1, "and one of the form");
    type(city, "hu");
    equal(changes.filter(c => c[0] === "city").length, 2);
    await tick();
    key(city, "ArrowDown");
    key(city, "Enter");
    equal(changes.filter(c => c[0] === "city").length, 3, "choosing from the list is one more");
    equal(changes.filter(c => c[0] === "city").at(-1)[1], "Hungary2");
    // a multiselect: typing is a search, not a change of the value
    const tags = form.fields.tags.element.querySelector("input");
    const before = changes.length;
    type(tags, "a");
    await tick();
    equal(changes.length, before, "typing in a multiselect changes nothing");
    key(tags, "ArrowDown");
    key(tags, "Enter");
    equal(changes.filter(c => c[0] === "tags").length, 1, "choosing a tag is one report");
    // the validation still follows the typing: a required autocomplete that is emptied shows its message once it was touched
    const strict = A.generateForm({ parent: "wrapper", fields: [{ name: "x", type: "autocomplete", label: "X", options: ["One"], required: true }], onSubmit: () => {} });
    const x = strict.fields.x.element.querySelector("input");
    x.dispatchEvent(new Event("blur", { bubbles: true }));
    equal(strict.fields.x.element.querySelector(".field-error").textContent.length > 0, true, "required, left empty: an error");
    type(x, "One");
    equal(strict.fields.x.element.querySelector(".field-error").textContent, "", "typing a value takes the error away");
});

test("autocomplete: filter, keyboard, async source ignores stale answers", async () => {
    const autocomplete = A.generateAutocomplete({ parent: "wrapper", options: ["Hungary", "Hungary2", "Italy"] });
    type(autocomplete.input, "hun");
    await tick();
    equal($$("[role=option]", autocomplete.element).length, 2);
    key(autocomplete.input, "ArrowDown");
    key(autocomplete.input, "Enter");
    equal(autocomplete.getValue(), "Hungary2");
    const remote = A.generateAutocomplete({ parent: "wrapper", options: async query => { await tick(5); return [`${query}!`]; } });
    type(remote.input, "ab");
    type(remote.input, "abc");
    await tick(40);
    equal($$("[role=option]", remote.element).length, 1);
    equal($1("[role=option]", remote.element).textContent, "abc!");
});

test("autocomplete: allowFreeText keeps Enter for the typed text and never shifts the layout", async () => {
    const entered = [];
    const auto = A.generateAutocomplete({
        parent: "wrapper", options: ["Hungary", "Hungary2", "Italy"],
        allowFreeText: true, onEnter: text => entered.push(text)
    });
    const button = document.createElement("button");
    button.id = "below-combo";
    button.textContent = "Below";
    button.addEventListener("click", () => entered.push("clicked"));
    auto.element.after(button);
    const before = button.getBoundingClientRect().top;
    type(auto.input, "hun");
    await tick();
    assert($1("[role=option]", auto.element), "the list is open");
    equal(auto.input.getAttribute("aria-activedescendant"), null, "no option is pre-highlighted with free text");
    equal(button.getBoundingClientRect().top, before, "the overlay does not move the content below");
    key(auto.input, "Enter", { isComposing: true });
    equal(entered.length, 0, "Enter during IME composition is ignored");
    assert(!$1(".combobox-list", auto.element).hidden, "the list stays open during composition");
    key(auto.input, "Enter");
    equal(entered.join(","), "hun", "Enter reports the typed text");
    equal(auto.getValue(), "hun", "the typed text is the value");
    assert($1(".combobox-list", auto.element).hidden, "the list closes on Enter");
    type(auto.input, "hun");
    await tick();
    key(auto.input, "ArrowDown");
    key(auto.input, "Enter");
    equal(auto.getValue(), "Hungary", "ArrowDown then Enter still chooses a suggestion");
    type(auto.input, "ita");
    await tick();
    auto.input.dispatchEvent(new Event("blur"));
    assert($1(".combobox-list", auto.element).hidden, "the list closes on blur");
    button.click();
    assert(entered.includes("clicked"), "a button below the field is still clickable");
    button.remove();
});

test("multi select: choose, chips, backspace", async () => {
    const select = A.generateMultiSelect({ parent: "wrapper", options: [{ value: "h", text: "Hungary" }, { value: "i", text: "Italy" }] });
    select.input.focus();
    select.input.dispatchEvent(new Event("focus"));   // a headless window does not always have the focus, so the event may not come by itself
    await tick();
    for (const option of $$("[role=option]", select.element)) option.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    equal(JSON.stringify(select.getValue()), '["h","i"]');
    equal($$(".chip", select.element).length, 2);
    key(select.input, "Backspace");
    equal(JSON.stringify(select.getValue()), '["h"]');
});

test("stepper: validation blocks, advances, finishes", async () => {
    let finished = false;
    let allow = false;
    const stepper = A.generateStepper({ parent: "wrapper", steps: [{ title: "1", content: "one", validate: () => allow || "Blocked" }, { title: "2", content: "two" }], onFinish: () => { finished = true; } });
    await stepper.next();
    assert(stepper.getCurrent() === 0 && $1(".stepper .field-error").textContent === "Blocked");
    allow = true;
    await stepper.next();
    assert(stepper.getCurrent() === 1 && $1(".stepper-panel:not([hidden])").textContent === "two");
    await stepper.next();
    assert(finished, "not finished");
});

test("file upload: accepts only valid files", () => {
    const upload = A.generateFileUpload({ parent: "wrapper", accept: ".txt", maxSize: 10 });
    upload.add([new File(["hello"], "a.txt", { type: "text/plain" }), new File(["x".repeat(50)], "big.txt", { type: "text/plain" }), new File(["x"], "img.png", { type: "image/png" })]);
    equal(upload.getFiles().length, 1);
    assert($1(".field-error", upload.element).textContent.includes("big.txt"), "size error");
});

test("drop zone: validates dropped files and reports the rest", () => {
    const dropped = [];
    const rejected = [];
    const zone = A.generateDropZone({ parent: "wrapper", accept: ".txt", maxSize: 10, maxFiles: 1, onDrop: files => dropped.push(...files), onReject: items => rejected.push(...items) });
    const data = new DataTransfer();
    for (const file of [new File(["a"], "a.txt"), new File(["b"], "b.txt"), new File(["x"], "c.png"), new File(["x".repeat(50)], "big.txt")]) data.items.add(file);
    zone.element.dispatchEvent(new DragEvent("dragenter", { dataTransfer: data, bubbles: true, cancelable: true }));
    assert(zone.element.classList.contains("dropzone-over"), "over state");
    zone.element.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
    assert(!zone.element.classList.contains("dropzone-over"), "over state cleared");
    equal(dropped.map(file => file.name).join(), "a.txt");
    equal(rejected.length, 3);
    zone.setDisabled(true);
    zone.element.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
    equal(dropped.length, 1, "disabled zone ignores drops");
});

test("wysiwyg: source view round trips and sanitizes", () => {
    const editor = A.generateWysiwyg({ parent: "wrapper", label: "Body", value: "<p>Hi <b>there</b></p>" });
    const toggle = $1(".rt-source", editor.element);
    assert(toggle, "source button");
    toggle.click();
    const source = $1(".rt-source-view", editor.element);
    assert(!source.hidden && editor.editor.hidden, "source open");
    assert(source.value.includes("there") && source.value.startsWith("<p>"), "source shows the HTML");
    source.value = '<p>ok</p><script>alert(1)</script><img src=x onerror=alert(1)>';
    toggle.click();
    equal(editor.getValue(), "<p>ok</p>");
    assert(source.hidden && !editor.editor.hidden, "source closed");
    const form = A.generateForm({ parent: "wrapper", fields: [{ name: "body", type: "wysiwyg" }], onSubmit: () => {} });
    assert($1(".rt-source", form.element), "wysiwyg form field has the source button");
});

test("date range: end picker follows the start, reversed range is reported", async () => {
    const range = A.generateDateRange({ parent: "wrapper", label: "Period", from: "2026-02-01", max: "2026-12-31" });
    const [from, to] = range.inputs;
    equal(to.min, "2026-02-01");
    equal(from.max, "2026-12-31");
    to.value = "2026-01-15";
    to.dispatchEvent(new Event("change", { bubbles: true }));
    assert($1(".field-error", range.element.parentElement).textContent.includes("must not be before"), "reversed range not reported");
    to.value = "2026-03-01";
    to.dispatchEvent(new Event("change", { bubbles: true }));
    equal($1(".field-error", range.element.parentElement).textContent, "");
    equal(JSON.stringify(range.getValue()), '{"from":"2026-02-01","to":"2026-03-01"}');
});

/* ------------------RICH TEXT------------------- */

test("rich text: unsafe markup never survives", () => {
    const rich = A.generateRichText({
        parent: "wrapper", label: "Notes",
        value: '<p onclick="x()" style="color:red">Hi<script>alert(1)<\/script><img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a> <a href="https://ok.example/">good</a></p><iframe src="//evil"></iframe><style>p{}</style>'
    });
    const html = rich.getValue();
    assert(!/script|onclick|onerror|style|iframe|<img|javascript:/i.test(html), `unsafe markup left: ${html}`);
    assert(html.includes("Hi") && html.includes('href="https://ok.example/"') && html.includes('rel="noopener noreferrer"'), `lost safe content: ${html}`);
    equal(A.sanitizeHtml('<div>a</div><b>b</b>'), "<p>a</p><strong>b</strong>");
    equal(A.sanitizeHtml('<a href="//evil.com">x</a>'), "<a>x</a>");
    equal(rich.editor.getAttribute("aria-labelledby"), $1(".field-label").id);
});

test("sanitizer: malformed markup, namespaces, clobbering names, and URL schemes", () => {
    const hostile = [
        '<p>safe</p></body><script>window.__sanitizerRan = true</script><p>still safe',
        '<svg><a xlink:href="javascript:alert(1)">svg text</a><foreignObject><img src=x onerror=alert(1)></foreignObject></svg><math><mi>x</mi></math><p>math-safe</p>',
        '<form id="document" name="forms"><input name="location"></form><div id="__proto__" name="constructor">kept text</div>',
        '<p><a href="java&#x09;script:alert(1)" id="location" name="__proto__">bad scheme</a>' +
            '<a href="data:text/html,unsafe">data</a><a href="vbscript:msgbox(1)">vbscript</a>' +
            '<a href="//evil.example/path">protocol-relative</a><a href="/safe/path">relative</a></p>',
    ];

    delete window.__sanitizerRan;
    const output = hostile.map(input => A.sanitizeHtml(input)).join("");
    equal(window.__sanitizerRan, undefined, "malformed input executed script");
    assert(!/<(?:script|svg|math|form|input|foreignObject)\b/i.test(output), `dangerous element survived: ${output}`);
    assert(!/\s(?:on[a-z]+|id|name|xlink:href)=/i.test(output), `unsafe or clobbering attribute survived: ${output}`);
    assert(!/(?:javascript|vbscript|data):|\/\/evil\.example/i.test(output), `unsafe URL survived: ${output}`);
    assert(output.includes("still safe") && output.includes("math-safe") && output.includes("kept text"), `safe text was lost: ${output}`);
    assert(output.includes('<a href="/safe/path"'), `safe relative URL was lost: ${output}`);
});

test("sanitizer: resource-bearing elements are removed", () => {
    const resource = `${location.origin}/__sanitizer_resource_probe?from=strict-suite`;
    const output = A.sanitizeHtml(
        `<img src="${resource}"><iframe src="${resource}"></iframe><video poster="${resource}"></video>` +
        `<object data="${resource}"></object><embed src="${resource}">`
    );
    assert(!/<(?:img|iframe|video|object|embed)\b/i.test(output), `resource-bearing element survived: ${output}`);
});

test("rich text: toolbar formats the selection and reports the state", () => {
    const changes = [];
    const rich = A.generateRichText({ parent: "wrapper", value: "<p>Hello world</p>", onChange: html => changes.push(html) });
    rich.editor.focus();
    const range = document.createRange();
    range.selectNodeContents($1("p", rich.editor));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    $1(".rt-bold", rich.element).click();
    equal(rich.getValue(), "<p><strong>Hello world</strong></p>");
    equal($1(".rt-bold", rich.element).getAttribute("aria-pressed"), "true");
    assert(changes.length > 0, "onChange not called");
    $1("[aria-label='Bulleted list']", rich.element).click();
    assert(rich.getValue().includes("<ul>"), `list not created: ${rich.getValue()}`);
});

test("rich text: paste is sanitized, empty content reads as empty", () => {
    const rich = A.generateRichText({ parent: "wrapper", placeholder: "Write..." });
    equal(rich.getValue(), "");
    assert(rich.editor.classList.contains("rt-empty"), "placeholder state");
    rich.editor.focus();
    const range = document.createRange();
    range.selectNodeContents(rich.editor);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    const data = new DataTransfer();
    data.setData("text/html", '<p>pasted</p><script>alert(1)<\/script><span style="color:red" onclick="x()">!</span>');
    data.setData("text/plain", "pasted!");
    rich.editor.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    const html = rich.getValue();
    assert(html.includes("pasted") && !/script|style|onclick/.test(html), `paste not cleaned: ${html}`);
    assert(!rich.editor.classList.contains("rt-empty"), "still marked empty");
    A.generateRichText({ parent: "wrapper", value: "<p><br></p>" });
});

/* ------------------TABLES------------------- */

test("table: selection, sort, inline edit, csv", () => {
    const edits = [];
    const rows = [{ n: "b", a: 2 }, { n: "a", a: 10 }, { n: "c, d", a: 5 }];
    const table = A.generateTable({ parent: "wrapper", id: "tt", columns: [{ key: "n", label: "N", editable: true }, { key: "a", editable: true }], rows, selectable: true, onEdit: (row, name, value) => edits.push([name, value]) });
    $$("#tt tbody input[type=checkbox]")[0].click();
    equal(table.getSelected().length, 1);
    $1("#tt thead input[type=checkbox]").click();
    equal(table.getSelected().length, 3);
    $$("#tt thead th.sortable")[1].click();
    assert($$("#tt tbody tr")[0].textContent.includes("2") && $$("#tt tbody tr")[2].textContent.includes("10"), "numeric sort");
    const cell = $$("#tt td.editable").find(td => td.textContent === "5");
    cell.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    const input = $1("#tt .athena-table-edit");
    input.value = "7";
    key(input, "Enter", { isComposing: true });
    assert($1("#tt .athena-table-edit") === input && edits.length === 0, "Enter during IME composition does not finish the edit");
    key(input, "Enter");
    assert(edits.length === 1 && edits[0][1] === 7 && rows[2].a === 7, "inline edit");
    assert(table.toCsv().startsWith("N,a\r\n") && table.toCsv().includes('"c, d"'), "csv");
});

test("table: columns resize with the mouse and the keyboard, double click resets", () => {
    const resized = [];
    const table = A.generateTable({
        parent: "wrapper", id: "rt", resizableColumns: true, onColumnResize: (name, width) => resized.push([name, width]),
        columns: [{ key: "a", label: "A" }, { key: "b", label: "B" }, { key: "c", label: "C", width: 200 }],
        rows: [{ a: "x", b: "y", c: "z" }]
    });
    const handles = $$("#rt .athena-col-resizer");
    equal(handles.length, 3);
    const startA = $1("#rt thead th").offsetWidth;
    pointer(handles[0], "pointerdown", 100);
    pointer(handles[0], "pointermove", 160);
    pointer(handles[0], "pointerup", 160);
    const after = table.getColumnWidths();
    equal(after.a, startA + 60, "dragged width");
    assert(after.a > 40 && Object.keys(after).length === 3, "all widths frozen");
    equal($1("#rt table").style.tableLayout, "fixed");
    const second = $$("#rt .athena-col-resizer")[1];
    const widthB = table.getColumnWidths().b;
    key(second, "ArrowRight");
    equal(table.getColumnWidths().b, widthB + 10, "keyboard +10");
    key($$("#rt .athena-col-resizer")[1], "ArrowLeft", { shiftKey: true });
    equal(table.getColumnWidths().b, widthB - 40, "keyboard shift -50");
    for (let i = 0; i < 30; i++) key($$("#rt .athena-col-resizer")[1], "ArrowLeft", { shiftKey: true });
    equal(table.getColumnWidths().b, 40, "minimum width");
    assert(resized.length > 3 && resized[0][0] === "a", "onColumnResize");
    $$("#rt .athena-col-resizer")[2].dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    equal(table.getColumnWidths().c, 200, "double click restores the configured width");
    // a resizer must not sort the column
    $$("#rt .athena-col-resizer")[0].click();
    assert(!$1("#rt [aria-sort]"), "resizer triggered a sort");
});

test("table: virtual scrolling renders a window and keeps the scroll height", async () => {
    const rows = Array.from({ length: 5000 }, (_, i) => ({ id: i, name: `row ${i}` }));
    const table = A.generateTable({ parent: "wrapper", id: "vt", columns: [{ key: "id" }, { key: "name" }], rows, virtual: { height: 200, rowHeight: 30 } });
    const scroller = $1("#vt .athena-table-scroll");
    const rendered = () => $$("#vt tbody tr:not(.athena-table-spacer)");
    assert(rendered().length > 0 && rendered().length < 40, `rendered ${rendered().length} rows`);
    equal($1("#vt table").getAttribute("aria-rowcount"), "5001");
    equal(rendered()[0].getAttribute("aria-rowindex"), "2");
    const total = scroller.scrollHeight;
    assert(total >= 5000 * 30, `scroll height ${total}`);
    scroller.scrollTop = 30 * 2500;
    scroller.dispatchEvent(new Event("scroll"));   // headless Chrome sends it late, sometimes not at all
    const firstRow = () => Number(rendered()[0].textContent.match(/^\d+/)[0]);
    // The scroll event and its animation frame come late in headless Chrome: wait for the window to move.
    for (let i = 0; i < 40 && firstRow() < 2400; i++) await tick(50);
    const first = firstRow();
    assert(first > 2400 && first < 2500, `first rendered row ${first}`);
    assert(rendered().length < 40, "window grew");
    equal(scroller.scrollHeight, total, "scroll height changed");
    equal(scroller.scrollTop, 30 * 2500, "scroll position jumped");
    // sorting re-renders without losing the window
    $$("#vt thead th.sortable")[0].click();
    await frame();
    assert(rendered().length < 40, "sort rendered everything");
    table.setRows(rows.slice(0, 3));
    equal(rendered().length, 3);
    equal(scroller.scrollTop, 0);
});

test("table: virtual scrolling with a filter", async () => {
    const rows = Array.from({ length: 1000 }, (_, i) => ({ id: i, name: i % 100 === 0 ? `special ${i}` : `row ${i}` }));
    A.generateTable({ parent: "wrapper", id: "vf", columns: [{ key: "id" }, { key: "name" }], rows, virtual: true, filter: true });
    const filter = $1("#vf .athena-table-filter");
    type(filter, "special");
    await frame();
    equal($$("#vf tbody tr").length, 10);
    equal($1("#vf table").getAttribute("aria-rowcount"), "11");
});

/* ------------------SESSION, FORMS, I18N, THEME------------------- */

test("session: set, get, clear, listeners", () => {
    A.logout();
    let events = 0;
    const off = A.onSessionChange(() => events++);
    A.setSession({ user: { name: "x" }, token: "t", remember: true });
    assert(A.isLoggedIn() && A.getSession().user.name === "x");
    A.logout();
    off();
    assert(!A.isLoggedIn() && events === 2);
});

test("login form: remember me, registration translated", () => {
    A.generateLoginForm();
    assert($1("#loginForm-remember-control"), "no remember checkbox");
    $1("#loginForm-username-control").value = "u";
    $1("#loginForm-remember-control").click();
    $1("#loginForm-submit-login").click();
    assert(submitted.at(-1)?.remember === true && submitted.at(-1)?.username === "u", "login data");
    A.clearWrapper();
    A.setLocale("hu");
    A.generateRegistrationForm();
    equal($1("#registrationForm-username-label").textContent, "Felhasználónév: ");
    A.setLocale("en");
});

test("components render safely", () => {
    A.generateTooltip(A.generateButton({ parent: "wrapper", text: "tt" }).element, "tip");
    assert($1(".has-tooltip > [role=tooltip]"), "tooltip");
    equal(A.generateAvatar({ parent: "wrapper", name: "Ada Lovelace" }).textContent, "AL");
    equal($1(".stat-good", A.generateStat({ parent: "wrapper", label: "E", value: 1, delta: -5, invertDelta: true }).element)?.textContent, "▼ 5%");
    const link = A.generateLink({ parent: "wrapper", text: "x", href: "https://e.com", external: true });
    assert(link.rel === "noopener noreferrer" && link.target === "_blank", "external link");
    const card = A.generateCard({ parent: "wrapper", title: "<b>x</b>", content: "<i>y</i>" });
    assert(!$1("i, b", card.element) && card.element.textContent.includes("<i>y</i>"), "content must be text");
});

test("theme switch replaces the stylesheet", async () => {
    await A.setTheme({ id: 1 });
    equal($$("link[data-athena-theme]").length, 1);
    assert($1("link[data-athena-theme]").href.includes("dark"));
    equal(getComputedStyle(document.documentElement).getPropertyValue("--athena-bg").trim(), "#16181d");
    await A.setTheme({ id: 0 });
    equal(getComputedStyle(document.documentElement).getPropertyValue("--athena-bg").trim(), "#fff");
});

/* ------------------BOARD------------------- */

const boardColumns = [{ id: "todo", title: "To do" }, { id: "doing", title: "Doing" }, { id: "done", title: "Done" }];
const boardCards = () => [
    { id: "a", column: "todo", title: "Alpha" }, { id: "b", column: "todo", title: "Beta" }, { id: "c", column: "todo", title: "Gamma" },
    { id: "d", column: "doing", title: "Delta" }, { id: "e", column: "doing", title: "Epsilon" },
];
const makeBoard = (options = {}) => {
    document.getElementById("wrapper").insertAdjacentHTML("beforeend", '<div id="bd"></div>');
    return A.createBoard({ element: "bd", columns: boardColumns, cards: boardCards(), ...options });
};
const lane = id => $$(`#bd .board-cards[data-column-id="${id}"] .board-card`).map(node => node.dataset.cardId).join("");
const cardNode = id => $1(`#bd .board-card[data-card-id="${id}"]`);
const said = () => $1("#bd").nextElementSibling.textContent;
const boardCleanup = board => {
    board.destroy();
    $1("#bd")?.remove();
};
const mouse = (type, target, x, y, extra = {}) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y, pointerId: 3, isPrimary: true, pointerType: "mouse", ...extra }));
const middleOf = node => { const r = node.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, rect: r }; };

test("board: columns, cards, counts and roles are there; titles are text, never HTML", () => {
    const board = makeBoard({ cards: [...boardCards(), { id: "x", column: "done", title: '<img src=x onerror="window.__boardPwned=1">' }], label: "Work" });
    equal($1("#bd").getAttribute("role"), "group"); equal($1("#bd").getAttribute("aria-label"), "Work");
    equal($$("#bd .board-column").length, 3); equal($$("#bd .board-column-title").map(node => node.textContent).join(), "To do,Doing,Done");
    equal($$("#bd .board-column-title")[0].tagName, "H3");
    equal(lane("todo"), "abc"); equal(lane("doing"), "de"); equal(lane("done"), "x");
    equal($$("#bd .board-count").map(node => node.textContent).join(), "3,2,1");
    equal($1('#bd .board-cards[data-column-id="todo"]').getAttribute("role"), "list"); equal(cardNode("a").getAttribute("role"), "listitem");
    equal($$("#bd [tabindex='0']").length, 1, "one card is in the tab order"); equal(cardNode("a").getAttribute("tabindex"), "0");
    assert(!$1("#bd img") && window.__boardPwned === undefined, "a title is text");
    assert(cardNode("x").textContent.includes("<img"), "and shown as it is");
    assert($1("#bd .board-empty[hidden]", $1('#bd .board-column[data-column-id="todo"]')), "no empty note in a column with cards");
    assert($1('#bd .board-column[data-column-id="done"] .board-empty').hidden, "the note of a column with one card is hidden");
    boardCleanup(board);
});

test("board: the keyboard picks a card up, moves it within and between columns, and drops it (onMove tells the application)", () => {
    const moves = [];
    const board = makeBoard({ onMove: move => { moves.push(move); } });
    const a = cardNode("a");
    a.focus(); key(a, " ");
    assert(said().includes("Alpha picked up from To do, position 1 of 3"), said());
    key(a, "ArrowDown"); equal(lane("todo"), "bac"); assert(said().includes("To do, position 2 of 3"), said());
    key(a, "ArrowDown"); key(a, "ArrowDown"); equal(lane("todo"), "bca");
    key(a, "ArrowDown"); assert(said().includes("can not move that way"), "blocked at the end");
    key(a, "ArrowRight"); equal(lane("todo"), "bc"); equal(lane("doing"), "dea", "the index is cut to the column");
    key(a, "ArrowUp"); equal(lane("doing"), "dae"); key(a, "Home"); equal(lane("doing"), "ade"); key(a, "ArrowRight"); equal(lane("done"), "a");
    equal(document.activeElement, a, "the focus stays on the card while it moves");
    key(a, "ArrowRight"); assert(said().includes("can not move that way"), "no column to the right");
    key(a, "ArrowLeft"); key(a, "End"); equal(lane("doing"), "dea");
    equal(moves.length, 0, "nothing is reported before the drop");
    key(a, "Enter");
    equal(moves.length, 1); equal(moves[0].id, "a"); equal(moves[0].from.column, "todo"); equal(moves[0].from.index, 0); equal(moves[0].to.column, "doing"); equal(moves[0].to.index, 2);
    equal(moves[0].card.title, "Alpha", "the application's own object comes back"); assert(said().includes("Alpha dropped in Doing, position 3 of 3"), said());
    assert(!a.classList.contains("is-picked"));
    key(a, "ArrowDown"); equal(lane("doing"), "dea", "a card that is not picked up does not move: the arrow only moves the focus");
    boardCleanup(board);
});

test("board: Escape and leaving the board put a picked-up card back; dropping where it was is no move", () => {
    const moves = [];
    const board = makeBoard({ onMove: move => { moves.push(move); } });
    const a = cardNode("a"); a.focus();
    key(a, " "); key(a, "ArrowRight"); key(a, "ArrowRight"); equal(lane("done"), "a"); key(a, "Escape");
    equal(lane("todo"), "abc"); equal(lane("done"), ""); assert(said().includes("cancelled")); equal(moves.length, 0);
    key(a, " "); key(a, "ArrowDown"); key(a, "ArrowUp"); key(a, " ");
    equal(moves.length, 0, "back where it was: no onMove"); equal(lane("todo"), "abc");
    key(a, " "); key(a, "ArrowRight"); equal(lane("doing"), "ade");
    document.body.focus(); a.blur(); a.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: document.body }));
    equal(lane("todo"), "abc", "the focus left the board: the card is back"); equal(moves.length, 0);
    boardCleanup(board);
});

test("board: the arrow keys move the focus between cards when nothing is picked up; Enter opens; one tab stop follows the focus", () => {
    const opened = [];
    const board = makeBoard({ onOpen: card => { opened.push(card.id); } });
    const a = cardNode("a"); a.focus();
    key(a, "ArrowDown"); equal(document.activeElement, cardNode("b")); equal(cardNode("b").getAttribute("tabindex"), "0"); equal(cardNode("a").getAttribute("tabindex"), "-1"); equal($$("#bd [tabindex='0']").length, 1);
    key(cardNode("b"), "ArrowRight"); equal(document.activeElement, cardNode("e"), "the same height as far as there is one");
    key(cardNode("e"), "ArrowRight"); equal(document.activeElement, cardNode("e"), "nothing to the right");
    key(cardNode("e"), "ArrowLeft"); equal(document.activeElement, cardNode("b"));
    key(cardNode("b"), "End"); equal(document.activeElement, cardNode("c")); key(cardNode("c"), "Home"); equal(document.activeElement, cardNode("a"));
    key(a, "Enter"); equal(opened.join(), "a");
    a.click(); equal(opened.join(), "a,a", "a click opens as well");
    const link = document.createElement("a"); link.href = "#x"; link.textContent = "inside"; cardNode("b").querySelector(".board-card-body").append(link); link.addEventListener("click", event => event.preventDefault());
    link.click(); equal(opened.join(), "a,a", "a click on a link inside a card is the link's own");
    boardCleanup(board);
});

test("board: a move that onMove refuses (false, an error, a rejected promise) goes back, is announced and reported; a promise is waited for", async () => {
    let behaviour = "false"; const errors = [];
    const board = makeBoard({
        onMove: () => { if (behaviour === "false") return false; if (behaviour === "throw") throw new Error("nope"); if (behaviour === "reject") return Promise.reject(new Error("later")); return new Promise(resolve => setTimeout(() => resolve(true), 60)); },
        onMoveError: error => { errors.push(error.message); },
    });
    const a = cardNode("a"); a.focus();
    const drive = () => { key(a, " "); key(a, "ArrowRight"); key(a, "Enter"); };
    drive(); await tick(10); equal(lane("todo"), "abc", "false: back"); assert(said().includes("could not be moved and is back in To do"), said()); equal(errors.length, 0);
    behaviour = "throw"; drive(); await tick(10); equal(lane("todo"), "abc"); equal(errors.join(), "nope");
    behaviour = "reject"; drive(); await tick(10); equal(lane("todo"), "abc"); equal(errors.join(), "nope,later");
    behaviour = "slow"; drive();
    equal(lane("doing"), "ade", "shown in the new place at once"); assert(cardNode("a").classList.contains("is-pending"), "and marked as waiting");
    await tick(120); assert(!cardNode("a").classList.contains("is-pending")); equal(lane("doing"), "ade", "the answer was good: it stays");
    boardCleanup(board);
});

test("board: update() shows new data, keeps the elements and the focus of the cards that stay; wrong data is refused; moveCard moves from the application's side", () => {
    const moves = [];
    const board = makeBoard({ onMove: move => { moves.push(move); } });
    const b = cardNode("b"); b.focus();
    board.update({ cards: [{ id: "b", column: "doing", title: "Beta 2" }, { id: "a", column: "todo", title: "Alpha" }, { id: "n", column: "done", title: "New" }] });
    equal(cardNode("b"), b, "the element of a card that stays is the same"); equal(document.activeElement, b, "and so is the focus"); equal(b.textContent.includes("Beta 2"), true, "its text is new");
    equal(lane("todo"), "a"); equal(lane("doing"), "b"); equal(lane("done"), "n"); assert(!cardNode("c") && !cardNode("d"), "the cards that are gone are gone");
    equal($$("#bd .board-count").map(node => node.textContent).join(), "1,1,1"); equal(moves.length, 0, "data from the application is no move");
    board.moveCard("a", "done", 0); equal(lane("done"), "an"); equal(moves.length, 0, "moveCard does not call onMove");
    equal(board.getCards().map(card => `${card.id}:${card.column}:${card.index}`).join(), "b:doing:0,a:done:0,n:done:1");
    for (const [bad, name] of [[[{ id: "z", column: "nowhere" }], "unknown column"], [[{ id: "z", column: "todo" }, { id: "z", column: "todo" }], "duplicate id"], [[{ id: "bad id!", column: "todo" }], "unsafe id"], [{ not: "an array" }, "not an array"]]) {
        let threw = false; try { board.update({ cards: bad }); } catch { threw = true; }
        assert(threw, `${name} is refused`); equal(lane("done"), "an", `${name}: the board is as it was`);
    }
    let range = false; try { board.moveCard("nope", "todo"); } catch (error) { range = error instanceof RangeError; } assert(range, "an unknown card");
    range = false; try { board.moveCard("a", "nope"); } catch (error) { range = error instanceof RangeError; } assert(range, "an unknown column");
    let type = false; try { A.createBoard({ element: "bd", columns: [{ id: "x" }, { id: "x" }] }); } catch (error) { type = error instanceof TypeError; } assert(type, "duplicate columns");
    type = false; try { A.createBoard({ element: "bd", columns: [] }); } catch (error) { type = error instanceof TypeError; } assert(type, "no columns");
    type = false; try { A.createBoard({ element: "nobody-here", columns: boardColumns }); } catch (error) { type = error instanceof TypeError; } assert(type, "no element");
    board.update({ columns: [{ id: "todo", title: "Open" }, { id: "done", title: "Closed" }], cards: [{ id: "a", column: "done", title: "Alpha" }] });
    equal($$("#bd .board-column-title").map(node => node.textContent).join(), "Open,Closed"); equal(lane("done"), "a");
    boardCleanup(board);
});

test("board: a column folds and shows again (button, API); the application hears only of what the person did; a fold survives new data; folded columns still take cards", () => {
    const heard = [];
    const board = makeBoard({ onCollapse: (id, state) => { heard.push(`${id}:${state}`); } });
    const fold = $1('#bd .board-column[data-column-id="todo"] .board-fold');
    equal(fold.getAttribute("aria-expanded"), "true"); assert(fold.getAttribute("aria-label").includes("To do"));
    fold.click();
    equal(fold.getAttribute("aria-expanded"), "false"); assert($1('#bd .board-cards[data-column-id="todo"]').hidden); assert($1('#bd .board-column[data-column-id="todo"]').classList.contains("is-collapsed"));
    equal(heard.join(), "todo:true"); equal($$("#bd .board-count")[0].textContent, "3", "the count of what is hidden stays");
    board.collapse("doing", true); equal(heard.join(), "todo:true", "the API is silent"); assert(board.isCollapsed("doing"));
    board.update({ cards: boardCards() }); assert(board.isCollapsed("todo") && board.isCollapsed("doing"), "new data keeps the folds");
    board.collapse("doing", false); assert(!$1('#bd .board-cards[data-column-id="doing"]').hidden);
    equal(board.getColumns().map(column => `${column.id}:${column.collapsed}`).join(), "todo:true,doing:false,done:false");
    fold.click(); equal(heard.join(), "todo:true,todo:false");
    let range = false; try { board.collapse("nope"); } catch (error) { range = error instanceof RangeError; } assert(range);
    const none = A.createBoard({ element: $1("#bd"), columns: boardColumns, cards: [], collapsible: false });
    assert(!$1("#bd .board-fold"), "no fold button when it is switched off"); none.destroy();
    boardCleanup(board);
});

test("board: the drop target follows the board while it scrolls under a pointer that stands still (ATH-57)", async () => {
    const board = makeBoard({});
    const host = $1("#bd"); host.style.width = "420px";
    assert(host.scrollWidth > host.clientWidth, "the board scrolls sideways in 420 px");
    const a = cardNode("a"); const from = middleOf(a); const box = host.getBoundingClientRect();
    const x = box.right - 8; const y = from.y;
    mouse("pointerdown", a, from.x, from.y); mouse("pointermove", a, x, y);
    const marked = () => $$("#bd .board-column.is-drop-target").map(node => node.dataset.columnId).join();
    const under = () => document.elementsFromPoint(x, y).find(node => node.classList?.contains("board-column"))?.dataset.columnId;
    await frame(); const first = marked();
    for (let i = 0; i < 40 && host.scrollLeft < host.scrollWidth - host.clientWidth - 2; i++) await frame();
    assert(host.scrollLeft > 0, "the board scrolled by itself near its edge");
    equal(marked(), under(), "the marked column is the one under the pointer after the scroll (first: " + first + ")");
    assert(marked().split(",").length === 1, "one column is marked");
    mouse("pointerup", a, x, y); await tick(5);
    host.style.width = "";
    boardCleanup(board);
});

test("board: the placeholder slides to its new place with full motion, and stays still under reduced motion (ATH-57)", async () => {
    const before = document.documentElement.dataset.motion;
    const run = async motion => {
        document.documentElement.dataset.motion = motion;
        const board = makeBoard({});
        const a = cardNode("a"); const from = middleOf(a); const doing = middleOf($1('#bd .board-column[data-column-id="doing"]'));
        const d = middleOf(cardNode("d")); const e = middleOf(cardNode("e"));
        mouse("pointerdown", a, from.x, from.y); mouse("pointermove", a, doing.x, d.rect.top + 4); await frame();
        const placeholder = $1("#bd .board-placeholder"); assert(placeholder, "a placeholder");
        placeholder.getAnimations().forEach(animation => animation.finish());
        mouse("pointermove", a, doing.x, e.rect.bottom - 4); await frame();
        const count = placeholder.getAnimations().length;
        mouse("pointerup", a, doing.x, e.rect.bottom - 4); await tick(5);
        boardCleanup(board);
        return count;
    };
    try {
        assert(await run("full") > 0, "with full motion the placeholder slides when it moves to another place");
        equal(await run("reduce"), 0, "under reduced motion it does not slide");
    } finally {
        if (before === undefined) delete document.documentElement.dataset.motion; else document.documentElement.dataset.motion = before;
    }
});

test("board: dragging with the mouse: a ghost follows, a placeholder shows the place, the drop moves the card; a small movement is a click, not a drag; Escape cancels", async () => {
    const moves = []; const opened = [];
    const board = makeBoard({ onMove: move => { moves.push(move); }, onOpen: card => { opened.push(card.id); } });
    const a = cardNode("a"); const from = middleOf(a);
    const doing = middleOf($1('#bd .board-column[data-column-id="doing"]'));
    const e = middleOf(cardNode("e"));
    mouse("pointerdown", a, from.x, from.y); mouse("pointermove", a, from.x + 2, from.y + 1); await frame();
    assert(!$1(".board-card.is-ghost"), "2 pixels are no drag");
    mouse("pointerup", a, from.x + 2, from.y + 1); a.click(); equal(opened.join(), "a", "a press without a drag is a click"); equal(moves.length, 0);
    // a real drag: into the Doing column, below the middle of its last card
    mouse("pointerdown", a, from.x, from.y); mouse("pointermove", a, doing.x, e.rect.bottom - 4); await frame();
    const ghost = $1(".board-card.is-ghost"); assert(ghost, "a ghost follows the pointer"); assert(ghost.getAttribute("aria-hidden") === "true" && !ghost.dataset.cardId, "and is not a second card");
    assert(a.classList.contains("is-dragging") && getComputedStyle(a).display === "none", "the original is out of the way");
    const placeholder = $1("#bd .board-placeholder"); assert(placeholder && placeholder.parentNode === $1('#bd .board-cards[data-column-id="doing"]'), "the placeholder is in the Doing column");
    equal(Math.round(placeholder.getBoundingClientRect().height), Math.round(from.rect.height), "as high as the card");
    assert($1('#bd .board-column[data-column-id="doing"]').classList.contains("is-drop-target"), "the target column is marked");
    assert(said().includes("Alpha picked up"), "a screen reader is told");
    mouse("pointerup", a, doing.x, e.rect.bottom - 4); await tick(5);
    equal(lane("todo"), "bc"); equal(lane("doing"), "dea"); assert(!$1(".board-card.is-ghost") && !$1("#bd .board-placeholder"), "ghost and placeholder are gone");
    equal(moves.length, 1); equal(moves[0].to.column, "doing"); equal(moves[0].to.index, 2); equal(opened.join(), "a", "the drop is no click");
    // Escape in the middle of a drag
    const b = cardNode("b"); const bm = middleOf(b);
    mouse("pointerdown", b, bm.x, bm.y); mouse("pointermove", b, doing.x, doing.y); await frame(); assert($1(".board-card.is-ghost"));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); await tick(5);
    equal(lane("todo"), "bc", "Escape: nothing moved"); assert(!$1(".board-card.is-ghost"), "no ghost"); equal(moves.length, 1);
    mouse("pointerup", b, doing.x, doing.y); equal(lane("todo"), "bc", "the release after Escape moves nothing");
    boardCleanup(board);
});

test("board: dragging reorders inside a column, goes to an empty and to a folded column, and a card dropped where it was is no move", async () => {
    const moves = [];
    const board = makeBoard({ onMove: move => { moves.push(move); }, cards: [...boardCards()] });
    const c = cardNode("c"); const cm = middleOf(c); const a = middleOf(cardNode("a"));
    mouse("pointerdown", c, cm.x, cm.y); mouse("pointermove", c, a.x, a.rect.top + 2); await frame(); mouse("pointerup", c, a.x, a.rect.top + 2);
    equal(lane("todo"), "cab", "dragged above the first card"); equal(moves[0].to.index, 0);
    const b = cardNode("b"); const bm = middleOf(b);
    mouse("pointerdown", b, bm.x, bm.y); mouse("pointermove", b, bm.x + 1, bm.y + 8); await frame(); mouse("pointerup", b, bm.x + 1, bm.y + 8);
    equal(lane("todo"), "cab"); equal(moves.length, 1, "released near where it was: no move");
    const done = middleOf($1('#bd .board-column[data-column-id="done"]'));
    const a2 = cardNode("a"); const am = middleOf(a2);
    mouse("pointerdown", a2, am.x, am.y); mouse("pointermove", a2, done.x, done.y); await frame(); mouse("pointerup", a2, done.x, done.y);
    equal(lane("done"), "a"); equal(moves[1].to.column, "done"); equal(moves[1].to.index, 0);
    board.collapse("doing", true);
    const c2 = cardNode("c"); const c2m = middleOf(c2); const folded = middleOf($1('#bd .board-column[data-column-id="doing"]'));
    mouse("pointerdown", c2, c2m.x, c2m.y); mouse("pointermove", c2, folded.x, folded.y); await frame(); mouse("pointerup", c2, folded.x, folded.y);
    equal(lane("doing"), "dec", "a folded column takes the card at its end"); equal(moves[2].to.column, "doing"); equal(moves[2].to.index, 2);
    boardCleanup(board);
});

test("board: on a touch screen only the handle drags; a finger on the card, on a button or on a link inside it does not; a mouse can drag a card by its body but not by a control inside it", async () => {
    const moves = [];
    const board = makeBoard({ onMove: move => { moves.push(move); } });
    const doing = middleOf($1('#bd .board-column[data-column-id="doing"]'));
    const a = cardNode("a"); const body = middleOf($1(".board-card-body", a)); const handle = middleOf($1(".board-card-handle", a));
    mouse("pointerdown", $1(".board-card-body", a), body.x, body.y, { pointerType: "touch" }); mouse("pointermove", a, doing.x, doing.y, { pointerType: "touch" }); await frame();
    assert(!$1(".board-card.is-ghost"), "a finger on the card body scrolls the page: no drag"); mouse("pointerup", a, doing.x, doing.y, { pointerType: "touch" });
    mouse("pointerdown", $1(".board-card-handle", a), handle.x, handle.y, { pointerType: "touch" }); mouse("pointermove", a, doing.x, doing.y, { pointerType: "touch" }); await frame();
    assert($1(".board-card.is-ghost"), "the handle drags with a finger"); mouse("pointerup", a, doing.x, doing.y, { pointerType: "touch" });
    assert(moves.length === 1 && moves[0].to.column === "doing", "and the drop moves the card");
    equal(getComputedStyle($1(".board-card-handle", cardNode("b"))).touchAction, "none", "the handle takes the touch, so the page does not scroll under the finger");
    const b = cardNode("b"); const button = document.createElement("button"); button.type = "button"; button.textContent = "x"; $1(".board-card-body", b).append(button);
    const bm = middleOf(button);
    mouse("pointerdown", button, bm.x, bm.y); mouse("pointermove", button, doing.x, doing.y); await frame();
    assert(!$1(".board-card.is-ghost"), "a button inside the card is the button's own"); mouse("pointerup", button, doing.x, doing.y);
    const c = cardNode("c"); const cb = middleOf($1(".board-card-body", c));
    mouse("pointerdown", $1(".board-card-body", c), cb.x, cb.y, { button: 2 }); mouse("pointermove", c, doing.x, doing.y); await frame(); assert(!$1(".board-card.is-ghost"), "the right button does not drag"); mouse("pointerup", c, doing.x, doing.y, { button: 2 });
    boardCleanup(board);
    const fixed = makeBoard({ movable: false }); equal($$("#bd .board-card-handle").length, 0, "no handle when the cards can not move");
    const a2 = cardNode("a"); a2.focus(); key(a2, " "); equal(lane("todo"), "abc"); assert(!said().includes("picked up"), "and no pick up");
    boardCleanup(fixed);
});

test("board: a custom renderCard builds the inside (and runs again only for a card that changed); destroy removes the board, its listeners and its live regions", () => {
    let renders = 0;
    const board = makeBoard({ renderCard: (card, container) => { renders += 1; const p = document.createElement("p"); p.className = "mine"; p.textContent = `${card.id}: ${card.title}`; container.append(p); } });
    equal(renders, 5); equal($$("#bd .mine").map(node => node.textContent).join(), "a: Alpha,b: Beta,c: Gamma,d: Delta,e: Epsilon");
    board.update({ cards: boardCards() }); equal(renders, 5, "nothing changed: nothing is built again");
    board.update({ cards: boardCards().map(card => (card.id === "a" ? { ...card, title: "Alpha 2" } : card)) }); equal(renders, 6, "only the card that changed");
    assert($1("#bd .mine").textContent.includes("Alpha 2"));
    const live = $1("#bd").nextElementSibling; assert(live && live.getAttribute("role") === "status");
    const a = cardNode("a"); board.destroy();
    equal($1("#bd").children.length, 0, "the container is empty"); assert(!$1("#bd").classList.contains("athena-board")); assert(!live.isConnected, "the live region is gone");
    key(a, " "); equal(lane("todo"), "", "nothing listens any more");
    board.destroy(); $1("#bd")?.remove();
});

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

/* ------------------RUN------------------- */

for (const { name, fn } of tests) {
    document.title = `running: ${name}`;     // the runner prints it when the page does not finish
    await reset();
    const seen = violations.length;
    let failure = null;
    try {
        await fn();
    } catch (error) {
        failure = error.message;
    }
    await tick(10);   // the browser reports a violation as a task of its own
    const reported = violations.slice(seen).filter(text => !(HOSTILE_INPUT.has(name) && INERT_PARSE_REPORT.test(text)));
    if (!failure && reported.length) failure = `Content-Security-Policy violation: ${reported.join(" | ")}`;
    results.push(failure ? `FAIL ${name}: ${failure}` : `ok   ${name}`);
}
document.title = "finished";
document.body.insertAdjacentHTML("beforeend", `<pre id="results">${results.join("\n").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</pre>`);
