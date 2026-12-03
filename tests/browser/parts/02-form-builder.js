// Browser tests: form builder. Loaded by ../suite.js, run by `npm run test:browser`.
import { test, assert, equal, tick, type, $1, A, submitted } from "../harness.js";

/* ------------------FORM BUILDER------------------- */

test("form: validation blocks the submit and focuses the first invalid field", async () => {
    const calls = [];
    const form = A.generateForm({ parent: "wrapper", fields: [{ name: "name", label: "Name", required: true, minLength: 2 }], onSubmit: v => calls.push(v) });
    form.element.requestSubmit();
    await tick();
    equal(calls.length, 0);
    assert($1(".field-error", form.fields.name.element).textContent.includes("required"));
    equal(document.activeElement, $1("input", form.fields.name.element));
    equal($1("input", form.fields.name.element).getAttribute("aria-invalid"), "true");
});

test("form: every field type reads and writes its value", async () => {
    const calls = [];
    const form = A.generateForm({
        parent: "wrapper",
        fields: [
            { name: "name", required: true }, { name: "pw", type: "password", required: true },
            { name: "pw2", type: "password", match: "pw" }, { name: "age", type: "number", min: 18 },
            { name: "bio", type: "textarea" }, { name: "c", type: "select", options: ["a", "b"], placeholder: "pick", required: true },
            { name: "plan", type: "radio", options: ["x", "y"], value: "x" }, { name: "tags", type: "checkboxes", options: ["t1", "t2"] },
            { name: "on", type: "switch", value: true }, { name: "terms", type: "checkbox", required: true },
            { name: "multi", type: "multiselect", options: ["m1", "m2"] }, { name: "auto", type: "autocomplete", options: ["Alpha", "Beta"] },
            { name: "period", type: "daterange" }, { name: "notes", type: "richtext" }
        ],
        onSubmit: v => calls.push(v)
    });
    form.setValues({ name: "Al", pw: "secret", pw2: "different", age: 20, c: "b", terms: true });
    form.element.requestSubmit();
    await tick();
    assert(calls.length === 0 && $1(".field-error", form.fields.pw2.element).textContent.includes("do not match"), "match rule");
    form.setValues({ pw2: "secret", tags: ["t2"], multi: ["m1"], auto: "Beta", period: { from: "2026-01-01", to: "2026-01-31" }, notes: "<p>Hello <b>there</b></p>" });
    form.element.requestSubmit();
    await tick(20);
    const v = calls[0];
    assert(v, "not submitted");
    assert(v.name === "Al" && v.age === 20 && v.c === "b" && v.plan === "x" && v.on === true && v.terms === true, "basic values");
    equal(JSON.stringify(v.tags), '["t2"]');
    equal(JSON.stringify(v.multi), '["m1"]');
    equal(v.auto, "Beta");
    equal(JSON.stringify(v.period), '{"from":"2026-01-01","to":"2026-01-31"}');
    equal(v.notes, "<p>Hello <strong>there</strong></p>");
});

test("form: a rejected onSubmit shows a message and releases the button", async () => {
    const form = A.generateForm({ parent: "wrapper", fields: [{ name: "a" }], onSubmit: async () => { throw new Error("Server said no"); } });
    form.element.requestSubmit();
    await tick(20);
    equal($1(".form-message", form.element).textContent, "Server said no");
    assert(!form.submitButton.element.disabled, "button stuck");
    form.setErrors({ a: "Taken" });
    equal($1(".field-error", form.fields.a.element).textContent, "Taken");
});

test("form: daterange and richtext fields validate", async () => {
    const form = A.generateForm({ parent: "wrapper", fields: [{ name: "period", type: "daterange", required: true }, { name: "notes", type: "richtext", required: true }], onSubmit: () => {} });
    form.setValues({ period: { from: "2026-01-01", to: "" } });
    const errors = form.validate();
    assert(errors.period?.includes("required"), "half a range counts as empty");
    assert(errors.notes?.includes("required"), "empty rich text is required");
    form.setValues({ period: { from: "2026-02-01", to: "2026-01-01" } });
    assert(form.validate().period?.includes("must not be before"), "reversed range");
});

test("button: loading blocks clicks", () => {
    let clicks = 0;
    const button = A.generateButton({ parent: "wrapper", text: "Go", onclick: () => clicks++ });
    button.element.click();
    button.setLoading(true);
    button.element.click();
    button.setLoading(false);
    button.element.click();
    equal(clicks, 2);
    assert(!$1(".spinner", button.element), "spinner left behind");
});
