import { type Archive, isUuid } from './archive'
import { HighlightColor } from './editor'
import { logseq as manifest } from '../package.json'

const tagName = 'Web Archive Annotation'
const tagIdent = `plugin.class.${manifest.id}/WebArchiveAnnotation`
const propertyNamespace = `plugin.property.${manifest.id}`
const sourceProperty = 'archive-source'
const highlightProperty = 'archive-highlight'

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
 [?annotation :${propertyNamespace}/${highlightProperty} ?data]]`

function decodeAnnotation(row: unknown[]): Annotation | null {
  const [id, , stored] = row
  if (!isUuid(id) || typeof stored !== 'string') return null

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
  const rows: unknown[][] = await logseq.DB.datascriptQuery(`[:find ?uuid
    :where [?class :db/ident :${tagIdent}]
           [?annotation :block/tags ?class]
           [?annotation :block/uuid ?uuid]
           [?annotation :${propertyNamespace}/${highlightProperty} _]]`) ?? []
  return new Set(rows.map(([uuid]) => uuid).filter(isUuid))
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

async function ensureSchema(assertCurrent: AssertCurrent) {
  let tag = await logseq.Editor.getTag(tagIdent)
  const definitions = [
    { name: sourceProperty, schema: { type: 'node', cardinality: 'one' as const } },
    // Opaque, versioned plugin metadata. Logseq's API-only `string` type keeps
    // this JSON as a scalar instead of node-backed, editable Text (:default).
    { name: highlightProperty, schema: { type: 'string', cardinality: 'one' as const, hide: true } }
  ]

  if (!tag) {
    assertCurrent()
    tag = await logseq.Editor.createTag(tagName, { tagProperties: definitions })
  }
  if (!tag?.uuid) throw new Error('Could not create the web archive annotation tag.')

  // Also repair the schema if tag creation previously succeeded only in part.
  for (const { name, schema } of definitions) {
    if (!await logseq.Editor.getProperty(name)) {
      assertCurrent()
      await logseq.Editor.upsertProperty(name, schema)
    }
  }
  return tag.uuid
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
  const block = await logseq.Editor.getBlock(annotation.id, { includeChildren: true })
  if (!block) return
  assertCurrent()
  // Preserve an excerpt when it has been edited or expanded with personal notes.
  if (block.children?.length || block.content !== annotation.position.text) {
    await logseq.Editor.removeBlockProperty(annotation.id, highlightProperty)
  } else {
    await logseq.Editor.removeBlock(annotation.id)
  }
  notifyAnnotationsChanged()
}
