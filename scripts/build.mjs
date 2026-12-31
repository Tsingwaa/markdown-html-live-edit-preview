import { build } from "esbuild";
import {
  cpSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
} from "node:fs";
const testing = process.argv.includes("--test");
const root = testing ? ".vscode-test/extension" : ".";
const dist = root + "/dist";
const define = { __TEST__: String(testing) };
mkdirSync(dist, { recursive: true });
if (testing) {
  cpSync("package.json", root + "/package.json");
  cpSync("test/probe.js", root + "/test/probe.js");
}
await build({
  entryPoints: ["src/client.js"],
  bundle: true,
  platform: "browser",
  target: "es2022",
  outfile: dist + "/client.js",
  define,
  minifySyntax: true,
});
const result = await build({
  entryPoints: ["src/extension.mjs", "src/markdown.mjs", "src/html.mjs"],
  platform: "node",
  target: "node20",
  bundle: true,
  external: ["vscode", "./html.cjs", "./markdown.cjs"],
  outdir: dist,
  outExtension: { ".js": ".cjs" },
  define,
  minifySyntax: true,
  metafile: true,
});
for (const file of ["fonts", "katex.min.css"])
  cpSync("node_modules/katex/dist/" + file, dist + "/" + file, {
    recursive: true,
  });
cpSync("node_modules/mermaid/dist/mermaid.min.js", dist + "/mermaid.min.js");
cpSync("src/editor.css", dist + "/editor.css");
const packages = new Set(
  Object.keys(result.metafile.inputs)
    .filter((p) => p.includes("node_modules/"))
    .map((p) => p.replace(/(.*node_modules\/(?:@[^/]+\/)?[^/]+).*/, "$1")),
);
packages.add("node_modules/mermaid");
let notices = "";
for (const dir of [...packages].sort()) {
  const { name, version } = JSON.parse(readFileSync(dir + "/package.json"));
  const files = readdirSync(dir).filter((f) => /^licen[sc]e/i.test(f));
  if (!files.length) throw Error("Missing license: " + dir);
  notices +=
    name +
    " " +
    version +
    "\n" +
    files.map((f) => readFileSync(dir + "/" + f, "utf8")).join("\n") +
    "\n\n";
}
writeFileSync(dist + "/ThirdPartyNotices.txt", notices);
