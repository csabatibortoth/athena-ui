//The "console" parts of Athena UI (ATH-94): a window frame, an eyebrow, a kicker, a mono tag, a status line and a check list.
//Every part is also plain HTML with these classes (no JavaScript needed). Text is inserted as text.
//LICENCE: MIT
//Repository: https://github.com/csabatibortoth/athena-ui

import { asHandle, cx, el, mount, setContent, uid } from "../../core/dom.js";

const toneOf = tone => (Number.isInteger(tone) && tone >= 1 && tone <= 8 ? tone : 0);
const STATUS = ["ok", "warning", "error", "neutral"];

/**
 * A window: a frame with a title bar (three decorative dots, a mono title, a note at the end), a body and an optional foot.
 * It is a group named by its title (or by `label`); with neither it is a plain frame without a role, as an unnamed group helps nobody.
 *
 * @param {object} options
 * @param {string|Element} [options.parent]
 * @param {string} [options.title] the mono title in the bar (a file name, a path)
 * @param {string} [options.note] a short note at the end of the bar ("preview", "example")
 * @param {string} [options.label] accessible name when there is no title
 * @param {boolean} [options.dots=true] the three dots
 * @param {Node|string|Array|Function} [options.content] the body
 * @param {Node|string|Array|Function} [options.foot] a mono line under the body
 * @returns {{element: HTMLElement, bar: HTMLElement, body: HTMLElement, foot: HTMLElement|null, setTitle: Function, setNote: Function}}
 */
export function generateWindow(options = {}) {
    const titleId = uid("athena-window-title");
    const title = el("span", { class: "athena-window-title", id: titleId });
    const note = el("span", { class: "athena-window-note" });
    const bar = el("div", { class: cx("athena-window-bar", options.dots !== false && "has-dots") }, title, note);
    const body = setContent(el("div", { class: "athena-window-body" }), options.content);
    const foot = options.foot == null ? null : setContent(el("div", { class: "athena-window-foot" }), options.foot);
    const element = el("div", { id: options.id, class: cx("athena-window", options.class) }, bar, body, ...(foot ? [foot] : []));
    const setTitle = text => {
        title.textContent = text ?? "";
        title.hidden = !text;
        for (const name of ["role", "aria-labelledby", "aria-label"]) element.removeAttribute(name);
        if (text) element.setAttribute("aria-labelledby", titleId);
        else if (options.label) element.setAttribute("aria-label", options.label);
        if (text || options.label) element.setAttribute("role", "group");
    };
    const setNote = text => { note.textContent = text ?? ""; note.hidden = !text; };
    setTitle(options.title);
    setNote(options.note);
    mount(options.parent, element);
    return asHandle({ element, bar, body, foot, setTitle, setNote });
}

/**
 * An eyebrow: a small mono pill with a dot, above a headline.
 *
 * @param {object} options
 * @param {string|Element} [options.parent]
 * @param {string} options.text
 * @param {1|2|3|4|5|6|7|8} [options.tone] the colour of the dot (default: the success colour)
 * @returns {HTMLElement}
 */
export function generateEyebrow(options = {}) {
    const tone = toneOf(options.tone);
    return mount(options.parent, el("p", { id: options.id, class: cx("athena-eyebrow", tone && `athena-dot-tone-${tone}`, options.class), text: options.text }));
}

/**
 * A kicker: the mono, upper-case label above a section title.
 *
 * @param {object} options
 * @param {string|Element} [options.parent]
 * @param {string} options.text
 * @returns {HTMLElement}
 */
export function generateKicker(options = {}) {
    return mount(options.parent, el("p", { id: options.id, class: cx("athena-kicker", options.class), text: options.text }));
}

/**
 * A tag: a small mono label with a frame (a role, a size, a version).
 *
 * @param {object} options
 * @param {string|Element} [options.parent]
 * @param {string} options.text
 * @param {boolean} [options.accent] in the accent colour (ignored when a tone is given)
 * @param {1|2|3|4|5|6|7|8} [options.tone] one of the eight tone pairs (the text says the meaning, not the colour); replaces `accent`
 * @returns {HTMLElement}
 */
export function generateTag(options = {}) {
    const tone = toneOf(options.tone);
    return mount(options.parent, el("span", { id: options.id, class: cx("athena-tag", tone ? `athena-tag-tone-${tone}` : options.accent && "is-accent", options.class), text: options.text }));
}

/**
 * A status line: a mono line with a dot ("All systems normal"). The text says the state; the dot only repeats it.
 *
 * @param {object} options
 * @param {string|Element} [options.parent]
 * @param {string} options.text
 * @param {"ok"|"warning"|"error"|"neutral"} [options.status="ok"]
 * @param {boolean} [options.live] announce changes to screen readers (role status)
 * @returns {{element: HTMLElement, setText: Function, setStatus: Function}}
 */
export function generateStatusLine(options = {}) {
    const element = el("p", { id: options.id, class: cx("athena-status-line", options.class), attrs: { role: options.live ? "status" : null } });
    const setText = text => { element.textContent = text ?? ""; };
    const setStatus = status => {
        for (const name of STATUS) element.classList.remove(`is-${name}`);
        element.classList.add(`is-${STATUS.includes(status) ? status : "ok"}`);
    };
    setText(options.text);
    setStatus(options.status);
    mount(options.parent, element);
    return asHandle({ element, setText, setStatus });
}

/**
 * A check list: short facts in mono, each after a tick ("MIT licence", "No dependencies").
 *
 * @param {object} options
 * @param {string|Element} [options.parent]
 * @param {string[]} options.items
 * @param {string} [options.label] accessible name of the list
 * @returns {HTMLElement}
 */
export function generateChecklist(options = {}) {
    const list = el("ul", { id: options.id, class: cx("athena-checklist", options.class), attrs: { "aria-label": options.label } });
    for (const item of options.items ?? []) list.append(el("li", { text: String(item) }));
    return mount(options.parent, list);
}
