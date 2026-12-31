import { editShortcut, pasteLink } from "./edit.mjs";
import { prepareTables } from "./tables.mjs";
import { htmlPage, textHit } from "./page.mjs";
(() => {
  const api = acquireVsCodeApi(),
    scriptNonce = document.currentScript.nonce,
    secret = document.currentScript.dataset.secret;
  document.currentScript.removeAttribute("data-secret");
  const mathCss = document.currentScript.dataset.math;
  const mermaidJs = document.currentScript.dataset.mermaid;
  let mathStyle,
    mermaidReady,
    mermaidSeq = 0;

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

  // Keep source out of Mermaid’s automatic .mermaid scan until we render it.
  function loadMermaid(container) {
    if (!mermaidJs || !container?.querySelector("pre.mermaid-source")) return;
    if (!mermaidReady) {
      mermaidReady = new Promise((resolve) => {
        if (window.mermaid) return resolve(window.mermaid);
        const s = document.createElement("script");
        if (scriptNonce) s.nonce = scriptNonce;
        s.src = mermaidJs;
        s.onload = () => resolve(window.mermaid ?? null);
        s.onerror = () => resolve(null);
        document.head.append(s);
      });
    }
    return mermaidReady;
  }

  async function renderMermaid(container) {
    const blocks = [...(container?.querySelectorAll("pre.mermaid-source") ?? [])];
    if (!blocks.length) return;
    const mermaid = await loadMermaid(container);
    if (!mermaid) return;
    const dark =
      document.body.classList.contains("vscode-dark") ||
      document.body.classList.contains("vscode-high-contrast");
    try {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: dark ? "dark" : "default",
      });
    } catch {}
    for (const pre of blocks) {
      if (!pre.isConnected || pre.dataset.rendered) continue;
      const source = pre.textContent ?? "";
      const id = "mdhtml-mermaid-" + ++mermaidSeq;
      try {
        const result = await mermaid.render(id, source);
        if (!pre.isConnected) continue;
        const wrap = document.createElement("div");
        wrap.className = "mermaid-rendered";
        wrap.innerHTML = result.svg;
        pre.replaceWith(wrap);
      } catch (err) {
        if (!pre.isConnected) continue;
        pre.dataset.rendered = "error";
        const box = document.createElement("div");
        box.className = "mermaid-error";
        const msg = document.createElement("div");
        msg.className = "mermaid-error-title";
        msg.textContent = "Mermaid error: " + (err?.message ?? String(err));
        const raw = document.createElement("pre");
        raw.textContent = source;
        box.append(msg, raw);
        pre.replaceWith(box);
      }
    }
  }

  function slugifyId(text) {
    return String(text || "")
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .replace(/[\s-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function expandDetails(el) {
    let node = el?.parentElement;
    while (node && node !== main) {
      if (node.localName === "details" && !node.open) node.open = true;
      node = node.parentElement;
    }
  }

  let userScrolled = false;
  let programmaticScroll = false;
  let programmaticTimer;
  function markProgrammaticScroll(ms = 120) {
    programmaticScroll = true;
    clearTimeout(programmaticTimer);
    programmaticTimer = setTimeout(() => {
      programmaticScroll = false;
    }, ms);
  }
  function scrollToY(y) {
    markProgrammaticScroll(80);
    window.scrollTo?.(0, y);
  }

  // VS Code may destroy a hidden Webview before the final edit is acknowledged.
  // Keep only that unconfirmed input. Never replay it into a newer document.
  const state = api.getState?.() ?? {};
  let restoring = true;
  function persist() {
    api.setState?.(state);
  }
  function applyMdFontSize(size) {
    const clamped = Math.min(20, Math.max(13, Math.round(Number(size) || 15)));
    document.documentElement.style.setProperty("--md-font-size", clamped + "px");
    return clamped;
  }
  if (state.fontSize) applyMdFontSize(state.fontSize);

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

  const main = document.querySelector("main"),
    tools = document.querySelector("#tools"),
    toc = document.querySelector("#toc");
  let doc,
    current,
    pending,
    checkTicket = null,
    queued,
    nextMode,
    outlineBtn = null,
    spyRaf = 0,
    seq = 0;

  function setTocOpen(open) {
    if (!toc) return;
    const hasItems = !!toc.querySelector(".toc-list");
    const next = !!(open && hasItems);
    const focusWasInside = !next && toc.contains(document.activeElement);
    toc.hidden = !next;
    if (focusWasInside) outlineBtn?.focus({ preventScroll: true });
    document.body.classList.toggle("toc-open", next && !doc?.isHtml);
    outlineBtn?.classList.toggle("is-active", next);
    outlineBtn?.setAttribute("aria-expanded", String(next));
    state.tocOpen = next;
    persist();
    if (next && !doc?.isHtml) updateScrollSpy();
  }

  function setActiveToc(id) {
    if (!toc || !id) return;
    let matched = null;
    for (const a of toc.querySelectorAll(".toc-link")) {
      const hit = a.dataset.tocId === id;
      a.classList.toggle("toc-active", hit);
      if (hit) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
      if (hit) matched = a;
    }
    if (matched && !matched.parentElement.hidden && !toc.hidden && !toc.contains(document.activeElement) && toc.clientHeight > 0) {
      const top = matched.offsetTop;
      const bottom = top + matched.offsetHeight;
      if (top < toc.scrollTop + 40) toc.scrollTop = Math.max(0, top - 48);
      else if (bottom > toc.scrollTop + toc.clientHeight - 8)
        toc.scrollTop = bottom - toc.clientHeight + 16;
    }
  }

  function updateScrollSpy() {
    if (!toc || toc.hidden || !doc || doc.isHtml) return;
    const nodes = [
      ...main.querySelectorAll("h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]"),
    ];
    if (current?.activeHeadingId && current.input?.isConnected) {
      const entry = {
        id: current.activeHeadingId,
        top: current.input.getBoundingClientRect().top,
        el: current.input,
      };
      const items = [
        ...nodes.map((n) => ({
          id: n.id,
          top: n.getBoundingClientRect().top,
          el: n,
        })),
        entry,
      ].sort((a, b) =>
        a.el === b.el
          ? 0
          : a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING
            ? -1
            : 1,
      );
      let activeId = items[0].id;
      for (const item of items) {
        if (item.top <= 96) activeId = item.id;
        else break;
      }
      setActiveToc(activeId);
      return;
    }
    if (!nodes.length) return;
    let activeId = nodes[0].id;
    for (const h of nodes) {
      if (h.getBoundingClientRect().top <= 96) activeId = h.id;
      else break;
    }
    setActiveToc(activeId);
  }

  window.addEventListener("scroll", () => {
    if (!doc?.isHtml) {
      if (!programmaticScroll) userScrolled = true;
      state.y = window.scrollY;
      persist();
      if (!toc?.hidden && !spyRaf) {
        spyRaf = (window.requestAnimationFrame ?? ((cb) => setTimeout(cb, 16)))(() => {
          spyRaf = 0;
          updateScrollSpy();
        });
      }
    }
  });

  function post(type, data = {}) {
    if (type === "input" || type === "commit")
      data.ticket = checkpoint(data.value);
    api.postMessage({ secret, type, version: doc?.version, ...data });
  }
  function button(label, action, parent = tools, className = "") {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    if (className) b.className = className;
    if (className.includes("btn-size"))
      b.setAttribute("aria-label", label === "A-" ? "Decrease preview text size" : "Increase preview text size");
    b.onclick = action;
    parent.append(b);
    return b;
  }

  function scrollToMdAnchor(fragment) {
    if (!fragment) {
      markProgrammaticScroll(200);
      window.scrollTo?.(0, 0);
      return;
    }
    let decoded = fragment;
    try {
      decoded = decodeURIComponent(fragment);
    } catch {}
    const idNodes = [...main.querySelectorAll("[id]")];
    let el = idNodes.find((node) => node.id === decoded);
    if (!el) {
      const targetLower = decoded.toLowerCase();
      const targetSlug = slugifyId(decoded);
      el = idNodes.find(
        (node) =>
          node.id.toLowerCase() === targetLower ||
          (targetSlug && slugifyId(node.id) === targetSlug),
      );
    }
    if (!el) {
      el = [...main.querySelectorAll("[name]")].find(
        (node) => node.getAttribute("name") === decoded,
      );
    }
    if (!el) {
      if (
        current?.activeHeadingId &&
        (current.activeHeadingId === decoded ||
          current.activeHeadingId.toLowerCase() === decoded.toLowerCase() ||
          (slugifyId(decoded) &&
            slugifyId(current.activeHeadingId) === slugifyId(decoded)))
      ) {
        markProgrammaticScroll(200);
        current.input.scrollIntoView?.({ block: "start" });
        setActiveToc(current.activeHeadingId);
      }
      return;
    }
    expandDetails(el);
    markProgrammaticScroll(250);
    el.scrollIntoView({ block: "start" });
    el.classList.remove("anchor-flash");
    void el.offsetWidth;
    el.classList.add("anchor-flash");
    setTimeout(() => el.classList.remove("anchor-flash"), 1400);
    if (el.id) setActiveToc(el.id);
  }

  function renderToc(headings, onJump) {
    if (!toc) return;
    toc.setAttribute("role", "navigation");
    toc.setAttribute("aria-label", "Document outline");
    const prevScroll = toc.scrollTop;
    const searchValue = toc.querySelector(".toc-search")?.value ?? "";
    const searchFocused = document.activeElement === toc.querySelector(".toc-search");
    const closeFocused = document.activeElement === toc.querySelector(".toc-close");
    const searchSelection = searchFocused
      ? [document.activeElement.selectionStart, document.activeElement.selectionEnd, document.activeElement.selectionDirection]
      : null;
    const focusedId = document.activeElement?.classList.contains("toc-link")
      ? document.activeElement.dataset.tocId : null;
    toc.replaceChildren();
    if (!headings?.length) {
      toc.hidden = true;
      document.body.classList.remove("toc-open");
      return;
    }
    const header = document.createElement("div");
    header.className = "toc-header";
    const title = document.createElement("span");
    title.className = "toc-title";
    title.textContent = "Outline ";
    const count = document.createElement("span");
    count.className = "toc-count";
    count.setAttribute("aria-live", "polite");
    count.textContent = String(headings.length);
    title.append(count);
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "toc-close";
    closeBtn.setAttribute("aria-label", "Close outline");
    closeBtn.textContent = "×";
    closeBtn.onclick = () => setTocOpen(false);
    header.append(title, closeBtn);

    const list = document.createElement("ul");
    list.className = "toc-list";
    list.id = "toc-results";
    const minLevel = Math.min(...headings.map((h) => h.level || 1));
    for (const h of headings) {
      const li = document.createElement("li");
      const depth = Math.min(3, Math.max(0, (h.level || 1) - minLevel));
      li.className = "toc-depth-" + depth;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toc-link";
      const tocKey = h.id || String(h.index ?? "");
      btn.dataset.tocId = tocKey;
      btn.textContent = h.text || h.id || "Section";
      btn.title = h.text || h.id || "";
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setActiveToc(tocKey);
        onJump(h);
      };
      li.append(btn);
      list.append(li);
    }
    const search = document.createElement("input");
    search.type = "search";
    search.className = "toc-search";
    search.setAttribute("aria-label", "Filter outline headings");
    search.setAttribute("aria-controls", "toc-results");
    search.placeholder = "Filter headings";
    search.value = searchValue;
    const empty = document.createElement("p");
    empty.className = "toc-empty";
    empty.textContent = "No matching headings";
    empty.setAttribute("role", "status");
    function filter() {
      const normalize = (text) => text.normalize("NFKC").toLocaleLowerCase();
      const query = normalize(search.value.trim());
      let visible = 0;
      for (const li of list.children) {
        const match = normalize(li.textContent).includes(query);
        li.hidden = !match;
        if (match) visible++;
      }
      empty.hidden = visible > 0;
      count.textContent = query ? `${visible}/${headings.length}` : String(headings.length);
    }
    search.addEventListener("input", filter);
    search.addEventListener("keydown", (event) => {
      if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (event.key === "Escape" && search.value) {
        event.preventDefault();
        event.stopPropagation();
        search.value = "";
        filter();
      } else if (event.key === "Enter") {
        const first = list.querySelector("li:not([hidden]) .toc-link");
        if (first) {
          event.preventDefault();
          first.click();
        }
      } else if (event.key === "ArrowDown") {
        const first = list.querySelector("li:not([hidden]) .toc-link");
        if (first) {
          event.preventDefault();
          first.focus();
        }
      }
    });
    list.addEventListener("keydown", (event) => {
      if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      const visible = [...list.querySelectorAll("li:not([hidden]) .toc-link")];
      const index = visible.indexOf(document.activeElement);
      if (index < 0) return;
      if (event.key === "ArrowUp" && index === 0) {
        event.preventDefault();
        search.focus();
        return;
      }
      const next = event.key === "Home" ? 0 : event.key === "End" ? visible.length - 1 :
        Math.max(0, Math.min(visible.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)));
      event.preventDefault();
      visible[next]?.focus();
    });
    toc.onkeydown = (event) => {
      if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setTocOpen(false);
      }
    };
    toc.append(header, search, list, empty);
    filter();
    if (searchFocused) {
      search.focus({ preventScroll: true });
      search.setSelectionRange(...searchSelection);
    } else if (closeFocused) {
      closeBtn.focus({ preventScroll: true });
    } else if (focusedId != null) {
      const target = [...list.querySelectorAll("li:not([hidden]) .toc-link")]
        .find((link) => link.dataset.tocId === focusedId);
      (target ?? search).focus({ preventScroll: true });
    }
    toc.scrollTop = prevScroll;
  }

  function conflict() {
    current.conflict = true;
    checkpoint(current.input.value);
    post("conflict");
    nextMode = null;
    queued = null;
    if (toc) toc.hidden = true;
    document.body.classList.remove("toc-open");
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
    (action) => {
      if (action === "save") {
        if (current) commit(true);
        else post("save");
      } else if (action === "escape") {
        if (current) commit(false);
        else if (toc && !toc.hidden) setTocOpen(false);
      } else if (action === "click") {
        if (toc && !toc.hidden && (window.innerWidth || 1280) < 1120) {
          setTocOpen(false);
        }
      }
    },
  );
  if (state.htmlScale && state.htmlScale !== 1) page.setScale(state.htmlScale);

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
    current = {
      id,
      input,
      draft,
      activeHeadingId: /^H[1-6]$/.test(target.tagName) ? target.id || null : null,
    };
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
    if (target.localName === "table") draft.append(target);
    else draft.innerHTML = target.innerHTML;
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
    if (!inline) input.addEventListener("paste", (e) => {
      if (pasteLink(input, e)) e.preventDefault();
    });
    input.addEventListener("keydown", (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        commit(false);
        return;
      }
      if (!inline && editShortcut(input, e)) e.preventDefault();
    });
    update();
    input.focus({ preventScroll: true });
  }
  document.addEventListener("change", (e) => {
    if (!doc || doc.isHtml || current?.conflict) return;
    const cb = e.target.closest?.(".task-checkbox");
    if (!cb || cb.disabled || doc.mode !== "edit") return;
    if (current || pending || checkTicket) {
      cb.checked = !cb.checked;
      return;
    }
    const id = Number(cb.dataset.check);
    if (!Number.isSafeInteger(id)) return;
    cb.disabled = true;
    checkTicket = crypto.randomUUID();
    post("toggleCheck", { id, checked: cb.checked, checkTicket });
  });
  const copyTimers = new WeakMap();
  const copySequence = new WeakMap();
  document.addEventListener("click", (e) => {
    if (!doc || current?.conflict) return;
    if (tools?.contains(e.target) || toc?.contains(e.target)) return;
    if (toc && !toc.hidden && (window.innerWidth || 1280) < 1120) {
      setTocOpen(false);
    }
    if (doc.isHtml) return;
    if (current?.input === e.target || current?.draft?.contains(e.target))
      return;

    const copyBtn = e.target.closest?.(".copy-code");
    if (copyBtn) {
      e.preventDefault();
      e.stopPropagation();
      const code =
        copyBtn.closest(".code-wrap")?.querySelector("code")?.textContent ?? "";
      const original = copyBtn.dataset.copyLabel ?? copyBtn.textContent;
      copyBtn.dataset.copyLabel = original;
      const originalAriaLabel = copyBtn.dataset.copyAriaLabel ?? copyBtn.getAttribute("aria-label") ?? "Copy code";
      copyBtn.dataset.copyAriaLabel = originalAriaLabel;
      const sequence = (copySequence.get(copyBtn) ?? 0) + 1;
      copySequence.set(copyBtn, sequence);
      clearTimeout(copyTimers.get(copyBtn));
      copyBtn.setAttribute("aria-live", "polite");
      copyBtn.setAttribute("aria-busy", "true");
      copyBtn.textContent = "Copying…";
      copyBtn.setAttribute("aria-label", "Copying code");
      Promise.resolve().then(() => {
        if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
        return navigator.clipboard.writeText(code);
      }).then(() => "Copied", () => "Copy failed").then((label) => {
        if (!copyBtn.isConnected || copySequence.get(copyBtn) !== sequence) return;
        copyBtn.removeAttribute("aria-busy");
        copyBtn.textContent = label;
        copyBtn.setAttribute("aria-label", label === "Copied" ? "Code copied" : "Code copy failed");
        copyTimers.set(copyBtn, setTimeout(() => {
          if (copyBtn.isConnected) {
            copyBtn.textContent = original;
            copyBtn.setAttribute("aria-label", originalAriaLabel);
          }
        }, 1200));
      });
      return;
    }

    const cb = e.target.closest?.(".task-checkbox");
    if (cb) {
      e.stopPropagation();
      return;
    }

    // Native <details><summary> toggling on ordinary click.
    if (e.target.closest?.("summary") && !e.altKey) {
      return;
    }

    // Do not trigger link navigation or click-to-edit while selecting text.
    const sel = window.getSelection?.();
    if (sel && !sel.isCollapsed) return;

    const link = e.target.closest?.(
      "[data-anchor], [data-link], [data-link-blocked]",
    );
    if (link && !(e.altKey && doc.mode === "edit")) {
      e.preventDefault();
      // Stop bubbling so VS Code's webview host handleInnerClick never resets
      // scroll to (0, 0) for <a href="#"> links.
      e.stopPropagation();
      if (link.dataset.anchor !== undefined) {
        scrollToMdAnchor(link.dataset.anchor);
      } else if (link.dataset.link !== undefined && !current) {
        post("link", { id: Number(link.dataset.link) });
      }
      return;
    }

    const el = e.target.closest?.("[data-edit]");
    if (current) {
      if (doc.mode === "edit" && el)
        queued = {
          offset: doc.ranges[Number(el.dataset.edit)][0],
          formula: el.classList.contains("formula"),
        };
      commit();
    } else if (doc.mode === "edit" && el && !checkTicket) {
      start(el);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    const save = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s";
    if (save) {
      e.preventDefault();
      if (current) commit(true);
      else post("save");
      return;
    }
    if (e.key === "Escape" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
      if (current) {
        e.preventDefault();
        commit(false);
      } else if (toc && !toc.hidden) {
        e.preventDefault();
        setTocOpen(false);
      }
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
    if (m.type === "checkDone") {
      if (m.checkAck && m.checkAck === checkTicket) {
        checkTicket = null;
        if (doc?.mode === "edit") {
          for (const cb of main.querySelectorAll(".task-checkbox"))
            cb.disabled = false;
        }
      }
      return;
    }
    if (m.type === "scroll") {
      if (doc?.isHtml) page.scrollToAnchor(m.anchor);
      else scrollToMdAnchor(m.anchor);
      return;
    }
    if (m.type === "draft") {
      if (current && !pending && m.seq === seq) {
        if (doc.isHtml) page.show({ ...m, mode: "edit" });
        else {
          loadMath(m.output);
          current.draft.innerHTML = m.output;
          prepareTables(current.draft);
          renderMermaid(current.draft);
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
    const savedY = restoring ? state.y : doc && !doc.isHtml ? window.scrollY : 0;
    const shouldRestoreY = !m.isHtml && m.anchor === undefined && savedY > 0;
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
    if (m.checkAck && m.checkAck === checkTicket) checkTicket = null;
    doc = m;
    outlineBtn = null;
    tools.replaceChildren();
    document.body.classList.toggle("mode-edit", !m.isHtml && m.mode === "edit");

    if (m.isHtml) {
      if (toc) toc.hidden = true;
      document.body.classList.remove("toc-open");
      // Preserve direct child button #1 and #2 ordering for host probe.
      button(
        m.mode === "edit" ? "Preview" : "✎ Edit",
        () => {
          if (current) {
            nextMode = "preview";
            commit();
          } else post("mode", { mode: m.mode === "edit" ? "preview" : "edit" });
        },
        tools,
        "btn-mode",
      );
      if (m.allowed && m.mode !== "edit") {
        button(
          m.mode === "run" ? "Stop scripts" : "Run inline scripts",
          () => post("mode", { mode: m.mode === "run" ? "preview" : "run" }),
          tools,
          "btn-ghost",
        );
      }
      const right = document.createElement("div");
      right.className = "tools-right";
      let htmlOutlineBtn = null;
      if (m.mode !== "run") {
        htmlOutlineBtn = button(
          "Outline",
          () => setTocOpen(toc?.hidden),
          right,
          "btn-ghost btn-outline",
        );
        htmlOutlineBtn.hidden = true;
        outlineBtn = htmlOutlineBtn;
        outlineBtn.setAttribute("aria-controls", "toc");
        outlineBtn.setAttribute("aria-expanded", "false");
        button(
          "A-",
          () => {
            state.htmlScale = page.setScale((state.htmlScale ?? 1) - 0.1);
            persist();
          },
          right,
          "btn-ghost btn-size",
        );
        button(
          "A+",
          () => {
            state.htmlScale = page.setScale((state.htmlScale ?? 1) + 0.1);
            persist();
          },
          right,
          "btn-ghost btn-size",
        );
        tools.append(right);
      }
      page.show(m, () => {
        if (m.mode !== "run" && htmlOutlineBtn) {
          const items = page.headings();
          if (items.length) {
            renderToc(items, (h) => {
              if (h.id) page.scrollToAnchor(h.id);
              else page.scrollToHeading(h.index);
            });
            htmlOutlineBtn.hidden = false;
            if (state.tocOpen) {
              toc.hidden = false;
              htmlOutlineBtn.classList.add("is-active");
              htmlOutlineBtn.setAttribute("aria-expanded", "true");
            }
          } else if (toc) {
            toc.hidden = true;
            toc.replaceChildren();
          }
        }
        resumeHtml();
        if (__TEST__) report(m);
      });
      return;
    }

    button(
      m.mode === "edit" ? "Preview" : "✎ Edit",
      () => {
        if (current) {
          nextMode = m.mode === "edit" ? "preview" : "edit";
          commit();
        } else post("mode", { mode: m.mode === "edit" ? "preview" : "edit" });
      },
      tools,
      "btn-mode",
    );
    if (m.headings?.length) {
      renderToc(m.headings, (h) => scrollToMdAnchor(h.id));
      outlineBtn = button(
        "Outline",
        () => setTocOpen(toc?.hidden),
        tools,
        "btn-ghost btn-outline",
      );
      outlineBtn.setAttribute("aria-controls", "toc");
      outlineBtn.setAttribute("aria-expanded", String(!!state.tocOpen));
      if (state.tocOpen) {
        toc.hidden = false;
        outlineBtn.classList.add("is-active");
        document.body.classList.add("toc-open");
      } else {
        toc.hidden = true;
        document.body.classList.remove("toc-open");
      }
    } else if (toc) {
      const focusWasInside = toc.contains(document.activeElement);
      toc.hidden = true;
      toc.replaceChildren();
      document.body.classList.remove("toc-open");
      if (focusWasInside) tools.querySelector(".btn-mode")?.focus({ preventScroll: true });
    }
    const right = document.createElement("div");
    right.className = "tools-right";
    button(
      "A-",
      () => {
        state.fontSize = applyMdFontSize((state.fontSize ?? 15) - 1);
        persist();
      },
      right,
      "btn-ghost btn-size",
    );
    button(
      "A+",
      () => {
        state.fontSize = applyMdFontSize((state.fontSize ?? 15) + 1);
        persist();
      },
      right,
      "btn-ghost btn-size",
    );
    tools.append(right);

    loadMath(m.output);
    main.innerHTML = m.output;
    prepareTables(main);
    if (m.mode !== "edit" || checkTicket) {
      for (const cb of main.querySelectorAll(".task-checkbox"))
        cb.disabled = true;
    }
    const mermaidPromise = renderMermaid(main);
    if (m.anchor !== undefined) {
      scrollToMdAnchor(m.anchor);
    } else if (shouldRestoreY) {
      userScrolled = false;
      scrollToY(savedY);
      Promise.all([mathStyle, mermaidPromise]).then(() => {
        if (!userScrolled) scrollToY(savedY);
      });
    }
    if (!toc?.hidden) updateScrollSpy();
    if (m.mode === "edit" && queued != null) {
      const el = [...main.querySelectorAll("[data-edit]")].find(
        (node) =>
          m.ranges[Number(node.dataset.edit)][0] === queued.offset &&
          node.classList.contains("formula") === queued.formula,
      );
      if (el) start(el);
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
