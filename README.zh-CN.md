# Web Archive Viewer

[English](./README.md)

在 Logseq DB 中阅读和标注 HTML 与 MHTML 附件。

![在 Logseq 上传并打开 AbstractTrees.jl 网页归档，添加批注，切换阅读主题和阅读器窗口](./demo.gif)

本项目源于面向 Logseq OG 的 [logseq-mhtml-view-plugin](https://github.com/lee88688/logseq-mhtml-view-plugin)，现作为独立插件维护，仅支持 Logseq DB。本插件无法直接读取旧版批注。两版沿用了相同的文本选区定位字段，如需迁移，可基于原始 HTML/MHTML 文件编写转换脚本，将旧批注关联到 DB 图谱中的对应附件，并验证定位结果。

## 安装

1. 从 [GitHub Releases](https://github.com/ehehela/logseq-db-web-archive-viewer/releases) 下载预构建的插件 ZIP 并解压。
2. 在 Logseq DB 的插件管理器中选择「加载未打包的插件」，指向解压后含有 `package.json` 的目录。如果看不到该选项，先启用开发者模式。

## 使用

1. 在笔记块中输入 `/`，选择 **Upload an asset**，上传 `.html` 或 `.mhtml` 文件。点击附件名打开阅读器。
2. 点击 **Highlight mode**，选中一段文字，在浮动菜单中选择高亮颜色或下划线。保存后的批注会出现在资产下方。
3. 点击批注旁的跳转箭头，回到原文中的高亮位置。也可以点击 **Show asset and annotations** 查看该附件的批注。
4. 点击 **Reading theme** 切换浅色、暖色或暗色。点击 **Open in external window** 在独立窗口阅读，再用 **Open in app window** 回到主窗口。

### 删除批注

- 在 Logseq 中删除附件下方由插件创建的对应批注块。如果阅读器已打开，关闭后重新打开附件即可看到更新。
- 在阅读器中点击已保存的高亮区域，再点击浮动菜单中的 **Remove highlight**（×）。无需开启 **Highlight mode**。

两种方式都会删除对应的高亮、批注块及其子块。

详细交互、数据模型和迁移约定见 [插件设计与行为](./DESIGN.md)。

## 来源与许可

原始版权声明保留在 [LICENSE](./LICENSE)，本项目的修改与发行继续采用 MIT 许可。
构建生成的依赖许可清单位于 `dist/THIRD-PARTY-LICENSES.md`，随插件 ZIP 分发。

## 开发验证

- `pnpm typecheck` 检查类型。
- `pnpm build` 检查类型并构建插件。
- `pnpm test` 运行不依赖 Logseq 隔离环境的单元测试和 DOM 组件回归测试。
- `pnpm dev:mock` 在浏览器里选择本地合成样本，检查归档渲染和阅读主题。附件点击、批注回跳和批注保存需在 Logseq DB 桌面端验收。
