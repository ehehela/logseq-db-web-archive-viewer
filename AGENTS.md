# Web Archive Viewer 开发与测试

## 构建与回归

使用 Node.js 22.12 或更新版本，以及 `package.json` 中 `packageManager` 指定的 pnpm 版本。从仓库根目录执行：

```powershell
pnpm install --frozen-lockfile
pnpm typecheck
pnpm build
pnpm test
```

若已有 `node_modules` 因 pnpm store 路径不同而无法复用，可改用 `pnpm install --frozen-lockfile --store-dir node_modules/.pnpm-store`。

功能回归由 `test/` 下的 Vitest 测试覆盖，无需启动 Logseq。开发预览可运行 `pnpm exec vite --mode mock --host 127.0.0.1`。

## Logseq 宿主验证

需要验证插件加载或宿主集成时，在 Windows 上使用 PowerShell 7.4 或更新版本和相邻目录的 `logseq-test-env`。先构建插件，再从本仓库根目录启动会话并导入测试图谱：

```powershell
$run = & ../logseq-test-env/logseq-test.ps1 -Name arc -PluginPath (Get-Location).Path
node ../logseq-test-env/import-graph.cjs $run.DebugLog 'test/fixtures/Archive Verification.zip' 'Archive Verification'
```

如需可见窗口，在启动命令中加 `-ShowWindow`。手动加载未打包插件时选择含 `package.json` 的仓库根目录，入口为 `dist/index.html`。导入前将本地测试图谱 ZIP 放在 `test/fixtures/Archive Verification.zip`，该文件由 Git 忽略。调试、关闭和清理会话遵循`logseq-test-env`的[自动化指南](../logseq-test-env/AUTOMATION.md)。只操作本次隔离会话，勿使用日常 Logseq 或日常图谱。

截图、临时导出和一次性调试脚本放在 Git 忽略的 `tmp/`。

## 提交消息

使用约定式提交（Conventional Commits）。标题采用 `<type>: <description>`，需要注明范围时使用 `<type>(<scope>): <description>`。


## 功能开发

所设计的功能约定应该记录至 [DESIGN.md](./DESIGN.md)。