# Markdown & HTML Live Edit + Preview（v1.4.3）功能与构建说明

> 本说明面向云端复现与二次开发，完整汇总插件当前版本（`v1.4.3`）的全部功能、架构模块、安全边界与构建测试运行方式。本扩展完全离线运行，不上传文档，不依赖远程 CDN。

## 1. 项目定位与架构概览

- **扩展名称**：`Markdown & HTML Live Edit + Preview`（`Tsingwaa.mdhtmleditor`）
- **当前版本**：`1.4.3`
- **引擎要求**：VS Code `^1.96.0`（兼容基于 VS Code 的桌面 IDE，如 Antigravity IDE、Qoder 等）
- **核心类型**：自定义文本编辑器（`CustomTextEditorProvider`，`viewType: "mdhtmleditor.preview"`，`supportsMultipleEditorsPerDocument: true`）
- **支持后缀（大小写不限）**：
  - Markdown：`.md`、`.markdown`、`.mdown`、`.mkd`、`.mkdn`、`.rmd`、`.qmd`、`.mdx`
  - HTML：`.htm`、`.html`

### 源码模块分工

| 文件 | 职责说明 |
| --- | --- |
| `src/extension.mjs` | 扩展入口：视图注册与切换、状态栏按钮、脏文档双标签保护、`autoPreview` 自动接管与排除规则、动态 `localResourceRoots`、`realpath` 安全边界、链接跳转、`toggleCheck` 状态更新、本地 CSS 清洗内联、无格式化保存、Webview 生命周期与隐藏释放 |
| `src/core.mjs` | 纯核心逻辑：`target` 后缀判定、`canRedirect` 自动接管守卫、`replace` 偏移替换、`slugify` 标题 Slug 规范化、`parseLineSpec` 行列号解析、`resolveLink` / `resolveLocalImage` 链接与图片解析、`isWithin` 路径边界判定 |
| `src/markdown.mjs` | Markdown 渲染器（`markdown-it` + `markdown-it-footnote` + `highlight.js/lib/common` + KaTeX 懒加载）：YAML Frontmatter 与公式掩码（保持字节级行偏移）、代码高亮与复制按钮、Mermaid 容器、GFM 任务框（含引用内任务）、GitHub Alerts、脚注锚点、标题大纲元数据（含公式可读文本与全局唯一 ID）、表格 `.table-wrap` 滚动包裹、安全内嵌 HTML/SVG 清洗与 JSX 转义 |
| `src/html.mjs` | HTML 与 SVG 静态清洗器（基于 `parse5`）：保留布局/样式/表格结构、映射可见文本节点精确源码偏移（支持 CRLF）、导出并复用严格静态 `svgTags`/`svgAttribute` 白名单（支持滤镜/遮罩/图案与 `feDropShadow` 兼容、过滤内部编辑属性）、安全内联本地 `<link rel="stylesheet">`（拒绝 `</style>` 突破）、`run` 模式隔离内联脚本 |
| `src/page.mjs` | HTML 隔离 `iframe` 宿主控制器：共享无脚本静态沙箱、父层 `fetch` 本地图片转 `blob:` URL（含 `&amp;` 解码匹配）、浮动原位编辑框与滚动/缩放对齐、零权重 `:where(...)` 美化样式（区分带样式与无样式页面，不破坏深色/自定义配色）、HTML 大纲（H1–H6）提取与 `<details>` 自动展开、预览缩放（`0.85`–`1.35`）、iframe 内 `Cmd/Ctrl+S` 与 `Escape` 转发 |
| `src/client.js` | Webview 前端交互控制器：消息鉴权（Panel `secret` + 排除子 frame 伪造）、默认只读预览与编辑态切换、Mermaid 按需懒加载（CSP nonce 保护）、大纲抽屉与 `scroll-spy`、划选防误触、空白点击提交、任务框 `checkTicket` 并发保护、代码一键复制、编辑快捷键、滚动位置恢复（区分程序化与用户滚动）、未确认草稿持久化与冲突只读恢复 |
| `src/editor.css` | 双主题视觉样式表：浅色与 `vscode-dark` / `high-contrast` 语义色板、跨平台锐利无虚化中英文原生字体栈、标题/重点/弱化层级、毛玻璃工具栏、大纲抽屉与宽屏右侧留白、模块化强框线滚动表格、GitHub Alerts 与 CSS 图标、代码块与 `highlight.js` 双主题配色、编辑态虚线悬停提示 |
| `src/session.mjs` | 文档编辑会话与串行队列：维护单区间版本递增、CRLF 换行保持、并发修改检测、严格失败保护 |
| `src/math.cjs` | 惰性 KaTeX 加载包装（无公式文档不初始化 KaTeX） |
| `scripts/build.mjs` | `esbuild` 构建脚本：分离打包 `client.js`、`extension.cjs`、`markdown.cjs`、`html.cjs`，复制 KaTeX 字体/CSS、`editor.css`、`mermaid.min.js`，自动生成 `dist/ThirdPartyNotices.txt`；`--test` 模式注入 `test/probe.js` 到临时测试包，生产包严格剔除 `__TEST__` |

