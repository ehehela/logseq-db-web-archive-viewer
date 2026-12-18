/// <reference types="node" />

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

type ReleasePlugin = string | [string, Record<string, unknown>]

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const releaseConfig = require('../release.config.js') as { plugins: ReleasePlugin[] }
const workflow = readFileSync(resolve(root, '.github/workflows/main.yml'), 'utf8')

function pluginName(plugin: ReleasePlugin) {
  return Array.isArray(plugin) ? plugin[0] : plugin
}

describe('release workflow', () => {
  it('builds and packages after semantic-release updates the package version', () => {
    const names = releaseConfig.plugins.map(pluginName)
    const npmIndex = names.indexOf('@semantic-release/npm')
    const execIndex = names.indexOf('@semantic-release/exec')
    const gitIndex = names.indexOf('@semantic-release/git')
    const githubIndex = names.indexOf('@semantic-release/github')

    expect(npmIndex).toBeGreaterThanOrEqual(0)
    expect(execIndex).toBeGreaterThan(npmIndex)
    expect(gitIndex).toBeGreaterThan(execIndex)
    expect(githubIndex).toBeGreaterThan(gitIndex)

    const exec = releaseConfig.plugins[execIndex] as [string, { prepareCmd?: string }]
    const prepareCmd = exec[1].prepareCmd ?? ''
    const buildIndex = prepareCmd.indexOf('pnpm build')
    const zipIndex = prepareCmd.indexOf('zip ')

    expect(buildIndex).toBeGreaterThanOrEqual(0)
    expect(zipIndex).toBeGreaterThan(buildIndex)
    expect(prepareCmd).toContain('logseq-db-web-archive-viewer-${nextRelease.version}.zip')
    expect(prepareCmd).toContain('package.json')
  })

  it('does not build release artifacts before semantic-release has run', () => {
    expect(workflow).toMatch(/^\s*-\s+run:\s+pnpm typecheck\s*$/m)
    expect(workflow).not.toMatch(/^\s*-\s+run:\s+pnpm\s+(?:run\s+)?build\b/m)

    const typecheckIndex = workflow.indexOf('run: pnpm typecheck')
    const releaseIndex = workflow.indexOf('run: npx semantic-release')
    expect(typecheckIndex).toBeGreaterThanOrEqual(0)
    expect(releaseIndex).toBeGreaterThan(typecheckIndex)
  })
})
