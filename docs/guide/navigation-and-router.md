# Navigation, menus and the router

Part of the [Athena UI guide](../../README.md#guide). Current version: see the [README](../../README.md).

## Navigation

The **dropdown** menu and the **tooltip** are native popovers: they are drawn in the top layer, so no parent with `overflow: hidden` can cut them off and no `z-index` fight is possible;
a click outside and Esc close the dropdown, and the focus goes back to its button. They are placed next to their button by a small helper (it sets two CSS variables, which a strict
Content-Security-Policy allows): below, or above when there is no room below, and always kept inside the window. A tooltip shows on hover and on focus and goes on Esc; a touch does not show it.
Without the popover API the dropdown is a plain menu that is shown and hidden with `hidden`, and the tooltip a CSS one.

```js
generateTabs({ parent: "wrapper", tabs: [{ id: "a", label: "A", content: "First" }, { id: "b", label: "B", content: () => lazyNode() }] });
generateAccordion({ parent: "wrapper", items: [{ title: "Q", content: "A", open: true }], multiple: false });
generateDropdown({ parent: "wrapper", label: "Actions", items: [{ label: "Edit", onclick }, { divider: true }, { label: "Delete", onclick }] });
generateDropdown({ parent: "wrapper", icon: "⋮", ariaLabel: "More actions", items: [{ label: "Edit", onclick }] });   // icon only; also caret: true, toggleClass
generatePagination({ parent: "wrapper", total: 200, pageSize: 10, onChange: page => load(page) });
generateBreadcrumbs({ parent: "wrapper", items: [{ label: "Home", href: "#/" }, { label: "Users" }] });
generateSidebar({ parent: "wrapper", active: "home", onSelect: item => go(item.id),
    items: [{ id: "home", label: "Home" }, { id: "reports", label: "Reports", children: [{ id: "daily", label: "Daily" }] }] });
```

Tabs, dropdown and the combobox inputs follow the WAI-ARIA keyboard patterns (arrow keys, Home / End, Esc).
The sidebar collapses behind a toggle button on small screens.

## Menus with submenus

```js
init({
    menuItems: {
        headerMenu: [
            { id: "menu-home", class: "menu-item", text: "", inner_text: "Home" },
            { id: "menu-more", class: "menu-item", text: "", inner_text: "More", children: [{ inner_text: "Reports" }, { inner_text: "Archive", disabled: true }] }
        ],
        footerMenu: []
    },
    nav: name => router.navigate(`/${name.toLowerCase()}`)   // called with the entry's inner_text
});
```

A submenu opens with a click, Enter, Space or the Down arrow, closes with Esc, a click outside or by choosing an entry,
and supports the arrow keys, Home and End. On the top level the arrow keys, Home and End move along the bar or rail (Home: first item, End: last). The same works in the footer menu.

## Menu component

`generateMenu` is a navigation menu that does not use globals. Items are real links (`href`) or buttons, so Tab, Enter and Space work, and screen readers hear what they are.

```js
const menu = generateMenu({
    parent: "header",                              // an element, an id or a selector
    layout: "responsive",                          // "bar" | "vertical" | "bottom-tabs" | "responsive" (tabs at the bottom under 700px, groups open as sheets)
    followHash: true,                              // the item whose href equals location.hash is the active one
    onNavigate: (item, event) => console.log(item.id),   // only when a person uses an item, never from select() or while building
    items: [
        { id: "home", label: "Home", icon: "⌂", href: "#/" },
        { id: "inbox", label: "Inbox", href: "#/inbox", badge: 3, badgeLabel: "3 unread" },
        { id: "tools", label: "Tools", children: [
            { id: "export", label: "Export" },
            { id: "more", label: "More", children: [{ id: "csv", label: "CSV" }, { id: "json", label: "JSON" }] }
        ] },
        { id: "user", label: "Anna Kiss", avatar: { name: "Anna Kiss" }, align: "end", children: [{ id: "out", label: "Sign out" }] }
    ]
});
menu.select("inbox");                  // marks the current page (class is-active, aria-current="page", has-active on the groups around it)
menu.setBadge("inbox", { text: 12, tone: "bad" });   // a count, text, or { text, tone: "info" | "ok" | "warn" | "bad" }; 0 / null removes it
```

Groups nest to any depth: ArrowDown / ArrowUp open the first level, ArrowRight opens a deeper group and ArrowLeft closes it, Esc closes the innermost group
first, Home / End jump, a click outside closes everything. A badge above 99 shows "99+". `generateHeaderMenu({ items, onNavigate })` puts the same menu into the header.

On a coloured header set `--athena-menu-bg`, `--athena-menu-fg`, `--athena-menu-hover` and `--athena-menu-active` (the line under the active item) on the menu or a parent; without them the bar is
transparent as before.

**A vertical rail:** `layout: "vertical"`, or `layout: "responsive"` with `orientation: "vertical"` (a rail on wide screens, bottom tabs on narrow ones; `menu.update({ orientation })` switches it). Up / Down
move along the rail, Right opens a group beside it, Left or Esc closes it. When there are more bottom tabs than fit, the bar scrolls sideways (the page does not) and keeps the current one in view. `layout: "responsive"` switches to tabs at the bottom up to `breakpoint` px (default 700), and gives the menu the class `is-tabs` while they show.

**Equal bottom tabs:** by default a bottom tab is as wide as its label. With `equalTabs: true` every tab gets the same width, but never less
than `--athena-menu-tab-min` (48px): with more tabs than that, the bar scrolls as above. A long label wraps onto two lines at most (a word
that does not fit is hyphenated where the browser can, with `lang` on `<html>`, else broken); its whole text is what a screen reader hears.
Short labels read best. The Navigation page of the demo shows both side by side.

## Router

```js
const router = createRouter({
    routes: {
        "/": () => renderHome(),
        "/users/:id": ({ params, query }) => renderUser(params.id),
        "/admin": { handler: renderAdmin, title: "Admin" }
    },
    outlet: "wrapper",                                     // emptied before every page
    beforeEach: ({ path }) => path === "/admin" && !isLoggedIn() ? "/login" : undefined,   // false cancels, a path redirects
    notFound: () => renderNotFound()
});
router.start();
router.navigate("/users/5?tab=info");
```

Routes can carry the sign-in rules, so a page does not check them itself:

```js
const router = createRouter({
    auth: auth.routerRules({ loginPath: "/login", homePath: "/", forbiddenPath: "/denied" }),   // { isSignedIn, hasRole, ... }
    focusContent: true, scrollTop: true,                    // after a page is shown: focus the outlet, scroll to the top
    onShown: ctx => menu.select(ctx.path),                  // also onRender (before the page function) and router.onChange(listener)
    routes: {
        "/login": { handler: renderLogin, guestOnly: true },                    // a signed-in person goes home
        "/account": { handler: renderAccount, auth: true },                     // not signed in: /login?next=%2Faccount
        "/admin": { handler: renderAdmin, auth: true, roles: ["admin"] },
        "/report": { handler: renderReport, guard: ctx => ctx.query.id ? undefined : "/reports" }   // false stays, a path redirects
    }
});
```

`mode: "history"` uses real paths instead of the hash, the server then has to answer every path with the page.
Pass `router.navigate` from your `nav` callback to route the menu clicks.

**Keep the old page until the next one is ready** (`keepPage: true`). By default the router empties the outlet before the page function
runs, so a page that fetches its data first leaves a blank area meanwhile. With `keepPage` the old page stays:

```javascript
const router = createRouter({
    keepPage: true,                 // also for one navigation: router.navigate(path, { keepPage: true })
    loadingDelay: 300,              // after this many ms the outlet gets aria-busy and the class athena-router-loading (dimmed)
    routes: {
        "/users": async ({ outlet, signal }) => {
            const users = await api("/users", { signal });   // signal: aborted when a newer navigation takes over
            outlet.append(renderUsers(users));                // draw into context.outlet, not into the outlet by its id
        }
    }
});
```

- The page function draws into `context.outlet`, an element that is not in the document yet; when the function is done its content
  replaces the old page (in a view transition with `transition: true`). Something that measures itself while it is built (a chart,
  a virtual list) should be drawn or measured in `onShown`.
- `onRender` runs when the new page takes the old one's place, so the old page is cleaned up only when it leaves the screen.
- A newer navigation wins: the page that was loading is given up and its `signal` aborts.
- An error: what the page drew is shown, and the error is thrown on as without the option.
- Signing out: a redirect (a guard or the sign-in rules) empties the outlet at once, and `router.navigate("/login", { keepPage: false })`
  does the same, so nothing private stays on the screen.
- Without `keepPage` nothing changes; `context.outlet` is then the outlet itself and `context.signal` is there too.
