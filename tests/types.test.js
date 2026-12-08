import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

test("every entry point of package.json has a type definition file that exists", () => {
    for (const [key, target] of Object.entries(pkg.exports)) {
        if (typeof target === "string") continue;
        if (key.includes("*")) {
            // a pattern ("./locales/*"): every file behind it has its definition
            const [folder, end] = target.default.split("*");
            for (const name of readdirSync(new URL(`../${folder}`, import.meta.url)).filter(file => file.endsWith(end))) {
                const types = target.types.replace("*", name.slice(0, -end.length));
                assert.ok(existsSync(new URL(`../${types}`, import.meta.url)), `${key}: ${types} is missing (run npm run types)`);
            }
            continue;
        }
        assert.ok(existsSync(new URL(`../${target.types}`, import.meta.url)), `${key}: ${target.types} is missing (run npm run types)`);
        assert.ok(existsSync(new URL(`../${target.default}`, import.meta.url)), `${key}: ${target.default} is missing`);
    }
    assert.ok(existsSync(new URL(`../${pkg.types}`, import.meta.url)));
});

test("an application written in TypeScript compiles against the definitions", t => {
    const tsc = fileURLToPath(new URL("../node_modules/typescript/bin/tsc", import.meta.url));
    if (!existsSync(tsc)) return t.skip("typescript is not installed (npm install)");
    const result = spawnSync(process.execPath, [tsc, "-p", "tsconfig.consumer.json"], { cwd: root, encoding: "utf8" });
    assert.equal(result.status, 0, result.stdout + result.stderr);
});
