import { contentNodes, prepareTables } from "./tables.mjs";

// Both static modes share one script-free document. Never relax the sandbox
// of a live frame when starting or stopping explicitly trusted scripts.
const BASE_HTML_POLISH = `
:where(body) {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Source Han Sans SC", sans-serif;
  line-height: 1.7;
}
:where(code, pre) { font-family: "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace; }
:where(table) { font-variant-numeric: tabular-nums; }
:where([id]) { scroll-margin-top: 16px; }
@keyframes mdhtml-flash {
  from { background-color: rgba(250, 204, 21, 0.38); }
  to { background-color: transparent; }
}
.mdhtml-anchor-flash { animation: mdhtml-flash 1.2s ease-out; }
html.mdhtml-editing [data-mdhtml-id]:hover {
  outline: 1px dashed rgba(37, 99, 235, 0.38);
  outline-offset: 1px;
}
`;

const UNSTYLED_HTML_DEFAULTS = `
:where(body) {
  max-width: 880px;
  margin: 0 auto;
  padding: 28px 36px 20vh;
  font-size: 15px;
  color: #1f2328;
  background: #ffffff;
}
:where(h1, h2, h3, h4) { color: #111827; font-weight: 600; }
:where(h5, h6) { color: #475569; font-weight: 600; }
:where(strong, b) { color: #111827; font-weight: 600; }
:where(small, figcaption) { color: #64748b; }
:where(a) { color: #2563eb; text-decoration-color: rgba(37, 99, 235, 0.35); text-underline-offset: 2px; }
:where(a:hover) { color: #1d4ed8; text-decoration-color: currentColor; }
:where(h1) {
  font-size: 1.85em;
  font-weight: 600;
  margin: 0.4em 0 0.7em;
  padding-bottom: 0.3em;
  border-bottom: 2px solid #cbd5e1;
}
:where(h2) {
  font-size: 1.38em;
  font-weight: 600;
  margin: 1.8em 0 0.6em;
  padding: 0 0 0.25em 0.55em;
  border-left: 3.5px solid #2563eb;
  border-bottom: 1px solid #e2e8f0;
}
:where(h3) { font-size: 1.15em; font-weight: 600; margin: 1.4em 0 0.45em; }
:where(h4) { font-size: 1.02em; font-weight: 600; margin: 1.2em 0 0.35em; }
:where(p) { margin: 0.65em 0; }
:where(blockquote) {
  margin: 1em 0;
  padding: 0.55em 1em;
  border-left: 3px solid #94a3b8;
  border-radius: 0 6px 6px 0;
  background: #f8fafc;
  color: #475569;
}
:where(.table-wrap) { overflow-x: auto; }
:where(table) {
  border-collapse: collapse;
  width: 100%;
  margin: 1em 0;
  border: 1.5px solid #cbd5e1;
  border-radius: 8px;
  overflow: hidden;
}
:where(th, td) {
  text-align: left;
  padding: 8px 12px;
  border: 1px solid #e2e8f0;
  vertical-align: top;
}
:where(thead th) {
  background: #f1f5f9;
  color: #0f172a;
  font-weight: 600;
  border-bottom: 2px solid #cbd5e1;
}
:where(tbody tr:nth-child(even)) { background: #f8fafc; }
:where(pre) {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 12px 14px;
  overflow: auto;
  font-size: 0.9em;
}
:where(code) {
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  padding: 0.1em 0.35em;
  font-size: 0.9em;
  color: #0f172a;
}
:where(pre code) { background: none; border: 0; padding: 0; }
:where(details) {
  margin: 0.8em 0;
  padding: 0.5em 0.9em;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #f8fafc;
}
:where(summary) { cursor: pointer; font-weight: 600; color: #0f172a; }
:where(hr) { border: 0; border-top: 1px solid #e2e8f0; margin: 1.6em 0; }
:where(img) { max-width: 100%; height: auto; border-radius: 6px; }
`;

