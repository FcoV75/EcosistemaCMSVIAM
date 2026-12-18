import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ONBOARDING_STEPS,
} from '../lib/onboarding-guide'
import { limpiarMarkdownVisible } from '../lib/texto-limpio'
import { getPersonalizedGuideFn } from '../server/support.functions'

type NewUserGuideProps = {
  open: boolean
  onClose: (remember?: boolean) => void
  autoOpened?: boolean
}

export function NewUserGuide({ open, onClose, autoOpened }: NewUserGuideProps) {
  const [stepIndex, setStepIndex] = useState(0)
  const step = ONBOARDING_STEPS[stepIndex]
  const Icon = step.icon
  const isLast = stepIndex === ONBOARDING_STEPS.length - 1

  const guideQuery = useQuery({
    queryKey: ['personalized-guide'],
    queryFn: () => getPersonalizedGuideFn(),
    enabled: open,
    staleTime: 1000 * 60 * 10,
  })

  useEffect(() => {
    if (open) setStepIndex(0)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const handleClose = (remember: boolean) => {
    onClose(remember)
  }

  const consejo = limpiarMarkdownVisible(
    guideQuery.data?.tip ??
      'Explora la pizarra y filtra por tu estado cuando quieras ver contenido local.',
  )

  return (
    <div className="fixed inset-0 z-[65] flex items-end justify-center bg-black/65 p-3 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="cn-glass relative flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-amber-500/25 shadow-2xl">
        <button
          type="button"
          onClick={() => handleClose(false)}
          className="absolute right-3 top-3 z-20 rounded-full bg-black/35 p-1.5 text-white hover:bg-black/55"
          aria-label="Cerrar guía"
        >
          <X size={18} />
        </button>

        <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={`bg-gradient-to-r ${step.accent} px-6 pb-8 pt-6 pr-12`}>
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/80">
            Guía ContacNeed · Paso {stepIndex + 1} de {ONBOARDING_STEPS.length}
          </p>
          <div className="mt-4 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
              <Icon className="text-white" size={24} />
            </div>
            <h2 className="text-xl font-black text-white">{step.title}</h2>
          </div>
        </div>

        <div className="space-y-4 px-6 py-5">
          <p className="text-sm leading-relaxed text-purple-100/90">{step.description}</p>

          {step.highlights && step.highlights.length > 0 && (
            <ul className="grid gap-2 sm:grid-cols-1">
              {step.highlights.map((item) => (
                <li
                  key={item}
                  className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-sm font-medium text-amber-100"
                >
                  {item}
                </li>
              ))}
            </ul>
          )}

          {stepIndex === 0 && (
            <div className="rounded-xl border border-purple-500/20 bg-slate-900/50 p-4">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-300">
                <Sparkles size={14} />
                Consejo personalizado
              </div>
              <p className="text-sm text-purple-100/85">
                {guideQuery.isLoading ? 'Preparando recomendación para ti...' : consejo}
              </p>
            </div>
          )}

          <div className="flex justify-center gap-1.5">
            {ONBOARDING_STEPS.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStepIndex(index)}
                className={`h-2 rounded-full transition-all ${
                  index === stepIndex ? 'w-6 bg-amber-400' : 'w-2 bg-purple-500/30 hover:bg-purple-400/50'
                }`}
                aria-label={`Ir al paso ${index + 1}`}
              />
            ))}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={stepIndex === 0}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-purple-500/30 px-4 py-2.5 text-sm font-semibold text-purple-100 disabled:opacity-40"
            >
              <ChevronLeft size={16} />
              Anterior
            </button>

            {!isLast ? (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.min(ONBOARDING_STEPS.length - 1, i + 1))}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-2.5 text-sm font-bold text-slate-950"
              >
                Siguiente
                <ChevronRight size={16} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleClose(true)}
                className="inline-flex flex-1 items-center justify-center rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 py-2.5 text-sm font-bold text-slate-950"
              >
                ¡Empezar a usar ContacNeed!
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-purple-500/15 pt-3 text-xs text-purple-200/60">
            {autoOpened ? (
              <button type="button" onClick={() => handleClose(true)} className="hover:text-purple-100">
                No volver a mostrar
              </button>
            ) : (
              <span />
            )}
            <div className="flex flex-wrap gap-3">
              <Link to="/login" onClick={() => handleClose(false)} className="font-semibold text-purple-100 hover:text-white">
                Iniciar sesión
              </Link>
              <Link to="/registro" onClick={() => handleClose(false)} className="font-semibold text-amber-300 hover:text-amber-200">
                Crear cuenta gratis →
              </Link>
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  )
}

/** Panel reutilizable para la pestaña Guía del perfil / pizarra */
export function SmartGuidePanel() {
  const guideQuery = useQuery({
    queryKey: ['personalized-guide'],
    queryFn: () => getPersonalizedGuideFn(),
    staleTime: 1000 * 60 * 5,
  })

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <div className="mb-2 flex items-center gap-2 font-bold text-amber-900">
          <Sparkles size={18} />
          Guía de uso · Ecosistema CMS VIAM
        </div>
        <p className="text-sm text-amber-950/90">
          {guideQuery.isLoading
            ? 'Generando recomendación...'
            : guideQuery.data?.tip ??
              'Completa tu perfil, publica en la pizarra y elige PRO (clientes) o CMS-Plus (salud + Plus digital) según tu necesidad.'}
        </p>
        <p className="mt-2 text-xs text-amber-900/70">
          Tip: repasa esta guía cuando quieras. En Escuela está «Círculo CMS-Plus Membresías». Vida Diaria suma hábitos y
          calma al ecosistema.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {ONBOARDING_STEPS.map((item) => {
          const StepIcon = item.icon
          return (
            <div
              key={item.id}
              className="rounded-2xl border border-gray-100 bg-gradient-to-br from-slate-50 to-white p-5 shadow-sm"
            >
              <div className={`mb-3 inline-flex rounded-lg bg-gradient-to-r ${item.accent} p-2 text-white`}>
                <StepIcon size={18} />
              </div>
              <h3 className="font-bold text-slate-900">{item.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{item.description}</p>
              {item.highlights && item.highlights.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {item.highlights.map((line) => (
                    <li key={line} className="text-xs font-semibold text-slate-700">
                      · {line}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
