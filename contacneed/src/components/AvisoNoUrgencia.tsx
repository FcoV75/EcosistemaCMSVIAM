import { AlertTriangle } from 'lucide-react'
import { AVISO_NO_URGENCIA } from '../lib/copiloto-vida'

export function AvisoNoUrgencia({ className = '' }: { className?: string }) {
  return (
    <div
      role="note"
      className={`flex gap-3 rounded-xl border border-rose-400/50 bg-rose-950/70 px-4 py-3 text-sm text-rose-50 ${className}`}
    >
      <AlertTriangle className="mt-0.5 shrink-0 text-rose-300" size={18} aria-hidden />
      <p>
        <strong className="font-bold text-white">No es una consulta ni atiende urgencias. </strong>
        {AVISO_NO_URGENCIA}
      </p>
    </div>
  )
}
