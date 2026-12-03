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
