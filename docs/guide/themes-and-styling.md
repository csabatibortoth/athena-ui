# Themes and styling

Part of the [Athena UI guide](../../README.md#guide). Current version: see the [README](../../README.md).

## Themes

A theme is a single stylesheet. Register it in `src/res/themes/themes.js` and select it with
`theme: { id }`, or pass any stylesheet directly with `theme: { href: "css/my-theme.css" }`.
The default theme is in `src/res/themes/default/style.css`; `{ id: 1 }` is a dark theme. All colors are CSS variables
(`--athena-bg`, `--athena-fg`, `--athena-accent`, ...), so a custom theme can import the default one and override them:

```css
@import url("/node_modules/athena-ui-js/src/res/themes/default/style.css");   /* the path your server gives the package */
:root { --athena-accent: #8e44ad; }
```

Switch themes at runtime with `setTheme({ id: 1 })`.

## Styling: the cascade layer, tokens and dark mode

All rules of the default theme are in the cascade layer `athena`. CSS that is not in a layer (the normal CSS of your application) beats it **whatever the specificity**, so
`.my-table td { padding: 2px }` or even `td { padding: 2px }` is enough, with no `!important`. The design tokens are in `src/res/themes/tokens.css` and are the way to
restyle everything at once:

```css
:root { --athena-accent: #8e44ad; --athena-radius: 2px; --athena-space-2: 6px; --athena-dialog-medium: 560px; }
```

The colours come in a light and a dark set. Without the attribute `data-mode` on `<html>` the page follows the system (`prefers-color-scheme`); `data-mode="dark"` or
`"light"` chooses. [docs/styling.md](../styling.md) lists every token and, for every group of rules, the classes and variables it uses (it is generated from the CSS by `npm run docs`).

**Shape and type tokens** (none set by default): `--athena-radius-control` (buttons, badges, pager, menu items: a large value makes pills), `--athena-font` (chart text), `--athena-font-heading` and
`--athena-heading-transform` (page, card, widget and dialog titles). Text on a status colour is `--athena-info-fg`, `-success-fg`, `-warning-fg`, `-danger-fg`: set them in a theme of your own that changes the
status colours.

**Layers**: the page-level `z-index` values are tokens, lowest first: `--athena-z-sheet` 20, `--athena-z-bar` 30, `--athena-z-dropdown` 100, `--athena-z-submenu` 200,
`--athena-z-overlay` 1000, `--athena-z-tooltip` 1500, `--athena-z-toast` 2000. Put your own sticky bars and overlays between them, or move one of Athena's.
Dialogs and popovers are in the browser's top layer and need none.

**Dark tokens have one source**: the block `:root[data-mode="dark"]` of `tokens.css`. `npm run tokens` copies it into the `prefers-color-scheme` block and into
`dark/style.css` (the classic dark theme, `setTheme({ id: 1 })`); a test fails when a copy is out of date.

**Touch screens** (ATH-81): on a coarse pointer (a finger) the buttons, tabs, pager buttons, menu items, list entries (dropdown, submenu, combobox),
fields, sort headers, accordion headers, `.choice` and switch labels, and the close buttons of dialogs and alerts are at least 44 x 44 px, and a field's text is
at least 16 px (smaller makes iOS zoom in). With a mouse the compact sizes stay. The box of a table row has no label and is drawn 24 px. An application
that made these sizes itself can drop its own rules; its rules still win, as every rule outside the layer does.

### Generic class names Athena styles

Some components use plain class names that an application may also use: `.chip` / `.chip-remove`, `.facts` / `.fact`, `.widget` / `.widget-body` / `.widget-header` / `.widget-title`,
`.stat`, `.toast`, `.dialog`, `.empty-state`, `.loading-state`, `.page-header` / `.page-title` / `.page-actions`, `.card`, `.badge`, `.alert`, `.tab`, `.field` / `.field-label`, `.menu`,
`.dropdown`, `.sidebar`, `.stepper`, `.avatar`, `.spinner`, `.pagination`, `.choice`, `.switch`, `.combobox`, `.chart-legend`, `.theme-picker` / `.theme-preview`, `.form-actions` / `.form-message`.
The complete list is in [docs/styling.md](../styling.md) and in [the 2.x migration guide](../migration-2.0.md#9-what-heimdall-needed-when-it-moved-a-second-real-application-26-to-27).

If your own `.chip` (or another name) is styled by Athena, its colours come from Athena's tokens and can be unreadable in a dark theme. Prefix your own classes, or override the class with an unlayered rule of your application (unlayered CSS beats the `athena` layer). An `athena-` prefix on Athena's classes is an idea for a future major version: it is a breaking change for every consumer and needs its own decision and migration note.

#### Migration path to prefixed classes (planned, not released)

Nothing changes in 2.x: the plain names stay. No date is set for a prefix; if it is decided, the transition would be:

1. Give your own classes an application prefix now, so Athena's rules cannot pick them up. Check the list above and `docs/styling.md` for the names that are taken.
2. Restyle with the `--athena-*` tokens instead of hard-coded colours, so a selector change does not change the look. Keep your overrides unlayered: they then win before and after the rename.
3. A transition release would carry both the plain and the `athena-`-prefixed class on Athena's own elements; applications that build markup with an Athena class can add the prefixed class next to it and run both selectors for one release.
4. The next major version drops the plain names. Run your browser tests against the new package before and after that step, and update the selectors in your own stylesheet and markup.

New Athena components already use prefixed classes (for example `athena-jt-*` of the JSON tree), so they add no new collisions while this is being decided.

## Themes and modes (light / dark / like the system)

A second system lets people choose a theme **and** a mode. It is just two attributes on `<html>` that `src/res/themes/appearance.css` reads:

```html
<link rel="stylesheet" href="node_modules/athena-ui-js/src/res/themes/default/style.css">
<link rel="stylesheet" href="node_modules/athena-ui-js/src/res/themes/appearance.css">
<script src="node_modules/athena-ui-js/src/theme-boot.js" data-key="myapp.appearance" data-theme="athena"></script>   <!-- before the page is drawn: no flash of the wrong colours -->
```

```js
const manager = createThemeManager({ themes: [{ id: "athena", name: "Athena" }, { id: "contrast", name: "High contrast" }], storageKey: "myapp.appearance",
    themeColorVariable: "--athena-bg" });                  // a theme { id, name, defaultMode: "dark" } is dark until the person chooses a mode (tell theme-boot.js: data-dark-themes / data-light-themes)                  // <meta name="theme-color"> follows this variable
manager.setTheme("contrast"); manager.setMode("dark");    // "system" | "light" | "dark"; saved in localStorage, other tabs follow
manager.onChange(({ theme, mode, dark }) => redrawChartsOrWhatever());
generateThemePicker({ parent: "account-page", manager });  // radio groups with a small preview of every theme
generateThemePicker({ parent: "account-page", manager, previewModes: "both" });   // the light and the dark picture of every theme side by side
```

**The contract of a theme** (also at the top of `appearance.css`): a theme is a pair of CSS blocks that set the tokens
`--athena-bg`, `-fg`, `-muted`, `-line`, `-border`, `-field-border` (the edge of a field: 3:1 against `-bg` and `-surface`, WCAG 1.4.11), `-surface`, `-surface-alt`, `-hover`, `-overlay`, `-accent`, `-accent-fg`, `-focus`, `-danger`, `-success`, `-warning`, `-info`, the text on those four (`-danger-fg`, `-success-fg`, `-warning-fg`, `-info-fg`), `-shadow` and `--series-1` ... `--series-8`:

```css
[data-theme="ocean"][data-mode="light"] { --athena-bg: #f4f9fb; /* ... */ }
[data-theme="ocean"][data-mode="dark"]  { --athena-bg: #0b1c24; /* ... */ }
```

The selectors match any element with the two attributes, so a preview or a dark panel on a light page is just an element with `data-theme` and `data-mode`.
Athena and High contrast (light and dark) are included; without the script the page follows the system.
