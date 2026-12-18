import { useQuery } from '@tanstack/react-query'
import { esRefPrivada } from '../lib/private-media'
import { firmarMedioPrivadoFn } from '../server/private-media.functions'

export function useMedioAccesible(src: string | null | undefined) {
  const privada = Boolean(src && esRefPrivada(src))
  const query = useQuery({
    queryKey: ['medio-privado', src],
    enabled: privada,
    queryFn: () => firmarMedioPrivadoFn({ data: { ref: String(src) } }),
    staleTime: 4 * 60 * 1000,
  })

  if (!src) return { url: null as string | null, loading: false, error: null as string | null }
  if (!privada) return { url: src, loading: false, error: null }
  return {
    url: query.data?.url ?? null,
    loading: query.isLoading,
    error: query.error instanceof Error ? query.error.message : query.isError ? 'No se pudo abrir el archivo' : null,
  }
}

export function AudioPrivado({ src, className }: { src: string; className?: string }) {
  const medio = useMedioAccesible(src)
  if (medio.loading) {
    return <p className="text-[11px] text-slate-400">Abriendo audio privado…</p>
  }
  if (!medio.url) {
    return <p className="text-[11px] text-rose-300">{medio.error || 'Audio no disponible'}</p>
  }
  return <audio controls preload="none" src={medio.url} className={className || 'h-9 w-full'} />
}
