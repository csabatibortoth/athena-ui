# Wizard

[Back to the README](../../README.md) · [API](api.md)

`generateWizard(options)` from `athena-ui-js/wizard` (not in the main entry): a task in several steps, with a list of the steps, Back, Next and Finish.

```js
import { generateWizard, showWizardDialog } from "athena-ui-js/wizard";

generateWizard({
    parent: "#setup", label: "Set up the server", summary: true,
    steps: [
        { title: "Name", fields: [{ name: "host", label: "Host name", required: true }] },
        { title: "Mail", skippable: true, fields: [{ name: "mail", label: "E-mail", type: "email" }] },
        { title: "Certificate", show: values => values.host !== "localhost", fields: [{ name: "tls", label: "Use HTTPS", type: "switch" }] }
    ],
    onFinish: values => api.setup(values)
});

const values = await showWizardDialog({ title: "Add a host", steps });   // null when it was left
```

- **Steps**: `title`, and optionally `id`, `description`, `fields` (those of `generateForm`; names are unique in the whole wizard), `content` (text or nodes, or a function of the values), `show`, `skippable` and `beforeNext`.
- **Going on**: a step is validated before the next one opens. Enter in a field is Next. Throw in `beforeNext` or `onFinish` to stay: the message is shown, `error.details` puts messages at the fields. A promise keeps the button busy.
- **Going back** keeps what was entered. The list of steps opens any step that was passed.
- **Values**: `getValues()` and `onFinish` give the steps that are there and were not skipped.
- **Review**: `summary: true` adds a last step with every answer (passwords are hidden).
- **Dialog**: `showWizardDialog` asks before it throws away what was entered.
- **Accessibility**: the current step has `aria-current="step"`, a new step moves the focus to its title, and done and skipped steps are told by a sign and a text, not by colour alone. In a narrow place the list shows the numbers only.
- **Texts**: English and Hungarian are built in and `athena-ui-js/locales/*` has the other European languages ([Translations](applications.md#translations)); change or add them with `addMessages(locale, { "wizard.next": "..." })`.
