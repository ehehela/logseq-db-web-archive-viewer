import type { BlockEntity } from '@logseq/libs/dist/LSPlugin'

const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && uuidPattern.test(value)

export interface Archive {
  uuid: string
  id: number
  title: string
  format: 'mhtml' | 'html'
}

const assetQuery = `[:find ?uuid ?title ?format
 :in $ ?asset
 :where [?type :db/ident :logseq.class/Asset]
        [?asset :block/tags ?type]
        [?asset :block/uuid ?uuid]
        [?asset :block/title ?title]
        [?asset :logseq.property.asset/type ?format]]`

export async function getArchive(block: BlockEntity): Promise<Archive | null> {
  if (typeof block.id !== 'number') return null
  const result = await logseq.DB.datascriptQuery(assetQuery, block.id)
  const [uuid, title, format] = result?.[0] ?? []
  if (!isUuid(uuid) || (format !== 'mhtml' && format !== 'html')) return null

  return { uuid, id: block.id, title: typeof title === 'string' ? title : uuid, format }
}

export async function getReferencedArchives(block: BlockEntity): Promise<Archive[]> {
  // The DB SDK returns compact references. A referenced node may be anything.
  const refs = new Set<number>()
  if (Array.isArray(block.refs)) {
    for (const ref of block.refs) {
      if (typeof ref?.id === 'number') refs.add(ref.id)
    }
  }
  const archives = await Promise.all(Array.from(refs, async (id) => {
    const reference = await logseq.Editor.getBlock(id)
    return reference ? getArchive(reference) : null
  }))
  return archives.filter((archive): archive is Archive => archive !== null)
}

export async function readArchive(archive: Archive, signal: AbortSignal): Promise<ArrayBuffer> {
  const path = `assets/${archive.uuid}.${archive.format}`
  const url = await logseq.Assets.makeUrl(path)
  if (!url) throw new Error('Logseq could not resolve the asset file.')
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Could not read the asset file (${response.status}).`)
  return response.arrayBuffer()
}
