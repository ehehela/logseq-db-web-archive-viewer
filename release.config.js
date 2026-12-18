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
          "pnpm build && zip -qq -r logseq-db-web-archive-viewer-${nextRelease.version}.zip dist readme.md logo.jpg LICENSE package.json",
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
