# Markdown & HTML Live Edit + Preview

Edit one paragraph, equation or HTML element while the rest of your document stays rendered. Available offline in VS Code 1.96 or later.

## English

Install the VSIX with **Extensions → … → Install from VSIX**. Open a local file with any of these extensions, in any letter case.

- Markdown — `.md`, `.markdown`, `.mdown`, `.mkd`, `.mkdn`, `.rmd`, `.qmd`, `.mdx`
- HTML — `.htm`, `.html`

Use the editor toolbar, **Cmd/Ctrl+Shift+V** or **Ctrl+Alt+V** to switch between preview and source. If another editor owns the file association, use **Reopen Editor With… → Configure default editor**. The `mdhtmleditor.autoPreview` setting defaults to true. It redirects clean active local text tabs opened by other extensions. Toggle explicitly to stay in source. Set it to false to disable redirection. The default file association is a separate VS Code setting.

Click a heading, paragraph, list item, table, code block or individual equation. Each input updates the underlying text document. **Esc** or selecting a different block ends editing. **Cmd/Ctrl+S** saves. If another editor changes the document, copy any draft you need before reloading. The extension uses source offsets and document versions. Rendered HTML never becomes the saved source.

Math supports `$…$`, `$$…$$`, `\(…\)`, `\[…\]` and fenced blocks labelled `math`. Use `\$` for ambiguous currency. KaTeX handles matrices, aligned equations and Chinese text. Markdown variants share the same parser. Embedded HTML is escaped and JSX, R and notebook cells are never executed.

### HTML interaction and safety

HTML starts in a sandbox with scripts off. Choose **✎ Edit** for a static view, then click an element to edit its exact source. This simplified view omits styles and active content. Select **Preview** after finishing the edit to see page styling.

To restore inline JavaScript interactions, review the document, trust its workspace, enable **mdhtmleditor.allowScripts** in user settings, then click **Run inline scripts** in Preview. Click **Stop scripts** to return to static preview. The isolated frame has no same-origin privilege or VS Code bridge. External scripts, inline event attributes, network APIs governed by CSP and form submissions are blocked. Pages requiring external dependencies or event attributes may remain partially functional. Only run code you trust.

Images and document links resolve within the document directory and its subdirectories. Click a link in Markdown or Cmd/Ctrl-click it in the static HTML editor. Remote resources, absolute paths and parent traversal are excluded. The extension does not upload documents.

## 中文

在“扩展 → … → 从 VSIX 安装”中选择扩展包。支持上方列出的本地文件后缀，大小写不限。工具栏、**Cmd/Ctrl+Shift+V** 或 **Ctrl+Alt+V** 可在源码和预览之间切换。遇到编辑器关联冲突，可通过“重新打开编辑器的方式 → 配置默认编辑器”选择本扩展。

`mdhtmleditor.autoPreview` 默认开启。其他插件将文件作为文本打开时，扩展只接管当前活动、未修改的本地目标文本标签。用本扩展的切换命令进入源码，可保持源码模式。关闭此设置只停用自动切回，默认编辑器关联由 VS Code 单独管理。

点击标题、段落、列表项、表格、代码块或单条公式即可原位编辑。每次输入按源码区间写入 IDE 文档。按 **Esc** 或点击另一段收起，按 **Cmd/Ctrl+S** 保存。遇到外部修改时会停止写入，重新加载前可先复制草稿。支持上方列出的公式语法、矩阵、aligned 和中文。金额有歧义时可用 `\$`。各类 Markdown 文件使用同一解析器，不执行 JSX、R 或笔记本代码。

HTML 默认在禁用脚本的沙箱中预览。点击 **✎ Edit** 进入省略样式与活动内容的静态视图，再点元素编辑对应源码。结束编辑后选择 **Preview** 恢复页面样式。需要交互时，先审查文件并信任工作区，在用户设置中开启 `mdhtmleditor.allowScripts`，再手动点击 **Run inline scripts**。点击 **Stop scripts** 即可停止。仅允许隔离框架中的内联脚本。依赖外部脚本、事件属性、网络请求或表单提交的页面可能无法完整交互。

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
