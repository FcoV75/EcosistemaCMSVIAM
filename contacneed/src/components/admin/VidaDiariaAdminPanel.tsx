import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { listCortesiasVidaFn, otorgarCortesiaVidaFn, quitarCortesiaVidaFn } from '../../server/vida-diaria.functions'

const DURACIONES = [
  { id: '1', label: '1 mes' },
  { id: '3', label: '3 meses' },
  { id: '12', label: '12 meses' },
  { id: 'siempre', label: 'Para siempre' },
]

type Cortesia = { email: string; until: string | null; note: string | null; created_at: string }

function fecha(until: string | null) {
  if (!until) return 'Para siempre'
  return new Date(until).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function VidaDiariaAdminPanel() {
  const queryClient = useQueryClient()
  const [email, setEmail] = useState('')
  const [duracion, setDuracion] = useState('12')
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState<string | null>(null)

  const listQuery = useQuery({
    queryKey: ['vida-diaria-cortesias'],
    queryFn: () => listCortesiasVidaFn(),
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['vida-diaria-cortesias'] })

  const grant = useMutation({
    mutationFn: () =>
      otorgarCortesiaVidaFn({
        data: {
          email: email.trim(),
          forever: duracion === 'siempre',
          months: duracion === 'siempre' ? undefined : Number(duracion),
          note: note.trim(),
        },
      }),
    onSuccess: (r) => {
      setMsg(r.ok ? `Listo. ${email.trim()} ya tiene PRO de cortesía.` : r.error)
      if (r.ok) {
        setEmail('')
        setNote('')
        void refresh()
      }
    },
  })

  const revoke = useMutation({
    mutationFn: (target: string) => quitarCortesiaVidaFn({ data: { email: target } }),
    onSuccess: (r) => {
      setMsg(r.ok ? 'Cortesía retirada.' : r.error)
      if (r.ok) void refresh()
    },
  })

  const cortesias = (listQuery.data?.ok ? (listQuery.data.cortesias as Cortesia[] | undefined) : undefined) ?? []

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-amber-500/25 bg-slate-900/80 p-4">
        <h2 className="text-lg font-bold text-amber-300">Vida Diaria — cortesías PRO</h2>
        <p className="mt-1 text-sm text-slate-300">
          Regala PRO de la app Vida Diaria a personas estratégicas. No se cobra nada. La persona debe entrar a la app con
          ese mismo correo.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-slate-300">
            Correo
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="persona@correo.com"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </label>
          <label className="text-sm text-slate-300">
            Duración
            <select
              value={duracion}
              onChange={(e) => setDuracion(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            >
              {DURACIONES.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-slate-300 sm:col-span-2">
            Nota (opcional)
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Por qué se otorga"
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </label>
        </div>
        <button
          type="button"
          disabled={grant.isPending || !email.trim()}
          onClick={() => grant.mutate()}
          className="mt-4 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
        >
          {grant.isPending ? 'Guardando...' : 'Otorgar PRO'}
        </button>
        {msg && <p className="mt-3 text-sm text-amber-100">{msg}</p>}
        {listQuery.data && !listQuery.data.ok && (
          <p className="mt-3 rounded-xl border border-red-400/30 bg-red-950/40 px-4 py-3 text-sm text-red-200">
            {listQuery.data.error}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <h3 className="text-lg font-bold">Cortesías vigentes</h3>
        {listQuery.isLoading ? (
          <p className="mt-3 text-sm text-slate-400">Cargando...</p>
        ) : cortesias.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">Todavía no hay cortesías, o falta conectar el secreto.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-800">
            {cortesias.map((c) => (
              <li key={c.email} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{c.email}</p>
                  <p className="text-sm text-slate-400">
                    {fecha(c.until)}
                    {c.note ? ` · ${c.note}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={revoke.isPending}
                  onClick={() => revoke.mutate(c.email)}
                  className="rounded-xl border border-slate-600 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800"
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
