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
      assert.equal(first.heading, "Live Preview 131");
      assert.ok(first.math && first.font && first.mathCss);
      assert.equal(first.selected, "$x_i^2$");
      await waitFor(
        "formula edit rendered after Escape",
        () => receipts.length >= 2,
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
    await v.commands.executeCommand("mdhtmleditor.toggle");
    await waitFor(name + " preview", custom);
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
  const forced = v.Uri.file(path.join(dir, "test.md"));
  await v.commands.executeCommand("vscode.openWith", forced, "default");
  await waitFor(
    "forced text redirect",
    (t) => t instanceof v.TabInputCustom && t.uri.fsPath === forced.fsPath,
  );
};
