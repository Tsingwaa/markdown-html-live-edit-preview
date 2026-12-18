# Markdown & HTML Live Edit + Preview

Edit one paragraph, equation or HTML element while the rest of your document stays rendered. Available offline in VS Code 1.96 or later.

## English

Install the VSIX with **Extensions → … → Install from VSIX**. Open a local file with any of these extensions, in any letter case.

- Markdown — `.md`, `.markdown`, `.mdown`, `.mkd`, `.mkdn`, `.rmd`, `.qmd`, `.mdx`
- HTML — `.htm`, `.html`

Use the editor toolbar, **Cmd/Ctrl+Shift+V** or **Ctrl+Alt+V** to switch between preview and source. If another editor owns the file association, use **Reopen Editor With… → Configure default editor**. The `mdhtmleditor.autoPreview` setting defaults to true. It redirects clean active local text tabs opened by other extensions. Toggle explicitly to stay in source. Set it to false to disable redirection. The default file association is a separate VS Code setting.

Click a heading, paragraph, list item, table, code block or individual equation. Each input updates the underlying text document. **Esc** or selecting a different block ends editing. **Cmd/Ctrl+S** saves. If another editor changes the document, copy any draft you need before reloading. The extension uses source offsets and document versions. Rendered HTML never becomes the saved source.

**Cmd/Ctrl+S** in preview uses VS Code’s Save without Formatting command after queued edits finish. Switching tabs before the save runs leaves the original document dirty. Source editor saves and Auto Save follow your existing settings.

Hidden previews release their Webview and rendering snapshot. Returning rebuilds the static view from the IDE document and restores scroll position. Inline scripts must be started again. If an edit could not be confirmed, copy the read-only draft before reloading. The extension never replays it over a newer version.

Math supports `$…$`, `$$…$$`, `\(…\)`, `\[…\]` and fenced blocks labelled `math`. Use `\$` for ambiguous currency. KaTeX handles matrices, aligned equations and Chinese text. Markdown variants share the same parser. Embedded HTML is escaped and JSX, R and notebook cells are never executed.

### HTML interaction and safety

**Preview** and **✎ Edit** share a script-free sandbox. Embedded CSS, responsive layouts and table structure stay in the page. The editor floats above the page without adding a box to its layout.

- Choose **✎ Edit** and click a heading, number or cell to change visible text. Literal `&` and `<` are escaped automatically. Mixed content edits only the text fragment you hit.
- **Alt/Option-click** to edit the element’s HTML source. Ambiguous or multiline text falls back to this source editor. Use the full source editor for scripts, hidden content and structural changes.
- **Esc** or moving focus finishes the edit in the VS Code document. Use **Cmd/Ctrl+S** to save to disk or rely on VS Code Auto Save. Changed text can naturally wrap or resize its container.
- External stylesheets, nested pages and active content are excluded. Fragment links scroll inside Preview.

To restore inline JavaScript interactions, review the document, trust its workspace, enable **mdhtmleditor.allowScripts** in user settings, then click **Run inline scripts** in Preview. Click **Stop scripts** to return to static preview. The isolated frame has no same-origin privilege or VS Code bridge. External scripts, inline event attributes, network APIs governed by CSP and form submissions are blocked. Pages requiring external dependencies or event attributes may remain partially functional. Only run code you trust.

Images and document links resolve within the document directory and its subdirectories. Click a link in Markdown or Cmd/Ctrl-click it in the static HTML editor. Remote resources, absolute paths and parent traversal are excluded. The extension does not upload documents.

## 中文

在“扩展 → … → 从 VSIX 安装”中选择扩展包。支持上方列出的本地文件后缀，大小写不限。工具栏、**Cmd/Ctrl+Shift+V** 或 **Ctrl+Alt+V** 可在源码和预览之间切换。遇到编辑器关联冲突，可通过“重新打开编辑器的方式 → 配置默认编辑器”选择本扩展。

`mdhtmleditor.autoPreview` 默认开启。其他插件将文件作为文本打开时，扩展只接管当前活动、未修改的本地目标文本标签。用本扩展的切换命令进入源码，可保持源码模式。关闭此设置只停用自动切回，默认编辑器关联由 VS Code 单独管理。

点击标题、段落、列表项、表格、代码块或单条公式即可原位编辑。每次输入按源码区间写入 IDE 文档。按 **Esc** 或点击另一段收起，按 **Cmd/Ctrl+S** 保存。遇到外部修改时会停止写入，重新加载前可先复制草稿。支持上方列出的公式语法、矩阵、aligned 和中文。金额有歧义时可用 `\$`。各类 Markdown 文件使用同一解析器，不执行 JSX、R 或笔记本代码。

预览中的 **Cmd/Ctrl+S** 会等待排队的修改完成，再调用 VS Code 的“保存但不格式化”。若执行前已切走，原文档会保留未保存状态。源码编辑器和自动保存仍遵循现有设置。

隐藏预览时释放 Webview 和渲染快照。切回时会从 IDE 文档恢复静态视图和滚动位置，内联脚本需要重新手动启动。如果最后一次输入未得到写入确认，会显示可复制的只读草稿，避免覆盖新版文档。

**Preview** 与 **✎ Edit** 共用禁用脚本的静态沙箱，保留内嵌样式、响应式布局和表格结构。输入框浮在页面上方，不挤占原页面的排版空间。

- 点击 **✎ Edit**，再点击标题、数字或单元格即可直接修改文字。输入的 `&`、`<` 等字符会自动转义。混合内容只修改命中的文字片段。
- **Alt/Option + 点击** 编辑元素的局部 HTML 源码。多行或无法准确定位的文字会回退到局部源码。脚本、隐藏内容和结构调整可切换至完整源码。
- 按 **Esc** 或移开焦点结束编辑，修改已写入 VS Code 文档。按 **Cmd/Ctrl+S** 保存到磁盘，也可使用 VS Code 自动保存。文字长度变化可能引起正常的换行或尺寸变化。
- 静态模式不加载外部样式表、嵌套页面或活动内容。预览模式支持页内锚点跳转。

需要交互时，先审查文件并信任工作区，在用户设置中开启 `mdhtmleditor.allowScripts`，再手动点击 **Run inline scripts**。点击 **Stop scripts** 即可停止。仅允许隔离框架中的内联脚本。依赖外部脚本、事件属性、网络请求或表单提交的页面可能无法完整交互。

支持文档所在目录及子目录内的相对图片与文件链接。Markdown 中点击链接即可打开，HTML 静态编辑模式下按住 Cmd/Ctrl 再点击。扩展不上传文档，不加载远程依赖。

## Development / 开发

Use Node.js 24.5+ and npm. Linux host tests require Xvfb and access to the official VS Code download service.

```sh
npm ci
npm test
xvfb-run -a npm run test:host
npm run package
```

The package command produces `mdhtmleditor.vsix` with @vscode/vsce. Push and pull request builds expose the VSIX as a workflow artifact. See [release configuration](https://github.com/Tsingwaa/markdown-html-live-edit-preview/blob/main/docs/release.md).

MIT © 2026 Tsingwaa. The bundle includes markdown-it, KaTeX with its fonts, parse5 and their runtime dependencies. The font license is included in `KaTeX-Fonts-OFL.txt`. The build collects runtime package licenses in `dist/ThirdPartyNotices.txt`. Exact versions are recorded in package-lock.json.
