import test from "node:test";
import assert from "node:assert/strict";
import { replace, relative, canRedirect } from "../src/core.mjs";
import { markdown } from "../src/markdown.mjs";
import { html } from "../src/html.mjs";
test("CRLF and duplicate formulas", () => {
  const s = "# Heading\r\n\r\n😀 $x$ and $x$\r\n\r\n";
  const ranges = [];
  markdown(s, (a, b) => ranges.push([a, b]) - 1);
  assert.deepEqual(
    ranges.map((r) => s.slice(...r)),
    ["# Heading", "😀 $x$ and $x$", "$x$", "$x$"],
  );
  const msg = { id: 3, version: 5, value: "one\ntwo" };
  const e = replace(s, 5, ranges, msg, "\r\n");
  assert.equal(
    s.slice(0, e.start) + e.text + s.slice(e.end),
    s.replace(/\$x\$(?=\r)/, "one\r\ntwo"),
  );
  assert.equal(replace(s, 6, ranges, msg), undefined);
  for (const id of [-1, 4, "0", 1.1])
    assert.equal(replace(s, 5, ranges, { ...msg, id }), undefined);
});
test("redirect guards", () => {
  const state = {
    uri: { scheme: "file", path: "/a.md" },
    active: true,
    text: true,
    enabled: true,
  };
  assert.ok(canRedirect(state));
  for (const override of [
    { active: false },
    { dirty: true },
    { text: false },
    { manual: true },
    { enabled: false },
    { uri: { scheme: "git", path: "/a.md" } },
    { uri: { scheme: "file", path: "/a.js" } },
  ])
    assert.ok(!canRedirect({ ...state, ...override }));
});
test("local paths only", () => {
  for (const path of [
    "//site",
    "../a",
    "%2e./x",
    "data:text/plain,x",
    "https://host",
    "file:/a",
    "a%5cb",
    "%",
  ])
    assert.ok(!relative(path));
  assert.equal(relative("images/a%20b.png"), "images/a b.png");
});
test("static HTML offsets and isolation", () => {
  const s = '<p onclick="bad()">中文 <b>yes</b></p><script>bad()</script>';
  const parts = [];
  const out = html(
    s,
    (a, b) => parts.push(s.slice(a, b)) - 1,
    () => "",
    () => 0,
    "edit",
  );
  assert.equal(parts[1], "<b>yes</b>");
  assert.doesNotMatch(out, /bad|script|onclick/);
});
