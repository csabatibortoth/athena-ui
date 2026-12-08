# Foundations: safe DOM, parents and handles, names, older parts, testing

Part of the [Athena UI guide](../../README.md#guide). Current version: see the [README](../../README.md).

## Safe DOM building

`el(tag, { class, id, text, attrs, on, prop }, ...children)` is the way Athena builds its own pages, and it is exported. Strings are only ever inserted as **text**, children can be
nested lists, listeners have to be functions, and `on*` attributes, `style` and `srcdoc`, unsafe addresses (`javascript:`, `data:`) in `href` / `src` / `action`, and properties that
parse HTML (`innerHTML`) are refused. Addresses are checked in `prop` too. `createSafeBuilder({ tags: [...], attributes: [...] })` returns an `el` that only allows what is on your lists, for pages built from data you
do not control (a plugin API).

## Moved into Athena: HTMLElementGenerator and HTMLControlGenerator

Both used to be projects of their own and are part of Athena UI since 1.3.0 (same calls and options, MIT, same author). `HTMLElementGenerator(options)` is in
`src/libs/core/elementGenerator.js`, `HTMLControlGenerator(options)` / `.create()` / `.register()` in `src/libs/core/controls.js`; both are exported and global as before.
`HTMLControlGenerator` has no jQuery in it: `create` returns the element (wrap it yourself with `$(...)` if you still need a jQuery object).
`registerHungarianInputControls()` adds the `hunPIN`, `hunCRID` and `hunTID` input types of its old addon. The old repositories are no longer developed.

## Parents and handles

Every `parent` option takes an element, an id or a CSS selector (`"wrapper"`, `"#list"`, `".panel > ul"`; an id wins over a selector).
Without a `parent` a component goes to the end of the page (`document.body`; a chart to `"wrapper"` when the layout has one). A `parent` that is
given but not found does the same and is warned about once in the console (`Athena UI: the parent "..." of generateTable was not found ...`), so a
typo in an id does not hide silently. `resolveParent(parent, what)` is that rule, exported for your own components.
The components return the same kind of handle: `{ element, update(), destroy() }`, plus their own methods. `destroy()` removes the
component. `update()` redraws it where that makes sense (`table.update({ rows })`, `chart.update({ series })`, `stat.update({ value })`,
`progress.update({ value })`) and otherwise just returns the handle. `generateChart` still returns the SVG element, which also carries
`element`, `update(options)` and `destroy()`.

## Names: generate, create, show

A new component follows the same rule, so a name says what you get back:

- `generate…` builds DOM and puts it into `parent` (`generateTable`, `generateChart`, `generateMenu`); it returns the element or a handle `{ element, update(), destroy() }`.
- `create…` returns a controller with methods for something that lives on (`createRouter`, `createBoard`, `createThemeManager`, `createCodeEditor`); its element, if it has one, is `.element`.
- `show…` opens something for a moment and returns a promise of the answer (`showDialog`, `showConfirm`, `showFormDialog`, `showToast`).

## Older parts, kept so pages built for them keep working

| Old | Use instead |
|---|---|
| `openModal(id)` / `closeModal(id)` (a `.modal` already in the page, shown with an inline `display`) | `showDialog`, `showConfirm`, `showFormDialog` (native `<dialog>`, top layer, focus and Esc) |
| `generateContaninerForElements` (misspelled) | `generateContainerForElements` |
| `generateBasicMenu`, `generateMenuWireFrame`, `addMenuItemToWireFrame` (the classic header / footer menu of `init()`) | `generateMenu`, or `generateHeaderMenu({ items })` |
| `parent` as the id of the classic layout (`"wrapper"`, `"header"`) | any element, id or selector of your page; `createApp({ root })` |

They are marked `@deprecated` in the types where a replacement exists, and stay in 2.x. They will only be removed in a major version.

## Testing your application

```js
import { JSDOM } from "jsdom";
import { installDom, until, tick } from "athena-ui-js/testing";

const dom = installDom(JSDOM);                       // window, document, Node, Event, ... become global
generateDropdown({ parent: "#wrapper", icon: "x", ariaLabel: "More", items: [] });
await until(() => document.querySelector(".dropdown"), { message: "the dropdown" });
dom.uninstall();
```

`installDom` takes your own `JSDOM` class, so Athena UI has no dependency on jsdom. Athena creates its events from the element's own
window, so they work in jsdom without a global `Event`. It also adds a no-op `Element.prototype.scrollIntoView` stand-in (jsdom has no
layout) and returns focus to the body when a focused element is removed by `remove()`, `removeChild()` or `replaceChildren()` (not by `replaceWith`, `textContent` or `innerHTML`). `installScrollIntoView(window)`, `installFocusFixup(window)`
(returns a function that restores the methods) and `fixActiveElement(document)` are exported for an application that sets up its own jsdom.
