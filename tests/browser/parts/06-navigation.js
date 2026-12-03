// Browser tests: navigation. Loaded by ../suite.js, run by `npm run test:browser`.
import { test, assert, equal, tick, key, $1, $$, A, navCalls, results } from "../harness.js";

/* ------------------NAVIGATION------------------- */

test("tabs: lazy content and arrow keys", () => {
    let lazy = 0;
    const tabs = A.generateTabs({ parent: "wrapper", tabs: [{ id: "a", label: "A", content: "AA" }, { id: "b", label: "B", content: () => { lazy++; return "BB"; } }] });
    assert(tabs.getActive() === "a" && lazy === 0);
    key($1("[role=tablist]", tabs.element), "ArrowRight");
    assert(tabs.getActive() === "b" && lazy === 1);
    assert($$("[role=tabpanel]", tabs.element)[0].hidden && !$$("[role=tabpanel]", tabs.element)[1].hidden);
});

test("accordion, dropdown, pagination, sidebar", async () => {
    const accordion = A.generateAccordion({ parent: "wrapper", items: [{ title: "1", content: "c1", open: true }, { title: "2", content: "c2" }] });
    const items = $$("details.accordion-item", accordion.element);
    assert(items[0].open && !items[1].open, "the item marked open starts open");
    $1("summary", items[1]).click();
    for (let i = 0; i < 20 && items[0].open; i++) await tick(10);   // the toggle event comes as a task of its own
    assert(!items[0].open && items[1].open, "single open");
    accordion.toggle(0, true);
    for (let i = 0; i < 20 && items[1].open; i++) await tick(10);
    assert(items[0].open && !items[1].open, "toggle(index, true) opens one and closes the other");
    const several = A.generateAccordion({ parent: "wrapper", multiple: true, items: [{ title: "a", content: "x", open: true }, { title: "b", content: "y", open: true }] });
    assert($$("details[open]", several.element).length === 2, "several open when multiple");

    let picked = "";
    const dropdown = A.generateDropdown({ parent: "wrapper", label: "Menu", items: [{ label: "One", onclick: item => { picked = item.label; } }, { divider: true }, { label: "Two", disabled: true }] });
    const menuOpen = () => $1("[role=menu]", dropdown.element).matches(":popover-open");
    $1(".dropdown-toggle", dropdown.element).click();
    assert(menuOpen(), "dropdown closed");
    $1("[role=menuitem]", dropdown.element).click();
    assert(picked === "One" && !menuOpen(), "pick");

    const pagination = A.generatePagination({ parent: "wrapper", total: 95, pageSize: 10 });
    pagination.setPage(10);
    equal($1("[aria-current=page]", pagination.element).textContent, "10");
    pagination.setTotal(20);
    equal(pagination.getPage(), 2);

    const sidebar = A.generateSidebar({ parent: "wrapper", items: [{ id: "a", label: "A" }, { id: "g", label: "G", children: [{ id: "c", label: "C" }] }], active: "c" });
    assert(!$1(".sidebar-sublist", sidebar.element).hidden, "parent of the active item is closed");
});

test("header menu: submenu opens, picks, closes", async () => {
    const parent = $1("#menu-more .menu-parent");
    assert(parent, "no submenu parent");
    equal(parent.getAttribute("aria-expanded"), "false");
    parent.click();
    equal(parent.getAttribute("aria-expanded"), "true");
    const list = $1("#menu-more .submenu");
    assert(!list.hidden, "submenu hidden");
    key(parent, "ArrowDown");
    equal(document.activeElement.textContent, "Sub A");
    key(list, "ArrowDown");
    equal(document.activeElement.textContent, "Sub C", "disabled entry is skipped");
    $$(".submenu-item", list)[1].click();
    assert(!navCalls.includes("Sub B"), "disabled entry fired");
    key(list, "Enter");
    equal(navCalls.at(-1), "Sub C");
    assert(list.hidden && document.activeElement === parent, "not closed after choosing");
    parent.click();
    key(list, "Escape");
    assert(list.hidden, "Esc did not close");
    parent.click();
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    assert(list.hidden, "outside click did not close");
    $1("#menu-plain span").click();
    equal(navCalls.at(-1), "Plain");
});

