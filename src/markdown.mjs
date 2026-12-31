import { randomBytes } from "node:crypto";
import hljs from "highlight.js/lib/common";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import MarkdownIt from "markdown-it";
import markdownItFootnote from "markdown-it-footnote";
import { parseFragment, serialize } from "parse5";
import { safeDecode, slugify } from "./core.mjs";
import { svgAttribute, svgNS, svgTags } from "./html.mjs";
import { renderMath } from "./math.cjs";

hljs.registerLanguage("dockerfile", dockerfile);

const md = new MarkdownIt({ html: true, linkify: true, typographer: false });
md.use(markdownItFootnote);
// Allow file:// links so local file links (including #L line specs) parse as
// link_open tokens; our host resolver still enforces trusted/untrusted rules.
const defaultValidateLink = md.validateLink.bind(md);
md.validateLink = (url) =>
  /^file:\/\//i.test(url.trim()) || defaultValidateLink(url);
const escape = md.utils.escapeHtml;

// Override footnote link renderers so anchors work inside our SPA/webview.
md.renderer.rules.footnote_ref = (tokens, idx, options, env, slf) => {
  const id = slf.rules.footnote_anchor_name(tokens, idx, options, env, slf);
  const caption = slf.rules.footnote_caption(tokens, idx, options, env, slf);
  const number = tokens[idx].meta.id + 1;
  let refid = id;
  if (tokens[idx].meta.subId > 0) refid += `:${tokens[idx].meta.subId}`;
  return `<sup class="footnote-ref"><a href="#" data-anchor="fn${escape(id)}" id="fnref${escape(refid)}" aria-label="Footnote ${number}">${caption}</a></sup>`;
};
md.renderer.rules.footnote_anchor = (tokens, idx, options, env, slf) => {
  let id = slf.rules.footnote_anchor_name(tokens, idx, options, env, slf);
  const { id: index, subId } = tokens[idx].meta;
  if (subId > 0) id += `:${subId}`;
  const label = `Back to reference ${subId + 1} for footnote ${index + 1}`;
  return ` <a href="#" data-anchor="fnref${escape(id)}" class="footnote-backref" aria-label="${label}">\u21a9\ufe0e</a>`;
};

const mdAllowedTags = new Set(
  "details summary br hr sub sup kbd mark u del ins s abbr small center div span p a img table thead tbody tfoot tr th td colgroup col ul ol li dl dt dd h1 h2 h3 h4 h5 h6 blockquote pre code figure figcaption b i em strong q cite time ruby rt rp wbr section article aside header footer main nav".split(
    " ",
  ),
);
const mdVoidTags = new Set(["br", "hr", "img", "col", "wbr"]);
const mdBlockedBlockTags = new Set(
  "script style iframe frame frameset object embed form textarea select noscript template xmp plaintext noembed noframes".split(
    " ",
  ),
);
const mdBlockedVoidTags = new Set(
  "meta base link input button portal fencedframe".split(" "),
);
const mdAllowedAttrs = new Set(
  "alt title colspan rowspan width height open lang dir style class id align valign bgcolor border cellspacing cellpadding span scope start reversed datetime cite".split(
    " ",
  ),
);
const ALERT_LABELS = {
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
};

function sanitizeStyle(value) {
  return value
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/url\s*\([^)]*\)/gi, "")
    .replace(/expression\s*\([^)]*\)/gi, "")
    .replace(/@import[^;]*(;|$)/gi, "")
    .replace(/behavior\s*:[^;]*(;|$)/gi, "")
    .trim();
}

