//wizard of Athena UI (athena-ui-js/wizard)
//Author: Csaba Tóth https://github.com/csabatibortoth/
//LICENCE: MIT
//Repository: https://github.com/csabatibortoth/athena-ui

// A task in several steps. Every step is a form of generateForm (also a step without fields), so validation, server errors, the busy button and
// Enter to go on are those of every Athena form. The forms are built once and hidden while their step is not shown, so going back loses nothing.

import { asHandle, cx, el, mount, setContent, uid } from "../../core/dom.js";
import { getLocale, translate as athenaTranslate } from "../../core/i18n.js";
import { showConfirm, showDialog } from "../dialogGenerator/dialogGenerator.js";
import { generateButton, generateForm } from "../formGenerator/formBuilder.js";

// The texts of the wizard. They are here and not in i18n.js, so the main entry does not carry them: an application changes or translates them with
// addMessages(locale, { "wizard.next": "..." }), and what it adds wins over these.
const TEXTS = {
    en: {
        steps: "Steps", position: "Step {step} of {total}", back: "Back", next: "Next", finish: "Finish", skip: "Skip", cancel: "Cancel",
        review: "Review", change: "Change", changeStep: "Change: {title}", yes: "Yes", no: "No", completed: "completed", skipped: "skipped",
        discardTitle: "Discard your answers?", discardMessage: "What you entered will be lost.", discard: "Discard", keep: "Keep editing"
    },
    hu: {
        steps: "Lépések", position: "{step}. lépés, összesen {total}", back: "Vissza", next: "Tovább", finish: "Befejezés", skip: "Kihagyás", cancel: "Mégse",
        review: "Áttekintés", change: "Módosítás", changeStep: "Módosítás: {title}", yes: "Igen", no: "Nem", completed: "kész", skipped: "kihagyva",
        discardTitle: "Elveti a válaszait?", discardMessage: "A beírt adatok elvesznek.", discard: "Elvetés", keep: "Szerkesztés folytatása"
    }
};

/** A text of the wizard: what the application added with addMessages, else the wizard's own (English, Hungarian). */
function translate(key, params = {}) {
    const found = athenaTranslate(`wizard.${key}`, params);
    if (found !== `wizard.${key}`) return found;
    const texts = TEXTS[getLocale().split("-")[0]] ?? TEXTS.en;
    return texts[key].replace(/\{(\w+)\}/g, (all, name) => params[name] ?? all);
}

/** An answer as the review shows it. */
function readable(field, value) {
    const choice = item => {
        const found = (field.options ?? []).find(option => (typeof option === "object" ? option.value : option) === item);
        return found && typeof found === "object" ? found.text ?? found.value : item;
    };
    if (value == null || value === "" || Number.isNaN(value)) return "—";
    if (field.type === "password") return "••••••";
    if (typeof value === "boolean") return translate(value ? "yes" : "no");
    if (Array.isArray(value)) return value.map(item => item?.name ?? choice(item)).join(", ") || "—";
    if (field.type === "daterange") return value.from || value.to ? `${value.from} – ${value.to}` : "—";
    // rich text is HTML: only its words are shown, as text
    if (field.type === "richtext" || field.type === "wysiwyg") return new DOMParser().parseFromString(value, "text/html").body.textContent.trim() || "—";
    return String(choice(value));
}

