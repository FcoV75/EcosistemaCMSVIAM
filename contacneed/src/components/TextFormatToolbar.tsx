import { useCallback, type RefObject } from 'react'
import { applyTextFormat, TEXT_FORMAT_MARKERS, type TextFormatKind } from '../lib/text-format'

type TextFormatToolbarProps = {
  value: string
  onChange: (next: string) => void
  /** textarea o input donde se aplica la selección */
  inputRef: RefObject<HTMLTextAreaElement | HTMLInputElement | null>
  className?: string
  compact?: boolean
  /** dark = fondos oscuros ContacNeed; light = formularios claros */
  tone?: 'dark' | 'light'
}

export function TextFormatToolbar({
  value,
  onChange,
  inputRef,
  className = '',
  compact = false,
  tone = 'dark',
}: TextFormatToolbarProps) {
  const apply = useCallback(
    (kind: TextFormatKind) => {
      const el = inputRef.current
      const start = el?.selectionStart ?? 0
      const end = el?.selectionEnd ?? 0
      const result = applyTextFormat(value, start, end, kind)
      onChange(result.value)
      requestAnimationFrame(() => {
        const node = inputRef.current
        if (!node) return
        node.focus()
        try {
          node.setSelectionRange(result.selectionStart, result.selectionEnd)
        } catch {
          /* input types that don't support setSelectionRange */
        }
      })
    },
    [inputRef, onChange, value],
  )

  const shell =
    tone === 'light'
      ? 'border-gray-200 bg-white'
      : 'border-purple-500/20 bg-slate-950/50'
  const btn =
    tone === 'light'
      ? 'text-slate-600 hover:bg-amber-50 hover:text-amber-800'
      : 'text-purple-100/80 hover:bg-white/10 hover:text-amber-200'

  return (
    <div
      className={`inline-flex items-center gap-0.5 rounded-lg border p-0.5 ${shell} ${className}`}
      role="toolbar"
      aria-label="Formato de texto"
    >
      {(Object.keys(TEXT_FORMAT_MARKERS) as TextFormatKind[]).map((kind) => {
        const meta = TEXT_FORMAT_MARKERS[kind]
        return (
          <button
            key={kind}
            type="button"
            title={meta.title}
            aria-label={meta.title}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => apply(kind)}
            className={`rounded-md px-2 font-semibold transition ${btn} ${
              compact ? 'py-0.5 text-[11px]' : 'py-1 text-xs'
            } ${kind === 'bold' ? 'font-black' : ''} ${kind === 'strike' ? 'line-through' : ''} ${
              kind === 'underline' ? 'underline' : ''
            }`}
          >
            {meta.label}
          </button>
        )
      })}
    </div>
  )
}