test("router: params, query, redirect guard, not found", async () => {
    const seen = [];
    const router = A.createRouter({
        routes: { "/": () => seen.push("home"), "/u/:id": c => seen.push(`u${c.params.id}${c.query.x}`), "/priv": () => seen.push("priv"), "/login": () => seen.push("login") },
        beforeEach: c => (c.path === "/priv" ? "/login" : undefined),
        notFound: c => seen.push(`404${c.path}`)
    });
    router.start();
    await tick(20);
    router.navigate("/u/5?x=1");
    await tick(20);
    router.navigate("/nope");
    await tick(20);
    router.navigate("/priv");
    await tick(20);
    router.stop();
    location.hash = "";
    equal(seen.join(","), "home,u51,404/nope,login");
});

test("menu equalTabs (ATH-51): equal bottom tabs at 320, 375 and 768 px, long labels wrap on two lines, too many tabs scroll; the default is unchanged", async () => {
    const labels = ["Home", "Tasks", "Navigation", "Settings and preferences", "Me", "Log"];
    const frame = width => {
        const box = document.createElement("div");
        box.style.setProperty("transform", "translateZ(0)");      // the box of the fixed bar: a phone of this width
        box.style.setProperty("width", `${width}px`);
        box.style.setProperty("height", "200px");
        document.getElementById("wrapper").append(box);
        return box;
    };
    const items = (names, extra) => A.generateMenu({ parent: frame(extra.width), layout: "bottom-tabs", items: names.map((label, i) => ({ id: `t${i}`, label, icon: "•" })), ...extra }).element;
    for (const width of [320, 375, 768]) {
        for (const names of [labels.slice(0, 3), labels]) {
            const nav = items(names, { width, equalTabs: true });
            assert(nav.classList.contains("athena-menu-equal-tabs"), "class");
            const widths = [...nav.querySelectorAll(".menu-item")].map(li => li.getBoundingClientRect().width);
            assert(Math.max(...widths) - Math.min(...widths) < 1, `${width}px, ${names.length} tabs: equal widths ${widths.map(Math.round)}`);
            const list = nav.querySelector(".athena-menu-list");
            equal(list.scrollWidth - list.clientWidth, 0, `${width}px, ${names.length} tabs fit`);
            for (const label of nav.querySelectorAll(".menu-label")) {
                const lines = Math.round(label.getBoundingClientRect().height / parseFloat(getComputedStyle(label).lineHeight));
                assert(lines <= 2, `${label.textContent} takes ${lines} lines at ${width}px`);
                assert(label.getBoundingClientRect().right <= label.closest(".menu-item").getBoundingClientRect().right + 0.5, `${label.textContent} stays in its tab`);
            }
        }
    }
    // more tabs than fit at 48 px each: the bar scrolls inside itself, the tabs keep 48 px
    const many = items([...labels, ...labels, "Last"], { width: 320, equalTabs: true });
    const list = many.querySelector(".athena-menu-list");
    assert(list.scrollWidth > list.clientWidth, "13 tabs at 320 px scroll");
    assert(Math.min(...[...many.querySelectorAll(".menu-item")].map(li => li.getBoundingClientRect().width)) >= 47.5, "at least 48 px");
    // without the option: sized by the label, as before
    const plain = items(labels.slice(0, 3), { width: 375 });
    assert(!plain.classList.contains("athena-menu-equal-tabs"), "no class without the option");
    const plainWidths = [...plain.querySelectorAll(".menu-item")].map(li => li.getBoundingClientRect().width);
    assert(Math.max(...plainWidths) - Math.min(...plainWidths) > 1, "the default tabs follow their labels");
});

