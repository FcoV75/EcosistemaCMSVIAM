import { Fragment, type ReactNode } from 'react'

/** http(s), www. y dominios comunes con path (ej. contacneed.com/ruta). */
const URL_PATTERN =
  /((https?:\/\/|www\.)[^\s<]+[^\s<.,;:!?"')\]]|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|mx|net|org|io|app|dev|co|me|info|biz)(?:\/[^\s<]*)?)/gi

function normalizeHref(raw: string) {
  const trimmed = raw.trim()
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed
  return `https://${trimmed}`
}

function linkifyPlain(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  const pattern = new RegExp(URL_PATTERN.source, URL_PATTERN.flags)

  while ((match = pattern.exec(text)) !== null) {
    const start = match.index
    const url = match[0]
    if (start > lastIndex) nodes.push(text.slice(lastIndex, start))
    nodes.push(
      <a
        key={`${keyPrefix}-a-${start}`}
        href={normalizeHref(url)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="break-all text-amber-300 underline decoration-amber-400/50 underline-offset-2 hover:text-amber-200"
      >
        {url}
      </a>,
    )
    lastIndex = start + url.length
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex))
  return nodes
}

type Mark = { kind: 'bold' | 'strike' | 'underline'; open: string; close: string; tag: 'strong' | 's' | 'u' }

const MARKS: Mark[] = [
  { kind: 'bold', open: '**', close: '**', tag: 'strong' },
  { kind: 'strike', open: '~~', close: '~~', tag: 's' },
  { kind: 'underline', open: '++', close: '++', tag: 'u' },
]

function findNextMark(text: string, from: number) {
  let best: { mark: Mark; index: number } | null = null
  for (const mark of MARKS) {
    const index = text.indexOf(mark.open, from)
    if (index === -1) continue
    const closeAt = text.indexOf(mark.close, index + mark.open.length)
    if (closeAt === -1) continue
    if (!best || index < best.index) best = { mark, index }
  }
  return best
}

function parseFormatted(text: string, keyPrefix: string, depth = 0): ReactNode[] {
  if (!text) return []
  if (depth > 6) return linkifyPlain(text, keyPrefix)

  const nodes: ReactNode[] = []
  let cursor = 0
  let guard = 0

  while (cursor < text.length && guard++ < 500) {
    const next = findNextMark(text, cursor)
    if (!next) {
      nodes.push(...linkifyPlain(text.slice(cursor), `${keyPrefix}-${cursor}`))
      break
    }

    if (next.index > cursor) {
      nodes.push(...linkifyPlain(text.slice(cursor, next.index), `${keyPrefix}-${cursor}`))
    }

    const { mark, index } = next
    const innerStart = index + mark.open.length
    const closeAt = text.indexOf(mark.close, innerStart)
    if (closeAt === -1) {
      nodes.push(...linkifyPlain(text.slice(cursor), `${keyPrefix}-raw-${cursor}`))
      break
    }
    const inner = text.slice(innerStart, closeAt)
    const Tag = mark.tag
    nodes.push(
      <Tag key={`${keyPrefix}-${mark.kind}-${index}`}>
        {parseFormatted(inner, `${keyPrefix}-${mark.kind}-${index}`, depth + 1)}
      </Tag>,
    )
    cursor = closeAt + mark.close.length
  }

  return nodes
}

/**
 * Texto con URLs clicables y formato ligero:
 * `**negrita**`, `~~tachado~~`, `++subrayado++`.
 */
export function LinkifiedText({
  text,
  className,
}: {
  text: string
  className?: string
}) {
  if (!text) return null

  return (
    <span className={className}>
      {parseFormatted(text, 'f').map((node, index) => (
        <Fragment key={index}>{node}</Fragment>
      ))}
    </span>
  )
}
