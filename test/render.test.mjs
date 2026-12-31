import { test } from "node:test";
import assert from "node:assert/strict";
import { markdown } from "../src/markdown.mjs";
import { html } from "../src/html.mjs";
function preview(source, meta = null) {
  const parts = [];
  const output = markdown(
    source,
    (a, b) => parts.push(source.slice(a, b)) - 1,
    (url) => (url && !url.startsWith("javascript:") ? "img:" + url : undefined),
    (url) => (url && !url.startsWith("javascript:") ? 0 : undefined),
    meta,
  );
  return { parts, output };
}
test("display delimiters, aligned Chinese text, matrix and math fence", () => {
  const expressions = [
    String.raw`\(x+1\)`,
    String.raw`\[\begin{matrix}1&2\\3&4\end{matrix}\]`,
    "$$\r\n" +
      String.raw`\begin{aligned}a&=b\\c&=\text{中文}\end{aligned}` +
      "\r\n$$",
    "```math\r\nx^2\r\n```",
  ];
  const { parts, output } = preview(
    expressions.join("\r\n\r\n") + "\r\n\r\nafter",
  );
  assert.equal(output.match(/class="formula"/g).length, 4);
  assert.doesNotMatch(output, /class="error"/);
  for (const x of expressions) assert.ok(parts.includes(x));
  assert.equal(parts.at(-1), "after");
});
test("escaped dollars, prices, code spans and code blocks stay literal", () => {
  const { parts, output } = preview(
    "Price $5 and $10, \\$a$ and `$b$`\n\n```js\n$x$\n```\n\n    $c$",
  );
  assert.doesNotMatch(output, /class="formula"/);
  assert.equal(parts.length, 3);
});
test("list items, table pipes, local error and repeated terms", () => {
  const { parts, output } = preview(
    "- a\n- b\n\n|x|y|\n|---|---|\n|$|x|$|$\\badmacro$|\n\n$x$ $x$",
  );
  assert.deepEqual(parts.slice(0, 2), ["- a", "- b"]);
  assert.equal(parts.filter((x) => x === "$x$").length, 2);
  assert.ok(parts.includes("$|x|$"));
  assert.equal(output.match(/class="error"/g).length, 1);
  assert.equal(output.match(/<td>/g).length, 2);
  assert.equal(output.match(/class="katex"/g).length, 3);
});
test("HTML drops active content and never promotes external scripts", () => {
  const page =
    '<meta http-equiv="refresh" content="0"><style>p{color:red}</style><p onload="bad()">ok</p><script src="https://example.invalid/x.js"></script><script>good()</script><iframe srcdoc="bad"></iframe>';
  for (const mode of ["edit", "preview", "run"]) {
    const out = html(
      page,
      () => 1,
      () => "",
      () => 0,
      mode,
      "random",
    );
    assert.doesNotMatch(out, /onload|iframe|example.invalid|refresh/);
    if (mode === "run")
      assert.match(out, /<script nonce="random">good\(\)<\/script>/);
    else assert.doesNotMatch(out, /script/);
  }
});

test("headings get unique slug IDs and populate outline meta", () => {
  const meta = { headings: [] };
  const { output } = preview("# Title\n\n## 中文 标题\n\n## Title\n", meta);
  assert.match(output, /<h1 id="title" data-edit="0">Title<\/h1>/);
  assert.match(output, /<h2 id="中文-标题" data-edit="1">中文 标题<\/h2>/);
  assert.match(output, /<h2 id="title-1" data-edit="2">Title<\/h2>/);
  assert.deepEqual(meta.headings, [
    { level: 1, text: "Title", id: "title" },
    { level: 2, text: "中文 标题", id: "中文-标题" },
    { level: 2, text: "Title", id: "title-1" },
  ]);
});

test("fenced code highlights with copy button and mermaid renders container", () => {
  const src = "```js\nconst x = 1;\n```\n\n```mermaid\ngraph LR\n  A-->B\n```";
  const { output, parts } = preview(src);
  assert.match(output, /class="code-wrap"/);
  assert.match(output, /class="copy-code"/);
  assert.match(output, /hljs-keyword/);
  assert.match(output, /class="mermaid-block"/);
  assert.match(output, /<pre class="mermaid-source">graph LR/);
  assert.equal(parts.length, 2);
});

test("GFM task lists expose exact bracket source offsets", () => {
  const src = "- [ ] Todo\r\n- [x] Done\r\n";
  const { output, parts } = preview(src);
  assert.equal(output.match(/class="task-checkbox"/g)?.length, 2);
  assert.ok(output.includes("checked"));
  assert.ok(parts.includes("[ ]"));
  assert.ok(parts.includes("[x]"));
});

