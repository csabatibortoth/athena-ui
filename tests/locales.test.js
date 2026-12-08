// The language files of athena-ui-js/locales/<code> (ATH-87): every one has every text, with the same placeholders and the plural forms.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";

const src = new URL("../src/", import.meta.url);

// The English texts, read from the sources: the core ones, and those the media player and the wizard keep to themselves
function english(file, start) {
    const source = readFileSync(new URL(file, src), "utf8");
    const from = source.indexOf(start) + start.length - 1;
    let depth = 0, quote = null, at = from;
    for (; at < source.length; at++) {
        const char = source[at];
        if (quote) {
            if (char === "\\") at++;
            else if (char === quote) quote = null;
        } else if (char === '"' || char === "'" || char === "`") quote = char;
        else if (char === "{") depth++;
        else if (char === "}" && !--depth) break;
    }
    return Function(`return (${source.slice(from, at + 1)})`)().en;
}
const prefixed = (prefix, texts) => Object.fromEntries(Object.entries(texts).map(([key, text]) => [`${prefix}.${key}`, text]));
const en = {
    ...english("libs/core/i18n.js", "const messages = {"),
    ...prefixed("media", english("libs/hephaestus/mediaGenerator/mediaPlayer.js", "const TEXTS = {")),
    ...prefixed("wizard", english("libs/hephaestus/wizardGenerator/wizard.js", "const TEXTS = {"))
};
const placeholders = text => [...new Set(String(text).match(/\{[^}]+\}/g) ?? [])].sort().join();
const names = text => placeholders(text).replace(/:\w+/g, "");

describe("the language files", () => {
    const files = readdirSync(new URL("locales/", src)).filter(name => name.endsWith(".js"));
    for (const file of files) {
        test(file, async () => {
            const code = file.slice(0, -3);
            const texts = (await import(new URL(`locales/${file}`, src))).default;
            assert.deepEqual(Object.keys(texts).sort(), Object.keys(en).sort(), "the same keys as English");
            for (const [key, text] of Object.entries(texts)) {
                const plural = typeof en[key] !== "string";
                assert.equal(typeof text !== "string", plural, `${key}: plural forms where English has them`);
                if (plural) {
                    for (const category of new Intl.PluralRules(code).resolvedOptions().pluralCategories) {
                        // "many" of the Romance languages is only for millions: "other" serves it
                        if (category !== "many" || !["ca", "es", "fr", "it", "pt"].includes(code)) assert.ok(text[category] ?? (category === "other"), `${key}: the form "${category}"`);
                    }
                }
                if (!plural) {
                    assert.ok(text.trim(), `${key} is empty`);
                    assert.equal(placeholders(text), placeholders(en[key]), `${key}: placeholders`);
                    continue;
                }
                // every plural form on its own; "one" may be {count} and the others {count:number}, so the names are compared
                for (const [category, form] of Object.entries(text)) {
                    assert.ok(form.trim(), `${key}.${category} is empty`);
                    const found = names(form);
                    // the empty state says it in words ("No cards") and needs no number
                    if (en[key]["0"] && (category === "0" || category === "zero") && !found) continue;
                    assert.equal(found, names(en[key].other), `${key}.${category}: placeholders`);
                }
            }
        });
    }

    test("the empty board says it in words, 1 and 2 are counted, in every language", async () => {
        const { addMessages, setLocale, translate, getLocale } = await import(new URL("libs/core/i18n.js", src));
        const before = getLocale();
        for (const code of ["en", "hu", ...files.map(file => file.slice(0, -3))]) {
            if (!["en", "hu"].includes(code)) addMessages(code, (await import(new URL(`locales/${code}.js`, src))).default);
            setLocale(code);
            const [none, one, two] = [0, 1, 2].map(count => translate("board.count", { count }));
            assert.ok(!/[0-9{}]/.test(none), `${code}: 0 gives "${none}"`);
            for (const text of [one, two]) assert.ok(!/[{}]/.test(text) && text !== none, `${code}: "${text}"`);
        }
        setLocale(before);
    });
});
