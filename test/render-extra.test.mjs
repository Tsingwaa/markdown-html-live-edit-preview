import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFragment } from "parse5";
import { markdown } from "../src/markdown.mjs";

function preview(source, options = {}) {
  const parts = [];
  const meta = { headings: [] };
  const links = [];
  const images = [];
  const output = markdown(
    source,
    (start, end) => parts.push(source.slice(start, end)) - 1,
    (url) => {
      images.push(url);
      return options.image ? options.image(url) : "img:" + url;
    },
    (url) => {
      const id = links.push(url) - 1;
      return options.link ? options.link(url) : id;
    },
    meta,
  );
  return { parts, output, headings: meta.headings, links, images };
}

test("image alternative text contributes to heading labels and anchors", () => {
  const source = "# ![Architecture *diagram*](diagram.png) overview";
  const { output, headings, parts } = preview(source);
  assert.deepEqual(headings, [
    { level: 1, text: "Architecture diagram overview", id: "architecture-diagram-overview" },
  ]);
  assert.match(output, /alt="Architecture diagram"/);
  assert.deepEqual(parts, [source]);
});

test("multiline Setext headings preserve word boundaries in the outline", () => {
  const source = "First line  \nsecond line\nthird line\n---";
  const { headings, output, parts } = preview(source);
  assert.deepEqual(headings, [
    { level: 2, text: "First line second line third line", id: "first-line-second-line-third-line" },
  ]);
  assert.match(output, /First line<br>\nsecond line\nthird line/);
  assert.deepEqual(parts, [source]);
});

test("CR line endings preserve source ranges and shield fenced code from math", () => {
  const code = "```txt\r$x$\r```";
  const { parts, output } = preview("a\rb\r\r" + code + "\r\rc");
  assert.deepEqual(parts, ["a\rb", code, "c"]);
  assert.match(output, /<p data-edit="2">c<\/p>/);
  assert.match(output, /\$x\$/);
  assert.doesNotMatch(output, /class="formula"/);
});

test("empty YAML frontmatter remains editable and keeps following offsets", () => {
  for (const newline of ["\n", "\r\n", "\r"]) {
    const opening = ["---", "---"].join(newline);
    const source = opening + newline + newline + "after";
    const { parts, output } = preview(source);
    assert.deepEqual(parts, [opening, "after"]);
    assert.match(output, /class="frontmatter".*<pre><code><\/code><\/pre>/);
    assert.match(output, /<p data-edit="1">after<\/p>/);
  }
});

