import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Bell, CalendarClock, ExternalLink, HeartPulse, Mail, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AppShell } from '../components/AppShell'
import { AvisoNoUrgencia } from '../components/AvisoNoUrgencia'
import {
  AVISO_COPILOTO_CUENTA,
  COPILOTO_VIDA_URL,
} from '../lib/copiloto-vida'
import { DEFAULT_BROWSE_FILTER, type MexicoState } from '../lib/mexico-states'
import { useIdentity } from '../lib/identity-context'
import { getNotificacionesFn } from '../server/notificaciones.functions'

export const Route = createFileRoute('/vida-diaria')({
  component: VidaDiariaPage,
  head: () => ({
    meta: [
      { title: 'Vida Diaria | Copiloto Vida | ContacNeed' },
      {
        name: 'description',
        content:
          'Hoy en ContacNeed: avisos, hábitos y bienestar, mensajes y citas. El dinero vive en Tu Contador Privado.',
      },
    ],
  }),
})

const HABITOS = [
  { id: 'agua', label: 'Tomar agua' },
  { id: 'pausa', label: 'Pausa de dos minutos' },
  { id: 'movimiento', label: 'Mover el cuerpo un momento' },
] as const

function hoyKey() {
  const d = new Date()
  return `cn-vida-hoy-${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

function VidaDiariaPage() {
  const { user } = useIdentity()
  const [selectedState, setSelectedState] = useState<MexicoState | ''>(DEFAULT_BROWSE_FILTER)
  const [showStripeModal, setShowStripeModal] = useState(false)
  const [habitos, setHabitos] = useState<Record<string, boolean>>({})

  useEffect(() => {
    try {
      const raw = localStorage.getItem(hoyKey())
      setHabitos(raw ? (JSON.parse(raw) as Record<string, boolean>) : {})
    } catch {
      setHabitos({})
    }
  }, [])

  const avisos = useQuery({
    queryKey: ['notificaciones', 'vida-diaria'],
    queryFn: () => getNotificacionesFn(),
    enabled: Boolean(user),
    staleTime: 20_000,
  })

  const toggleHabito = (id: string) => {
    setHabitos((prev) => {
      const next = { ...prev, [id]: !prev[id] }
      try {
        localStorage.setItem(hoyKey(), JSON.stringify(next))
      } catch {
        /* el hábito sigue en esta vista */
      }
      return next
    })
  }

  const items = (avisos.data?.items ?? []).slice(0, 3)

  return (
    <AppShell
      selectedState={selectedState}
      onStateChange={setSelectedState}
      showStripeModal={showStripeModal}
      onOpenStripe={() => setShowStripeModal(true)}
      onCloseStripe={() => setShowStripeModal(false)}
    >
      <div className="space-y-4 pb-4">
        <header className="rounded-2xl border border-teal-400/30 bg-slate-950/75 p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-teal-200/80">
            ContacNeed · Super App
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-black text-white">
            <HeartPulse className="text-teal-300" size={26} />
            Hoy · Vida Diaria
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Copiloto del día dentro de ContacNeed: avisos, bienestar, mensajes y citas. El dinero no se
            duplica: sigue en Tu Contador Privado.
          </p>
        </header>

        <AvisoNoUrgencia />

        <section className="rounded-2xl border border-purple-400/25 bg-slate-950/60 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-amber-100">
              <Bell size={16} className="text-amber-300" />
              Avisos
            </h2>
            <Link to="/avisos" className="text-xs font-semibold text-amber-200 hover:text-white">
              Ver bandeja
            </Link>
          </div>
          {!user && (
            <p className="text-sm text-slate-400">Inicia sesión para leer tus avisos de hoy.</p>
          )}
          {user && items.length === 0 && (
            <p className="text-sm text-slate-400">
              {avisos.isLoading ? 'Cargando avisos…' : 'Sin avisos nuevos.'}
            </p>
          )}
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.id} className="rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-200">
                <p className="font-semibold text-white">{item.titulo || 'Aviso'}</p>
                {item.cuerpo ? <p className="mt-1 text-xs text-slate-400">{item.cuerpo}</p> : null}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-teal-400/25 bg-slate-950/60 p-4">
          <h2 className="text-sm font-bold text-teal-100">Bienestar · hábitos de hoy</h2>
          <p className="mt-1 text-xs text-slate-400">
            Lista personal en este dispositivo. No es un tratamiento ni un seguimiento clínico.
          </p>
          <ul className="mt-3 space-y-2">
            {HABITOS.map((habito) => (
              <li key={habito.id}>
                <label className="flex items-center gap-3 rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-100">
                  <input
                    type="checkbox"
                    checked={Boolean(habitos[habito.id])}
                    onChange={() => toggleHabito(habito.id)}
                  />
                  {habito.label}
                </label>
              </li>
            ))}
          </ul>
        </section>

        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            to="/mensajes"
            className="rounded-2xl border border-purple-400/25 bg-slate-950/60 p-4 hover:border-amber-400/40"
          >
            <Mail className="text-amber-300" size={18} />
            <h2 className="mt-2 text-sm font-bold text-white">Mensajes</h2>
            <p className="mt-1 text-xs text-slate-400">Conversaciones con tus contactos aceptados.</p>
          </Link>
          <a
            href="https://calendly.com/multidisciplinarioags"
            target="_blank"
            rel="noreferrer"
            className="rounded-2xl border border-purple-400/25 bg-slate-950/60 p-4 hover:border-amber-400/40"
          >
            <CalendarClock className="text-amber-300" size={18} />
            <h2 className="mt-2 text-sm font-bold text-white">Citas</h2>
            <p className="mt-1 text-xs text-slate-400">Agenda en el calendario oficial del CMS.</p>
          </a>
        </div>

        <section className="rounded-2xl border border-emerald-400/30 bg-emerald-950/30 p-4">
          <Wallet className="text-emerald-300" size={18} />
          <h2 className="mt-2 text-sm font-bold text-emerald-100">Dinero · puente al Contador</h2>
          <p className="mt-1 text-sm text-emerald-50/85">
            Ingresos, egresos y saldo no se anotan aquí. Abre Tu Contador Privado para no llevar el
            dinero dos veces.
          </p>
          <Link
            to="/tu-contador-privado"
            className="mt-3 inline-flex rounded-xl bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950"
          >
            Ir a Tu Contador Privado
          </Link>
        </section>

        <section className="rounded-2xl border border-amber-400/35 bg-amber-950/30 p-4">
          <h2 className="flex items-center gap-2 text-sm font-bold text-amber-100">
            <ExternalLink size={16} />
            Copiloto Vida
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-amber-50/90">{AVISO_COPILOTO_CUENTA}</p>
          <a
            href={COPILOTO_VIDA_URL}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex rounded-xl border border-amber-300/50 px-4 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/10"
          >
            Abrir copiloto-vida.apps.grok.bot
          </a>
        </section>
      </div>
    </AppShell>
  )
}
