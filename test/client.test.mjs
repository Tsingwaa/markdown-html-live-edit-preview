import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
const code = readFileSync("dist/client.js", "utf8");
function setup(state = {}) {
  const messages = [];
  const { window } = new JSDOM(
    '<nav id="tools"></nav><aside id="toc" hidden></aside><main></main><script data-secret="token">' +
      code +
      "</script>",
    {
      runScripts: "dangerously",
      beforeParse(w) {
        w.acquireVsCodeApi = () => ({
          postMessage: (m) => messages.push(m),
          getState: () => structuredClone(state),
          setState: (value) => {
            state = structuredClone(value);
          },
        });
      },
    },
  );
  const send = (data, source = null) =>
    window.dispatchEvent(
      new window.MessageEvent("message", {
        source,
        data: {
          type: "document",
          secret: "token",
          mode: "edit",
          source: "a $x$",
          version: 1,
          ranges: [
            [0, 5],
            [2, 5],
          ],
          output:
            '<p data-edit="0">a <span class="formula" data-edit="1">x</span></p>',
          ...data,
        },
      }),
    );
  return {
    window,
    send,
    messages,
    document: window.document,
    saved: () => state,
  };
}
test("inline editing preserves IME focus, adaptive width and ignores stale previews", () => {
  const { document, window, send, messages } = setup();
  send();
  document.querySelector(".formula").click();
  const input = document.querySelector(".inline textarea");
  assert.equal(input.value, "$x$");
  const width = input.style.width;
  input.value = "$中文方程式$";
  input.dispatchEvent(new window.InputEvent("input", { isComposing: true }));
  assert.equal(messages.at(-1).type, "input");
  assert.notEqual(input.style.width, width);
  send({ type: "draft", seq: 0, output: "stale" });
  assert.equal(document.querySelector(".draft").textContent, "x");
  send({ type: "draft", seq: 1, output: "ok" });
  assert.equal(document.activeElement, input);
  input.dispatchEvent(
    new window.KeyboardEvent("keydown", {
      bubbles: true,
      key: "Escape",
      isComposing: true,
    }),
  );
  assert.equal(messages.at(-1).type, "input");
  input.dispatchEvent(
    new window.KeyboardEvent("keydown", { bubbles: true, key: "Escape" }),
  );
  assert.equal(messages.at(-1).type, "commit");
  send({ ack: true });
  assert.equal(document.querySelector("textarea"), null);
  window.close();
});
test("untrusted messages are ignored, external changes keep unsaved text available", () => {
  const { document, window, send, messages } = setup();
  send();
  document.querySelector("p").click();
  const input = document.querySelector("textarea");
  input.value = "draft";
  send({ secret: "bad", ack: true });
  assert.equal(input.readOnly, false);
  input.dispatchEvent(
    new window.KeyboardEvent("keydown", {
      bubbles: true,
      key: "s",
      ctrlKey: true,
    }),
  );
  assert.equal(messages.at(-1).save, true);
  send({ version: 2 });
  assert.equal(input.readOnly, true);
  assert.equal(input.value, "draft");
  assert.match(document.querySelector("nav").textContent, /changed/);
  window.close();
});
test("only the static sandbox allows parent DOM access", () => {
  const { document, window, send } = setup();
  send({ isHtml: true, mode: "preview" });
  assert.equal(
    document.querySelector("iframe").getAttribute("sandbox"),
    "allow-same-origin",
  );
  send({ isHtml: true, mode: "run", allowed: true });
  assert.equal(
    document.querySelector("iframe").getAttribute("sandbox"),
    "allow-scripts",
  );
  window.close();
});
test("switching to a leading formula preserves its own range after the previous block grows", () => {
  const { document, window, send } = setup();
  const output =
    '<p data-edit="0">a</p><p data-edit="1"><span class="formula" data-edit="2">x</span> tail</p>';
  send({
    source: "a\n\n$x$ tail",
    ranges: [
      [0, 1],
      [3, 11],
      [3, 6],
    ],
    output,
  });
  document.querySelector("p").click();
  document.querySelector("textarea").value = "abc";
  document.querySelector(".formula").click();
  send({
    ack: true,
    source: "abc\n\n$x$ tail",
    ranges: [
      [0, 3],
      [5, 13],
      [5, 8],
    ],
    output,
  });
  assert.equal(document.querySelector("textarea").value, "$x$");
  window.close();
});
test("authenticated delivery from the outer VS Code frame and rejection of page messages", () => {
  const { window, document, send } = setup();
  const outer = new JSDOM("").window;
  send({}, outer);
  assert.equal(document.querySelector("main p")?.textContent, "a x");
  send({ isHtml: true, mode: "preview" }, outer);
  const child = document.querySelector("iframe").contentWindow;
  send({ output: "forged" }, child);
  send({ output: "forged", secret: "wrong" }, outer);
  assert.ok(document.querySelector("iframe"));
  assert.equal(document.querySelector("[data-secret]"), null);
  window.close();
  outer.close();
});

