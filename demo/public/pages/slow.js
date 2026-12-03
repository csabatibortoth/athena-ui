import { generatePageHeader } from "/athena/components.js";
import { el } from "/athena/dom.js";

// A page that waits a second for its "data" before it draws: opened from the Navigation page with and without keepPage (ATH-52)
export default async function slow(context, { app }) {
    await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, 1000);
        context.signal?.addEventListener("abort", () => { clearTimeout(timer); reject(new DOMException("given up", "AbortError")); });
    });
    const root = app.wrapper;        // with keepPage this is context.outlet: the page is drawn off the screen, then it takes the old one's place
    generatePageHeader({ parent: root, title: "A slow page", description: "It waited one second for its data before it drew anything." });
    root.append(el("p", {}, "Go ", el("a", { attrs: { href: "#/navigation" }, text: "back to the Navigation page" }), " and try the other button."));
}
