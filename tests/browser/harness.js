// The shared part of the browser tests: the helpers, the strict-CSP bookkeeping, Athena loaded and initialised once, reset() between tests.
// Every file in parts/ imports what it needs from here; suite.js imports the parts in order and runs the tests (see run.mjs).


const results = [];
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const assert = (condition, message = "assertion failed") => {
    if (!condition) throw new Error(message);
};
const equal = (actual, expected, message = "") => {
    if (actual !== expected) throw new Error(`${message} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`.trim());
};
const tick = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));
// Waits for two animation frames (a scroll event, then the handler's frame); the timer is a fallback.
const frame = () => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
    setTimeout(resolve, 500);
});
// What the browser sends to a modal <dialog> when Esc is pressed
const escape = dialog => dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
const key = (node, name, extra = {}) => node.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...extra }));
const type = (input, value) => {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
};
const pointer = (node, name, clientX) => node.dispatchEvent(new PointerEvent(name, { clientX, pointerId: 1, bubbles: true, cancelable: true }));
const $1 = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// The page runs under a strict Content-Security-Policy (see run.mjs). Every violation the browser reports is attributed to the test that was running.
const violations = [];
// These tests feed the sanitizer markup that is hostile on purpose (onclick and onerror attributes, a style attribute, a <style> element). The sanitizer
// reads it in an inert document and none of it runs or reaches the page, but Chrome still reports the inline handler or style it meets while parsing.
// Only those three kinds of report are let through, and only for these tests.
const INERT_PARSE_REPORT = /^(script-src-attr|style-src-attr|style-src-elem)/;
const HOSTILE_INPUT = new Set(["wysiwyg: source view round trips and sanitizes", "rich text: unsafe markup never survives", "rich text: paste is sanitized, empty content reads as empty", "sanitizer: malformed markup, namespaces, clobbering names, and URL schemes"]);
document.addEventListener("securitypolicyviolation", event => violations.push(`${event.violatedDirective} blocked ${event.blockedURI || "inline"} ${event.sample ?? ""}`.trim()));

window.addEventListener("error", event => results.push(`FAIL uncaught error: ${event.message}`));
window.addEventListener("unhandledrejection", event => results.push(`FAIL unhandled rejection: ${event.reason}`));

const A = await import("../../src/athena-ui.js");
A.setMotion("reduce");     // no motion in the tests: a dialog that fades out would still be in the page for a moment. The motion tests turn it on.
const navCalls = [];
const submitted = [];
await A.init({
    theme: { id: 0 },
    config: { registration_enabled: true, login_enabled: true, login_remember_me: true },
    menuItems: {
        headerMenu: [
            { id: "menu-plain", class: "menu-item", text: "", inner_text: "Plain" },
            { id: "menu-more", class: "menu-item", text: "", inner_text: "More", children: [{ inner_text: "Sub A" }, { inner_text: "Sub B", disabled: true }, { inner_text: "Sub C" }] }
        ],
        footerMenu: []
    },
    nav: name => { if (typeof name === "string") navCalls.push(name); },
    register: data => submitted.push(data),
    login: data => submitted.push(data)
});

async function reset() {
    A.clearWrapper();
    $$(".toast-container, dialog.dialog, #myModal").forEach(node => node.remove());
    document.body.focus();
}

// used by more than one part
const waitUntil = async (check, message, ms = 3000) => {
    for (let i = 0; i < ms / 25 && !(await check()); i++) await tick(25);
    assert(await check(), message);
};
const press = (target, name, options = {}) => target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...options }));

export { results, tests, test, assert, equal, tick, frame, escape, key, type, pointer, $1, $$, violations, INERT_PARSE_REPORT, HOSTILE_INPUT, A, navCalls, submitted, reset, waitUntil, press };
