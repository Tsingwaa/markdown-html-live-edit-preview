import { test } from "node:test";
import assert from "node:assert/strict";
import { markdown } from "../src/markdown.mjs";
import { html } from "../src/html.mjs";
function preview(source) {
  const parts = [];
  const output = markdown(
    source,
    (a, b) => parts.push(source.slice(a, b)) - 1,
    () => undefined,
    () => 0,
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
