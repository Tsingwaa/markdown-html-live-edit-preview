const v = require("vscode");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
function describe(t) {
  return [
    t instanceof v.TabInputText
      ? "text"
      : t instanceof v.TabInputCustom
        ? "custom"
        : t?.constructor.name,
    t?.viewType,
    t?.uri?.toString(),
  ];
}
async function waitFor(step, predicate) {
  let previous = "";
  for (let i = 0; i < 120; i++) {
    const t = v.window.tabGroups.activeTabGroup.activeTab?.input;
    const state = JSON.stringify(describe(t));
    if (state !== previous) console.log(step, state);
    previous = state;
    if (predicate(t)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Error(step + " timeout " + previous);
}
exports.run = async () => {
  const ext = v.extensions.getExtension("Tsingwaa.mdhtmleditor");
  const api = await ext.activate();
  const dir = fs.mkdtempSync(path.join(__dirname, "../.vscode-test/fixture-"));
  fs.writeFileSync(
    path.join(dir, "local image.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="20"><circle cx="10" cy="10" r="8"/></svg>',
  );
  const formatter = v.languages.registerDocumentFormattingEditProvider(
    { scheme: "file", pattern: "**/*.md" },
    {
      provideDocumentFormattingEdits: () => [
        v.TextEdit.insert(new v.Position(0, 0), "formatted "),
      ],
    },
  );
  const fixture = fs
    .readFileSync(path.join(__dirname, "layout.html"), "utf8")
    .replace(/\r?\n/g, "\r\n");
  for (const name of ["test.HTML", "test.md", "test.qMd"]) {
    const file = path.join(dir, name);
    fs.writeFileSync(
      file,
      name === "test.md"
        ? "# Live Preview 131\n\n$x_i^2$"
        : name === "test.HTML"
          ? fixture
          : "Hello",
    );
    const uri = v.Uri.file(file);
    const custom = (t) =>
      t instanceof v.TabInputCustom &&
      t.viewType.endsWith("mdhtmleditor.preview") &&
      t.uri.fsPath === file;
    await v.commands.executeCommand("vscode.open", uri, { preview: false });
    await waitFor(name + " default", custom);
    await waitFor(name + " DOM receipt", () => api.panel(uri)?.receipts.length);
    const { receipts } = api.panel(uri);
    const first = receipts[0];
    assert.ok(!first.error, first.error);
    if (name === "test.md") {
      assert.equal(first.mode, "preview");
      assert.equal(first.heading, "Live Preview 131");
      assert.ok(first.math && first.font && first.mathCss);
      await waitFor("Markdown switched to edit", () => receipts.length >= 2);
      assert.equal(receipts[1].mode, "edit");
      assert.equal(receipts[1].selected, "$x_i^2$");
      await waitFor(
        "formula edit rendered after Escape",
        () => receipts.length >= 3,
      );
      const doc = await v.workspace.openTextDocument(uri);
      assert.equal(doc.getText(), "# Live Preview 131\n\n$y_i^2$");
      assert.ok(doc.isDirty);
      const panel = api.panel(uri);
      let release;
      const gate = new Promise((resolve) => {
        release = resolve;
      });
      panel.enqueue(() => gate);
      const pending = panel.save();
      const otherPath = path.join(dir, "other.txt");
      fs.writeFileSync(otherPath, "other");
      const other = await v.workspace.openTextDocument(v.Uri.file(otherPath));
      const editor = await v.window.showTextDocument(other);
      await editor.edit((b) => b.insert(new v.Position(0, 0), "dirty "));
      release();
      assert.equal(await pending, false);
      assert.ok(other.isDirty && doc.isDirty);
      assert.equal(fs.readFileSync(otherPath, "utf8"), "other");
      await v.commands.executeCommand(
        "workbench.action.revertAndCloseActiveEditor",
      );
      await waitFor(
        "back to original preview",
        (t) => custom(t) && api.panel(uri)?.active(uri),
      );
      console.log(
        "save result",
        await v.commands.executeCommand("mdhtmleditor.save"),
      );
      await waitFor("Markdown written to disk", () => !doc.isDirty);
      assert.equal(
        fs.readFileSync(file, "utf8"),
        "# Live Preview 131\n\n$y_i^2$",
      );
      assert.equal(doc.isDirty, false);
    } else if (name === "test.HTML") {
      await waitFor(
        "HTML edit cycle",
        () => receipts.length >= 9 || receipts.some((r) => r.error),
      );
      assert.equal(receipts.find((r) => r.error)?.error, undefined);
      assert.equal(first.mathCss, false);
      assert.ok(
        !require.cache[path.join(ext.extensionPath, "dist", "markdown.cjs")],
      );
      const { metrics } = first;
      assert.equal(metrics.diagram, true);
      assert.equal(metrics.image, 32);
      assert.equal(metrics.font, "19px");
      assert.equal(metrics.color, "rgb(22, 54, 108)");
      assert.equal(metrics.grid, "grid");
      assert.equal(metrics.flex, "flex");
      assert.equal(metrics.sticky, "sticky");
      assert.deepEqual(metrics.scroll, [52, 8, 24]);
      assert.equal(metrics.boxes[5][2], 2600);
      for (const r of receipts) {
        assert.ok(r.frame && r.safe);
        if (r.phase <= 5) assert.ok(r.originalFrame);
        if (r.mode !== "run") assert.deepEqual(r.metrics, metrics);
        if (r.clicked) assert.deepEqual(r.clicked, metrics);
      }
      assert.deepEqual(
        receipts.map((r) => r.mode),
        [
          "preview",
          "edit",
          "edit",
          "edit",
          "edit",
          "preview",
          "run",
          "preview",
          "edit",
        ],
      );
      assert.ok(receipts[1].aligned);
      assert.equal(receipts[1].selected, "旧值");
      assert.equal(receipts[1].live, "新值 & <税>");
      assert.equal(receipts[2].label, receipts[1].live);
      assert.equal(receipts[2].selected, "123");
      assert.ok(receipts[1].sameNode && receipts[2].sameNode);
      assert.equal(receipts[3].selected, '<h1 id="title">Layout</h1>');
      assert.equal(receipts[5].number, "456");
      const doc = await v.workspace.openTextDocument(uri);
      assert.equal(
        v.workspace.getConfiguration("editor", uri).get("formatOnSave"),
        true,
      );
      assert.equal(doc.isDirty, false);
      assert.equal(
        fs.readFileSync(file, "utf8"),
        fixture.replace("旧值", "新值 &amp; &lt;税&gt;").replace("123", "456"),
      );
      const panel = api.panel(uri);
      const temporary = path.join(dir, "temporary.txt");
      fs.writeFileSync(temporary, "standby");
      await v.window.showTextDocument(v.Uri.file(temporary), {
        preview: false,
      });
      await waitFor("hidden HTML snapshot released", () => panel.released());
      await v.commands.executeCommand("workbench.action.closeActiveEditor");
      await waitFor("static page restored", () =>
        receipts.some((r) => r.restored),
      );
      assert.deepEqual(receipts.at(-1), {
        restored: true,
        mode: "edit",
        scroll: [52, 8, 24],
        focused: false,
      });
    } else {
      assert.equal(first.text, "Hello");
      assert.equal(first.mathCss, false);
    }
    await v.commands.executeCommand("mdhtmleditor.toggle");
    await waitFor(
      name + " source",
      (t) => t instanceof v.TabInputText && t.uri.fsPath === file,
    );
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(v.window.activeTextEditor?.document.uri.fsPath, file);
    if (name === "test.qMd") {
      await v.window.activeTextEditor.edit((builder) =>
        builder.insert(new v.Position(0, 5), " draft"),
      );
      assert.equal(v.window.activeTextEditor.document.getText(), "Hello draft");
      assert.ok(v.window.activeTextEditor.document.isDirty);
    }
    await v.commands.executeCommand("mdhtmleditor.toggle");
    await waitFor(name + " preview", custom);
    if (name === "test.HTML") {
      await waitFor(
        "restored HTML editor",
        () => api.panel(uri)?.receipts.length,
      );
      assert.equal(api.panel(uri).receipts[0].mode, "edit");
    }
    if (name === "test.qMd") {
      await waitFor(
        "unsaved source in preview",
        () => api.panel(uri)?.receipts.length,
      );
      assert.equal(api.panel(uri).receipts[0].text, "Hello draft");
      assert.equal(fs.readFileSync(file, "utf8"), "Hello");
      await v.commands.executeCommand("mdhtmleditor.toggle");
      await waitFor(
        "draft back in source",
        () => v.window.activeTextEditor?.document.getText() === "Hello draft",
      );
      await v.commands.executeCommand("mdhtmleditor.toggle");
      await waitFor(
        "draft back in preview",
        (t) => custom(t) && api.panel(uri),
      );
      assert.ok(await v.commands.executeCommand("mdhtmleditor.save"));
      assert.equal(fs.readFileSync(file, "utf8"), "Hello draft");
      await waitFor(
        "saved pair collapsed",
        () =>
          v.window.tabGroups.activeTabGroup.tabs.filter(
            (t) => t.input?.uri?.fsPath === file,
          ).length === 1,
      );
    }
    assert.equal(
      v.window.tabGroups.activeTabGroup.tabs.filter(
        (t) => t.input?.uri?.fsPath === file,
      ).length,
      1,
    );
    await v.commands.executeCommand("workbench.action.closeActiveEditor");
    await waitFor(name + " closed", (t) => t?.uri?.fsPath !== file);
  }
  const dirty = v.Uri.file(path.join(dir, "dirty.md"));
  fs.writeFileSync(dirty.fsPath, "initial");
  const editor = await v.window.showTextDocument(dirty);
  await editor.edit((b) => b.insert(new v.Position(0, 0), "changed"));
  await new Promise((r) => setTimeout(r, 450));
  assert.equal(v.window.activeTextEditor?.document.isDirty, true);
  await editor.document.save();
  assert.equal(editor.document.getText(), "formatted changedinitial");
  formatter.dispose();
  await v.commands.executeCommand("workbench.action.closeActiveEditor");
  for (const name of ["linked.md", "linked.html"]) {
    const forced = v.Uri.file(path.join(dir, name));
    fs.writeFileSync(forced.fsPath, name.endsWith(".md") ? "Link" : fixture);
    const custom = (t) =>
      t instanceof v.TabInputCustom &&
      t.viewType.endsWith("mdhtmleditor.preview") &&
      t.uri.fsPath === forced.fsPath;
    await v.commands.executeCommand("vscode.openWith", forced, "default");
    await waitFor(name + " forced text redirect", custom);
    await v.commands.executeCommand("workbench.action.closeActiveEditor");
    await v.window.showTextDocument(forced, {
      selection: new v.Range(0, 0, 0, 1),
      preserveFocus: true,
    });
    await waitFor(name + " sidebar text link", custom);
    await v.commands.executeCommand("workbench.action.closeActiveEditor");
  }

  // v1.4.0 link navigation, parent-dir image, broken link recovery & task checkbox tests.
  const subDir = path.join(dir, "sub");
  const linksDir = path.join(dir, "links");
  fs.mkdirSync(subDir, { recursive: true });
  fs.mkdirSync(linksDir, { recursive: true });
  const targetMd = path.join(subDir, "target.md");
  fs.writeFileSync(targetMd, "# Target Heading\n\nReached target.\n");
  fs.writeFileSync(
    path.join(subDir, "parent-img.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="20"><circle cx="10" cy="10" r="8"/></svg>',
  );
  const codeTxt = path.join(linksDir, "code.txt");
  fs.writeFileSync(codeTxt, "line1\nline2\nline3\n");
  const jumpTargetMd = path.join(linksDir, "jump-target.md");
  fs.writeFileSync(jumpTargetMd, "# Line1\nLine2 target\nLine3\n");

  const tableFile = path.join(linksDir, "table.md");
  fs.writeFileSync(
    tableFile,
    "# Table Suite\n\n| 名称 | Date | 说明 |\n|---|---|---|\n" +
      "| 数据同步 | 2026-12-31 | " + "description".repeat(30) + " |\n",
  );
  const tableUri = v.Uri.file(tableFile);
  await v.commands.executeCommand("vscode.open", tableUri, { preview: false });
  await waitFor("table layout", () => api.panel(tableUri)?.receipts.length);
  const table = api.panel(tableUri).receipts[0];
  assert.deepEqual(table.lines.slice(0, 2), [1, 1]);
  assert.ok(table.lines[2] > 1);
  assert.ok(table.fits && table.scrolls && table.expands);
  await v.commands.executeCommand("workbench.action.closeActiveEditor");

  const taskFile = path.join(linksDir, "task.md");
  fs.writeFileSync(taskFile, "# Task Suite\n\n- [ ] Check me\n");
  const taskUri = v.Uri.file(taskFile);
  await v.commands.executeCommand("vscode.open", taskUri, { preview: false });
  await waitFor("task open", (t) => t?.uri?.fsPath === taskFile);
  const taskDoc = await v.workspace.openTextDocument(taskUri);
  await waitFor("task toggled", () => taskDoc.getText().includes("- [x] Check me"));
  await v.commands.executeCommand("workbench.action.revertAndCloseActiveEditor");

  const brokenFile = path.join(linksDir, "broken.md");
  fs.writeFileSync(brokenFile, "# Broken Suite\n\n[Missing](./missing.md)\n");
  const brokenUri = v.Uri.file(brokenFile);
  await v.commands.executeCommand("vscode.open", brokenUri, { preview: false });
  await waitFor(
    "broken link clicked",
    () => api.panel(brokenUri)?.receipts.length,
  );
  assert.equal(api.panel(brokenUri).receipts[0].clicked, true);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(await api.panel(brokenUri).flush(), true);
  await v.commands.executeCommand("workbench.action.closeActiveEditor");

  // Closing the destination first can re-activate the source webview
  // and cause its test probe to click the same link a second time.
  async function closeLinkTabs(source, destination) {
    for (const file of [source, destination]) {
      const tabs = v.window.tabGroups.activeTabGroup.tabs.filter(
        (tab) => tab.input?.uri?.fsPath === file,
      );
      if (tabs.length) await v.window.tabGroups.close(tabs, true);
    }
  }

  const parentFile = path.join(linksDir, "parent.md");
  fs.writeFileSync(
    parentFile,
    "# Parent Suite\n\n![Up](../sub/parent-img.svg)\n\n[Open](../sub/target.md)\n",
  );
  const parentUri = v.Uri.file(parentFile);
  await v.commands.executeCommand("vscode.open", parentUri, { preview: false });
  await waitFor(
    "parent target opened in preview",
    (t) =>
      t instanceof v.TabInputCustom &&
      t.viewType.endsWith("mdhtmleditor.preview") &&
      t.uri.fsPath === targetMd,
  );
  await waitFor("linked document rendered", () =>
    api.panel(v.Uri.file(targetMd))?.receipts.some((r) => r.heading === "Target Heading"),
  );
  await closeLinkTabs(parentFile, targetMd);

  const jumpFile = path.join(linksDir, "jump.md");
  fs.writeFileSync(
    jumpFile,
    `# Jump Suite\n\n[Code](${v.Uri.file(codeTxt).toString()}#L2)\n`,
  );
  await v.commands.executeCommand("vscode.open", v.Uri.file(jumpFile), {
    preview: false,
  });
  await waitFor(
    "jump to code.txt#L2",
    (t) =>
      t instanceof v.TabInputText &&
      t.uri.fsPath === codeTxt &&
      v.window.activeTextEditor?.document.uri.fsPath === codeTxt &&
      v.window.activeTextEditor.selection.active.line === 1,
  );
  assert.equal(v.window.activeTextEditor?.selection.active.line, 1);
  await closeLinkTabs(jumpFile, codeTxt);

  const rangeFile = path.join(linksDir, "range.md");
  fs.writeFileSync(rangeFile, `# Jump Suite\n\n[Lines](${v.Uri.file(codeTxt)}#L2-3)\n`);
  await v.commands.executeCommand("vscode.open", v.Uri.file(rangeFile), { preview: false });
  await waitFor("select both lines in #L2-3", () => {
    const editor = v.window.activeTextEditor;
    return editor?.document.uri.fsPath === codeTxt &&
      editor.document.getText(editor.selection) === "line2\nline3";
  });
  await closeLinkTabs(rangeFile, codeTxt);

  const jumpMdFile = path.join(linksDir, "jump-md.md");
  fs.writeFileSync(
    jumpMdFile,
    `# JumpMD Suite\n\n[Target](${v.Uri.file(jumpTargetMd).toString()}#L2)\n`,
  );
  await v.commands.executeCommand("vscode.open", v.Uri.file(jumpMdFile), {
    preview: false,
  });
  await waitFor(
    "jump to jump-target.md#L2",
    (t) =>
      t instanceof v.TabInputText &&
      t.uri.fsPath === jumpTargetMd &&
      v.window.activeTextEditor?.document.uri.fsPath === jumpTargetMd &&
      v.window.activeTextEditor.selection.active.line === 1,
  );
  await new Promise((r) => setTimeout(r, 400));
  assert.ok(
    v.window.tabGroups.activeTabGroup.activeTab?.input instanceof v.TabInputText,
  );
  assert.equal(v.window.activeTextEditor?.selection.active.line, 1);
  await closeLinkTabs(jumpMdFile, jumpTargetMd);

  // Tall document Outline click-to-jump must actually scroll down and stay down.
  const outlineFile = path.join(linksDir, "outline.md");
  const filler = Array.from(
    { length: 40 },
    (_, i) => `Paragraph ${i + 1} with enough spacing to push the target heading far below the viewport.`,
  ).join("\n\n");
  fs.writeFileSync(
    outlineFile,
    `# Outline Suite\n\n${filler}\n\n## Bottom Target\n\n${filler}\n`,
  );
  const outlineUri = v.Uri.file(outlineFile);
  await v.commands.executeCommand("vscode.open", outlineUri, { preview: false });
  await waitFor(
    "outline scroll receipt",
    () => api.panel(outlineUri)?.receipts.length,
  );
  const outlineReceipt = api.panel(outlineUri).receipts[0];
  assert.equal(outlineReceipt.suite, "outline");
  assert.ok(
    outlineReceipt.scrollY > 100,
    `Expected scrollY > 100 after Outline click, got ${outlineReceipt.scrollY}`,
  );
  assert.equal(outlineReceipt.activeText, "Bottom Target");
  await v.commands.executeCommand("workbench.action.closeActiveEditor");
};
