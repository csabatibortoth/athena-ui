// Browser tests for Athena UI. Run with `npm run test:browser` (see run.mjs).
// The tests live in parts/ (one file per area, in this order); a new test goes into the part of its area, or a new part added below.

import { results, tests, tick, violations, INERT_PARSE_REPORT, HOSTILE_INPUT, reset } from "./harness.js";

// Each part is loaded on its own: a part that does not load (a syntax error, a duplicate const) is one FAIL line with its name, and the others still run.
const PARTS = [
    "01-api.js",
    "02-form-builder.js",
    "03-feedback-dialogs-motion.js",
    "04-widgets.js",
    "05-code.js",
    "06-navigation.js",
    "07-inputs.js",
    "08-rich-text.js",
    "09-tables.js",
    "10-session-forms-i18n-theme.js",
    "11-board.js",
    "12-ath-60-69.js",
    "13-timeline-sprite-media.js",
    "14-wizard.js",
    "15-console.js",
];
for (const part of PARTS) {
    try {
        await import(`./parts/${part}`);
    } catch (error) {
        results.push(`FAIL parts/${part} did not load: ${error.message}`);
    }
}

/* ------------------RUN------------------- */

for (const { name, fn } of tests) {
    document.title = `running: ${name}`;     // the runner prints it when the page does not finish
    await reset();
    const seen = violations.length;
    let failure = null;
    try {
        await fn();
    } catch (error) {
        failure = error.message;
    }
    await tick(10);   // the browser reports a violation as a task of its own
    const reported = violations.slice(seen).filter(text => !(HOSTILE_INPUT.has(name) && INERT_PARSE_REPORT.test(text)));
    if (!failure && reported.length) failure = `Content-Security-Policy violation: ${reported.join(" | ")}`;
    results.push(failure ? `FAIL ${name}: ${failure}` : `ok   ${name}`);
}
document.title = "finished";
document.body.insertAdjacentHTML("beforeend", `<pre id="results">${results.join("\n").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</pre>`);
