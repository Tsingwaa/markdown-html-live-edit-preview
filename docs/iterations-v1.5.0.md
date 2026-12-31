# v1.5.0 开发与验证记录

本轮以 v1.4.4 为基础。参考 [Markdown All in One](https://github.com/yzhang-gh/vscode-markdown) 的列表续写、选区格式化和目录导航，以及 [Markdown Preview Enhanced](https://github.com/shd101wyy/vscode-markdown-preview-enhanced) 的公式和图表体验。沿用本扩展的原位编辑、离线渲染与工作区信任机制。

四组改动分别覆盖编辑、大纲与阅读、Markdown 渲染、链接及 HTML 兼容性。每次集成都更新版本号、构建并运行相关测试。每逢第 10 次和每组结束运行当时的全量单元测试。下表列出各次通过数，重复运行的测试会重复计数。这 100 个版本只用于开发验证，稳定发布统一使用 v1.5.0。

交叉评审后补充了复合格式选区保护、输入法组合键、嵌套数学围栏、HTML 实体解码、同名锚点和跨行选区的回归测试。宿主测试还覆盖表格宽度、文档保存与大纲跳转。

| 开发版本 | Git 提交 | 变化 | 测试范围 | 通过数 |
| --- | --- | --- | --- | ---: |
| 1.5.0-dev.1 | [0147af44](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/0147af449739a4c65041b203c1e022a6a079c39f) | 再次按粗体快捷键可取消选区加粗 | 编辑 | 1 |
| 1.5.0-dev.2 | [603fb993](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/603fb99397acd7fbcb6f3a271f302bbd92e4aaec) | 选中含加粗标记的整段文字可直接还原 | 编辑 | 2 |
| 1.5.0-dev.3 | [95d5013e](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/95d5013e47f6200b105beca92128e779835045b2) | 斜体快捷键可取消已有单层强调 | 编辑 | 3 |
| 1.5.0-dev.4 | [96019d92](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/96019d92731b7f3840d0618dd5b0cb59ac99ea27) | 行内代码快捷键支持还原为普通文本 | 编辑 | 4 |
| 1.5.0-dev.5 | [30aad714](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/30aad714fe081e797c44c6311d1abc5c9584f378) | 含反引号的代码选区自动使用更长分隔符 | 编辑 | 5 |
| 1.5.0-dev.6 | [b31cd615](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/b31cd615e5bb45b05dc9cd94266b907a2ea2875a) | 行内代码保留首尾反引号和有效空格 | 编辑 | 6 |
| 1.5.0-dev.7 | [a1549aa5](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/a1549aa5d2be631ed025bfa0c7c561214e1a27c6) | 支持快捷键切换删除线 | 编辑 | 7 |
| 1.5.0-dev.8 | [3a181f41](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/3a181f410a339c430a2bf212ec663a02c511bc81) | 链接快捷键将选区作为标题并定位到地址栏位 | 编辑 | 8 |
| 1.5.0-dev.9 | [4f737708](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/4f737708126de2b23bb088aad0d0a4b7e8664497) | 在选中文字上粘贴网址可生成 Markdown 链接 | 编辑 | 9 |
| 1.5.0-dev.10 | [db768994](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/db7689949142ef1543552522d33efce44550eaa8) | 可用数字快捷键批量设置一至六级标题 | 全量 | 69 |
| 1.5.0-dev.11 | [77e93a44](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/77e93a4406ba5a7b77a08f1c1a4ff36733ac0265) | 数字零快捷键将标题还原为普通段落 | 编辑 | 11 |
| 1.5.0-dev.12 | [58b16a2f](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/58b16a2f3b61d53486fac8bb2d7d7617df3805a5) | 支持给多行选区添加或移除引用前缀 | 编辑 | 12 |
| 1.5.0-dev.13 | [119535c9](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/119535c93062c33cd01556accc29ad482a753e7d) | 快捷键可将选中行转换为无序列表 | 编辑 | 13 |
| 1.5.0-dev.14 | [00c6556a](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/00c6556a188b8c456d2d77ce3cc9d2013f10402c) | 快捷键可给选中行生成连续编号 | 编辑 | 14 |
| 1.5.0-dev.15 | [f7641942](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/f764194250dc38885329c1cf15e93fd285abaa20) | 选中多行可批量生成或移除任务列表 | 编辑 | 15 |
| 1.5.0-dev.16 | [8703a76d](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/8703a76dd924585dd6562640ab90a77b6a306c01) | 在源码选区中批量切换任务完成状态 | 编辑 | 16 |
| 1.5.0-dev.17 | [a7bdd5be](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/a7bdd5beb63e26d1d2779874465ea4765a8ce9b6) | 无序列表按回车可延续原有项目符号 | 编辑 | 17 |
| 1.5.0-dev.18 | [369411d5](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/369411d547d643adafb994c6939a43829616a846) | 有序列表换行时延续编号和分隔符 | 编辑 | 18 |
| 1.5.0-dev.19 | [4adab6d2](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/4adab6d2d734ee65c28076e4c1bdc9123a683c1d) | 完成的任务换行时生成新的未完成项 | 编辑 | 19 |
| 1.5.0-dev.20 | [f1de988a](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/f1de988a3c00728e02c23ab04b7b0dbc0eb869f4) | 空列表项按回车即可退出列表 | 全量 | 79 |
| 1.5.0-dev.21 | [5e5d171e](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/5e5d171e164ebb285f9027e691a3c4e0a6de0009) | 引用段落支持换行续写和逐层退出 | 编辑 | 21 |
| 1.5.0-dev.22 | [895fb21b](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/895fb21b7fc6157f082a0cc3f14fc4cf7618b237) | 引用内的列表换行可保留引用和列表层级 | 编辑 | 22 |
| 1.5.0-dev.23 | [16965ee1](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/16965ee12c8bb7ad9ee2e00985f03e6b1c59928d) | 多行缩进准确处理行首端点和空白首行 | 编辑 | 23 |
| 1.5.0-dev.24 | [adbaeadf](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/adbaeadf8c38daed29d9d3b3ab18a3af7886b0a1) | 反向选择文本后格式化可保留选择方向 | 编辑 | 24 |
| 1.5.0-dev.25 | [96ecfa46](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/96ecfa464a4889154654fec9ce62da7f437c41f1) | Shift Enter 可插入 Markdown 硬换行 | 全量 | 86 |
| 1.5.0-dev.26 | [4a6d2da8](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/4a6d2da8fb193ae8c22214144e44e3faea08b33a) | 让大纲状态可被辅助技术识别 | 阅读 | 1 |
| 1.5.0-dev.27 | [12ea17b8](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/12ea17b803f4a1f4bf40e4bf4d40d459e29d575d) | 支持筛选大纲标题并保留筛选条件 | 阅读 | 2 |
| 1.5.0-dev.28 | [9963cf57](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/9963cf5751ae48e8d1dc1d3c853097905e6519c3) | 关闭大纲后恢复键盘焦点 | 阅读 | 3 |
| 1.5.0-dev.29 | [78cc2687](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/78cc2687f614b69effd97e1efe6e01ab9e7e31ac) | 支持键盘清除和进入大纲搜索结果 | 阅读 | 4 |
| 1.5.0-dev.30 | [3d6ab9e6](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/3d6ab9e64730dbd1474544684703f59261299ba9) | 准确反馈代码复制成功或失败 | 全量 | 91 |
| 1.5.0-dev.31 | [d7ccb5de](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/d7ccb5de7e0430de47d2add200226a5f1296905f) | 支持方向键浏览大纲标题 | 阅读 | 6 |
| 1.5.0-dev.32 | [284f1ce2](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/284f1ce2aa4f4cea3878a38159f7f252f55965e1) | 为文字大小按钮提供明确名称 | 阅读 | 7 |
| 1.5.0-dev.33 | [c41ca81e](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/c41ca81e99c522db747c5b1da37be17569fb6892) | 向辅助技术公布大纲筛选结果 | 阅读 | 8 |
| 1.5.0-dev.34 | [b38f96be](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/b38f96bed3511384a66722eaf3e047d0a7b89abc) | 让大纲搜索匹配等价 Unicode 文本 | 阅读 | 9 |
| 1.5.0-dev.35 | [a68fa5e6](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/a68fa5e657ae1cbe94601475f363fd5678656e4c) | 刷新预览时保留大纲标题焦点 | 阅读 | 10 |
| 1.5.0-dev.36 | [f2768c1e](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/f2768c1e1bb91f96909465617254a28444d031e7) | 刷新时保留大纲搜索的文本选区 | 阅读 | 11 |
| 1.5.0-dev.37 | [bbccff78](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/bbccff78f250d6283b6d68574c19b8cb1c218c51) | 避免大纲搜索干扰输入法选词 | 阅读 | 12 |
| 1.5.0-dev.38 | [2e517586](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/2e517586ba4bd36ec22386dd2dfae031c5391327) | 突出显示大纲键盘焦点 | 阅读 | 12 |
| 1.5.0-dev.39 | [da3bf922](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/da3bf9229b81d3b4f5773bedb9c3d78158a5aaf3) | 遵循减少动态效果的系统设置 | 阅读 | 12 |
| 1.5.0-dev.40 | [82d20fca](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/82d20fca9f897f48a08eccfc3cb18bd67657b1e3) | 标题消失时将大纲焦点移回搜索 | 全量 | 99 |
| 1.5.0-dev.41 | [20939f25](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/20939f2584df5814cba8e3b74a653fe7e33181c8) | 按回车跳转到首个大纲搜索结果 | 阅读 | 14 |
| 1.5.0-dev.42 | [1fc2fbc0](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/1fc2fbc02cad446edab5321746d4f5de0db1d6c9) | 复制过程中显示状态并忽略过期结果 | 阅读 | 15 |
| 1.5.0-dev.43 | [f411fdb9](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/f411fdb94a7903102a4429132f3c114b58fa399d) | 在高对比度模式标明当前大纲标题 | 阅读 | 15 |
| 1.5.0-dev.44 | [d1e82247](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/d1e822473dbd22417751b809616bb7515141cf9b) | 完整换行显示较长的大纲标题 | 阅读 | 15 |
| 1.5.0-dev.45 | [dab3b6bf](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/dab3b6bf14a117c01fc5051b2bdd72cdef4a0bce) | 键盘操作大纲时避免自动滚动抢焦点 | 阅读 | 16 |
| 1.5.0-dev.46 | [69f29923](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/69f299235fc45e8acda553870d44d12935c925fc) | 从首个大纲结果向上返回搜索框 | 阅读 | 17 |
| 1.5.0-dev.47 | [6e7ad640](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/6e7ad640ccee3973abf1a664997c184824ca75fd) | 将大纲标识为导航区域 | 阅读 | 18 |
| 1.5.0-dev.48 | [a3982262](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/a3982262fb041334c8781c8468ef740f65a46488) | 让读屏器读出代码复制结果 | 阅读 | 19 |
| 1.5.0-dev.49 | [63817525](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/63817525640999878162b9cfdc2619dc34e2336f) | 保留大纲中的系统组合快捷键 | 阅读 | 20 |
| 1.5.0-dev.50 | [c27deba1](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/c27deba108f29c017f64f893d647b2033a23bbdf) | 大纲消失时保留可用的键盘焦点 | 全量 | 107 |
| 1.5.0-dev.51 | [4a0b9e0e](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/4a0b9e0e5990755572bf0b7f89732f2175a03109) | 图片替代文字纳入 Markdown 大纲和标题锚点 | 渲染 | 17 |
| 1.5.0-dev.52 | [263cc094](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/263cc0947d8e72bea52ae220225b03a48215abe4) | 多行 Markdown 标题在大纲中保留词间空格 | 渲染 | 18 |
| 1.5.0-dev.53 | [4167f452](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/4167f45230fdfed278f487c3bd14bae5eb95aa81) | 修正仅使用 CR 换行的 Markdown 源码定位 | 渲染 | 19 |
| 1.5.0-dev.54 | [5dd95715](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/5dd95715ea35ce4b9c035187ec7a1e5f2570a23e) | 识别空 YAML 前置元数据并保留后续段落位置 | 渲染 | 20 |
| 1.5.0-dev.55 | [e536dad8](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/e536dad89dbb3a87b82af9c581be74f47d47e38f) | 转义和实体形式的提示标记保留为普通引文 | 渲染 | 21 |
| 1.5.0-dev.56 | [8522bc81](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/8522bc813835a56f54bd90eb8d73fec7ab3dc2e5) | 嵌套引用显示 GitHub 提示框并保留外层编辑区间 | 渲染 | 22 |
| 1.5.0-dev.57 | [cbdb20ff](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/cbdb20ffb712609bdc27077d3a6eda75e791cb8a) | 未闭合的元数据分隔线按正文处理并避免重复回溯 | 渲染 | 23 |
| 1.5.0-dev.58 | [0fa8ce55](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/0fa8ce55effcf419faf016f75bcfa51189e225a9) | 任务标记后的续行描述可以正常切换勾选状态 | 渲染 | 24 |
| 1.5.0-dev.59 | [ebfd320f](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/ebfd320f6be47833f1b91101e694be5ed33b7cc5) | 用任务描述为预览中的复选框提供无障碍名称 | 渲染 | 25 |
| 1.5.0-dev.60 | [98923466](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/989234667fc886baefb347e3b266d91dd3215883) | 缩进代码块支持复制并保持嵌套编辑边界 | 全量 | 117 |
| 1.5.0-dev.61 | [c04049da](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/c04049da2ed979a8746e02f8c0e17a521139c117) | Pandoc 围栏语言属性可用于代码高亮 | 渲染 | 27 |
| 1.5.0-dev.62 | [40583ff7](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/40583ff775d7c631f30e28056a31213b0c323ed1) | 数学与 Mermaid 围栏兼容附加语言说明 | 渲染 | 28 |
| 1.5.0-dev.63 | [bc3a9649](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/bc3a96491f53fa6bd750fda4de8ba369f15bb496) | Dockerfile 代码围栏使用内置语法高亮 | 渲染 | 29 |
| 1.5.0-dev.64 | [cd2dd89f](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/cd2dd89f11245b9cf9b93bad8cb2b4f6a5127fdf) | R Markdown 和 Quarto 代码块按声明语言高亮 | 渲染 | 30 |
| 1.5.0-dev.65 | [25b3c783](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/25b3c783424c1ee466e569d40c1b34142c0eac02) | 脚注标明无障碍编号并区分多处引用的返回链接 | 渲染 | 31 |
| 1.5.0-dev.66 | [ab7f6a66](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/ab7f6a6642342330fdbfff17491b562a55221bdc) | Markdown 链接和图片的地址与标题保留美元符号文本 | 渲染 | 32 |
| 1.5.0-dev.67 | [6ad8c9a9](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/6ad8c9a93fb7d005918d53f4cb60db04eafb664f) | 内嵌 HTML 的链接和图片解析使用真实地址 | 渲染 | 33 |
| 1.5.0-dev.68 | [20ade1ae](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/20ade1ae2399ea3fb395da96d550836749a2d71f) | Markdown 图片替代文字保留公式源码以供朗读 | 渲染 | 34 |
| 1.5.0-dev.69 | [d08da128](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/d08da128d634cfe330a6fa80fbdcc9d445476209) | 只有等长反引号才屏蔽代码跨度中的公式 | 渲染 | 35 |
| 1.5.0-dev.70 | [0e5e34f6](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/0e5e34f698c82338fbbb2ee7130c6010aa1e0d06) | HTML 代码和预格式块保留美元符号源码 | 全量 | 127 |
| 1.5.0-dev.71 | [94cf1a76](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/94cf1a76598999a5586c89b92706e729f6ebd8b6) | 内嵌 HTML 属性按浏览器规则解码实体并处理重复值 | 渲染 | 37 |
| 1.5.0-dev.72 | [de4dbb24](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/de4dbb2451ebf70300fed439e565e974231fcc20) | 拆分 HTML 容器只解析一次链接和图片 | 渲染 | 38 |
| 1.5.0-dev.73 | [00f84093](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/00f84093cedcde93ce9b7538396ad20bdfe229f8) | 标题锚点避让实际生成的脚注和返回链接标识 | 渲染 | 39 |
| 1.5.0-dev.74 | [7cb2ffd4](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/7cb2ffd4b4811dfec72f7578dafe10b003c981a6) | 自动链接按原样显示含美元符号的地址 | 渲染 | 40 |
| 1.5.0-dev.75 | [e17a0657](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/e17a06575f1dba93fba6c0d50f38110e35b996b5) | Markdown 分隔线可点击编辑且嵌套区间保持单一 | 全量 | 132 |
| 1.5.0-dev.76 | [556ba760](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/556ba7607371927fdf06085249629e2241d65679) | 工作区内以双点开头的合法目录可正常打开 | 链接与兼容性 | 12 |
| 1.5.0-dev.77 | [b51fa6a0](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/b51fa6a00d4ffa6a5bb79b9e3697e145cfb4b520) | 阻止链接将网络共享地址当作本地文档读取 | 链接与兼容性 | 13 |
| 1.5.0-dev.78 | [d0c20afe](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/d0c20afeb5315adc091ebcb0e8b7a2b0bbc2005b) | 拒绝格式错误或携带账号密码的网页链接 | 链接与兼容性 | 14 |
| 1.5.0-dev.79 | [150257e4](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/150257e4817ef44be2c079a4dca5f8cf83ec57af) | 行号链接仅允许文件路径，避免误读未知协议 | 链接与兼容性 | 15 |
| 1.5.0-dev.80 | [ef2a5317](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/ef2a531718057ab447f2ec2097c6158f5ffa5653) | 兼容 GitLab 风格的紧凑行号区间 | 全量 | 137 |
| 1.5.0-dev.81 | [3c1e7154](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/3c1e71542e0854f5b90313f5fb87473aa4253dfb) | 支持冒号行列范围精确选中跨行片段 | 链接与兼容性 | 17 |
| 1.5.0-dev.82 | [a928b046](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/a928b046d4de0c12162bdadf28319f26d98f12e2) | 无效行列号保留原锚点和文件名，避免误跳第一列 | 链接与兼容性 | 18 |
| 1.5.0-dev.83 | [e2cd47ad](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/e2cd47ad45507ffc5e0f795589e544374cefe602) | 支持本地 BMP 和 ICO 图片预览并保持远程图片限制 | 链接与兼容性 | 19 |
| 1.5.0-dev.84 | [68276912](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/68276912fe49d8c0eee213e8e86863e728afcb12) | 拒绝损坏的编辑区间，避免错误替换文档内容 | 链接与兼容性 | 20 |
| 1.5.0-dev.85 | [f958511c](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/f958511cef062e81850369ec5f035842caee2a16) | 拒绝在 UTF-16 字符中间截断的编辑请求 | 链接与兼容性 | 21 |
| 1.5.0-dev.86 | [bb7b0a54](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/bb7b0a54a95da0b80bedcf678fb5e95f00a38f35) | 内联样式表识别多值 rel 和大小写 | 链接与兼容性 | 22 |
| 1.5.0-dev.87 | [9fee04df](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/9fee04df16029762774cd811df659848a6b45b2d) | 忽略被禁用的本地样式表，保留媒体条件 | 链接与兼容性 | 23 |
| 1.5.0-dev.88 | [97875c04](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/97875c04498068cd070b21acb25d56c4c7f33300) | 静态页面支持旧式命名锚点定位 | 链接与兼容性 | 24 |
| 1.5.0-dev.89 | [cfdfffa9](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/cfdfffa95b7f2c1ec268b7c652e4e350f7dd8664) | 保留进度条、仪表和数字控件的值域 | 链接与兼容性 | 25 |
| 1.5.0-dev.90 | [67e23961](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/67e23961581ae6512ba0c8871bdf22ae9fac42a3) | 保留复杂表格的行列标题关联和缩写 | 全量 | 147 |
| 1.5.0-dev.91 | [f95028c2](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/f95028c270215092a4697804bb5db3eaf7b76d9f) | 保留折叠分组和选项标签的浏览器语义 | 链接与兼容性 | 27 |
| 1.5.0-dev.92 | [8d74a880](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/8d74a880054f9a89026e50648ccf285689142d0f) | 静态预览保留时间和修订记录的日期信息 | 链接与兼容性 | 28 |
| 1.5.0-dev.93 | [7156ff88](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/7156ff884e164d5ff7584097c0a080658a145041) | 保留 SVG 路径长度和非零填充裁剪规则 | 链接与兼容性 | 29 |
| 1.5.0-dev.94 | [b266c651](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/b266c651e5675ded15529c2704d5516edf6187c8) | SVG 文字支持基线定位和按指定长度调整字距 | 链接与兼容性 | 30 |
| 1.5.0-dev.95 | [b2a0fa01](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/b2a0fa01025786476d0313aa4db840e9af5b4ef9) | SVG 支持静态颜色矩阵和透明度合成 | 链接与兼容性 | 31 |
| 1.5.0-dev.96 | [55fb2d86](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/55fb2d861ff1af03b08bbe8538bc65093f33a957) | SVG 模糊阴影支持局部泛光和混合图层 | 链接与兼容性 | 32 |
| 1.5.0-dev.97 | [ee10efff](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/ee10efff6ac9fd87a8a86097ea6a2f8c0c1cf022) | 支持带引号的本地 SVG 颜料和裁剪引用 | 链接与兼容性 | 33 |
| 1.5.0-dev.98 | [8f28c0f5](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/8f28c0f59c68a98d61bca06cca3fbcbde2a2801c) | 还原 SVG 曲线、图案和遮罩的坐标参照系 | 链接与兼容性 | 34 |
| 1.5.0-dev.99 | [aef2444d](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/aef2444d17fb4a3a9b2821fe74d7ab7201da52e9) | 支持纯静态 SVG 描边扩张与收缩效果 | 链接与兼容性 | 35 |
| 1.5.0-dev.100 | [8ba160d4](https://github.com/Tsingwaa/markdown-html-live-edit-preview/commit/8ba160d4ce4f1c2911bb719b687e928b85789893) | 拒绝已关闭文档的迟到确认 | 全量 | 157 |
