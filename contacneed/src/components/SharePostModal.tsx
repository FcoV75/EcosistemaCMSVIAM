import { Check, Copy, Share2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { buildSharePayload, SHARE_CHANNELS, type ShareChannel } from '../lib/share-post'
import { registerShareFn } from '../server/posts.functions'

const PREFS_KEY = 'contacneed-share-prefs-v1'

type SharePostModalProps = {
  open: boolean
  onClose: () => void
  postId: string
  excerpt: string
  onShared?: (shares: number) => void
}

function loadPreferredIds(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    if (!Array.isArray(parsed)) return []
    const allowed = new Set(SHARE_CHANNELS.map((c) => c.id))
    return parsed.filter((id): id is string => typeof id === 'string' && allowed.has(id))
  } catch {
    return []
  }
}

function savePreferredIds(ids: string[]) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(ids))
  } catch {
    /* ignore quota */
  }
}

export function SharePostModal({ open, onClose, postId, excerpt, onShared }: SharePostModalProps) {
  const [copied, setCopied] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [sharingMany, setSharingMany] = useState(false)

  useEffect(() => {
    if (!open) return
    const prefs = loadPreferredIds()
    setSelected(prefs.length > 0 ? prefs : [])
    setHint(null)
    setCopied(false)
  }, [open])

  const selectedChannels = useMemo(
    () => SHARE_CHANNELS.filter((c) => selected.includes(c.id)),
    [selected],
  )

  if (!open) return null

  const { url, text, full } = buildSharePayload(postId, excerpt)

  const trackShare = async (canal: string) => {
    try {
      const result = await registerShareFn({ data: { postId, canal } })
      if (typeof result.shares === 'number') onShared?.(result.shares)
    } catch {
      /* tracking best-effort */
    }
  }

  const toggleChannel = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const copyLink = async (canal = 'copy') => {
    try {
      await navigator.clipboard.writeText(full)
      setCopied(true)
      await trackShare(canal)
      setTimeout(() => setCopied(false), 2000)
      return true
    } catch {
      alert('No se pudo copiar el enlace. Selecciónalo manualmente.')
      return false
    }
  }

  const openOne = async (channel: ShareChannel, { closeAfter = true }: { closeAfter?: boolean } = {}) => {
    setHint(channel.hint || null)
    if (channel.buildUrl) {
      const href = channel.buildUrl(url, text)
      await trackShare(channel.id)
      window.open(href, '_blank', 'noopener,noreferrer')
      if (closeAfter) onClose()
      return
    }
    const ok = await copyLink(channel.id)
    if (ok && channel.openAfterCopy) {
      window.open(channel.openAfterCopy, '_blank', 'noopener,noreferrer')
    }
    if (closeAfter) onClose()
  }

  const shareSelected = async () => {
    if (selectedChannels.length === 0) {
      setHint('Selecciona al menos una red (o usa compartir nativo abajo).')
      return
    }
    setSharingMany(true)
    savePreferredIds(selected)
    const needsCopy = selectedChannels.some((c) => !c.buildUrl)
    if (needsCopy) {
      await copyLink('multi_copy')
    }
    const hints = selectedChannels.map((c) => c.hint).filter(Boolean)
    if (hints.length) setHint(hints.join(' '))

    // Abrir intents uno tras otro; algunos navegadores bloquean popups múltiples.
    for (const channel of selectedChannels) {
      if (channel.buildUrl) {
        await trackShare(channel.id)
        window.open(channel.buildUrl(url, text), '_blank', 'noopener,noreferrer')
      } else if (channel.openAfterCopy) {
        await trackShare(channel.id)
        window.open(channel.openAfterCopy, '_blank', 'noopener,noreferrer')
      }
      await new Promise((r) => setTimeout(r, 180))
    }
    setSharingMany(false)
    onClose()
  }

  const nativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'ContacNeed', text, url })
        await trackShare('native')
        onClose()
        return
      } catch {
        /* user cancelled */
      }
    }
    await copyLink('native_fallback')
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center">
      <div className="cn-glass w-full max-w-md rounded-2xl border border-purple-500/25 shadow-2xl">
        <div className="flex items-center justify-between border-b border-purple-500/15 px-5 py-4">
          <div className="flex items-center gap-2">
            <Share2 size={18} className="text-amber-400" />
            <h3 className="font-bold text-white">Compartir publicación</h3>
          </div>
          <button type="button" onClick={onClose} className="text-purple-200">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <p className="text-sm text-purple-200/80">
            Marca las redes donde quieres publicar el enlace de ContacNeed y pulsa{' '}
            <strong className="text-amber-200">Compartir en seleccionadas</strong>. Guardamos tu
            selección en este dispositivo. Instagram/TikTok copian el enlace para pegarlo.
          </p>
          <p className="text-xs text-purple-200/55">
            Nota: las redes abren su propia ventana de publicación con el enlace listo. La publicación
            automática en tu muro (sin salir de ContacNeed) requiere conectar cuentas OAuth de Meta/X
            y se puede sumar después.
          </p>

          {hint && (
            <p className="rounded-lg border border-amber-400/25 bg-amber-950/30 px-3 py-2 text-xs text-amber-100">
              {hint}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {SHARE_CHANNELS.map((channel) => {
              const on = selected.includes(channel.id)
              return (
                <button
                  key={channel.id}
                  type="button"
                  onClick={() => toggleChannel(channel.id)}
                  onDoubleClick={() => void openOne(channel)}
                  className={`relative rounded-xl px-3 py-3 text-center text-sm font-bold text-white transition ${channel.color} ${
                    on ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-slate-950' : 'opacity-75 hover:opacity-100'
                  }`}
                  title="Clic: seleccionar · Doble clic: abrir solo esta"
                >
                  {on && (
                    <span className="absolute right-1.5 top-1.5 rounded-full bg-amber-400 p-0.5 text-slate-950">
                      <Check size={10} strokeWidth={3} />
                    </span>
                  )}
                  {channel.label}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            disabled={sharingMany || selected.length === 0}
            onClick={() => void shareSelected()}
            className="cn-btn-metallic w-full rounded-xl py-3 text-sm font-bold text-slate-950 disabled:opacity-50"
          >
            {sharingMany
              ? 'Abriendo redes...'
              : selected.length === 0
                ? 'Selecciona redes'
                : `Compartir en seleccionadas (${selected.length})`}
          </button>

          <button
            type="button"
            onClick={() => void copyLink()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-purple-500/30 bg-slate-900/60 py-3 text-sm font-semibold text-purple-100"
          >
            <Copy size={16} />
            {copied ? '¡Enlace copiado!' : 'Copiar enlace'}
          </button>

          <button
            type="button"
            onClick={() => void nativeShare()}
            className="w-full rounded-xl border border-amber-400/30 py-3 text-sm font-semibold text-amber-100 hover:bg-amber-500/10"
          >
            Compartir desde este dispositivo
          </button>
        </div>
      </div>
    </div>
  )
}
