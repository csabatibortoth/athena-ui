# Athena UI

A small, dependency-free UI framework written as ES modules. It ships the building blocks of a multipurpose application: forms, tables,
charts, dialogs, menus, a router and themes, a dashboard of widgets, a Kanban board, a code editor and more. Use single components from their own
entry points, or let one `init()` call generate the page layout (header, menu, content wrapper, footer) with its theme.

Current version: **2.19.0**

[Quick start](#usage) · [**Guide**](#guide) · [API](docs/guide/api.md#api) · [Themes](docs/guide/themes-and-styling.md#themes) · [Tests](#tests) · [Release notes](#releases)

> **The guide has moved to [docs/guide](docs/guide/)**: one page per area (charts and tables, forms, dialogs, menus and the
> router, themes, widgets, the code editor ...). This README keeps the overview, the quick start, the tests and the release notes.
> Start with the [list of pages](#guide) or the [API at a glance](docs/guide/api.md).

## Status

The exported API of `src/athena-ui.js` follows [semantic versioning](https://semver.org/): breaking changes only come with a new major version.
**Coming from 1.x? Read [docs/migration-2.0.md](docs/migration-2.0.md)** (no jQuery, no globals, no hashing in the browser, native dialogs, CSS layer).
Known limits are listed below, so you can judge whether it fits your project:

- Rich text uses the deprecated `document.execCommand`. Content is sanitized in the browser, but sanitize it on the server too.
- The session cookie is readable from JavaScript. It is a UI state, not a security boundary: authenticate on the server.
- Virtual table rows have a fixed height (set it with `virtual.rowHeight`; the CSS variable `--row-height` follows); with `wrap: true` the text wraps at `--athena-table-wrap-line-height` and is clipped to that row.
- Translations: English and Hungarian built in, 37 more European languages in `athena-ui-js/locales/<code>`.
- Athena UI has **no dependencies**: no jQuery, no bundled library, nothing is loaded at run time, and nothing is put on `window` unless you opt in with
  `athena-ui-js/classic`. The older generators (`generateLoginForm`, the layout and the header / footer menu built from `menuItems`) are plain DOM too.
- The default theme follows the system's dark mode. Put `data-mode="light"` on `<html>` (or use `createThemeManager`) to choose.
- Dialogs, the accordion, the dropdown menu and tooltips use the native `<dialog>`, `<details>` and popover elements, so they need a browser that supports cascade layers and `<dialog>` (2022 or later). The dropdown menu and the tooltips are native popovers (the `popover` attribute) in browsers that have them (Chrome / Edge 114, Safari 17, Firefox 125), and a plain fallback in older ones.

## Features

**Data and layout**
- Tables: sorting, filtering, pagination, row selection, inline editing, resizable and changeable columns, expanding rows, a stacked layout for narrow tables, virtual scrolling for thousands of rows, rows from a server and CSV export
- SVG charts (bar, line, area, sparkline, pie, donut): time axis, tooltips, zoom, clickable legend, table of values, streaming, animated updates
- Dashboard of widgets (`createWidgetGrid`): move, resize, add from a gallery, lock, undo and redo, a layout per width, saved as JSON; mouse, touch and keyboard
- Kanban board (`createBoard`, a coloured dot per column with `tone`), JSON tree, cards, grid, badges, avatars, KPI tiles, facts, page header, empty and loading states
- Console parts (from `athena-ui-js/components`): a window with a title bar, eyebrow, kicker, tag, status line, check list, a grid backdrop and a headline word

**Forms and input**
- Form builder with validation and server errors, form dialogs, sign in / sign up / password forms that password managers understand
- Autocomplete, multi select, file upload, drag-and-drop area, stepper, date and time ranges, rich text and WYSIWYG editor

**Code**
- Syntax highlighting (including `<script>` and `<style>` in HTML and nested template strings), a code editor on a real `<textarea>` (with optional folding, a minimap and multiple cursors), a diff view

**Navigation and feedback**
- Menu with groups, badges and a user menu, as a bar or a vertical rail, bottom tabs on a phone; tabs, accordion, dropdown, sidebar, breadcrumbs, pagination, hash / history router
- Dialogs and confirmations, toasts, alerts, spinner, progress bar, tooltips, animations that respect reduced motion

**Foundation**
- Themes and modes (light / dark / like the system) with a theme manager, a picker and a no-flash boot script; tokens for colours, shape and type; translations (English and Hungarian built in, 37 more European languages in `athena-ui-js/locales/<code>`)
- Safe DOM building (`el`, `createSafeBuilder`): text stays text, no event attributes, no inline style
- Written as ES modules, no build step, no dependencies, TypeScript definitions, one entry point per component, and a cascade layer so your CSS always wins
- Content-Security-Policy friendly: no inline script, no inline style, text from data is only ever inserted as text (the browser tests run under a strict policy)
- Keyboard and ARIA support

## Requirements

- A current browser: ES modules, the native `<dialog>` and `<details>` elements and cascade layers (`@layer`, `@import ... layer()`): Chrome / Edge 99, Safari 15.4, Firefox 97 or later
- The page has to be served over HTTP(S). Modules do not load from `file://`.
- Nothing else: Athena UI has no runtime dependencies. (TypeScript is a dev dependency, used to write the type definitions.)

## Installation

```sh
npm install athena-ui-js
```

```js
import { init, generateTable } from "athena-ui-js";        // everything
import { generateTable } from "athena-ui-js/table";        // or only what you use, so the rest is never downloaded
```

The entry points are `table`, `chart`, `dialog`, `menu`, `navigation`, `forms`, `feedback`, `components`, `inputs`, `router`, `session`, `theme`, `i18n`, `format`,
`validation`, `motion`, `widgets`, `board`, `code`, `json-tree`, `media`, `wizard`, `sanitize`, `csv`, `dom` and `controls`; besides them `app` (the page layout without the components),
`classic` (everything on `window`), `testing` (for your tests) and `theme-boot.js`. TypeScript definitions are included (`types/`, generated from the JSDoc with `npm run types`).
The package has `"sideEffects"` for `classic.js`, `theme-boot.js` and CSS only, so a bundler drops everything you do not import.

Without npm, serve the `src` folder with any static web server and open `index.html` to see the example.

### The demo application

**Try it live: https://athena-ui-js-demo-duc7dncrfhg5fxfs.northeurope-01.azurewebsites.net** (sign in with `demo` / `demo-pass`, or `admin` / `admin-pass`; the app sleeps when nobody visits, so the first request can take a few seconds).

`demo/` is a demo and test application: tables with 100,000 rows from a server, a streaming chart, the widget dashboard and its gallery, the board, the code editor (also with folding, a minimap and several cursors), the JSON tree, motion, its own look (Aegis, the default: dark gold with Athena's console parts; and Studio, a clean light look: tokens and a few rules) and a theme inspired by LCARS (Bridge), every field type, native dialogs, a menu with groups inside groups, themes
and modes, and a real sign in, served by a small Node server (no dependencies) under a strict Content-Security-Policy. The footer shows the version and, on a deployed site, the commit it was built from.

```sh
npm run demo          # http://localhost:3000
npm run test:demo     # the server, the API and every page in a real browser
```

GitHub Actions tests it and deploys it to an Azure App Service: [demo/README.md](demo/README.md) has the one-time set up.

## Usage

```html
<!-- jQuery is not needed -->
<script type="module">
    import { init, clearWrapper, generateLoginForm } from "./athena-ui.js";

    init({
        theme: { id: 0 },
        config: { header_title_text: "My App", login_enabled: true },
        menuItems: {
            headerMenu: [
                { id: "menu-home", class: "menu-item", text: "", inner_text: "Home" },
                { id: "menu-login", class: "menu-item", text: "", inner_text: "Login" }
            ],
            footerMenu: []
        },
        nav: page => {
            if (page === "Login") {
                clearWrapper();
                generateLoginForm();
            }
        },
        login: ({ username, password }) => console.log(`${username} logged in`)
    });
</script>
```

`init()` returns a Promise that resolves with the effective configuration once
the theme is loaded and the layout is generated.

## Guide

The full guide is in **[docs/guide](docs/guide/)**, one page per area:

| Area | Page |
|---|---|
| API at a glance | [docs/guide/api.md](docs/guide/api.md) |
| Applications: init, createApp, configuration, session, translations | [docs/guide/applications.md](docs/guide/applications.md) |
| Charts and tables | [docs/guide/charts-and-tables.md](docs/guide/charts-and-tables.md) |
| Forms and inputs | [docs/guide/forms-and-inputs.md](docs/guide/forms-and-inputs.md) |
| Feedback and dialogs | [docs/guide/feedback-and-dialogs.md](docs/guide/feedback-and-dialogs.md) |
| Navigation, menus and the router | [docs/guide/navigation-and-router.md](docs/guide/navigation-and-router.md) |
| Components | [docs/guide/components.md](docs/guide/components.md) |
| Themes and styling | [docs/guide/themes-and-styling.md](docs/guide/themes-and-styling.md) |
| Motion: animations, timelines, sprites | [docs/guide/motion.md](docs/guide/motion.md) |
| Media: a video and audio player | [docs/guide/media.md](docs/guide/media.md) |
| Wizard: a task in several steps | [docs/guide/wizard.md](docs/guide/wizard.md) |
| Widgets and the board | [docs/guide/widgets-and-board.md](docs/guide/widgets-and-board.md) |
| Code: highlighting, an editor and a diff | [docs/guide/code.md](docs/guide/code.md) |
| Foundations: safe DOM, parents and handles, names, older parts, testing | [docs/guide/foundations.md](docs/guide/foundations.md) |

Also: [docs/styling.md](docs/styling.md) (every token and class, generated from the CSS), [docs/migration-2.0.md](docs/migration-2.0.md) (coming from 1.x).

## Tests

```sh
npm test              # unit tests of the pure modules, run in Node
npm run test:browser  # the components in headless Chrome
npm run test:demo     # the demo: server, API and every page in a real browser
npm run docs          # writes docs/styling.md from the CSS (after a CSS change)
npm run tokens        # copies the dark tokens of tokens.css to their two copies (after a dark token change)
npm run size          # the gzip size of every entry point against scripts/size-budget.json
npm run check:package # the npm package holds everything the entry points import
npm run smoke:package # the packed package installs in an empty folder and every entry point imports
npm run build:package # the package as published (no comments in src) in staging/, with its tarball and sha512
```

The unit tests cover validation, translations, router matching, CSV, pagination, formatting, virtual scrolling math, date ranges, the URL check, the grid and board maths, the code tokenizer, diff, folding and cursor maths, the JSON tree and the contents of the package.
The browser tests start a small static server, open `tests/browser/index.html` in headless Chrome, Chromium or Edge and run every
component: forms, dialogs, navigation, submenus, inputs, rich text (sanitizing, toolbar, paste), tables (resizing, virtual scrolling), router,
session, themes, charts, widgets, board, code editor, JSON tree and motion. Set `CHROME_PATH` if the browser is not found. `DEBUG=1` prints the browser log when the page does not report results.
The tests are in `tests/browser/parts/` (one file per area; `harness.js` holds the shared helpers, `suite.js` loads the parts in order and runs them). A part that
does not load is reported as one `FAIL parts/<file> did not load` line and the other parts still run.

- **The page runs under a strict Content-Security-Policy** (`default-src 'none'; script-src 'self'; style-src 'self'`, set by `run.mjs`), and a `securitypolicyviolation` fails the test
  that caused it. That is the guarantee that Athena UI needs no `'unsafe-inline'`. (Four tests that hand the sanitizer hostile markup are let through for the reports Chrome
  makes while it parses an inline handler, a style attribute or a `<style>` element in an inert document.)
- One test feeds markup to about 40 components and checks that text from data stays text.
- `WITH_JQUERY=1 npm run test:browser` loads jQuery from its CDN, to check that an application that still has it works too (`JQUERY_URL` for another address).
- The unit tests also check that `docs/styling.md` is up to date, and that a TypeScript file using the library compiles against `types/` (needs `npm install` for TypeScript).

The published package and the demo carry the sources without their comments (the sources in Git keep them, `types/` keeps the
documentation for editors); headers, licence notices and line numbers stay. `npm run size` measures that form. CI and the publish workflow
test the files in `staging/` (`npm run build:package`), and only that tarball is published.

## Project structure

```
src/
  athena-ui.js              the whole API as ES module exports (no side effects)
  app.js                    init, createApp, setTheme: the start of a page without the components
  classic.js                opt-in: the whole API on window, for classic scripts
  table.js, dialog.js, ...  one entry point per component (athena-ui-js/table, athena-ui-js/dialog, ...)
  theme-boot.js             classic script that sets the saved theme and mode before the page is drawn
  testing.js                installDom, until, tick for the tests of an application
  index.html, example.js    example page
  libs/
    config/                 default configuration, application hooks
    core/                   DOM / focus helpers, el, validation, translations, CSV, formatting, sanitizer, cookies, theme manager,
                            HTMLElementGenerator, HTMLControlGenerator, the maths of tables, grid and board, code tokenizers, diff and folding, motion
    hephaestus/             theme loader, generators (layout, menus, forms, charts, tables, feedback, dialogs, navigation,
                            components, inputs, widgets, board, code), router, session, auth state
  res/themes/               tokens.css, default and dark theme, appearance.css (themes and modes)
types/                      TypeScript definitions (npm run types)
docs/                       guide/ (the guide, one page per area), styling.md (generated), migration-2.0.md, releases-before-2.0.md
demo/                       the demo and test application (server, API, pages, end to end tests), deployed to Azure by GitHub Actions
.github/workflows/          ci.yml (tests) and demo-deploy.yml
scripts/                    docs, package checks, size budget
tests/                      unit tests (Node) and browser tests (headless Chrome, strict CSP)
```

## Authors

* **Csaba Tóth** - *Initial work* - [csabatibortoth](https://github.com/csabatibortoth)

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details

## Releases

 ### 2.19.0

  - **New** (ATH-94): console parts in `athena-ui-js/components`, made from the look of the product pages: `generateWindow` (a frame with a
    title bar, a note, three dots, a body and a foot; a group named by its title or `label`, a plain frame without either), `generateEyebrow`,
    `generateKicker`, `generateTag` (`accent`, or one of the eight `tone`s, which then replaces `accent`), `generateStatusLine` (ok, warning,
    error, neutral; `live` announces changes) and `generateChecklist`; CSS classes `athena-backdrop` (a faint grid and glow) and `athena-hl`
    (a headline word in an accent gradient, plain text in forced colours). Everything follows the theme tokens, light and dark, and Athena's
    layer, so an application's own CSS still wins. See the guide, [components](docs/guide/components.md).
  - **New** (ATH-94): a board column takes `tone: 1..8`: its header gets a dot in that tone (`board-tone-N`). Columns without it look as before.
  - **Demo** (ATH-93): the demo has a new default look, **Aegis** (the dark gold of athena-ui.xyz, dark until a mode is chosen), and a new
    overview built from the console parts. Studio, Bridge and the other themes stay.
  - **Size budgets**: the main entry and `./classic` may now be 170,000 bytes gzip (were 169,000).

 ### 2.18.0

  - **New** (ATH-92): the table option `stack` takes `"fit"`: every row is shown as a block while the table can not fit its box even at its
    narrowest, in the words it shows (a long language, long words, many columns), not only below a fixed width. `stack: { at: 860, fit: true }`
    stacks at whichever comes first. The narrowest width is measured once each time the table is drawn (no flip-flop), after a late web font,
    and without the column widths the user chose (a resized table stays a table and scrolls). Draw the table again after a language change.
    `true` and numbers work as before.

 ### 2.17.1

  - **Fixed** (ATH-89): a dialog that may refuse to close (`dismissible: false` or `beforeClose`, so also a wizard dialog while it saves) stays open when Escape is pressed again.
  - **Behaviour change**: calling `element.close()` yourself on such a dialog now opens it again; close it with the `close()` of its handle.
  - **Fixed** (ATH-91): a page transition that a newer one interrupts no longer leaves an uncaught "Transition was skipped" error.
  - **Demo**: a new theme, Olympus, in the old Greek style (ATH-90).

 ### 2.17.0

  - **New**: a wizard, `generateWizard` and `showWizardDialog` in `athena-ui-js/wizard`: a task in several steps, with skippable and conditional steps and a review step ([guide](docs/guide/wizard.md)) (ATH-86).
  - **New**: 37 European languages in `athena-ui-js/locales/<code>`, loaded only when you import them; with the built-in English and Hungarian that is 39 (ATH-87). **The new translations are machine-written and not checked by native speakers**; corrections are welcome.
  - **Changed texts** (English and Hungarian too): an empty board says it in words, the keyboard help of charts and the media player names each key, the link validation message shows the accepted forms, and other wording (ATH-87). Check your tests if they compare texts.
  - **Known issue** (ATH-89): in Chromium a second press of Escape closes a dialog that refuses to close, such as a wizard dialog while it saves.
  - Size budgets: `.` and `./classic` 169,000, `./wizard` 40,000 bytes gzip (the user's decisions).

 ### 2.16.0

  - **Check your screens**:
    - **Touch screens** (`pointer: coarse`): every Athena control is at least 44 x 44 px, fields have 16 px text; with a mouse nothing changes (ATH-81). An application's own coarse-pointer rules for this can be removed.
    - **Your CSS now wins where it did not** (ATH-83): rules that stood outside the `athena` cascade layer in 2.14.0 and 2.15.0 (among them badge tones, chips, toolbar, split, copy and secret rows, the collapsible sidebar, the scrolling table and the HTML legend) are in the layer, so an application's plain rules override them, whatever their specificity.
    - **`createSafeBuilder` passes fewer DOM properties** (ATH-85): only `value`, `checked`, `selected`, `disabled`, the names in `attributes`, and what you list in the new `properties` option. Others are skipped with a warning.
  - **Security** (ATH-85): `el()` checks addresses given in `prop` (`href`, `src`, `action`, `formAction`, `poster`, `cite`, and `data` on `<object>`) like those in `attrs`; an unsafe one is refused. Setting `protocol` through `prop` throws.
  - **New**: `timeline()` and `spriteAnimation()` in `athena-ui-js/motion` (ATH-15); a video and audio player, `generateMediaPlayer` in `athena-ui-js/media` (ATH-50).
  - **Development**: ESLint in CI (ATH-78), a fixed intermittent demo test (ATH-54), publishing to npm from the version tag (ATH-55).
  - Size budgets: `.` 168,000, `./app` 43,500, `./motion` 14,000, `./media` 20,000 bytes gzip (the user's decisions).

 ### 2.15.0

  - **Visible changes in every application** (check your screens):
    - **Field edges are darker** (ATH-59): input, select, textarea, the multiple combobox and the code editor's find box use the new token `--athena-field-border` (light `#858585`, dark `#6b7280`), 3:1 as WCAG 1.4.11 asks; it was `--athena-line` (`#ccc`, 1.6:1). A theme of yours that does not set the token keeps `--athena-line`.
    - **Chart series colours 2 to 4 are darker in light mode** (ATH-73): `--athena-series-1` to `-8`, with a light and a dark set, 3:1 against the page (the old fallbacks had 1.6:1 to 2.4:1). An application's own `--series-N` still wins.
    - **A one-word name gives two initials** (ATH-70): `initialsOf` ("anna" is now "AN", was "A"), in `generateAvatar` and the menu avatar; only letters and digits of any alphabet count.
    - **A long CSS tooltip wraps** within 20rem instead of running off a narrow screen (ATH-73).
  - **New options**: `createRouter({ keepPage })` and `navigate(path, { keepPage })`: the old page stays until the next one is drawn, with `context.outlet`, `context.signal` (aborted by a newer navigation) and a loading state after `loadingDelay` (ATH-52); `generateMenu({ equalTabs })`: bottom tabs of equal width on phones (ATH-51); `generateAvatar({ decorative })` (aria-hidden next to a written name, ATH-70).
  - **Warnings**: a parent that is given but not found is warned about once in the console (`resolveParent`, exported from the root and `./dom`); the component still lands at the end of the page (ATH-72).
  - **Fixed**: Enter during an IME composition no longer submits `promptDialog` or finishes a table cell edit (ATH-71). The dark tokens have one source; `setTheme({ id: 1 })` lacked 18 of them (light focus ring and code colours in dark) (ATH-74).
  - **Tokens**: `--athena-z-sheet`, `-bar`, `-dropdown`, `-submenu`, `-overlay`, `-tooltip`, `-toast` (the old values, 20 to 2000), `--athena-tooltip-bg/-fg`, `--athena-switch-knob` (ATH-73, ATH-74).
  - **Deprecated, nothing removed**: `openModal` / `closeModal` (use `showDialog`), `generateContaninerForElements` (use the correctly spelled `generateContainerForElements`), `generateBasicMenu` for new code (ATH-76).
  - **Docs**: the component guide moved from the README to `docs/guide/` (12 pages, in the npm package); release notes of 1.3.0 and older are in `docs/releases-before-2.0.md` (ATH-79). Demo: the new default theme "Studio" (ATH-80). The browser suite is split per area (ATH-77).
  - Size budget `./app` 43,200 bytes gzip (was 43,000; the user's decision).
  - No breaking change.

 ### 2.14.0

  - **Badge tones** (ATH-60): `generateBadge({tone: 1..8})` and the tokens `--athena-tone-1` to `-8` with `-fg`: colour pairs for words an application names itself (a status, a priority, a kind), 4.5:1 in light and dark (a test checks every pair in every theme block). The text says the meaning, not the colour.
  - **New small parts**: `generateChip` (a toggle, a button, a count, a remove button; ATH-65), `generateToolbar` (ATH-63), `generateSplit` (list and detail, stacks when narrow; ATH-64), `generateCopyButton` and `generateSecretRow` (masked value, Show / Hide, Copy; ATH-61).
  - **Options on existing parts**: `generateSidebar({collapsible, storageKey, collapsed})` and `collapse()` (a wide screen narrows the menu to its icons; ATH-66), `generateTable({scroll})` (a wide table scrolls in its own focusable frame; a named region only with a caption or `label`; ATH-67), `generateChart({legend: "html"})` (the legend as a list of buttons beside the drawing; ATH-68), `generateStat({href | onclick})` (the tile is a link or an action; an unsafe address leaves a plain tile; ATH-69).
  - New translations (English, Hungarian) for Copy, Remove, Show, Hide, Collapse and Expand the menu, Series.
  - Size budgets: `./menu` 38,000 and `./components` 33,500 bytes gzip (were 34,000 and 30,000), raised by the user's decision; the main bundle is at about 165,475 of 167,500.
  - Not in this release: the apps (Samverk, Heimdall, Odin) do not use the new parts yet; no sticky header for the scrolling table; a collapsed sidebar does not offer items with children.
  - No breaking change.

 ### 2.13.2

  - **Menu**: Home and End on the top level go to the first and the last item (ATH-56).
  - **Board**: the placeholder of a dragged card slides to its new place (not under reduced motion); the cards around it still jump. The drop-target highlight while the board scrolls under a still pointer is now covered by a test (ATH-57).
  - No API change.

 ### 2.13.1

  - **Fixed (security hardening): Enter no longer confirms a dangerous action.** `showConfirm` and `confirmDialog` with `danger: true` now give the first focus to **Cancel**, so a stray Enter cancels instead of deleting. With `typeToConfirm` the text field keeps the first focus, a mismatch leaves the dialog open, and the exact text confirms. Dialogs without `danger` are unchanged (the confirm button has the first focus). Escape and Cancel resolve `false` and return the focus to the opener. No API change. **Check this if your tests press Enter on a danger dialog:** Enter now cancels. A confirmation is a UX safeguard only: the server must still authorize the action. (ATH-58)

 ### 2.13.0

  - **Fixed: unreadable badges in the dark theme** (white on the status colours, 2.0:1 to 3.0:1). The text on a status colour is now a token (`--athena-info-fg`, `-success-fg`, `-warning-fg`, `-danger-fg`) that every shipped theme sets.
    **Check this if you have a theme of your own:** status colours of yours that are dark (made for white text) get near-black text in dark mode until you set these four tokens.
  - **Menu**: `layout: "vertical"` (a rail), and `orientation: "vertical"` for the responsive layout, with `menu.update({ orientation })`.
  - **Themes**: a theme can set `defaultMode` ("dark" or "light"), used while no mode has been chosen; give `theme-boot.js` the same with `data-dark-themes` / `data-light-themes`. A "system" that 2.12 or older saved along with a theme counts as not chosen (it matters only for a theme with a `defaultMode`).
  - **Tokens** for shape and type, unset by default: `--athena-radius-control`, `--athena-font`, `--athena-font-heading`, `--athena-heading-transform`.
  - **Demo**: a theme inspired by LCARS, "Bridge": swept frames, a rail of pill buttons, dark by default, with motion that follows the reduced-motion setting.

 ### 2.12.0

  - **Fixed: caret off by one character** in the code editor from 100 lines (two from 1,000): the caret, the selection and clicks did not match the text shown. This was in every version with the editor up to 2.11.2.
  - **Code editor, new and off unless asked for**: `folding: true` (blocks by indentation; `getValue()` always gives the whole text), `minimap: true`, `multipleCursors: true`. Without the options the editor behaves as before. The `./code` entry grew from about 36 KB to 45 KB (gzip, unminified).
  - **Code editor**: a function name is recognised when its `(` is further down than the redrawn lines.
  - **Touch screens**: the expand arrow of a table row and the buttons of the JSON tree are at least 44 x 44 px; in a stacked table the arrow stands in the corner of its block.

 ### 2.11.2

  - **Code editor**: a redrawn line takes its neighbouring lines into account, so a division is not coloured as a regular expression (and the other way round), a function name is recognised when its `(` follows on the next line, and a comment that reaches an empty line goes on.
  - **Demo**: shows the commit it was built from, and has examples for chart gaps and time formats, expanding and changing table columns, toast position, a coloured menu, the JSON tree and free-text suggestions.

 ### 2.11.1

  - **No sideways scrolling**: the layout containers are `box-sizing: border-box` (a `.container` with padding now has that much less room for its content, unless your CSS already sets border-box), hidden labels stay inside a table's scroll area, and a bottom tab bar with many tabs scrolls inside itself.
  - **Widgets on touch screens**: the handle and the buttons are 44 x 44 px, and one large corner resizes.
  - **Code editor**: an open comment is drawn right on the empty last line; "Replace all" works when something is locked and leaves the locked parts alone.
  - **README**: brought up to date.

 ### 2.11.0

  - **Widgets**: `createWidgetGallery` (add a widget by click, keyboard or drag), `grid.beginDrop()` for a toolbox of your own, `collision: "swap"`, and a placeholder that shows where a dragged widget will land. A widget added onto a locked one no longer overlaps it.
  - **Code**: `<script>` and `<style>` inside HTML and nested `${}` of template strings are highlighted (code inside `${}` is no longer coloured as a string); bracket matching ignores strings and comments; `readOnlyRanges` also takes `{ text }`.
  - **Charts**: `update({ series })` moves bars, lines and points to their new values (`animate: false` switches it off; never under reduced motion).
  - **Development**: `npm run size` checks the gzip size of every entry point against a budget.

 ### 2.10.0

  - **New: `log` language in `athena-ui-js/code`** (`highlightCode(text, "log")`): times (including the nginx / Apache `[25/Nov/2026:10:11:12 +0000]` form), IPv4 / IPv6, UUIDs, URLs, e-mail, paths, stack frames, sizes, `key=`, quoted request lines, HTTP methods, status codes and level words. Patterns are bounded and invalid addresses stay plain; tokenizing always gives the input back.
  - **Tables**: `expandRow(row)` puts a detail row directly below its own row, also in a virtual table — the virtual window and spacers follow the real measured height, and keyboard focus stays on the toggle. `getColumns()` / `setColumns(keysOrObjects)` hide, re-add and reorder columns without making a new table, keeping rows and selection.
  - **JSON tree**: the `term` option marks matching text inside string values with `<mark>` (case-insensitive and literal; numbers, booleans and null keep their shape).
  - **Testing**: `athena-ui-js/testing` adds a `scrollIntoView` stand-in and a focus fix-up after element removal; `installScrollIntoView`, `installFocusFixup` and `fixActiveElement` are exported for applications that set up their own jsdom.

 ### 2.9.0

  - **New: `athena-ui-js/json-tree`** (`generateJsonTree(value, options)`): a JSON value as native `<details>` / `<summary>`, types told apart by shape and colour, copy value / copy path, expand / collapse all, and the usual handle with `update()`. Keys and values are text nodes only. `parseJson`, `pathOf`, `valueText` and the `MAX_*` limits (`MAX_DEPTH` 12, `MAX_CHILDREN` 200, `MAX_TEXT` 1000, `MAX_NODES` 5000) are exported; all options are hard caps, including the global node budget. A search-text option is a separate task: applications that need it keep their own tree until then.
  - **Autocomplete / multi select**: `allowFreeText` and `onEnter(text)` let Enter accept the typed text instead of a suggestion (no option is pre-highlighted when free text is allowed; arrow keys still choose). Enter during IME composition is ignored.
  - **Widget placement**: `findFreeSpot` fills the first row that fits, leftmost in that row; only a widget wider than half the grid starts at column 0, so it keeps room to move right.
  - **Documentation**: the README lists the generic class names Athena styles, with a migration path to prefixed classes; no class names changed in 2.x.

 ### 2.8.2

  - **Fix: wrapped text in a virtual table** (`wrap: true`): a cell inherited the row height as its line box, so a long message in a 72 px row made three 72 px lines (216 px) while the scroll window still assumed a 72 px row. Wrapped cells now use their own line box, `--athena-table-wrap-line-height` (default `1.4`); set that variable on the table or an ancestor to tune it. The fixed row height, clipping and the window maths are unchanged. An application that already has its own `line-height` rule for wrapped cells should set the variable instead, because Athena's selector is more specific (Heimdall used `1.35`).
  - README and the generated styling reference document the variable and the clipping; a real-browser test covers the computed line box, the knob and the fixed row.

 ### 2.8.1

  - **Demo:** a Board page (`#/board`) for `createBoard`: a pretend server that takes half a second and refuses a card that needs a review (the board puts it back), custom cards, folding, adding a card and reloading without losing the focus; with a real-input end-to-end test (mouse drag, keyboard move, refused move, fold, focus kept). The library itself is unchanged.

 ### 2.8.0

  - **New: the board** (`athena-ui-js/board`, `createBoard`): a Kanban board of columns and cards that are moved with the mouse, a finger (the handle) or the keyboard (Space, arrows, Enter, Escape). The board shows a move at once and tells the application (`onMove`); false, an error or a rejected promise puts the card back. Folding columns, `update()` that keeps the elements and the focus, announcements for screen readers in English and Hungarian, text only (no HTML parsing), tokens only (no colours of its own). The maths (`columnAt`, `indexAt`, `stepOf`, `focusStep`, `scrollSpeed`) is exported.

 ### 2.7.1

  - **Security fix in `isSafeUrl` / the sanitizer:** a link such as `/\evil.com` was accepted as a path of the same site, but browsers read a backslash in an http(s) URL as a slash, so it led to `evil.com` (a phishing or redirect link; no script ran). It is refused now, like `//host`.
  - README: the section *Sanitizing HTML* says what the sanitizer does and that it is defense in depth: sanitize again on the server.
  - New sanitizer regression cases (hostile markup, SVG/MathML, DOM clobbering, URL schemes) in the browser suite.

 ### 2.7.0
  (what moving Heimdall onto Athena UI 2.x showed was missing; each item removed a workaround of that application)
  #### Added:
   1. `hideLabel` for `generateField` / form fields: the label stays for screen readers and the browser (also the legend of a group, the words of a switch) and is not drawn
   2. Widget grid: `addWidgetWithSettings(type, options)` (add and configure in one step: dismissed leaves no trace, no undo step and no call of `onChange`), `contentSize` next to `size` in the context of a widget, `changeDelay` and `flush()`
      for the layout (one call after a drag), `getLayout({ breakpoint })` with flat `x`, `y`, `w`, `h`
   3. `generateThemePicker({ previewModes: "both" })`: the light and the dark picture of every theme
   4. `docs/migration-2.0.md` section 9: the generic class names that collide, the variable mapping for the pictures of a theme, tests
  #### Fixed:
   1. A chart with a legend gets at least 48 px at the bottom, so the legend no longer overlaps the time labels (also when a smaller margin was asked for)
   2. `.athena-chart` does not leave a gap of a few pixels under the inline SVG (a widget scrolled by one pixel)
   3. A `resize` of a widget is told the size it has now (it was the size of the last render or update)
   4. The page header keeps its actions on the row of the title when the description is long (the description has a line length), and the actions stand on the bottom line of their row

 ### 2.6.1
  #### Fixed:
   1. **A form reported one keystroke in an autocomplete twice**: the combobox announces every change of its value itself (as a `change` event), and the form listened to `input` as well, so `onChange` of the field and of the form ran twice for each typed character. They run once now, and typing in a multiselect (a search, not a change of the value) reports nothing; choosing and removing a chip still report once. The page of an application that asked a server on every change asked it twice (found by the metrics page of Heimdall)

 ### 2.6.0
  (what moving Odin NS Manager onto Athena UI 2.x showed was missing)
  #### Added:
   1. Forms: a field whose `label` is a function always gets its caption (it was missing when the function answered nothing for the empty form); `setValues()` takes the nested shape (`{ soa: { host } }`) with `nested`, and arranges the fields that follow the values
   2. Charts: `timeFormat` (a function or the options of `Intl.DateTimeFormat`) for the time in tooltips and in the table of values; `points: false`; a tooltip for a point on its own after a gap; the arrow keys, Home, End and Esc read a line chart point by point (Alt + arrow with `zoom`)
   3. Tables: `stack` shows a narrow table as blocks with the label of the column next to every value
   4. Menu: the tokens `--athena-menu-bg`, `-fg`, `-hover` and `-active` for a menu on a coloured header, and the `breakpoint` option of the responsive layout (the layout is switched by the class `is-tabs` now, not by a media query of the stylesheet)
   5. Toasts: `position` (six places) and `offset`; the stack of toasts lets clicks through to the page under it
   6. `athena-ui-js/app`: `init`, `createApp`, `setTheme`, `config` and `loadScript` without the components (23 files are loaded instead of 59)
   7. `docs/migration-2.0.md` has the lessons of Odin (section 8)

 ### 2.5.1
  #### Changed:
   1. The `files` list of package.json is `src` (with `example.js` and `index.html` left out) instead of a list of folders: a new folder under `src` can no longer be forgotten, which is what broke 2.3.0 and 2.4.0. The package holds exactly the same files as 2.5.0
  #### Added:
   1. `npm run smoke:package` (`scripts/smoke-package.mjs`): packs the library, installs the tarball in an empty folder and imports all 26 entry points of the `exports` map the way an application does; it runs in CI after `check:package`

 ### 2.5.0
  (what the user interface of Odin NS Manager asked for when it moved onto Athena UI 2.x)
  #### Added:
   1. Charts: `gaps` (a missing value breaks the line, a lone point is a dot), `timeRange` (the range of the time axis when it is not the one the data covers), `format` (how a value is written on the axis, in the tooltips and in the table of values), `tickFormat` (the axis only), `margin` (room around the plot) and `responsive` (as wide as the parent, following it)
   2. Tables: the `render` of a column (an element in a cell) is documented, and every cell has `data-label` with the label of its column, so a stylesheet can show a row as a block on a narrow screen
   3. Forms: a field can have `show: (values) => boolean` (a field that is not shown is not validated and not in the values), `label: (values) => string`, `send: false`, `trim` and `empty: "omit" | "null" | "empty"`; the form has `nested` (a field called `soa.host` is `values.soa.host`), `getRawValues()` and `arrange()`; a rejection of `onSubmit` with `details` ({ field: message }) puts the messages at their fields; `field.setLabel(text)`
   4. `showFormDialog` focuses the first field that is shown

 ### 2.4.1
  #### Fixed:
   1. **2.3.0 and 2.4.0 were published without two folders** (`src/libs/hephaestus/widgetGrid` and `.../codeGenerator`): `import "athena-ui-js"`, `athena-ui-js/widgets` and `athena-ui-js/code` failed with "module not found". Both folders are in the package now. **Use 2.4.1 or later**; 2.3.0 and 2.4.0 should be deprecated.
  #### Added:
   1. `npm run check:package` (`scripts/check-package.mjs`): reads what `npm pack --dry-run` would publish and follows the imports of every entry point through that list; it runs in CI and in `npm test`, so a folder that is not on the `files` list fails the build instead of the users

 ### 2.4.0
  #### Added:
   1. `athena-ui-js/code`: `highlightCode`, `generateCodeBlock` (language label, copy button), `createDiffView`, `createCodeEditor` (a textarea over highlighted lines: indentation, closing brackets, comments, find and replace, completions, markers, read-only lines, own undo), ten languages and `registerLanguage`; token colours are theme tokens with a contrast test
   2. The Code page of the demo

 ### 2.3.0
  #### Added:
   1. `athena-ui-js/widgets`: `registerWidget` and `createWidgetGrid`: a dashboard of widgets that can be added, configured, moved and resized with the pointer or the keyboard, locked, undone, saved and loaded as validated JSON, with a layout per breakpoint
   2. The grid maths (`placeItem`, `compact`, `findFreeSpot`, `normalize`) as exports, and the Widgets page of the demo

 ### 2.2.0
  #### Added:
   1. Motion: the tokens `--athena-duration-*` and `--athena-ease-*` (0 under reduced motion), `athena-ui-js/motion` (`animate`, `flip`, `stagger`, `spring`, `tween`, `viewTransition`, `setMotion`), transitions of dialogs, toasts, popovers, the accordion and the menu, the first drawing of charts, a cross-fade of theme changes, `createRouter({ transition: true })`, `generateTable({ animateRows: true })` and `generateSkeleton`
  #### Changed:
   1. The blanket `transition: none` under reduced motion is gone: the durations are 0 instead; a closed dialog or toast stays in the page for the length of its exit transition (none under reduced motion)

 ### 2.1.0
  #### Changed:
   1. The dropdown menu is a native popover (`popover="auto"`, opened by its button through `popovertarget`): it is drawn in the top layer, so no parent with `overflow: hidden` cuts it off; a click outside and Esc close it and the focus goes back to the button; `aria-expanded` follows every way of opening and closing it. Markup: the menu has the attribute `popover` and no `hidden` any more (use `:popover-open`)
   2. The tooltip is a native popover (`popover="manual"`): shown on hover and on keyboard focus, hidden on leave, blur and Esc, never shown by a touch, and never cut off by a parent
   3. Both are placed next to their button by a small helper that sets two CSS variables (`--athena-popover-left`, `--athena-popover-top`; allowed by a strict Content-Security-Policy): below, or above when there is no room below, centred or aligned to an edge, and always kept inside the window; they follow the button when the page scrolls or resizes
   4. Browsers without the popover API keep the previous behaviour (a plain menu shown with `hidden` and closed by a click outside, a CSS tooltip)
  #### Added:
   1. `src/libs/core/popover.js` (placement helpers) and the CSS class `.athena-popover`
   2. The address of the live demo in the READMEs
   3. Section 3 ("Make it lighter") of the to-do list is complete: the native elements are `<dialog>`, `<details>` and the popover

 ### 2.0.1
  #### Added:
   1. `demo/`: a demo and test application of Athena UI (tables with 100,000 rows from a server, streaming charts, forms, dialogs, menus, themes, sign in) with a dependency free Node server, and end to end tests that drive a real browser (DevTools protocol) under a strict Content-Security-Policy
   2. GitHub Actions: `ci.yml` (unit, browser and demo tests on every push and pull request) and `demo-deploy.yml` (tests, builds `demo/dist`, deploys to an Azure App Service, checks the site)
  #### Fixed (found by the end to end tests of the demo):
   1. A chart that redraws (streaming `push`, zoom) no longer loses the keyboard focus: it moves to the same place in the new SVG
   2. The series a person hid with the legend stay hidden when the chart redraws (`hiddenSeries` option)
  #### Changed:
   1. `package-lock.json` is part of the repository (CI uses `npm ci`)

 ### 2.0.0
  #### Breaking (see [docs/migration-2.0.md](docs/migration-2.0.md)):
   1. No default export, and nothing on `window` unless you import `athena-ui-js/classic`; `athena-ui.js` has no side effects
   2. No jQuery anywhere (not a peer dependency any more); `HTMLControlGenerator.create` returns the element
   3. crypto-js and js-cookie are removed (own `Cookies` helper), and so are `enable_encrypt_password` and the hashing of passwords in the browser
   4. Nothing is loaded at run time (`libs.js` and `loadLibs` are gone); `customLoader` still loads your own script
   5. `showDialog` and the other dialogs use a native `<dialog>` (`showModal`), the accordion uses `<details>`: the markup and CSS classes changed
   6. All default rules are in the cascade layer `athena`, and the default theme follows the system's dark mode
   7. `package.json` has an `exports` map: deep imports of `src/libs/...` are not possible
  #### Added:
   1. One entry point per component (`athena-ui-js/table`, `/dialog`, `/menu`, ...), `"sideEffects"` for tree shaking
   2. TypeScript definitions (`types/`, generated from the JSDoc)
   3. `createApp({ root })`: the layout into any element
   4. `tokens.css` (radius, spacing, border, focus ring, dialog widths, row height, colours), a built-in dark mode, `docs/styling.md`
   5. Plural forms in messages (`Intl.PluralRules`), `{name:number}` and `{name:date}` in `translate`
   6. The browser tests run under a strict Content-Security-Policy and fail on any violation; one test checks that every component inserts text as text
   7. `docs/migration-2.0.md`

The notes of 1.3.0 and older are in [docs/releases-before-2.0.md](docs/releases-before-2.0.md).
