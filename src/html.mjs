import { parse, serialize } from "parse5";

const attr = (name, value) => ({ name, value: String(value) });
const blocked = new Set(
  "base meta link iframe frame frameset object embed portal fencedframe template noscript xmp plaintext noembed noframes".split(
    " ",
  ),
);
const attrs = new Set(
  "alt title colspan rowspan width height open lang dir style class id type value for role hidden span scope media checked selected multiple size placeholder rows cols disabled start reversed align valign bgcolor border cellspacing cellpadding nowrap".split(
    " ",
  ),
);
const structural = new Set(["html", "head", "body", "style", "title"]);

export function escapeText(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

// Keep offsets in the original string, including CRLF. The browser sees
// decoded text nodes; changing their markup is reserved for source editing.
function mapText(node, parent, index, source, add, texts) {
  const loc = node.sourceCodeLocation;
  if (node.nodeName !== "#text" || !loc || parent === undefined) return;
  const raw = source.slice(loc.startOffset, loc.endOffset);
  // Recovered malformed tables can join text from noncontiguous source.
  if (raw.includes("<")) return;
  const start = raw.length - raw.trimStart().length;
  const end = raw.trimEnd().length;
  if (start >= end || /[\r\n]/.test(raw.slice(start, end))) return;
  const from = raw.slice(0, start).replace(/\r\n?/g, "\n").length;
  const to = node.value.length - raw.slice(end).replace(/\r\n?/g, "\n").length;
  if (from >= to || /[\r\n]/.test(node.value.slice(from, to))) return;
  const id = add(loc.startOffset + start, loc.startOffset + end);
  texts[id] = { parent, index, from, to, value: node.value };
}

export function html(source, add, image, link, mode, nonce, texts = null) {
  const tree = parse(source, { sourceCodeLocationInfo: true });
  const run = mode === "run";
  const images = new Set();
  function visit(parent) {
    parent.childNodes = parent.childNodes.filter((n) => {
      if (!n.tagName)
        return n.nodeName === "#text" || n.nodeName === "#documentType";
      const tag = n.tagName;
      if (blocked.has(tag) || n.namespaceURI !== "http://www.w3.org/1999/xhtml")
        return false;
      const get = (name) => n.attrs.find((a) => a.name === name)?.value;
      if (tag === "script") {
        if (!run || get("src") !== undefined) return false;
        const type = get("type")?.trim().toLowerCase();
        if (
          type &&
          !["text/javascript", "application/javascript", "module"].includes(
            type,
          )
        )
          return false;
        n.attrs = [attr("nonce", nonce)];
        if (type === "module") n.attrs.push(attr("type", type));
        return true;
      }
      const keep = n.attrs.filter(
        ({ name }) =>
          attrs.has(name) ||
          name.startsWith("aria-") ||
          (name.startsWith("data-") && !name.startsWith("data-mdhtml-")),
      );
      if (tag === "input" && get("type")?.toLowerCase() === "file")
        keep.push(attr("disabled", ""));
      if (tag === "img" && get("src")) {
        const url = image(get("src"));
        if (url) {
          keep.push(attr("src", url));
          if (/^https:\/\/[^\s;'"]+$/i.test(url)) images.add(url);
        }
      }
      if (!run && ["textarea", "input"].includes(tag))
        keep.push(attr("readonly", ""));
      if (!run && tag === "a" && get("href")) {
        const href = get("href");
        keep.push(attr("href", "#"));
        keep.push(
          href.startsWith("#")
            ? attr("data-mdhtml-anchor", href.slice(1))
            : attr("data-mdhtml-link", link(href)),
        );
      }
      const loc = n.sourceCodeLocation;
      let id;
      if (!run && loc?.startTag && !structural.has(tag)) {
        id = add(loc.startOffset, loc.endOffset);
        keep.push(attr("data-mdhtml-id", id));
      }
      n.attrs = keep;
      visit(n);
      if (
        texts &&
        id !== undefined &&
        !["textarea", "select", "option"].includes(tag)
      )
        n.childNodes.forEach((child, index) =>
          mapText(child, id, index, source, add, texts),
        );
      return true;
    });
  }
  visit(tree);
  // The child can use embedded CSS and explicitly resolved local images only.
  // In run mode the outer nonce policy still applies alongside the inline-only policy.
  const policy =
    "default-src 'none'; style-src 'unsafe-inline'; img-src " +
    ([...images].join(" ") || "'none'") +
    "; base-uri 'none'; form-action 'none'" +
    (run ? "; script-src 'unsafe-inline'" : "");
  const head = tree.childNodes
    .find((n) => n.tagName === "html")
    .childNodes.find((n) => n.tagName === "head");
  head.childNodes.unshift({
    nodeName: "meta",
    tagName: "meta",
    namespaceURI: head.namespaceURI,
    attrs: [
      attr("http-equiv", "Content-Security-Policy"),
      attr("content", policy),
    ],
    childNodes: [],
    parentNode: head,
  });
  return serialize(tree);
}
