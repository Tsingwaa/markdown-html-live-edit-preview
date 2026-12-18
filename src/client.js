import { htmlPage, textHit } from "./page.mjs";
(() => {
  const api = acquireVsCodeApi(),
    secret = document.currentScript.dataset.secret;
  document.currentScript.removeAttribute("data-secret");
  const mathCss = document.currentScript.dataset.math;
  let mathStyle;
  function loadMath(output) {
    if (!mathCss || mathStyle || !output.includes('class="katex"')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = mathCss;
    mathStyle = new Promise((resolve) => {
      link.onload = link.onerror = resolve;
    });
    document.head.append(link);
  }
  // VS Code may destroy a hidden Webview before the final edit is acknowledged.
  // Keep only that unconfirmed input. Never replay it into a newer document.
  const state = api.getState?.() ?? {};
  let restoring = true;
  function persist() {
    api.setState?.(state);
  }
  function checkpoint(value) {
    const ticket = crypto.randomUUID();
    state.draft = { ticket, value };
    persist();
    return ticket;
  }
  function acknowledge(ticket) {
    if (ticket && ticket === state.draft?.ticket) {
      delete state.draft;
      persist();
    }
  }
  window.addEventListener("scroll", () => {
    if (!doc?.isHtml) {
      state.y = window.scrollY;
      persist();
    }
  });
  const main = document.querySelector("main"),
    tools = document.querySelector("#tools");
  let doc,
    current,
    pending,
    queued,
    nextMode,
    seq = 0;
  function post(type, data = {}) {
    if (type === "input" || type === "commit")
      data.ticket = checkpoint(data.value);
    api.postMessage({ secret, type, version: doc?.version, ...data });
  }
  function button(label, action) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = action;
    tools.append(b);
  }
  function conflict() {
    current.conflict = true;
    checkpoint(current.input.value);
    post("conflict");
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
  const page = htmlPage(
    main,
    (el, caret, source) => {
      if (pending || doc.mode !== "edit") return;
      const parent = Number(el.dataset.mdhtmlId);
      const id =
        (!source ? textHit(el, caret, doc.texts) : undefined) ?? parent;
      if (!doc.ranges[id]) return;
      if (current) {
        queued = { offset: doc.ranges[id][0], text: !!doc.texts[id] };
        commit();
      } else startHtml(el, id);
    },
    (id) => {
      if (!current) post("link", { id });
    },
    state.scroll ?? [],
    (scroll) => {
      state.scroll = scroll;
      persist();
    },
  );

  function startHtml(el, id) {
    const text = doc.texts[id];
    const value = text
      ? text.value.slice(text.from, text.to)
      : doc.source.slice(...doc.ranges[id]);
    const input = page.edit(id, el, text, value);
    current = { id, input };
    input.oninput = () => post("input", { id, value: input.value, seq: ++seq });
    input.onblur = () =>
      setTimeout(() => {
        if (current?.input === input) commit();
      }, 0);
  }
  function resumeHtml() {
    if (queued) {
      const id = doc.ranges.findIndex(
        ([a], i) => a === queued.offset && !!doc.texts[i] === queued.text,
      );
      const el = page.find(doc.texts[id]?.parent ?? id);
      queued = null;
      if (el) startHtml(el, id);
    }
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
    if (doc?.isHtml) return;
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
    const childFrame = main.querySelector("iframe");
    if (childFrame && e.source === childFrame.contentWindow) return;
    if (m.type === "applied") {
      acknowledge(m.accepted);
      return;
    }
    if (m.type === "draft") {
      if (current && !pending && m.seq === seq) {
        if (doc.isHtml) page.show({ ...m, mode: "edit" });
        else {
          loadMath(m.output);
          current.draft.innerHTML = m.output;
        }
      }
      return;
    }
    if (m.type !== "document") return;
    if (restoring && state.draft && state.draft.ticket !== m.accepted) {
      restoring = false;
      doc = m;
      const input = document.createElement("textarea");
      input.value = state.draft.value;
      input.setAttribute("aria-label", "Unconfirmed edit");
      main.replaceChildren(input);
      current = { input };
      return conflict();
    }
    if (m.ack && current?.conflict) acknowledge(state.draft?.ticket);
    acknowledge(m.accepted);
    if (current && !m.ack) return conflict();
    const restoreY = restoring && state.y;
    restoring = false;
    if (m.isHtml) page.close(m, current?.conflict);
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
    if (m.isHtml) {
      page.show(m, () => {
        resumeHtml();
        if (__TEST__) report(m);
      });
      return;
    }
    if (m.mode === "edit") {
      loadMath(m.output);
      main.innerHTML = m.output;
      if (queued != null) {
        const el = [...main.querySelectorAll("[data-edit]")].find(
          (node) =>
            m.ranges[Number(node.dataset.edit)][0] === queued.offset &&
            node.classList.contains("formula") === queued.formula,
        );
        if (el) start(el);
      }
    }
    queued = null;
    if (__TEST__) report(m);
  });
  async function report(m) {
    if (!__TEST__) return;
    await mathStyle;
    window.measurePreview(m.mode).then(
      (result) => post("rendered", { result, version: m.version }),
      (error) =>
        post("rendered", {
          result: { error: String(error) },
          version: m.version,
        }),
    );
  }
  post("ready", { pending: state.draft?.ticket });
})();
