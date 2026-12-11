import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Heart, Star } from 'lucide-react'
import { useState } from 'react'
import { useIdentity } from '../lib/identity-context'
import { calificarPerfilFn } from '../server/gamificacion.functions'
import { toggleFavoritoPerfilFn } from '../server/social.functions'

type ProfileRatingProps = {
  userId: string
  promedio?: number | null
  total?: number
  esFavorito?: boolean
}

export function ProfileRating({ userId, promedio, total, esFavorito = false }: ProfileRatingProps) {
  const { user } = useIdentity()
  const queryClient = useQueryClient()
  const [estrellas, setEstrellas] = useState(5)
  const [conducta, setConducta] = useState<'eficiente' | 'ineficiente' | 'neutral'>('eficiente')
  const [localPromedio, setLocalPromedio] = useState(promedio)
  const [localTotal, setLocalTotal] = useState(total ?? 0)
  const [favorito, setFavorito] = useState(esFavorito)

  const mutation = useMutation({
    mutationFn: () =>
      calificarPerfilFn({
        data: { calificadoId: userId, estrellas, conducta },
      }),
    onSuccess: (result) => {
      setLocalPromedio(result.promedio)
      setLocalTotal(result.total)
      alert('¡Gracias! Tu calificación ayuda a la comunidad.')
    },
    onError: (e) => alert(e instanceof Error ? e.message : 'No se pudo calificar'),
  })

  const favoritoMutation = useMutation({
    mutationFn: () => toggleFavoritoPerfilFn({ data: { favoritoId: userId } }),
    onSuccess: (result) => {
      setFavorito(result.esFavorito)
      void queryClient.invalidateQueries({ queryKey: ['mis-favoritos'] })
    },
    onError: (e) => alert(e instanceof Error ? e.message : 'No se pudo actualizar favoritos'),
  })

  const favoritoBtn =
    user && user.id !== userId ? (
      <button
        type="button"
        title={favorito ? 'Quitar de Mis Favoritos' : 'Guardar en Mis Favoritos'}
        aria-label={favorito ? 'Quitar de Mis Favoritos' : 'Guardar en Mis Favoritos'}
        disabled={favoritoMutation.isPending}
        onClick={() => favoritoMutation.mutate()}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
          favorito
            ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
            : 'border-slate-600 bg-slate-900/60 text-slate-300 hover:border-rose-400/40 hover:text-rose-200'
        }`}
      >
        <Heart size={16} fill={favorito ? 'currentColor' : 'none'} />
        {favorito ? 'En favoritos' : 'Favorito'}
      </button>
    ) : null

  if (!user || user.id === userId) {
    return (
      <div className="rounded-xl border border-purple-500/20 bg-slate-900/50 p-4">
        <p className="text-sm text-purple-200/80">
          Reputación:{' '}
          <strong className="text-amber-300">
            {localPromedio ? `${localPromedio.toFixed(1)} ★` : 'Sin calificaciones aún'}
          </strong>
          {localTotal ? ` (${localTotal} valoraciones)` : null}
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-purple-500/20 bg-slate-900/50 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-amber-200">Califica a este profesional</p>
        {favoritoBtn}
      </div>
      <p className="mb-2 text-xs text-purple-200/70">
        Reputación:{' '}
        <strong className="text-amber-300">
          {localPromedio ? `${Number(localPromedio).toFixed(1)} ★` : 'Sin calificaciones aún'}
        </strong>
        {localTotal ? ` (${localTotal})` : null}
      </p>
      <div className="mb-2 flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setEstrellas(n)}
            className={n <= estrellas ? 'text-amber-400' : 'text-slate-600'}
          >
            <Star size={22} fill={n <= estrellas ? 'currentColor' : 'none'} />
          </button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-2 text-xs">
        {(['eficiente', 'neutral', 'ineficiente'] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setConducta(c)}
            className={`rounded-lg px-2 py-1 font-semibold ${
              conducta === c ? 'bg-purple-600 text-white' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {c === 'eficiente' ? 'Eficiente' : c === 'ineficiente' ? 'Ineficiente' : 'Neutral'}
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={mutation.isPending}
        onClick={() => mutation.mutate()}
        className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 disabled:opacity-50"
      >
        {mutation.isPending ? 'Enviando...' : 'Enviar calificación'}
      </button>
    </div>
  )
}
