import * as v from "vscode";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import { canRedirect, relative, target } from "./core.mjs";
import { editingSession, serial } from "./session.mjs";
const panels = new Map();
const view = "mdhtmleditor.preview";
const config = () => v.workspace.getConfiguration("mdhtmleditor");
const active = () => v.window.tabGroups.activeTabGroup.activeTab;
async function reopen(uri, type) {
  const tab = active();
  if (tab?.input?.uri?.toString() !== uri.toString()) return;
  try {
    await v.commands.executeCommand("reopenActiveEditorWith", type);
  } catch {
    if (active() === tab)
      await v.commands.executeCommand("vscode.openWith", uri, type, {
        viewColumn: v.ViewColumn.Active,
        preview: false,
      });
  }
}
export function activate(ctx) {
  const manual = new Set();
  const key = (uri, group) => group.viewColumn + "|" + uri.toString();
  function redirect(editor) {
    if (!editor) return;
    const { document: d } = editor,
      tab = active();
    if (
      canRedirect({
        uri: d.uri,
        enabled: config().get("autoPreview"),
        dirty: d.isDirty,
        active:
          editor === v.window.activeTextEditor &&
          tab?.isActive &&
          tab.group.isActive &&
          tab.group.viewColumn === editor.viewColumn,
        text:
          tab?.input instanceof v.TabInputText &&
          tab.input.uri.toString() === d.uri.toString(),
        manual: tab && manual.has(key(d.uri, tab.group)),
      })
    )
      return reopen(d.uri, view);
  }
  ctx.subscriptions.push(
    v.window.registerCustomEditorProvider(
      view,
      {
        resolveCustomTextEditor: (d, p) => resolve(d, p, ctx.extensionUri),
      },
      {
        webviewOptions: { retainContextWhenHidden: false },
        supportsMultipleEditorsPerDocument: true,
      },
    ),
    v.commands.registerCommand("mdhtmleditor.save", () => {
      const uri = active()?.input?.uri;
      if (uri)
        return [...panels.values()].find((entry) => entry.active(uri))?.save();
    }),
    v.commands.registerCommand("mdhtmleditor.toggle", async () => {
      const tab = active(),
        input = tab?.input;
      if (!target(input?.uri)) return;
      const id = key(input.uri, tab.group);
      if (
        input instanceof v.TabInputCustom &&
        [view, "mainThreadCustomEditors." + view].includes(input.viewType)
      ) {
        const panel = [...panels.values()].find((entry) =>
          entry.active(input.uri),
        );
        if (panel && !(await panel.flush())) return;
        if (active() !== tab) return;
        manual.add(id);
        await reopen(input.uri, "default");
      } else if (input instanceof v.TabInputText) {
        manual.delete(id);
        await reopen(input.uri, view);
      }
    }),
    v.window.onDidChangeActiveTextEditor((editor) =>
      setTimeout(() => redirect(editor), 100),
    ),
    v.window.tabGroups.onDidChangeTabs(({ closed }) => {
      for (const t of closed)
        if (t.input instanceof v.TabInputText)
          manual.delete(key(t.input.uri, t.group));
    }),
  );
  redirect(v.window.activeTextEditor);
  if (__TEST__)
    return {
      panel: (uri) => [...panels.values()].find((panel) => panel.active(uri)),
    };
}
function resolve(d, p, root) {
  const receipts = __TEST__ ? [] : undefined;
  const w = p.webview;
  if (!target(d.uri)) {
    w.html = "<p>Use the text editor for virtual documents.</p>";
    return;
  }
  const dist = v.Uri.joinPath(root, "dist"),
    dir = v.Uri.file(dirname(d.uri.fsPath));
  const asset = (f) => w.asWebviewUri(v.Uri.joinPath(dist, f)).toString();
  const nonce = randomBytes(24).toString("hex"),
    secret = randomBytes(24).toString("hex");
  w.options = { enableScripts: true, localResourceRoots: [dist, dir] };
  const isHtml = /\.html?$/i.test(d.uri.path);
  // Separate CommonJS entries keep the unused parser out of this panel's startup.
  const { html, escapeText, markdown } = isHtml
    ? require("./html.cjs")
    : require("./markdown.cjs");
  let mode = isHtml ? "preview" : "edit",
    snapshot,
    draftTimer,
    accepted,
    ready = false,
    busy = false,
    disposed = false;
  const allowed = () =>
    isHtml && v.workspace.isTrusted && config().get("allowScripts") === true;
  const send = (data) =>
    ready && !disposed && w.postMessage({ ...data, secret });
  function render(source, ranges, links, texts) {
    const add = (a, b) => ranges.push([a, b]) - 1;
    const image = (url) => {
      const path = relative(url);
      if (path && /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(path))
        return w.asWebviewUri(v.Uri.joinPath(dir, path)).toString();
    };
    const link = (url) => links.push(relative(url)) - 1;
    const output = isHtml
      ? html(source, add, image, link, mode, nonce, texts)
      : markdown(source, add, image, link);
    return (
      output || '<p data-edit="' + add(0, source.length) + '">Edit source…</p>'
    );
  }
  function refresh(ack = false) {
    clearTimeout(draftTimer);
    if (disposed || busy || !ready) return;
    const source = d.getText(),
      version = d.version,
      ranges = [],
      links = [],
      texts = {};
    if (mode === "run" && !allowed()) mode = "preview";
    const output = render(source, ranges, links, texts);
    snapshot = {
      source,
      version,
      ranges,
      texts,
      links,
      session: editingSession(source, version, ranges),
    };
    send({
      type: "document",
      accepted,
      source,
      version,
      ranges,
      texts,
      output,
      mode,
      isHtml,
      allowed: allowed(),
      ack,
    });
  }
  const document = {
    get version() {
      return d.version;
    },
    get eol() {
      return d.eol === v.EndOfLine.CRLF ? "\r\n" : "\n";
    },
    get isClosed() {
      return d.isClosed;
    },
    getText: () => d.getText(),
  };
  function write({ start, end, text }) {
    const change = new v.WorkspaceEdit();
    change.replace(
      d.uri,
      new v.Range(d.positionAt(start), d.positionAt(end)),
      text,
    );
    return v.workspace.applyEdit(change);
  }
  let blocked = false;
  async function savePreview() {
    // The built-in command targets the active editor. Recheck after the
    // queue drains, with no asynchronous work between this guard and save.
    const tab = active();
    if (
      blocked ||
      disposed ||
      d.isClosed ||
      !p.active ||
      !tab?.isActive ||
      !tab.group.isActive ||
      tab.group.viewColumn !== p.viewColumn ||
      !(tab.input instanceof v.TabInputCustom) ||
      ![view, "mainThreadCustomEditors." + view].includes(tab.input.viewType) ||
      tab.input.uri.toString() !== d.uri.toString()
    )
      return false;
    if (!d.isDirty) return true;
    try {
      await v.commands.executeCommand(
        "workbench.action.files.saveWithoutFormatting",
      );
    } catch (error) {
      v.window.showErrorMessage("Could not save preview: " + error.message);
      return false;
    }
    if (d.isDirty) v.window.showWarningMessage("Document is still unsaved.");
    return !d.isDirty;
  }
  // The queue also provides a barrier for save and editor replacement.
  const enqueue = serial((error) => {
    busy = false;
    blocked = true;
    refresh();
    v.window.showErrorMessage(error.message);
  });
  panels.set(p, {
    save: () => enqueue(savePreview),
    ...(__TEST__ ? { enqueue, released: () => !ready && !snapshot } : {}),
    receipts,
    active: (uri) => p.active && uri.toString() === d.uri.toString(),
    flush: () => enqueue(() => !blocked),
  });
  async function receive(m) {
    if (m.type === "ready") {
      ready = true;
      if (mode === "run") mode = "preview";
      blocked = !!m.pending && m.pending !== accepted;
      return refresh();
    }
    if (__TEST__ && m.type === "rendered") {
      receipts.push(m.result);
      console.log("Preview receipt", m.version, m.result);
      return;
    }
    if (!snapshot) return;
    if (m.type === "conflict") {
      blocked = true;
      return;
    }
    if (m.type === "reload") {
      blocked = false;
      return refresh(true);
    }
    if (blocked) return;
    if (
      m.type === "mode" &&
      isHtml &&
      (["edit", "preview"].includes(m.mode) || (m.mode === "run" && allowed()))
    ) {
      mode = m.mode;
      return refresh();
    }
    const { version, links, session } = snapshot;
    if (m.version !== version) {
      if (m.type === "input" || m.type === "commit") blocked = true;
      return refresh();
    }
    if (
      m.type === "link" &&
      Number.isSafeInteger(m.id) &&
      links[m.id] &&
      d.version === version
    ) {
      const uri = v.Uri.joinPath(dir, links[m.id]);
      return v.window.showTextDocument(await v.workspace.openTextDocument(uri));
    }
    if (mode !== "edit" || !["input", "commit"].includes(m.type)) return;
    if (typeof m.value !== "string" || !Number.isSafeInteger(m.id)) return;
    const text = snapshot.texts[m.id];
    if (text) {
      const [a, b] = snapshot.ranges[m.id];
      const value =
        m.value === text.value.slice(text.from, text.to)
          ? snapshot.source.slice(a, b)
          : escapeText(m.value);
      m = { ...m, value };
    }
    busy = true;
    let ok = false;
    try {
      ok = await session.apply(m, document, write);
      if (ok && m.type === "commit" && m.save === true) await savePreview();
    } finally {
      busy = false;
    }
    if (!ok) {
      blocked = true;
      return refresh();
    }
    accepted = m.ticket;
    if (m.type === "commit") return refresh(true);
    send({ type: "applied", accepted });
    // Direct HTML text edits already update their text node in place.
    if (text) return;
    if (isHtml) {
      // Only explicit element source edits need a fresh page preview.
      // Coalesce rendering without delaying the underlying document writes.
      clearTimeout(draftTimer);
      const versionAfterEdit = d.version;
      draftTimer = setTimeout(
        () =>
          enqueue(() => {
            if (
              !ready ||
              disposed ||
              !p.visible ||
              snapshot?.session !== session ||
              d.version !== versionAfterEdit
            )
              return;
            send({
              type: "draft",
              seq: m.seq,
              output: render(d.getText(), [], [], {}),
            });
          }),
        120,
      );
      return;
    }
    send({ type: "draft", seq: m.seq, output: render(m.value, [], [], {}) });
  }
  const listeners = [
    p.onDidChangeViewState(() => {
      if (!p.visible)
        enqueue(() => {
          if (p.visible) return;
          clearTimeout(draftTimer);
          ready = false;
          snapshot = undefined;
          if (mode === "run") mode = "preview";
        });
    }),
    w.onDidReceiveMessage((m) => {
      if (m?.secret === secret && !disposed && (m.type === "ready" || p.active))
        enqueue(() => receive(m));
    }),
    v.workspace.onDidChangeTextDocument((e) => {
      if (e.document === d && e.contentChanges.length && !busy) {
        if (mode === "run") mode = "preview";
        refresh();
      }
    }),
    v.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("mdhtmleditor.allowScripts")) refresh();
    }),
  ];
  p.onDidDispose(() => {
    clearTimeout(draftTimer);
    disposed = true;
    panels.delete(p);
    listeners.forEach((l) => l.dispose());
  });
  const probe = __TEST__
    ? readFileSync(v.Uri.joinPath(root, "test", "probe.js").fsPath, "utf8")
    : "";
  w.html = `<!doctype html><html><head>
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${w.cspSource} 'unsafe-inline'; img-src ${w.cspSource}; font-src ${w.cspSource}; frame-src 'self'; base-uri 'none'; form-action 'none'">
 <link rel="stylesheet" href="${asset("editor.css")}"></head>
 <body><nav id="tools"></nav><main></main>${__TEST__ ? `<script nonce="${nonce}">${probe}</script>` : ""}<script nonce="${nonce}" data-secret="${secret}" data-math="${isHtml ? "" : asset("katex.min.css")}" src="${asset("client.js")}"></script></body></html>`;
}
