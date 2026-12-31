// Chromium ignores intrinsic min-width on table cells. A block inside each
// cell reserves its natural width up to 10em. Auto layout can still give
// longer columns the remaining space, including after zoom or a resize.
export function prepareTables(root) {
  for (const table of root.querySelectorAll("table")) {
    const doc = table.ownerDocument;
    const wrapped = table.parentElement.classList.contains("table-wrap");
    if (
      (root === doc || !wrapped) &&
      table.matches("[style], [width], :has([style], [width], col, colgroup)")
    )
      continue;
    if (!wrapped) {
      const wrap = doc.createElement("div");
      wrap.className = "table-wrap";
      table.replaceWith(wrap);
      wrap.append(table);
    }
    for (const row of table.rows) {
      for (const cell of row.cells) {
        const block = doc.createElement("div");
        block.dataset.mdhtmlCell = "";
        block.style.overflowWrap = "anywhere";
        block.style.minWidth = "calc-size(max-content, min(size, 10em))";
        if (!block.style.minWidth) {
          // Older Webviews lack calc-size. Fill the cell after sizing it.
          block.style.width = "max-content";
          block.style.maxWidth = "10em";
          block.style.minWidth = "100%";
        }
        while (cell.firstChild) block.append(cell.firstChild);
        cell.append(block);
      }
    }
  }
}

// HTML source offsets refer to the original children, before presentation markup.
export function contentNodes(el) {
  const first = el.firstElementChild;
  return first?.hasAttribute("data-mdhtml-cell")
    ? first.childNodes
    : el.childNodes;
}