function injectPolish(d) {
  if (!d?.head || d.head.querySelector("style[data-mdhtml-polish]")) return;
  const hasAuthorStyle = !!d.querySelector("style");
  const style = d.createElement("style");
  style.setAttribute("data-mdhtml-polish", "1");
  style.textContent = hasAuthorStyle
    ? BASE_HTML_POLISH
    : BASE_HTML_POLISH + UNSTYLED_HTML_DEFAULTS;
  d.head.append(style);
  if (!hasAuthorStyle) prepareTables(d);
}

function expandDetails(el) {
  let node = el?.parentElement;
  while (node) {
    if (node.localName === "details" && !node.open) node.open = true;
    node = node.parentElement;
  }
}

function flashTarget(el) {
  if (!el?.classList) return;
  el.classList.remove("mdhtml-anchor-flash");
  void el.offsetWidth;
  el.classList.add("mdhtml-anchor-flash");
  setTimeout(() => el.classList.remove("mdhtml-anchor-flash"), 1400);
}

export function htmlPage(
  main,
  select,
  openLink,
  initialScroll,
  saveScroll,
  onShortcut,
) {
  let loading;
  const blobs = new Map();
  let frame,
    output,
    mode,
    overlay,
    scale = 1,
    scroll = initialScroll;
  function remember(d) {
    scroll = [];
    for (const node of d.querySelectorAll("*")) {
      if (node.scrollLeft || node.scrollTop)
        scroll.push([
          node.id,
          node.getAttribute("data-mdhtml-id"),
          node === d.scrollingElement,
          node.scrollLeft,
          node.scrollTop,
        ]);
    }
  }
  function applyModeClass(d) {
    d?.documentElement?.classList.toggle("mdhtml-editing", mode === "edit");
  }
  function applyScale(d) {
    if (!d?.documentElement) return;
    if (scale === 1) d.documentElement.style.zoom = "";
    else d.documentElement.style.zoom = String(scale);
  }
  function reveal(el) {
    if (!el) return;
    expandDetails(el);
    el.scrollIntoView({ block: "start" });
    flashTarget(el);
  }
  function scrollToAnchor(fragment) {
    const d = frame?.contentDocument;
    if (!d) return;
    if (!fragment) {
      d.defaultView?.scrollTo({ top: 0 });
      return;
    }
    let decoded = fragment;
    try {
      decoded = decodeURIComponent(fragment);
    } catch {}
    const byId = d.getElementById(decoded);
    if (byId) {
      reveal(byId);
      return;
    }
    try {
      const escaped = d.defaultView?.CSS?.escape
        ? d.defaultView.CSS.escape(decoded)
        : decoded.replace(/["\\]/g, "\\$&");
      const byName = d.querySelector(`a[name="${escaped}"]`);
      if (byName) reveal(byName);
    } catch {}
  }
  function headings() {
    const d = frame?.contentDocument;
    if (!d?.body) return [];
    const nodes = [...d.body.querySelectorAll("h1, h2, h3, h4, h5, h6")];
    return nodes
      .map((node, index) => ({
        level: Number(node.tagName.slice(1)),
        text: (node.textContent || "").trim().replace(/\s+/g, " "),
        id: node.id || "",
        index,
      }))
      .filter((h) => h.text);
  }
  function scrollToHeading(index) {
    const d = frame?.contentDocument;
    if (!d?.body) return;
    const nodes = d.body.querySelectorAll("h1, h2, h3, h4, h5, h6");
    const target = nodes[index];
    if (target) reveal(target);
  }
  function setScale(nextScale) {
    const clamped = Math.min(1.35, Math.max(0.85, Math.round(nextScale * 100) / 100));
    scale = clamped;
    applyScale(frame?.contentDocument);
    position();
    return scale;
  }
  function attach(d) {
    injectPolish(d);
    applyModeClass(d);
    applyScale(d);
    for (const [id, key, root, x, y] of scroll) {
      const node = root
        ? d.scrollingElement
        : (id && d.getElementById(id)) ||
          d.querySelector('[data-mdhtml-id="' + key + '"]');
      node?.scrollTo({ left: x, top: y, behavior: "instant" });
    }
    d.addEventListener(
      "scroll",
      (e) => {
        position();
        const node = e.target === d ? d.scrollingElement : e.target;
        const root = node === d.scrollingElement;
        const key = node.getAttribute("data-mdhtml-id");
        if (!root && !key && !node.id) return;
        scroll = scroll.filter(([id, k, r]) =>
          root ? !r : r || (key ? k !== key : id !== node.id),
        );
        if (node.scrollLeft || node.scrollTop)
          scroll.push([node.id, key, root, node.scrollLeft, node.scrollTop]);
        saveScroll(scroll);
      },
      true,
    );
    d.defaultView.addEventListener("resize", position);
    d.addEventListener(
      "keydown",
      (e) => {
        if (e.isComposing) return;
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          onShortcut?.("save");
        } else if (e.key === "Escape") {
          onShortcut?.("escape");
        }
      },
      true,
    );
    // A click in the child must select the next node before the parent's
    // blur handler commits and closes the previous input.
    d.addEventListener(
      "mousedown",
      (e) => {
        if (
          mode === "edit" &&
          e.button === 0 &&
          e.target.closest("[data-mdhtml-id]")
        )
          e.preventDefault();
      },
      true,
    );
    d.addEventListener("submit", (e) => e.preventDefault(), true);
    d.addEventListener("auxclick", (e) => e.preventDefault(), true);
    d.addEventListener(
      "click",
      (e) => {
        onShortcut?.("click");
        const anchor = e.target.closest("a");
        if (anchor || mode === "edit") e.preventDefault();
        if (anchor && (mode === "preview" || e.ctrlKey || e.metaKey)) {
          const { mdhtmlAnchor, mdhtmlLink } = anchor.dataset;
          if (mdhtmlAnchor !== undefined) {
            scrollToAnchor(mdhtmlAnchor);
          } else if (mdhtmlLink !== undefined) openLink(Number(mdhtmlLink));
          return;
        }
        if (mode !== "edit") return;
        const el = e.target.closest("[data-mdhtml-id]");
        // Do not cover a diagram with its full source on an ordinary click.
        if (!el || (el.localName === "svg" && !e.altKey)) return;
        const caret =
          d.caretPositionFromPoint?.(e.clientX, e.clientY)?.offsetNode ??
          d.caretRangeFromPoint?.(e.clientX, e.clientY)?.startContainer;
        select(el, e.altKey ? null : caret, e.altKey);
      },
      true,
    );
    position();
  }
  // Nested srcdoc frames have no Webview ID. Only the parent can resolve
  // local resources. Fetch exclusively the host's list, never URLs from DOM.
  async function localImages(images, signal) {
    await Promise.all(
      images.map(async (url) => {
        if (blobs.has(url)) return;
        try {
          const res = await fetch(url, {
            signal,
            credentials: "omit",
            redirect: "error",
          });
          if (!res.ok) return;
          const blob = await res.blob();
          if (!signal.aborted) blobs.set(url, URL.createObjectURL(blob));
        } catch {
          // Keep the alt text if a local file is missing or the panel changed.
        }
      }),
    );
  }
  async function show(m, ready) {
    loading?.abort();
    const images = m.images ?? [];
    if (images.length) {
      const controller = (loading = new AbortController());
      await localImages(images, controller.signal);
      if (controller.signal.aborted) return;
    }
    for (const [url, blob] of blobs) {
      if (images.includes(url)) continue;
      URL.revokeObjectURL(blob);
      blobs.delete(url);
    }
    const run = m.mode === "run";
    const reuse = !run && mode !== "run" && frame && output === m.output;
    mode = m.mode;
    if (reuse) {
      applyModeClass(frame.contentDocument);
      applyScale(frame.contentDocument);
      if (!run && m.anchor !== undefined) scrollToAnchor(m.anchor);
      ready?.();
      return;
    }
    if (frame?.contentDocument && output !== undefined)
      remember(frame.contentDocument);
    output = m.output;
    const next = document.createElement("iframe");
    next.title = "HTML preview";
    next.setAttribute("sandbox", run ? "allow-scripts" : "allow-same-origin");
    next.onload = () => {
      if (frame !== next) return;
      if (!run) {
        attach(next.contentDocument);
        if (m.anchor !== undefined) scrollToAnchor(m.anchor);
      }
      ready?.();
    };
    next.srcdoc = images.length
      ? output.replace(/<img src="([^"]+)"/g, (match, url) => {
          const key = url.replaceAll("&amp;", "&");
          return blobs.has(key) ? `<img src="${blobs.get(key)}"` : match;
        })
      : output;
    if (frame) frame.replaceWith(next);
    else main.replaceChildren(next);
    frame = next;
  }
  function position() {
    if (!overlay) return;
    const { input, range, id } = overlay;
    const host = frame.getBoundingClientRect();
    const rect =
      range?.getBoundingClientRect() ??
      frame.contentDocument
        ?.querySelector('[data-mdhtml-id="' + id + '"]')
        ?.getBoundingClientRect();
    if (!rect) return;
    const style = input.style;
    if (range) {
      if (rect.bottom <= 0 || rect.top >= host.height) {
        style.visibility = "hidden";
        return;
      }
      style.visibility = "visible";
      const height = Math.max(rect.height, parseFloat(style.fontSize));
      style.left = host.left + rect.left + "px";
      style.top = host.top + rect.top + "px";
      style.width = Math.max(12, rect.width + 2) + "px";
      style.height = height + "px";
      style.clipPath =
        "inset(" +
        Math.max(0, -rect.top) +
        "px 0 " +
        Math.max(0, rect.top + height - host.height) +
        "px 0)";
    } else {
      style.visibility = "visible";
      style.left =
        Math.max(
          host.left,
          Math.min(host.left + rect.left, host.right - input.offsetWidth),
        ) + "px";
      style.top =
        Math.max(
          host.top,
          Math.min(
            host.top + rect.bottom + 4,
            host.bottom - input.offsetHeight,
          ),
        ) + "px";
    }
  }
  function edit(id, el, text, value) {
    const input = document.createElement(text ? "input" : "textarea");
    input.className = text ? "text-edit" : "source-edit";
    input.setAttribute(
      "aria-label",
      text ? "Edit visible text" : "Edit element source",
    );
    input.value = value;
    overlay = { input, id };
    if (text) {
      const node = contentNodes(el)[text.index];
      const range = el.ownerDocument.createRange();
      overlay.range = range;
      const computed = el.ownerDocument.defaultView.getComputedStyle(el);
      for (const key of [
        "fontFamily",
        "fontSize",
        "fontWeight",
        "fontStyle",
        "letterSpacing",
        "wordSpacing",
        "direction",
        "textTransform",
      ])
        input.style[key] = computed[key];
      input.style.caretColor = computed.color;
      function update() {
        // The page remains the visible text layer. Only the parent receives input.
        node.data =
          text.value.slice(0, text.from) +
          input.value +
          text.value.slice(text.to);
        range.setStart(node, text.from);
        range.setEnd(node, text.from + input.value.length);
        position();
      }
      range.setStart(node, text.from);
      range.setEnd(node, text.to);
      input.addEventListener("input", update);
    }
    main.append(input);
    position();
    input.focus({ preventScroll: true });
    if (text) input.select();
    return input;
  }
  function close(message, conflict) {
    // For a confirmed plain-text edit the node already holds the exact
    // decoded result. Keep the live frame, including scroll and details state.
    if (overlay?.range) {
      const text = message.texts?.[overlay.id];
      if (
        !conflict &&
        message.ack &&
        text &&
        text.value === overlay.range.startContainer.data
      )
        output = message.output;
      else output = null;
    }
    overlay?.input.remove();
    overlay = null;
  }
  return {
    show,
    edit,
    close,
    scrollToAnchor,
    headings,
    scrollToHeading,
    setScale,
    find: (id) =>
      frame.contentDocument?.querySelector('[data-mdhtml-id="' + id + '"]'),
  };
}

export function textHit(el, caret, texts) {
  const parent = Number(el.dataset.mdhtmlId);
  const nodes = contentNodes(el);
  for (const [id, text] of Object.entries(texts)) {
    if (text.parent !== parent) continue;
    const node = nodes[text.index];
    if (node?.nodeType !== 3 || node.data !== text.value) continue;
    if (node === caret || nodes.length === 1) return Number(id);
  }
}