/**
 * Generates a wizard: a task in several steps with a list of the steps, Back and Next, and Finish at the end.
 *
 *     generateWizard({
 *         parent: "#setup", label: "Set up the server", summary: true,
 *         steps: [
 *             { title: "Name", fields: [{ name: "host", label: "Host name", required: true }] },
 *             { title: "Mail", skippable: true, fields: [{ name: "mail", label: "E-mail", type: "email" }] },
 *             { title: "Certificate", show: values => values.host !== "localhost", fields: [{ name: "tls", label: "Use HTTPS", type: "switch" }] }
 *         ],
 *         onFinish: values => api.setup(values)
 *     });
 *
 * @param {object} options
 * @param {string|Element} [options.parent] default: the body
 * @param {string} [options.id]
 * @param {string} [options.class]
 * @param {string} [options.label] the name of the wizard for a screen reader
 * @param {object[]} options.steps each: `title`, and optionally `id`, `description`, `fields` (see generateField; names are unique in the wizard),
 *   `content` (text, a Node or a list, or `(values) => ...` drawn every time the step is shown), `show: (values) => boolean` (the step is there
 *   while it returns true), `skippable`, and `beforeNext: (values) => void|Promise`: it runs before the wizard goes on; throw to stay (the message
 *   is shown, `error.details` puts messages at the fields)
 * @param {object} [options.values] the first values of the fields
 * @param {boolean} [options.summary=false] a last step that shows every answer, with a button back to its step
 * @param {number} [options.headingLevel=2] the heading level of the step titles
 * @param {string} [options.finishText]
 * @param {(values: object, wizard: object) => (void|Promise)} [options.onFinish] the values of every step that is there and was not skipped.
 *   A returned promise keeps the button busy; a rejection is shown like a form error.
 * @param {() => void} [options.onCancel] adds a Cancel button
 * @param {(step: {id: string, index: number}) => void} [options.onStepChange]
 * @param {(values: object) => void} [options.onChange]
 * @returns {{element: HTMLElement, getValues: () => object, setValues: (values: object) => void, next: () => void, back: () => void,
 *   goTo: (id: string) => boolean, reset: () => void, current: string, busy: boolean, destroy: () => void}}  `busy` while a step is being finished
 */
