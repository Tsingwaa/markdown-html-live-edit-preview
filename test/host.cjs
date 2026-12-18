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
  for (const name of ["test.md", "test.HTML", "test.qMd"]) {
    const file = path.join(dir, name);
    fs.writeFileSync(file, "Hello");
    const uri = v.Uri.file(file);
    const custom = (t) =>
      t instanceof v.TabInputCustom &&
      t.viewType.endsWith("mdhtmleditor.preview") &&
      t.uri.fsPath === file;
    await v.commands.executeCommand("vscode.open", uri);
    await waitFor(name + " default", custom);
    await waitFor(name + " webview ready", () => api.panel(uri)?.ready());
    if (name === "test.md") {
      const panel = api.panel(uri);
      const doc = await v.workspace.openTextDocument(uri);
      const original = doc.version;
      const input = (value) =>
        panel.dispatch({ type: "input", id: 0, version: original, value });
      await Promise.all([input("你好"), input("你好 $x$")]);
      assert.equal(doc.getText(), "你好 $x$");
      assert.ok(doc.isDirty);
      await panel.dispatch({
        type: "commit",
        id: 0,
        version: original,
        value: "你好 $x$",
        save: true,
      });
      assert.equal(fs.readFileSync(file, "utf8"), "你好 $x$");
      assert.equal(doc.isDirty, false);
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
  await v.commands.executeCommand("workbench.action.closeActiveEditor");
  const forced = v.Uri.file(path.join(dir, "test.md"));
  await v.commands.executeCommand("vscode.openWith", forced, "default");
  await waitFor(
    "forced text redirect",
    (t) => t instanceof v.TabInputCustom && t.uri.fsPath === forced.fsPath,
  );
};
