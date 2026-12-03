// Browser tests: feedback and dialogs. Loaded by ../suite.js, run by `npm run test:browser`.
import { tests, test, assert, equal, tick, escape, key, type, pointer, $1, $$, A, submitted, reset, waitUntil } from "../harness.js";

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
