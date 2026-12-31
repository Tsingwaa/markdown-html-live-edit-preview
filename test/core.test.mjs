import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  replace,
  relative,
  canRedirect,
  resolveLink,
  resolveLocalImage,
  slugify,
  isWithin,
  parseLineSpec,
} from "../src/core.mjs";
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

test("toggle is exposed in both real file editors and previews, outside diffs", () => {
  const { contributes } = JSON.parse(readFileSync("package.json", "utf8"));
  const toggles = [
    ...contributes.menus["editor/title"],
    ...contributes.keybindings,
  ].filter((item) => item.command === "mdhtmleditor.toggle");
  assert.equal(toggles.length, 3);
  for (const { when } of toggles) {
    assert.ok(
      when.includes("activeEditor == workbench.editors.files.textFileEditor"),
    );
    assert.ok(when.includes("activeCustomEditorId == mdhtmleditor.preview"));
    assert.ok(when.includes("!isInDiffEditor"));
    assert.ok(when.includes("resourceScheme == vscode-remote"));
  }
});

test("canRedirect skips brain artifact markdown files", () => {
  assert.equal(
    canRedirect({
      uri: { scheme: "file", path: "/home/user/.gemini/app/brain/id/plan.md" },
      enabled: true,
      dirty: false,
      active: true,
      text: true,
      manual: false,
    }),
    false,
  );
});

test("slugify supports ASCII, punctuation stripping, and CJK", () => {
  assert.equal(slugify("Hello, World! (2026)"), "hello-world-2026");
  assert.equal(slugify("邮费 策略与方案 v2.0"), "邮费-策略与方案-v20");
  assert.equal(slugify("<b>Title</b> & Notes"), "title-notes");
  assert.equal(slugify("RD-1 · 结论先行"), "rd-1-结论先行");
});

test("parseLineSpec parses #L/#C fragments and :line suffixes", () => {
  assert.deepEqual(parseLineSpec("/tmp/a.ts", "L10-L20"), {
    path: "/tmp/a.ts",
    fragment: "",
    line: { startLine: 10, startCol: 1, endLine: 20, endCol: undefined },
  });
  assert.deepEqual(parseLineSpec("/tmp/a.ts", "L12C4-L15C9"), {
    path: "/tmp/a.ts",
    fragment: "",
    line: { startLine: 12, startCol: 4, endLine: 15, endCol: 9 },
  });
  assert.deepEqual(parseLineSpec("/tmp/a.ts:42:5", ""), {
    path: "/tmp/a.ts",
    fragment: "",
    line: { startLine: 42, startCol: 5, endLine: 42, endCol: 5 },
  });
  assert.deepEqual(parseLineSpec("C:/dir/file.ts:8", ""), {
    path: "C:/dir/file.ts",
    fragment: "",
    line: { startLine: 8, startCol: 1, endLine: 8, endCol: 1 },
  });
  assert.deepEqual(parseLineSpec("guide.md", "intro"), {
    path: "guide.md",
    fragment: "intro",
    line: undefined,
  });
});

test("resolveLink handles local, parent, absolute, workspace-root, file://, anchors, external, and blocked schemes", () => {
  const ctx = {
    docDir: "/ws/docs/sub",
    workspaceRoots: ["/ws"],
    trusted: true,
  };
  assert.deepEqual(resolveLink("#My-Section", ctx), {
    kind: "anchor",
    fragment: "My-Section",
  });
  assert.deepEqual(resolveLink("https://example.com/a?b=1", ctx), {
    kind: "external",
    url: "https://example.com/a?b=1",
  });
  assert.deepEqual(resolveLink("mailto:user@example.com", ctx), {
    kind: "external",
    url: "mailto:user@example.com",
  });

  const parent = resolveLink("../other.md#heading", ctx);
  assert.equal(parent.kind, "local");
  assert.deepEqual(parent.candidates, ["/ws/docs/other.md"]);
  assert.equal(parent.fragment, "heading");

  const grand = resolveLink("../../root.md", ctx);
  assert.deepEqual(grand.candidates, ["/ws/root.md"]);

  const abs = resolveLink("/etc/sample.md", ctx);
  assert.deepEqual(abs.candidates, ["/etc/sample.md", "/ws/etc/sample.md"]);

  const fileUrl = resolveLink("file:///tmp/my%20file.ts#L10-L20", ctx);
  assert.equal(fileUrl.kind, "local");
  assert.deepEqual(fileUrl.candidates, ["/tmp/my file.ts"]);
  assert.deepEqual(fileUrl.line, {
    startLine: 10,
    startCol: 1,
    endLine: 20,
    endCol: undefined,
  });

  const colon = resolveLink("app.ts:42:5", ctx);
  assert.deepEqual(colon.candidates, ["/ws/docs/sub/app.ts"]);
  assert.deepEqual(colon.line, {
    startLine: 42,
    startCol: 5,
    endLine: 42,
    endCol: 5,
  });

  const angle = resolveLink("<path with spaces/文档.md>", ctx);
  assert.deepEqual(angle.candidates, ["/ws/docs/sub/path with spaces/文档.md"]);

  for (const bad of [
    "",
    "javascript:alert(1)",
    "vbscript:msgbox(1)",
    "data:text/html,<script>",
    "command:workbench.action.quit",
    "vscode://evil",
    "//example.com/x",
    "a\nb.md",
  ]) {
    assert.equal(resolveLink(bad, ctx), undefined, `should reject ${bad}`);
  }

  // Untrusted workspace blocks parent traversal outside workspace & arbitrary /abs paths.
  const untrusted = {
    docDir: "/ws/docs/sub",
    workspaceRoots: ["/ws"],
    trusted: false,
  };
  assert.deepEqual(resolveLink("../inside.md", untrusted).candidates, [
    "/ws/docs/inside.md",
  ]);
  assert.equal(resolveLink("../../../outside.md", untrusted), undefined);
  assert.equal(resolveLink("file:///etc/passwd", untrusted), undefined);
  assert.deepEqual(resolveLink("/etc/passwd", untrusted).candidates, [
    "/ws/etc/passwd",
  ]);
  assert.deepEqual(resolveLink("/docs/a.md", untrusted).candidates, [
    "/ws/docs/a.md",
  ]);
});

test("resolveLocalImage accepts base64 bitmaps and local images, rejects remote and active data", () => {
  const ctx = { docDir: "/ws/docs", workspaceRoots: ["/ws"], trusted: true };
  const png = "data:image/png;base64,iVBORw0KGgo=";
  assert.deepEqual(resolveLocalImage(png, ctx), { kind: "data", src: png });
  assert.deepEqual(resolveLocalImage("../img/a%20b.svg", ctx), {
    kind: "local",
    candidates: ["/ws/img/a b.svg"],
  });
  for (const bad of [
    "https://example.com/a.png",
    "//example.com/a.png",
    "data:image/svg+xml;base64,PHN2Zy8+",
    "javascript:alert(1)",
    "../notes.md",
  ]) {
    assert.equal(resolveLocalImage(bad, ctx), undefined, `should reject ${bad}`);
  }
});

test("isWithin rejects prefix collisions and parent escapes", () => {
  assert.equal(isWithin("/ws", "/ws"), true);
  assert.equal(isWithin("/ws/docs/a.md", "/ws"), true);
  assert.equal(isWithin("/ws-other/a.md", "/ws"), false);
  assert.equal(isWithin("/etc/passwd", "/ws"), false);
});
