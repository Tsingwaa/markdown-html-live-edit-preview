import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { JSDOM } from "jsdom";

const probe = readFileSync(new URL("./probe.js", import.meta.url), "utf8");

for (const focused of [true, false]) {
  for (const native of [true, false]) {
    test(`HTML probe blur with document focus=${focused}, native event=${native}`, (t) => {
      const { window } = new JSDOM("<input>", { runScripts: "outside-only" });
      t.after(() => window.close());
      window.eval(probe);
      const input = window.document.querySelector("input");
      window.document.hasFocus = () => focused;
      // An input that never acquired focus will receive no native blur.
      if (native) input.focus();
      const events = [];
      input.onblur = (event) => events.push(event);
      if (focused && !native) {
        assert.throws(() => window.blurForProbe(input), /received 0/);
        assert.equal(events.length, 0);
        return;
      }
      const result = window.blurForProbe(input);
      assert.equal(result.focused, focused);
      assert.equal(result.native, native);
      assert.equal(events.length, 1);
      assert.ok(events[0] instanceof window.FocusEvent);
      assert.equal(events[0].bubbles, false);
    });
  }
}

test("repeated document measurements issue one navigation per webview", (t) => {
  const { window } = new JSDOM('<main><a data-link="1"></a></main>', { runScripts: "outside-only" });
  t.after(() => window.close());
  window.eval(probe);
  const main = window.document.querySelector("main");
  let clicks = 0;
  main.addEventListener("click", () => clicks++);
  assert.equal(window.clickLinkOnce(main), true);
  main.innerHTML = '<a data-link="1"></a>';
  assert.equal(window.clickLinkOnce(main), false);
  assert.equal(clicks, 1);
});
