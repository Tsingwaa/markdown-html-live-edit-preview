import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { editShortcut, pasteLink } from "../src/edit.mjs";

const window = new JSDOM().window;
globalThis.InputEvent = window.InputEvent;
function run(value, start, end, key, options = {}) {
  const input = window.document.createElement("textarea");
  input.value = value;
  input.setSelectionRange(start, end, options.direction);
  let changes = 0;
  input.addEventListener("input", () => changes++);
  const handled = editShortcut(input, { key, ctrlKey: true, ...options });
  return {
    value: input.value,
    start: input.selectionStart,
    end: input.selectionEnd,
    direction: input.selectionDirection,
    handled,
    changes,
  };
}

test("toggle bold on selected content", () => {
  const r = run("**选区**", 2, 4, "b");
  assert.deepEqual([r.value, r.start, r.end, r.changes], ["选区", 0, 2, 1]);
});

test("remove selected bold delimiters", () => {
  assert.equal(run("a **word**", 2, 10, "b").value, "a word");
});

test("toggle italic independently of strong emphasis", () => {
  assert.equal(run("*字*", 1, 2, "i").value, "字");
  assert.equal(run("**字**", 2, 3, "i").value, "***字***");
});

test("toggle code delimiter", () => {
  assert.equal(run("a `cmd` b", 3, 6, "e").value, "a cmd b");
});

test("use delimiter longer than code contents", () => {
  assert.equal(run("a``b", 0, 4, "e").value, "```a``b```");
});

test("preserve code edge characters", () => {
  assert.equal(run("`x`", 0, 3, "e").value, "`` `x` ``");
  assert.equal(run(" x ", 0, 3, "e").value, "`  x  `");
});

test("toggle strikethrough", () => {
  const o = { shiftKey: true };
  assert.equal(run("old", 0, 3, "x", o).value, "~~old~~");
  assert.equal(run("~~old~~", 2, 5, "x", o).value, "old");
});

test("insert link and focus next field", () => {
  const r = run("a[b]", 0, 4, "k");
  assert.deepEqual([r.value, r.start, r.end], ["[a\\[b\\]]()", 9, 9]);
  assert.equal(run("", 0, 0, "k").start, 1);
});

test("paste URL onto selected label", () => {
  const input = window.document.createElement("textarea");
  input.value = "Docs";
  input.select();
  const paste = (text) =>
    pasteLink(input, { clipboardData: { getData: () => text } });
  assert.equal(paste("arbitrary text"), false);
  assert.equal(paste("https://example.org/a(b)"), true);
  assert.equal(input.value, "[Docs](https://example.org/a%28b%29)");
});

test("change selected heading levels", () => {
  const r = run("# A\nB\nC", 0, 6, "@", { shiftKey: true, code: "Digit2" });
  assert.equal(r.value, "## A\n## B\nC");
});

test("convert headings to paragraphs", () => {
  assert.equal(
    run("  ### Title\n#tag", 0, 16, "0", { shiftKey: true }).value,
    "  Title\n#tag",
  );
});

test("toggle multiline block quote", () => {
  const o = { shiftKey: true, code: "Period" };
  assert.equal(run("a\nb", 0, 3, ">", o).value, "> a\n> b");
  assert.equal(run("> a\n> b", 0, 7, ">", o).value, "a\nb");
});

test("toggle bullet list preserving indentation", () => {
  const o = { shiftKey: true, code: "Digit8" };
  assert.equal(run("a\n  2. b", 0, 8, "*", o).value, "- a\n  - b");
  assert.equal(run("* a\n+ b", 0, 7, "*", o).value, "a\nb");
});

test("toggle ordered list", () => {
  const o = { shiftKey: true, code: "Digit7" };
  assert.equal(run("- one\ntwo", 0, 9, "&", o).value, "1. one\n2. two");
  assert.equal(run("2) a\n3) b", 0, 9, "&", o).value, "a\nb");
});

test("toggle task list preserving existing state", () => {
  const o = { shiftKey: true, code: "Digit9" };
  assert.equal(run("- [x] a\nb", 0, 9, "(", o).value, "- [x] a\n- [ ] b");
  assert.equal(run("- [X] a", 0, 7, "(", o).value, "a");
});

test("batch toggle task completion", () => {
  const r = run("- [x] a\n- [ ] b\nother", 0, 20, "c", { shiftKey: true });
  assert.equal(r.value, "- [x] a\n- [x] b\nother");
  assert.equal(run("text", 0, 4, "c", { shiftKey: true }).handled, false);
});

test("continue bullet on Enter outside code fences", () => {
  const o = { ctrlKey: false };
  assert.equal(run("  + thing", 9, 9, "Enter", o).value, "  + thing\n  + ");
  assert.equal(run("```md\n- item", 11, 11, "Enter", o).handled, false);
  assert.equal(run("- text", 2, 6, "Enter", o).handled, false);
});

test("increment ordered delimiter retaining zero padding", () => {
  const o = { ctrlKey: false };
  assert.equal(run("009) ok", 7, 7, "Enter", o).value, "009) ok\n010) ");
  assert.equal(run("999999999. z", 12, 12, "Enter", o).handled, false);
});