---

## 2. 全部当前功能清单

### 2.1 视图切换、默认模式与保存安全
- **默认只读预览模式**：Markdown 与 HTML 打开时默认均进入只读 **Preview** 模式；点击顶栏 **`✎ Edit`** 进入所见即所得实时编辑。
- **双向模式记忆**：从编辑态切换至源码编辑器后，再次切回预览自动恢复 **`✎ Edit`** 模式。
- **多入口切换**：状态栏 `实时预览 / 源码` 按钮、编辑器标题栏图标、快捷键 **`Cmd/Ctrl+Shift+V`** 与 **`Ctrl+Alt+V`**（排除 Diff 编辑器与非本地文件）。
- **自动预览接管（`mdhtmleditor.autoPreview`，默认 `true`）**：侧栏链接等请求以文本编辑器打开干净本地文档时自动切回预览；手动切换至源码后保持源码态；自动跳过 `.gemini/*/brain/` 制品文档。
- **脏文档保护**：存在未保存改动切换视图时保留双标签避免宿主回滚内容；保存后自动收起切换生成的额外未固定标签。
- **无格式化保存**：预览内 **`Cmd/Ctrl+S`**（含 HTML iframe 内）等待排队写入完成后调用 `workbench.action.files.saveWithoutFormatting`，不破坏未编辑区域格式。
- **隐藏释放与草稿恢复**：隐藏标签页时释放 Webview 快照；切回自动从 IDE 文档重建静态视图并恢复滚动位置；若最后一次输入未确认写入，展示只读可复制草稿，绝不静默覆盖新版文档。
- **原生查找**：启用 `enableFindWidget: true`，支持 **`Cmd/Ctrl+F`** 页内查找。

### 2.2 本地/外部链接与跨目录图片
- **完整链接解析**（Markdown 直接点击；HTML 预览直接点击、编辑模式 **`Cmd/Ctrl+点击`**）：
  - 相对路径（含 `./`、`../`、`../../`）、绝对路径（`/abs/path`）、工作区根相对路径（`/docs/guide.md`）、尖括号空格路径（`<path with spaces.md>`）、`file://` URL（已覆写 `markdown-it` 默认 `validateLink` 放行）。
  - 行列号定位：`#L10`、`#L10-L20`、`#L10C3-L20C8`、`:10`、`:10:5`、`:10-20`（兼容 Windows 盘符，不误判文件名后缀为协议），自动以文本编辑器打开并跳过 `autoPreview` 拉回。
  - 页内与跨文件锚点：`#section`、`other.md#section`、`other.html#part`（支持脚注锚点与已打开标签直接滚动）。
  - 目录链接：调用 `revealInExplorer` 在资源管理器定位。
  - 外部链接：`http://`、`https://`、`mailto:` 交给系统默认程序打开。
  - 缺失目标：给出非阻塞警告提示，不锁定当前编辑器。
- **安全图片与样式解析**：
  - 支持本地相对/父目录/工作区图片（`.png`、`.jpg`、`.jpeg`、`.gif`、`.webp`、`.svg`、`.avif`）及 Base64 位图（PNG/JPEG/GIF/WebP/AVIF），拒绝 `data:image/svg+xml`、`data:text/html` 与远程图片。
  - HTML `srcdoc` 中父层按白名单 `fetch` 本地图片转为 `blob:` URL，并反转义 `&amp;` 精确匹配。
  - HTML 动态扩展 `localResourceRoots` 仅限通过校验的目录。
- **未信任工作区防护**：`realpath` 校验真实路径是否位于文档目录或工作区文件夹内，严格拦截符号链接逃逸与越界读写/打开。

