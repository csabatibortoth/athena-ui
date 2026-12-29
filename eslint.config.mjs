// Only the three rules that catch real breakage (duplicate const, a misspelt or missing name, dead code): not a style checker (ATH-78).
import globals from "globals";

export default [
    { ignores: ["demo/dist/**", "staging/**", "types/**", "node_modules/**"] },
    {
        files: ["**/*.js", "**/*.mjs"],
        languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: { ...globals.browser, ...globals.node } },
        rules: {
            "no-redeclare": "error",
            "no-undef": "error",
            "no-unused-vars": ["error", { args: "none", caughtErrors: "none", ignoreRestSiblings: true }]
        }
    }
];
