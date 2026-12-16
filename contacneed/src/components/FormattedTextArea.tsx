import { useRef, type TextareaHTMLAttributes } from 'react'
import { TextFormatToolbar } from './TextFormatToolbar'

type FormattedTextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> & {
  value: string
  onChange: (value: string) => void
  /** dark = pizarra/chat; light = perfil/expediente claro */
  tone?: 'dark' | 'light'
  showHint?: boolean
  toolbarClassName?: string
  /** Clases del contenedor (p. ej. md:col-span-2, flex-1) */
  wrapperClassName?: string
}

/** Textarea con barra discreta N/S/U (negrita, tachado, subrayado). */
export function FormattedTextArea({
  value,
  onChange,
  tone = 'dark',
  showHint = false,
  toolbarClassName = '',
  wrapperClassName = '',
  className = '',
  ...rest
}: FormattedTextAreaProps) {
  const ref = useRef<HTMLTextAreaElement>(null)

  return (
    <div className={`space-y-1.5 ${wrapperClassName}`.trim()}>
      <div className="flex flex-wrap items-center gap-2">
        <TextFormatToolbar
          value={value}
          onChange={onChange}
          inputRef={ref}
          compact
          tone={tone}
          className={toolbarClassName}
        />
        {showHint ? (
          <p className={`text-[11px] ${tone === 'light' ? 'text-gray-500' : 'text-purple-200/50'}`}>
            N negrita · S tachado · U subrayado
          </p>
        ) : null}
      </div>
      <textarea
        {...rest}
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={className}
      />
    </div>
  )
}
