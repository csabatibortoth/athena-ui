# Release notes before 2.0.0

The notes of athena-ui-js 1.3.0 and older (and of the project before it was published). The 2.x notes are in the [README](../README.md#releases).

 ### 1.3.0
  #### Added:
   1. Dialogs: `showFormDialog` (async save, errors stay in the dialog, `form.setErrors`) and `showConfirm` (`danger`, `typeToConfirm`)
   2. Themes: `createThemeManager`, `generateThemePicker`, `theme-boot.js` and `appearance.css` (the contract: `data-theme` + `data-mode`, the tokens, Athena and High contrast in light and dark)
   3. `generateMenu`: real links and buttons, groups of any depth, badges, avatar user menu, active item, bar / bottom tabs / responsive; `generateHeaderMenu({ items })`
   4. Tables: `dataSource` (pages, cursor "Load more", loading / empty / error with Retry), `dataSource` together with `virtual`, `rowActions`, `reload()`
   5. Charts: `area` and `sparkline`, time axis, tooltips, clickable legend, table of values, theme colours, zoom, long series thinning, `push()` for streaming
   6. Router: `auth`, `guestOnly`, `roles`, `guard`, `onRender` / `onShown`, `focusContent`, `scrollTop`, `router.onChange`
   7. `generateSignInForm`, `generateSignUpForm`, `generatePasswordResetForm`, `generatePasswordChangeForm`, `createAuthState`
   8. `generateDateTimeRange` with presets, `generatePageHeader`, `generateFacts`, `generateEmptyState`, `generateLoading`, stat `tone` and `note`, `copyToClipboard`, format helpers
   9. `el`, `setContent`, `resolveElement`, `asHandle` and `createSafeBuilder` are exported
   10. HTMLElementGenerator and HTMLControlGenerator (and the Hungarian input addon) are part of Athena UI; no more submodules for them
  #### Changed:
   1. jQuery is optional: init() does not need it, the layout, modal, forms and menus use plain DOM, the browser tests run without it
   2. Only crypto-js can still be loaded as a classic script, and only with `enable_encrypt_password`
   3. `el()` refuses code attributes and unsafe addresses
  #### Deprecated:
   1. `enable_encrypt_password` and the hashing of the old login forms (removed in 2.0): send the password over HTTPS and hash it on the server

 ### 1.2.0
  #### Added:
   1. Dialogs: `size` and `class` options, and the open dialog (`element`, `backdrop`, `close()`) on the returned promise
   2. Tables: `cellClass`, `rowClass`, `focusableRows` / `rowLabel`, `density`, `wrap`, column `render` (text or Node), `align`, tooltip for cut text
   3. Dropdown: `icon`, `ariaLabel`, `caret`, `toggleClass`; the label is optional
   4. Every `parent` option takes an element, an id or a CSS selector; the components share the handle `{ element, update(), destroy() }`
   5. `athena-ui-js/testing`: `installDom`, `until`, `tick`
  #### Changed:
   1. The dialog backdrop is shown by a CSS class, not by an inline style (works with a strict Content-Security-Policy)
   2. Virtual tables: a list that starts empty draws a full window, the window is measured again when the scroll area changes size, and the cell padding no longer loses against the application's `td` padding
   3. The combobox creates its events from the element's own window (no more jsdom errors)
   4. The pager of a table with one page is hidden

 ### 1.1.0
  #### Added:
   1. `generateDropZone` / `createDropZone`: drag-and-drop area with file type, size and count checks
   2. `generateWysiwyg` / `createWysiwyg` and the `wysiwyg` form field: rich text editor with a sanitized HTML source view
  #### Changed:
   1. `generateFileUpload` is built on the drop zone; dragging over child elements no longer flickers

 ### 1.0.0
  #### Added:
   1. Stable public API (semantic versioning from this release on)
   2. README: status, known limits and quick links
  #### Changed:
   1. Version bumped to 1.0.0, no breaking changes since 0.7.0

 ### 0.7.0
  #### Added:
   1. Menus with submenus: `children` on a menu item, with keyboard support
   2. Tables: resizable columns (mouse and keyboard) and virtual scrolling (`virtual`) for thousands of rows
   3. `generateDateRange` and the `daterange` form field
   4. `generateRichText` / `createRichText` and the `richtext` form field, with an allow-list sanitizer (`sanitizeHtml`, `isSafeUrl`)
   5. Browser tests in headless Chrome (`npm run test:browser`), more unit tests
  #### Changed:
   1. English and Hungarian texts for the new components

 ### 0.6.0
  #### Added:
   1. Form builder (`generateForm`, `generateField`, `generateButton`) with validation, textarea, select, radio / checkbox groups, switch, autocomplete and multi select
   2. Feedback: `showToast`, `generateAlert`, `generateSpinner`, `generateProgress`; dialogs: `alertDialog`, `confirmDialog`, `promptDialog`, `showDialog`
   3. Navigation: tabs, accordion, dropdown, sidebar, breadcrumbs, pagination; `createRouter`
   4. Components: card, grid, section, badge, avatar, stat, tooltip, link
   5. `generateFileUpload` with progress, `generateStepper`
   6. Tables: row selection, inline editing, CSV export
   7. Session handling, change password form, "Remember me" in the login form
   8. Dark theme, `setTheme`, CSS variables, responsive styles
   9. Translations (English, Hungarian), `translate`, `setLocale`, `addMessages`
   10. Unit tests (`npm test`)
  #### Changed:
   1. Modals trap the focus, close with Esc and restore the focus
   2. The texts of the forms and of the table go through `translate`; the registration form checks its fields with the shared validator
   3. `init` accepts the `changePassword` callback

 ### 0.5.0
  #### Added:
   1. `generateChart`: bar, line, pie and donut charts as inline SVG
   2. `generateTable`: sortable, filterable, paginated tables
   3. `generateRegistrationForm` and `generateLostPasswordForm`, with the `register` / `lostPassword` callbacks and the `registration_enabled` / `lost_password_enabled` settings
   4. Example page shows all of them

 ### 0.4.1
  #### Changed:
   1. HTMLControlGenerator v0.4.0, HTMLElementGenerator v0.3.0, js-cookie updated to the latest master
   2. HTMLElementGenerator is imported as an ES module instead of being loaded as a classic script
   3. crypto-js follows the `master` branch, which holds the built release files
  #### Added:
   1. `HTMLElementGenerator` is exported from `athena-ui.js` (and stays available as a global)
  #### Bugfix:
   1. The label of a menu item without an `id` is not appended to the page body

 ### 0.4.0
  #### Changed:
   1. Rewritten as ES modules (no more chained `$.getScript` loading, no implicit globals)
   2. JQuery v4.0.0, js-cookie v3.0.8, crypto-js v4.2.0
   3. Libraries and theme load in parallel, the layout is generated when all of them are ready
   4. Theme CSS merged into a single file
   5. `init()` returns a Promise and accepts `config`, `nav`, `login`, `menuItems`
  #### Bugfix:
   1. Theme option (`theme` / `themes`) is respected, unknown theme falls back to the default
   2. Menu class does not start with "undefined"
   3. Modal script does not fail when the page has no modal
   4. Login data is not written to the console

 ### 0.3.6
  #### Added
   1. submodule update

 ### 0.3.4
  #### Added:
   1. support for custom JS loading
  #### Bugfix:
   1. Theme name fix

 ### 0.3.3
  #### Added:
   1. Modal support

 ### 0.3.2
  #### Added:
  1. title change
  2. copyright text change

 ### 0.3.1
  #### Added:
  1. Header element container added

 ### 0.3.0
  #### Added:
   1. Navigation Function call for menu

 ### 0.2.9
  #### Bugfix:
   1. Login form generation bugfix 2

 ### 0.2.8
  #### Bugfix:
   1. Login form generation bugfix

 ### 0.2.7
 #### Added:
  1. Basic layout div clear functions

 ### 0.2.6
 #### Added:
  1. Header Logo
  2. Updated Submodules

 ### 0.2.5
 #### Added
  1. JS-Cookie

 ### 0.2.4
 #### Added
  1. Crypto-JS
  2. Password encryption support

 #### Bugfixes
  1. Login form generation

 ### 0.2.3
 #### Bugfixes
  1. Bugfixes on login form generation

 ### 0.2.2
 #### Added:
  1. Login Form generation

 #### Bugfix:
  1. Config loading error fixed

 ### 0.2.1
 #### Bugfix:
  1. Some bugfixes on element generation

 ### 0.2.0
 #### Added:
  1. Element generation from external configuration

 ### 0.1.1
 #### Added:
  1. Fixes

 ### 0.1.0
 #### Added:
  1. basic html layout generation
  2. header generation
  3. footer generation
 