function escapeAttr(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function parseRawAttrs(raw) {
  if (!raw.trim()) return [];
  const markup = `<div${raw}>`;
  const node = parseFragment(markup, { sourceCodeLocationInfo: true }).childNodes[0];
  const locations = node?.sourceCodeLocation?.attrs;
  return (node?.attrs ?? []).map(({ name, value }) => {
    const location = locations?.[name];
    const original = location ? markup.slice(location.startOffset, location.endOffset) : "";
    return { name, value, hasValue: original.includes("=") };
  });
}

function buildSafeAttrs(tag, rawAttrs, image, link) {
  const out = [];
  let hasTitle = false;
  let hrefVal;
  let srcVal;

  for (const { name, value, hasValue } of rawAttrs) {
    if (name.startsWith("on")) continue;
    if (
      ["data-edit", "data-link", "data-anchor", "data-check", "data-link-blocked"].includes(name) ||
      name.startsWith("data-mdhtml-")
    )
      continue;
    if (tag === "a" && name === "href") {
      hrefVal = value;
      continue;
    }
    if (tag === "img" && name === "src") {
      srcVal = value;
      continue;
    }
    if (name === "style") {
      const cleaned = sanitizeStyle(value);
      if (cleaned) out.push(`style="${escapeAttr(cleaned)}"`);
      continue;
    }
    if (name === "title") {
      hasTitle = true;
      out.push(`title="${escapeAttr(value)}"`);
      continue;
    }
    if (
      mdAllowedAttrs.has(name) ||
      name.startsWith("aria-") ||
      name.startsWith("data-")
    ) {
      out.push(hasValue ? `${name}="${escapeAttr(value)}"` : name);
    }
  }

  if (tag === "img" && srcVal !== undefined) {
    const resolved = image ? image(srcVal) : undefined;
    if (resolved) out.push(`src="${escapeAttr(resolved)}"`);
  }
  if (tag === "a" && hrefVal !== undefined) {
    out.push('href="#"');
    if (!hasTitle) out.push(`title="${escapeAttr(hrefVal)}"`);
    if (hrefVal.startsWith("#")) {
      out.push(`data-anchor="${escapeAttr(safeDecode(hrefVal.slice(1)))}"`);
    } else if (link) {
      const linkId = link(hrefVal);
      if (linkId !== undefined) out.push(`data-link="${escapeAttr(linkId)}"`);
      else out.push('data-link-blocked="1"');
    }
  }
  return out.length ? " " + out.join(" ") : "";
}

function sanitizeSvgNode(node) {
  node.childNodes = node.childNodes.filter((child) => {
    if (!child.tagName) return child.nodeName === "#text";
    if (child.namespaceURI !== svgNS || !svgTags.has(child.tagName))
      return false;
    if (child.tagName === "fedropshadow")
      child.nodeName = child.tagName = "feDropShadow";
    child.attrs = child.attrs.filter(svgAttribute);
    sanitizeSvgNode(child);
    return true;
  });
}

function sanitizeSvgBlock(raw) {
  const frag = parseFragment(raw);
  sanitizeSvgNode(frag);
  return serialize(frag);
}

// Sanitize embedded HTML while preserving split container open/close tags
// (such as <details><summary>...</summary> ...markdown... </details>).
function sanitizeMdHtml(raw, image, link, restoreAttrs, onFirstOpen) {
  let out = "";
  let i = 0;

  while (i < raw.length) {
    const lt = raw.indexOf("<", i);
    if (lt < 0) {
      out += raw.slice(i);
      break;
    }
    out += raw.slice(i, lt);

    // Strip HTML comments safely.
    if (raw.startsWith("<!--", lt)) {
      const endComment = raw.indexOf("-->", lt + 4);
      i = endComment < 0 ? raw.length : endComment + 3;
      continue;
    }

    // Complete SVG block delegated to parse5 + strict static SVG allowlist.
    if (/^<svg(?:\s|>|\/)/i.test(raw.slice(lt))) {
      let depth = 0;
      let cursor = lt;
      const svgTagRe = /<\/?svg(?:\s[^<>]*)?\/?>/gi;
      svgTagRe.lastIndex = lt;
      let endIdx = -1;
      let m;
      while ((m = svgTagRe.exec(raw))) {
        const tok = m[0];
        if (tok.startsWith("</")) depth--;
        else if (!tok.endsWith("/>")) depth++;
        if (depth <= 0) {
          endIdx = svgTagRe.lastIndex;
          break;
        }
        cursor = svgTagRe.lastIndex;
      }
      if (endIdx > lt) {
        out += sanitizeSvgBlock(raw.slice(lt, endIdx));
        i = endIdx;
        continue;
      }
      void cursor;
    }

    const tagMatch =
      /^<(\/)?([a-zA-Z][a-zA-Z0-9-]*)((?:\s+(?:[^>"']|"[^"]*"|'[^']*')*)?\s*)(\/)?>/.exec(
        raw.slice(lt),
      );
    if (!tagMatch) {
      out += "&lt;";
      i = lt + 1;
      continue;
    }
    const [full, isClose, rawName, rawAttrStr, isSelfClose] = tagMatch;
    const tag = rawName.toLowerCase();
    const afterTag = lt + full.length;

    if (mdBlockedBlockTags.has(tag)) {
      if (isClose || isSelfClose) {
        i = afterTag;
        continue;
      }
      const closeRe = new RegExp(`</${tag}\\s*>`, "gi");
      closeRe.lastIndex = afterTag;
      const cm = closeRe.exec(raw);
      i = cm ? closeRe.lastIndex : raw.length;
      continue;
    }
    if (mdBlockedVoidTags.has(tag)) {
      i = afterTag;
      continue;
    }
    if (!mdAllowedTags.has(tag)) {
      // Preserve unknown / JSX tags as literal escaped text.
      out += escape(full);
      i = afterTag;
      continue;
    }
    if (isClose) {
      if (!mdVoidTags.has(tag)) out += `</${tag}>`;
      i = afterTag;
      continue;
    }
    const parsedAttrs = parseRawAttrs(rawAttrStr || "").map((attr) => ({
      ...attr,
      value: restoreAttrs(attr.value),
    }));
    const safeAttrStr = buildSafeAttrs(tag, parsedAttrs, image, link);
    if (onFirstOpen) {
      onFirstOpen(out.length + tag.length + 1 + safeAttrStr.length);
      onFirstOpen = undefined;
    }
    out += mdVoidTags.has(tag)
      ? `<${tag}${safeAttrStr}>`
      : isSelfClose
        ? `<${tag}${safeAttrStr}></${tag}>`
        : `<${tag}${safeAttrStr}>`;
    i = afterTag;
  }

  return out;
}

function isBalancedHtml(html) {
  const stack = [];
  const re = /<\/?([a-z][a-z0-9-]*)(?:\s+(?:[^>"']|"[^"]*"|'[^']*')*)?\s*(\/?)>/gi;
  let m;
  while ((m = re.exec(html))) {
    const isClose = m[0].startsWith("</");
    const tag = m[1].toLowerCase();
    const isSelf = m[2] === "/" || mdVoidTags.has(tag);
    if (isSelf) continue;
    if (isClose) {
      if (!stack.length || stack.at(-1) !== tag) return false;
      stack.pop();
    } else {
      stack.push(tag);
    }
  }
  return stack.length === 0;
}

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
  const edit = id === undefined ? "" : ` data-edit="${id}"`;
  return `<span class="formula"${edit}>${content}</span>`;
}

function inlineLabel(tokens) {
  return tokens
    .map((token) => {
      if (token.type === "text" || token.type === "code_inline") return token.content;
      if (token.type === "image") return inlineLabel(token.children ?? []);
      if (token.type === "softbreak" || token.type === "hardbreak") return " ";
      return "";
    })
    .join("");
}

function fenceLanguage(info) {
  const trimmed = info.trim();
  const attributes = /^\{\s*\.([a-z][\w+-]*)(?=[\s}])/i.exec(trimmed);
  const chunk = /^\{([a-z][\w+-]*)(?=[,\s}])[^}]*\}/i.exec(trimmed);
  return attributes?.[1] ?? chunk?.[1] ?? trimmed.split(/\s+/)[0] ?? "";
}

function highlightCode(rawCode, rawLang) {
  const lang = fenceLanguage(rawLang);
  if (lang && hljs.getLanguage(lang)) {
    try {
      return {
        lang,
        html: hljs.highlight(rawCode, { language: lang, ignoreIllegals: true })
          .value,
      };
    } catch {}
  }
  return { lang, html: escape(rawCode) };
}

function codeBlock(content, info, editId) {
  const { lang, html: highlighted } = highlightCode(content, info);
  const langClass = lang ? ` language-${escape(lang)}` : "";
  const edit = editId === undefined ? "" : ` data-edit="${editId}"`;
  return `<div class="code-wrap"${edit}><div class="code-bar"><span class="code-lang">${escape(lang)}</span><button type="button" class="copy-code" aria-label="Copy code">Copy</button></div><pre><code class="hljs${langClass}">${highlighted}</code></pre></div>\n`;
}

// Replace frontmatter & math before pipe-table splitting. Track original line
// boundaries even when a frontmatter block or display equation spans lines.
function mask(source, add) {
  const prefix = "MATH" + randomBytes(12).toString("hex");
  const values = [],
    rawValues = [],
    starts = [0];
  let out = "",
    i = 0;
  let frontmatter = null;

  const fmOpen = /^---(?:\r\n?|\n)/.exec(source);
  const fmClose = /(?:^|[\r\n])---(?:\r\n?|\n|$)/g;
  fmClose.lastIndex = fmOpen ? fmOpen[0].length - 1 : 0;
  const fmMatch = fmOpen && fmClose.exec(source);
  if (fmMatch) {
    const closeStart = fmMatch.index + 1;
    const rawFm = source.slice(0, fmClose.lastIndex);
    const fmId = add(0, closeStart + 3);
    const fmBody = source
      .slice(fmOpen[0].length, closeStart)
      .replace(/(?:\r\n?|\n)$/, "");
    const fmPlaceholder = prefix + "FMZ";
    frontmatter = {
      placeholder: fmPlaceholder,
      html: `<details class="frontmatter" data-edit="${fmId}"><summary>Frontmatter</summary><pre><code>${escape(fmBody)}</code></pre></details>\n`,
    };
    out += fmPlaceholder;
    for (const m of rawFm.matchAll(/\r\n?|\n/g)) {
      out += m[0];
      starts.push(m.index + m[0].length);
    }
    i = rawFm.length;
  }

  const bodySource = source.slice(i);
  const bodyLines = [i];
  for (const m of bodySource.matchAll(/\r\n?|\n/g))
    bodyLines.push(i + m.index + m[0].length);
  const code = new Map();
  for (const t of md.parse(bodySource, {})) {
    if (["code_block", "fence"].includes(t.type))
      code.set(bodyLines[t.map[0]], bodyLines[t.map[1]] ?? source.length);
  }

  const delimiters = { $$: "$$", $: "$", "\\(": "\\)", "\\[": "\\]" };
  function copy(end) {
    for (; i < end; i++) {
      out += source[i];
      if (source[i] === "\n" || (source[i] === "\r" && source[i + 1] !== "\n"))
        starts.push(i + 1);
    }
  }
  while (i < source.length) {
    if (code.has(i)) {
      copy(code.get(i));
      continue;
    }
    if (source[i] === "`") {
      const ticks = /^`+/.exec(source.slice(i))[0];
      const runs = /`+/g;
      runs.lastIndex = i + ticks.length;
      let end = runs.exec(source);
      while (end && end[0].length !== ticks.length) end = runs.exec(source);
      if (end && !/(?:\r\n?|\n)[ \t]*(?:\r\n?|\n)/.test(source.slice(i, end.index).replaceAll("\r\n", "\n"))) {
        copy(end.index + ticks.length);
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
        /[\r\n]/.test(source[j]) &&
        (!display ||
          code.has(j + (source.startsWith("\r\n", j) ? 2 : 1)) ||
          /^[ \t]*[\r\n]/.test(
            source.slice(j + (source.startsWith("\r\n", j) ? 2 : 1)),
          ))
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
    rawValues.push(source.slice(start, end));
    values.push(() => formula(body, display, add(start, end)));
    i = end;
  }
  return { out, starts, prefix, values, rawValues, frontmatter };
}

export function markdown(source, add, image, link, meta = null) {
  const { out, starts, prefix, values, rawValues, frontmatter } = mask(
    source,
    add,
  );
  const tokens = md.parse(out, {});
  const span = (t) => {
    const start = starts[t.map[0]];
    let end = starts[t.map[1]] ?? source.length;
    while (end > start && /[\r\n]/.test(source[end - 1])) end--;
    return add(start, end);
  };
  const mathTokenRe = new RegExp(prefix + "(\\d+)Z", "g");
  const literalMath = (text) =>
    text.replace(mathTokenRe, (_, n) => rawValues[Number(n)] ?? "");
  // HTML attributes are already decoded. Decode only the masked part once,
  // keeping any quote in it inside the original attribute.
  const attributeMath = (text) =>
    text.replace(mathTokenRe, (_, n) => {
      const raw = rawValues[Number(n)] ?? "";
      if (!raw.includes("&")) return raw;
      return parseRawAttrs(' title="' + raw.replaceAll('"', "&quot;") + '"')[0].value;
    });
  const expandMathInTextNodes = (html, codeTags = []) =>
    html
      .split(/(<[^>]*>)/g)
      .map((part, idx) => {
        if (idx % 2) {
          const codeTag = /^<(\/?)(code|pre)(?:\s|>)/.exec(part);
          if (codeTag) {
            const [, closing, tag] = codeTag;
            if (!closing) codeTags.push(tag);
            else if (codeTags.at(-1) === tag) codeTags.pop();
          }
          return part.replace(mathTokenRe, (_, n) =>
            escapeAttr(rawValues[Number(n)] ?? ""),
          );
        }
        return codeTags.length
          ? part.replace(mathTokenRe, (_, n) => escape(rawValues[Number(n)] ?? ""))
          : part.replace(mathTokenRe, (_, n) => values[Number(n)]());
      })
      .join("");
  const usedSlugs = new Set();
  for (const token of tokens) {
    if (token.type === "footnote_open") usedSlugs.add(`fn${token.meta.id + 1}`);
    if (token.type === "footnote_anchor") {
      const { id, subId } = token.meta;
      usedSlugs.add(`fnref${id + 1}${subId > 0 ? `:${subId}` : ""}`);
    }
  }
  let listDepth = 0;
  let quoteDepth = 0;
  const itemStack = [];
  const tableWrapStack = [];
  const processed = [];

  for (let idx = 0; idx < tokens.length; idx++) {
    const t = tokens[idx];

    // Replace masked frontmatter paragraph with collapsible details card.
    if (
      frontmatter &&
      t.type === "paragraph_open" &&
      tokens[idx + 1]?.type === "inline" &&
      tokens[idx + 1].content === frontmatter.placeholder &&
      tokens[idx + 2]?.type === "paragraph_close"
    ) {
      processed.push({
        ...t,
        type: "html_block",
        tag: "",
        nesting: 0,
        children: null,
        content: frontmatter.html,
      });
      idx += 2;
      continue;
    }

    if (t.type === "list_item_close") {
      listDepth--;
      itemStack.pop();
    }
    if (t.type === "blockquote_close") quoteDepth--;

    // Heading IDs and outline extraction.
    if (t.type === "heading_open" && tokens[idx + 1]?.type === "inline") {
      const children = tokens[idx + 1].children ?? [];
      const plain = inlineLabel(children).replace(mathTokenRe, (_, n) =>
        (rawValues[Number(n)] ?? "")
          .replace(/^(?:\$\$?|\\\[|\\\()|(?:\$\$?|\\\]|\\\))$/g, "")
          .trim(),
      );
      const base = slugify(plain) || "section";
      let id = base;
      let suffix = 1;
      while (usedSlugs.has(id)) {
        id = `${base}-${suffix++}`;
      }
      usedSlugs.add(id);
      t.attrSet("id", id);
      if (meta?.headings) {
        meta.headings.push({
          level: Number(t.tag.slice(1)),
          text: plain.trim(),
          id,
        });
      }
    }

    // GitHub Alerts (> [!NOTE|TIP|IMPORTANT|WARNING|CAUTION])
    let alertTitleToken = null;
    let skipEmptyAlertPara = false;
    if (
      t.type === "blockquote_open" &&
      tokens[idx + 1]?.type === "paragraph_open" &&
      tokens[idx + 2]?.type === "inline" &&
      tokens[idx + 2].children?.length
    ) {
      const firstInline = tokens[idx + 2];
      const firstChild = firstInline.children[0];
      const marker = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?=[ \t\n]|$)/i;
      const alertMatch =
        firstChild?.type === "text" && marker.test(firstInline.content)
          ? /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]*$|[ \t]+)/i.exec(
              firstChild.content,
            )
          : null;
      if (alertMatch) {
        const kind = alertMatch[1].toLowerCase();
        t.attrJoin("class", `markdown-alert markdown-alert-${kind}`);
        const consumedAll = alertMatch[0].length === firstChild.content.length;
        if (consumedAll) {
          firstInline.children.shift();
          if (
            firstInline.children[0]?.type === "softbreak" ||
            firstInline.children[0]?.type === "hardbreak"
          ) {
            firstInline.children.shift();
          }
          if (!firstInline.children.length) skipEmptyAlertPara = true;
        } else {
          firstChild.content = firstChild.content
            .slice(alertMatch[0].length)
            .trimStart();
        }
        alertTitleToken = {
          ...t,
          type: "html_block",
          tag: "",
          nesting: 0,
          children: null,
          content: `<p class="markdown-alert-title">${ALERT_LABELS[kind]}</p>\n`,
        };
      }
    }

    // Assign editable block IDs (skip nested blocks inside lists/blockquotes).
    if (t.type === "blockquote_open") {
      if (t.map && !listDepth && !quoteDepth) {
        t.attrSet("data-edit", String(span(t)));
      }
      quoteDepth++;
      processed.push(t);
      if (alertTitleToken) processed.push(alertTitleToken);
      if (skipEmptyAlertPara) idx += 3;
      continue;
    }

    if (t.type === "table_open") {
      const wrapped = true;
      tableWrapStack.push(wrapped);
      processed.push({
        ...t,
        type: "html_block",
        tag: "",
        nesting: 0,
        children: null,
        content: '<div class="table-wrap">\n',
      });
      if (t.map && !listDepth && !quoteDepth) {
        t.attrSet("data-edit", String(span(t)));
      }
      processed.push(t);
      continue;
    }

    if (t.type === "table_close") {
      processed.push(t);
      if (tableWrapStack.pop()) {
        processed.push({
          ...t,
          type: "html_block",
          tag: "",
          nesting: 0,
          children: null,
          content: "</div>\n",
        });
      }
      continue;
    }

    if (
      t.map &&
      !listDepth &&
      !quoteDepth &&
      ([
        "heading_open",
        "hr",
        "list_item_open",
        "code_block",
        "fence",
      ].includes(t.type) ||
        t.type === "paragraph_open")
    ) {
      const id = span(t);
      t.attrSet("data-edit", String(id));
      if (t.type === "fence") {
        const info = fenceLanguage(t.info).toLowerCase();
        if (info === "math") {
          t.type = "html_block";
          t.content = formula(t.content, true, id);
        } else if (info === "mermaid") {
          t.type = "html_block";
          t.content = `<div class="mermaid-block" data-edit="${id}"><pre class="mermaid-source">${escape(t.content.trim())}</pre></div>\n`;
        } else {
          t.type = "html_block";
          t.content = codeBlock(t.content, t.info, id);
        }
      } else if (t.type === "code_block") {
        t.type = "html_block";
        t.content = codeBlock(t.content, "", id);
      }
      processed.push(t);
      if (t.type === "list_item_open") {
        listDepth++;
        itemStack.push({ token: t, checkedTask: false });
      }
      continue;
    }

    if (t.type === "code_block") {
      t.type = "html_block";
      t.content = codeBlock(t.content, "");
      processed.push(t);
      continue;
    }

    // Nested fence rendering inside lists/blockquotes (no nested data-edit).
    if (t.type === "fence") {
      const info = fenceLanguage(t.info).toLowerCase();
      if (info === "math") {
        t.type = "html_block";
        t.content = formula(t.content, true);
      } else if (info === "mermaid") {
        t.type = "html_block";
        t.content = `<div class="mermaid-block"><pre class="mermaid-source">${escape(t.content.trim())}</pre></div>\n`;
      } else {
        t.type = "html_block";
        t.content = codeBlock(t.content, t.info);
      }
      processed.push(t);
      continue;
    }

    if (t.type === "list_item_open") {
      listDepth++;
      itemStack.push({ token: t, checkedTask: false });
      processed.push(t);
      continue;
    }

    // Sanitize block-level HTML in Markdown (including split <details> tags).
    if (t.type === "html_block") {
      const raw = t.content;
      const isBareClose = /^\s*<\/[a-z][a-z0-9-]*\s*>\s*$/i.test(raw);
      const canEdit = !listDepth && !quoteDepth && t.map && !isBareClose;
      let firstOpen;
      const sanitized = sanitizeMdHtml(raw, image, link, attributeMath, (offset) => {
        firstOpen = offset;
      });
      if (canEdit && sanitized.trim()) {
        const id = span(t);
        if (isBalancedHtml(sanitized)) {
          t.content = `<div class="md-html-block" data-edit="${id}">${expandMathInTextNodes(sanitized)}</div>\n`;
        } else {
          const editable = firstOpen === undefined
            ? sanitized
            : sanitized.slice(0, firstOpen) + ` data-edit="${id}"` + sanitized.slice(firstOpen);
          t.content = expandMathInTextNodes(editable);
        }
      } else {
        t.content = expandMathInTextNodes(sanitized);
      }
      processed.push(t);
      continue;
    }

    if (t.children) {
      let taskCheckboxToken = null;
      // GFM task list checkbox on first inline child of a list item.
      const currentItem = itemStack.at(-1);
      if (
        currentItem &&
        !currentItem.checkedTask &&
        t.type === "inline" &&
        t.children.length
      ) {
        currentItem.checkedTask = true;
        const first = t.children[0];
        const continuation = ["softbreak", "hardbreak"].includes(t.children[1]?.type);
        const taskMatch =
          first?.type === "text"
            ? (continuation ? /^(\[([ xX])\])(?:[ \t]+|$)/ : /^(\[([ xX])\])[ \t]+/).exec(
                first.content,
              )
            : null;
        if (taskMatch && currentItem.token.map) {
          const itemStart = starts[currentItem.token.map[0]];
          const itemEnd = starts[currentItem.token.map[1]] ?? source.length;
          const itemSlice = source.slice(itemStart, itemEnd);
          const markerMatch =
            /^(?:[ \t]*>[ \t]*)*[ \t]*(?:[-*+]|\d+[.)])[ \t]+(\[[ xX]\])/.exec(
              itemSlice,
            );
          if (markerMatch && markerMatch[1] === taskMatch[1]) {
            const pos = itemStart + markerMatch[0].length - markerMatch[1].length;
            if (source.slice(pos, pos + 3) === taskMatch[1]) {
              const checkId = add(pos, pos + 3);
              const checked = taskMatch[2].toLowerCase() === "x";
              currentItem.token.attrJoin("class", "task-list-item");
              first.content = first.content.slice(taskMatch[0].length);
              if (continuation && !first.content && t.children[1]?.type === "softbreak")
                t.children.splice(1, 1);
              const label = inlineLabel(t.children)
                .replace(mathTokenRe, (_, n) => rawValues[Number(n)] ?? "")
                .trim();
              taskCheckboxToken = {
                ...first,
                type: "html_inline",
                content: `<input type="checkbox" class="task-checkbox" data-check="${checkId}" aria-label="${escapeAttr(label || "Task")}"${checked ? " checked" : ""}> `,
              };
            }
          }
        }
      }

      for (const c of t.children) {
        if (c.type === "image" || c.type === "link_open") {
          const title = c.attrGet("title");
          if (title !== null) c.attrSet("title", literalMath(title));
        }
        if (c.type === "image") {
          function restoreAlt(tokens) {
            for (const token of tokens) {
              if (token.type === "text") token.content = literalMath(token.content);
              if (token.children) restoreAlt(token.children);
            }
          }
          restoreAlt(c.children ?? []);
          const src = md.normalizeLink(literalMath(c.attrGet("src")));
          const resolved = image && md.validateLink(src) ? image(src) : undefined;
          c.attrSet("src", resolved || "");
        }
        if (c.type === "link_open") {
          const href = md.normalizeLink(literalMath(c.attrGet("href") || ""));
          c.attrSet("href", "#");
          if (href.startsWith("#")) {
            c.attrSet("data-anchor", safeDecode(href.slice(1)));
            if (!c.attrGet("title")) c.attrSet("title", href);
          } else {
            const linkId = link && md.validateLink(href) ? link(href) : undefined;
            if (linkId !== undefined) {
              c.attrSet("data-link", String(linkId));
              if (!c.attrGet("title")) c.attrSet("title", href);
            } else {
              c.attrSet("data-link-blocked", "1");
            }
          }
        }
      }

      const codeTags = [];
      let automaticLink = false;
      t.children = t.children.flatMap((c) => {
        if (c.type === "link_open") automaticLink = Boolean(c.markup);
        if (c.type === "link_close") automaticLink = false;
        if (c.type === "html_inline") {
          return {
            ...c,
            content: expandMathInTextNodes(
              sanitizeMdHtml(c.content, image, link, attributeMath),
              codeTags,
            ),
          };
        }
        if (c.type !== "text") return c;
        if (codeTags.length || automaticLink)
          return { ...c, content: literalMath(c.content) };
        return c.content.split(mathTokenRe).map((part, k) =>
          k % 2
            ? { ...c, type: "html_inline", content: values[Number(part)]() }
            : { ...c, content: part },
        );
      });
      if (taskCheckboxToken) t.children.unshift(taskCheckboxToken);
    }

    processed.push(t);
  }

  return md.renderer.render(processed, md.options, {});
}
