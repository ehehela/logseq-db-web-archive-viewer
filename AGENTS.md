# Web Archive Viewer 开发与验证

## 环境与构建

- 使用 Node.js 22.12 或更新版本，以及 `package.json` 中 `packageManager` 指定的 pnpm 版本。
- 在项目根目录安装依赖并构建：

  ```powershell
  pnpm install --frozen-lockfile
  pnpm typecheck
  pnpm build
  ```

- 加载未打包插件时选择含 `package.json` 的目录，构建入口为 `dist/index.html`。
- 如果 pnpm 因 store 路径不同而要求清空已有的 `node_modules`，可先用 `pnpm install --frozen-lockfile --store-dir node_modules/.pnpm-store` 复用项目内已有的 store；新检出的环境直接使用上面的安装命令即可。

## 当前可执行的检查

- `pnpm typecheck`、`pnpm build`：检查类型并生成构建产物。
- `pnpm test`：运行 `test/` 下的 Vitest + jsdom 自动化回归测试，覆盖阅读状态恢复、查找索引与高亮、查找栏和阅读器组件交互、滚动条主题、内置 PDF 辅助行为、批注编辑器与工具栏；不需要 `.test-env`、图谱或本地 Logseq。
- `pnpm exec vite --mode mock --host 127.0.0.1`：启动用于开发预览的 mock 页面。

仓库已有不依赖 Logseq 宿主环境的单元测试和 DOM 组件测试，但尚未纳入在真实 Logseq 中自动运行的集成测试。`pnpm test`、`pnpm typecheck`、`pnpm build` 和 mock 预览不能代替隔离环境中的宿主集成验证。

## 临时工作文件

- 根目录 `tmp/` 仅用于存放调试或验证期间产生的一次性产物，例如截图、临时导出与解包文件、下载内容、一次性复现脚本或 CDP 辅助脚本。该目录不参与构建和发布，可随时整体删除，需要时重新创建。
- `tmp/` 已被 `.gitignore` 忽略；不要在其中的文件基础上完成构建或运行，也不要将源代码、正式脚本、依赖声明或需要长期保留的测试数据放入其中。
- 隔离环境的常驻内容继续保存在 `.test-env/logseq`：`runtime`、`profile`、`home`（含图谱）、`fixtures` 和隔离配置不得迁入 `tmp/`。隔离启动命令生成的 `isolated-out.log`、`isolated-err.log` 以及引导脚本生成的追踪文件仍留在隔离根目录，其他一次性调试产物应写入 `tmp/`。

## 启动 Windows 隔离 Logseq

隔离测试环境位于被 `.gitignore` 忽略的 `.test-env/logseq`。以下命令只适用于已经准备好的环境，不会自行安装或修复测试环境。先完成构建，只关闭之前由该项目启动的隔离进程，确认旧进程完全退出后再从项目根目录执行：

```powershell
$testRoot = (Resolve-Path -LiteralPath '.test-env/logseq').Path
$runtime = Join-Path $testRoot 'runtime'
if (!(Test-Path -LiteralPath "$runtime/resources/app/bootstrap.cjs" -PathType Leaf)) {
  throw '找不到隔离引导脚本。请先准备专用测试环境。'
}
$profile = Join-Path $testRoot 'profile'
Start-Process -FilePath "$runtime/Logseq.exe" `
  -ArgumentList @('--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', ('--user-data-dir="' + $profile + '"')) `
  -WorkingDirectory $runtime -WindowStyle Hidden `
  -RedirectStandardOutput "$testRoot/isolated-out.log" `
  -RedirectStandardError "$testRoot/isolated-err.log"
```

需要连接调试端口时，从 `isolated-err.log` 读取本机端点。图谱位于隔离目录的 `home/logseq/graphs`，合成样本位于 `fixtures`。

只操作隔离根目录内的进程、配置、图谱、日志和插件。不要关闭或操作日常使用的 Logseq，也不要使用日常图谱进行测试。如果需要重建环境，只在 `.test-env` 内准备，不要修改日常使用的 Logseq 配置、图谱或 CLI 启动器。
