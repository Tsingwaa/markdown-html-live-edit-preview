import { editingSession } from "../src/session.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { isWithin, resolveLink, resolveLocalImage, parseLineSpec, replace } from "../src/core.mjs";
import { html } from "../src/html.mjs";

const ctx = { docDir: "/ws/docs", workspaceRoots: ["/ws"] };
const link = (href) => resolveLink(href, ctx);
const render = (source, stylesheet) =>
  html(source, () => 0, () => undefined, () => 1, "preview", "", {}, stylesheet);

test("工作区内以双点开头的合法目录可正常打开", () => {
  assert.ok(isWithin("/ws/..draft/guide.md", "/ws"));
  assert.equal(isWithin("/ws/../outside", "/ws"), false);
  assert.equal(isWithin("/", "/ws"), false);
});

test("阻止链接将网络共享地址当作本地文档读取", () => {
  for (const url of [String.raw`\\host\share\doc.md`, "%2f%2fhost/a", "/%5chost/a", "file:////host/path"])
    assert.equal(link(url), undefined);
  assert.equal(link("file:///tmp/doc.md").kind, "local");
});

test("拒绝格式错误或携带账号密码的网页链接", () => {
  assert.equal(link("https://"), undefined);
  assert.equal(link("https://user:pass@example.org/"), undefined);
  assert.equal(link("https://example.org/中文").kind, "external");
});

test("行号链接仅允许文件路径，避免误读未知协议", () => {
  assert.equal(link("custom://host/doc:12"), undefined);
  assert.equal(link("custom:thing:8"), undefined);
  assert.equal(link("main.ts:12?view=1").line.startLine, 12);
});

test("兼容 GitLab 风格的紧凑行号区间", () => {
  assert.deepEqual(link("src/app.ts#L4-12").line, {
    startLine: 4, startCol: 1, endLine: 12, endCol: undefined,
  });
  assert.equal(link("a.md#L4-notes").fragment, "L4-notes");
});

test("支持冒号行列范围精确选中跨行片段", () => {
  assert.deepEqual(link("main.ts:2:3-7:9").line, {
    startLine: 2, startCol: 3, endLine: 7, endCol: 9,
  });
  assert.equal(parseLineSpec("C:/src/file.ts:8:2-9:5").path, "C:/src/file.ts");
});

test("无效行列号保留原锚点和文件名，避免误跳第一列", () => {
  for (const frag of ["L8C0", "L10-L0", "L8C99999999999999999999"])
    assert.equal(parseLineSpec("a", frag).fragment, frag);
  assert.equal(parseLineSpec("a:8:0").path, "a:8:0");
});

test("支持本地 BMP 和 ICO 图片预览并保持远程图片限制", () => {
  for (const name of ["photo.BMP", "favicon.ico?rev=2"])
    assert.equal(resolveLocalImage(name, ctx).kind, "local");
  assert.equal(resolveLocalImage("https://example.org/x.ico", ctx), undefined);
});

test("拒绝损坏的编辑区间，避免错误替换文档内容", () => {
  for (const range of [null, [], [NaN, 1], [0, 1.5], ["0", 1]])
    assert.equal(replace("abc", 2, [range], { version: 2, id: 0, value: "q" }, "\n"), undefined);
});

test("拒绝在 UTF-16 字符中间截断的编辑请求", () => {
  const edit = (start, end) => replace("a😀b", 1, [[start, end]], {version: 1, id: 0, value: "x"}, "\n");
  assert.equal(edit(2,3), undefined);
  assert.equal(edit(1,2), undefined);
  assert.equal(edit(1,3).text, "x");
});

test("内联样式表识别多值 rel 和大小写", () => {
  assert.match(render('<link rel="STYLESHEET  custom" href="s.css">', () => "p{color:red}"), /p\{color:red\}/);
  assert.doesNotMatch(render('<link rel="alternate stylesheet" href="s.css">', () => "alternate-css"), /alternate-css/);
});

test("忽略被禁用的本地样式表，保留媒体条件", () => {
  const page = render('<link rel="stylesheet" href="off.css" disabled><link rel="stylesheet" media="print" href="p.css">', (url) => "/*" + url + "*/");
  assert.doesNotMatch(page, /off.css/);
  assert.match(page, /<style media="print">.*p.css/);
});

