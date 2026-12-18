import { parse, serialize } from "parse5";
const safe = new Set(
  "article section nav header footer main aside div p span h1 h2 h3 h4 h5 h6 ol ul li dl dt dd figure figcaption blockquote pre code b strong i em u small sub sup s mark br hr a img table thead tbody tfoot th td tr caption details summary time address label button".split(
    " ",
  ),
);
const attr = (name, value) => ({ name, value: String(value) });
export function html(source, add, image, link, mode, nonce) {
  const tree = parse(source, { sourceCodeLocationInfo: true });
  const edit = mode === "edit";
  function visit(parent) {
    parent.childNodes = parent.childNodes.filter((n) => {
      if (!n.tagName) return n.nodeName === "#text";
      const tag = n.tagName;
      const get = (name) => n.attrs.find((a) => a.name === name)?.value;
      if (tag === "script") {
        if (
          mode !== "run" ||
          get("src") !== undefined ||
          n.namespaceURI !== "http://www.w3.org/1999/xhtml"
        )
          return false;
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
      if (
        [
          "base",
          "meta",
          "link",
          "iframe",
          "object",
          "embed",
          "template",
          "noscript",
        ].includes(tag)
      )
        return false;
      if (edit && !safe.has(tag) && !["html", "body", "head"].includes(tag)) {
        if (
          [
            "script",
            "style",
            "title",
            "svg",
            "math",
            "textarea",
            "xmp",
            "plaintext",
            "noembed",
            "noframes",
          ].includes(tag)
        )
          return false;
        n.tagName = n.nodeName = "div";
      }
      const attrs = n.attrs.filter(
        (a) =>
          [
            "alt",
            "title",
            "colspan",
            "rowspan",
            "width",
            "height",
            "open",
            "lang",
            "dir",
          ].includes(a.name) ||
          (!edit &&
            [
              "style",
              "class",
              "id",
              "type",
              "value",
              "name",
              "for",
              "role",
            ].includes(a.name)),
      );
      if (tag === "img" && get("src")) {
        const url = image(get("src"));
        if (url) attrs.push(attr("src", url));
      }
      if (tag === "a" && edit && get("href"))
        attrs.push(attr("href", "#"), attr("data-link", link(get("href"))));
      const loc = n.sourceCodeLocation;
      if (edit && loc?.startTag && safe.has(n.tagName))
        attrs.push(attr("data-edit", add(loc.startOffset, loc.endOffset)));
      n.attrs = attrs;
      visit(n);
      return true;
    });
  }
  visit(tree);
  const body = tree.childNodes
    .find((n) => n.tagName === "html")
    .childNodes.find((n) => n.tagName === "body");
  return edit ? serialize(body) : serialize(tree);
}
