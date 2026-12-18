# Changelog

## 1.3.2

- Keep embedded HTML styles, table layout and scroll positions while switching between preview and editing.
- Edit mapped text directly, with automatic HTML escaping and Alt/Option-click for local source.
- Separate the script-free editing frame from optional inline script execution and exclude the Webview test harness from production builds.

## 1.3.1

- Introduce offline Markdown and HTML custom text editors with per-block and per-equation editing.
- Apply edits to versioned source ranges and preserve document line endings.
- Bundle KaTeX, Markdown and HTML parsers, fonts and license notices.
- Isolate optional inline HTML scripts in trusted workspaces.
