import { generateTabs, generateAccordion, generateDropdown, generateBreadcrumbs, generatePagination, generateSidebar } from "/athena/navigation.js";
import { generateMenu } from "/athena/menu.js";
import { generatePageHeader, generateCard, generateTooltip } from "/athena/components.js";
import { generateButton } from "/athena/forms.js";
import { showToast } from "/athena/feedback.js";
import { el } from "/athena/dom.js";
import { block, code } from "/util.js";

export default async function navigation(context, { app, router }) {
    const root = app.wrapper;
    generatePageHeader({
        parent: root, title: "Navigation",
        description: "Menus, tabs and friends. Everything is reachable with the keyboard, and the arrow keys, Home, End and Esc do what you expect.",
        breadcrumbs: [{ label: "Demo", href: "#/" }, { label: "Navigation" }]
    });

    // ------------------------------------------------------------ menu
    const menus = block(root, "A menu with groups inside groups", "Tab reaches every item. ArrowDown opens a group, ArrowRight a group inside it, ArrowLeft goes back, Esc closes the innermost group. The bell has a badge.");
    const log = el("p", { text: "Pick an item…" });
    const menu = generateMenu({
        parent: menus, label: "Example menu", active: "overview", onNavigate: item => { log.textContent = `You used: ${item.label}`; },
        items: [
            { id: "overview", label: "Overview", icon: "⌂" },
            { id: "reports", label: "Reports", icon: "▤", children: [
                { id: "daily", label: "Daily" },
                { id: "weekly", label: "Weekly" },
                { id: "export", label: "Export", children: [{ id: "csv", label: "CSV" }, { id: "json", label: "JSON" }, { id: "more", label: "More", children: [{ id: "xml", label: "XML" }, { id: "yaml", label: "YAML" }] }] }
            ] },
            { id: "alerts", label: "Alerts", icon: "🔔", badge: { text: 3, tone: "bad" }, badgeLabel: "3 unread" },
            { id: "disabled", label: "Disabled", disabled: true },
            { id: "me", label: "Anna Kiss", avatar: { name: "Anna Kiss" }, align: "end", children: [{ id: "profile", label: "Profile" }, { id: "out", label: "Sign out" }] }
        ]
    });
    menus.append(log);
    let unread = 3;
    const bump = el("div", { class: "demo-row" });
    menus.append(bump);
    generateButton({ parent: bump, text: "One more alert", variant: "secondary", onclick: () => { unread = unread >= 120 ? 0 : unread + 40; menu.setBadge("alerts", { text: unread, tone: "bad" }); } });
    generateButton({ parent: bump, text: "Select Weekly", variant: "secondary", onclick: () => menu.select("weekly") });

    const coloured = block(root, "A menu on a coloured header", "Four tokens colour a menu (--athena-menu-bg, -fg, -hover, -active). With layout: \"responsive\" the option breakpoint says up to which width it is a bar of tabs at the bottom.");
    const banner = el("div", { class: "demo-banner" });
    coloured.append(banner);
    const bannerMenu = generateMenu({ parent: banner, label: "Coloured menu", active: "home", items: [{ id: "home", label: "Home" }, { id: "docs", label: "Documents" }, { id: "team", label: "Team", badge: 2, badgeLabel: "2 new" }], onNavigate: item => bannerMenu.select(item.id) });
    code(coloured, `.banner { --athena-menu-bg: #1f3a5f; --athena-menu-fg: #fff; --athena-menu-hover: #2d5080; --athena-menu-active: #ffd166; }\ngenerateMenu({ layout: "responsive", breakpoint: 1000, items });`);

    // ------------------------------------------------------------ bottom tabs: by label, or equal (ATH-51)
    const phones = block(root, "Bottom tabs on a phone", "Two phones of 320 px with the same six tabs. Left: the default, each tab as wide as its label (the bar scrolls when they do not fit). Right: equalTabs, every tab the same width and a long label on two lines.");
    const phoneRow = el("div", { class: "demo-phones" });
    phones.append(phoneRow);
    const tabItems = ["Home", "Tasks", "Messages", "Settings and preferences", "Help", "Me"].map((label, i) => ({ id: `p${i}`, label, icon: "•ⓘ☰⚙?☺"[i] }));
    for (const equalTabs of [false, true]) {
        const phone = el("div", { class: "demo-phone", attrs: { role: "group", "aria-label": equalTabs ? "equalTabs: true" : "The default" } }, el("span", { class: "demo-phone-caption", text: equalTabs ? "equalTabs: true" : "The default" }));
        phoneRow.append(phone);
        const menu = generateMenu({ parent: phone, layout: "bottom-tabs", equalTabs, label: equalTabs ? "Equal tabs" : "Tabs by label", active: "p0", items: tabItems, onNavigate: item => menu.select(item.id) });
    }
    code(phones, `generateMenu({ layout: "responsive", equalTabs: true, items });   // the narrowest tab: --athena-menu-tab-min (48px)`);

    // ------------------------------------------------------------ the router: keep the page until the next one is ready (ATH-52)
    const keeping = block(root, "Keep the page while the next one loads", "The slow page waits a second for its data. By default the router empties the page first, so the area is blank meanwhile. With keepPage this page stays (dimmed after 300 ms, aria-busy) until the slow one is ready.");
    const keepRow = el("div", { class: "demo-row" });
    keeping.append(keepRow);
    generateButton({ parent: keepRow, text: "Open the slow page", variant: "secondary", onclick: () => router.navigate("/slow") });
    generateButton({ parent: keepRow, text: "Open it with keepPage", onclick: () => router.navigate("/slow", { keepPage: true }) });
    code(keeping, `createRouter({ keepPage: true, routes })            // or one navigation: router.navigate("/slow", { keepPage: true })
// a page draws into context.outlet, and can give up its fetch with context.signal
"/slow": async ({ outlet, signal }) => { const data = await api("/slow", { signal }); outlet.append(view(data)); }
// signing out: router.navigate("/login", { keepPage: false }) empties the page at once`);

    // ------------------------------------------------------------ tabs, accordion
    const two = el("div", { class: "demo-two" });
    root.append(two);
    const tabs = block(two, "Tabs", "Arrow keys move between tabs; a panel is built when it is first shown.");
    generateTabs({
        parent: tabs,
        tabs: [
            { id: "one", label: "Overview", content: "The first tab." },
            { id: "two", label: "Lazy", content: () => { showToast({ message: "This tab was built just now.", type: "info", duration: 1500 }); return el("p", { text: `Built at ${new Date().toLocaleTimeString()}.` }); } },
            { id: "three", label: "Disabled", content: "Not reachable.", disabled: true }
        ]
    });
    const acc = block(two, "Accordion", "The native <details> element: one open at a time, no script needed for the toggling.");
    generateAccordion({
        parent: acc,
        items: [
            { title: "What is it?", content: "A UI library of plain ES modules.", open: true },
            { title: "What does it need?", content: "Nothing: no dependencies, no build step." },
            { title: "Is it accessible?", content: "Keyboard, ARIA and reduced focus loss are part of every component." }
        ]
    });

    // ------------------------------------------------------------ the rest
    const bits = block(root, "Dropdown, breadcrumbs, pagination, sidebar", "");
    const row = el("div", { class: "demo-row" });
    bits.append(row);
    generateDropdown({ parent: row, label: "Actions", caret: true, items: [{ label: "Edit", onclick: () => showToast({ message: "Edit", duration: 1200 }) }, { divider: true }, { label: "Delete", onclick: () => showToast({ message: "Delete", type: "warning", duration: 1200 }) }, { label: "Locked", disabled: true }] });
    generateDropdown({ parent: row, icon: "⋮", ariaLabel: "More actions", align: "right", items: [{ label: "Share" }, { label: "Rename" }] });
    const hint = generateButton({ parent: row, text: "Hover or focus me", variant: "secondary" });
    generateTooltip(hint.element, "A tooltip: a native popover, drawn above everything and never cut off");
    generateBreadcrumbs({ parent: bits, items: [{ label: "Home", href: "#/" }, { label: "Navigation", href: "#/navigation" }, { label: "Breadcrumbs" }] });
    const pageLabel = el("span", { text: "Page 1" });
    generatePagination({ parent: bits, total: 480, pageSize: 20, onChange: page => { pageLabel.textContent = `Page ${page}`; } });
    bits.append(pageLabel);
    const card = generateCard({ parent: bits, title: "Sidebar", content: "" });
    generateSidebar({
        parent: card.body, active: "inbox",
        items: [{ id: "inbox", label: "Inbox" }, { id: "sent", label: "Sent" }, { id: "folders", label: "Folders", children: [{ id: "work", label: "Work" }, { id: "home", label: "Home" }] }]
    });
}
