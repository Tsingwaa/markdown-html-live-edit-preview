function write(input, from, to, text, start, end = start) {
  input.setRangeText(text, from, to, "end");
  input.setSelectionRange(start, end);
  input.dispatchEvent(new InputEvent("input", { bubbles: true }));
}

function inlineFormat(input, mark) {
  const { value, selectionStart: start, selectionEnd: end } = input;
  const selected = value.slice(start, end);
  if (mark === "**" && selected.length >= 4 && selected.startsWith(mark) && selected.endsWith(mark)) {
    write(input, start, end, selected.slice(2, -2), start, end - 4);
    return;
  }
  const italicBoundary = mark === "*" && value[start - 2] !== "*" && value[end + 1] !== "*";
  const codeBoundary = mark === "`" && value[start - 2] !== "`" && value[end + 1] !== "`";
  if ((mark === "**" || mark === "~~" || italicBoundary || codeBoundary) && value.slice(0, start).endsWith(mark) && value.slice(end).startsWith(mark)) {
    write(input, start - mark.length, end + mark.length, selected, start - mark.length, end - mark.length);
    return;
  }
  if (mark === "`" && selected.includes("`")) {
    const longest = Math.max(...Array.from(selected.matchAll(/`+/g), match => match[0].length));
    mark = "`".repeat(longest + 1);
  }
  const pad = mark.startsWith("`") && (/^`|`$/.test(selected) ||
    (selected.startsWith(" ") && selected.endsWith(" ") && selected.trim())) ? " " : "";
  const offset = mark.length + pad.length;
  write(input, start, end, mark + pad + selected + pad + mark, start + offset, end + offset);
}

function linkLabel(text) {
  return text.replace(/[\\\[\]]/g, "\\$&");
}

export function editShortcut(input, event) {
  if (event.isComposing || event.keyCode === 229 || event.altKey) return false;
  const mod = event.metaKey || event.ctrlKey;
  const key = event.key.toLowerCase();
  const marks = { b: "**", i: "*", e: "`" };
  if (mod && !event.shiftKey && Object.hasOwn(marks, key)) {
    inlineFormat(input, marks[key]);
    return true;
  }
  if (mod && event.shiftKey && key === "x") {
    inlineFormat(input, "~~");
    return true;
  }
  if (mod && !event.shiftKey && key === "k") {
    const { value, selectionStart: start, selectionEnd: end } = input;
    const label = linkLabel(value.slice(start, end));
    const caret = start + (label ? label.length + 3 : 1);
    write(input, start, end, "[" + label + "]()", caret);
    return true;
  }
  return false; // unbound
}

export function pasteLink(input, event) {
  const { value, selectionStart: start, selectionEnd: end } = input;
  if (start === end || event.defaultPrevented || event.isComposing) return false;
  const url = event.clipboardData?.getData("text/plain")?.trim();
  if (!url || !/^https?:\/\/[^\s<>]+$/i.test(url)) return false;
  try {
    new URL(url);
  } catch {
    return false;
  }
  const label = linkLabel(value.slice(start, end));
  const destination = url.replace(/[()\\]/g, ch =>
    "%" + ch.charCodeAt(0).toString(16).toUpperCase());
  const link = "[" + label + "](" + destination + ")";
  write(input, start, end, link, start + link.length);
  return true;
}
