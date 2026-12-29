// Makes the package as it is published (ATH-95):
//
//   staging/            a copy of the repository's files, with the comments taken out of src/**/*.js: run the tests in here
//                       (staging/node_modules is a link to the repository's)
//   staging/_pack/      the tarball `npm publish <file> --ignore-scripts` takes, and its sha512 ("integrity")
//
//   npm run build:package
//
// The tarball is unpacked again and every file in it is compared with the sources: nothing but src, types, docs and the files npm always
// adds, each one byte for byte the source (JavaScript of src: the source without comments). Packing twice gives the same digest.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { stripComments } from "./strip-comments.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "staging");
const published = path => /^src\/.*\.js$/.test(path);
const run = (command, args, cwd) => execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
const files = run("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], root).split("\0").filter(Boolean);
for (const path of files) {
    const from = join(root, path);
    if (!lstatSync(from).isFile()) throw new Error(`${path} is not a plain file`);
    mkdirSync(dirname(join(out, path)), { recursive: true });
    if (published(path)) writeFileSync(join(out, path), stripComments(readFileSync(from, "utf8"), path));
    else copyFileSync(from, join(out, path));
}
// the tests in staging/ use the tools installed for the repository (not part of the package: "files" of package.json)
if (existsSync(join(root, "node_modules"))) symlinkSync(join(root, "node_modules"), join(out, "node_modules"), "dir");
if (run("git", ["status", "--porcelain"], root).trim()) {
    if (process.env.CI) throw new Error("there are uncommitted changes: the package has to be the commit");
    console.warn("WARNING: there are uncommitted changes. Do not publish this build.");
}

const pack = join(out, "_pack");
mkdirSync(pack);
const [{ filename, integrity, entryCount }] = JSON.parse(run("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", pack], out));

const check = mkdtempSync(join(tmpdir(), "athena-pack-"));
try {
    run("tar", ["-xzf", join(pack, filename), "-C", check], root);
    const inside = join(check, "package");
    const walk = folder => readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
        const path = join(folder, entry.name);
        if (entry.isDirectory()) return walk(path);
        if (!entry.isFile()) throw new Error(`${path} in the package is not a plain file`);
        return [relative(inside, path).replace(/\\/g, "/")];
    });
    const packed = walk(inside);
    for (const path of packed) {
        if (!/^(src|types|docs)\//.test(path) && !["package.json", "README.md", "LICENSE"].includes(path)) throw new Error(`unexpected file in the package: ${path}`);
        const source = readFileSync(join(root, path));
        const expected = published(path) ? Buffer.from(stripComments(source.toString("utf8"), path)) : source;
        if (!readFileSync(join(inside, path)).equals(expected)) throw new Error(`${path} in the package is not what the source gives`);
    }
    if (packed.length !== entryCount) throw new Error(`the package has ${packed.length} files, npm said ${entryCount}`);
} finally {
    rmSync(check, { recursive: true, force: true });
}

const sha512 = createHash("sha512").update(readFileSync(join(pack, filename))).digest("base64");
if (`sha512-${sha512}` !== integrity) throw new Error("the digest of the tarball is not the one npm gave");
writeFileSync(join(pack, "integrity.txt"), `${integrity}  ${filename}\n`);
console.log(`staging/_pack/${filename}: ${entryCount} files, checked against the sources\n${integrity}`);
