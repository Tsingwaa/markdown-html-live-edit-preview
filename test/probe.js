// Injected only by the official extension test host. No privileged API access.
let phase = 0,
  isolation,
  originalFrame;
window.addEventListener("message", (e) => {
  if (
    e.source === document.querySelector("iframe")?.contentWindow &&
    e.data?.probe === "isolation"
  )
    isolation = e.data;
});
const settle = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
// A background Electron window can have an active input without delivering
// a blur event. Keep the normal synchronous blur path authoritative.
function blurForProbe(input) {
  const focused = document.hasFocus();
  let count = 0;
  const record = () => count++;
  input.addEventListener("blur", record);
  try {
    input.blur();
    const native = count > 0;
    if (!native && !focused && !document.hasFocus()) {
      input.dispatchEvent(new FocusEvent("blur", { composed: true }));
    }
    if (count !== 1) {
      throw new Error(
        `Expected one blur event, received ${count} (focused=${focused})`,
      );
    }
    return { focused, native };
  } finally {
    input.removeEventListener("blur", record);
  }
}

// Several document deliveries can finish in one animation frame. Navigation
// fixtures simulate one click, even when two measurements overlap.
let clickedLink = false;
function clickLinkOnce(main) {
  const link = main.querySelector("a[data-link]");
  if (!link || clickedLink) return false;
  clickedLink = true;
  link.click();
  return true;
}

