import { build } from "esbuild";
import {
  cpSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
} from "node:fs";
mkdirSync("dist", { recursive: true });
const result = await build({
  entryPoints: ["src/extension.mjs"],
  platform: "node",
  target: "node20",
  bundle: true,
  external: ["vscode"],
  outfile: "dist/extension.cjs",
  metafile: true,
});
for (const file of ["fonts", "katex.min.css"])
  cpSync("node_modules/katex/dist/" + file, "dist/" + file, {
    recursive: true,
  });
for (const file of ["client.js", "editor.css"])
  cpSync("src/" + file, "dist/" + file);
const packages = new Set(
  Object.keys(result.metafile.inputs)
    .filter((p) => p.includes("node_modules/"))
    .map((p) => p.replace(/(.*node_modules\/(?:@[^/]+\/)?[^/]+).*/, "$1")),
);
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
writeFileSync("dist/ThirdPartyNotices.txt", notices);
