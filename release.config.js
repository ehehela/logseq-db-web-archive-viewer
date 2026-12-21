module.exports = {
  branches: ["main"],
  plugins: [
    [
      "@semantic-release/commit-analyzer",
      {
        preset: "conventionalcommits",
      },
    ],
    "@semantic-release/release-notes-generator",
    "@semantic-release/changelog",
    [
      "@semantic-release/npm",
      {
        npmPublish: false,
      },
    ],
    [
      "@semantic-release/exec",
      {
        prepareCmd:
          "pnpm build && test -s dist/THIRD-PARTY-LICENSES.md && cp node_modules/@logseq/libs/dist/lsplugin.user.js.LICENSE.txt dist/LOGSEQ-SDK-NOTICES.txt && zip -qq -r logseq-db-web-archive-viewer-${nextRelease.version}.zip dist icon.png LICENSE package.json README.md README.zh-CN.md demo.gif",
      },
    ],
    "@semantic-release/git",
    [
      "@semantic-release/github",
      {
        assets: "logseq-db-web-archive-viewer-*.zip",
      },
    ],
  ],
};
