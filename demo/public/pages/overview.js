// The overview (ATH-93): a hero with a live window (stats and a chart from the demo's API), the pages as cards, the facts of this page.
// Built from Athena's own parts (eyebrow, window, status line, tag, kicker: ATH-94), so it looks right in every theme.

import { config } from "/athena/athena-ui.js";
import { generateStat, generateCard, generateFacts, generateWindow, generateEyebrow, generateTag, generateStatusLine, generateChecklist } from "/athena/components.js";
import { generateChart } from "/athena/chart.js";
import { formatNumber } from "/athena/format.js";
import { el } from "/athena/dom.js";
import { api, block } from "/util.js";

const PAGES = [
    ["Tables", "table", "Rows from a server by page, by cursor and as one long list of 100,000 rows with virtual scrolling.", "#/tables"],
    ["Charts", "chart", "A chart that streams, zooms and has a time axis; bars, areas, donuts and sparklines.", "#/charts"],
    ["Forms", "forms", "Every field type, validation, date and time ranges, rich text, a drop zone.", "#/forms"],
    ["Wizard", "wizard", "Steps that are checked one by one, a review, and finishing with only what counts.", "#/wizard"],
    ["Dialogs", "dialog", "Native dialogs, a form dialog that keeps the server's errors, confirmation by typing, toasts.", "#/dialogs"],
    ["Navigation", "menu", "Tabs, accordion, dropdown, pagination and a menu with groups inside groups and badges.", "#/navigation"],
    ["Widgets and board", "widgets · board", "A dashboard you build and arrange, and a board of cards moved by mouse, finger or keyboard.", "#/board"],
    ["Themes", "theme", "Light, dark or like the system, seven themes, tokens you can change live, two languages.", "#/themes"]
];

export default async function overview(context, { app }) {
    const root = app.wrapper;

    /* ------------------the hero------------------- */
    const intro = el("div", { class: "demo-hero-text" });
    const hero = el("section", { class: "demo-hero", attrs: { "aria-labelledby": "demo-hero-title" } }, intro);
    root.append(hero);
    generateEyebrow({ parent: intro, text: `v${config.version} · MIT · no dependencies` });
    intro.append(
        el("h1", { class: "page-title", id: "demo-hero-title", text: "Athena UI" }),
        el("p", { class: "demo-tagline" }, "Calm interfaces in plain ", el("span", { class: "athena-hl", text: "ES modules" })),
        el("p", { class: "demo-lead", text: "Forms, tables, charts, menus, dialogs, themes and a router: no build step, no dependencies, and everything works under a strict Content-Security-Policy. Every page of this demo is one group of components." }),
        el("div", { class: "demo-hero-actions" },
            el("a", { class: "athena-button button-primary", text: "Install from npm", attrs: { href: "https://www.npmjs.com/package/athena-ui-js", target: "_blank", rel: "noopener noreferrer" } }),
            el("a", { class: "athena-button button-secondary", text: "See the components", attrs: { href: "#/forms" } }))
    );
    generateChecklist({ parent: intro, label: "In short", items: ["MIT licence", "No dependencies", "Strict CSP", "39 languages", "Light and dark"] });

    // the live window: numbers from the API of this demo, the chart fed once a second
    const live = generateWindow({ parent: hero, class: "demo-live", title: "live · /api/metrics", note: "made-up data" });
    const grid = el("div", { class: "demo-stats" });
    live.body.append(grid);
    const total = generateStat({ parent: grid, label: "Hosts", value: "…", note: "always the same" });
    const cpu = generateStat({ parent: grid, label: "CPU now", value: "…", note: "a made-up signal" });
    const warnings = generateStat({ parent: grid, label: "Above 75 % CPU", value: "…", tone: "warn", note: "from the table API" });
    const chartBox = el("div");
    live.body.append(chartBox);
    const chart = generateChart({ parent: chartBox, type: "area", width: 640, height: 200, title: "CPU, the last minute", series: [{ name: "CPU %", data: [0] }], times: [Date.now()], maxPoints: 60, interactive: false });
    const foot = el("div", { class: "athena-window-foot" });
    live.element.append(foot);
    const status = generateStatusLine({ parent: foot, text: "connecting…", status: "neutral" });
    foot.append(el("span", { text: "1 point a second" }));

    let since = Date.now() - 60000;
    let failures = 0;
    async function poll() {
        try {
            const { points, now } = await api(`/api/metrics?since=${since}`);
            since = now;
            for (const point of points) chart.push({ x: point.t, values: point.cpu }, { maxPoints: 60 });
            if (points.length) cpu.update({ value: `${points.at(-1).cpu} %`, tone: points.at(-1).cpu > 85 ? "bad" : points.at(-1).cpu > 70 ? "warn" : "ok" });
            if (failures || status.element.classList.contains("is-neutral")) { status.setStatus("ok"); status.setText("streaming"); }
            failures = 0;
        } catch {
            // the next poll tries again
            if (++failures === 3) { status.setStatus("warning"); status.setText("the API does not answer: trying again"); }
        }
    }
    poll();
    const timer = setInterval(() => { if (!document.hidden) poll(); }, 1000);

    api("/api/hosts?pageSize=1").then(({ total: count }) => total.update({ value: formatNumber(count) })).catch(() => {});
    // the 200 busiest hosts are the first page of the list sorted by CPU
    api("/api/hosts?pageSize=200&sort=cpu&dir=desc").then(({ rows }) => warnings.update({ value: formatNumber(rows.filter(host => host.cpu > 75).length) + "+", note: "among the 200 busiest" })).catch(() => {});

    /* ------------------the pages------------------- */
    const what = block(root, "What is on the other pages", "Every page is one group of components, and the code of every demo is the code you would write.");
    const list = el("ul", { class: "demo-pages" });
    what.append(list);
    for (const [title, entry, text, href] of PAGES) {
        const item = el("li");
        list.append(item);
        const top = el("div", { class: "card-top" });
        for (const name of entry.split(" · ")) generateTag({ parent: top, text: `athena-ui-js/${name}`, accent: true });   // every tag is a real import path (the demo test checks)
        generateCard({ parent: item, content: [top, el("h3", { class: "card-title", text: title }), el("p", { text }), el("a", { text: `Open ${title}`, attrs: { href } })] });
    }

    /* ------------------the facts------------------- */
    const about = block(root, "On this page", "");
    const facts = generateWindow({ parent: about, class: "demo-facts", title: "about:this-page", dots: false });
    generateFacts({
        parent: facts.body, inline: true, items: [
            { term: "Athena UI", description: config.version },
            { term: "Loaded from", description: `${location.origin}/athena/` },
            { term: "Dependencies", description: "none" },
            { term: "Content-Security-Policy", description: "script-src 'self'; style-src 'self': no inline script, no inline style" }
        ]
    });

    return () => {
        clearInterval(timer);
        chart.destroy();
    };
}
