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
export function generateWizard(options?: {
    parent?: string | Element;
    id?: string;
    class?: string;
    label?: string;
    steps: object[];
    values?: object;
    summary?: boolean;
    headingLevel?: number;
    finishText?: string;
    onFinish?: (values: object, wizard: object) => (void | Promise<any>);
    onCancel?: () => void;
    onStepChange?: (step: {
        id: string;
        index: number;
    }) => void;
    onChange?: (values: object) => void;
}): {
    element: HTMLElement;
    getValues: () => object;
    setValues: (values: object) => void;
    next: () => void;
    back: () => void;
    goTo: (id: string) => boolean;
    reset: () => void;
    current: string;
    busy: boolean;
    destroy: () => void;
};
/**
 * A wizard in a dialog. Resolves with the values when it is finished, or with null when it is left. Leaving it after something was entered asks first.
 *
 * @param {object} options the options of generateWizard (without `parent`), and:
 * @param {string} options.title
 * @param {"small"|"medium"|"large"|"full"} [options.size="large"]
 * @returns {Promise<object|null> & {element: HTMLDialogElement, wizard: object, close: () => void}}
 */
export function showWizardDialog({ title, size, onFinish, onChange, ...options }?: {
    title: string;
    size?: "small" | "medium" | "large" | "full";
}): Promise<object | null> & {
    element: HTMLDialogElement;
    wizard: object;
    close: () => void;
};
