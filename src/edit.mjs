function write(input, from, to, text, start, end = start) {
  const direction = input.selectionDirection;
  input.setRangeText(text, from, to, "end");
  input.setSelectionRange(start, end, direction);
  input.dispatchEvent(new InputEvent("input", { bubbles: true }));
}

function inlineFormat(input, mark) {
  const { value, selectionStart: start, selectionEnd: end } = input;
  const selected = value.slice(start, end);
  if (
    mark !== "`" &&
    selected.length > 2 * mark.length &&
    selected.startsWith(mark) &&
    selected.endsWith(mark)
  ) {
    const body = selected.slice(mark.length, -mark.length);
    // Ambiguous or independent delimiter runs must keep their original source.
    if (
      body.includes(mark) ||
      body.startsWith(mark[0]) ||
      body.endsWith(mark[0]) ||
      /^\s|\s$/.test(body) ||
      /\\*$/.exec(body)[0].length % 2 !== 0
    )
      return;
    write(input, start, end, body, start, end - 2 * mark.length);
    return;
  }
  const italicBoundary =
    mark === "*" && value[start - 2] !== "*" && value[end + 1] !== "*";
  let pad = "";
  if (mark === "`") {
    let longest = 0;
    for (const match of selected.matchAll(/`+/g))
      longest = Math.max(longest, match[0].length);
    mark = "`".repeat(longest + 1);
    if (
      /^`|`$/.test(selected) ||
      (selected.startsWith(" ") && selected.endsWith(" ") && selected.trim())
    )
      pad = " ";
  }
  const offset = mark.length + pad.length;
  const left = value.slice(0, start),
    right = value.slice(end);
  const codeBoundary =
    mark.startsWith("`") &&
    value[start - offset - 1] !== "`" &&
    value[end + offset] !== "`";
  if (
    (mark === "**" || mark === "~~" || italicBoundary || codeBoundary) &&
    left.endsWith(mark + pad) &&
    right.startsWith(pad + mark)
  ) {
    if (!codeBoundary && selected.includes(mark)) return;
    write(
      input,
      start - offset,
      end + offset,
      selected,
      start - offset,
      end - offset,
    );
    return;
  }
  write(
    input,
    start,
    end,
    mark + pad + selected + pad + mark,
    start + offset,
    end + offset,
  );
}

function linkLabel(text) {
  return text.replace(/[\\\[\]]/g, "\\$&");
}

function selectedLines(input) {
  const { value, selectionStart: start, selectionEnd: end } = input;
  const from = value.slice(0, start).lastIndexOf("\n") + 1;
  const last = end > start && value[end - 1] === "\n" ? end - 1 : end;
  const newline = value.indexOf("\n", last);
  const to = newline < 0 ? value.length : newline;
  return { from, to, lines: value.slice(from, to).split("\n") };
}

function formatLines(input, transform) {
  const { from, to, lines } = selectedLines(input);
  const start = input.selectionStart,
    end = input.selectionEnd;
  const updated = transform(lines);
  const text = updated.join("\n");
  if (text === lines.join("\n")) return;
  // Prefix changes keep offsets relative to the unchanged end of each line.
  function move(offset) {
    let oldLine = from,
      newLine = from;
    for (let i = 0; i < lines.length; i++) {
      const oldEnd = oldLine + lines[i].length;
      if (offset <= oldEnd) {
        return newLine + Math.max(0, updated[i].length - (oldEnd - offset));
      }
      oldLine = oldEnd + 1;
      newLine += updated[i].length + 1;
    }
    return offset + text.length - (to - from);
  }
  write(input, from, to, text, move(start), move(end));
}

const listPrefix = /^(\s*)(?:[-+*]|\d{1,9}[.)])[ \t]+/;
function listLine(line, marker) {
  return line.replace(/^(\s*)(?:(?:[-+*]|\d{1,9}[.)])[ \t]+)?/, "$1" + marker);
}

function insideCodeFence(source) {
  let fence = "";
  for (const line of source.split("\n")) {
    const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(
      line.replace(/^(?: {0,3}>[ \t]?)+/, ""),
    );
    if (!match) continue;
    const [, marker, rest] = match;
    if (fence) {
      if (
        marker[0] === fence[0] &&
        marker.length >= fence.length &&
        !rest.trim()
      )
        fence = "";
    } else if (marker[0] === "~" || !rest.includes("`")) {
      fence = marker;
    }
  }
  return Boolean(fence);
}

