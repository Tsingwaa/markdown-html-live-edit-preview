import * as v from "vscode";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, extname, resolve as pathResolve } from "node:path";
import {
  canRedirect,
  isWithin,
  resolveLink,
  resolveLocalImage,
  target,
} from "./core.mjs";
import { editingSession, serial } from "./session.mjs";

const panels = new Map();
const pendingAnchors = new Map();
const skipRedirect = new Map();
const view = "mdhtmleditor.preview";
const config = () => v.workspace.getConfiguration("mdhtmleditor");
const active = () => v.window.tabGroups.activeTabGroup.activeTab;
const previewInput = (input) =>
  input instanceof v.TabInputCustom &&
  [view, "mainThreadCustomEditors." + view].includes(input.viewType);
const key = (uri, group) => group.viewColumn + "|" + uri.toString();
const paired = new Set();
const MAX_CSS_BYTES = 512 * 1024;

const workspaceRoots = () =>
  (v.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath);

function firstExistingFile(candidates) {
  for (const candidate of candidates) {
    try {
      if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
    } catch {}
  }
}

function sanitizeStylesheet(css) {
  if (/<\/style(?:\s|>|\/|$)/i.test(css)) return;
  return css
    .replace(/@import[^;]*(;|$)/gi, "")
    .replace(/url\(\s*['"]?(?:https?:|\/\/)[^)]*\)/gi, "none");
}

function realWithin(candidatePath, allowedRoots) {
  let realCandidate;
  try {
    realCandidate = realpathSync(candidatePath);
  } catch {
    return false;
  }
  for (const root of allowedRoots) {
    if (!root) continue;
    try {
      if (isWithin(realCandidate, realpathSync(root))) return true;
    } catch {}
  }
  return false;
}

function counterpart(tab) {
  const uri = tab.input.uri.toString();
  return tab.group.tabs.find(
    (other) =>
      !other.isActive &&
      other.input?.uri?.toString() === uri &&
      (previewInput(tab.input)
        ? other.input instanceof v.TabInputText
        : previewInput(other.input)),
  );
}
function finishSwitch(document) {
  const tab = active();
  if (
    document.isDirty ||
    tab?.input?.uri?.toString() !== document.uri.toString() ||
    !(previewInput(tab.input) || tab.input instanceof v.TabInputText) ||
    !paired.delete(key(document.uri, tab.group))
  )
    return;
  const other = counterpart(tab);
  if (other && !other.isPinned) return v.window.tabGroups.close(other, true);
}
async function reopen(uri, type) {
  const tab = active();
  if (tab?.input?.uri?.toString() !== uri.toString()) return;
  const open = () =>
    v.commands.executeCommand("vscode.openWith", uri, type, {
      viewColumn: v.ViewColumn.Active,
      preview: false,
    });
  // Some hosts revert the shared model when either dirty view closes.
  // Keep both until save. Never close a pair the user opened separately.
  if (
    v.workspace.textDocuments.some(
      (d) => d.isDirty && d.uri.toString() === uri.toString(),
    )
  ) {
    const id = key(uri, tab.group);
    if (!counterpart(tab)) paired.add(id);
    try {
      await open();
    } catch (error) {
      paired.delete(id);
      throw error;
    }
    return;
  }
  try {
    await v.commands.executeCommand("reopenActiveEditorWith", type);
  } catch {
    if (active() === tab) await open();
  }
}
export function activate(ctx) {
  const manual = new Map();
  const resumeEdit = new Set();
  const toggle = v.window.createStatusBarItem(
    "mdhtmleditor.toggle",
    v.StatusBarAlignment.Right,
    100,
  );
  toggle.name = "Markdown & HTML Live Edit + Preview";
  toggle.command = "mdhtmleditor.toggle";
  const zh = v.env.language.startsWith("zh");
  function updateToggle() {
    const input = active()?.input;
    if (!target(input?.uri)) return toggle.hide();
    if (previewInput(input))
      toggle.text = zh ? "$(code) 源码" : "$(code) Source";
    else if (input instanceof v.TabInputText)
      toggle.text = zh
        ? "$(open-preview) 实时预览"
        : "$(open-preview) Live Preview";
    else return toggle.hide();
    toggle.tooltip =
      toggle.name +
      " · " +
      (process.platform === "darwin" ? "⌘⇧V" : "Ctrl+Shift+V");
    toggle.show();
  }
  function redirect(editor) {
    if (!editor) return;
    const { document: d } = editor,
      tab = active();
    const skipUntil = skipRedirect.get(d.uri.toString());
    if (skipUntil && Date.now() < skipUntil) {
      if (tab) manual.set(key(d.uri, tab.group), false);
      skipRedirect.delete(d.uri.toString());
      return;
    }
    if (
      canRedirect({
        uri: d.uri,
        enabled: config().get("autoPreview"),
        dirty: d.isDirty || tab?.isDirty,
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
    toggle,
    v.workspace.onDidSaveTextDocument(finishSwitch),
    v.window.tabGroups.onDidChangeTabGroups(updateToggle),
    v.window.registerCustomEditorProvider(
      view,
      {
        resolveCustomTextEditor: (d, p) =>
          resolve(d, p, ctx.extensionUri, resumeEdit.has(key(d.uri, p)), zh),
      },
      {
        webviewOptions: {
          retainContextWhenHidden: false,
          enableFindWidget: true,
        },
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
      if (previewInput(input)) {
        const panel = [...panels.values()].find((entry) =>
          entry.active(input.uri),
        );
        if (panel && !(await panel.flush())) return;
        if (active() !== tab) return;
        manual.set(id, panel?.editing());
        await reopen(input.uri, "default");
      } else if (input instanceof v.TabInputText) {
        if (manual.get(id)) resumeEdit.add(id);
        manual.delete(id);
        try {
          await reopen(input.uri, view);
        } finally {
          resumeEdit.delete(id);
        }
      }
    }),
    // Allow an initial edit to reach the extension host before deciding
    // whether it is safe to replace the newly focused source tab.
    v.window.onDidChangeActiveTextEditor((editor) =>
      setTimeout(() => redirect(editor), 250),
    ),
    v.window.tabGroups.onDidChangeTabs(({ closed }) => {
      updateToggle();
      for (const t of closed) {
        if (previewInput(t.input) || t.input instanceof v.TabInputText)
          paired.delete(key(t.input.uri, t.group));
        if (t.input instanceof v.TabInputText)
          manual.delete(key(t.input.uri, t.group));
      }
    }),
  );
  updateToggle();
  redirect(v.window.activeTextEditor);
  if (__TEST__)
    return {
      panel: (uri) => [...panels.values()].find((panel) => panel.active(uri)),
    };
}
function resolve(d, p, root, resumeEdit, zh) {
  const receipts = __TEST__ ? [] : undefined;
  const w = p.webview;
  if (!target(d.uri)) {
    w.html = "<p>Use the text editor for virtual documents.</p>";
    return;
  }
  const dist = v.Uri.joinPath(root, "dist"),
    dir = v.Uri.file(dirname(d.uri.fsPath));
  const rootPaths = new Set([dist.fsPath, dir.fsPath]);
  for (const ws of workspaceRoots()) rootPaths.add(ws);
  w.options = {
    enableScripts: true,
    localResourceRoots: [...rootPaths].map((fp) => v.Uri.file(fp)),
  };
  const asset = (f) => w.asWebviewUri(v.Uri.joinPath(dist, f)).toString();
  const nonce = randomBytes(24).toString("hex"),
    secret = randomBytes(24).toString("hex");
  const isHtml = /\.html?$/i.test(d.uri.path);
  // Separate CommonJS entries keep the unused parser out of this panel's startup.
  const { html, escapeText, markdown } = isHtml
    ? require("./html.cjs")
    : require("./markdown.cjs");
  let mode = resumeEdit ? "edit" : "preview",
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

  function addResourceRoot(dirPath) {
    const normalized = pathResolve(dirPath);
    if (rootPaths.has(normalized)) return false;
    rootPaths.add(normalized);
    return true;
  }

  function render(source, ranges, links, texts, meta = null) {
    const add = (a, b) => ranges.push([a, b]) - 1;
    const images = new Set();
    let rootsChanged = false;
    const roots = workspaceRoots();
    const trusted = v.workspace.isTrusted;
    const image = (url) => {
      const res = resolveLocalImage(url, {
        docDir: dir.fsPath,
        workspaceRoots: roots,
        trusted,
      });
      if (!res) return;
      if (res.kind === "data") return res.src;
      const hit = firstExistingFile(res.candidates);
      if (!hit) return;
      if (!trusted && !realWithin(hit, [dir.fsPath, ...roots])) return;
      if (trusted || realWithin(hit, [dir.fsPath, ...roots])) {
        if (addResourceRoot(dirname(hit))) rootsChanged = true;
      }
      const resolved = w.asWebviewUri(v.Uri.file(hit)).toString();
      if (isHtml) images.add(resolved);
      return resolved;
    };
    const stylesheet = isHtml
      ? (url) => {
          const res = resolveLink(url, {
            docDir: dir.fsPath,
            workspaceRoots: roots,
            trusted,
          });
          if (!res || res.kind !== "local") return;
          const hit = firstExistingFile(
            res.candidates.filter((c) => /\.css$/i.test(c)),
          );
          if (!hit) return;
          if (!trusted && !realWithin(hit, [dir.fsPath, ...roots])) return;
          try {
            const st = statSync(hit);
            if (st.size > MAX_CSS_BYTES) return;
            const css = readFileSync(hit, "utf8");
            return sanitizeStylesheet(css);
          } catch {}
        }
      : null;
    const link = (url) => {
      const res = resolveLink(url, {
        docDir: dir.fsPath,
        workspaceRoots: roots,
        trusted,
      });
      if (!res) return;
      return links.push(res) - 1;
    };
    const output = isHtml
      ? html(source, add, image, link, mode, nonce, texts, stylesheet)
      : markdown(source, add, image, link, meta);
    if (rootsChanged) {
      w.options = {
        ...w.options,
        localResourceRoots: [...rootPaths].map((fp) => v.Uri.file(fp)),
      };
    }
    return {
      output:
        output ||
        '<p data-edit="' + add(0, source.length) + '">Edit source…</p>',
      images: [...images],
    };
  }

  async function openLink(entry) {
    if (!entry) return;
    try {
      if (entry.kind === "external") {
        await v.env.openExternal(v.Uri.parse(entry.url));
        return;
      }
      if (entry.kind !== "local") return;
      let targetUri;
      let targetStat;
      for (const candidate of entry.candidates) {
        const attempts = extname(candidate)
          ? [candidate]
          : [candidate, candidate + ".md"];
        for (const attempt of attempts) {
          const uri = v.Uri.file(attempt);
          try {
            const st = await v.workspace.fs.stat(uri);
            targetUri = uri;
            targetStat = st;
            break;
          } catch {}
        }
        if (targetUri) break;
      }
      if (!targetUri) {
        v.window.showWarningMessage(
          (zh ? "无法打开本地链接：" : "Cannot open local link: ") + entry.raw,
        );
        return;
      }
      if (
        !v.workspace.isTrusted &&
        !realWithin(targetUri.fsPath, [dir.fsPath, ...workspaceRoots()])
      ) {
        v.window.showWarningMessage(
          (zh
            ? "未信任的工作区已阻止打开外部路径："
            : "Blocked opening path outside untrusted workspace: ") + entry.raw,
        );
        return;
      }
      if ((targetStat.type & v.FileType.Directory) !== 0) {
        await v.commands.executeCommand("revealInExplorer", targetUri);
        return;
      }
      if (entry.line) {
        const { startLine, startCol, endLine, endCol } = entry.line;
        // VS Code excludes the end position. Include the final line of #L2-4.
        const doc = await v.workspace.openTextDocument(targetUri);
        const last = Math.min(endLine, doc.lineCount) - 1;
        const selection = doc.validateRange(new v.Range(
          startLine - 1, startCol - 1, last,
          endCol === undefined ? doc.lineAt(last).text.length : endCol - 1,
        ));
        skipRedirect.set(targetUri.toString(), Date.now() + 1500);
        await v.window.showTextDocument(targetUri, {
          selection,
          preview: false,
        });
        return;
      }
      if (target(targetUri)) {
        const uriStr = targetUri.toString();
        if (entry.fragment !== undefined && entry.fragment !== "") {
          pendingAnchors.set(uriStr, entry.fragment);
        }
        await v.commands.executeCommand("vscode.openWith", targetUri, view, {
          preview: false,
        });
        if (entry.fragment !== undefined && entry.fragment !== "") {
          const existing = [...panels.values()].find(
            (entryPanel) => entryPanel.uri.toString() === uriStr,
          );
          if (existing) {
            existing.scroll(entry.fragment);
            pendingAnchors.delete(uriStr);
          }
        }
        return;
      }
      await v.commands.executeCommand("vscode.open", targetUri, {
        preview: false,
      });
    } catch (error) {
      v.window.showWarningMessage(
        (zh ? "无法打开链接：" : "Cannot open link: ") +
          (error?.message ?? String(error)),
      );
    }
  }

  function refresh(ack = false, checkAck = undefined) {
    clearTimeout(draftTimer);
    if (disposed || busy || !ready) return;
    const source = d.getText(),
      version = d.version,
      ranges = [],
      links = [],
      texts = {},
      meta = isHtml ? null : { headings: [] };
    if (mode === "run" && !allowed()) mode = "preview";
    const rendered = render(source, ranges, links, texts, meta);
    snapshot = {
      source,
      version,
      ranges,
      texts,
      links,
      session: editingSession(source, version, ranges),
    };
    const uriStr = d.uri.toString();
    const anchor = pendingAnchors.has(uriStr)
      ? pendingAnchors.get(uriStr)
      : undefined;
    if (anchor !== undefined) pendingAnchors.delete(uriStr);
    send({
      type: "document",
      accepted,
      ...(checkAck !== undefined ? { checkAck } : {}),
      source,
      version,
      ranges,
      texts,
      headings: meta?.headings,
      ...(anchor !== undefined ? { anchor } : {}),
      ...rendered,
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
      !previewInput(tab.input) ||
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
    uri: d.uri,
    editing: () => mode === "edit",
    save: () => enqueue(savePreview),
    scroll: (anchor) => send({ type: "scroll", anchor }),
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
    if (m.type === "save") {
      return savePreview();
    }
    const ackCheck = (t) => t && send({ type: "checkDone", checkAck: t });
    if (blocked) {
      if (m.type === "toggleCheck") ackCheck(m.checkTicket);
      return;
    }
    if (
      m.type === "mode" &&
      (["edit", "preview"].includes(m.mode) ||
        (isHtml && m.mode === "run" && allowed()))
    ) {
      mode = m.mode;
      return refresh();
    }
    const { version, links, session } = snapshot;
    if (m.version !== version) {
      if (m.type === "input" || m.type === "commit") blocked = true;
      return refresh(m.type === "toggleCheck", m.checkTicket);
    }
    if (
      m.type === "link" &&
      Number.isSafeInteger(m.id) &&
      links[m.id] &&
      d.version === version
    ) {
      return openLink(links[m.id]);
    }
    if (m.type === "toggleCheck") {
      if (
        isHtml ||
        mode !== "edit" ||
        !Number.isSafeInteger(m.id) ||
        typeof m.checked !== "boolean" ||
        !snapshot.ranges[m.id]
      ) {
        ackCheck(m.checkTicket);
        return;
      }
      const [a, b] = snapshot.ranges[m.id];
      const currentMark = snapshot.source.slice(a, b);
      if (!/^\[[ xX]\]$/.test(currentMark)) {
        ackCheck(m.checkTicket);
        return;
      }
      const value = m.checked ? "[x]" : "[ ]";
      busy = true;
      let ok = false;
      try {
        ok = await session.apply(
          { id: m.id, version, value },
          document,
          write,
        );
      } catch (error) {
        v.window.showWarningMessage(
          (zh ? "任务状态更新失败：" : "Could not toggle task item: ") +
            (error?.message ?? String(error)),
        );
      } finally {
        busy = false;
      }
      if (!ok) return refresh(true, m.checkTicket);
      if (m.ticket) accepted = m.ticket;
      return refresh(true, m.checkTicket);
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
              ...render(d.getText(), [], [], {}),
            });
          }),
        120,
      );
      return;
    }
    send({ type: "draft", seq: m.seq, ...render(m.value, [], [], {}) });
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
  const resources = isHtml
    ? `img-src blob: data:; connect-src ${w.cspSource}`
    : `img-src ${w.cspSource} data:`;
  w.html = `<!doctype html><html><head>
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${w.cspSource} 'unsafe-inline'; ${resources}; font-src ${w.cspSource}; frame-src 'self'; base-uri 'none'; form-action 'none'">
 <link rel="stylesheet" href="${asset("editor.css")}"></head>
 <body><nav id="tools"></nav><aside id="toc" hidden></aside><main></main>${__TEST__ ? `<script nonce="${nonce}">${probe}</script>` : ""}<script nonce="${nonce}" data-secret="${secret}" data-math="${isHtml ? "" : asset("katex.min.css")}" data-mermaid="${isHtml ? "" : asset("mermaid.min.js")}" src="${asset("client.js")}"></script></body></html>`;
}
