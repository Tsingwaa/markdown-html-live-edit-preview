import { parse, serialize } from "parse5";

const attr = (name, value) => ({ name, value: String(value) });
const blocked = new Set(
  "base meta link iframe frame frameset object embed portal fencedframe template noscript xmp plaintext noembed noframes".split(
    " ",
  ),
);
const attrs = new Set(
  "alt title colspan rowspan width height open lang dir style class id type value for role hidden span headers abbr scope media checked selected multiple size placeholder min max low high optimum step rows cols disabled start reversed align valign bgcolor border cellspacing cellpadding nowrap".split(
    " ",
  ),
);
const structural = new Set(["html", "head", "body", "style", "title"]);
export const svgNS = "http://www.w3.org/2000/svg";
export const svgTags = new Set(
  "svg g defs title desc rect circle ellipse line path polygon polyline text tspan marker linearGradient radialGradient stop clipPath filter feDropShadow fedropshadow feGaussianBlur feOffset feMorphology feBlend feColorMatrix feMerge feMergeNode feFlood feComposite mask pattern".split(
    " ",
  ),
);
const svgAttrs = new Set(
  "id class role viewBox preserveAspectRatio x y dx dy x1 y1 x2 y2 width height rx ry r cx cy fx fy d points transform opacity fill-opacity fill-rule stroke-opacity stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset pathLength pathlength clip-rule stroke-miterlimit vector-effect paint-order shape-rendering text-rendering font-size font-family font-weight font-style font-variant letter-spacing word-spacing white-space text-anchor text-decoration dominant-baseline alignment-baseline baseline-shift textLength lengthAdjust rotate visibility display color markerWidth markerHeight markerUnits refX refY orient offset gradientUnits gradientTransform spreadMethod stop-opacity clipPathUnits radius stdDeviation color-interpolation-filters k1 k2 k3 k4 flood-color flood-opacity in in2 result operator mode values type patternUnits patternTransform patternContentUnits maskUnits maskContentUnits filterUnits primitiveUnits".split(
    " ",
  ),
);
const localRef = /^url\(\s*(["']?)#[\w.:-]+\1\s*\)$/i;

// Only static SVG. Never pass foreignObject, scripts, links, animation,
// arbitrary CSS or external paint servers through to the child frame.
export function svgAttribute({ name, value, namespace }) {
  if (name === "xmlns") return value === svgNS;
  if (namespace) return false;
  if (name === "fill" || name === "stroke" || name === "stop-color")
    return (
      localRef.test(value) ||
      /^(?:#[\da-f]{3,8}|[a-z]+|(?:rgb|hsl)a?\([\d.,% /+-]+\))$/i.test(
        value.trim(),
      )
    );
  if (
    ["marker-start", "marker-mid", "marker-end", "clip-path", "filter", "mask"].includes(
      name,
    )
  )
    return value === "none" || localRef.test(value);
  return (
    svgAttrs.has(name) ||
    name.startsWith("aria-") ||
    (name.startsWith("data-") &&
      !name.startsWith("data-mdhtml-") &&
      ![
        "data-edit",
        "data-link",
        "data-anchor",
        "data-check",
        "data-link-blocked",
      ].includes(name))
  );
}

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

export function html(
  source,
  add,
  image,
  link,
  mode,
  nonce,
  texts = null,
  stylesheet = null,
) {
  const tree = parse(source, { sourceCodeLocationInfo: true });
  const run = mode === "run";
  const images = new Set();
  function visit(parent) {
    parent.childNodes = parent.childNodes.filter((n) => {
      if (!n.tagName)
        return n.nodeName === "#text" || n.nodeName === "#documentType";
      const tag = n.tagName;
      if (n.namespaceURI === svgNS) {
        if (!svgTags.has(tag)) return false;
        if (tag === "fedropshadow") n.nodeName = n.tagName = "feDropShadow";
        n.attrs = n.attrs.filter(svgAttribute);
        visit(n);
        const loc = n.sourceCodeLocation;
        if (!run && loc?.startTag && ["svg", "text", "tspan"].includes(tag)) {
          const id = add(loc.startOffset, loc.endOffset);
          n.attrs.push(attr("data-mdhtml-id", id));
          if (texts && tag !== "svg")
            n.childNodes.forEach((child, index) =>
              mapText(child, id, index, source, add, texts),
            );
        }
        return true;
      }
      const get = (name) => n.attrs.find((a) => a.name === name)?.value;
      if (
        tag === "link" &&
        stylesheet &&
        get("disabled") === undefined &&
        get("rel")?.toLowerCase().split(/\s+/).includes("stylesheet") &&
        !get("rel").toLowerCase().split(/\s+/).includes("alternate") &&
        get("href")
      ) {
        const css = stylesheet(get("href"));
        if (!css || /<\/style(?:\s|>|\/|$)/i.test(css)) return false;
        const media = get("media");
        n.nodeName = "style";
        n.tagName = "style";
        n.attrs = media ? [attr("media", media)] : [];
        n.childNodes = [
          { nodeName: "#text", value: css, parentNode: n },
        ];
        return true;
      }
      if (blocked.has(tag) || n.namespaceURI !== "http://www.w3.org/1999/xhtml")
        return false;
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
      if (["time", "ins", "del"].includes(tag) && get("datetime"))
        keep.push(attr("datetime", get("datetime")));
      if (tag === "details" && get("name")) keep.push(attr("name", get("name")));
      if ((tag === "option" || tag === "optgroup") && get("label") !== undefined)
        keep.push(attr("label", get("label")));
      if (tag === "input" && get("type")?.toLowerCase() === "file")
        keep.push(attr("disabled", ""));
      if (tag === "img" && get("src")) {
        const src = get("src");
        if (
          /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[a-z0-9+/]+=*$/i.test(
            src,
          )
        ) {
          keep.push(attr("src", src));
          images.add("data:");
        } else {
          const url = image(src);
          if (url) {
            keep.unshift(attr("src", url));
            images.add("blob:");
          }
        }
      }
      if (!run && ["textarea", "input"].includes(tag))
        keep.push(attr("readonly", ""));
      if (tag === "a" && get("name") && !run)
        keep.push(attr("name", get("name")));
      if (tag === "a" && get("href")) {
        const href = get("href");
        if (!run) {
          keep.push(attr("href", "#"));
          if (!keep.some((a) => a.name === "title"))
            keep.push(attr("title", href));
          if (href.startsWith("#"))
            keep.push(attr("data-mdhtml-anchor", href.slice(1)));
          else {
            const linkId = link(href);
            if (linkId !== undefined)
              keep.push(attr("data-mdhtml-link", linkId));
          }
        } else if (href.startsWith("#")) {
          keep.push(attr("href", href));
        }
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