// A list item's content indentation is relative to its marker and padding.
// Four additional columns of indentation start literal code inside that item.
function inCodeLine(value, from) {
  const previous = value.slice(0, from);
  if (insideCodeFence(previous)) return true;
  const stripQuote = (line) => line.replace(/^(?: {0,3}>[ \t]?)+/, "");
  const indentColumns = (leading) => {
    let columns = 0;
    for (const char of leading)
      columns += char === "\t" ? 4 - (columns % 4) : 1;
    return columns;
  };
  const indent = indentColumns(
    /^[ \t]*/.exec(stripQuote(value.slice(from)))[0],
  );
  if (indent < 4) return false;

  const parents = [];
  for (const source of previous.split("\n")) {
    const line = stripQuote(source);
    if (!line.trim()) continue;
    const leading = /^[ \t]*/.exec(line)[0];
    const depth = indentColumns(leading);
    while (parents.length && depth < parents.at(-1)) parents.pop();
    const base = parents.at(-1) ?? 0;
    if (depth >= base + 4) continue;
    const marker = /^(?:[-+*]|\d{1,9}[.)])([ \t]+)/.exec(
      line.slice(leading.length),
    );
    if (marker) {
      const width = indentColumns(leading + marker[0]);
      const endMarker = depth + marker[0].length - marker[1].length;
      parents.push(width - endMarker > 4 ? endMarker + 1 : width);
    }
  }
  while (parents.length && indent < parents.at(-1)) parents.pop();
  return indent >= (parents.at(-1) ?? 0) + 4;
}

function continueLine(input) {
  const { value, selectionStart: caret, selectionEnd: end } = input;
  if (caret !== end) return false;
  const from = value.slice(0, caret).lastIndexOf("\n") + 1;
  const prefix = value.slice(from, caret);
  const quote = /^(?: {0,3}>[ \t]?)+/.exec(prefix)?.[0] || "";
  const item = /^([ \t]*)([-+*]|\d{1,9}[.)])([ \t]+)(.*)$/.exec(
    prefix.slice(quote.length),
  );
  if ((!item && !quote) || inCodeLine(value, from)) return false;
  if (!item) {
    const body = prefix.slice(quote.length);
    if (!body.trim() && (caret === value.length || value[caret] === "\n")) {
      const outer = quote.slice(0, quote.lastIndexOf(">"));
      write(input, from, caret, outer, from + outer.length);
    } else {
      write(input, caret, end, "\n" + quote, caret + quote.length + 1);
    }
    return true;
  }
  if (!item[4].trim() || /^\[[ xX]\][ \t]*$/.test(item[4])) {
    const newline = value.indexOf("\n", caret);
    const to = newline < 0 ? value.length : newline;
    if (value.slice(caret, to).trim()) return false;
    write(input, from, to, quote, from + quote.length);
    return true;
  }
  let marker = item[2];
  if (/^\d/.test(marker)) {
    const digits = marker.slice(0, -1);
    const nextNumber = String(Number(digits) + 1);
    if (nextNumber.length > 9) return false;
    marker = nextNumber.padStart(digits.length, "0") + marker.at(-1);
  }
  const task = /^\[[ xX]\]([ \t]+|$)/.exec(item[4]);
  const next =
    "\n" +
    quote +
    item[1] +
    marker +
    item[3] +
    (task ? "[ ]" + (task[1] || " ") : "");
  write(input, caret, end, next, caret + next.length);
  return true;
}