test("only the most recent unconfirmed edit survives suspension; no automatic replay", () => {
  const a = setup();
  a.send();
  a.document.querySelector("p").click();
  const input = a.document.querySelector("textarea");
  const type = (value) => {
    input.value = value;
    input.dispatchEvent(new a.window.InputEvent("input"));
    return a.messages.at(-1).ticket;
  };
  const first = type("中文");
  const last = type("中文草稿");
  a.send({ type: "applied", accepted: first });
  const state = a.saved();
  assert.equal(state.draft.value, "中文草稿");
  a.window.close();
  const b = setup(state);
  assert.equal(b.messages[0].pending, last);
  b.send({ version: 4, accepted: first });
  assert.equal(b.document.querySelector("textarea").value, "中文草稿");
  assert.equal(b.document.querySelector("textarea").readOnly, true);
  assert.deepEqual(
    b.messages.map((m) => m.type),
    ["ready", "conflict"],
  );
  b.document.querySelector("button").click();
  b.send({ version: 4, ack: true });
  assert.equal(b.saved().draft, undefined);
  assert.equal(b.document.querySelector("textarea"), null);
  b.window.close();
  const c = setup(state);
  c.send({ version: 3, accepted: last });
  assert.equal(c.saved().draft, undefined);
  assert.equal(c.document.querySelector("textarea"), null);
  assert.equal(c.messages.length, 1);
  c.window.close();
});

