# Feedback and dialogs

Part of the [Athena UI guide](../../README.md#guide). Current version: see the [README](../../README.md).

## Feedback

```js
showToast({ title: "Saved", message: "All good", type: "success", duration: 4000 });   // info | success | warning | error
showToast({ message: "Zone added", position: "bottom-right", offset: { y: 24 } });      // top-right (default), top-left, top-center, bottom-right, bottom-left, bottom-center
generateAlert({ parent: "wrapper", type: "error", message: "Failed", dismissible: true });
generateSpinner({ parent: "wrapper", size: "large" });
const progress = generateProgress({ parent: "wrapper", label: "Upload", value: 20 });   // no value: indeterminate
progress.setValue(60);
```

## Dialogs

```js
await alertDialog("Saved");
if (await confirmDialog("Delete the item?", { title: "Delete", confirmText: "Delete", danger: true })) { /* ... */ }
const name = await promptDialog("Your name", { validate: v => v ? "" : "Required" });   // null when cancelled
const choice = await showDialog({ title: "Custom", content: "Pick one", buttons: [{ text: "A", value: "a" }, { text: "B", value: "b" }] });
```

Options: `size` ("small" 360 px, "medium" 480 px, "large" 720 px, "full") and `class` (extra class on the dialog).
`showDialog` returns a promise that also carries the open dialog: `const dialog = showDialog({ size: "large", ... }); dialog.element; dialog.close(value);`.
The dialog is shown by a CSS class, not by an inline style, so a strict Content-Security-Policy works.

**Form dialog** and **confirmation** (with `danger: true` Cancel has the first focus, so Enter cancels; with `typeToConfirm` the text field has it):

```js
const saved = await showFormDialog({
    title: "Add host", intro: "The agent connects with this name.", size: "small", submitText: "Add",
    fields: [{ name: "name", label: "Name", required: true }],
    onSubmit: async (values, form) => {
        const answer = await api.addHost(values);                   // when this throws, the message shows in the dialog and it stays open
        if (answer.errors) throw Object.assign(new Error("Check the fields"), { fields: answer.errors });   // or form.setErrors({ name: "Already taken" })
    }
});                                                                    // true when saved, false when dismissed

if (await showConfirm({ title: "Delete host", message: "This cannot be undone.", confirmText: "Delete", danger: true, typeToConfirm: host.name })) { /* ... */ }
```

A dialog is the native `<dialog>` element opened with `showModal()`: the browser puts it above everything (the top layer), makes the page behind it inert, draws the backdrop
(`dialog.dialog::backdrop`), and gives the focus back. Style `dialog.dialog` and `.dialog-inner`. In tests under jsdom use `installDom` from `athena-ui-js/testing`
(it adds `showModal()`), and close a dialog with the `cancel` event, as the browser does for Esc.

Dialogs trap the focus, close with Esc (resolving `null` / `false`) and restore the focus. Text content is
never parsed as HTML. `openModal` / `closeModal` got the same focus handling.
