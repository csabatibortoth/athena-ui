// Browser tests: api. Loaded by ../suite.js, run by `npm run test:browser`.
import { test, assert, equal, A } from "../harness.js";

/* ------------------API------------------- */

test("importing the ES module has no side effects: nothing on globalThis", () => {
    for (const name of ["generateTable", "generateChart", "showDialog", "HTMLControlGenerator", "AthenaUI", "Cookies", "el"]) {
        assert(!(name in globalThis), `${name} was put on globalThis`);
    }
});

test("every entry point loads and exports what it says", async () => {
    const expected = {
        table: "generateTable", chart: "generateChart", dialog: "showFormDialog", menu: "generateMenu", navigation: "generateDropdown", forms: "generateSignInForm",
        widgets: "createWidgetGrid", board: "createBoard", code: "createCodeEditor", feedback: "showToast", components: "generatePageHeader", inputs: "generateDateTimeRange", router: "createRouter", session: "createAuthState", theme: "createThemeManager",
        app: "createApp", i18n: "translate", format: "formatDuration", validation: "validateValue", sanitize: "sanitizeHtml", csv: "toCsv", dom: "createSafeBuilder", controls: "HTMLControlGenerator"
    };
    for (const [entry, name] of Object.entries(expected)) {
        const module = await import(`../../../src/${entry}.js`);
        assert(typeof module[name] === "function", `${entry}.js does not export ${name}`);
        assert(module[name] === A[name], `${entry}.js and athena-ui.js export different ${name}`);
    }
    assert(typeof (await import("../../../src/session.js")).Cookies?.get === "function", "session.js exports Cookies");
    const app = await import("../../../src/app.js");
    equal(Object.keys(app).sort().join(), "config,createApp,init,loadScript,setTheme", "the app entry holds only the start of a page");
    assert(app.init === A.init && app.setTheme === A.setTheme, "and the root file re-exports the same functions");
});

test("every public function is exported and global (classic build)", async () => {
    await import("../../../src/classic.js");
    const names = ["generateForm", "generateButton", "generateField", "showToast", "confirmDialog", "generateTabs", "createRouter",
        "generateAutocomplete", "generateMultiSelect", "generateFileUpload", "generateStepper", "generateDateRange", "generateRichText",
        "createRichText", "generateWysiwyg", "createWysiwyg", "generateDropZone", "createDropZone", "sanitizeHtml", "setSession", "translate", "toCsv", "setTheme", "generateChangePasswordForm", "generateTable", "generateChart", "HTMLElementGenerator", "HTMLControlGenerator", "registerHungarianInputControls"];
    for (const name of names) assert(typeof A[name] === "function" && typeof globalThis[name] === "function", `${name} missing`);
});

test("a parent that was given but is not found: warned once, the component still appears (ATH-72)", () => {
    const warnings = [];
    const real = console.warn;
    console.warn = (...args) => warnings.push(args.join(" "));
    const made = [];
    try {
        made.push(A.generateTable({ parent: "no-such-parent-x", columns: [{ key: "a" }], rows: [{ a: 1 }] }));
        made.push(A.generateTable({ parent: "no-such-parent-x", columns: [{ key: "a" }], rows: [{ a: 2 }] }));
        equal(warnings.length, 1, "one warning for the same parent");
        assert(warnings[0].includes('"no-such-parent-x"') && warnings[0].includes("generateTable") && warnings[0].includes("document.body"), warnings[0]);
        const host = A.el("div", { attrs: { id: "real-parent-x" } });
        document.body.append(host);
        made.push(A.generateTable({ parent: "real-parent-x", columns: [{ key: "a" }], rows: [{ a: 3 }] }));
        equal(warnings.length, 1, "a parent that is there: no warning");
        made.push(A.generateChart({ type: "bar", labels: ["a"], series: [{ data: [1] }] }));
        equal(warnings.length, 1, "no parent given: no warning");
        equal(A.resolveParent(null), document.body);
        host.remove();
    } finally {
        console.warn = real;
        for (const item of made) (item?.element ?? item)?.remove?.();
        document.querySelectorAll("body > .athena-table-wrapper, body > svg.athena-chart").forEach(node => node.remove());
    }
});

test("the old misspelled generateContaninerForElements still works next to generateContainerForElements (ATH-76)", () => {
    const host = A.el("div", { attrs: { id: "legacy-host-x" } });
    document.body.append(host);
    try {
        A.generateContainerForElements({ parent: "legacy-host-x", id: "box-new-x", text: "" });
        A.generateContaninerForElements({ parent: "legacy-host-x", id: "box-old-x", text: "" });
        equal([...host.children].map(node => `${node.localName}#${node.id}`).join(","), "div#box-new-x,div#box-old-x");
    } finally {
        host.remove();
    }
});
