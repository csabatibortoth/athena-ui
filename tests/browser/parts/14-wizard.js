// Browser tests: the wizard (athena-ui-js/wizard, ATH-86). Loaded by ../suite.js. It is not in the main entry, so this part imports it itself.
import { test, assert, equal, tick, type, escape, $1, $$, waitUntil } from "../harness.js";

const W = await import("../../../src/wizard.js");

const make = (extra = {}) => W.generateWizard({
    parent: "wrapper",
    steps: [
        { id: "a", title: "Server", fields: [{ name: "host", label: "Host", required: true }, { name: "role", label: "Role", type: "select", options: [{ value: "web", text: "Web server" }, { value: "db", text: "Database" }], value: "web" }] },
        { id: "b", title: "Mail", skippable: true, fields: [{ name: "mail", label: "Mail", type: "email", required: true }] },
        { id: "c", title: "TLS", show: values => values.role === "web", fields: [{ name: "pass", label: "Key", type: "password" }] }
    ],
    ...extra
});
const panel = wizard => $$(".athena-wizard-panel", wizard.element).find(node => !node.hidden);
const submit = wizard => $1("[type=submit]", panel(wizard));
const names = wizard => $$(".athena-wizard-name", wizard.element).map(node => node.textContent).join();
const host = wizard => $1("input[name=host]", wizard.element);

test("wizard: a step is validated before the next; going back keeps the answers; the list tells the state", async () => {
    const wizard = make();
    equal(wizard.current, "a");
    assert($1(".athena-wizard-step button[aria-current=step]", wizard.element), "the current step is marked");
    equal($$(".athena-wizard-step button:disabled", wizard.element).length, 2, "later steps are closed");
    assert($1(".form-actions button", panel(wizard)).hidden, "no Back on the first step");
    submit(wizard).click();
    await tick();
    equal(wizard.current, "a", "stays while a required field is empty");
    equal(wizard.goTo("c"), false);
    type(host(wizard), "web-01");
    submit(wizard).click();
    await tick();
    equal(wizard.current, "b");
    equal(document.activeElement, $1("h2", panel(wizard)), "the focus is on the title of the new step");
    equal($1(".athena-wizard-position", panel(wizard)).textContent, "Step 2 of 3");
    assert($1(".athena-wizard-step.is-completed", wizard.element).textContent.includes("completed"), "told in words too");
    wizard.back();
    equal(wizard.current, "a");
    equal(host(wizard).value, "web-01");
    wizard.destroy();
});

test("wizard: skip, a conditional step, the review (password hidden) and finish with only what counts", async () => {
    let finished = null;
    const wizard = make({ summary: true, onFinish: values => { finished = values; } });
    type(host(wizard), "web-01");
    submit(wizard).click();
    await tick();
    type($1("input[name=mail]", wizard.element), "not an address");
    $1(".athena-wizard-skip", panel(wizard)).click();
    equal(wizard.current, "c");
    type($1("input[name=pass]", wizard.element), "s3cret");
    submit(wizard).click();
    await tick();
    equal(wizard.current, "summary");
    const text = panel(wizard).textContent;
    assert(text.includes("Web server") && text.includes("••••••") && text.includes("skipped"), text);
    assert(!text.includes("s3cret") && !text.includes("not an address"), "no password, nothing of a skipped step");
    equal(submit(wizard).textContent, "Finish");
    submit(wizard).click();
    await tick();
    equal(JSON.stringify(finished), JSON.stringify({ host: "web-01", role: "web", pass: "s3cret" }));
    $1('[aria-label="Change: Server"]', panel(wizard)).click();
    equal(wizard.current, "a");
    wizard.setValues({ role: "db" });
    equal(names(wizard), "Server,Mail,Review", "the TLS step is gone for a database");
    wizard.destroy();
});

