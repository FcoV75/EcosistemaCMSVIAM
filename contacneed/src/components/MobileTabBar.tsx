import { Link, useRouterState } from '@tanstack/react-router'
import { HeartPulse, Mail, Menu, Stethoscope, Users, Wallet } from 'lucide-react'

const TABS = [
  { to: '/grupos', label: 'Grupos', icon: Users },
  { to: '/vida-diaria', label: 'Vida', icon: HeartPulse },
  { to: '/expediente-clinico', label: 'Expediente', icon: Stethoscope },
  { to: '/tu-contador-privado', label: 'Contador', icon: Wallet },
  { to: '/mensajes', label: 'Mensajes', icon: Mail },
] as const

type MobileTabBarProps = {
  onOpenMenu: () => void
}

export function MobileTabBar({ onOpenMenu }: MobileTabBarProps) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-amber-500/25 bg-slate-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul className="grid grid-cols-6">
        {TABS.map((tab) => {
          const Icon = tab.icon
          const active = pathname === tab.to || pathname.startsWith(`${tab.to}/`)
          return (
            <li key={tab.to}>
              <Link
                to={tab.to}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold ${
                  active ? 'text-amber-300' : 'text-purple-100/80'
                }`}
              >
                <Icon size={18} aria-hidden />
                {tab.label}
              </Link>
            </li>
          )
        })}
        <li>
          <button
            type="button"
            onClick={onOpenMenu}
            className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold text-purple-100/80"
            aria-label="Abrir menú"
          >
            <Menu size={18} aria-hidden />
            Menú
          </button>
        </li>
      </ul>
    </nav>
  )
}
