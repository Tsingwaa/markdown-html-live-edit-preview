// Injected only by the official extension test host. No privileged API access.
window.measurePreview = async function () {
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  const main = document.querySelector("main");
  const visible = (node) =>
    !!node?.getBoundingClientRect().height &&
    !!node.getBoundingClientRect().width &&
    getComputedStyle(node).visibility === "visible";
  const heading = main.querySelector("h1");
  const glyph = main.querySelector(".katex-html .mathnormal");
  const frame = main.querySelector("iframe");
  const result = {
    heading: visible(heading) ? heading.textContent : null,
    text: main.innerText.trim(),
    frame: visible(frame),
    math: visible(glyph),
  };
  if (frame) {
    document.querySelector("#tools button").click();
  }
  if (glyph) {
    const faces = await document.fonts.load("italic 16px KaTeX_Math", "x");
    await document.fonts.ready;
    result.font =
      faces.some((face) => face.status === "loaded") &&
      getComputedStyle(glyph).fontFamily.includes("KaTeX_Math");
    if (glyph.textContent === "x") {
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