test("wizard: beforeNext keeps the step with its error; finish checks an earlier step that was emptied", async () => {
    let allow = false;
    let finished = 0;
    const wizard = W.generateWizard({
        parent: "wrapper",
        steps: [
            { id: "a", title: "One", fields: [{ name: "host", label: "Host", required: true }], beforeNext: async () => { if (!allow) throw Object.assign(new Error("no"), { details: { host: "Taken" } }); } },
            { id: "b", title: "Two", content: values => `Host: ${values.host}` }
        ],
        onFinish: () => { finished++; }
    });
    type(host(wizard), "web-01");
    submit(wizard).click();
    await waitUntil(() => $1(".field-error", wizard.element).textContent === "Taken", "the error is at the field");
    equal(wizard.current, "a");
    allow = true;
    submit(wizard).click();
    await waitUntil(() => wizard.current === "b", "goes on");
    assert(panel(wizard).textContent.includes("Host: web-01"), "content from the values");
    wizard.setValues({ host: "" });
    submit(wizard).click();
    await waitUntil(() => wizard.current === "a", "back to the invalid step");
    equal(finished, 0);
    equal(document.activeElement, host(wizard), "the wrong field has the focus");
    wizard.destroy();
});

test("wizard: hostile text stays text; narrow: numbers only, no overflow, names kept for screen readers", () => {
    const holder = document.createElement("div");
    holder.style.width = "300px";
    $1("#wrapper").append(holder);
    const wizard = W.generateWizard({ parent: holder, steps: [1, 2, 3, 4, 5].map(n => ({ title: n === 1 ? "<img src=x onerror=alert(1)>" : `A rather long step title ${n}` })) });
    equal($$("img", wizard.element).length, 0);
    assert(wizard.element.scrollWidth <= wizard.element.clientWidth + 1, "nothing runs out sideways");
    assert($1(".athena-wizard-name", wizard.element).getBoundingClientRect().width <= 1, "the name is not drawn");
    assert($1(".athena-wizard-step button", wizard.element).getBoundingClientRect().height >= 44, "44 px");
    holder.remove();
});

test("wizard dialog: resolves with the values; leaving after typing asks first", async () => {
    const options = { title: "Add", steps: [{ title: "One", fields: [{ name: "host", label: "Host" }] }] };
    const first = W.showWizardDialog(options);
    type($1("input[name=host]", first.element), "web-01");
    escape(first.element);
    await waitUntil(() => $$("dialog[open]").length === 2, "a confirmation");
    const ask = $$("dialog[open]").at(-1);
    $$("button", ask).find(button => button.textContent === "Keep editing").click();
    await waitUntil(() => $$("dialog[open]").length === 1, "still open");
    $1("[type=submit]", first.element).click();
    equal((await first).host, "web-01");
    const second = W.showWizardDialog(options);
    escape(second.element);
    equal(await second, null, "nothing typed: it just closes");
});

test("wizard: Skip on the last step finishes without it; when that fails, what is typed afterwards still counts", async () => {
    const got = [];
    let fail = true;
    let checked = 0;
    const wizard = W.generateWizard({
        parent: "wrapper",
        steps: [
            { id: "a", title: "One", fields: [{ name: "a", label: "A" }] },
            { id: "b", title: "Mail", skippable: true, fields: [{ name: "mail", label: "Mail", type: "email", required: true }], beforeNext: () => { checked++; } }
        ],
        onFinish: values => {
            got.push(values);
            if (fail) throw new Error("server down");
        }
    });
    submit(wizard).click();
    await tick();
    $1(".athena-wizard-skip", panel(wizard)).click();       // the required field is empty: it is skipped all the same
    await waitUntil(() => panel(wizard).textContent.includes("server down"), "the error is shown");
    equal(JSON.stringify(got[0]), JSON.stringify({ a: "" }));
    fail = false;
    type($1("input[name=mail]", wizard.element), "ops@example.com");
    submit(wizard).click();
    await waitUntil(() => got.length === 2, "finished");
    equal(got[1].mail, "ops@example.com", "Finish counts the step as answered");
    equal(checked, 1, "and runs its beforeNext");
    wizard.destroy();
});

test("wizard dialog: it can not be left while it is finishing", async () => {
    let release;
    const dialog = W.showWizardDialog({ title: "Add", steps: [{ title: "One", fields: [{ name: "host", label: "Host" }] }], onFinish: () => new Promise(resolve => { release = resolve; }) });
    $1("[type=submit]", dialog.element).click();
    await waitUntil(() => release, "finishing");
    escape(dialog.element);
    $1(".dialog-close", dialog.element).click();
    await tick();
    assert(dialog.element.open, "still open");
    release();
    assert((await dialog) !== null, "answers with the values");
});
