export type TextFormatKind = 'bold' | 'strike' | 'underline'

export const TEXT_FORMAT_MARKERS: Record<
  TextFormatKind,
  { open: string; close: string; label: string; title: string }
> = {
  bold: { open: '**', close: '**', label: 'N', title: 'Negrita' },
  strike: { open: '~~', close: '~~', label: 'S', title: 'Tachado' },
  underline: { open: '++', close: '++', label: 'U', title: 'Subrayado' },
}

/** Envuelve la selección (o todo el texto si no hay selección) con marcadores de formato. */
export function applyTextFormat(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  kind: TextFormatKind,
): { value: string; selectionStart: number; selectionEnd: number } {
  const { open, close } = TEXT_FORMAT_MARKERS[kind]
  const start = Math.max(0, Math.min(selectionStart, value.length))
  const end = Math.max(0, Math.min(selectionEnd, value.length))
  const hasSelection = end > start
  const from = hasSelection ? start : 0
  const to = hasSelection ? end : value.length
  const selected = value.slice(from, to)

  // Toggle: si ya está envuelto, quitar marcadores
  if (selected.startsWith(open) && selected.endsWith(close) && selected.length >= open.length + close.length) {
    const inner = selected.slice(open.length, selected.length - close.length)
    const next = value.slice(0, from) + inner + value.slice(to)
    return {
      value: next,
      selectionStart: from,
      selectionEnd: from + inner.length,
    }
  }

  // Si los marcadores están justo fuera de la selección, también quitar
  if (
    from >= open.length &&
    to + close.length <= value.length &&
    value.slice(from - open.length, from) === open &&
    value.slice(to, to + close.length) === close
  ) {
    const next = value.slice(0, from - open.length) + selected + value.slice(to + close.length)
    return {
      value: next,
      selectionStart: from - open.length,
      selectionEnd: from - open.length + selected.length,
    }
  }

  const wrapped = `${open}${selected || 'texto'}${close}`
  const next = value.slice(0, from) + wrapped + value.slice(to)
  const innerStart = from + open.length
  const innerEnd = innerStart + (selected || 'texto').length
  return { value: next, selectionStart: innerStart, selectionEnd: innerEnd }
}
