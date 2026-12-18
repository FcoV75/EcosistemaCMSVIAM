import { Link } from '@tanstack/react-router'

export function NotFoundEs() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-950 px-4 text-white">
      <div className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-slate-900/80 p-8 text-center">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-300/80">ContacNeed</p>
        <h1 className="mt-2 text-2xl font-black">Página no encontrada</h1>
        <p className="mt-2 text-sm text-purple-100/80">
          Esa dirección no existe en ContacNeed. Vuelve a la pizarra para seguir en la red.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950"
        >
          Volver a la pizarra
        </Link>
      </div>
    </div>
  )
}
