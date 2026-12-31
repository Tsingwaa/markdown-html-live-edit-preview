# Changelog

## 1.5.0

- Continue lists, tasks and quotes on Enter. Add selection-aware formatting, link pasting and block shortcuts.
- Search the outline in Markdown and HTML, navigate by keyboard and preserve focus through refreshes.
- Improve rendering of fenced languages, formulas, alerts, footnotes and image labels. Fix overlapping edit ranges in nested math fences.
- Select complete line ranges in source links. Improve named anchors, HTML controls and static SVG rendering.
- Reject invalid edit offsets and network share links. Respect input method composition in outline controls.

## 1.4.4

- Update parse5 and build dependencies to address dependency audit findings.

- Keep short cells on one line in Markdown and plain HTML tables. Wrap long text and scroll wide tables horizontally.
- Check both the tab and the document for unsaved changes before automatically switching to preview.
- Enable the source toggle and preview save shortcuts for remote files in the web IDE.
- Keep HTML preview dimensions stable while switching modes.
- Fix Mermaid diagrams being rendered twice on first load in browser Webviews.

## 1.4.3

- Open both Markdown and HTML in read-only **Preview** mode by default. Click **✎ Edit** in the top toolbar to enter live inline editing; returning from Source restores Edit mode for both formats.
- Scope text-edit cursor styling strictly to Edit mode (`body.mode-edit [data-edit]`).

## 1.4.2

- Fix Outline and in-page anchor jumps snapping back to top in VS Code / Antigravity IDE webviews (where host `handleInnerClick` scrolls `<a href="#">` clicks to `0,0` even after `preventDefault()`). Render Outline entries as `<button class="toc-link">`, call `stopPropagation()` on internal/local links, and use immediate `scrollIntoView({ block: "start" })`.
- Fix blurry/washed-out CJK font rendering by removing `-webkit-font-smoothing: antialiased` / `-moz-osx-font-smoothing: grayscale` / `text-rendering: optimizeLegibility` and negative heading `letter-spacing`, switching to a crisp native cross-platform CJK+Latin font stack, and replacing non-standard synthetic weights (`750`, `680`, `650`) with native weights (`400`/`500`/`600`).
- Add regression tests simulating VS Code's `window` `<a href="#">` reset handler and verifying real scroll position (`scrollY > 100`) on a tall document in Antigravity IDE.

## 1.4.1

- Fix Outline (TOC) click-to-jump collisions with host `#tools`/`#toc` elements by scoping anchor resolution inside `<main>`, auto-expanding collapsed `<details>` ancestors, falling back to the currently edited heading, and adding `scroll-margin-top` so headings clear the sticky toolbar.
- Upgrade Outline drawer with header, heading count badge, close button, normalized relative indentation, persisted open state, scroll-spy active highlighting, narrow-screen outside-click dismissal (including inside HTML iframes), readable math text in headings, and static HTML Outline support (H1–H6).
- Systematically refine Markdown visual design with dual-theme semantic tokens, crisp CJK + Latin typography, stronger heading/emphasis hierarchy, muted secondary elements, frosted toolbar, scrollable modular tables (including inside lists and blockquotes), GitHub Alert icons, task completion styling, subtle edit hover cues, and `A-` / `A+` reading font size controls.
- Polish HTML rendering via zero-specificity `:where(...)` typography (preserving dark/custom author colors untouched), full publication defaults for unstyled HTML documents, and `A-` / `A+` preview zoom.

## 1.4.0

- Support local relative, parent (`../`), absolute, workspace-root, `file://`, line/column (`#L10-L20`, `:10:5`), anchor (`#heading`), and external (`http(s)`/`mailto:`) links in Markdown and static HTML. Keep broken links non-blocking with a warning message, and open `#L`/`:line` targets directly in the text editor without redirecting back to preview.
- Render local images across parent and workspace directories (plus base64 bitmaps) and inline safe local `<link rel="stylesheet">` CSS in HTML. Enforce symlink-aware `realpath` boundaries in untrusted workspaces and reject stylesheets containing `</style>`.
- Add offline Mermaid diagrams (lazy-loaded with CSP nonce), `highlight.js` code syntax highlighting with copy buttons, interactive GFM task list checkboxes (including inside blockquotes), GitHub alerts (`[!NOTE]`/`[!TIP]`/`[!IMPORTANT]`/`[!WARNING]`/`[!CAUTION]`), collapsible YAML frontmatter preserving line offsets, footnotes with internal anchors, and safe embedded HTML (`<details>`/`<summary>`, static `<svg>` with filters/patterns, JSX escaped as literal text).
- Add Markdown Preview/Edit toggle, Outline (TOC) drawer, native Find widget (`Cmd/Ctrl+F`), selection guard, Markdown scroll restoration, Alt+click to edit linked blocks, click-outside-to-commit, textarea shortcuts (`Cmd/Ctrl+Enter`, `Tab`/`Shift+Tab`, `Cmd/Ctrl+B/I/E`), and iframe `Cmd/Ctrl+S` / `Escape` forwarding.
- Harden SVG/HTML sanitization against internal editor attribute forging, `</style>` breakout, and math placeholder leakage inside embedded HTML blocks; avoid locking the editor on stale/failed task checkbox toggles and disable checkboxes in Preview mode.

## 1.3.3

- Restore the toolbar and shortcuts in file source editors. Add a status bar switch and remember HTML editing mode across source switches.
- Preserve unsaved changes when switching views. Verify Explorer and sidebar opening paths in the extension host.
- Render static inline SVG diagrams, editable labels, local images and embedded bitmaps in HTML with page scripts disabled.

## 1.3.2

- Save the active preview without format-on-save after pending edits finish. Leave other tabs and source editor settings alone.
- Release hidden Webviews, recover unconfirmed input and load parsers and math assets on demand.

- Keep embedded HTML styles, table layout and scroll positions while switching between preview and editing.
- Edit mapped text directly, with automatic HTML escaping and Alt/Option-click for local source.
- Separate the script-free editing frame from optional inline script execution and exclude the Webview test harness from production builds.

## 1.3.1

- Introduce offline Markdown and HTML custom text editors with per-block and per-equation editing.
- Apply edits to versioned source ranges and preserve document line endings.
- Bundle KaTeX, Markdown and HTML parsers, fonts and license notices.
- Isolate optional inline HTML scripts in trusted workspaces.
