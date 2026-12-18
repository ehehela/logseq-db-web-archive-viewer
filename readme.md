# Logseq DB Web Archive Viewer

在 Logseq DB 桌面版中阅读和标注原生 HTML 与 MHTML 附件。已在 Windows 上的 Logseq DB 2.0.4 验证。

插件清单声明了 `supportsDB: true` 和 `supportsDBOnly: true`。运行时入口还会先检查当前是否为 DB 图谱；MD 图谱直接返回，不挂载 React 界面、不注入布局，也不注册附件监听、主题回调或迁移任务。

本插件面向 Logseq 数据库版图谱，不支持文件版（Markdown）Logseq，也不读取原插件的批注数据。

## 安装

1. 使用 Node.js 24 LTS 和 pnpm 11.25.0，运行 `pnpm install --frozen-lockfile` 和 `pnpm build`。
2. 在 Logseq 的插件管理器选择「加载未打包的插件」，指向包含 `package.json` 的项目目录。

## 使用

1. 在 Logseq 内置的 `#Asset` 标签页选择「新建」，添加 `.mhtml` 或 `.html` 文件。
2. 直接点击附件文件名或正文中的附件引用，在 Logseq 内打开网页预览。一个块引用多份归档时，点击要打开的那一项。
3. 打开预览工具栏里的 **Highlight mode**，选中文字后设置颜色或下划线；应用后选区被消费成已保存高亮，浮动菜单自动收起。资产下的 **Web Archive Annotation** 块保存摘录和选区信息。
4. 已保存的高亮无需开启 **Highlight mode**，重新打开归档后直接点击高亮区域即可修改颜色、下划线或删除。点击正文其他位置、工具栏或 Logseq 笔记区域，或者取消文字选区后，浮动菜单会自动收起；拖动选择高亮文字仍可用于复制。
5. 在笔记中引用批注块，单击该引用即可打开原件并跳到对应选区。
6. 在 **Reading theme** 里切换浅色、暖色或暗色。预览器会记住上次选择。
7. 网页阅读区右侧的滚动条沿用当前 Logseq 主题的滑块、轨道、悬停颜色和宽度配置；切换 Logseq 外观后同步更新。
8. 预览工具栏里的 **Show asset and annotations** 会在保持阅读器打开的同时，将右侧笔记区切换到该资产的批注页面。
9. 互斥只针对共用主窗口左侧位置的内置停靠阅读器：内置 PDF 打开时会收起停靠的网页阅读器，打开停靠的网页阅读器时会关闭内置 PDF。任一方在独立窗口时，另一方仍可在主窗口打开。
10. 预览工具栏里的 **Open in external window** 会把阅读器移到唯一的独立 Logseq 原生窗口，同时让主窗口恢复布局。独立 HTML 阅读器存在期间，再点击其他 HTML 或 MHTML 会在同一窗口内切换归档，不会新建第二个独立窗口，也不会改为停靠打开。
11. 在独立窗口点击 **Open in app window** 会关闭独立窗口并把当前归档恢复到左侧停靠；若此时主窗口有内置 PDF，恢复停靠前会先关闭它。独立窗口里可继续切换阅读主题、做批注和查看资产批注页；用窗口关闭按钮或工具栏 **Close archive** 结束阅读不会恢复停靠窗口。

附件由 Logseq 原生资产功能管理。此版本面向 DB 图谱的原生附件和新建批注。

`archive-highlight` 是插件私有的隐藏属性，只保存单条高亮的颜色、下划线和选区定位 JSON。它使用 Logseq 允许 API 写入的内部标量类型 `string`（不是界面中的节点型 Text），因此不会为 JSON 创建额外节点，也不会把选区上下文解析为引用；`archive-source` 使用原生 `node` 属性引用所属资产，同样设置为默认隐藏。隐藏只影响默认块属性展示，不改变属性值存储、查询和批注读取。

插件在图谱中创建的完整标识由插件 ID 隔离：`plugin.class.logseq-db-web-archive-viewer/WebArchiveAnnotation`、`plugin.property.logseq-db-web-archive-viewer/archive-source` 和 `plugin.property.logseq-db-web-archive-viewer/archive-highlight`。用户自己创建的同名属性或标签是不同对象，不会被插件覆盖；首次保存批注时如果这些插件对象已经存在，则会复用。批注块可以按 Logseq 原生方式引用、查询、加评论或子块，但请勿删除插件标签或修改其属性类型和基数；手写复用时必须同时满足批注标签、资产来源和合法的 `version: 1` 选区 JSON，否则阅读器会忽略该记录或报告引用不是有效批注。

数据迁移按插件版本执行：每个图谱在自己的插件沙箱存储 `migrations.json` 中记录上次完成迁移的插件版本。插件启动或切换图谱时读取该记录；只有图谱已有插件数据、且其版本早于当前插件（或旧图谱没有记录）时，才运行待处理的迁移并写回当前版本。同一版本后续启动和新批注都不会重复执行 schema 更新；全新图谱在首次创建批注时直接写入当前定义和版本记录。

Logseq 目前只对真正的内置属性锁定显示名称编辑；插件属性没有只读或禁止重命名的 schema 选项。用户在界面中修改这两个属性的显示名称不会改变其 `db/ident`，插件仍按完整标识读写；如未来 Logseq 开放插件属性的只读元数据，可再接入锁定能力。

## 来源与许可

本项目源于 [lee88688/logseq-mhtml-view-plugin](https://github.com/lee88688/logseq-mhtml-view-plugin)，已按 DB 图谱的数据模型重写并以独立插件身份维护。原始版权声明保留在 [LICENSE](./LICENSE)，本项目的修改与发行继续采用 MIT 许可。

## 开发验证

- `pnpm typecheck` 检查类型。
- `pnpm build` 检查类型并构建插件。
- `pnpm dev:mock` 在浏览器里选择本地合成样本，检查归档渲染和阅读主题。附件点击、批注回跳和批注保存需在 Logseq DB 桌面端验收。
