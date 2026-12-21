# Web Archive Viewer

[简体中文](./README.zh-CN.md)

Read and annotate HTML and MHTML attachments in Logseq DB.

![Uploading and opening an AbstractTrees.jl web archive in Logseq, adding annotations, and switching reading themes and windows](./demo.gif)

This project grew out of [logseq-mhtml-view-plugin](https://github.com/lee88688/logseq-mhtml-view-plugin) for Logseq OG. It is now maintained as an independent plugin for Logseq DB only. Annotations from the original plugin require migration. Both plugins use the same fields to locate text selections. To migrate older annotations, you can write a conversion script using the original HTML or MHTML files, link the annotations to the corresponding assets in the DB graph, and verify that they point to the correct text.

## Installation

1. Download the prebuilt plugin ZIP from [GitHub Releases](https://github.com/ehehela/logseq-db-web-archive-viewer/releases) and extract it.
2. In the Logseq DB plugin manager, choose **Load unpacked plugin** and select the extracted directory containing `package.json`. If the option is missing, enable developer mode first.

## Usage

1. Type `/` in a block, choose **Upload an asset**, and upload an `.html` or `.mhtml` file. Click the attachment name to open the reader.
2. Click **Highlight mode**, select some text, and choose a highlight color or underline from the floating menu. Saved annotations appear below the asset.
3. Click the jump arrow next to an annotation to return to the highlighted text. You can also click **Show asset and annotations** to view the annotations for that asset.
4. Click **Reading theme** to switch between light, warm, and dark themes. Click **Open in external window** to read in a separate window, then use **Open in app window** to return to the main window.

### Deleting annotations

- In Logseq, delete the annotation block that the plugin created below the attachment. If the reader is open, close it and reopen the attachment to see the update.
- In the reader, click a saved highlight, then click **Remove highlight** (×) in the floating menu. This also works with **Highlight mode** turned off.

Both methods delete the highlight, its annotation block, and any child blocks.

See [Plugin design and behavior (Chinese)](./DESIGN.md) for details on interactions, the data model, and migration.

## Origins and license

The original copyright notice is preserved in [LICENSE](./LICENSE). This project's modifications and releases continue to use the MIT license.

The build generates a list of dependency licenses at `dist/THIRD-PARTY-LICENSES.md` and includes it in the plugin ZIP.

## Development checks

- `pnpm typecheck` checks types.
- `pnpm build` checks types and builds the plugin.
- `pnpm test` runs unit tests and DOM component regression tests without requiring an isolated Logseq environment.
- `pnpm dev:mock` lets you select a local synthetic sample in the browser to check archive rendering and reading themes. Verify attachment clicks, jumps from annotations to the source text, and annotation saving in the Logseq DB desktop app.