export function generateWizard(options = {}) {
    const definitions = [...(options.steps ?? [])];
    if (!definitions.length) throw new TypeError("Athena UI: generateWizard() needs at least one step");
    if (options.summary) definitions.push({ id: "summary", title: translate("review"), review: true });
    const level = Math.min(6, Math.max(1, options.headingLevel ?? 2));
    const name = uid("athena-wizard");
    const element = el("section", { id: options.id, class: cx("athena-wizard", options.class), attrs: { "aria-label": options.label } });
    const list = el("ol", { class: "athena-wizard-steps", attrs: { "aria-label": translate("steps") } });
    element.append(list);

    let current = null;
    let busy = false;

    const steps = definitions.map((definition, index) => {
        const step = { definition, id: definition.id ?? `step-${index + 1}`, done: false, skipped: false };
        const headingId = `${name}-title-${index}`;
        step.position = el("p", { class: "athena-wizard-position", id: `${name}-position-${index}` });
        step.heading = el(`h${level}`, { class: "athena-wizard-title", id: headingId, text: definition.title, attrs: { tabindex: -1, "aria-describedby": step.position.id } });
        step.content = el("div", { class: "athena-wizard-content" });
        step.panel = el("div", { class: "athena-wizard-panel", attrs: { role: "group", "aria-labelledby": headingId, hidden: true } },
            step.position, step.heading,
            definition.description ? el("p", { class: "athena-wizard-description", text: definition.description }) : null,
            step.content);
        step.form = generateForm({
            parent: step.panel,
            fields: definition.fields ?? [],
            submitText: translate("next"),
            onSubmit: () => advance(step),
            onChange: () => {
                paintList();
                options.onChange?.(getValues());
            }
        });
        const actions = step.form.element.querySelector(".form-actions");
        const extra = [];
        step.backButton = generateButton({ text: translate("back"), variant: "secondary", onclick: () => back() });
        extra.push(step.backButton.element);
        if (options.onCancel) extra.push(generateButton({ text: translate("cancel"), variant: "link", onclick: () => { if (!busy) options.onCancel(); } }).element);
        if (definition.skippable) extra.push(generateButton({ text: translate("skip"), variant: "link", class: "athena-wizard-skip", onclick: () => skip(step) }).element);
        actions.prepend(...extra);
        element.append(step.panel);
        return step;
    });
    if (options.values) for (const step of steps) step.form.setValues(options.values);

    const raw = () => Object.assign({}, ...steps.map(step => step.form.getRawValues()));
    const there = () => {
        const values = raw();
        return steps.filter(step => !step.definition.show || step.definition.show(values));
    };
    const getValues = () => Object.assign({}, ...there().filter(step => !step.skipped).map(step => step.form.getValues()));
    // A step can be opened when every step before it was passed or skipped
    const reachable = (step, shown = there()) => shown.includes(step) && shown.slice(0, shown.indexOf(step)).every(s => s.done || s.skipped);

    function paintList() {
        const shown = there();
        list.replaceChildren(...shown.map((step, index) => {
            const isCurrent = step === current;
            const state = isCurrent ? null : step.skipped ? "skipped" : step.done ? "completed" : null;
            return el("li", { class: cx("athena-wizard-step", isCurrent && "is-current", state && `is-${state}`) },
                el("button", {
                    attrs: { type: "button", "aria-current": isCurrent ? "step" : null, disabled: busy || (!isCurrent && !reachable(step, shown)) },
                    on: { click: () => open(step) }
                },
                el("span", { class: "athena-wizard-number", text: state === "completed" ? "✓" : state === "skipped" ? "–" : String(index + 1), attrs: { "aria-hidden": "true" } }),
                el("span", { class: "athena-wizard-name", text: step.definition.title }),
                state ? el("span", { class: "athena-visually-hidden", text: `, ${translate(state)}` }) : null));
        }));
        if (current) {
            const index = shown.indexOf(current);
            current.position.textContent = translate("position", { step: index + 1, total: shown.length });
            current.backButton.element.hidden = index <= 0;
            current.form.submitButton.setText(index === shown.length - 1 ? options.finishText ?? translate("finish") : translate("next"));
        }
    }

    function review(step) {
        const parts = there().filter(other => other !== step).map(other => {
            const values = other.form.getValues();
            const rows = (other.definition.fields ?? [])
                .filter(field => field.type !== "hidden" && field.name in values)
                .flatMap(field => [
                    el("dt", { text: typeof field.label === "function" ? field.label(other.form.getRawValues()) : field.label ?? field.name }),
                    el("dd", { text: readable(field, values[field.name]) })
                ]);
            if (!rows.length) return null;
            return el("div", { class: "athena-wizard-review" },
                el("div", { class: "athena-wizard-review-head" },
                    el(`h${Math.min(6, level + 1)}`, { text: other.definition.title }),
                    el("button", {
                        class: "athena-button button-link", text: translate("change"),
                        attrs: { type: "button", "aria-label": translate("changeStep", { title: other.definition.title }) },
                        on: { click: () => open(other) }
                    })),
                other.skipped ? el("p", { text: translate("skipped") }) : el("dl", {}, ...rows));
        });
        step.content.replaceChildren(...parts.filter(Boolean));
    }

    function show(step, focus) {
        current = step;
        for (const other of steps) other.panel.hidden = other !== step;
        if (step.definition.review) review(step);
        else if (step.definition.content != null) {
            const { content } = step.definition;
            step.content.replaceChildren();
            setContent(step.content, typeof content === "function" ? content(getValues()) : content);
        }
        step.form.arrange();
        paintList();
        if (focus) step.heading.focus();
        options.onStepChange?.({ id: step.id, index: there().indexOf(step) });
    }

    function open(step) {
        if (busy || step === current || !reachable(step)) return false;
        show(step, true);
        return true;
    }

    function back() {
        const shown = there();
        const index = shown.indexOf(current);
        if (index > 0) open(shown[index - 1]);
    }

    async function skip(step) {
        if (busy) return;
        step.form.setMessage("");
        const shown = there();
        const following = shown[shown.indexOf(step) + 1];
        if (following) {
            step.skipped = true;
            step.done = false;
            show(following, true);
            return;
        }
        // On the last step Skip finishes without it. Its fields are not validated, so this does not go through the form's submit
        step.form.submitButton.setLoading(true);
        try {
            await advance(step, true);
        } catch (error) {
            if (error?.details && typeof error.details === "object") step.form.setErrors(error.details);
            else step.form.setMessage(error?.message ?? String(error));
        } finally {
            step.form.submitButton.setLoading(false);
        }
    }

    // `skipping`: finish without this step. It counts as skipped only when that succeeds; Next and Finish count it as answered
    async function advance(step, skipping = false) {
        if (busy || step !== current) return;
        busy = true;
        paintList();
        step.backButton.setDisabled(true);
        try {
            const last = there().at(-1) === step;
            // The last step: an earlier one may have been changed into something invalid, or have appeared since
            if (last) {
                for (const other of there()) {
                    if (other === step || other.skipped) continue;
                    if (Object.keys(other.form.validate()).length) {
                        other.done = false;
                        show(other, true);
                        other.form.validate();      // now that it is shown, the first wrong field gets the focus
                        return;
                    }
                }
            }
            step.skipped = skipping;
            if (!skipping) await step.definition.beforeNext?.(getValues());
            step.done = !skipping;
            if (last) await options.onFinish?.(getValues(), handle);
            else show(there()[there().indexOf(step) + 1], true);
        } catch (error) {
            step.skipped = false;
            throw error;
        } finally {
            busy = false;
            step.backButton.setDisabled(false);
            paintList();
        }
    }

    const handle = {
        element,
        getValues,
        setValues(values) {
            for (const step of steps) step.form.setValues(values);
            if (current.definition.review) review(current);
            paintList();
        },
        next() {
            current.form.element.requestSubmit();
        },
        back,
        goTo(id) {
            const step = steps.find(s => s.id === id);
            return step ? open(step) : false;
        },
        reset() {
            for (const step of steps) {
                step.form.reset();
                step.done = step.skipped = false;
                if (options.values) step.form.setValues(options.values);
            }
            show(there()[0], false);
        },
        get current() { return current.id; },
        get busy() { return busy; },
        destroy() {
            element.remove();
        }
    };

    mount(options.parent, element);
    show(there()[0], false);
    return asHandle(handle, { element });
}

