# Applications: init, createApp, configuration, session, translations

Part of the [Athena UI guide](../../README.md#guide). Current version: see the [README](../../README.md).

## Inside a page: createApp

`init()` builds the page layout into the body. `createApp` builds it into an element of your own page, so Athena UI can be one part of a larger one:

```js
const app = await createApp({ root: "#my-section", config: { generateHeader: false, generateFooter: false } });
generateTable({ parent: "wrapper", /* ... */ });      // the wrapper of the app is the default parent
app.destroy();
```

It takes the options of `init()`. The header and footer follow the settings `generateHeader` and `generateFooter`. The parts have fixed ids, so use one app per page.

`init`, `createApp`, `setTheme`, `config` and `loadScript` are also in a small entry of their own: `import { init } from "athena-ui-js/app"` loads the layout and the theme and none of the components
(the root file `athena-ui-js` loads every module), so a page that picks its components from the other entry points downloads only those.

## init options

| Option | Description |
| --- | --- |
| `theme` | `{ id }` of a theme registered in `res/themes/themes.js`, or `{ href }` of a custom stylesheet. Defaults to the default theme. |
| `config` | Settings overriding the defaults, see [Configuration](#configuration). |
| `menuItems` | `{ headerMenu, footerMenu }`, arrays of `{ id, class, text, inner_text }`. Placeholder items are generated without it. |
| `nav` | Called without arguments when the wrapper is generated, and with the `inner_text` of the item on menu clicks. |
| `login` | Called with `{ username, password }` when the login button is clicked and `login_enabled` is set. |
| `register` | Called with `{ username, email, password }` when a valid registration form is submitted and `registration_enabled` is set. |
| `lostPassword` | Called with `{ email }` when a valid lost password form is submitted and `lost_password_enabled` is set. |
| `changePassword` | Called with `{ currentPassword, newPassword }` when a valid change password form is submitted and `change_password_enabled` is set. |

## Configuration

| Setting | Default | Description |
| --- | --- | --- |
| `header_title_text` | `"Athena UI"` | Title in the header |
| `header_img_url` | | Header logo URL |
| `copyright` | placeholder text | Footer text, the version is appended |
| `version` | the version of the package | Version shown in the footer |
| `bordered` | `true` | Draw a border around the layout blocks |
| `generateHeader`, `generateFooter` | `true` | Generate the header / footer block |
| `generateHeadercontent`, `generateFooterContent`, `generateWrappercontent` | `true` | Generate the content of the block |
| `login_enabled` | `false` | Call the `login` callback from the login form |
| `registration_enabled` | `false` | Call the `register` callback from the registration form |
| `lost_password_enabled` | `false` | Call the `lostPassword` callback from the lost password form |
| `change_password_enabled` | `false` | Call the `changePassword` callback from the change password form |
| `login_remember_me` | `false` | Show a "Remember me" checkbox in the login form, passed to `login` as `remember` |
| `locale` | `"en"` | Language of the generated texts (`en`, `hu`, or your own, see [Translations](#translations)) |
| `session_cookie` | `"athena_session"` | Name of the session cookie |
| `session_days` | `7` | Lifetime of a remembered session in days |
| `customLoader` | | URL of an extra classic script, loaded before the layout is generated |
| `container_class`, `header_class`, `header_menu_class`, `wrapper_class`, `footer_class`, `footer_menu_class`, `loginForm_class`, `registrationForm_class`, `lostPasswordForm_class`, `changePasswordForm_class` | | CSS classes of the generated blocks |

## Session

```js
login: async ({ username, password, remember }) => {
    const user = await api.login(username, password);
    setSession({ user, token: user.token, remember });   // a session cookie, or `session_days` days when remembered
    router.navigate("/");
}
isLoggedIn(); getSession(); logout();
onSessionChange(session => updateMenu(session));
```

The session lives in a cookie written from script, so any script of the page can read it. Keep only what the UI needs in it
and let the server enforce authorization; a server set `HttpOnly` cookie is the safer place for real credentials.

## Translations

```js
init({ config: { locale: "hu" } });       // English and Hungarian are included
setLocale("en");                          // switch at runtime, texts of new components follow
addMessages("de", { login: "Anmelden", "validation.required": "Pflichtfeld" });

// a whole language: one file each, loaded only when you import it
const { default: fr } = await import("athena-ui-js/locales/fr");
addMessages("fr", fr);
setLocale("fr");
translate("login");
```

English and Hungarian are built in. `athena-ui-js/locales/` has `be`, `bg`, `bs`, `ca`, `cnr`, `cs`, `cy`, `da`, `de`, `el`, `es`, `et`, `eu`, `fi`, `fr`, `ga`, `gl`, `hr`, `is`, `it`, `lt`, `lv`, `mk`, `mt`, `nb`, `nl`, `pl`, `pt` (European Portuguese), `ro`, `ru`, `sk`, `sl`, `sq`, `sr` (Latin script), `sv`, `tr`, `uk`. They have not yet been checked by native speakers.

Missing texts fall back to English. See `src/libs/core/i18n.js` for all keys.

## Usage from classic scripts

The ES module has no side effects. For a page that uses inline handlers or classic scripts there is an opt-in build that puts the whole API on `window`
(and as `AthenaUI`):

```html
<script type="module" src="node_modules/athena-ui-js/src/classic.js"></script>
<script type="module">
    init({ theme: { id: 0 } });      // globals: init, generateTable, AthenaUI, HTMLControlGenerator, ...
</script>
```

The global `appConfig`, `menuItems`, `nav`, `login`, `register` and `lostPassword` are used when the matching `init` option is not given.

## Signing in (recommended)

`generateSignInForm`, `generateSignUpForm`, `generatePasswordResetForm` and `generatePasswordChangeForm` are real `<form>` elements with the autocomplete tokens
that password managers look for (`username`, `current-password`, `new-password`, `email`), so Enter submits and the browser can save and fill passwords.

```js
const auth = createAuthState({ restore: () => fetch("/api/me", { credentials: "same-origin" }).then(r => (r.ok ? r.json() : null)) });
await auth.restore();                                   // after a reload: ask the server who is signed in

generateSignInForm({
    parent: "wrapper", remember: true,
    onSubmit: async ({ username, password, remember }) => {
        const response = await fetch("/api/login", { method: "POST", body: JSON.stringify({ username, password, remember }), credentials: "same-origin" });
        if (!response.ok) throw new Error("Wrong user name or password");        // shown in the form, which stays usable
        auth.signIn(await response.json());                                      // { name, roles: [...] }
    }
});
```

An error with a `fields` object (`{ username: "Already taken" }`) marks those fields as well. The password is sent as typed, over HTTPS: hash it on the server.
Hashing it in the browser only turns the hash into the password, so Athena UI 2.0 does not do it any more (the setting `enable_encrypt_password` and crypto-js are gone; the old login, registration and change password forms return the password as typed).
`createAuthState` keeps who is signed in **in memory only**: nothing readable is written to a cookie or the storage, the session itself is a server set `HttpOnly` cookie,
and the server decides what a person may do. `auth.hasRole(role)`, `auth.onChange(listener)` and `auth.routerRules()` connect it to menus and the router.
