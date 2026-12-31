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