test("静态页面支持旧式命名锚点定位", () => {
  const page = render('<a name="A B"></a><a href="#A%20B">go</a>');
  assert.match(page, /name="A B"/);
  assert.match(page, /data-mdhtml-anchor="A%20B"/);
});

test("保留进度条、仪表和数字控件的值域", () => {
  const page = render('<progress max="250" value="125"></progress><meter min="10" low="20" high="70" optimum="75" max="80"></meter>');
  assert.match(page, /max="250" value="125"/);
  assert.match(page, /low="20" high="70" optimum="75"/);
});

test("保留复杂表格的行列标题关联和缩写", () => {
  const page = render('<table><tr><th id="c" abbr="Qty">Quantity</th><td headers="c">2</td></tr></table>');
  assert.match(page, /headers="c"/);
  assert.match(page, /abbr="Qty"/);
});

test("保留折叠分组和选项标签的浏览器语义", () => {
  const page = render('<details name="group"></details><select><optgroup label="City"><option label="Beijing">BJ</option></optgroup></select>');
  assert.match(page, /name="group"/);
  assert.match(page, /label="City"/);
  assert.match(page, /label="Beijing"/);
});

test("静态预览保留时间和修订记录的日期信息", () => {
  assert.match(render('<time datetime="2026-03-08">今天</time>'), /datetime="2026-03-08"/);
  assert.doesNotMatch(render('<del cite="http://example.com" datetime="2026">x</del>'), /cite=/);
});

test("保留 SVG 路径长度和非零填充裁剪规则", () => {
  const page = render('<svg><path stroke-dashoffset="4" pathLength="100" clip-rule="evenodd" d="M0 0H10"/></svg>');
  for (const attr of ["pathlength", "clip-rule"]) assert.ok(page.toLowerCase().includes(attr));
});

test("SVG 文字支持基线定位和按路径长度调整字距", () => {
  const page = render('<svg><text textLength="20" lengthAdjust="spacing" baseline-shift="sub" rotate="10">图</text></svg>');
  for (const attr of ["textLength", "lengthAdjust", "baseline-shift", "rotate"]) assert.ok(page.includes(attr));
});

test("SVG 支持静态颜色矩阵和透明度合成", () => {
  const page = render('<svg><filter id="f"><feColorMatrix type="saturate" values="0.5"/><feComposite operator="in" in="a" in2="b" href="bad"/></filter></svg>');
  assert.match(page, /feColorMatrix type="saturate" values="0.5"/);
  assert.match(page, /feComposite operator="in"/);
  assert.doesNotMatch(page, /href|bad/);
});

test("SVG 模糊阴影支持局部泛光和混合图层", () => {
  const page = render('<svg><filter id="fx"><feFlood flood-opacity=".5" flood-color="red"/><feBlend mode="multiply" in="a" in2="b"/></filter></svg>');
  assert.match(page, /feFlood flood-opacity=".5"/);
  assert.match(page, /feBlend mode="multiply"/);
});

test("支持带引号的本地 SVG 颜料和裁剪引用", () => {
  const page = render(`<svg><path fill="url( '#a' )" filter="url('https://example.com/#bad')"/></svg>`);
  assert.match(page, /#a/);
  assert.doesNotMatch(page, /example.com/);
});

test("还原 SVG 曲线、图案和遮罩的坐标参照系", () => {
  const page = render('<svg><mask maskContentUnits="objectBoundingBox"/><pattern patternContentUnits="userSpaceOnUse"/><filter primitiveUnits="objectBoundingBox"/></svg>');
  for (const key of ["maskContentUnits", "patternContentUnits", "primitiveUnits"]) assert.ok(page.includes(key));
});

test("支持纯静态 SVG 描边扩张与收缩效果", () => {
  const page = render('<svg><filter><feMorphology operator="dilate" radius="2" onload="bad()"/></filter></svg>');
  assert.match(page, /feMorphology operator="dilate" radius="2"/);
  assert.doesNotMatch(page, /onload|bad/);
});

test("保护只读编辑会话，拒绝已关闭文档的迟到确认", async () => {
  const doc = {version: 1, isClosed: false, getText: () => "new", eol: "\n"};
  const session = editingSession("old", 1, [[0,3]]);
  const ok = await session.apply({id:0, version:1, value:"new"}, doc, () => {
    doc.version++; doc.isClosed = true; return true;
  });
  assert.equal(ok, false);
});
