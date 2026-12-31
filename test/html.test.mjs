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

test("static SVG diagrams preserve geometry, arrow references and editable labels", () => {
  const svg = `<svg viewBox="0 0 120 60" aria-labelledby="heading">
    <title id="heading">Model</title>
    <defs><marker id="arrow" markerWidth="6" refX="4" orient="auto">
      <path d="M0 0L4 2L0 4z" fill="#475569"/></marker></defs>
    <g transform="translate(2 1)"><rect width="48" height="30" rx="2"/>
    <path d="M48 15H100" marker-end="url(#arrow)" stroke="#333"/>
    <text x="10" y="20">A &amp; B</text></g></svg>`;
  const source = "<figure>" + svg + "<figcaption>Result</figcaption></figure>";
  const { document, ranges, texts, output } = inspect(source);
  assert.equal(output, inspect(source, "preview").output);
  const root = document.querySelector("svg");
  assert.equal(root?.getAttribute("viewBox"), "0 0 120 60");
  assert.equal(root.querySelector("marker").getAttribute("refX"), "4");
  assert.equal(
    root.querySelector("g path").getAttribute("marker-end"),
    "url(#arrow)",
  );
  assert.equal(root.querySelector("rect").getAttribute("rx"), "2");
  const label = root.querySelector("text");
  assert.equal(
    source.slice(...ranges[textHit(label, label.firstChild, texts)]),
    "A &amp; B",
  );
  assert.equal(source.slice(...ranges[root.dataset.mdhtmlId]), svg);
});

test("SVG excludes active elements, external references and forged edit IDs in every mode", () => {
  const source = `<svg onload="bad()"><script>bad()</script>
    <foreignObject><div><script>bad()</script></div></foreignObject>
    <animate attributeName="href"/><set attributeName="href"/>
    <image href="https://example.invalid/a.png"/><use xlink:href="bad"/>
    <g data-mdhtml-id="999" onclick="bad()">
      <path fill="url(https://example.invalid/a)" stroke="url(//example.invalid/a)"
        style="fill:url(//example.invalid)" marker-end="url(javascript:bad)"/>
      <text xlink:href="bad" href="bad">ok</text>
    </g></svg>`;
  for (const mode of ["preview", "edit", "run"]) {
    const { document } = inspect(source, mode);
    const svg = document.querySelector("svg");
    assert.equal(svg?.textContent.trim(), "ok");
    assert.doesNotMatch(
      svg.outerHTML,
      /bad|https:|invalid|999|href|animate|<set|<use|<image|foreignObject|<script|onclick|onload/i,
    );
  }
});

test("HTML accepts embedded bitmap data but rejects active data and remote paths", () => {
  const bitmap = "data:image/png;base64,iVBORw0KGgo=";
  const { document } = inspect(`<img src="${bitmap}">
    <img src="data:image/svg+xml;base64,PHN2Zy8+"><img src="data:text/html,abc">
    <img src="https://example.invalid/a.png"><img src="../secret.png">`);
  assert.deepEqual(
    [...document.querySelectorAll("img[src]")].map((n) =>
      n.getAttribute("src"),
    ),
    [bitmap],
  );
  assert.match(document.querySelector("meta").content, /img-src data:;/);
});

test("local stylesheet links are inlined safely and remote links stay dropped", () => {
  const source =
    '<html><head><link rel="stylesheet" href="theme.css"><link rel="stylesheet" href="https://example.invalid/r.css"></head><body><p>ok</p></body></html>';
  const styles = [];
  const output = html(
    source,
    () => 0,
    () => undefined,
    () => 0,
    "preview",
    "n",
    null,
    (href) => {
      styles.push(href);
      return href === "theme.css" ? "p { color: navy; }" : undefined;
    },
  );
  const doc = new JSDOM(output).window.document;
  assert.deepEqual(styles, ["theme.css", "https://example.invalid/r.css"]);
  assert.equal(doc.querySelectorAll("link[rel=stylesheet]").length, 0);
  assert.equal(doc.querySelector("style")?.textContent, "p { color: navy; }");
});

test("expanded static SVG supports filters and patterns while blocking active tags", () => {
  const svg = `<svg viewBox="0 0 100 40">
    <defs>
      <filter id="sh" filterUnits="userSpaceOnUse"><feDropShadow stdDeviation="2" flood-color="#000" flood-opacity="0.2"/></filter>
      <pattern id="pat" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#ccc"/></pattern>
    </defs>
    <rect width="80" height="30" fill="url(#pat)" filter="url(#sh)"/>
    <rect width="10" height="10" filter="url(https://example.invalid/f)"/>
    <use href="#sh"/><image href="https://example.invalid/x.png"/>
  </svg>`;
  const { document, output } = inspect(svg);
  const root = document.querySelector("svg");
  assert.match(output, /<feDropShadow\b/);
  assert.ok(root.querySelector("feDropShadow, fedropshadow"));
  assert.ok(root.querySelector("pattern"));
  assert.equal(root.querySelectorAll("rect")[1].getAttribute("filter"), "url(#sh)");
  assert.equal(root.querySelectorAll("rect")[2].getAttribute("filter"), null);
  assert.equal(root.querySelector("use, image"), null);
});

test("local stylesheet containing </style> is rejected to prevent breakout", () => {
  const source =
    '<html><head><link rel="stylesheet" href="evil.css"></head><body><p>ok</p></body></html>';
  const output = html(
    source,
    () => 0,
    () => undefined,
    () => 0,
    "preview",
    "n",
    null,
    () => "p{color:red}</style><img src=x>",
  );
  const doc = new JSDOM(output).window.document;
  assert.equal(doc.querySelector("style"), null);
  assert.equal(doc.querySelector("img"), null);
});

test("SVG strips internal editor data attributes", () => {
  const svg =
    '<svg viewBox="0 0 20 20"><rect width="10" height="10" data-edit="1" data-link="2" data-anchor="x" data-check="3" data-safe="ok"/></svg>';
  const { document } = inspect(svg);
  const rect = document.querySelector("rect");
  for (const attr of ["data-edit", "data-link", "data-anchor", "data-check"])
    assert.equal(rect.getAttribute(attr), null);
  assert.equal(rect.getAttribute("data-safe"), "ok");
});

test("table sizing keeps mixed HTML text offsets and author widths intact", async () => {
  const { prepareTables } = await import("../src/tables.mjs");
  const source = '<table><tr><td>A &amp; B <b>姓名</b> 后缀</td></tr></table>' +
    '<table><tr><td width="100">custom</td></tr></table>';
  const { document, texts, ranges } = inspect(source);
  prepareTables(document);
  const cell = document.querySelector("td");
  const block = cell.querySelector("[data-mdhtml-cell]");
  const id = textHit(cell, block.lastChild, texts);
  assert.equal(source.slice(...ranges[id]), "后缀");
  assert.equal(textHit(cell, null, texts), undefined);
  assert.equal(document.querySelectorAll(".table-wrap").length, 1);
  assert.equal(document.querySelector("[width]").firstElementChild, null);
});
