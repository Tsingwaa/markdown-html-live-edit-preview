# Markdown & HTML Live Edit + Preview

Edit one paragraph, equation or HTML element while the rest of your document stays rendered. Available offline in VS Code 1.96 or later.

## English

Install the VSIX with **Extensions → … → Install from VSIX**. Open a local file with any of these extensions, in any letter case.

- Markdown — `.md`, `.markdown`, `.mdown`, `.mkd`, `.mkdn`, `.rmd`, `.qmd`, `.mdx`
- HTML — `.htm`, `.html`

Switch with **Live Preview / Source** in the status bar, the editor toolbar, **Cmd/Ctrl+Shift+V** or **Ctrl+Alt+V**. Both Markdown and HTML open in read-only **Preview** mode by default; click **✎ Edit** to enter live editing. Returning from source restores editing if you left **✎ Edit**. With unsaved edits, the IDE may temporarily show two tabs for the same document. Saving in the active view closes the extra unpinned tab created by the switch.

For Explorer, choose **Reopen Editor With… → Configure default editor** and select this extension. The editor ID in `workbench.editorAssociations` is `mdhtmleditor.preview` for both formats. For sidebar links that request a text editor, `mdhtmleditor.autoPreview` redirects clean active local text tabs by default. Toggle explicitly to stay in source. Disabling redirection leaves file associations intact.

Click a heading, paragraph, list item, table, code block, blockquote, or individual equation. Each input updates the underlying text document. **Esc** or **Cmd/Ctrl+Enter** or clicking outside ends editing. **Cmd/Ctrl+S** saves. Inside Markdown editors, **Tab / Shift+Tab** indents/outdents lines and **Cmd/Ctrl+B/I/E** wraps bold, italic, and inline code. Native Find (**Cmd/Ctrl+F**) is enabled in previews. If another editor changes the document, copy any draft you need before reloading. The extension uses source offsets and document versions. Rendered HTML never becomes the saved source.

**Cmd/Ctrl+S** in preview uses VS Code’s Save without Formatting command after queued edits finish. Switching tabs before the save runs leaves the original document dirty. Source editor saves and Auto Save follow your existing settings.

Hidden previews release their Webview and rendering snapshot. Returning rebuilds the static view from the IDE document and restores scroll position. Inline scripts must be started again. If an edit could not be confirmed, copy the read-only draft before reloading. The extension never replays it over a newer version.

### Markdown features

- **Block editing** — Enter continues a list, task or quote. Enter on an empty item exits it. Shift+Enter inserts a hard break. Paste a web URL over selected text to make a link.
- **Shortcuts** — In a Markdown block, Cmd/Ctrl+K inserts a link. Cmd/Ctrl+Shift with 1–6 sets a heading, 0 clears it, 7–9 toggles numbered, bulleted or task lists, C checks tasks, X toggles strikethrough and the period key toggles quotes. IDE or OS shortcuts can take priority.
- **Outline search** — Filter headings, use the arrow keys to browse, Enter to jump, and Esc to clear the filter or close the outline.

