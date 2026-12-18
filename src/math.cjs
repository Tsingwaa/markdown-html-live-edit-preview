// Keep KaTeX initialization lazy even in a Markdown document without math.
exports.renderMath = (body, options) =>
  require("katex").renderToString(body, options);