test("only resolved images are loaded, shared and released when the HTML changes", async () => {
  const { document, window, send } = setup();
  const loaded = [],
    revoked = [];
  window.URL.createObjectURL = () => "blob:chart";
  window.URL.revokeObjectURL = (url) => revoked.push(url);
  window.fetch = async (url) => {
    loaded.push(url);
    return { ok: true, blob: async () => new window.Blob() };
  };
  const url = "https://file%2B.vscode-resource.vscode-cdn.net/a%20b.svg";
  const message = {
    isHtml: true,
    mode: "preview",
    images: [url],
    output: `<img src="${url}" alt="x > y"><img src="${url}"><img src="https://example.invalid/blocked">`,
  };
  send(message);
  await new Promise((resolve) => setImmediate(resolve));
  const frame = document.querySelector("iframe");
  assert.equal(frame.srcdoc.match(/src="blob:chart"/g)?.length, 2);
  send({ ...message, mode: "edit" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(document.querySelector("iframe"), frame);
  assert.deepEqual(loaded, [url]);
  send({ isHtml: true, images: [], output: "<p>no image</p>" });
  assert.deepEqual(revoked, ["blob:chart"]);
  window.close();
});

test("Markdown selection guard, links, checkbox, outline drawer, and preview toggle work cleanly", () => {
  const { document, window, send, messages } = setup();
  const output =
    '<h1 id="intro" data-edit="0">Intro</h1>' +
    '<p data-edit="1"><a href="#" data-anchor="intro">Jump</a> <a href="#" data-link="0">Local</a></p>' +
    '<ul data-edit="2"><li class="task-list-item"><input type="checkbox" class="task-checkbox" data-check="3"> Task</li></ul>';
  send({
    source: "# Intro\n\n[Jump](#intro) [Local](./a.md)\n\n- [ ] Task",
    ranges: [
      [0, 7],
      [9, 39],
      [41, 51],
      [43, 46],
    ],
    headings: [{ level: 1, text: "Intro", id: "intro" }],
    output,
  });

  // Outline drawer toggle + toolbar buttons (Preview, Outline, A-, A+).
  const buttons = [...document.querySelectorAll("#tools button")];
  assert.deepEqual(
    buttons.map((b) => b.textContent),
    ["Preview", "Outline", "A-", "A+"],
  );
  const toc = document.querySelector("#toc");
  assert.equal(toc.hidden, true);
  buttons[1].click();
  assert.equal(toc.hidden, false);
  assert.equal(toc.querySelector("button.toc-link")?.textContent, "Intro");
  assert.equal(toc.querySelector(".toc-count")?.textContent, "1");
  assert.equal(document.body.classList.contains("toc-open"), true);

  // Task checkbox posts toggleCheck without opening textarea and disables until exact checkAck.
  const cb = document.querySelector(".task-checkbox");
  cb.checked = true;
  cb.dispatchEvent(new window.Event("change", { bubbles: true }));
  const toggleMsg = messages.at(-1);
  assert.equal(toggleMsg.type, "toggleCheck");
  assert.equal(toggleMsg.id, 3);
  assert.equal(toggleMsg.checked, true);
  assert.ok(toggleMsg.checkTicket);
  assert.equal(cb.disabled, true);
  assert.equal(document.querySelector("textarea"), null);

  // Unrelated external refresh must NOT clear checkTicket or allow starting a text edit.
  send({
    mode: "edit",
    version: 2,
    source: "# Intro\n\n[Jump](#intro) [Local](./a.md)\n\n- [ ] Task",
    ranges: [
      [0, 7],
      [9, 39],
      [41, 51],
      [43, 46],
    ],
    output,
  });
  assert.equal(document.querySelector(".task-checkbox").disabled, true);
  document.querySelector("p").click();
  assert.equal(document.querySelector("textarea"), null);

  // Matching checkAck clears checkTicket and restores editing.
  send({
    mode: "edit",
    version: 2,
    checkAck: toggleMsg.checkTicket,
    source: "# Intro\n\n[Jump](#intro) [Local](./a.md)\n\n- [ ] Task",
    ranges: [
      [0, 7],
      [9, 39],
      [41, 51],
      [43, 46],
    ],
    output,
  });
  assert.equal(document.querySelector(".task-checkbox").disabled, false);

  // Preview mode disables task checkboxes.
  send({
    mode: "preview",
    source: "# Intro\n\n- [ ] Task",
    ranges: [
      [0, 7],
      [9, 19],
      [11, 14],
    ],
    output,
  });
  assert.equal(document.querySelector(".task-checkbox").disabled, true);
  send({
    mode: "edit",
    source: "# Intro\n\n[Jump](#intro) [Local](./a.md)\n\n- [ ] Task",
    ranges: [
      [0, 7],
      [9, 39],
      [41, 51],
      [43, 46],
    ],
    output,
  });

  // Anchor click scrolls into view without posting link message.
  let scrolled = false;
  document.querySelector("#intro").scrollIntoView = () => {
    scrolled = true;
  };
  document.querySelector("[data-anchor]").click();
  assert.equal(scrolled, true);

  // Text selection guard prevents editing or navigation.
  const prevLen = messages.length;
  window.getSelection = () => ({ isCollapsed: false });
  document.querySelector("[data-link]").click();
  assert.equal(messages.length, prevLen);
  assert.equal(document.querySelector("textarea"), null);
  window.getSelection = () => ({ isCollapsed: true });

  // Normal click on local link posts link message.
  document.querySelector("[data-link]").click();
  assert.equal(messages.at(-1).type, "link");
  assert.equal(messages.at(-1).id, 0);

  // Alt+click on link edits enclosing block.
  document
    .querySelector("[data-link]")
    .dispatchEvent(
      new window.MouseEvent("click", { bubbles: true, altKey: true }),
    );
  assert.ok(document.querySelector("textarea"));

  // Clicking outside main commits active edit.
  document.body.click();
  assert.equal(messages.at(-1).type, "commit");
  window.close();
});

test("HTML blob replacement unescapes &amp; in src attributes", async () => {
  const { document, window, send } = setup();
  window.URL.createObjectURL = () => "blob:amp-img";
  window.URL.revokeObjectURL = () => {};
  window.fetch = async () => ({ ok: true, blob: async () => new window.Blob() });
  const rawUrl = "https://example.local/res?a=1&b=2";
  send({
    isHtml: true,
    mode: "preview",
    images: [rawUrl],
    output: '<img src="https://example.local/res?a=1&amp;b=2">',
  });
  await new Promise((resolve) => setImmediate(resolve));
  const frame = document.querySelector("iframe");
  assert.match(frame.srcdoc, /src="blob:amp-img"/);
  window.close();
});

test("Markdown restores saved scroll position on initial document render", () => {
  const scrolledTo = [];
  const { window, send } = setup({ y: 240 });
  window.scrollTo = (x, y) => scrolledTo.push([x, y]);
  send({ output: "<h1 id=\"a\" data-edit=\"0\">A</h1><p data-edit=\"1\">B</p>" });
  assert.deepEqual(scrolledTo[0], [0, 240]);
  window.close();
});

test("Outline scopes anchor jump to main, expands details, persists open state, and adjusts font size", () => {
  const { document, window, send, saved } = setup({ tocOpen: true, fontSize: 16 });
  const output =
    '<h2 id="tools" data-edit="0">Tools</h2>' +
    '<details id="box"><summary>More</summary><h3 id="inside" data-edit="1">Inside</h3></details>';
  send({
    source: "## Tools\n\n<details>...</details>",
    ranges: [
      [0, 8],
      [10, 32],
    ],
    headings: [
      { level: 2, text: "Tools", id: "tools" },
      { level: 3, text: "Inside", id: "inside" },
    ],
    output,
  });

  const toc = document.querySelector("#toc");
  assert.equal(toc.hidden, false);
  assert.equal(
    document.documentElement.style.getPropertyValue("--md-font-size"),
    "16px",
  );

  // Clicking heading "Tools" must scroll <h2 id="tools"> in main, NOT <nav id="tools">.
  let navScrolled = false;
  let headingScrolled = false;
  document.querySelector("nav#tools").scrollIntoView = () => {
    navScrolled = true;
  };
  document.querySelector("main h2#tools").scrollIntoView = () => {
    headingScrolled = true;
  };
  const tocLinks = [...toc.querySelectorAll(".toc-link")];
  tocLinks[0].click();
  assert.equal(navScrolled, false);
  assert.equal(headingScrolled, true);
  assert.equal(tocLinks[0].classList.contains("toc-active"), true);

  // Clicking heading inside a closed <details> expands it and scrolls.
  const details = document.querySelector("details#box");
  details.open = false;
  let insideScrolled = false;
  document.querySelector("#inside").scrollIntoView = () => {
    insideScrolled = true;
  };
  tocLinks[1].click();
  assert.equal(details.open, true);
  assert.equal(insideScrolled, true);

  // A+ increases reading font size and persists it.
  const plusBtn = [...document.querySelectorAll("#tools button")].find(
    (b) => b.textContent === "A+",
  );
  plusBtn.click();
  assert.equal(
    document.documentElement.style.getPropertyValue("--md-font-size"),
    "17px",
  );
  assert.equal(saved().fontSize, 17);

  // Closing via toc-close persists tocOpen=false.
  toc.querySelector(".toc-close").click();
  assert.equal(toc.hidden, true);
  assert.equal(saved().tocOpen, false);
  window.close();
});

test("Outline button and anchor links do not trigger VS Code webview window scroll-to-top", () => {
  const { document, window, send } = setup({ tocOpen: true });
  let hostResetCalled = false;
  // Simulate VS Code pre/index.html handleInnerClick on window.
  window.addEventListener("click", (e) => {
    for (const node of e.composedPath()) {
      if (node.tagName === "A" && node.getAttribute("href") === "#") {
        hostResetCalled = true;
      }
    }
  });
  send({
    source: "# Top\n\n[Jump](#bottom)\n\n## Bottom",
    ranges: [
      [0, 5],
      [7, 22],
      [24, 33],
    ],
    headings: [
      { level: 1, text: "Top", id: "top" },
      { level: 2, text: "Bottom", id: "bottom" },
    ],
    output:
      '<h1 id="top" data-edit="0">Top</h1>' +
      '<p data-edit="1"><a href="#" data-anchor="bottom">Jump</a></p>' +
      '<h2 id="bottom" data-edit="2">Bottom</h2>',
  });
  let bottomScrolled = 0;
  document.querySelector("#bottom").scrollIntoView = () => {
    bottomScrolled++;
  };
  document.querySelectorAll("button.toc-link")[1].click();
  assert.equal(bottomScrolled, 1);
  assert.equal(hostResetCalled, false);
  document.querySelector("a[data-anchor]").click();
  assert.equal(bottomScrolled, 2);
  assert.equal(hostResetCalled, false);
  window.close();
});

test("HTML page injects zero-specificity polish separately for styled and unstyled docs", async () => {
  const { htmlPage } = await import("../src/page.mjs");
  const { JSDOM } = await import("jsdom");
  for (const [src, expectUnstyled] of [
    ["<html><head></head><body><h1>Plain</h1></body></html>", true],
    ["<html><head><style>body{color:navy}</style></head><body><h1>Styled</h1></body></html>", false],
  ]) {
    const { window } = new JSDOM("<main></main>");
    const prevDoc = globalThis.document;
    globalThis.document = window.document;
    try {
      const page = htmlPage(
        window.document.querySelector("main"),
        () => {},
        () => {},
        [],
        () => {},
      );
      await page.show({ mode: "preview", output: src, images: [] });
      const frame = window.document.querySelector("iframe");
      const childDom = new JSDOM(frame.srcdoc);
      // Simulate iframe onload attaching polish to child document.
      Object.defineProperty(frame, "contentDocument", {
        value: childDom.window.document,
        configurable: true,
      });
      Object.defineProperty(childDom.window.document, "defaultView", {
        value: childDom.window,
        configurable: true,
      });
      frame.onload();
      const polish = childDom.window.document.querySelector("style[data-mdhtml-polish]");
      assert.ok(polish);
      assert.match(polish.textContent, /:where\(body\)/);
      assert.equal(polish.textContent.includes("max-width: 880px"), expectUnstyled);
      assert.equal(polish.textContent.includes("color: #0f172a"), expectUnstyled);
      assert.equal(page.headings().length, 1);
      childDom.window.close();
    } finally {
      globalThis.document = prevDoc;
      window.close();
    }
  }
});

test("Markdown tables keep their structure and sizing during block edits", () => {
  const { document, send, window, messages } = setup();
  const source = "| 项目 |\n| --- |\n| 短行 |";
  const output = '<div class="table-wrap"><table data-edit="0"><tbody>' +
    '<tr><td style="text-align:left">短行</td></tr></tbody></table></div>';
  send({ source, ranges: [[0, source.length]], output });
  document.querySelector("td [data-mdhtml-cell]").click();
  const input = document.querySelector("textarea");
  assert.equal(input.value, source);
  assert.ok(document.querySelector(".draft table td [data-mdhtml-cell]"));
  input.dispatchEvent(new window.InputEvent("input", { bubbles: true }));
  send({ type: "draft", seq: messages.at(-1).seq, output });
  assert.ok(document.querySelector(".draft table td [data-mdhtml-cell]"));
  assert.equal(document.activeElement, input);
  window.close();
});

test("legacy anchors ignore a details group with the same name", async () => {
  const { htmlPage } = await import("../src/page.mjs");
  const { window } = new JSDOM("<main></main>");
  const prevDoc = globalThis.document;
  globalThis.document = window.document;
  try {
    const page = htmlPage(window.document.querySelector("main"), () => {}, () => {}, [], () => {});
    await page.show({ mode: "preview", output: "", images: [] });
    const frame = window.document.querySelector("iframe");
    const child = frame.contentDocument;
    child.body.innerHTML = '<details name="intro"></details><a name="intro"></a>';
    let scrolled;
    child.defaultView.HTMLElement.prototype.scrollIntoView = function () { scrolled = this; };
    page.scrollToAnchor("intro");
    assert.equal(scrolled, child.querySelector("a"));
  } finally {
    globalThis.document = prevDoc;
    window.close();
  }
});