export function editShortcut(input, event) {
  if (
    input.readOnly ||
    input.disabled ||
    event.defaultPrevented ||
    event.isComposing ||
    event.keyCode === 229 ||
    event.altKey
  )
    return false;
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
  const digit =
    /^Digit([1-6])$/.exec(event.code)?.[1] ?? (/^[1-6]$/.test(key) ? key : "");
  if (mod && event.shiftKey && digit) {
    formatLines(input, (lines) =>
      lines.map((line) =>
        line.replace(
          /^( {0,3})(?:#{1,6}(?:[ \t]+|$))?/,
          "$1" + "#".repeat(Number(digit)) + " ",
        ),
      ),
    );
    return true;
  }
  if (mod && event.shiftKey && (event.code === "Digit0" || key === "0")) {
    formatLines(input, (lines) =>
      lines.map((line) => line.replace(/^( {0,3})#{1,6}(?:[ \t]+|$)/, "$1")),
    );
    return true;
  }
  if (mod && event.shiftKey && (key === "." || event.code === "Period")) {
    const quoted = /^( {0,3})> ?/;
    formatLines(input, (lines) => {
      const remove = lines.every((line) => quoted.test(line));
      return lines.map((line) =>
        remove ? line.replace(quoted, "$1") : "> " + line,
      );
    });
    return true;
  }
  if (mod && event.shiftKey && (event.code === "Digit8" || key === "8")) {
    formatLines(input, (lines) => {
      const remove = lines.every((line) => /^\s*[-+*][ \t]+/.test(line));
      return lines.map((line) =>
        remove ? line.replace(listPrefix, "$1") : listLine(line, "- "),
      );
    });
    return true;
  }
  if (mod && event.shiftKey && (event.code === "Digit7" || key === "7")) {
    formatLines(input, (lines) => {
      const remove = lines.every((line) => /^\s*\d{1,9}[.)][ \t]+/.test(line));
      let index = 0;
      return lines.map((line) =>
        remove
          ? line.replace(listPrefix, "$1")
          : listLine(line, ++index + ". "),
      );
    });
    return true;
  }
  if (mod && event.shiftKey && (event.code === "Digit9" || key === "9")) {
    const task = /^(\s*)(?:[-+*]|\d{1,9}[.)])[ \t]+\[[ xX]\][ \t]+/;
    formatLines(input, (lines) => {
      const remove = lines.every((line) => task.test(line));
      return lines.map((line) =>
        remove
          ? line.replace(task, "$1")
          : task.test(line)
            ? line
            : listLine(line, "- [ ] "),
      );
    });
    return true;
  }
  if (mod && event.shiftKey && key === "c") {
    const task = /^(\s*(?:[-+*]|\d{1,9}[.)])[ \t]+)\[([ xX])\](?=[ \t]|$)/;
    const { lines } = selectedLines(input);
    if (!lines.some((line) => task.test(line))) return false;
    const check = lines.some((line) => task.exec(line)?.[2] === " ");
    formatLines(input, (rows) =>
      rows.map((line) => line.replace(task, "$1[" + (check ? "x" : " ") + "]")),
    );
    return true;
  }
  if (!mod && !event.shiftKey && key === "enter") return continueLine(input);
  if (!mod && key === "tab") {
    formatLines(input, (lines) =>
      lines.map((line) =>
        event.shiftKey ? line.replace(/^(?:  |\t| )/, "") : "  " + line,
      ),
    );
    return true;
  }
  if (!mod && event.shiftKey && key === "enter") {
    const { value, selectionStart: start, selectionEnd: end } = input;
    const from = value.slice(0, start).lastIndexOf("\n") + 1;
    if (inCodeLine(value, from)) return false;
    const spaces = / *$/.exec(value.slice(from, start))[0].length;
    write(input, start - spaces, end, "  \n", start - spaces + 3);
    return true;
  }
  return false; // unbound
}

export function pasteLink(input, event) {
  const { value, selectionStart: start, selectionEnd: end } = input;
  if (
    input.readOnly ||
    input.disabled ||
    start === end ||
    event.defaultPrevented ||
    event.isComposing
  )
    return false;
  if (value.slice(start, end).includes("\n")) return false;
  const url = event.clipboardData?.getData("text/plain")?.trim();
  if (!url || !/^https?:\/\/[^\s<>]+$/i.test(url)) return false;
  try {
    const parsed = new URL(url);
    if (parsed.username || parsed.password) return false;
  } catch {
    return false;
  }
  const label = linkLabel(value.slice(start, end));
  const destination = url.replace(
    /[()\\]/g,
    (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase(),
  );
  const link = "[" + label + "](" + destination + ")";
  write(input, start, end, link, start + link.length);
  return true;
}
