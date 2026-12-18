import { randomBytes } from "node:crypto";
import MarkdownIt from "markdown-it";
import { renderMath } from "./math.cjs";
const md = new MarkdownIt({ html: false });
const escape = md.utils.escapeHtml;
function formula(body, display, id) {
  let content;
  try {
    content = renderMath(body.trim(), {
      displayMode: display,
      strict: "ignore",
      trust: false,
      maxSize: 50,
      maxExpand: 500,
    });
  } catch (error) {
    content =
      '<span class="error" title="' +
      escape(error.message) +
      '">' +
      escape(body) +
      "</span>";
  }
  return '<span class="formula" data-edit="' + id + '">' + content + "</span>";
}

// Replace math before pipe-table splitting. Track original line boundaries even
// when a display equation consumes several lines.
function mask(source, add) {
  const lines = [0];
  for (const m of source.matchAll(/\n/g)) lines.push(m.index + 1);
  const code = new Map();
  for (const t of md.parse(source, {})) {
    if (["code_block", "fence"].includes(t.type))
      code.set(lines[t.map[0]], lines[t.map[1]] ?? source.length);
  }
  const prefix = "MATH" + randomBytes(12).toString("hex");
  const values = [],
    starts = [0];
  let out = "",
    i = 0;
  const delimiters = { $$: "$$", $: "$", "\\(": "\\)", "\\[": "\\]" };
  function copy(end) {
    for (; i < end; i++) {
      out += source[i];
      if (source[i] === "\n") starts.push(i + 1);
    }
  }
  while (i < source.length) {
    if (code.has(i)) {
      copy(code.get(i));
      continue;
    }
    if (source[i] === "`") {
      const ticks = /^`+/.exec(source.slice(i))[0];
      let end = source.indexOf(ticks, i + ticks.length);
      if (end >= 0 && !/\n\s*\n/.test(source.slice(i, end))) {
        copy(end + ticks.length);
        continue;
      }
      copy(i + ticks.length);
      continue;
    }
    const open = source.startsWith("$$", i)
      ? "$$"
      : source[i] === "\\"
        ? source.slice(i, i + 2)
        : source[i];
    const close = delimiters[open];
    if (!close) {
      copy(
        Math.min(
          source.length,
          i + (source[i] === "\\" && /[\\$`]/.test(source[i + 1]) ? 2 : 1),
        ),
      );
      continue;
    }
    const display = open === "$$" || open === "\\[";
    const from = i + open.length;
    let j = from;
    if (open === "$" && /\s/.test(source[from])) {
      copy(from);
      continue;
    }
    while (j < source.length) {
      if (source.startsWith(close, j) || source[j] === "`") break;
      if (
        source[j] === "\n" &&
        (!display || code.has(j + 1) || /^\s*\n/.test(source.slice(j + 1)))
      )
        break;
      j += source[j] === "\\" ? 2 : 1;
    }
    const body = source.slice(from, j);
    if (
      !source.startsWith(close, j) ||
      !body.trim() ||
      (open === "$" &&
        (/\s$/.test(body) ||
          /\d/.test(source[j + 1]) ||
          /^\d[\d,.]*\s+(?:[a-z]{2,}\b|\\\$)/i.test(body)))
    ) {
      copy(from);
      continue;
    }
    const start = i,
      end = j + close.length;
    out += prefix + values.length + "Z";
    values.push(() => formula(body, display, add(start, end)));
    i = end;
  }
  return { out, starts, prefix, values };
}
export function markdown(source, add, image, link) {
  const { out, starts, prefix, values } = mask(source, add);
  const tokens = md.parse(out, {});
  const span = (t) => {
    const start = starts[t.map[0]];
    let end = starts[t.map[1]] ?? source.length;
    while (end > start && /[\r\n]/.test(source[end - 1])) end--;
    return add(start, end);
  };
  let listDepth = 0;
  for (const t of tokens) {
    if (t.type === "list_item_close") listDepth--;
    if (
      t.map &&
      ([
        "heading_open",
        "table_open",
        "list_item_open",
        "code_block",
        "fence",
      ].includes(t.type) ||
        (t.type === "paragraph_open" && !listDepth))
    ) {
      const id = span(t);
      t.attrSet("data-edit", String(id));
      if (t.type === "fence" && t.info.trim() === "math") {
        t.type = "html_block";
        t.content = formula(t.content, true, id);
      }
    }
    if (t.type === "list_item_open") listDepth++;
    if (!t.children) continue;
    for (const c of t.children) {
      if (c.type === "image") c.attrSet("src", image(c.attrGet("src")) || "");
      if (c.type === "link_open") {
        c.attrSet("data-link", link(c.attrGet("href")));
        c.attrSet("href", "#");
      }
    }
    t.children = t.children.flatMap((c) => {
      if (c.type !== "text") return c;
      return c.content
        .split(new RegExp(prefix + "(\\d+)Z", "g"))
        .map((part, k) =>
          k % 2
            ? { ...c, type: "html_inline", content: values[Number(part)]() }
            : { ...c, content: part },
        );
    });
  }
  return md.renderer.render(tokens, md.options, {});
}
