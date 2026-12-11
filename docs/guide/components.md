# Components

Part of the [Athena UI guide](../../README.md#guide). Current version: see the [README](../../README.md).

## Components

```js
const grid = generateGrid({ parent: "wrapper", columns: 3 });         // one column on small screens
generateStat({ parent: grid, label: "Revenue", value: "$12k", delta: 8.2 });
generateCard({ parent: grid, title: "Title", content: "Text or a Node", footer: "Footer", image: "a.jpg" });
generateBadge({ parent: "wrapper", text: "new", variant: "success", pill: true });
generateBadge({ parent: "wrapper", text: "doing", tone: 4 });          // tone 1..8: colour pairs for words an application names itself (see "Tones")
generateAvatar({ parent: "wrapper", name: "Ada Lovelace", src: "ada.png" });   // initials without a working image: "AL"
generateAvatar({ parent: "wrapper", name: "anna", decorative: true });          // "AN"; the name is written next to it: hidden from screen readers
generateTooltip(buttonElement, "Saves the form");
generateLink({ parent: "wrapper", text: "Docs", href: "https://example.com", external: true });
generateSection({ parent: "wrapper", title: "Section", level: 2, content: "..." });
```

`parent` is the id of an element or the element itself. String content is always inserted as text.

An avatar shows two initials (letters and digits of any alphabet): the first letters of the first two words, or the first two letters of a
one-word name ("anna" is "AN"; older versions gave "A"). The avatar of a menu item uses the same initials. On its own an avatar is an image named
by `name` (`role="img"`); with `decorative: true` (next to the written name) it is `aria-hidden`, so a screen reader does not say the name twice.

## Tones, chips, toolbar, split, copy (2.14)

```js
generateBadge({ parent: "wrapper", text: "critical", tone: 6 });         // --athena-tone-1 ... -8 and -fg: 4.5:1 in light and dark; the text says the meaning, not the colour
generateChip({ parent: "bar", text: "doing", count: 4, pressed: false, onclick: (event, on) => filter(on) });   // a toggle (aria-pressed, a tick when on)
generateChip({ parent: "bar", text: "owner: anna", onRemove: () => clear() });                                    // a remove button (44 px on touch)
generateToolbar({ parent: "wrapper", label: "Filters", content: [search, status], actions: [apply] });             // a labelled group that wraps
const split = generateSplit({ parent: "wrapper", list: table, detail: "Select a row", listLabel: "Projects", detailLabel: "Project", stackAt: 720 });
split.setDetail(card);                                                   // the detail is a live region; the panels stack when the split is narrower than stackAt
generateCopyButton({ parent: "wrapper", getText: () => token, ariaLabel: "Copy the token" });                      // uses copyToClipboard and says "Copied"
generateSecretRow({ parent: "wrapper", label: "API key", value: key, masked: true });                              // a box that selects with one click, Show / Hide, Copy
generateStat({ parent: "wrapper", label: "Waiting", value: 3, href: "#/inbox" });                                  // the tile is a link (or onclick: an action)
generateSidebar({ parent: "nav", items, collapsible: true, storageKey: "app.menu" });                              // wide screens: a button narrows it to icons; remembered
generateTable({ parent: "wrapper", columns, rows, scroll: true, caption: "Zones" });                               // a wide table scrolls in its own focusable frame with an edge shadow
generateChart({ parent: "wrapper", type: "line", series, legend: "html" });                                        // the legend is a list of buttons beside the drawing
```

A tone (1 to 8) is for words the application names itself (a status, a priority, a kind). Another number is ignored. In a collapsed sidebar the text of a link stays in the page for screen readers and is its tooltip; a link without an `icon` shows the first letter of its label; items with `children` are not offered while it is narrow; below 769 px the menu button is used instead.

## Page parts and formatting

```js
generatePageHeader({ parent: "wrapper", title: "Hosts", description: "All monitored machines", breadcrumbs: [{ label: "Home", href: "#/" }, { label: "Hosts" }], actions: [addButton] });
generateFacts({ parent: "wrapper", items: [{ term: "System", description: "Linux" }, { term: "Seen", description: formatRelativeTime(host.lastSeen) }] });
generateField({ parent: "toolbar", type: "select", name: "org", label: "Organization", hideLabel: true, options });   // the label stays for screen readers, it is not drawn
generateEmptyState({ parent: "wrapper", title: "No hosts yet", message: "Install the agent.", action: { text: "Add host", onclick: add } });
generateLoading({ parent: "wrapper" });                                    // spinner + text, a live region
generateStat({ parent: "wrapper", label: "CPU", value: "91 %", tone: "bad", note: "of 4 cores" });   // tone: "ok" | "warn" | "bad" (colour + a word for screen readers)
await copyToClipboard(token);                                              // and says "Copied" in a toast
formatBytes(1536); formatNumber(1234567.891); formatDuration(7500000); formatRelativeTime(date); formatDate(date, { time: true });   // Intl, in the current language
```

## Console parts: window, eyebrow, kicker, tag, status line

The look of the product pages (dark "console" pages with mono labels), for any application. Each part is plain HTML with
`athena-*` classes, so a page without JavaScript can use it; the generators in `athena-ui-js/components` build the same markup.
They are **only in the components entry** (the main entry has no room left). Colours come from the theme tokens (tones 1 to 8 for
dots and tags); the mono font is `--athena-font-mono` (unset: the system's mono font). All text is inserted as text.

```js
import { generateWindow, generateEyebrow, generateKicker, generateTag, generateStatusLine, generateChecklist } from "athena-ui-js/components";

const win = generateWindow({ parent: "wrapper", title: "zones/example.org", note: "preview", content: table, foot: "3 records" });   // a group named by its title (or label); with neither, a plain frame without a role; dots: false hides the three dots
generateEyebrow({ parent: "hero", text: "v2.18 · MIT · no dependencies", tone: 3 });   // a mono pill with a dot (default: the success colour)
generateKicker({ parent: "section", text: "Components" });                            // the mono, upper-case label above a section title
generateTag({ parent: card, text: "core", accent: true });                            // or tone: 1..8 (a tone replaces accent: with both, accent is ignored)
const status = generateStatusLine({ parent: "footer", text: "All systems normal", live: true });   // status: "ok" | "warning" | "error" | "neutral"
status.setStatus("warning"); status.setText("One server is slow");
generateChecklist({ parent: "hero", items: ["MIT licence", "No dependencies"], label: "Facts" });   // mono facts, each after a tick
```

Without JavaScript:

```html
<section class="athena-backdrop">                         <!-- a faint grid and a glow in the accent colour (--athena-backdrop-grid, --athena-backdrop-glow) -->
  <p class="athena-eyebrow athena-dot-tone-3">v2.18 · MIT</p>
  <h1>Build <span class="athena-hl">calm</span> interfaces</h1>   <!-- a headline word as a gradient of the accent; plain colour in forced colours -->
  <div class="athena-window" role="group" aria-labelledby="w1">
    <div class="athena-window-bar has-dots"><span class="athena-window-title" id="w1">app.js</span><span class="athena-window-note">example</span></div>
    <div class="athena-window-body">…</div>
    <div class="athena-window-foot"><span>3 items</span><span>ok</span></div>
  </div>
  <p class="athena-status-line is-ok">All systems normal</p>
</section>
```

The text of every part keeps 4.5:1 in the default, `athena` and `contrast` themes, light and dark (a browser test measures it). The
state of a status line, a tag tone and a dot repeat what the text says; the colour alone never carries the meaning. A board column
takes a `tone` too (see [the board](widgets-and-board.md#board-columns-of-cards-that-are-moved)).

## JSON tree

`generateJsonTree(value, { parent, class, open = 2, term = "", maxDepth, maxChildren, maxText })` shows an object or an array as a
collapsible tree of native `<details>` / `<summary>` (keyboard and screen readers work without script). Types are told apart
by shape as well as colour: strings stand in quotes, `null` is italic, and the colours come from the editor tokens. Every key
and value is inserted as text, never markup. Each value has "copy value" and "copy path" buttons (`req.id`, `items[2].name`,
`headers["x-request-id"]`); a truncated string is copied in full. The handle has `expandAll()`, `collapseAll()` and
`update(value, options)`.

```js
import { generateJsonTree, parseJson } from "athena-ui-js/json-tree";
const tree = generateJsonTree(parseJson('{"req":{"id":"7"}}'), { parent: "wrapper" });
tree.expandAll();
```

The limits are exported as `MAX_DEPTH` (12), `MAX_CHILDREN` (200), `MAX_TEXT` (1000) and `MAX_NODES` (5000). These are **hard caps**: `maxDepth` cannot exceed `MAX_DEPTH`, `open` cannot exceed `maxDepth`, `maxChildren` and `maxText` cannot exceed their `MAX_*` values, and the total number of value nodes cannot exceed `maxNodes` (itself capped at `MAX_NODES`). A larger option is silently clamped; beyond a limit a note takes the place of the entries or the rest of the text, so a hostile or huge message cannot make the page heavy. `update(value, options)` keeps the original limits; only options passed to it override them, and those overrides are clamped too. With
`term`, matching text inside string values is wrapped in `<mark class="athena-jt-hit">` (case-insensitive, at most 200 marks, a needle of at most 100 characters; numbers, booleans and null are never marked). A string
kept the same text content, also when truncated by `maxText`). `findTerm(text, term)` and `markedText(text, term)` are exported for
applications that build their own rows. `parseJson(text)`
takes an object or an array, also with spaces around it, and returns `null` for anything else. `pathOf(parts)` and
`valueText(value)` are exported too, for consumers that build their own rows.