### 2.3 Markdown 渲染、编辑与交互
- **KaTeX 数学公式**：`$…$`、`$$…$$`、`\(…\)`、`\[…\]` 与 `math` 代码围栏；支持矩阵、`aligned` 与中文文本；正确保留转义 `\$`、金额数字、行内代码与代码块原貌；局部语法错误仅标红该公式。
- **Mermaid 图表**：离线内置 `mermaid.min.js`，按需懒加载（CSP nonce 保护），自动适配亮/暗主题，语法错误降级显示错误信息与源码。
- **代码高亮与复制**：`highlight.js/lib/common` 离线高亮，顶栏显示语言名并提供一键 `Copy` 按钮。
- **GFM 任务列表**：`- [ ]` / `- [x]`（含引用块内 `> - [ ]`）精准映射到原文件方括号 3 字节区间；Edit 模式点击即写回，采用 **`checkTicket`** 双向竞态防护且异常/过期版本不锁面板；Preview 模式禁用复选框；已完成项自动淡化划线。
- **GitHub Alerts 与引用**：支持 `[!NOTE]`、`[!TIP]`、`[!IMPORTANT]`、`[!WARNING]`、`[!CAUTION]` 语义色块与 CSS `::before` 图标；引用块作为整体块编辑，不破坏 `> ` 前缀。
- **YAML Frontmatter**：文档开头 `--- ... ---` 折叠为 `.frontmatter` 卡片并可编辑，掩码时严格保持换行数，确保后续段落源码偏移精确无漂移。
- **脚注**：支持 `markdown-it-footnote`，重写引用与返回链接使用 `data-anchor` 实现 Webview 内平滑跳转。
- **安全内嵌 HTML**：支持独立与跨段落拆分的 `<details>`/`<summary>`、常见排版标签及静态内联 `<svg>`；剥离脚本、危险标签、`on*` 事件与内部编辑属性；保留未知 JSX 标签为转义纯文本；修复 HTML 块与属性内公式占位符泄漏（文本节点渲染 KaTeX、属性内还原原始 `$x$` 字面量）。
- **编辑器体验**：按块/单条公式原位编辑、划选文本防误触、点击空白区提交、`Alt+点击` 链接编辑所在块、编辑框内 **`Cmd/Ctrl+Enter`** 提交 / **`Tab`/`Shift+Tab`** 缩进 / **`Cmd/Ctrl+B/I/E`** 包裹加粗·斜体·行内代码。

### 2.4 大纲（Outline）与排版美化
- **Markdown 与静态 HTML 通用大纲**：Markdown 覆盖 H1–H6（公式转为可读标题文本，全局唯一 ASCII/CJK Slug）；静态 HTML 同步提取 H1–H6。
- **彻底修复 Webview 弹回顶部问题**：大纲项渲染为 `<button type="button" class="toc-link">`（而非 `<a href="#">`），正文内部/本地链接点击补充 `stopPropagation()`，避免 VS Code / Antigravity IDE 宿主 `handleInnerClick` 将页面强行重置至 `(0, 0)`。
- **精准定位与交互**：仅在 `<main>` 内检索锚点（防与 `#tools` / `#toc` ID 冲突）、自动展开闭合的 `<details>` 祖先、支持回退到编辑中标题、`scroll-margin-top: 64px` 避开顶部工具栏、保留大纲滚动位置、持久化展开状态、`scroll-spy` 联动高亮、宽屏（`>=1120px`）自动右侧留白、窄屏点击外部（含 HTML iframe 内）或按 `Esc` 收起。
- **清晰中英文排版**：
  - 跨平台无虚化原生字体栈：`-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Source Han Sans SC", sans-serif`（已移除会导致 macOS 中文发虚的 `antialiased`/`grayscale`/`optimizeLegibility`、负字距与合成假粗体 `750/680/650`，收敛为原生 `400`/`500`/`600`）。
  - 双主题语义色板，清晰区分标题、加粗重点与弱化/淡化辅助文字；毛玻璃吸顶工具栏右侧内置 **`A-` / `A+`** 字号调节（Markdown `13–20px`）与 HTML 缩放（`0.85–1.35`）。
  - 表格外包 `.table-wrap` 横向滚动容器（顶层及列表/引用内均严格配对闭合），强框线、全左对齐、`tabular-nums`、隔行浅底。

### 2.5 HTML 沙箱预览、原位编辑与安全执行
- **共享无脚本静态沙箱**：`Preview` 与 `✎ Edit` 共用 `sandbox="allow-same-origin"` 无脚本帧；保留内嵌 `<style>`、响应式布局与表格结构；输入框浮层不改变原页面盒模型。
- **文本与源码双编辑**：点击可见文本直接改字（混合内容只改命中节点，自动转义 `&`、`<`、`>`）；**`Alt/Option+点击`** 编辑元素局部 HTML/SVG 源码。
- **本地样式表内联**：支持安全内联本地 `<link rel="stylesheet">`，剥离 `@import` 与远程 `url(...)`，严格拒绝含 `</style>` 的样式表防止标签突破。
- **静态 SVG 扩充**：支持常见图形、箭头、渐变、滤镜（含 `feDropShadow` 大小写兼容）、遮罩与图案；点击图内文字直接改字，`Alt/Option+点击` 图形编辑 SVG 源码；严格禁止 `<script>`、`<foreignObject>`、`<use>`、`<image>`、动画、`href`、`style` 与编辑器内部 `data-*` 属性。
- **零权重美化（`:where(...)`）**：带 `<style>` 的页面仅优化字体抗锯齿/字体栈、`tabular-nums` 与锚点留白，**不覆盖任何前景色**（兼容深色/自定义配色报告）；纯无样式 HTML 自动应用完整浅色排版默认值。
- **受控内联脚本运行（`mdhtmleditor.allowScripts`，默认 `false`）**：仅在**已信任工作区**且用户手动开启配置后，于 `Preview` 显示 **`Run inline scripts`** 按钮；独立 `sandbox="allow-scripts"` 帧无同源权限、无 VS Code API 桥，禁用外链脚本、内联事件属性与表单提交。

