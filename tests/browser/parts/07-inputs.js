// Browser tests: inputs. Loaded by ../suite.js, run by `npm run test:browser`.
import { test, assert, equal, tick, key, type, $1, $$, A } from "../harness.js";

/* ------------------INPUTS------------------- */

test("a form reports one change per action of an autocomplete or multiselect: a keystroke, a choice, a removed chip", async () => {
    const changes = [];
    const form = A.generateForm({
        parent: "wrapper",
        fields: [{ name: "city", type: "autocomplete", label: "City", options: ["Hungary", "Hungary2", "Italy"], onChange: value => changes.push(["city", value]) },
            { name: "tags", type: "multiselect", label: "Tags", options: ["a", "b"], onChange: value => changes.push(["tags", [...value]]) }],
        onChange: (values, field) => changes.push(["form", field.name])
    });
    const city = form.fields.city.element.querySelector("input");
    type(city, "h");
    equal(changes.filter(c => c[0] === "city").length, 1, "one keystroke, one report of the field: " + JSON.stringify(changes));
    equal(changes.filter(c => c[0] === "form").length, 1, "and one of the form");
    type(city, "hu");
    equal(changes.filter(c => c[0] === "city").length, 2);
    await tick();
    key(city, "ArrowDown");
    key(city, "Enter");
    equal(changes.filter(c => c[0] === "city").length, 3, "choosing from the list is one more");
    equal(changes.filter(c => c[0] === "city").at(-1)[1], "Hungary2");
    // a multiselect: typing is a search, not a change of the value
    const tags = form.fields.tags.element.querySelector("input");
    const before = changes.length;
    type(tags, "a");
    await tick();
    equal(changes.length, before, "typing in a multiselect changes nothing");
    key(tags, "ArrowDown");
    key(tags, "Enter");
    equal(changes.filter(c => c[0] === "tags").length, 1, "choosing a tag is one report");
    // the validation still follows the typing: a required autocomplete that is emptied shows its message once it was touched
    const strict = A.generateForm({ parent: "wrapper", fields: [{ name: "x", type: "autocomplete", label: "X", options: ["One"], required: true }], onSubmit: () => {} });
    const x = strict.fields.x.element.querySelector("input");
    x.dispatchEvent(new Event("blur", { bubbles: true }));
    equal(strict.fields.x.element.querySelector(".field-error").textContent.length > 0, true, "required, left empty: an error");
    type(x, "One");
    equal(strict.fields.x.element.querySelector(".field-error").textContent, "", "typing a value takes the error away");
});

test("autocomplete: filter, keyboard, async source ignores stale answers", async () => {
    const autocomplete = A.generateAutocomplete({ parent: "wrapper", options: ["Hungary", "Hungary2", "Italy"] });
    type(autocomplete.input, "hun");
    await tick();
    equal($$("[role=option]", autocomplete.element).length, 2);
    key(autocomplete.input, "ArrowDown");
    key(autocomplete.input, "Enter");
    equal(autocomplete.getValue(), "Hungary2");
    const remote = A.generateAutocomplete({ parent: "wrapper", options: async query => { await tick(5); return [`${query}!`]; } });
    type(remote.input, "ab");
    type(remote.input, "abc");
    await tick(40);
    equal($$("[role=option]", remote.element).length, 1);
    equal($1("[role=option]", remote.element).textContent, "abc!");
});

test("autocomplete: allowFreeText keeps Enter for the typed text and never shifts the layout", async () => {
    const entered = [];
    const auto = A.generateAutocomplete({
        parent: "wrapper", options: ["Hungary", "Hungary2", "Italy"],
        allowFreeText: true, onEnter: text => entered.push(text)
    });
    const button = document.createElement("button");
    button.id = "below-combo";
    button.textContent = "Below";
    button.addEventListener("click", () => entered.push("clicked"));
    auto.element.after(button);
    const before = button.getBoundingClientRect().top;
    type(auto.input, "hun");
    await tick();
    assert($1("[role=option]", auto.element), "the list is open");
    equal(auto.input.getAttribute("aria-activedescendant"), null, "no option is pre-highlighted with free text");
    equal(button.getBoundingClientRect().top, before, "the overlay does not move the content below");
    key(auto.input, "Enter", { isComposing: true });
    equal(entered.length, 0, "Enter during IME composition is ignored");
    assert(!$1(".combobox-list", auto.element).hidden, "the list stays open during composition");
    key(auto.input, "Enter");
    equal(entered.join(","), "hun", "Enter reports the typed text");
    equal(auto.getValue(), "hun", "the typed text is the value");
    assert($1(".combobox-list", auto.element).hidden, "the list closes on Enter");
    type(auto.input, "hun");
    await tick();
    key(auto.input, "ArrowDown");
    key(auto.input, "Enter");
    equal(auto.getValue(), "Hungary", "ArrowDown then Enter still chooses a suggestion");
    type(auto.input, "ita");
    await tick();
    auto.input.dispatchEvent(new Event("blur"));
    assert($1(".combobox-list", auto.element).hidden, "the list closes on blur");
    button.click();
    assert(entered.includes("clicked"), "a button below the field is still clickable");
    button.remove();
});

