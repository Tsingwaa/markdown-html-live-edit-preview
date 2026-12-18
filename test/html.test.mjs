import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { html, escapeText } from "../src/html.mjs";
import { textHit } from "../src/page.mjs";
import { readFileSync } from "node:fs";

function inspect(source, mode = "edit") {
  const ranges = [],
    texts = {};
  const output = html(
    source,
    (a, b) => ranges.push([a, b]) - 1,
    () => undefined,
    () => 0,
    mode,
    "n",
    texts,
  );
  const dom = new JSDOM(output);
  return { ranges, texts, output, document: dom.window.document };
}
test("preview and edit share layout, attributes and source offsets", () => {
  const s = readFileSync("test/layout.html", "utf8");
  const { output, document, ranges } = inspect(s);
  assert.equal(output, inspect(s, "preview").output);
  assert.ok(document.querySelector("style").textContent.includes("@media"));
  const hit = document.querySelector(".bar #title");
  assert.equal(
    s.slice(...ranges[Number(hit.dataset.mdhtmlId)]),
    '<h1 id="title">Layout</h1>',
  );
  assert.equal(document.querySelector("#label").dataset.role, "amount");
  assert.equal(
    document.querySelector("input, textarea, iframe, script, [onclick]"),
    null,
  );
});
test("mixed text maps only the hit node, leaving attributes, whitespace and tags intact", () => {
  const source = '<p id="p">\r\n  A &amp; B <i>中</i> 后缀\r\n</p>';
  const { document, texts, ranges } = inspect(source);
  const p = document.querySelector("p");
  const id = textHit(p, p.firstChild, texts);
  assert.equal(source.slice(...ranges[id]), "A &amp; B");
  assert.equal(texts[id].value.slice(texts[id].from, texts[id].to), "A & B");
  assert.equal(source.slice(...ranges[textHit(p, p.lastChild, texts)]), "后缀");
  assert.equal(textHit(p, null, texts), undefined);
  const [a, b] = ranges[id];
  const next = source.slice(0, a) + escapeText("中文 & <em>") + source.slice(b);
  assert.equal(
    next,
    '<p id="p">\r\n  中文 &amp; &lt;em&gt; <i>中</i> 后缀\r\n</p>',
  );
  p.firstChild.data = "unmapped";
  assert.equal(textHit(p, p.firstChild, texts), undefined);
});
test("page markup cannot forge mappings, navigate, submit or embed nested documents", () => {
  const { document } = inspect(
    '<html><head id="head"><style>@import "https://example.invalid/x";</style></head><body><form action="https://example.invalid"><button formaction="x">ok</button></form><p data-mdhtml-id="999" onfocus="bad()">a</p><iframe srcdoc="bad"></iframe><a href="#part">part</a><meta http-equiv="refresh" content="0"><img src="https://example.invalid/a.png"></body></html>',
  );
  assert.equal(
    document.querySelector(
      '[action],[formaction],[onfocus],iframe,[src],[data-mdhtml-id="999"],meta[http-equiv=refresh]',
    ),
    null,
  );
  assert.equal(document.querySelector("a").dataset.mdhtmlAnchor, "part");
  assert.match(
    document.head.firstElementChild.content,
    /default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; base-uri 'none'; form-action 'none'/,
  );
});
test("production bundles omit the Webview test harness", () => {
  for (const file of ["dist/extension.cjs", "dist/client.js"])
    assert.doesNotMatch(
      readFileSync(file, "utf8"),
      /measurePreview|probe\.js|Preview receipt|__TEST__/,
    );
});
