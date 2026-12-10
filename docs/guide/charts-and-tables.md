# Charts and tables

Part of the [Athena UI guide](../../README.md#guide). Current version: see the [README](../../README.md).

## Charts

```js
const chart = generateChart({
    type: "line",                // "bar" | "line" | "area" | "sparkline" | "pie" | "donut"
    parent: "wrapper",           // element, id or selector (default "wrapper")
    title: "Revenue",
    labels: ["Q1", "Q2", "Q3"],
    series: [
        { name: "2025", data: [12, 19, 8] },
        { name: "2026", data: [14, 17, 12], color: "#e15759" }
    ],
    table: true                  // adds "Show as table" with the values
});
```

Charts are inline SVG, nothing is styled inline (a strict Content-Security-Policy works), negative values are supported. `pie` and `donut` use the
first series, one slice per label. `sparkline` is a small line without axes (120 x 32 by default) for a table cell or a tile.
Other options: `id`, `width` (600), `height` (360), `legend`, `zero: false` (a line chart's value axis may start near the smallest value).

- **Colours** come from the theme: the tokens `--athena-series-1` ... `-8` (a light and a dark set, each 3:1 or more against the page), or an application's own
  `--series-1` ... `--series-8`, which win (see `appearance.css`), so every chart follows light / dark. `color` overrides one series.
- **Tooltips** show on hover and on keyboard focus (every point and bar is focusable and named). In a long line chart the tooltip follows the pointer.
- **Legend**: click (or Enter / Space) on an entry hides and shows that series.
- **Time axis**: `times: [Date | ms | "2026-11-19T10:00"]` (line and area). Ticks fall on round times, points sit at their real distance.
  `timeFormat` writes the time in the tooltips and in the table of values: a function of the time in ms, or the options of `Intl.DateTimeFormat`
  (`{ hour: "2-digit", minute: "2-digit" }`; the default is the long form, "Nov 19, 2026, 6:15:09 PM", which wraps in a narrow table).
- **Dots**: `points: false` never draws the dots, however few the points are (a half-filled window of 12 minutes then looks like a full one of 15); the tooltip still follows the pointer
  and the keyboard. A point on its own after a gap (`gaps: true`) has a tooltip of its own.
- **Reading with the keyboard**: focus the plot (Tab); Left and Right move the tooltip from point to point, Home and End go to the first and the last point, Esc hides it.
  With `zoom: true` the arrows pan, so Alt + arrow reads.
- **Zoom** (`zoom: true`, line and area): drag over the plot, double click or the reset button zoom out. On the plot, + and - zoom, the arrow keys pan,
  0 resets. `chart.zoom(from, to)`, `chart.resetZoom()`, `chart.getZoom()`, `onZoom(range)` and `zoomRange` (ms with `times`, otherwise the point index).
- **Long series** are thinned to the width of the plot (the lowest and the highest value of every slice stay, so peaks are not lost), and dots are only drawn up to 80 points in view.
- **Streaming**: `chart.push({ x: Date.now(), values: [12, 3] }, { maxPoints: 500 })` adds a point to every series, drops the oldest ones and redraws at most once per frame.
- `chart.update({ series })` redraws with changes, `chart.destroy()` removes the chart and its table. `generateChart` returns the `<svg>` element that carries these
  methods, or `null` when the options are invalid.
- **Morph:** when `update({ series })` keeps the number of points, bars, lines and points move from the old values to the new ones. Not on zoom, resize or `push`, not for very long series, not under reduced motion; `animate: false` switches it off.

## Tables

```js
const { setRows } = generateTable({
    parent: "wrapper",
    caption: "Users",
    columns: [{ key: "name", label: "Name" }, { key: "age", label: "Age", format: v => `${v} y` }],
    rows: [{ name: "Anna", age: 31 }, { name: "Béla", age: 27 }],
    filter: true,                // text filter box
    pageSize: 10,                // 0 = no pagination
    onRowClick: row => console.log(row)
});
```

Click a header to sort (disable with `sortable: false`, or per column). Other options: `id`, `class`,
`emptyText`. Returns `{ element, setRows(rows), getSelected(), clearSelection(), toCsv(), exportCsv(filename) }`.

- `selectable: true` adds a checkbox column (the header checkbox selects every filtered row), `onSelectionChange(rows)` reports changes.
- A column with `editable: true` can be edited with a double click, or Enter / F2 on the focused cell. `onEdit(row, key, value, oldValue)` is called after the edit; return `false` to reject it. Numeric cells stay numbers.
- `resizableColumns: true` puts a drag handle on every header edge. The handle is focusable too: Left / Right resize by 10 px, Shift by 50 px, double click resets the column to its configured `width`. Columns take `width`, `minWidth` and `maxWidth`; `onColumnResize(key, width)` and `getColumnWidths()` let you persist the layout.
- `virtual: { height: 400, rowHeight: 36, overscan: 5 }` (or `virtual: true`) renders only the rows in view and keeps the scroll bar the size of the whole list, so 10 000+ rows stay fast. Rows have a fixed height (the theme enforces it), the table scrolls inside `height` and its header stays visible. It replaces pagination; filtering, sorting, selection, editing and CSV export work as usual.
- With a virtual table, `wrap: true` wraps the text at its own line box, `--athena-table-wrap-line-height` (default `1.4`), instead of at the row height. Text beyond the fixed row is clipped. Set that variable on the table or an ancestor to tune it; an application that already has its own `line-height` rule for wrapped cells should set the variable instead, because Athena's selector is more specific. The row height never changes.
- **Expanding rows**: `expandRow(row)` adds a toggle column; its result (text or a Node you build) becomes a detail row directly below the row, also in a virtual table. The toggle has `aria-expanded` and keeps focus across the redraw; the virtual window and its spacers follow the added height, so scrolling past open details still shows the expected rows. Open details are measured once after insertion; a detail that changes size later is not re-measured.
- **Columns at runtime**: `getColumns()` returns the visible keys in order; `setColumns(keysOrObjects)` hides, adds back or reorders columns without making a new table, so rows, selection and focus stay. `getColumnWidths()` and `getSelected()` keep working.
- Hooks and looks: `cellClass(row, column)` and `rowClass(row)` return a class name (or a list) for a cell or a row. `focusableRows: true` makes rows reachable with Tab (`rowLabel(row)` is their aria-label); together with `onRowClick` they open with Enter and Space. `density: "compact"`, and `wrap: true | false` (long text wraps, or stays on one line with an ellipsis). The pager is hidden when there is only one page.
- Column extras: `render(row, value)` returns text or a Node (built by you, so it is safe by construction), `align: "left" | "center" | "right"`. Text longer than 24 characters gets its full text as a tooltip (`title: false` switches it off).
- **Narrow screens**: `stack: true` (or a number: the width in px) shows every row as a block, with the label of the column (`data-label`) next to each value, while the table is narrower
  than 600 px. It follows the width of the table, not of the screen (a table in a narrow sidebar stacks on a wide screen), and the table gets the class `is-stacked`. Not for virtual tables.
- **Tables that do not fit** (2.18.0): `stack: "fit"` stacks while the table could not fit its box even at its narrowest, so a table that fits in English
  but not in Greek or Lithuanian becomes blocks only where it must. `stack: { at: 860, fit: true }` stacks at whichever comes first. The narrowest width is
  measured each time the table is drawn (draw it again with `update()` after a language change) and without the column widths the user chose.
- A virtual table that starts empty draws a full window as soon as it gets rows, and measures again when the scroll area changes size.
- **Rows from a server**: `dataSource: async ({ page, pageSize, cursor, sort, filter }) => ({ rows, total })`. Sorting, the (debounced) filter box and the pager ask it again,
  a slow request shows a loading state, a failed one an error with a Retry button, and an answer that comes too late is ignored. Answer with `total` for numbered pages
  (`page` is 0-based), or with `nextCursor` for a "Load more" button (`cursor` is what the last answer gave). `table.reload()` asks again.
- **Rows from a server and virtual scrolling**: `dataSource` together with `virtual` (every answer needs `total`) scrolls through `total` rows. The rows in view are asked for in chunks of
  `chunkSize` (default 50, `page` is the chunk number), chunks you scroll past are skipped, rows that have not arrived yet show a placeholder, and a failed chunk can be retried.
  The select-all checkbox only selects the rows that have arrived.
- `rowActions: [{ label: "Delete", danger: true, onclick: row => remove(row), hidden: row => row.locked, ariaLabel: row => "Delete " + row.name }]` adds a column of buttons.
- `exportCsv()` downloads the filtered and sorted rows. Cells that start with `=`, `+`, `-` or `@` are prefixed with `'` so a spreadsheet does not run them as formulas.
