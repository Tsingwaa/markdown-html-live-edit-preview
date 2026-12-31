import assert from "node:assert/strict";
import test from "node:test";
import { isWithin, resolveLink, resolveLocalImage, parseLineSpec, replace } from "../src/core.mjs";
import { html } from "../src/html.mjs";

const ctx = { docDir: "/ws/docs", workspaceRoots: ["/ws"] };
const link = (href) => resolveLink(href, ctx);
const render = (source, stylesheet) =>
  html(source, () => 0, () => undefined, () => 1, "preview", "", {}, stylesheet);

test("工作区内以双点开头的合法目录可正常打开", () => {
  assert.ok(isWithin("/ws/..draft/guide.md", "/ws"));
  assert.equal(isWithin("/ws/../outside", "/ws"), false);
  assert.equal(isWithin("/", "/ws"), false);
});