test("multi select: choose, chips, backspace", async () => {
    const select = A.generateMultiSelect({ parent: "wrapper", options: [{ value: "h", text: "Hungary" }, { value: "i", text: "Italy" }] });
    select.input.focus();
    select.input.dispatchEvent(new Event("focus"));   // a headless window does not always have the focus, so the event may not come by itself
    await tick();
    for (const option of $$("[role=option]", select.element)) option.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    equal(JSON.stringify(select.getValue()), '["h","i"]');
    equal($$(".chip", select.element).length, 2);
    key(select.input, "Backspace");
    equal(JSON.stringify(select.getValue()), '["h"]');
});

test("stepper: validation blocks, advances, finishes", async () => {
    let finished = false;
    let allow = false;
    const stepper = A.generateStepper({ parent: "wrapper", steps: [{ title: "1", content: "one", validate: () => allow || "Blocked" }, { title: "2", content: "two" }], onFinish: () => { finished = true; } });
    await stepper.next();
    assert(stepper.getCurrent() === 0 && $1(".stepper .field-error").textContent === "Blocked");
    allow = true;
    await stepper.next();
    assert(stepper.getCurrent() === 1 && $1(".stepper-panel:not([hidden])").textContent === "two");
    await stepper.next();
    assert(finished, "not finished");
});

test("file upload: accepts only valid files", () => {
    const upload = A.generateFileUpload({ parent: "wrapper", accept: ".txt", maxSize: 10 });
    upload.add([new File(["hello"], "a.txt", { type: "text/plain" }), new File(["x".repeat(50)], "big.txt", { type: "text/plain" }), new File(["x"], "img.png", { type: "image/png" })]);
    equal(upload.getFiles().length, 1);
    assert($1(".field-error", upload.element).textContent.includes("big.txt"), "size error");
});

test("drop zone: validates dropped files and reports the rest", () => {
    const dropped = [];
    const rejected = [];
    const zone = A.generateDropZone({ parent: "wrapper", accept: ".txt", maxSize: 10, maxFiles: 1, onDrop: files => dropped.push(...files), onReject: items => rejected.push(...items) });
    const data = new DataTransfer();
    for (const file of [new File(["a"], "a.txt"), new File(["b"], "b.txt"), new File(["x"], "c.png"), new File(["x".repeat(50)], "big.txt")]) data.items.add(file);
    zone.element.dispatchEvent(new DragEvent("dragenter", { dataTransfer: data, bubbles: true, cancelable: true }));
    assert(zone.element.classList.contains("dropzone-over"), "over state");
    zone.element.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
    assert(!zone.element.classList.contains("dropzone-over"), "over state cleared");
    equal(dropped.map(file => file.name).join(), "a.txt");
    equal(rejected.length, 3);
    zone.setDisabled(true);
    zone.element.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
    equal(dropped.length, 1, "disabled zone ignores drops");
});

test("wysiwyg: source view round trips and sanitizes", () => {
    const editor = A.generateWysiwyg({ parent: "wrapper", label: "Body", value: "<p>Hi <b>there</b></p>" });
    const toggle = $1(".rt-source", editor.element);
    assert(toggle, "source button");
    toggle.click();
    const source = $1(".rt-source-view", editor.element);
    assert(!source.hidden && editor.editor.hidden, "source open");
    assert(source.value.includes("there") && source.value.startsWith("<p>"), "source shows the HTML");
    source.value = '<p>ok</p><script>alert(1)</script><img src=x onerror=alert(1)>';
    toggle.click();
    equal(editor.getValue(), "<p>ok</p>");
    assert(source.hidden && !editor.editor.hidden, "source closed");
    const form = A.generateForm({ parent: "wrapper", fields: [{ name: "body", type: "wysiwyg" }], onSubmit: () => {} });
    assert($1(".rt-source", form.element), "wysiwyg form field has the source button");
});

test("date range: end picker follows the start, reversed range is reported", async () => {
    const range = A.generateDateRange({ parent: "wrapper", label: "Period", from: "2026-02-01", max: "2026-12-31" });
    const [from, to] = range.inputs;
    equal(to.min, "2026-02-01");
    equal(from.max, "2026-12-31");
    to.value = "2026-01-15";
    to.dispatchEvent(new Event("change", { bubbles: true }));
    assert($1(".field-error", range.element.parentElement).textContent.includes("must not be before"), "reversed range not reported");
    to.value = "2026-03-01";
    to.dispatchEvent(new Event("change", { bubbles: true }));
    equal($1(".field-error", range.element.parentElement).textContent, "");
    equal(JSON.stringify(range.getValue()), '{"from":"2026-02-01","to":"2026-03-01"}');
});
