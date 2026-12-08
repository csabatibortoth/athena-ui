# API at a glance

Part of the [Athena UI guide](../../README.md#guide). Current version: see the [README](../../README.md).

## API

Everything is exported from `athena-ui.js`:

| Export | Description |
| --- | --- |
| `init(options)` | Loads everything and generates the layout |
| `config` | The live configuration object |
| `generateBasicLayout()`, `generateHeader()`, `generateWrapper()`, `generateFooter()` | Layout generation |
| `clearHeader()`, `clearWrapper()`, `clearFooter()`, `clearHeaderMenu()`, `clearFooterMenu()` | Empty a block |
| `generateBasicMenu(options)` | Generate a menu into any parent |
| `generateLoginForm()`, `getLoginFormData()` | Login form into the wrapper, and its current values |
| `generateRegistrationForm(parent)`, `getRegistrationFormData()`, `validateRegistrationForm()` | Registration form (username, email, password, confirmation) into `parent` (default `wrapper`). Validated before the callback is called. |
| `generateLostPasswordForm(parent)`, `getLostPasswordFormData()` | Lost password form (email) |
| `generateChart(options)` | Draw a chart, see [Charts](charts-and-tables.md#charts) |
| `generateTable(options)` | Draw a table, see [Tables](charts-and-tables.md#tables) |
| `generateChangePasswordForm(parent)`, `getChangePasswordFormData()`, `validateChangePasswordForm()` | Change password form |
| `generateForm`, `generateField`, `generateButton` | Form builder, see [Forms](forms-and-inputs.md#forms) |
| `showToast`, `generateAlert`, `generateSpinner`, `generateProgress` | See [Feedback](feedback-and-dialogs.md#feedback) |
| `showDialog`, `alertDialog`, `confirmDialog`, `promptDialog` | See [Dialogs](feedback-and-dialogs.md#dialogs) |
| `generateTabs`, `generateBreadcrumbs`, `generatePagination`, `generateAccordion`, `generateDropdown`, `generateSidebar` | See [Navigation](navigation-and-router.md#navigation) |
| `createRouter(options)` | See [Router](navigation-and-router.md#router) |
| `generateMenu(options)`, `generateHeaderMenu({ items })` | See [Menu component](navigation-and-router.md#menu-component) |
| `generateSignInForm`, `generateSignUpForm`, `generatePasswordResetForm`, `generatePasswordChangeForm`, `createAuthState` | See [Signing in](applications.md#signing-in-recommended) |
| `showFormDialog`, `showConfirm` | See [Dialogs](feedback-and-dialogs.md#dialogs) |
| `createThemeManager`, `generateThemePicker` | See [Themes and modes](themes-and-styling.md#themes-and-modes-light--dark--like-the-system) |
| `generateDateTimeRange`, `toLocalInput`, `fromLocalInput` | See [Date and time range](forms-and-inputs.md#date-and-time-range) |
| `generatePageHeader`, `generateFacts`, `generateEmptyState`, `generateLoading`, `copyToClipboard` | See [Page parts and formatting](components.md#page-parts-and-formatting) |
| `formatBytes`, `formatNumber`, `formatDuration`, `formatRelativeTime`, `formatDate` | Format helpers on top of `Intl`, in the current language |
| `el`, `setContent`, `resolveElement`, `resolveParent`, `asHandle`, `createSafeBuilder` | See [Safe DOM building](foundations.md#safe-dom-building) and [Parents and handles](foundations.md#parents-and-handles) |
| `animate`, `flip`, `stagger`, `spring`, `tween`, `transition`, `viewTransition`, `setMotion`, `prefersReducedMotion`, `easings`, `generateSkeleton` | See [Motion](motion.md#motion-animations-and-transitions) |
| `registerWidget`, `unregisterWidget`, `createWidgetGrid`, `createWidgetGallery`, `getWidgetTypes`, `getWidgetType`, `placeItem`, `compact`, `findFreeSpot`, `normalize` | See [Widgets](widgets-and-board.md#widgets-a-dashboard-that-can-be-built) |
| `createBoard`, `columnAt`, `indexAt`, `stepOf`, `focusStep`, `scrollSpeed` | See [Board](widgets-and-board.md#board-columns-of-cards-that-are-moved) |
| `highlightCode`, `generateCodeBlock`, `createCodeEditor`, `createDiffView`, `registerLanguage`, `tokenize`, `diffLines` | See [Code](code.md#code-highlighting-an-editor-and-a-diff) |
| `generateJsonTree`, `parseJson`, `pathOf`, `valueText` | See [JSON tree](components.md#json-tree) |
| `timeline`, `timelinePosition`, `spriteAnimation`, `spriteFrames`, `spriteFramePosition` (only `athena-ui-js/motion`) | See [Timelines](motion.md#timelines) and [Sprite animation](motion.md#sprite-animation) |
| `generateMediaPlayer`, `formatMediaTime` (only `athena-ui-js/media`) | See [Media](media.md#a-video-and-audio-player) |
| `generateWizard`, `showWizardDialog` (only `athena-ui-js/wizard`) | See [Wizard](wizard.md) |
| `generateCard`, `generateSection`, `generateGrid`, `generateBadge`, `generateAvatar`, `generateStat`, `generateLink`, `generateTooltip` | See [Components](components.md#components) |
| `generateAutocomplete`, `generateMultiSelect`, `generateFileUpload`, `generateDropZone`, `generateStepper`, `generateDateRange`, `generateRichText`, `generateWysiwyg` | See [Inputs](forms-and-inputs.md#inputs) |
| `sanitizeHtml(html)`, `htmlToText(html)`, `isSafeUrl(url)` | The allow-list sanitizer behind the rich text editor |
| `setSession`, `getSession`, `isLoggedIn`, `logout`, `onSessionChange` | See [Session](applications.md#session) |
| `translate`, `setLocale`, `getLocale`, `addMessages` | See [Translations](applications.md#translations) |
| `validateValue`, `validateAll` | The validator behind the form builder |
| `toCsv(columns, rows)`, `downloadFile(name, text)` | CSV helpers |
| `setTheme({ id })` | Switch the theme at runtime |
| `openModal(id)`, `closeModal(id)` | Show / hide a `.modal` element (default id: `myModal`). Elements with the `close` class close their modal. |
| `loadScript(src)` | Load a classic script once, returns a Promise |
| `Cookies` | `get(name)`, `set(name, value, { expires, path, domain, sameSite, secure })`, `remove(name)`: a small cookie helper (`expires` is days or a Date) |
| `createApp(options)` | `init` into any element, see [Inside a page](applications.md#inside-a-page-createapp) |
| `HTMLElementGenerator(options)` | Generates a div, span, p, heading or img and appends it to the element with the id `parent` |
| `HTMLControlGenerator(options)`, `HTMLControlGenerator.create(options)`, `HTMLControlGenerator.register(type, factory)` | Generates inputs, selects and lists from an options object. `create` builds without appending and returns the element. `registerHungarianInputControls()` adds the types `hunPIN`, `hunCRID` and `hunTID` |

HTMLElementGenerator and HTMLControlGenerator used to be projects of their own. They are part of Athena UI now (the calls and options are the
same, and HTMLControlGenerator has no jQuery in it); the old repositories are no longer developed.
