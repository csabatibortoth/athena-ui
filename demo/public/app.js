// The Athena UI demo: a shell (header menu, router, theme manager, sign in state) and a page for every group of components.
// The pages are loaded when they are first visited, and they import only the entry points they use (athena-ui-js/table, /dialog, ...).

import { config, createApp, createRouter, createThemeManager, createAuthState, generateMenu, setLocale, showToast, el } from "/athena/athena-ui.js";
import { api } from "/util.js";

const app = await createApp({
    root: "#app",
    theme: { id: 0 },
    config: { generateHeadercontent: false, generateFooter: false, generateWrappercontent: false, header_title_text: "Athena UI demo" }
});

/* ------------------the state shared by the pages------------------- */

const manager = createThemeManager({
    themes: [
        { id: "aegis", name: "Aegis", description: "The look of this demo: an obsidian canvas with a gold grid, mono labels, windows", defaultMode: "dark" },
        { id: "studio", name: "Studio", description: "A soft canvas, white cards, one indigo accent" },
        { id: "athena", name: "Athena", description: "The plain blue and grey of Athena UI" },
        { id: "contrast", name: "High contrast", description: "Black and white with strong borders" },
        { id: "ocean", name: "Ocean", description: "A theme of this demo: two blocks of tokens" },
        { id: "olympus", name: "Olympus", description: "Old Greek: marble, terracotta, the Greek key and the gods" },
        { id: "bridge", name: "Bridge", description: "Inspired by LCARS: swept frames, a rail of pill buttons", defaultMode: "dark" }
    ],
    storageKey: "athena.demo.appearance",
    themeColorVariable: "--athena-surface"
});
const auth = createAuthState({ restore: () => api("/api/me").catch(() => null) });
await auth.restore();

const shared = { api, auth, manager, menu: null, router: null, app, refresh: () => router.navigate(router.current()?.path ?? "/") };

/* ------------------the menu------------------- */

const brand = el("a", { class: "demo-brand", attrs: { href: "#/" } }, "Athena UI", el("span", { class: "demo-version", text: `v${config.version}` }));
app.header.append(brand);

const pages = [
    { id: "/", label: "Overview", icon: "⌂" },
    { id: "/tables", label: "Tables", icon: "▤" },
    { id: "/charts", label: "Charts", icon: "∿" },
    { id: "/forms", label: "Forms", icon: "✎" },
    { id: "/wizard", label: "Wizard", icon: "⇥" },
    { id: "/dialogs", label: "Dialogs", icon: "❐" },
    { id: "/navigation", label: "Navigation", icon: "☰" },
    { id: "/widgets", label: "Widgets", icon: "▦" },
    { id: "/board", label: "Board", icon: "☷" },
    { id: "/code", label: "Code", icon: "‹›" },
    { id: "/motion", label: "Motion", icon: "↯" },
    { id: "/media", label: "Media", icon: "▶" },
    { id: "/themes", label: "Themes", icon: "◐" },
    { id: "/about", label: "About", icon: "ⓘ" }
];

function menuItems() {
    const items = pages.map(page => ({ ...page, href: `#${page.id}` }));
    const user = auth.getUser();
    items.push(user
        ? { id: "user", label: user.name, avatar: { name: user.name }, align: "end", children: [
            { id: "/account", label: "Account", href: "#/account" },
            ...(auth.hasRole("admin") ? [{ id: "/admin", label: "Administration", href: "#/admin" }] : []),
            { id: "sign-out", label: "Sign out" }
        ] }
        : { id: "/account", label: "Sign in", icon: "⎆", href: "#/account", align: "end" });
    return items;
}

shared.menu = generateMenu({
    parent: app.header,
    items: menuItems(),
    layout: "responsive",
    orientation: document.documentElement.dataset.theme === "bridge" ? "vertical" : "horizontal",
    followHash: true,
    label: "Pages",
    onNavigate: async item => {
        if (item.id !== "sign-out") return;
        await api("/api/logout", { method: "POST", body: {} }).catch(() => {});
        auth.signOut();
        showToast({ message: "You are signed out.", type: "info" });
        location.hash = "#/";
    }
});
auth.onChange(() => shared.menu.update({ items: menuItems() }));
// the Bridge theme has its menu in a rail at the side
manager.onChange(({ theme }) => shared.menu.update({ orientation: theme === "bridge" ? "vertical" : "horizontal" }));

const build = el("span", { attrs: { id: "demo-build" } });
api("/api/version").then(answer => { if (answer?.build) build.textContent = ` (build ${answer.build})`; }).catch(() => {});
app.container.append(el("footer", { class: "demo-footer" },
    "Athena UI ", config.version, build, " · MIT · ",
    el("a", { attrs: { href: "https://github.com/csabatibortoth/athena-ui", rel: "noopener noreferrer", target: "_blank" }, text: "GitHub" }), " · ",
    el("a", { attrs: { href: "https://www.npmjs.com/package/athena-ui-js", rel: "noopener noreferrer", target: "_blank" }, text: "npm" }),
    " · everything on this page runs under a strict Content-Security-Policy"));

/* ------------------the router------------------- */

let cleanup = null;
const page = name => async context => {
    cleanup?.();
    cleanup = null;
    const module = await import(`/pages/${name}.js`);
    // a page draws into app.wrapper; on a navigation with keepPage that is context.outlet, which takes the old page's place when it is done
    const into = context.outlet && context.outlet !== app.wrapper ? { ...shared, app: { ...app, wrapper: context.outlet } } : shared;
    cleanup = (await module.default(context, into)) ?? null;
};

const router = createRouter({
    outlet: "wrapper",
    focusContent: true,
    scrollTop: true,
    transition: true,          // a page change is a view transition: the old page cross-fades into the new one (not under reduced motion)
    titlePrefix: "Athena UI demo · ",
    auth: auth.routerRules({ loginPath: "/account", homePath: "/", forbiddenPath: "/forbidden" }),
    routes: {
        "/": { handler: page("overview"), title: "Overview" },
        "/tables": { handler: page("tables"), title: "Tables" },
        "/charts": { handler: page("charts"), title: "Charts" },
        "/forms": { handler: page("forms"), title: "Forms" },
        "/wizard": { handler: page("wizard"), title: "Wizard" },
        "/dialogs": { handler: page("dialogs"), title: "Dialogs" },
        "/navigation": { handler: page("navigation"), title: "Navigation" },
        "/widgets": { handler: page("widgets"), title: "Widgets" },
        "/board": { handler: page("board"), title: "Board" },
        "/code": { handler: page("code"), title: "Code" },
        "/motion": { handler: page("motion"), title: "Motion" },
        "/media": { handler: page("media"), title: "Media" },
        "/themes": { handler: page("themes"), title: "Themes" },
        "/about": { handler: page("about"), title: "About" },
        "/account": { handler: page("account"), title: "Account" },
        "/admin": { handler: page("admin"), title: "Administration", auth: true, roles: ["admin"] },
        "/forbidden": { handler: page("forbidden"), title: "Not allowed" },
        "/slow": { handler: page("slow"), title: "A slow page" }
    },
    notFound: page("notfound")
});
shared.router = router;
router.onChange(context => shared.menu.select(context.path));   // the active item, also for the first page and for pages the menu has no link to
router.onChange(context => { document.documentElement.dataset.page = context.path.slice(1) || "home"; });   // the Olympus theme has an emblem for every page
router.start();

// A language switch changes the texts of Athena UI itself (buttons, messages): the demo texts stay English
shared.setLanguage = language => {
    setLocale(language);
    shared.refresh();
};
