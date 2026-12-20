import { useState } from 'react'

import { Crown, X } from 'lucide-react'

import { PlanComparison } from './PlanComparison'
import { useIdentity } from '../lib/identity-context'

import { requestPayPalProFn } from '../server/auth.functions'

import {
  cancelSubscriptionAtPeriodEndFn,
  createBillingPortalSessionFn,
  createCheckoutSessionFn,
} from '../server/stripe.functions'
import { obtenerUtm } from '../lib/utm'



type StripeSubscriptionModalProps = {

  open: boolean

  onClose: () => void

  onOpenAuth?: (tab: 'login' | 'register') => void

}



const PAYPAL_USER = 'JValdezOsorio'



export function StripeSubscriptionModal({ open, onClose, onOpenAuth }: StripeSubscriptionModalProps) {

  const { user, isPro } = useIdentity()

  const [loadingPlan, setLoadingPlan] = useState<'monthly' | 'annual' | null>(null)

  const [paypalLoading, setPaypalLoading] = useState<'monthly' | 'annual' | null>(null)

  const [error, setError] = useState<string | null>(null)

  const [paypalMessage, setPaypalMessage] = useState<string | null>(null)

  const [cancelLoading, setCancelLoading] = useState(false)

  const [cancelMessage, setCancelMessage] = useState<string | null>(null)



  if (!open) return null



  const requireLogin = () => {

    setError('Debes iniciar sesión para contratar PRO')

    onOpenAuth?.('login')

  }



  const startStripe = async (plan: 'monthly' | 'annual') => {

    setLoadingPlan(plan)

    setError(null)



    try {

      const session = await createCheckoutSessionFn({ data: { plan, ...obtenerUtm() } })

      window.location.href = session.url

    } catch {

      try {

        const response = await fetch('/.netlify/functions/create-checkout-session', {

          method: 'POST',

          headers: { 'Content-Type': 'application/json' },

          body: JSON.stringify({
            planTipo: plan === 'annual' ? 'anual' : 'mensual',
            plan,
            ...(user?.id ? { userId: user.id } : {}),
            ...obtenerUtm(),
            successUrl: `${window.location.origin}/?payment_success=true&session_id={CHECKOUT_SESSION_ID}`,
            cancelUrl: `${window.location.origin}/?payment_cancelled=true`,
          }),

        })

        const data = await response.json()

        if (response.ok && data.url) {

          window.location.href = data.url

          return

        }

        throw new Error(data.error || 'Stripe no disponible')

      } catch (checkoutError: unknown) {

        setError(

          checkoutError instanceof Error

            ? checkoutError.message

            : 'Stripe no configurado. Usa PayPal abajo.',

        )

        setLoadingPlan(null)

      }

    }

  }



  const startPayPal = async (plan: 'monthly' | 'annual') => {

    if (!user) {

      requireLogin()

      return

    }



    setPaypalLoading(plan)

    setError(null)

    setPaypalMessage(null)



    try {

      const result = await requestPayPalProFn({ data: { plan } })

      const amount = plan === 'annual' ? 3000 : 300

      window.open(

        `https://paypal.me/${PAYPAL_USER}/${amount.toFixed(2)}MXN`,

        '_blank',

        'noopener,noreferrer',

      )

      setPaypalMessage(result.message)

    } catch (paypalError) {

      setError(paypalError instanceof Error ? paypalError.message : 'No se pudo registrar la solicitud PayPal')

    } finally {

      setPaypalLoading(null)

    }

  }



  return (

    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">

      <div className="cn-glass w-full max-w-lg rounded-2xl border border-amber-500/25 shadow-2xl">

        <div className="flex items-center justify-between border-b border-amber-500/15 px-6 py-4">

          <div className="flex items-center gap-2">

            <Crown className="text-amber-400" size={20} />

            <h3 className="text-lg font-bold text-white">ContacNeed PRO</h3>

          </div>

          <button type="button" onClick={onClose} aria-label="Cerrar modal" className="text-purple-200">

            <X size={18} />

          </button>

        </div>



        <div className="space-y-4 px-6 py-5">

          {isPro ? (
            <>
              <p className="rounded-xl border border-emerald-400/30 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-100">
                Ya tienes ContacNeed PRO activo. Usa &quot;Mi anuncio PRO&quot; en el menú lateral para publicar en el Espacio PRO.
              </p>
              <p className="text-xs text-purple-200/70">
                Si cancelas la renovación, conservas el acceso íntegro hasta el fin del periodo que ya pagaste. No se
                renueva sin un pago exitoso (salvo membresía permanente otorgada por el propietario).
              </p>
              {cancelMessage && (
                <p className="rounded-xl border border-amber-400/30 bg-amber-950/30 px-3 py-2 text-sm text-amber-100">
                  {cancelMessage}
                </p>
              )}
              {error && (
                <p className="rounded-xl border border-red-400/30 bg-red-950/40 px-3 py-2 text-sm text-red-200">
                  {error}
                </p>
              )}
              <button
                type="button"
                disabled={cancelLoading}
                onClick={async () => {
                  setCancelLoading(true)
                  setError(null)
                  setCancelMessage(null)
                  try {
                    const result = await cancelSubscriptionAtPeriodEndFn({ data: {} })
                    const until = result.accessUntil
                      ? new Date(result.accessUntil).toLocaleDateString('es-MX', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })
                      : null
                    setCancelMessage(
                      until
                        ? `${result.message} Acceso hasta el ${until}.`
                        : result.message,
                    )
                  } catch (cancelError) {
                    setError(
                      cancelError instanceof Error
                        ? cancelError.message
                        : 'No se pudo cancelar la renovación',
                    )
                  } finally {
                    setCancelLoading(false)
                  }
                }}
                className="w-full rounded-xl border border-rose-400/40 bg-rose-950/40 py-3 text-sm font-semibold text-rose-100 hover:bg-rose-900/40 disabled:opacity-50"
              >
                {cancelLoading ? 'Cancelando renovación…' : 'Cancelar renovación automática'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  setError(null)
                  try {
                    const portal = await createBillingPortalSessionFn()
                    window.location.href = portal.url
                  } catch (portalError) {
                    setError(
                      portalError instanceof Error
                        ? portalError.message
                        : 'No se pudo abrir el portal de facturación',
                    )
                  }
                }}
                className="w-full rounded-xl border border-purple-400/30 bg-purple-950/40 py-2.5 text-sm font-medium text-purple-100"
              >
                Abrir portal de facturación Stripe
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3 text-sm font-bold text-slate-950"
              >
                Entendido
              </button>
            </>
          ) : (
          <>
          <p className="text-sm text-purple-200/80">
            Desbloquea chat en vivo, Google Maps GPS, 30 publicaciones diarias, informes de mercado y anuncio PRO.
          </p>

          <a
            href="/circulo-cms-plus"
            className="block rounded-xl border border-amber-400/35 bg-amber-950/25 px-3 py-2 text-sm text-amber-100 transition hover:bg-amber-900/30"
          >
            ¿Quieres el club completo (salud + Nexus + IA VIAM + Video Diamante)? Mira{' '}
            <span className="font-bold underline">Círculo CMS-Plus</span> desde $499.
          </a>

          <PlanComparison compact />



          {!user && (

            <p className="rounded-xl border border-amber-400/30 bg-amber-950/30 px-3 py-2 text-sm text-amber-200">

              Inicia sesión antes de pagar para activar PRO en tu cuenta.

            </p>

          )}



          <div className="grid gap-3 sm:grid-cols-2">

            <PlanCard

              title="Plan Mensual"

              price="MXN $300"

              loading={loadingPlan === 'monthly'}

              paypalLoading={paypalLoading === 'monthly'}

              disabled={loadingPlan !== null || paypalLoading !== null}

              onStripe={() => startStripe('monthly')}

              onPayPal={() => startPayPal('monthly')}

            />

            <PlanCard

              title="Plan Anual"

              price="MXN $3,000"

              subtitle="2 meses de regalo"

              loading={loadingPlan === 'annual'}

              paypalLoading={paypalLoading === 'annual'}

              disabled={loadingPlan !== null || paypalLoading !== null}

              onStripe={() => startStripe('annual')}

              onPayPal={() => startPayPal('annual')}

            />

          </div>



          {paypalMessage && (

            <p className="rounded-xl border border-emerald-400/30 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-200">

              {paypalMessage}

            </p>

          )}



          {error && (

            <p className="rounded-xl border border-red-400/30 bg-red-950/40 px-3 py-2 text-sm text-red-200">

              {error}

            </p>

          )}
          </>
          )}

        </div>

      </div>

    </div>

  )

}



