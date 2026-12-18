export interface Parser {
  destroy: () => void
  getUrl: () => string
}

export async function createMhtmlParser(content: ArrayBuffer): Promise<Parser> {
  const { default: MhtmlParser } = await import('@monsterlee/fast-mhtml')
  const urls = new Set<string>()
  const contentTypes = new WeakMap<object, string>()
  const release = () => urls.forEach(url => URL.revokeObjectURL(url))
  const parser = new MhtmlParser({
    rewriteFn(_url, part) {
      const body = typeof part.body === 'string' ? part.body : Uint8Array.from(part.body)
      const url = URL.createObjectURL(new Blob([body], { type: contentTypes.get(part) ?? part.type }))
      urls.add(url)
      return url
    }
  }) as InstanceType<typeof MhtmlParser> & {
    parts: { type?: string; id?: string; location?: string; rewriteLocation?: string }[]
  }

  try {
    parser.parse(new Uint8Array(content))
    for (const part of parser.parts) {
      // The parser chooses the link rewriter by exact MIME type.
      const type = part.type ?? 'application/octet-stream'
      contentTypes.set(part, type)
      part.type = type.split(';', 1)[0].trim().toLowerCase()
      if (!part.location && part.id) part.location = `cid:${part.id}`
    }
    parser.rewrite()
    const url = parser.parts.find(part => part.type === 'text/html')?.rewriteLocation
    if (!url) throw new Error('This MHTML file has no HTML document.')
    return { getUrl: () => url, destroy: release }
  } catch (error) {
    release()
    throw error
  }
}

export function createHtmlParser(content: ArrayBuffer): Parser {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/html' }))
  return { getUrl: () => url, destroy: () => URL.revokeObjectURL(url) }
}
