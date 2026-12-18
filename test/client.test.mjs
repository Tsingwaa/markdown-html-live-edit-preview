import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
const code = readFileSync("dist/client.js", "utf8");
function setup() {
  const messages = [];
  const { window } = new JSDOM(
    '<nav id="tools"></nav><main></main><script data-secret="token">' +
      code +
      "</script>",
    {
      runScripts: "dangerously",
      beforeParse(w) {
        w.acquireVsCodeApi = () => ({ postMessage: (m) => messages.push(m) });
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
  return { window, send, messages, document: window.document };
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
