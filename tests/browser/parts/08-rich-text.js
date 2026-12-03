// Browser tests: rich text. Loaded by ../suite.js, run by `npm run test:browser`.
import { test, assert, equal, $1, A } from "../harness.js";

/* ------------------RICH TEXT------------------- */

test("rich text: unsafe markup never survives", () => {
    const rich = A.generateRichText({
        parent: "wrapper", label: "Notes",
        value: '<p onclick="x()" style="color:red">Hi<script>alert(1)<\/script><img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a> <a href="https://ok.example/">good</a></p><iframe src="//evil"></iframe><style>p{}</style>'
    });
    const html = rich.getValue();
    assert(!/script|onclick|onerror|style|iframe|<img|javascript:/i.test(html), `unsafe markup left: ${html}`);
    assert(html.includes("Hi") && html.includes('href="https://ok.example/"') && html.includes('rel="noopener noreferrer"'), `lost safe content: ${html}`);
    equal(A.sanitizeHtml('<div>a</div><b>b</b>'), "<p>a</p><strong>b</strong>");
    equal(A.sanitizeHtml('<a href="//evil.com">x</a>'), "<a>x</a>");
    equal(rich.editor.getAttribute("aria-labelledby"), $1(".field-label").id);
});

test("sanitizer: malformed markup, namespaces, clobbering names, and URL schemes", () => {
    const hostile = [
        '<p>safe</p></body><script>window.__sanitizerRan = true</script><p>still safe',
        '<svg><a xlink:href="javascript:alert(1)">svg text</a><foreignObject><img src=x onerror=alert(1)></foreignObject></svg><math><mi>x</mi></math><p>math-safe</p>',
        '<form id="document" name="forms"><input name="location"></form><div id="__proto__" name="constructor">kept text</div>',
        '<p><a href="java&#x09;script:alert(1)" id="location" name="__proto__">bad scheme</a>' +
            '<a href="data:text/html,unsafe">data</a><a href="vbscript:msgbox(1)">vbscript</a>' +
            '<a href="//evil.example/path">protocol-relative</a><a href="/safe/path">relative</a></p>',
    ];

    delete window.__sanitizerRan;
    const output = hostile.map(input => A.sanitizeHtml(input)).join("");
    equal(window.__sanitizerRan, undefined, "malformed input executed script");
    assert(!/<(?:script|svg|math|form|input|foreignObject)\b/i.test(output), `dangerous element survived: ${output}`);
    assert(!/\s(?:on[a-z]+|id|name|xlink:href)=/i.test(output), `unsafe or clobbering attribute survived: ${output}`);
    assert(!/(?:javascript|vbscript|data):|\/\/evil\.example/i.test(output), `unsafe URL survived: ${output}`);
    assert(output.includes("still safe") && output.includes("math-safe") && output.includes("kept text"), `safe text was lost: ${output}`);
    assert(output.includes('<a href="/safe/path"'), `safe relative URL was lost: ${output}`);
});

test("sanitizer: resource-bearing elements are removed", () => {
    const resource = `${location.origin}/__sanitizer_resource_probe?from=strict-suite`;
    const output = A.sanitizeHtml(
        `<img src="${resource}"><iframe src="${resource}"></iframe><video poster="${resource}"></video>` +
        `<object data="${resource}"></object><embed src="${resource}">`
    );
    assert(!/<(?:img|iframe|video|object|embed)\b/i.test(output), `resource-bearing element survived: ${output}`);
});

test("rich text: toolbar formats the selection and reports the state", () => {
    const changes = [];
    const rich = A.generateRichText({ parent: "wrapper", value: "<p>Hello world</p>", onChange: html => changes.push(html) });
    rich.editor.focus();
    const range = document.createRange();
    range.selectNodeContents($1("p", rich.editor));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    $1(".rt-bold", rich.element).click();
    equal(rich.getValue(), "<p><strong>Hello world</strong></p>");
    equal($1(".rt-bold", rich.element).getAttribute("aria-pressed"), "true");
    assert(changes.length > 0, "onChange not called");
    $1("[aria-label='Bulleted list']", rich.element).click();
    assert(rich.getValue().includes("<ul>"), `list not created: ${rich.getValue()}`);
});

test("rich text: paste is sanitized, empty content reads as empty", () => {
    const rich = A.generateRichText({ parent: "wrapper", placeholder: "Write..." });
    equal(rich.getValue(), "");
    assert(rich.editor.classList.contains("rt-empty"), "placeholder state");
    rich.editor.focus();
    const range = document.createRange();
    range.selectNodeContents(rich.editor);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    const data = new DataTransfer();
    data.setData("text/html", '<p>pasted</p><script>alert(1)<\/script><span style="color:red" onclick="x()">!</span>');
    data.setData("text/plain", "pasted!");
    rich.editor.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    const html = rich.getValue();
    assert(html.includes("pasted") && !/script|style|onclick/.test(html), `paste not cleaned: ${html}`);
    assert(!rich.editor.classList.contains("rt-empty"), "still marked empty");
    A.generateRichText({ parent: "wrapper", value: "<p><br></p>" });
});
