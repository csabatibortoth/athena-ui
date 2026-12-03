# Forms and inputs

Part of the [Athena UI guide](../../README.md#guide). Current version: see the [README](../../README.md).

## Forms

```js
const form = generateForm({
    parent: "wrapper",
    submitText: "Save",
    fields: [
        { name: "name", label: "Name", required: true, minLength: 2, help: "At least 2 characters" },
        { name: "email", label: "Email", type: "email", required: true },
        { name: "password", label: "Password", type: "password", required: true },
        { name: "password2", label: "Repeat", type: "password", match: "password" },
        { name: "country", label: "Country", type: "select", placeholder: "Choose...", options: ["Hungary", "Italy"] },
        { name: "plan", type: "radio", label: "Plan", options: ["Free", "Pro"], value: "Free" },
        { name: "news", type: "switch", label: "Newsletter" }
    ],
    onSubmit: async values => { await save(values); }   // called when every field is valid
});
```

Field types: `text`, `password`, `email`, `number`, `date`, `datetime-local`, `time`, `month`, `week`, `url`, `tel`,
`search`, `color`, `range`, `file`, `hidden`, `textarea`, `select` (`multiple`), `checkbox`, `switch`, `radio`,
`checkboxes`, `autocomplete`, `multiselect`, `daterange` (value `{ from, to }`), `richtext` and `wysiwyg` (value: safe HTML).
The date, time and color types use the native pickers of the browser.

Rules (`required`, `email`, `minLength`, `maxLength`, `pattern`, `min`, `max`, `match`, `validate(value, values)`) can be
given on the field or in `rules`. A field is validated when it loses focus, then on every change. A rejected
`onSubmit` promise is shown as form message and the submit button shows a spinner while it runs.

A field can have `label: values => text` (the caption follows the other fields, and exists even when the function answers nothing at first). With `nested: true` a field called `soa.host` is
`values.soa.host`, and `setValues({ soa: { host: "ns1" } })` fills it (so does `setValues({ "soa.host": "ns1" })`).

The returned form has `getValues()`, `setValues()`, `setErrors({ name: "Taken" })` (server side errors),
`validate()`, `reset()`, `setMessage(text)`, `fields` and `submitButton`. `generateField(options)` builds a single field.

`generateButton({ text, variant, loading, disabled, onclick })` has the variants `primary`, `secondary`, `danger` and
`link`, and returns `{ element, setLoading, setDisabled, setText }`.

## Inputs

```js
generateAutocomplete({ parent: "wrapper", label: "Country", options: ["Hungary", "Italy"] });
generateAutocomplete({ parent: "wrapper", options: async query => fetchSuggestions(query), minChars: 2 });   // remote data
generateMultiSelect({ parent: "wrapper", options: [{ value: "h", text: "Hungary" }], value: ["h"] });         // getValue(): array
```

`generateAutocomplete` / `generateMultiSelect` take `minChars`, `strict`, `onSelect` and `onChange`.
With `allowFreeText: true`, Enter accepts the typed text instead of a suggestion (no suggestion is
pre-highlighted, so typing a name that matches one no longer traps Enter); `onEnter(text)` is called
with that text, and `getValue()` returns it. Arrow keys still choose a highlighted suggestion, and
the suggestion list is an absolutely positioned overlay, so opening or closing it never moves the
content below the field.

```js
generateFileUpload({ parent: "wrapper", accept: ".png,.pdf", maxSize: 2 * 1024 * 1024, url: "/upload",
    onProgress: (file, percent) => {}, onComplete: (file, response) => {}, onError: (file, error) => {} });
generateStepper({ parent: "wrapper", onFinish: () => {}, steps: [
    { title: "Account", content: () => buildStep1(), validate: () => valid || "Fix the errors" },
    { title: "Done", content: "Finished" }
] });
```

```js
generateDateRange({ parent: "wrapper", label: "Stay", from: "2026-06-01", min: "2026-01-01", onChange: ({ from, to }) => {} });
const editor = generateRichText({ parent: "wrapper", label: "Description", placeholder: "Write...", value: "<p>Hello</p>",
    toolbar: ["bold", "italic", "|", "ul", "ol", "link"], onChange: html => {} });
editor.getValue();   // safe HTML, "" when empty
```

The date range uses the native date pickers; the end picker starts at the chosen start date and a reversed range typed by
hand is reported. The rich text editor produces a restricted set of HTML (paragraphs, headings, bold / italic / underline /
strike, lists, quotes, code, links). Everything else (scripts, styles, iframes, images, event attributes, `javascript:` and
`data:` links) is removed when the content is set, pasted, dropped and read; links get `rel="noopener noreferrer"`. This
is a layer of defense in the browser, not a guarantee for what you store: see [Sanitizing HTML](#sanitizing-html). Toolbar buttons: `bold`, `italic`, `underline`, `strike`, `h2`, `h3`,
`quote`, `ul`, `ol`, `link`, `unlink`, `clear`, `undo`, `redo`. The editor is built on `contenteditable` and
`document.execCommand`, which every browser still supports; sanitize on the server as well, as with any HTML you accept.

#### Sanitizing HTML

The sanitizer (`sanitizeHtml`, `isSafeUrl`) is an allow-list that rebuilds the markup: the input is parsed in an inert
document, only the listed elements are copied (`p`, `br`, `strong`, `em`, `u`, `s`, lists, headings `h1` to `h4`,
`blockquote`, `code`, `pre`, `a`, `hr`, `sub`, `sup`), every attribute is dropped except a checked `href`, and scripts,
styles, frames, SVG, MathML, forms and the like are removed with their content. A link may point to `http(s):`, `mailto:`,
`tel:`, `#...` or a path (`/path`, `./a`, `../a`); a path that a browser would read as another site (`//host`, and `/\host`,
because browsers treat a backslash in an http(s) URL as a slash) is refused.

**Treat it as defense in depth.** It runs in the page of the person who is typing, which an attacker controls: a request that
bypasses the page, or a stored value from another source, was never sanitized. So **sanitize again on the server before you
store or render content that came from users**, with a maintained server-side sanitizer, and keep a Content-Security-Policy
without `'unsafe-inline'` (Athena UI needs none). The sanitizer relies on the parser of the browser it runs in.
`htmlToText` returns text only. The regression tests (`tests/browser`) feed it malformed markup, SVG and MathML, DOM-clobbering
names and dangerous URL schemes.

```js
generateDropZone({ parent: "wrapper", accept: "image/*", maxSize: 2 * 1024 * 1024, maxFiles: 3,
    onDrop: files => {}, onReject: rejected => rejected.forEach(({ file, reason }) => {}) });
const wysiwyg = generateWysiwyg({ parent: "wrapper", label: "Body", value: "<p>Hello</p>" });   // rich text + HTML source view
```

`generateDropZone` is a bare drag-and-drop area (also reachable with Enter / Space and the file dialog). Dropped files are
checked against `accept`, `maxSize` and `maxFiles`; valid ones go to `onDrop`, the others to `onReject` with a reason. It
reads and sends nothing, and `setDisabled(true)` turns it off. `generateWysiwyg` is the rich text editor plus a `source`
toolbar button that shows the sanitized HTML; what is typed there is sanitized again when you switch back.

Files are sent as a multipart POST (`fieldName`, `headers` are configurable). Without `url` the files are only collected,
read them with `getFiles()`.

## Date and time range

```js
const range = generateDateTimeRange({ parent: "wrapper", label: "Time", preset: "24h", onChange: ({ from, to, preset }) => reload() });
range.getRange();     // { from: Date, to: Date }. A preset ("15m", "1h", "24h", "7d", "30d") is measured from NOW when this is called
range.getValue();     // { from: "2026-11-19T08:00", to: "...", preset: "24h" }, the values of the inputs
```

Two `datetime-local` inputs and a list of presets (your own with `presets: [{ id, label, minutes }]`). Typing in an input makes it a custom range.
`toLocalInput(date)` and `fromLocalInput(value)` convert between a Date and the value of such an input.