test("GitHub alerts keep blockquote editable as a single block", () => {
  const src = "> [!NOTE]\n> Important detail\n\n> [!WARNING] Watch out";
  const { output, parts } = preview(src);
  assert.match(output, /markdown-alert-note/);
  assert.match(output, /markdown-alert-title">Note<\/p>/);
  assert.match(output, /markdown-alert-warning/);
  assert.match(output, /Watch out/);
  assert.equal(parts.length, 2);
  assert.ok(parts[0].startsWith("> [!NOTE]"));
});

test("YAML frontmatter preserves line offsets for subsequent paragraphs", () => {
  const src = "---\ntitle: Demo\ntags: [a]\n---\n\nHello world\n";
  const { output, parts } = preview(src);
  assert.match(output, /class="frontmatter"/);
  assert.equal(parts[0], "---\ntitle: Demo\ntags: [a]\n---");
  assert.equal(parts[1], "Hello world");
});

test("footnotes render clickable internal anchors", () => {
  const src = "Text[^1]\n\n[^1]: Footnote body";
  const { output } = preview(src);
  assert.match(output, /data-anchor="fn1"/);
  assert.match(output, /data-anchor="fnref1"/);
  assert.match(output, /Footnote body/);
});

test("safe HTML details works both standalone and split across Markdown blocks, while XSS and JSX are neutralized", () => {
  const src = [
    "<details open>",
    "<summary>Expand</summary>",
    "",
    "**Bold** inside details",
    "",
    "</details>",
    "",
    '<details ontoggle="alert(1)"><summary>Inline</summary><script>bad()</script><img src="a.png" onerror="bad()"></details>',
    "",
    "<MyComponent foo={1} />",
  ].join("\n");
  const { output } = preview(src);
  assert.match(output, /<details open data-edit="\d+">/);
  assert.match(output, /<strong>Bold<\/strong> inside details/);
  assert.match(output, /<\/details>/);
  assert.match(output, /src="img:a\.png"/);
  assert.doesNotMatch(output, /ontoggle|onerror|<script|bad\(\)/i);
  assert.match(output, /&lt;MyComponent foo=\{1\} \/&gt;/);
});

test("Markdown links preserve anchors, file:// URLs, titles, and block unsafe schemes", () => {
  const src =
    "[Sec](#intro) [Doc](./a.md) [File](file:///tmp/a.txt#L2) [Blocked](https://blocked.invalid) [Bad](javascript:alert(1))";
  const parts = [];
  const output = markdown(
    src,
    (a, b) => parts.push(src.slice(a, b)) - 1,
    () => undefined,
    (url) => (url.includes("blocked.invalid") ? undefined : 0),
  );
  assert.match(output, /data-anchor="intro"/);
  assert.match(output, /title="#intro"/);
  assert.match(output, /data-link="0"/);
  assert.match(output, /title="\.\/a\.md"/);
  assert.match(output, /title="file:\/\/\/tmp\/a\.txt#L2"/);
  assert.match(output, /data-link-blocked="1"/);
  assert.doesNotMatch(output, /href="javascript:/);
});

test("duplicate heading IDs stay globally unique across collision chains", () => {
  const meta = { headings: [] };
  preview("# a\n\n## a\n\n## a-1\n", meta);
  const ids = meta.headings.map((h) => h.id);
  assert.deepEqual(ids, ["a", "a-1", "a-1-1"]);
});

test("math inside embedded HTML blocks renders instead of leaking placeholders", () => {
  const src = '<div title="$x$">Price $y$</div>\n';
  const { output } = preview(src);
  assert.doesNotMatch(output, /MATH[a-f0-9]+Z/);
  assert.match(output, /title="\$x\$"/);
  assert.match(output, /class="formula"/);
  assert.match(output, /class="katex"/);
});

test("task list checkboxes inside blockquotes resolve exact bracket offsets", () => {
  const src = "> - [ ] quoted task\n";
  const { output, parts } = preview(src);
  assert.match(output, /class="task-checkbox"/);
  assert.ok(parts.includes("[ ]"));
});

test("math in headings yields readable outline text and tables use scroll wrapper", () => {
  const meta = { headings: [] };
  const src = "## Metric $PC25$ Summary\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n> | C | D |\n> |---|---|\n> | 3 | 4 |\n";
  const { output } = preview(src, meta);
  assert.equal(meta.headings[0].text, "Metric PC25 Summary");
  assert.equal(meta.headings[0].id, "metric-pc25-summary");
  assert.match(output, /<div class="table-wrap">\s*<table data-edit="\d+">/);
  assert.equal((output.match(/<div class="table-wrap">/g) || []).length, 2);
  assert.equal((output.match(/<\/div>/g) || []).length, 2);
});