test("continue checked task as unchecked", () => {
  assert.equal(
    run("- [X] done", 10, 10, "Enter", { ctrlKey: false }).value,
    "- [X] done\n- [ ] ",
  );
});

test("exit empty bullet and task list safely", () => {
  const o = { ctrlKey: false };
  assert.equal(run("- a\n- [ ] ", 10, 10, "Enter", o).value, "- a\n");
  assert.equal(run("- text", 2, 2, "Enter", o).handled, false);
});

test("continue nested quote or exit one level", () => {
  const o = { ctrlKey: false };
  assert.equal(run("> > hi", 6, 6, "Enter", o).value, "> > hi\n> > ");
  assert.equal(run("> > ", 4, 4, "Enter", o).value, "> ");
});

test("continue task lists inside block quotes", () => {
  const o = { ctrlKey: false };
  assert.equal(
    run("> 2) [x] hi", 11, 11, "Enter", o).value,
    "> 2) [x] hi\n> 3) [ ] ",
  );
  assert.equal(run("> - ", 4, 4, "Enter", o).value, "> ");
});

test("indent excludes unselected next line", () => {
  const o = { ctrlKey: false };
  const r = run("one\ntwo\nthree", 0, 8, "Tab", o);
  assert.deepEqual([r.value, r.end], ["  one\n  two\nthree", 12]);
  assert.equal(run("\nnext", 0, 0, "Tab", o).value, "  \nnext");
  assert.equal(run("abc", 0, 1, "Tab").handled, false);
});

test("formatting preserves backward selection", () => {
  const r = run("abc", 0, 3, "b", { direction: "backward" });
  assert.deepEqual([r.start, r.end, r.direction], [2, 5, "backward"]);
});

test("insert Markdown hard break with Shift Enter", () => {
  const o = { ctrlKey: false, shiftKey: true };
  assert.equal(run("hi   there", 5, 5, "Enter", o).value, "hi  \nthere");
  assert.equal(run("```\ncode", 8, 8, "Enter", o).handled, false);
  assert.equal(
    run("text", 4, 4, "Enter", { ...o, isComposing: true }).handled,
    false,
  );
});

test("paired code formatting restores padded source and selection", () => {
  const first = run("`snippet`", 0, 9, "e");
  const second = run(first.value, first.start, first.end, "e");
  assert.deepEqual(
    [second.value, second.start, second.end],
    ["`snippet`", 0, 9],
  );
});

test("conflict or disabled textarea stays untouched", () => {
  const input = window.document.createElement("textarea");
  input.value = "draft";
  input.select();
  for (const prop of ["readOnly", "disabled"]) {
    input[prop] = true;
    assert.equal(editShortcut(input, { key: "b", ctrlKey: true }), false);
    assert.equal(
      pasteLink(input, {
        clipboardData: { getData: () => "https://example.org" },
      }),
      false,
    );
    assert.equal(input.value, "draft");
    input[prop] = false;
  }
});

test("only remove a single pair of selected emphasis delimiters", () => {
  for (const [mark, key, opts] of [
    ["**", "b", {}],
    ["*", "i", {}],
    ["~~", "x", { shiftKey: true }],
  ]) {
    const word = mark + "word" + mark;
    assert.equal(run(word, 0, word.length, key, opts).value, "word");
    const mixed = word + " and " + word;
    const result = run(mixed, 0, mixed.length, key, opts);
    assert.equal(result.value, mixed);
    assert.equal(result.changes, 0);
    assert.equal(
      run(mixed, mark.length, mixed.length - mark.length, key, opts).value,
      mixed,
    );
  }
});

test("indented code stays literal including inside a list", () => {
  for (const [source, caret, shift] of [
    ["    code", 4, true],
    ["    - literal", 13, false],
    ["\t+ literal", 10, false],
    ["- item\n\n      - literal", 23, false],
    [">     - literal", 15, false],
  ]) {
    const result = run(source, caret, caret, "Enter", {
      ctrlKey: false,
      shiftKey: shift,
    });
    assert.equal(result.handled, false);
    assert.equal(result.value, source);
  }
  for (const value of [
    "- parent\n    - child",
    "10. parent\n    - child",
    "- a\n  - b\n      - child",
  ]) {
    const r = run(value, value.length, value.length, "Enter", {
      ctrlKey: false,
    });
    assert.equal(
      r.value,
      value + "\n" + value.split("\n").at(-1).replace("child", ""),
    );
  }
});

test("multiline labels and credentialed URLs use ordinary paste", () => {
  for (const [source, url] of [
    ["a\nb", "https://example.org"],
    ["a\n\nb", "https://example.org"],
    ["label", "https://example-user:example-value@example.org/docs"],
  ]) {
    const input = window.document.createElement("textarea");
    input.value = source;
    input.select();
    assert.equal(
      pasteLink(input, { clipboardData: { getData: () => url } }),
      false,
    );
    assert.equal(input.value, source);
  }
});