- **Tables** — Short labels and dates keep their natural width up to 10em. Longer columns share the remaining space and wrap. On narrow screens, scroll horizontally within the table. The same sizing applies to plain HTML tables without author layout rules.
- **Preview / Edit & Outline** — Toggle between live editing and read-only preview from the top toolbar. Open **Outline** to jump to headings (with globally unique ASCII and CJK slug IDs).
- **Rich offline rendering** — Supports KaTeX math (`$…$`, `$$…$$`, `\(…\)`, `\[…\]`, and `math` fences), lazy-loaded Mermaid diagrams (CSP-nonce protected), `highlight.js` syntax highlighting with copy buttons, interactive GFM task list checkboxes (`- [ ]` / `- [x]`, including inside blockquotes; disabled in Preview), GitHub alerts (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`), collapsible YAML frontmatter preserving exact line offsets, and footnotes with internal anchor jumps.
- **Safe embedded HTML** — Supports `<details>`/`<summary>` (standalone or split across Markdown blocks), safe formatting tags, static inline `<svg>`, and base64/local images while stripping scripts, event handlers, active tags, and internal editor attributes. Unknown JSX tags are escaped as literal text so `.mdx` content stays visible and never executes.
- **Math tips** — Use `\$` for ambiguous currency. KaTeX handles matrices, aligned equations, and Chinese text.

### HTML interaction and safety

**Preview** and **✎ Edit** share a script-free sandbox. Embedded CSS, safe local `<link rel="stylesheet">` stylesheets (inlined without `@import`, remote `url(...)`, or `</style>` breakout), responsive layouts, and table structure stay in the page. The editor floats above the page without adding a box to its layout.

- Choose **✎ Edit** and click a heading, number or cell to change visible text. Literal `&` and `<` are escaped automatically. Mixed content edits only the text fragment you hit.
- **Alt/Option-click** to edit the element’s HTML source. Ambiguous or multiline text falls back to this source editor. Use the full source editor for scripts, hidden content and structural changes.
- **Esc** or moving focus finishes the edit in the VS Code document. Use **Cmd/Ctrl+S** (works inside the preview frame as well) to save to disk or rely on VS Code Auto Save. Changed text can naturally wrap or resize its container.
- External stylesheets, nested pages and active content are excluded. Fragment links scroll inside Preview.
- Static inline SVG supports shapes, arrows, gradients, filters (`feDropShadow`, blur, offset, merge, composite), masks, patterns, and labels. Click an SVG label in **✎ Edit** to change it. Alt/Option-click a shape to edit the SVG source. Scripts, event handlers, embedded HTML, animation, `<use>`, `<image>`, internal editor attributes, and external references in SVG are excluded.
- HTML images can use relative local paths (including parent/workspace directories) or base64-encoded PNG, JPEG, GIF, WebP and AVIF data. The parent Webview loads approved local files for the isolated page.

To restore inline JavaScript interactions, review the document, trust its workspace, enable **mdhtmleditor.allowScripts** in user settings, then click **Run inline scripts** in Preview. Click **Stop scripts** to return to static preview. The isolated frame has no same-origin privilege or VS Code bridge. External scripts, inline event attributes, network APIs governed by CSP and form submissions are blocked. Pages requiring external dependencies or event attributes may remain partially functional. Only run code you trust.

### Links and workspace trust

Markdown (normal click) and static HTML (**Cmd/Ctrl-click** in Edit, normal click in Preview) support:

- In-page heading/element anchors (`#section`, footnote refs) and cross-file anchors (`other.md#section`, `other.html#part`).
- Relative paths (including `../`), absolute paths, workspace-root paths (`/docs/guide.md`), and `file://` URLs.
- Line/column jumps (`#L10-L20`, `#L10-20`, `#L10C3`, `:10:5`, `:2:3-7:9`), opening directly in the text editor without redirecting back to preview.
- External `http://`, `https://`, and `mailto:` links via the system default handler.
- Non-blocking warnings on missing targets so editing continues uninterrupted. Alt-click a link in Markdown Edit mode to edit its source block.

In **untrusted workspaces**, local link navigation, image loading, and CSS inlining are strictly confined to real (`realpath`-resolved) paths inside the document directory or workspace folders, blocking symlink escapes and arbitrary filesystem paths.

The extension does not upload documents.

## 中文

在“扩展 → … → 从 VSIX 安装”中选择扩展包。支持上方列出的本地文件后缀，大小写不限。通过状态栏的 **实时预览 / 源码**、编辑器工具栏、**Cmd/Ctrl+Shift+V** 或 **Ctrl+Alt+V** 切换。Markdown 和 HTML 默认均以只读 **Preview** 模式打开，需要编辑时点击顶栏 **✎ Edit** 进入所见即所得实时编辑。若从 **✎ Edit** 切到源码，切回时会恢复编辑模式。存在未保存内容时，IDE 可能临时显示同一文档的两个标签。在当前视图保存后，扩展会收起切换时额外打开的未固定标签。

资源管理器打开方式可通过“重新打开编辑器的方式 → 配置默认编辑器”选择本扩展。两种格式在 `workbench.editorAssociations` 中都使用 `mdhtmleditor.preview`。若侧栏链接要求以文本打开，默认开启的 `mdhtmleditor.autoPreview` 只接管当前活动、未修改的本地目标文本标签。主动切换到源码后可保持源码模式。关闭此设置只停用自动切回，保留默认编辑器关联。

点击标题、段落、列表项、表格、代码块、引用块或单条公式即可原位编辑。每次输入按源码区间写入 IDE 文档。按 **Esc**、**Cmd/Ctrl+Enter** 或点击空白处收起，按 **Cmd/Ctrl+S** 保存。Markdown 编辑框内支持 **Tab / Shift+Tab** 缩进/反缩进与 **Cmd/Ctrl+B/I/E** 加粗/斜体/行内代码。预览面板已启用原生查找（**Cmd/Ctrl+F**）。遇到外部修改时会停止写入，重新加载前可先复制草稿。

预览中的 **Cmd/Ctrl+S** 会等待排队的修改完成，再调用 VS Code 的“保存但不格式化”。若执行前已切走，原文档会保留未保存状态。源码编辑器和自动保存仍遵循现有设置。

隐藏预览时释放 Webview 和渲染快照。切回时会从 IDE 文档恢复静态视图和滚动位置，内联脚本需要重新手动启动。如果最后一次输入未得到写入确认，会显示可复制的只读草稿，避免覆盖新版文档。

### Markdown 能力

- **块内编辑**支持回车续写列表、任务和引用。空项再次回车退出，Shift+Enter 插入硬换行。选中文字后粘贴网页地址即可创建链接。
- **格式快捷键**在 Markdown 块编辑框中生效。Cmd/Ctrl+K 插入链接。按住 Cmd/Ctrl+Shift 后，1–6 设置标题，0 取消标题，7/8/9 切换有序、无序、任务列表，C 切换任务完成状态，X 切换删除线，句点键切换引用。部分按键可能被 IDE 或系统优先处理。
- **大纲搜索**支持按标题筛选。用方向键浏览，回车跳转，Esc 清空筛选或关闭大纲。

- **表格列宽**会优先保留短标签、姓名和日期的单行宽度，最多预留 10em。长列共享剩余空间，窗口过窄时可在表格内横向滚动。无自定义布局的 HTML 表格也使用这套规则。
- **预览 / 编辑切换与大纲**：顶栏支持切换实时编辑与只读预览；有标题时可通过 **Outline** 侧边抽屉快速跳转（兼容中英文与重名标题 ID）。
- **离线富文本渲染**：支持 KaTeX 公式（`$…$`、`$$…$$`、`\(…\)`、`\[…\]` 与 `math` 代码块）、按需加载的 Mermaid 图表（CSP nonce 保护）、`highlight.js` 代码高亮与一键复制、可点击切换的 GFM 任务列表（含引用块内任务，Preview 模式禁用）、GitHub 提示块（`[!NOTE]`、`[!TIP]`、`[!IMPORTANT]`、`[!WARNING]`、`[!CAUTION]`）、保留精确偏移的可折叠 YAML Frontmatter，以及脚注锚点跳转。
- **安全内嵌 HTML**：支持独立或跨段落拆分的 `<details>`/`<summary>`、常见排版标签、静态内联 `<svg>` 及本地/Base64 图片，自动过滤脚本、事件属性、危险标签与内部编辑属性；未知 JSX 标签按纯文本转义展示，不执行。
- **公式提示**：金额有歧义时可用 `\$`。支持矩阵、aligned 与中文公式。

### HTML 交互与安全

**Preview** 与 **✎ Edit** 共用禁用脚本的静态沙箱，保留内嵌样式、安全内联后的本地 `<link rel="stylesheet">`（去除 `@import` 与远程 `url(...)`，并拒绝含 `</style>` 的样式表）、响应式布局和表格结构。输入框浮在页面上方，不挤占原页面的排版空间。

- 点击 **✎ Edit**，再点击标题、数字或单元格即可直接修改文字。输入的 `&`、`<` 等字符会自动转义。混合内容只修改命中的文字片段。
- **Alt/Option + 点击** 编辑元素的局部 HTML 源码。多行或无法准确定位的文字会回退到局部源码。脚本、隐藏内容和结构调整可切换至完整源码。
- 按 **Esc** 或移开焦点结束编辑，修改已写入 VS Code 文档。按 **Cmd/Ctrl+S**（在 iframe 内也生效）保存到磁盘，也可使用 VS Code 自动保存。文字长度变化可能引起正常的换行或尺寸变化。
- 静态模式不加载外部样式表、嵌套页面或活动内容。预览模式支持页内锚点跳转。
- 内嵌 SVG 支持常用图形、箭头、渐变、滤镜（`feDropShadow`、模糊、偏移、合并、合成）、遮罩、图案与文字。在 **✎ Edit** 中点击图中文字可直接修改，按住 Alt/Option 点击图形可编辑这张图的 SVG 源码。SVG 中的脚本、事件、嵌套 HTML、动画、`<use>`、`<image>`、内部编辑属性和外部引用会被过滤。
- HTML 图片支持本地相对路径（含父目录及工作区路径），也支持以 Base64 内嵌的 PNG、JPEG、GIF、WebP 和 AVIF。显示静态图片无需开启脚本。

需要交互时，先审查文件并信任工作区，在用户设置中开启 `mdhtmleditor.allowScripts`，再手动点击 **Run inline scripts**。点击 **Stop scripts** 即可停止。仅允许隔离框架中的内联脚本。依赖外部脚本、事件属性、网络请求或表单提交的页面可能无法完整交互。

### 链接跳转与工作区信任

Markdown（直接点击）与静态 HTML（编辑模式 **Cmd/Ctrl + 点击**，预览模式直接点击）支持：

- 页内标题/元素锚点（`#section`、脚注）与跨文件锚点（`other.md#section`、`other.html#part`）。
- 相对路径（含 `../`）、绝对路径、工作区根路径（`/docs/guide.md`）与 `file://` 链接。
- 行列号定位（`#L10-L20`、`#L10-20`、`#L10C3`、`:10:5`、`:2:3-7:9`），直接打开文本编辑器且不会被自动切回预览。
- 外部 `http://`、`https://`、`mailto:` 链接交给系统默认程序打开。
- 缺失链接仅给出非阻塞提示，不影响继续编辑。在 Markdown 编辑模式下按住 Alt 点击链接可编辑其所在源码块。

在**未信任工作区**中，本地链接、图片与样式表均会通过 `realpath` 校验真实路径是否位于文档目录或工作区文件夹内，阻止符号链接逃逸和越界读取。

扩展不上传文档，不加载远程依赖。

## Development / 开发

Use Node.js 24.5+ and npm. Linux host tests require Xvfb and access to the official VS Code download service.

```sh
npm ci
npm test
xvfb-run -a npm run test:host
npm run package
```

Set `VSCODE_EXECUTABLE_PATH` to a local IDE executable to run `npm run test:host` against that build without downloading VS Code. The host tests use a temporary profile.

The package command produces `mdhtmleditor.vsix` with @vscode/vsce. Push and pull request builds expose the VSIX and SHA256SUMS after unit and host tests pass. See [release configuration](https://github.com/Tsingwaa/markdown-html-live-edit-preview/blob/main/docs/release.md).

MIT © 2026 Tsingwaa. The bundle includes markdown-it, KaTeX with its fonts, highlight.js, mermaid, markdown-it-footnote, parse5 and their runtime dependencies. The font license is included in `KaTeX-Fonts-OFL.txt`. The build collects runtime package licenses in `dist/ThirdPartyNotices.txt`. Exact versions are recorded in package-lock.json.
