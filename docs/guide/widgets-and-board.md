# Widgets and the board

Part of the [Athena UI guide](../../README.md#guide). Current version: see the [README](../../README.md).

## Widgets: a dashboard that can be built

`athena-ui-js/widgets`: a grid of widgets that can be added, configured, moved, resized, locked, saved and loaded. No dependency, no drag library, no inline style.

```js
import { registerWidget, createWidgetGrid } from "athena-ui-js/widgets";

// a type of widget: a function that draws into the body it is given, and cleans up after itself
registerWidget("clock", {
    title: "Clock", defaultSize: { w: 3, h: 2 }, minSize: { w: 2, h: 1 }, defaultConfig: { seconds: true },
    configForm: [{ name: "seconds", label: "Show seconds", type: "checkbox" }],     // the settings dialog (showFormDialog)
    render(context) {                                                              // called when the widget is first seen (IntersectionObserver)
        const time = el("p");
        context.element.append(time);
        const show = () => time.textContent = new Date().toLocaleTimeString();
        const timer = setInterval(show, 1000);
        return { update: show, destroy: () => clearInterval(timer) };              // update(): config or title changed (throttled), destroy(): removed
    }
});

const grid = createWidgetGrid({
    element: "dashboard", columns: 12, rowHeight: 80, gap: 12, editable: true,
    breakpoints: { wide: { minWidth: 900, columns: 12 }, narrow: { minWidth: 0, columns: 6 } },   // optional: a layout per width
    widgets: [{ type: "clock", x: 0, y: 0 }],
    onChange: (layout, reason) => localStorage.setItem("dashboard", JSON.stringify(layout))      // "move", "resize", "add", "remove", "settings", "undo", ...
});
grid.setLayout(JSON.parse(localStorage.getItem("dashboard")));     // plain, versioned JSON ({ version: 1, widgets: [...] })
const id = await grid.addWidgetWithSettings("clock");           // adds a widget and opens its settings: saved = one step "add", dismissed = nothing happened (null)
```

- **Layout** is CSS grid. The columns, the row height, the gap and the place of every widget are CSS classes written into a constructed style sheet, so a strict
  Content-Security-Policy (no `style` attribute) is fine. Widgets fall upwards (`compact: false` keeps the gaps) and slide to their new places (not under reduced motion).
- **Edit mode** (`setEditable(true)`): drag by the handle, resize by any edge or corner, snap to cells, push other widgets out of the way. Settings, duplicate and remove buttons.
  A **locked** widget (`lockWidget(id)`) is not moved, not resized, not pushed, and nothing can be put on it.
- **Keyboard**: focus the handle, Space or Enter picks the widget up, arrow keys move it, Shift with arrow keys resizes it, Enter drops it, Escape cancels. Every step is announced
  in a live region ("Column 2, row 1, 3 wide, 2 high"). Pointer Events: mouse, pen and touch work the same.
- **Moving**: the widget follows the pointer and a placeholder shows where it will land. `collision: "swap"` makes a widget moved onto another exchange places with it
  (under a pointer once half of it is covered, with the keyboard at once; when that is a clean exchange; otherwise, and for a resize, widgets are pushed as by default).
- **Touch**: on a coarse pointer the handle and the buttons are 44 x 44 px (the header wraps in a narrow widget) and the bottom right corner is the one resize grip.
- **Gallery**: `createWidgetGallery({ element, grid, types, withSettings, onAdd })` lists the registered types (`title`, `description`). A click, Enter or Space adds one; a mouse or
  pen drags it onto the grid, a finger drags it by the grip. It adds whether or not edit mode is on: show it when your application wants it.
- **Drag from your own toolbox**: `const drop = grid.beginDrop(type)`, then `drop.move(clientX, clientY)`, `drop.drop()` or `drop.cancel()`.
- **Undo and redo** of every change (`undo()`, `redo()`, `canUndo()`); `updateWidget(id, { config })` is for data from code and is not an undo step.
- **Layouts** (`getLayout()` / `setLayout(json)`) are plain JSON and the application decides where they are stored. Loading is checked: a bad entry is skipped (reported in the result),
  duplicate ids are replaced, places are clamped and made free of overlaps, `__proto__`-style keys are dropped, and a type that is not registered is shown as a placeholder (its data is kept, nothing is executed).
- **Performance**: a widget is rendered only when it is first seen, `resize(context, size)` is called throttled when its body changes size, and nothing re-renders while it is out of view.
- **Sizes**: `context.size` is the box of the body as it is NOW (also in `resize`), `context.contentSize` is what is left inside its padding: give a chart that.
- **Saving**: `changeDelay: 600` turns the many steps of a drag into one call of `onChange` (with the reason of the last step); `grid.flush()` calls it now (a button "save", leaving the page) and `destroy()` does it for you.
  An application with ONE layout (no breakpoints) asks `getLayout({ breakpoint: "default" })` and gets `x`, `y`, `w`, `h` on every widget.
- The grid maths (`placeItem`, `compact`, `findFreeSpot`, `normalize`, `collides`) is exported as well, for your own layouts.
  `findFreeSpot` searches row-first: the first row where the widget fits, leftmost in that row. Only a widget wider than half
  the grid is fixed to column 0, so it keeps room to move right instead of landing flush against the edge.

## Board: columns of cards that are moved

`athena-ui-js/board`: a Kanban board. Columns of cards that a person moves with the mouse, with a finger or with the keyboard. No dependency, no drag library; the board owns its container, shows what it is given and tells the application what the person did. It is not a dashboard (that is [Widgets](#widgets-a-dashboard-that-can-be-built), on fixed cells): cards have the height of their content and a column can hold hundreds.

```js
import { createBoard } from "athena-ui-js/board";

const board = createBoard({
    element: "board",
    label: "Work",
    columns: [{ id: "todo", title: "To do" }, { id: "doing", title: "Doing", tone: 1 }, { id: "done", title: "Done", tone: 3 }],   // tone 1..8: a dot before the heading
    cards: [{ id: "T-1", column: "todo", title: "Write the docs", owner: "anna" }],   // the order of the array is the order in a column; other fields are kept
    renderCard: (card, container) => { container.append(el("strong", { text: card.title })); },   // optional: build the inside (text nodes: the board adds nothing else)
    onMove: async ({ id, card, from, to }) => {                // after a card was moved; the board shows it in its new place at once
        const ok = await save(id, to.column, to.index);       // return false, throw or reject: the card goes back and a message is announced
        return ok;
    },
    onMoveError: (error, move) => showToast({ type: "error", message: String(error.message) }),
    onOpen: card => openPage(card.id),                         // a click on the card (not on a link or a button in it) or Enter
    onCollapse: (columnId, folded) => remember(columnId, folded),   // a person folded or showed a column
});
board.update({ cards: freshFromTheServer });                  // the cards that stay keep their element and the focus
```

- **Mouse**: press a card and move; a ghost follows, a dashed placeholder shows where it lands (and slides there, unless the person wants reduced motion), the board scrolls near its edges and the column under the pointer stays marked while it does, Escape cancels. A press that does not travel 5 pixels is a click. Links, buttons and other controls inside a card are theirs.
- **Touch**: the little handle on the left of a card drags (a finger on the card itself scrolls the page).
- **Keyboard**: arrows move the focus between cards (one tab stop for the board); Space picks a card up, the arrows move it (Home and End to the ends of a column), Space or Enter drops it, Escape cancels, Enter on a card that is not picked up opens it. Every step is announced to screen readers (`translate("board.*")`, English and Hungarian are built in).
- **Columns** fold with their button (`collapsible: false` removes it) and still take cards when folded; `collapsed: ["done"]` starts folded.
- The data stays with the application: `update({ columns, cards })`, `moveCard(id, column, index)` (no `onMove`), `collapse(id, state)`, `getCards()`, `getColumns()`, `focusCard(id)`, `destroy()`. Ids are short names of letters, digits and `. _ : -`; wrong data (an unknown column, a repeated id) is a `TypeError` and the board stays as it was.
- Look: tokens only (`--athena-surface`, `--athena-accent`, ...), classes `athena-board`, `board-column`, `board-card`, ... in the [styling guide](../styling.md); no inline style attribute, no HTML parsing.
- The maths (`columnAt`, `indexAt`, `stepOf`, `focusStep`, `scrollSpeed`) is exported for your own boards.
