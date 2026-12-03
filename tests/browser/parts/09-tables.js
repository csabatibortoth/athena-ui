// Browser tests: tables. Loaded by ../suite.js, run by `npm run test:browser`.
import { test, assert, equal, tick, frame, key, type, pointer, $1, $$, A } from "../harness.js";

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
