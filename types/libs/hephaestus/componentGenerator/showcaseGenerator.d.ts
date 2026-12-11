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
export function generateWindow(options?: {
    parent?: string | Element;
    title?: string;
    note?: string;
    label?: string;
    dots?: boolean;
    content?: Node | string | any[] | Function;
    foot?: Node | string | any[] | Function;
}): {
    element: HTMLElement;
    bar: HTMLElement;
    body: HTMLElement;
    foot: HTMLElement | null;
    setTitle: Function;
    setNote: Function;
};
/**
 * An eyebrow: a small mono pill with a dot, above a headline.
 *
 * @param {object} options
 * @param {string|Element} [options.parent]
 * @param {string} options.text
 * @param {1|2|3|4|5|6|7|8} [options.tone] the colour of the dot (default: the success colour)
 * @returns {HTMLElement}
 */
export function generateEyebrow(options?: {
    parent?: string | Element;
    text: string;
    tone?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
}): HTMLElement;
/**
 * A kicker: the mono, upper-case label above a section title.
 *
 * @param {object} options
 * @param {string|Element} [options.parent]
 * @param {string} options.text
 * @returns {HTMLElement}
 */
export function generateKicker(options?: {
    parent?: string | Element;
    text: string;
}): HTMLElement;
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
export function generateTag(options?: {
    parent?: string | Element;
    text: string;
    accent?: boolean;
    tone?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
}): HTMLElement;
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
export function generateStatusLine(options?: {
    parent?: string | Element;
    text: string;
    status?: "ok" | "warning" | "error" | "neutral";
    live?: boolean;
}): {
    element: HTMLElement;
    setText: Function;
    setStatus: Function;
};
/**
 * A check list: short facts in mono, each after a tick ("MIT licence", "No dependencies").
 *
 * @param {object} options
 * @param {string|Element} [options.parent]
 * @param {string[]} options.items
 * @param {string} [options.label] accessible name of the list
 * @returns {HTMLElement}
 */
export function generateChecklist(options?: {
    parent?: string | Element;
    items: string[];
    label?: string;
}): HTMLElement;
