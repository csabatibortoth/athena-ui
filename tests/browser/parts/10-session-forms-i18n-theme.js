// Browser tests: session, forms, i18n, theme. Loaded by ../suite.js, run by `npm run test:browser`.
import { test, assert, equal, $1, $$, A, submitted } from "../harness.js";

/* ------------------SESSION, FORMS, I18N, THEME------------------- */

test("session: set, get, clear, listeners", () => {
    A.logout();
    let events = 0;
    const off = A.onSessionChange(() => events++);
    A.setSession({ user: { name: "x" }, token: "t", remember: true });
    assert(A.isLoggedIn() && A.getSession().user.name === "x");
    A.logout();
    off();
    assert(!A.isLoggedIn() && events === 2);
});

test("login form: remember me, registration translated", () => {
    A.generateLoginForm();
    assert($1("#loginForm-remember-control"), "no remember checkbox");
    $1("#loginForm-username-control").value = "u";
    $1("#loginForm-remember-control").click();
    $1("#loginForm-submit-login").click();
    assert(submitted.at(-1)?.remember === true && submitted.at(-1)?.username === "u", "login data");
    A.clearWrapper();
    A.setLocale("hu");
    A.generateRegistrationForm();
    equal($1("#registrationForm-username-label").textContent, "Felhasználónév: ");
    A.setLocale("en");
});

test("components render safely", () => {
    A.generateTooltip(A.generateButton({ parent: "wrapper", text: "tt" }).element, "tip");
    assert($1(".has-tooltip > [role=tooltip]"), "tooltip");
    equal(A.generateAvatar({ parent: "wrapper", name: "Ada Lovelace" }).textContent, "AL");
    equal($1(".stat-good", A.generateStat({ parent: "wrapper", label: "E", value: 1, delta: -5, invertDelta: true }).element)?.textContent, "▼ 5%");
    const link = A.generateLink({ parent: "wrapper", text: "x", href: "https://e.com", external: true });
    assert(link.rel === "noopener noreferrer" && link.target === "_blank", "external link");
    const card = A.generateCard({ parent: "wrapper", title: "<b>x</b>", content: "<i>y</i>" });
    assert(!$1("i, b", card.element) && card.element.textContent.includes("<i>y</i>"), "content must be text");
});

test("avatar (ATH-70): two initials also of a one-word name, any alphabet, and a decorative avatar is hidden from screen readers", () => {
    const initials = name => A.generateAvatar({ parent: "wrapper", name }).textContent;
    equal(initials("anna"), "AN");
    equal(initials("Ada Lovelace"), "AL");
    equal(initials("  Anna   Maria Kiss "), "AM");
    equal(initials("Ötvös"), "ÖT");
    equal(initials("Ж"), "Ж");
    equal(initials("(bot) phil"), "BP");
    equal(initials("agent-7"), "AG");
    equal(initials("7"), "7");
    equal(initials(""), "");
    equal(initials(undefined), "");
    const named = A.generateAvatar({ parent: "wrapper", name: "Anna Kiss" });
    assert(named.getAttribute("role") === "img" && named.getAttribute("aria-label") === "Anna Kiss" && !named.hasAttribute("aria-hidden"), "an avatar on its own is an image with the name");
    const decorative = A.generateAvatar({ parent: "wrapper", name: "Anna Kiss", decorative: true });
    assert(decorative.getAttribute("aria-hidden") === "true" && !decorative.hasAttribute("role") && !decorative.hasAttribute("aria-label"), "next to the name it is hidden");
    equal(decorative.textContent, "AK");
    const nav = A.generateMenu({ parent: "wrapper", items: [{ id: "u", label: "phil", avatar: { name: "phil" } }] }).element;
    equal($1(".menu-avatar", nav).textContent, "PH");
});

test("theme switch replaces the stylesheet", async () => {
    await A.setTheme({ id: 1 });
    equal($$("link[data-athena-theme]").length, 1);
    assert($1("link[data-athena-theme]").href.includes("dark"));
    equal(getComputedStyle(document.documentElement).getPropertyValue("--athena-bg").trim(), "#16181d");
    await A.setTheme({ id: 0 });
    equal(getComputedStyle(document.documentElement).getPropertyValue("--athena-bg").trim(), "#fff");
});

test("theme: the layer tokens (ATH-74) give the z-index values of before, and an application can move one", () => {
    const host = A.el("div", {});
    document.body.append(host);
    const expected = { "modal": "1000", "toast-container": "2000", "dropdown-menu": "100", "tooltip-text": "1500", "combobox-list": "100", "submenu": "200" };
    try {
        for (const [name, value] of Object.entries(expected)) {
            const node = A.el("div", { class: name });
            host.append(node);
            equal(getComputedStyle(node).zIndex, value, name);
        }
        document.documentElement.style.setProperty("--athena-z-toast", "2500");
        equal(getComputedStyle($1(".toast-container", host)).zIndex, "2500", "the application's value wins");
    } finally {
        document.documentElement.style.removeProperty("--athena-z-toast");
        host.remove();
    }
});

test("fields (ATH-59): input, select, textarea, the multiple combobox and the find box of the code editor draw their edge with --athena-field-border", () => {
    const box = document.createElement("div");
    box.style.setProperty("--athena-field-border", "rgb(1, 2, 3)");
    box.style.setProperty("--athena-line", "rgb(9, 9, 9)");
    for (const html of ["input", "select", "textarea"]) box.append(document.createElement(html));
    for (const name of ["combobox-multiple", "code-find-input"]) box.append(Object.assign(document.createElement("div"), { className: name }));
    document.getElementById("wrapper").append(box);
    for (const node of box.children) equal(getComputedStyle(node).borderTopColor, "rgb(1, 2, 3)", node.localName + "." + node.className);
    equal(getComputedStyle(document.documentElement).getPropertyValue("--athena-field-border").trim(), "#858585", "the light default");
});