/**
 * A wizard in a dialog. Resolves with the values when it is finished, or with null when it is left. Leaving it after something was entered asks first.
 *
 * @param {object} options the options of generateWizard (without `parent`), and:
 * @param {string} options.title
 * @param {"small"|"medium"|"large"|"full"} [options.size="large"]
 * @returns {Promise<object|null> & {element: HTMLDialogElement, wizard: object, close: () => void}}
 */
export function showWizardDialog({ title, size = "large", onFinish, onChange, ...options } = {}) {
    let result = null;
    let dirty = false;
    let dialog = null;
    const body = el("div", { class: "athena-wizard-dialog" });
    const wizard = generateWizard({
        headingLevel: 3,
        ...options,
        label: options.label ?? title,
        parent: body,
        onCancel: () => dialog.close(),
        onChange: values => {
            dirty = true;
            onChange?.(values);
        },
        onFinish: async (values, handle) => {
            await onFinish?.(values, handle);
            result = values;
            dialog.close();
        }
    });
    let asking = false;
    dialog = showDialog({
        title, size, content: body, buttons: [],
        beforeClose: async () => {
            if (result) return true;
            if (wizard.busy) return false;      // the action is running: closing now would answer null although it may succeed
            if (!dirty) return true;
            if (asking) return false;
            asking = true;
            const discard = await showConfirm({ message: translate("discardMessage"), title: translate("discardTitle"), confirmText: translate("discard"), cancelText: translate("keep"), danger: true });
            asking = false;
            return discard;
        }
    });
    return Object.assign(dialog.then(() => result), { element: dialog.element, wizard, close: () => dialog.close() });
}
