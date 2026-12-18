(() => {
  const api = acquireVsCodeApi(),
    secret = document.currentScript.dataset.secret;
  document.currentScript.removeAttribute("data-secret");
  const main = document.querySelector("main"),
    tools = document.querySelector("#tools");
  let doc,
    current,
    pending,
    queued,
    nextMode,
    seq = 0;
  function post(type, data = {}) {
    api.postMessage({ secret, type, version: doc?.version, ...data });
  }
  function button(label, action) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = action;
    tools.append(b);
  }
  function conflict() {
    nextMode = null;
    queued = null;
    tools.textContent = "Document changed. Copy your draft before reloading. ";
    button("Discard draft and reload", () => post("reload"));
    current.input.readOnly = true;
  }
  function commit(save = false) {
    if (!current || pending || current.input.readOnly) return;

    pending = true;
    current.input.readOnly = true;
    post("commit", { id: current.id, value: current.input.value, save });
  }
  function start(target) {
    const id = Number(target.dataset.edit);
    if (!doc.ranges[id]) return;
    const [a, b] = doc.ranges[id];
    const input = document.createElement("textarea"),
      draft = document.createElement("div");
    input.setAttribute("aria-label", "Edit original source");
    input.value = doc.source.slice(a, b);
    draft.className = "draft";
    current = { id, input, draft };
    const inline =
      target.classList.contains("formula") &&
      !target.querySelector(".katex-display") &&
      !input.value.includes("\n");
    const box = document.createElement(inline ? "span" : "div");
    if (inline) {
      box.className = "inline";
      input.rows = 1;
      input.wrap = "off";
    }
    box.append(input, draft);
    target.replaceWith(box);
    draft.innerHTML = target.innerHTML;
    function update() {
      if (inline)
        input.style.width =
          Math.max(
            5,
            Array.from(input.value).reduce(
              (w, c) => w + (c.charCodeAt(0) > 255 ? 2 : 1),
              3,
            ),
          ) + "ch";

      input.style.height = "auto";
      input.style.height = input.scrollHeight + 8 + "px";
    }
    input.oninput = () => {
      update();
      post("input", { id, value: input.value, seq: ++seq });
    };
    update();
    input.focus({ preventScroll: true });
  }
  main.addEventListener("click", (e) => {
    const link = e.target.closest("[data-link]");
    if (link) {
      e.preventDefault();
      if (!doc.isHtml || e.ctrlKey || e.metaKey) {
        if (!current) post("link", { id: Number(link.dataset.link) });
        return;
      }
    }
    if (
      doc.mode !== "edit" ||
      current?.input === e.target ||
      current?.draft.contains(e.target)
    )
      return;
    const el = e.target.closest("[data-edit]");
    if (current) {
      if (el)
        queued = {
          offset: doc.ranges[Number(el.dataset.edit)][0],
          formula: el.classList.contains("formula"),
        };
      commit();
    } else if (el) start(el);
  });
  document.addEventListener("keydown", (e) => {
    if (!current || e.isComposing) return;
    const save = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s";
    if (e.key === "Escape" || save) {
      e.preventDefault();
      commit(save);
    }
  });
  window.addEventListener("message", (e) => {
    const m = e.data;
    // VS Code can deliver the event through an outer frame. Authenticate
    // the panel instead of assuming that the event came from this window.
    if (!secret || !m || m.secret !== secret) return;
    const page = main.querySelector("iframe");
    if (page && e.source === page.contentWindow) return;
    if (m.type === "draft") {
      if (current && m.seq === seq) current.draft.innerHTML = m.output;
      return;
    }
    if (m.type !== "document") return;
    if (current && !m.ack) return conflict();
    if (nextMode && m.ack) {
      current = null;
      pending = false;
      post("mode", { mode: nextMode });
      nextMode = null;
      return;
    }
    if (current && queued != null && queued.offset >= doc.ranges[current.id][1])
      queued.offset += m.source.length - doc.source.length;
    current = null;
    pending = false;
    doc = m;
    tools.replaceChildren();
    if (m.isHtml) {
      button(m.mode === "edit" ? "Preview" : "✎ Edit", () => {
        if (current) {
          nextMode = "preview";
          commit();
        } else post("mode", { mode: m.mode === "edit" ? "preview" : "edit" });
      });
      if (m.allowed && m.mode !== "edit")
        button(m.mode === "run" ? "Stop scripts" : "Run inline scripts", () =>
          post("mode", { mode: m.mode === "run" ? "preview" : "run" }),
        );
    }
    if (m.mode === "edit") {
      main.innerHTML = m.output;
      if (queued != null) {
        const el = [...main.querySelectorAll("[data-edit]")].find(
          (node) =>
            m.ranges[Number(node.dataset.edit)][0] === queued.offset &&
            node.classList.contains("formula") === queued.formula,
        );
        if (el) start(el);
      }
    } else {
      const frame = document.createElement("iframe");
      frame.setAttribute("sandbox", m.mode === "run" ? "allow-scripts" : "");
      frame.srcdoc = m.output;
      main.replaceChildren(frame);
    }
    queued = null;
    if (m.verify) {
      window.measurePreview().then(
        (result) => post("rendered", { result, version: m.version }),
        (error) =>
          post("rendered", {
            result: { error: String(error) },
            version: m.version,
          }),
      );
    }
  });
  post("ready");
})();
