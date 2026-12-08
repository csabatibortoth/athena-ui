// The Wizard page: generateWizard and showWizardDialog (athena-ui-js/wizard).

import { generateWizard, showWizardDialog } from "/athena/wizard.js";
import { generateButton } from "/athena/forms.js";
import { generatePageHeader } from "/athena/components.js";
import { el } from "/athena/dom.js";
import { block, code } from "/util.js";

const steps = () => [
    { id: "server", title: "Server", description: "The machine to set up.", fields: [{ name: "host", label: "Host name", required: true, trim: true }, { name: "role", label: "Role", type: "select", options: ["web", "database"], value: "web" }] },
    { id: "mail", title: "Notices", skippable: true, fields: [{ name: "mail", label: "E-mail for notices", type: "email", required: true }] },
    { id: "security", title: "Security", show: values => values.role === "web", fields: [{ name: "https", label: "Use HTTPS", type: "switch", value: true }] }
];

export default async function wizard(context, { app }) {
    const root = app.wrapper;
    generatePageHeader({ parent: root, title: "Wizard", description: "A task in several steps: validated step by step, with a review at the end. Going back loses nothing." });

    const inline = block(root, "In the page", "The Notices step can be skipped; Security is there only for a web server.");
    const result = el("p", { class: "demo-note", attrs: { role: "status" } });
    const setup = generateWizard({
        parent: inline, label: "Set up a server", summary: true, headingLevel: 3, steps: steps(),
        onFinish: values => { result.textContent = `Finished: ${JSON.stringify(values)}`; }
    });
    setup.element.id = "wizard-inline";
    inline.append(result);
    code(inline, [
        "import { generateWizard } from \"athena-ui-js/wizard\";",
        "",
        "generateWizard({",
        "    parent: \"#setup\", summary: true,",
        "    steps: [{ title: \"Server\", fields: [{ name: \"host\", label: \"Host name\", required: true }] }, ...],",
        "    onFinish: values => api.setup(values)",
        "});"
    ].join("\n"));

    const dialog = block(root, "In a dialog", "The same steps. Leaving after you typed something asks first.");
    generateButton({ parent: dialog, id: "wizard-dialog", text: "Open the wizard", onclick: () => showWizardDialog({ title: "Add a server", steps: steps(), summary: true }) });
}