window.measurePreview = async function (mode) {
  await settle();
  const main = document.querySelector("main");
  const visible = (node) =>
    !!node?.getBoundingClientRect().height &&
    !!node.getBoundingClientRect().width &&
    getComputedStyle(node).visibility === "visible";
  const heading = main.querySelector("h1");
  if (heading?.textContent === "Table Suite") {
    const wrap = main.querySelector(".table-wrap");
    const cells = [...wrap.querySelectorAll("td")];
    wrap.style.width = "520px";
    const lines = cells.map((cell) => {
      const range = document.createRange();
      range.selectNodeContents(cell.querySelector("[data-mdhtml-cell]"));
      return range.getClientRects().length;
    });
    const widths = cells.map((cell) => cell.offsetWidth);
    const fits = wrap.scrollWidth === wrap.clientWidth;
    wrap.style.width = "240px";
    return {
      lines,
      fits,
      expands: widths[2] > widths[0] && widths[2] > widths[1],
      scrolls: wrap.scrollWidth > wrap.clientWidth &&
        cells[0].offsetWidth >= widths[0] - 2,
    };
  }
  if (heading?.textContent === "Task Suite") {
    if (mode !== "edit") {
      document.querySelector("#tools button").click();
      return { suite: "task", mode, checked: false };
    }
    const cb = main.querySelector(".task-checkbox");
    if (cb && !cb.checked) {
      cb.checked = true;
      cb.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return { suite: "task", mode, checked: !!cb?.checked };
  }
  if (heading?.textContent === "Broken Suite") {
    return { suite: "broken", clicked: clickLinkOnce(main) };
  }
  if (heading?.textContent === "Parent Suite") {
    const img = main.querySelector("img");
    if (img && !img.complete) {
      await new Promise((resolve) => {
        img.onload = img.onerror = resolve;
        setTimeout(resolve, 1500);
      });
    }
    const imgWidth = img?.naturalWidth ?? 0;
    return { suite: "parent", imgWidth, clicked: clickLinkOnce(main) };
  }
  if (heading?.textContent === "Jump Suite") {
    return { suite: "jump", clicked: clickLinkOnce(main) };
  }
  if (heading?.textContent === "JumpMD Suite") {
    return { suite: "jump-md", clicked: clickLinkOnce(main) };
  }
  if (heading?.textContent === "Outline Suite") {
    const outlineBtn = document.querySelector("#tools .btn-outline");
    if (outlineBtn && document.querySelector("#toc")?.hidden) outlineBtn.click();
    const targetBtn = [...document.querySelectorAll("button.toc-link")].find(
      (b) => b.textContent === "Bottom Target",
    );
    if (targetBtn) targetBtn.click();
    await new Promise((r) => setTimeout(r, 200));
    return {
      suite: "outline",
      scrollY: window.scrollY,
      activeText: document.querySelector(".toc-link.toc-active")?.textContent,
    };
  }
  const glyph = main.querySelector(".katex-html .mathnormal");
  const frame = main.querySelector("iframe");
  const result = {
    mode,
    heading: visible(heading) ? heading.textContent : null,
    text: main.innerText.trim(),
    frame: visible(frame),
    mathCss: !!document.querySelector('link[href*="katex.min.css"]'),
    math: visible(glyph),
  };
  if (frame) {
    if (!phase) originalFrame = frame;
    result.originalFrame = frame === originalFrame;
    const d = frame.contentDocument;
    const scripts = () =>
      document.querySelector("#tools button:nth-child(2)").click();
    if (mode === "run") {
      result.safe =
        frame.getAttribute("sandbox") === "allow-scripts" &&
        d === null &&
        isolation?.isolated &&
        isolation.bridge === "undefined";
      result.mode = mode;
      result.phase = phase++;
      scripts();
      return result;
    }
    const get = (s) => d.querySelector(s);
    const view = frame.contentWindow;
    const box = (node) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return [x, y, width, height];
    };
    const scroll = get("#scroll");
    if (!phase && get("#digit").textContent === "456") {
      return {
        restored: true,
        mode,
        scroll: [view.scrollY, scroll.scrollLeft, scroll.scrollTop],
        focused: document.activeElement.matches("input,textarea"),
      };
    }
    if (!phase) {
      view.scrollTo(0, 52);
      scroll.scrollTo(8, 24);
    }
    const measure = () => ({
      image: get("img").naturalWidth,
      diagram:
        visible(get("svg")) &&
        visible(get("svg text")) &&
        get("#edge")?.getTotalLength() === 70 &&
        view.getComputedStyle(get("#edge")).markerEnd.includes("#arrow") &&
        !get("svg[onload]"),
      boxes: [
        "body",
        "header",
        "#layout",
        ".bar",
        "#scroll",
        "table",
        "th",
        "td",
        "#other",
      ].map((s) => box(get(s))),
      font: view.getComputedStyle(get("#label")).fontSize,
      color: view.getComputedStyle(get("#label")).color,
      grid: view.getComputedStyle(get("#layout")).display,
      flex: view.getComputedStyle(get(".bar")).display,
      sticky: view.getComputedStyle(get("th")).position,
      scroll: [view.scrollY, scroll.scrollLeft, scroll.scrollTop],
    });
    result.phase = phase++;
    result.mode = mode;
    result.metrics = measure();
    result.safe =
      frame.getAttribute("sandbox") === "allow-same-origin" &&
      !get("iframe,script,[onclick],[data-ran],a[href^=https]") &&
      !get("[data-secret]");
    result.label = get("#label").textContent;
    result.number = get("#digit").textContent;
    const toggle = () => document.querySelector("#tools button").click();
    const escape = (input) =>
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    if (result.phase === 5) scripts();
    if ([0, 4, 7].includes(result.phase)) toggle();
    if (result.phase === 1 || result.phase === 2) {
      const first = result.phase === 1;
      const node = get(first ? "#label" : "#digit");
      if (!first) scroll.scrollLeft = 1280;
      const range = d.createRange();
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      const x = rect.left + 4,
        y = rect.top + rect.height / 2;
      const hit = d.elementFromPoint(x, y);
      if (hit !== node)
        throw Error("Unexpected hit " + hit?.outerHTML?.slice(0, 100));
      hit.dispatchEvent(
        new view.MouseEvent("click", { bubbles: true, clientX: x, clientY: y }),
      );
      if (!first) scroll.scrollLeft = 8;
      const input = main.querySelector("input.text-edit");
      result.selected = input.value;
      result.clicked = measure();
      result.sameNode = node.isConnected;
      if (first) {
        const aligned = () => {
          const rect = range.getBoundingClientRect(),
            host = frame.getBoundingClientRect(),
            editor = input.getBoundingClientRect();
          return (
            Math.abs(editor.left - host.left - rect.left) < 1 &&
            Math.abs(editor.top - host.top - rect.top) < 1
          );
        };
        result.aligned = aligned();
        scroll.scrollBy(4, 4);
        frame.style.width = "85%";
        await settle();
        result.aligned &&= aligned();
        frame.style.width = "";
        scroll.scrollTo(8, 24);
        await settle();
        result.aligned &&= aligned();
      }
      input.value = first ? "新值 & <税>" : "456";
      input.dispatchEvent(
        new InputEvent("input", { bubbles: true, isComposing: first }),
      );
      result.live = node.textContent;
      if (first) result.blur = blurForProbe(input);
      else
        input.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "s",
            ctrlKey: true,
            bubbles: true,
          }),
        );
    }
    if (result.phase === 3) {
      get("#title").dispatchEvent(
        new view.MouseEvent("click", { bubbles: true, altKey: true }),
      );
      const input = main.querySelector("textarea.source-edit");
      result.selected = input.value;
      result.clicked = measure();
      escape(input);
    }
  }
  if (glyph) {
    const faces = await document.fonts.load("italic 16px KaTeX_Math", "x");
    await document.fonts.ready;
    result.font =
      faces.some((face) => face.status === "loaded") &&
      getComputedStyle(glyph).fontFamily.includes("KaTeX_Math");
    if (glyph.textContent === "x") {
      if (mode !== "edit") {
        document.querySelector("#tools button").click();
        return result;
      }
      glyph.click();
      const input = main.querySelector(".inline textarea");
      result.selected = input?.value;
      if (input) {
        for (const value of ["$y$", "$y_i^2$"]) {
          input.value = value;
          input.dispatchEvent(new InputEvent("input", { bubbles: true }));
        }
        input.dispatchEvent(
          new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }),
        );
      }
    }
  }
  return result;
};
