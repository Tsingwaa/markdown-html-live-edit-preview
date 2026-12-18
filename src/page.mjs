// Both static modes share one script-free document. Never relax the sandbox
// of a live frame when starting or stopping explicitly trusted scripts.
export function htmlPage(main, select, openLink, initialScroll, saveScroll) {
  let frame,
    output,
    mode,
    overlay,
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
  function attach(d) {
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
        const anchor = e.target.closest("a");
        if (anchor || mode === "edit") e.preventDefault();
        if (anchor && (mode === "preview" || e.ctrlKey || e.metaKey)) {
          const { mdhtmlAnchor, mdhtmlLink } = anchor.dataset;
          if (mdhtmlAnchor !== undefined) {
            try {
              d.getElementById(
                decodeURIComponent(mdhtmlAnchor),
              )?.scrollIntoView();
            } catch {}
          } else if (mdhtmlLink !== undefined) openLink(Number(mdhtmlLink));
          return;
        }
        if (mode !== "edit") return;
        const el = e.target.closest("[data-mdhtml-id]");
        if (!el) return;
        const caret =
          d.caretPositionFromPoint?.(e.clientX, e.clientY)?.offsetNode ??
          d.caretRangeFromPoint?.(e.clientX, e.clientY)?.startContainer;
        select(el, e.altKey ? null : caret, e.altKey);
      },
      true,
    );
    position();
  }
  function show(m, ready) {
    const run = m.mode === "run";
    const reuse = !run && mode !== "run" && frame && output === m.output;
    mode = m.mode;
    if (reuse) {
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
      if (!run) attach(next.contentDocument);
      ready?.();
    };
    next.srcdoc = output;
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
      const node = el.childNodes[text.index];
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
    find: (id) =>
      frame.contentDocument?.querySelector('[data-mdhtml-id="' + id + '"]'),
  };
}

export function textHit(el, caret, texts) {
  const parent = Number(el.dataset.mdhtmlId);
  for (const [id, text] of Object.entries(texts)) {
    if (text.parent !== parent) continue;
    const node = el.childNodes[text.index];
    if (node?.nodeType !== 3 || node.data !== text.value) continue;
    if (node === caret || el.childNodes.length === 1) return Number(id);
  }
}