test("escaped and entity-encoded GitHub alert markers stay literal", () => {
  const { output, parts } = preview(
    "> \\[!NOTE] escaped\n\n> &#91;!TIP] entity\n\n> [!WARNING] actual",
  );
  assert.equal(output.match(/class="markdown-alert /g)?.length, 1);
  assert.match(output, /\[!NOTE\] escaped/);
  assert.match(output, /\[!TIP\] entity/);
  assert.match(output, /markdown-alert-warning/);
  assert.deepEqual(parts, ["> \\[!NOTE] escaped", "> &#91;!TIP] entity", "> [!WARNING] actual"]);
});

test("nested blockquotes render alert titles without adding nested edit ranges", () => {
  const source = "> Context\n>\n> > [!TIP]\n> > Nested advice";
  const { parts, output } = preview(source);
  assert.deepEqual(parts, [source]);
  assert.equal(output.match(/data-edit=/g)?.length, 1);
  assert.match(output, /<blockquote class="markdown-alert markdown-alert-tip">/);
  assert.match(output, /<p class="markdown-alert-title">Tip<\/p>/);
  assert.match(output, /<p>Nested advice<\/p>/);
});

test("an unclosed frontmatter candidate with many CRLF lines renders as Markdown", () => {
  const lines = "ordinary line\r\n".repeat(1000);
  const { parts, output } = preview("---\r\n\r\n" + lines);
  assert.deepEqual(parts, ["---", lines.trimEnd()]);
  assert.match(output, /^<hr data-edit="0">\n<p data-edit="1">ordinary line/);
  assert.doesNotMatch(output, /class="frontmatter"/);
});

test("task checkboxes support a description on a continuation line", () => {
  const source = "- [ ]\r\n  **Continue here**\r\n- [x]ordinary";
  const { parts, output } = preview(source);
  assert.deepEqual(parts, ["- [ ]\r\n  **Continue here**", "[ ]", "- [x]ordinary"]);
  assert.match(output, /data-check="1"[^>]*> <strong>Continue here<\/strong>/);
  assert.match(output, /\[x\]ordinary/);
});

test("task checkboxes expose their description as an accessible name", () => {
  const { output, parts } = preview('- [X] **Fix** "A&B" $x$\n- [ ] ![diagram](a.png)');
  assert.match(output, /aria-label="Fix &quot;A&amp;B&quot; \$x\$" checked/);
  assert.match(output, /aria-label="diagram"/);
  assert.ok(parts.includes("[X]"));
  assert.ok(parts.includes("[ ]"));
});

test("indented code blocks show the copy action with their original contents", () => {
  const source = "    <example>\n    $x$\n\n>     &nested";
  const { parts, output } = preview(source);
  assert.deepEqual(parts, ["    <example>\n    $x$", ">     &nested"]);
  assert.equal(output.match(/class="copy-code"/g)?.length, 2);
  assert.match(output, /<div class="code-wrap" data-edit="0">/);
  assert.match(output, /<code class="hljs">&lt;example&gt;\n\$x\$\n<\/code>/);
  assert.match(output, /<div class="code-wrap"><div class="code-bar">/);
  assert.match(output, /<code class="hljs">&amp;nested\n<\/code>/);
});

test("Pandoc fenced language classes enable syntax highlighting", () => {
  const src = '~~~{.python #example label="Do not emit"}\nprint(1)\n~~~';
  const { output, parts } = preview(src);
  assert.deepEqual(parts, [src]);
  assert.match(output, /class="code-lang">python<\/span>/);
  assert.match(output, /class="hljs language-python"/);
  assert.match(output, /class="hljs-built_in">print<\/span>/);
  assert.doesNotMatch(output, /Do not emit|id="example"/);
});

test("math and Mermaid fences accept trailing info and Pandoc language classes", () => {
  const diagram = "~~~mermaid example\ngraph LR\nA-->B\n~~~";
  const math = "~~~{.math #equation}\nx^2\n~~~";
  const { output, parts } = preview(diagram + "\n\n> " + math.replaceAll("\n", "\n> "));
  assert.match(output, /class="mermaid-block" data-edit="0"/);
  assert.match(output, /<pre class="mermaid-source">graph LR\nA--&gt;B<\/pre>/);
  assert.match(output, /class="formula"/);
  assert.doesNotMatch(output, /class="error"|language-math|language-mermaid/);
  assert.equal(parts[0], diagram);
});

test("Dockerfile fenced blocks highlight commands from the bundled grammar", () => {
  const source = "```dockerfile\nFROM alpine\nRUN echo ready\n```";
  const { parts, output } = preview(source);
  assert.deepEqual(parts, [source]);
  assert.match(output, /class="hljs language-dockerfile"/);
  assert.match(output, /<span class="hljs-keyword">FROM<\/span>/);
  assert.match(output, /<span class="hljs-keyword">RUN<\/span>/);
});

test("R Markdown and Quarto chunk language markers highlight source as static code", () => {
  const source = "```{r example, echo=FALSE}\nprint(1)\n```\n\n```{python}\nreturn 2\n```";
  const { output } = preview(source);
  assert.match(output, /class="hljs language-r"/);
  assert.match(output, /class="hljs language-python"/);
  assert.match(output, /<span class="hljs-keyword">return<\/span>/);
  assert.doesNotMatch(output, /echo=FALSE/);
});

test("footnotes expose their number and distinguish repeated backlinks", () => {
  const { output } = preview("Read[^example] and reread[^example].\n\n[^example]: The note.");
  assert.equal(output.match(/aria-label="Footnote 1"/g)?.length, 2);
  assert.match(output, /data-anchor="fnref1".*aria-label="Back to reference 1 for footnote 1"/);
  assert.match(output, /data-anchor="fnref1:1".*aria-label="Back to reference 2 for footnote 1"/);
});

test("dollar-delimited text in Markdown link and image destinations remains literal", () => {
  const source =
    '[link][id] ![image](a$x$.png "Image $y$")\n\n[id]: a$x$.md "Link $z$"';
  const { output, links, images, parts } = preview(source);
  assert.deepEqual(links, ["a$x$.md"]);
  assert.deepEqual(images, ["a$x$.png"]);
  assert.match(output, /title="Link \$z\$"/);
  assert.match(output, /title="Image \$y\$"/);
  assert.deepEqual(parts, [source.split("\n\n")[0]]);
  assert.doesNotMatch(output, /class="formula"|MATH[a-f0-9]+Z/);
});

test("HTML link and image resolvers receive literal attribute values with dollars", () => {
  const source = '<div><a href="ref$x$.md">Read</a><img src="a$y$.png" alt="Try $z$"></div>';
  const { output, images, links, parts } = preview(source);
  assert.deepEqual(images, ["a$y$.png"]);
  assert.deepEqual(links, ["ref$x$.md"]);
  assert.match(output, /title="ref\$x\$\.md"/);
  assert.match(output, /alt="Try \$z\$"/);
  assert.deepEqual(parts, [source]);
  assert.doesNotMatch(output, /class="formula"|MATH[a-f0-9]+Z/);
});

test("Markdown image alt text keeps literal formulas for assistive technology", () => {
  const source = "![A *curve* $y=x^2$](plot.png) and $y=x^2$.";
  const { output, parts } = preview(source);
  assert.match(output, /alt="A curve \$y=x\^2\$"/);
  assert.equal(output.match(/class="formula"/g)?.length, 1);
  assert.deepEqual(parts, [source, "$y=x^2$"]);
  assert.doesNotMatch(output, /MATH[a-f0-9]+Z/);
});

test("only equal backtick runs shield math as Markdown code spans", () => {
  const source = "`a`` $x$ ```b\n\n``a``` $y$ ``b";
  const { parts, output } = preview(source);
  assert.match(output, /class="formula"/);
  assert.match(output, /<code>a``` \$y\$ <\/code>b/);
  assert.equal(parts.filter((part) => part === "$x$").length, 1);
  assert.equal(parts.filter((part) => part === "$y$").length, 0);
});

test("HTML pre and code elements keep dollar-delimited formulas as literal code", () => {
  const source = "<pre>$x < y$</pre>\n\nLiteral <code>$b$</code> followed by $c$.";
  const { parts, output } = preview(source);
  assert.match(output, /<pre>\$x &lt; y\$<\/pre>/);
  assert.match(output, /<code>\$b\$<\/code>/);
  assert.equal(output.match(/class="formula"/g)?.length, 1);
  assert.deepEqual(parts, ["<pre>$x < y$</pre>", "Literal <code>$b$</code> followed by $c$.", "$c$"]);
});

test("embedded HTML attributes decode according to HTML rules and keep the first value", () => {
  const source = '<a href="a&#x2e;md?axe=1&amp;beta=2" href="other.md" title="&copy; &quot;x&quot;">read</a>';
  const { links, output, parts } = preview(source);
  assert.deepEqual(links, ["a.md?axe=1&beta=2"]);
  assert.match(output, /title="© &quot;x&quot;"/);
  assert.deepEqual(parts, [source]);
  assert.doesNotMatch(output, /other\.md|&amp;copy;/);
});

test("split HTML containers register each link and image exactly once", () => {
  const source = '<details><summary><a href="./guide.md">Guide</a><img src="a.png"></summary>\n\nRead **this**\n\n</details>';
  const { output, parts, links, images } = preview(source);
  assert.deepEqual(links, ["./guide.md"]);
  assert.deepEqual(images, ["a.png"]);
  assert.match(output, /<details data-edit="0"><summary>/);
  assert.match(output, /data-link="0"/);
  assert.deepEqual(parts, [source.split("\n\n")[0], "Read **this**"]);
});

test("heading slugs avoid the reserved destinations generated for actual footnotes", () => {
  const source = "# fn1\n\n## fnref1\n\n### fn2\n\nRead[^note].\n\n[^note]: Detail.";
  const { headings, output } = preview(source);
  assert.deepEqual(headings.map(({ id }) => id), ["fn1-1", "fnref1-1", "fn2"]);
  assert.equal(output.match(/id="fn1"/g)?.length, 1);
  assert.equal(output.match(/id="fnref1"/g)?.length, 1);
  assert.match(output, /data-anchor="fn1"/);
  assert.match(output, /data-anchor="fnref1"/);
});

test("automatic links show their URL literally while manual link labels can render math", () => {
  const source =
    "https://example.invalid/$x$ and <https://example.invalid/$y$> [$z$](./math.md)";
  const { output, links, parts } = preview(source);
  assert.deepEqual(links, ["https://example.invalid/$x$", "https://example.invalid/$y$", "./math.md"]);
  assert.match(output, />https:\/\/example\.invalid\/\$x\$<\/a>/);
  assert.match(output, />https:\/\/example\.invalid\/\$y\$<\/a>/);
  assert.equal(output.match(/class="formula"/g)?.length, 1);
  assert.deepEqual(parts, [source, "$z$"]);
});

test("thematic breaks can be edited from their original source ranges", () => {
  const source = "Intro\r\n\r\n* * *  \r\n\r\n> Context\r\n>\r\n> ---";
  const { output, parts } = preview(source);
  assert.deepEqual(parts, ["Intro", "* * *  ", "> Context\r\n>\r\n> ---"]);
  assert.match(output, /<hr data-edit="1">/);
  assert.match(output, /<blockquote data-edit="2">\n<p>Context<\/p>\n<hr>/);
});

test("nested display math fences keep one outer edit range", () => {
  for (const source of [
    "- item\n\n  ```{.math}\n  x\n  ```",
    "> ```math info\n> x\n> ```",
  ]) {
    const { output, parts } = preview(source);
    assert.deepEqual(parts, [source]);
    assert.match(output, /class="formula">/);
    assert.equal(output.match(/data-edit=/g).length, 1);
  }
});

test("masked math in HTML attributes decodes entities exactly once", () => {
  const { links, output } = preview(
    '<a href="guide-$x&amp;y$.md">go</a> <img src="a.png" alt="&amp;amp; $A&amp;B$">',
  );
  assert.deepEqual(links, ["guide-$x&y$.md"]);
  assert.match(output, /alt="&amp;amp; \$A&amp;B\$"/);
});