function PlanCard({

  title,

  price,

  subtitle,

  loading,

  paypalLoading,

  disabled,

  onStripe,

  onPayPal,

}: {

  title: string

  price: string

  subtitle?: string

  loading: boolean

  paypalLoading: boolean

  disabled: boolean

  onStripe: () => void

  onPayPal: () => void

}) {

  return (

    <div className="rounded-2xl border border-purple-500/25 bg-slate-900/50 p-4">

      <p className="text-sm font-bold text-white">{title}</p>

      {subtitle && <p className="text-xs text-amber-300/80">{subtitle}</p>}

      <p className="mt-2 text-lg font-black text-amber-400">{price}</p>

      <button

        type="button"

        onClick={onStripe}

        disabled={disabled}

        className="mt-3 w-full rounded-xl bg-purple-600 py-2 text-xs font-bold text-white hover:bg-purple-500 disabled:opacity-50"

      >

        {loading ? 'Redirigiendo...' : 'Pagar con Stripe'}

      </button>

      <button

        type="button"

        onClick={onPayPal}

        disabled={disabled}

        className="mt-2 w-full rounded-xl border border-amber-400/40 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/10 disabled:opacity-50"

      >

        {paypalLoading ? 'Registrando...' : 'Pagar con PayPal'}

      </button>

    </div>

  )

}