test("router keepPage (ATH-52): the old page stays while the next one loads, a newer navigation wins, an error shows, signing out empties at once", async () => {
    const box = document.createElement("div");
    box.id = "keep-outlet";
    document.getElementById("wrapper").append(box);
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const until = async (check, what) => { for (let i = 0; i < 80; i++) { if (check()) return; await tick(10); } throw new Error(`timed out: ${what}`); };
    const releases = {};
    const log = [];
    let signedIn = true;
    const slow = name => async ({ outlet, signal }) => {
        log.push(`start:${name}:${outlet === box ? "live" : outlet.isConnected ? "connected" : "detached"}`);
        signal.addEventListener("abort", () => log.push(`abort:${name}`));
        outlet.append(Object.assign(document.createElement("p"), { textContent: name }));
        await new Promise(resolve => { releases[name] = resolve; });
        if (name === "broken") throw new Error("broken page");
    };
    const router = A.createRouter({
        outlet: "keep-outlet", keepPage: true, loadingDelay: 40,
        auth: { isSignedIn: () => signedIn, loginPath: "/k-login" },
        onRender: ctx => log.push(`render:${ctx.path}`),
        routes: { "/k-one": ({ outlet }) => { outlet.textContent = "one"; }, "/k-slow": slow("slow"), "/k-a": slow("a"), "/k-b": slow("b"), "/k-broken": slow("broken"),
            "/k-private": { handler: ({ outlet }) => { outlet.textContent = "private"; }, auth: true }, "/k-login": slow("login") }
    });
    const rejections = [];
    const onRejection = event => { if (event.reason?.message === "broken page") rejections.push(event.reason.message); };
    window.addEventListener("unhandledrejection", onRejection);
    try {
        router.start();
        router.navigate("/k-one");
        await until(() => box.textContent === "one", "page one");
        // a slow page: the old one stays, is marked busy after loadingDelay, and is replaced when the new one is done
        router.navigate("/k-slow");
        await until(() => releases.slow, "slow started");
        equal(box.textContent, "one", "the old page stays");
        await wait(80);
        assert(box.classList.contains("athena-router-loading") && box.getAttribute("aria-busy") === "true", "busy after the delay");
        assert(log.includes("start:slow:detached"), "drawn off the document");
        assert(!log.includes("render:/k-slow"), "onRender waits for the swap");
        releases.slow();
        await until(() => box.textContent === "slow", "slow shown");
        assert(!box.classList.contains("athena-router-loading") && !box.hasAttribute("aria-busy"), "not busy any more");
        equal(router.current().path, "/k-slow");
        // two quick navigations: the first is given up (its signal aborts) and never shown, the second is
        router.navigate("/k-a");
        await until(() => releases.a, "a started");
        router.navigate("/k-b");
        await until(() => releases.b, "b started");
        assert(log.includes("abort:a"), "the first one is aborted");
        releases.a();
        await wait(30);
        equal(box.textContent, "slow", "the given-up page never shows");
        releases.b();
        await until(() => box.textContent === "b", "b shown");
        // an error: what the page drew is shown, the outlet is not busy, the error is thrown on
        router.navigate("/k-broken");
        await until(() => releases.broken, "broken started");
        releases.broken();
        await until(() => box.textContent === "broken", "broken shown");
        await until(() => rejections.includes("broken page"), "the error is thrown on");
        assert(!box.classList.contains("athena-router-loading"), "not busy after an error");
        // signed out on a private page: the redirect empties the outlet at once, before the login page is ready
        router.navigate("/k-private");
        await until(() => box.textContent === "private", "private shown");
        signedIn = false;
        router.navigate("/k-private");
        await until(() => releases.login, "login started");
        equal(box.textContent, "", "nothing private stays on the screen");
        releases.login();
        await until(() => box.textContent === "login", "login shown");
        // navigate(path, { keepPage: false }): this one empties at once and draws straight into the outlet
        signedIn = true;
        delete releases.slow;
        router.navigate("/k-slow", { keepPage: false });
        await until(() => releases.slow, "slow again");
        assert(log.includes("start:slow:live"), "drawn into the outlet itself");
        equal(box.textContent, "slow");
        releases.slow();
    } finally {
        router.stop();
        window.removeEventListener("unhandledrejection", onRejection);
        // the harness also wrote the expected error down as a failure: take back exactly that one line
        const line = results.indexOf("FAIL unhandled rejection: Error: broken page");
        if (line >= 0) results.splice(line, 1);
        location.hash = "";
    }
});

test("router without keepPage (ATH-52): unchanged, the outlet is emptied first and is the context outlet; the signal of a given-up page aborts", async () => {
    const box = document.createElement("div");
    box.id = "plain-outlet";
    box.textContent = "old";
    document.getElementById("wrapper").append(box);
    const seen = [];
    let first;
    const router = A.createRouter({ outlet: "plain-outlet", routes: {
        "/p-one": async ({ outlet, signal }) => { seen.push(`one:${outlet === box}:${box.textContent}`); first = signal; await new Promise(() => {}); },
        "/p-two": ({ outlet }) => { outlet.textContent = "two"; }
    } });
    router.start();
    router.navigate("/p-one");
    for (let i = 0; i < 40 && !first; i++) await tick(10);
    equal(seen.join(), "one:true:", "emptied first, the outlet itself");
    router.navigate("/p-two");
    for (let i = 0; i < 40 && box.textContent !== "two"; i++) await tick(10);
    equal(box.textContent, "two");
    assert(first.aborted, "the given-up page's signal is aborted");
    router.stop();
    location.hash = "";
});
