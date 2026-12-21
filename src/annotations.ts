import { type Archive, isUuid } from './archive'
import { HighlightColor } from './editor'
import { logseq as manifest, version as pluginVersion } from '../package.json'

const tagName = 'Web Archive Annotation'
const tagIdent = `plugin.class.${manifest.id}/WebArchiveAnnotation`
const propertyNamespace = `plugin.property.${manifest.id}`
const sourceProperty = 'archive-source'
const highlightProperty = 'archive-highlight'
const migrationFile = 'migrations.json'

export interface SerializedRange {
  uid: string
  textBefore: string
  text: string
  textAfter: string
}

export interface Highlight {
  color: HighlightColor
  underline: boolean
  position: SerializedRange
}

export interface Annotation extends Highlight {
  id: string
}

const fields = `[:find ?uuid ?source-uuid ?data
 :in $`
const clauses = `
 [?class :db/ident :${tagIdent}]
 [?annotation :block/tags ?class]
 [?annotation :block/uuid ?uuid]
 [?annotation :${propertyNamespace}/${sourceProperty} ?source]
 [?source :block/uuid ?source-uuid]
 [?asset-type :db/ident :logseq.class/Asset]
 [?source :block/tags ?asset-type]
 [?source :logseq.property.asset/type ?format]
 [(contains? #{"html" "mhtml"} ?format)]
 [?annotation :${propertyNamespace}/${highlightProperty} ?data]]`

function decodeAnnotation(row: unknown[]): Annotation | null {
  const [id, source, stored] = row
  if (!isUuid(id) || !isUuid(source) || typeof stored !== 'string') return null

  let data
  try {
    data = JSON.parse(stored)
  } catch {
    return null
  }

  const position = data?.position
  if (data?.version !== 1 || !Object.values(HighlightColor).includes(data.color) ||
      typeof data.underline !== 'boolean' || !position || typeof position.text !== 'string' ||
      typeof position.textBefore !== 'string' || typeof position.textAfter !== 'string') return null

  return {
    id,
    color: data.color,
    underline: data.underline,
    position: { textBefore: position.textBefore, text: position.text, textAfter: position.textAfter, uid: id }
  }
}

export async function listAnnotations(archive: Archive): Promise<Annotation[]> {
  const rows: unknown[][] = await logseq.DB.datascriptQuery(
    `${fields} ?source :where ${clauses}`, archive.id
  ) ?? []
  return rows.map(decodeAnnotation).filter((note): note is Annotation => note !== null)
}

export async function listAnnotationIds(): Promise<Set<string>> {
  const rows: unknown[][] = await logseq.DB.datascriptQuery(`${fields} :where ${clauses}`) ?? []
  const ids = new Set<string>()
  for (const row of rows) {
    const annotation = decodeAnnotation(row)
    if (annotation) ids.add(annotation.id)
  }
  return ids
}

export async function getAnnotationSource(id: string): Promise<string | null> {
  const block = await logseq.Editor.getBlock(id)
  if (!block?.id) return null
  const rows: unknown[][] = await logseq.DB.datascriptQuery(
    `${fields} ?annotation :where ${clauses}`, block.id
  ) ?? []
  const source = rows[0]?.[1]
  return isUuid(source) && decodeAnnotation(rows[0]) ? source : null
}

type AssertCurrent = () => void

type ChangeListener = () => void
const changeListeners = new Set<ChangeListener>()
let migrationRun = 0

// Copied graphs can retain tag UUIDs, so verified schemas are scoped to both
// the current graph and its tag UUID. Persistent version state lives in the graph.
const verifiedSchemas = new Map<string, Set<string>>()

export function onAnnotationsChanged(listener: ChangeListener) {
  changeListeners.add(listener)
  return () => { changeListeners.delete(listener) }
}

function notifyAnnotationsChanged() {
  for (const listener of changeListeners) {
    try {
      listener()
    } catch (error) {
      console.error(error)
    }
  }
}

function compareVersions(left: string, right: string) {
  const parse = (version: string) => {
    const [core, prerelease = ''] = version.replace(/^v/, '').split('-', 2)
    return { numbers: core.split('.').map(part => Number.parseInt(part, 10) || 0), prerelease }
  }
  const a = parse(left)
  const b = parse(right)
  for (let index = 0; index < Math.max(a.numbers.length, b.numbers.length); index++) {
    const difference = (a.numbers[index] ?? 0) - (b.numbers[index] ?? 0)
    if (difference) return difference
  }
  if (a.prerelease === b.prerelease) return 0
  if (!a.prerelease) return 1
  if (!b.prerelease) return -1
  return a.prerelease.localeCompare(b.prerelease)
}

async function currentGraphCacheKey(): Promise<string | null> {
  try {
    const graph = await logseq.App.getCurrentGraph?.()
    return graph?.path || graph?.url || graph?.name || null
  } catch {
    return null
  }
}

function rememberVerifiedSchema(graphKey: string | null, tagUuid: string) {
  if (!graphKey) return
  let schemas = verifiedSchemas.get(graphKey)
  if (!schemas) {
    schemas = new Set<string>()
    verifiedSchemas.set(graphKey, schemas)
  }
  schemas.add(tagUuid)
}

async function readAppliedVersion(): Promise<string | null> {
  try {
    const storage = logseq.Assets.makeSandboxStorage()
    if (!await storage.hasItem(migrationFile)) return null
    const saved = await storage.getItem(migrationFile)
    if (!saved) return null
    const state = typeof saved === 'string' ? JSON.parse(saved) : saved
    return typeof state?.version === 'string' ? state.version : null
  } catch (error) {
    console.error('Could not read web archive migration state.', error)
    return null
  }
}

