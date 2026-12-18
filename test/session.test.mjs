import test from "node:test";
import assert from "node:assert/strict";
import { editingSession, serial } from "../src/session.mjs";
test("queued input advances one exact range and rejects other ranges and external edits", async () => {
  let text = "a\r\nold\r\nz";
  const d = { version: 7, getText: () => text, eol: "\r\n" };
  const session = editingSession(text, 7, [
    [3, 6],
    [0, 1],
  ]);
  const writes = [];
  const write = async (e) => {
    await new Promise((r) => setImmediate(r));
    text = text.slice(0, e.start) + e.text + text.slice(e.end);
    d.version++;
    writes.push(text);
    return true;
  };
  const queue = serial((e) => {
    throw e;
  });
  const apply = (value, id = 0) =>
    queue(() => session.apply({ value, id, version: 7 }, d, write));
  assert.deepEqual(
    await Promise.all([
      apply("拼"),
      apply("拼音\n字"),
      apply("字"),
      apply("字"),
    ]),
    [true, true, true, true],
  );
  assert.deepEqual(writes, [
    "a\r\n拼\r\nz",
    "a\r\n拼音\r\n字\r\nz",
    "a\r\n字\r\nz",
  ]);
  assert.equal(await apply("wrong", 1), false);
  d.version++;
  assert.equal(await apply("external"), false);
  assert.equal(writes.length, 3);
});
test("rejects a concurrent change during apply", async () => {
  const d = { version: 1, eol: "\n", getText: () => "outside" };
  assert.equal(
    await editingSession("x", 1, [[0, 1]]).apply(
      { version: 1, id: 0, value: "y" },
      d,
      () => {
        d.version++;
        return true;
      },
    ),
    false,
  );
});
