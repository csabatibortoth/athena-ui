// Browser tests: navigation. Loaded by ../suite.js, run by `npm run test:browser`.
import { test, assert, equal, tick, key, $1, $$, A, navCalls } from "../harness.js";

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