---

## 3. 配置项与快捷键

### 设置项（`contributes.configuration`）
- `mdhtmleditor.autoPreview`（boolean，默认 `true`）：激活干净本地文本标签时自动切回预览。
- `mdhtmleditor.allowScripts`（boolean，application 作用域，默认 `false`）：允许在受信任工作区的隔离帧中手动运行 HTML 内联脚本。

### 常用快捷键
- `Cmd+Shift+V`（macOS）/ `Ctrl+Shift+V` / `Ctrl+Alt+V`：切换预览与源码。
- `Cmd+S` / `Ctrl+S`：预览中无格式化保存。
- `Cmd+F` / `Ctrl+F`：页内查找。
- `Esc`：退出编辑或收起大纲。
- Markdown 编辑框内：`Cmd/Ctrl+Enter` 提交、`Tab`/`Shift+Tab` 缩进/反缩进、`Cmd/Ctrl+B` 加粗、`Cmd/Ctrl+I` 斜体、`Cmd/Ctrl+E` 行内代码。

---

## 4. 安全与隐私边界

- 外层 Webview 使用严格 CSP：`default-src 'none'`、随机 `nonce` 脚本校验、禁止 `base-uri`/`form-action`、消息校验面板 `secret` 并拒绝子 `iframe` 伪造消息。
- 静态 HTML iframe 使用 `default-src 'none'` 与独立 `sandbox="allow-same-origin"`，脚本运行态切换为 `sandbox="allow-scripts"`（不可访问父 DOM 与 VS Code API）。
- 未信任工作区强制执行 `realpath` 边界检查，阻止符号链接逃逸和越界文件访问。
- 扩展不联网、不遥测、不上传文档内容。
- 打包说明：本源码归档中的 `package-lock.json` 已将本机内网 npm 镜像地址统一规范化为官方公网 `https://registry.npmjs.org/`，不包含任何个人路径、凭据或内部信息。

---

## 5. 构建、测试与运行方式（含 Codex 云端复现）

### 环境要求
- Node.js `24.5+` 与 npm
- Linux 无头环境跑宿主测试需 `xvfb-run` 与访问官方 VS Code 下载服务（或通过 `VSCODE_EXECUTABLE_PATH` 指定本机 IDE 可执行文件）

### 常用命令

```sh
# 1. 安装锁定依赖
npm ci

# 2. 构建生产包（输出至 dist/，含 ThirdPartyNotices.txt）
npm run build

# 3. 运行全部单元与 JSDOM 集成测试（当前共 57 项）
npm test

# 4. 运行真实 IDE 扩展宿主测试
# Linux 云端环境：
xvfb-run -a npm run test:host
# macOS 本机指定 Antigravity IDE（如终端含 ELECTRON_RUN_AS_NODE 需先 unset）：
env -u ELECTRON_RUN_AS_NODE VSCODE_EXECUTABLE_PATH="/Applications/Antigravity IDE.app/Contents/MacOS/Electron" npm run test:host

# 5. 打包 VSIX 安装包（输出 mdhtmleditor.vsix）
npm run package
```

### 安装到本地 IDE

```sh
# Antigravity IDE
"/Applications/Antigravity IDE.app/Contents/Resources/app/bin/antigravity-ide" --install-extension ./mdhtmleditor.vsix --force

# VS Code
code --install-extension ./mdhtmleditor.vsix --force
```

安装后在 IDE 中执行 **`Developer: Reload Window`** 即可生效；如需在资源管理器中默认用本扩展打开 Markdown/HTML，在 `settings.json` 中为 `*.md` / `*.html` 等配置 `"workbench.editorAssociations": { "*.md": "mdhtmleditor.preview", "*.html": "mdhtmleditor.preview" }`。

### 关键依赖与许可证
- MIT License（见 `LICENSE`）
- 主要运行时依赖：`markdown-it`、`markdown-it-footnote`、`katex`（字体许可证见 `KaTeX-Fonts-OFL.txt`）、`highlight.js`、`mermaid`、`parse5`；构建时自动汇总运行时许可证到 `dist/ThirdPartyNotices.txt`。