async function writeAppliedVersion(version = pluginVersion) {
  try {
    await logseq.Assets.makeSandboxStorage().setItem(migrationFile, JSON.stringify({ version }))
    return true
  } catch (error) {
    console.error('Could not write web archive migration state.', error)
    return false
  }
}

async function ensureSchema(assertCurrent: AssertCurrent) {
  let tag = await logseq.Editor.getTag(tagIdent)
  const definitions = [
    // Both properties are plugin-owned metadata. Keep them out of the default
    // block property display; Logseq still stores and queries their values.
    { name: sourceProperty, schema: { type: 'node', cardinality: 'one' as const, hide: true } },
    // Opaque, versioned plugin metadata. Logseq's API-only `string` type keeps
    // this JSON as a scalar instead of node-backed, editable Text (:default).
    { name: highlightProperty, schema: { type: 'string', cardinality: 'one' as const, hide: true } }
  ]

  let created = false
  if (!tag) {
    assertCurrent()
    tag = await logseq.Editor.createTag(tagName, { tagProperties: definitions })
    created = true
  }
  if (!tag?.uuid) throw new Error('Could not create the web archive annotation tag.')
  const graphKey = await currentGraphCacheKey()
  if (graphKey && verifiedSchemas.get(graphKey)?.has(tag.uuid)) return tag.uuid

  // Reconcile existing graphs as well as repairing a partial first setup.
  // Plugin properties keep their identity when their display schema changes.
  for (const { name, schema } of definitions) {
    assertCurrent()
    await logseq.Editor.upsertProperty(name, schema)
  }
  rememberVerifiedSchema(graphKey, tag.uuid)
  if (created) await writeAppliedVersion()
  return tag.uuid
}

// Each migration runs once after the graph's recorded plugin version is older
// than this target. Missing state on a graph that already has the tag is
// treated as legacy data and migrated once.
const migrations: Array<{ version: string; run: (assertCurrent: AssertCurrent) => Promise<void> }> = [
  { version: '0.1.0', run: async assertCurrent => { await ensureSchema(assertCurrent) } }
]

export async function runPendingMigrations(): Promise<'not-ready' | 'empty' | 'current' | 'migrated' | 'stale'> {
  const run = ++migrationRun
  const [tag, builtinTags, graphKey] = await Promise.all([
    logseq.Editor.getTag(tagIdent),
    logseq.DB.datascriptQuery('[:find ?class :where [?class :db/ident :logseq.class/Tag]]'),
    currentGraphCacheKey()
  ])
  if (!builtinTags?.length) return 'not-ready'
  if (!tag?.uuid) return 'empty'

  const applied = await readAppliedVersion()
  if (run !== migrationRun) return 'stale'
  if (applied && compareVersions(pluginVersion, applied) <= 0) {
    rememberVerifiedSchema(graphKey, tag.uuid)
    return 'current'
  }

  const assertCurrent = () => {
    if (run !== migrationRun) throw new Error('Web archive migration was superseded by another graph.')
  }
  try {
    for (const migration of migrations) {
      if (compareVersions(migration.version, applied ?? '0.0.0') > 0 &&
          compareVersions(migration.version, pluginVersion) <= 0) {
        await migration.run(assertCurrent)
      }
    }
    assertCurrent()
    rememberVerifiedSchema(graphKey, tag.uuid)
    await writeAppliedVersion()
    return 'migrated'
  } catch (error) {
    if (run !== migrationRun) return 'stale'
    throw error
  }
}

const serialize = ({ color, underline, position }: Highlight) => JSON.stringify({
  version: 1,
  color,
  underline,
  position: { textBefore: position.textBefore, text: position.text, textAfter: position.textAfter }
})

export async function createAnnotation(
  archive: Archive, annotation: Annotation, assertCurrent: AssertCurrent
): Promise<Annotation> {
  const tag = await ensureSchema(assertCurrent)
  const existing = await logseq.Editor.getBlock(annotation.id)
  if (!existing) {
    assertCurrent()
    // Use the same UUID if a later property write needs to be retried.
    const created = await logseq.Editor.insertBlock(archive.uuid, annotation.position.text, {
      sibling: false, customUUID: annotation.id
    })
    if (created?.uuid !== annotation.id) throw new Error('Could not create the annotation block.')
  } else if (existing.parent?.id !== archive.id) {
    throw new Error('The pending annotation is no longer below this asset.')
  }

  assertCurrent()
  await logseq.Editor.addBlockTag(annotation.id, tag)
  assertCurrent()
  await logseq.Editor.upsertBlockProperty(annotation.id, sourceProperty, archive.id, { entityId: true })
  assertCurrent()
  await logseq.Editor.upsertBlockProperty(annotation.id, highlightProperty, serialize(annotation))
  notifyAnnotationsChanged()
  return annotation
}

export async function saveAnnotation(annotation: Annotation, assertCurrent: AssertCurrent) {
  assertCurrent()
  await logseq.Editor.upsertBlockProperty(annotation.id, highlightProperty, serialize(annotation))
  notifyAnnotationsChanged()
}

export async function removeAnnotation(annotation: Annotation, assertCurrent: AssertCurrent) {
  const block = await logseq.Editor.getBlock(annotation.id)
  if (!block) return
  assertCurrent()
  // Match Logseq's built-in PDF annotations: the annotation block belongs to
  // the highlight. Deleting it also removes descendant blocks, and Logseq
  // rewrites references to the deleted block as plain text.
  await logseq.Editor.removeBlock(annotation.id)
  notifyAnnotationsChanged()
}
