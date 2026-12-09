import { Share2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  VIDA_DIARIA_TEXTO,
  VIDA_DIARIA_TITULO,
  VIDA_DIARIA_URL,
} from '../lib/vida-diaria'

export { VIDA_DIARIA_URL }

type Props = {
  variant?: 'claro' | 'oscuro'
  className?: string
  mostrarApoyo?: boolean
}

const ESTILOS = {
  oscuro:
    'border-amber-400/50 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 focus-visible:outline-white',
  claro:
    'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 focus-visible:outline-amber-700',
} as const

async function copiar(texto: string) {
  await navigator.clipboard.writeText(texto)
}

export function InvitarVidaDiariaButton({ variant = 'oscuro', className = '', mostrarApoyo = false }: Props) {
  const [copiado, setCopiado] = useState(false)
  const [error, setError] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const avisar = (ok: boolean) => {
    setCopiado(ok)
    setError(!ok)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      setCopiado(false)
      setError(false)
    }, 2500)
  }

  const copiarEnlace = async () => {
    try {
      await copiar(`${VIDA_DIARIA_TEXTO} ${VIDA_DIARIA_URL}`)
      avisar(true)
    } catch {
      avisar(false)
    }
  }

  const invitar = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: VIDA_DIARIA_TITULO, text: VIDA_DIARIA_TEXTO, url: VIDA_DIARIA_URL })
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
        await copiarEnlace()
      }
      return
    }
    await copiarEnlace()
  }

  const colorEstado = variant === 'claro' ? 'text-emerald-700' : 'text-emerald-300'

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {mostrarApoyo && (
        <p className={`text-xs ${variant === 'claro' ? 'text-gray-500' : 'text-slate-400'}`}>
          Vida Diaria es la App de ContacNeed para gastos, comida, pendientes y bienestar.
        </p>
      )}
      <button
        type="button"
        onClick={() => void invitar()}
        aria-label="Invita a un amigo a Vida Diaria, la App de ContacNeed"
        className={`inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 sm:w-auto ${ESTILOS[variant]}`}
      >
        <Share2 size={16} aria-hidden="true" />
        Invita a un amigo a Vida Diaria
      </button>
      <p role="status" aria-live="polite" className={`min-h-4 text-xs font-semibold ${error ? 'text-red-500' : colorEstado}`}>
        {copiado ? 'Enlace copiado' : error ? 'No se pudo copiar el enlace' : ''}
      </p>
    </div>
  )
}
