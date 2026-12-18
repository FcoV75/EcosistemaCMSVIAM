import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, FileText, Paperclip, Send, Wifi, WifiOff, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { cloudinaryPdfDeliveryUrl } from '../lib/cloudinary-upload'
import { uploadArchivoPrivado } from '../lib/private-upload'
import { esRefPrivada } from '../lib/private-media'
import { useMedioAccesible } from './MedioPrivado'
import { chatRoomId, getSupabaseBrowserClient } from '../lib/supabase.browser'
import { getSupabaseBrowserSessionFn } from '../server/auth.functions'
import {
  getConversationFn,
  markMessageReadFn,
  sendMessageFn,
} from '../server/social.functions'
import { FormattedTextArea } from './FormattedTextArea'
import { LinkifiedText } from './LinkifiedText'
import { PostMedia } from './PostMedia'

const MAX_CHAT_ATTACHMENT_BYTES = 20 * 1024 * 1024

type ChatAttachment = {
  url: string
  mimeType: string | null
  fileName: string | null
  sizeBytes: number | null
}

type ChatMessage = {
  id: string
  remitente_id: string
  destinatario_id: string
  asunto: string | null
  cuerpo: string
  tipo: string
  leido: boolean
  created_at: string
  mine: boolean
  url_adjunto?: string | null
  tipo_mime?: string | null
  nombre_archivo?: string | null
  tamanio_bytes?: number | null
}

type RealtimeChatProps = {
  peerId: string
  myUserId: string
  peerName: string
  peerAvatar: string | null
  peerOnlineApprox?: boolean
}

function isConversationMessage(
  row: { remitente_id: string; destinatario_id: string },
  myUserId: string,
  peerId: string,
) {
  return (
    (row.remitente_id === myUserId && row.destinatario_id === peerId) ||
    (row.remitente_id === peerId && row.destinatario_id === myUserId)
  )
}

function formatBytes(bytes: number | null | undefined) {
  if (!bytes || bytes <= 0) return null
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function attachmentFromRow(row: {
  url_adjunto?: string | null
  tipo_mime?: string | null
  nombre_archivo?: string | null
  tamanio_bytes?: number | null
}): ChatAttachment | null {
  if (!row.url_adjunto) return null
  return {
    url: row.url_adjunto,
    mimeType: row.tipo_mime ?? null,
    fileName: row.nombre_archivo ?? null,
    sizeBytes: row.tamanio_bytes ?? null,
  }
}

function ChatAttachmentView({
  attachment,
  mine,
}: {
  attachment: ChatAttachment
  mine: boolean
}) {
  const medio = useMedioAccesible(attachment.url)
  const mime = attachment.mimeType ?? ''
  const src = medio.url || ''
  const isPdf =
    mime === 'application/pdf' || /\.pdf(\?|$)/i.test(attachment.url) || /\.pdf$/i.test(attachment.fileName || '')
  const isImage =
    !isPdf &&
    (mime.startsWith('image/') || /\.(gif|jpe?g|png|webp)(\?|$)/i.test(src || attachment.fileName || ''))
  const isVideo =
    !mime.startsWith('audio/') &&
    (mime.startsWith('video/') || /\.(mp4|mov|webm)(\?|$)/i.test(src || attachment.fileName || ''))
  const isAudio = mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|webm)(\?|$)/i.test(attachment.fileName || src)

  if (medio.loading) {
    return <p className="mt-2 text-[11px] text-purple-200/70">Abriendo adjunto privado…</p>
  }
  if (esRefPrivada(attachment.url) && !src) {
    return <p className="mt-2 text-[11px] text-rose-300">{medio.error || 'Adjunto no disponible'}</p>
  }

  if (isImage || isVideo) {
    return (
      <div className="mt-2 overflow-hidden rounded-xl">
        <PostMedia mediaUrl={src} mediaType={isVideo ? 'video' : undefined} compact />
      </div>
    )
  }

  if (isAudio) {
    return (
      <div className="mt-2">
        <audio controls src={src} className="w-full max-w-xs" preload="metadata" />
        {attachment.fileName ? (
          <p className={`mt-1 truncate text-[11px] ${mine ? 'text-slate-700' : 'text-purple-300/70'}`}>
            {attachment.fileName}
          </p>
        ) : null}
      </div>
    )
  }

  const sizeLabel = formatBytes(attachment.sizeBytes)
  const href = isPdf && !esRefPrivada(attachment.url) ? cloudinaryPdfDeliveryUrl(src) : src
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      download={attachment.fileName || undefined}
      className={`mt-2 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
        mine
          ? 'border-slate-800/30 bg-black/10 text-slate-900 hover:bg-black/15'
          : 'border-purple-500/30 bg-slate-950/50 text-amber-100 hover:border-amber-400/40'
      }`}
    >
      <FileText size={16} />
      <span className="min-w-0 flex-1 truncate">
        {attachment.fileName || (isPdf ? 'PDF adjunto' : 'Documento adjunto')}
        {sizeLabel ? ` · ${sizeLabel}` : ''}
      </span>
    </a>
  )
}

export function RealtimeChat({
  peerId,
  myUserId,
  peerName,
  peerAvatar,
  peerOnlineApprox,
}: RealtimeChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [text, setText] = useState('')
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadReady, setUploadReady] = useState<ChatAttachment | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [liveConnected, setLiveConnected] = useState(false)
  const [peerInChat, setPeerInChat] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const uploadPromiseRef = useRef<Promise<ChatAttachment> | null>(null)
  const uploadTokenRef = useRef(0)

  useEffect(() => {
    let cancelled = false
    getConversationFn({ data: peerId }).then((data) => {
      if (!cancelled) setMessages(data.messages as ChatMessage[])
    })
    return () => {
      cancelled = true
    }
  }, [peerId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl)
    }
  }, [pendingPreviewUrl])

  useEffect(() => {
    let cancelled = false
    let channel: ReturnType<ReturnType<typeof getSupabaseBrowserClient>['channel']> | null = null

    async function connectRealtime() {
      const supabase = getSupabaseBrowserClient()
      const session = await getSupabaseBrowserSessionFn()
      if (session) {
        await supabase.auth.setSession({
          access_token: session.access_token,
          refresh_token: session.refresh_token,
        })
      }

      if (cancelled) return

      const room = chatRoomId(myUserId, peerId)
      channel = supabase
        .channel(`chat:${room}`, { config: { presence: { key: myUserId } } })
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'mensajes' },
          (payload) => {
            const row = payload.new as ChatMessage & {
              remitente_id: string
              destinatario_id: string
            }

            if (!isConversationMessage(row, myUserId, peerId)) return

            setMessages((prev) => {
              if (prev.some((m) => m.id === row.id)) return prev
              return [
                ...prev,
                {
                  id: row.id,
                  remitente_id: row.remitente_id,
                  destinatario_id: row.destinatario_id,
                  asunto: row.asunto,
                  cuerpo: row.cuerpo,
                  tipo: row.tipo,
                  leido: row.leido,
                  created_at: row.created_at,
                  url_adjunto: row.url_adjunto ?? null,
                  tipo_mime: row.tipo_mime ?? null,
                  nombre_archivo: row.nombre_archivo ?? null,
                  tamanio_bytes: row.tamanio_bytes ?? null,
                  mine: row.remitente_id === myUserId,
                },
              ]
            })

            if (row.destinatario_id === myUserId) {
              markMessageReadFn({ data: { id: row.id } }).catch(() => {})
            }
          },
        )
        .on('presence', { event: 'sync' }, () => {
          if (!channel) return
          const state = channel.presenceState()
          setPeerInChat(Boolean(state[peerId]?.length))
        })
        .subscribe(async (status) => {
          setLiveConnected(status === 'SUBSCRIBED')
          if (status === 'SUBSCRIBED' && channel) {
            await channel.track({ online_at: new Date().toISOString() })
          }
        })
    }

    connectRealtime().catch(() => setLiveConnected(false))

    return () => {
      cancelled = true
      if (channel) {
        try {
          getSupabaseBrowserClient().removeChannel(channel)
        } catch {
          /* Safari privado / cliente no disponible */
        }
      }
    }
  }, [myUserId, peerId])

  const clearPendingFile = () => {
    uploadTokenRef.current += 1
    uploadPromiseRef.current = null
    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl)
    setPendingFile(null)
    setPendingPreviewUrl(null)
    setUploadReady(null)
    setUploadError(null)
    setUploading(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  const handlePickFile = (file: File | null) => {
    if (!file) return
    if (file.size > MAX_CHAT_ATTACHMENT_BYTES) {
      alert('El archivo debe pesar máximo 20 MB.')
      return
    }
    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl)
    setPendingFile(file)
    setUploadReady(null)
    setUploadError(null)
    if (file.type.startsWith('image/') || file.type.startsWith('video/')) {
      setPendingPreviewUrl(URL.createObjectURL(file))
    } else {
      setPendingPreviewUrl(null)
    }

    // Subir en cuanto se elige el archivo (no esperar a Enviar).
    const token = ++uploadTokenRef.current
    setUploading(true)
    const promise = (async (): Promise<ChatAttachment> => {
      const url = await uploadArchivoPrivado(file, 'chat', peerId)
      return {
        url,
        mimeType: file.type || null,
        fileName: file.name || null,
        sizeBytes: file.size,
      }
    })()
    uploadPromiseRef.current = promise
    void promise
      .then((adjunto) => {
        if (uploadTokenRef.current !== token) return
        setUploadReady(adjunto)
        setUploading(false)
      })
      .catch((error) => {
        if (uploadTokenRef.current !== token) return
        setUploading(false)
        setUploadError(error instanceof Error ? error.message : 'No se pudo subir el archivo')
      })
  }

  const sendMutation = useMutation({
    mutationFn: async (payload: {
      cuerpo: string
      file: File | null
      tempId: string
      localPreviewUrl: string | null
    }) => {
      let adjunto: ChatAttachment | null = null
      if (payload.file) {
        if (uploadReady) {
          adjunto = uploadReady
        } else if (uploadPromiseRef.current) {
          setUploading(true)
          try {
            adjunto = await uploadPromiseRef.current
          } finally {
            setUploading(false)
          }
        } else {
          setUploading(true)
          try {
            const url = await uploadArchivoPrivado(payload.file, 'chat', peerId)
            adjunto = {
              url,
              mimeType: payload.file.type || null,
              fileName: payload.file.name || null,
              sizeBytes: payload.file.size,
            }
          } finally {
            setUploading(false)
          }
        }
      }

      const result = await sendMessageFn({
        data: {
          destinatarioId: peerId,
          cuerpo: payload.cuerpo,
          tipo: 'general',
          adjunto: adjunto
            ? {
                url: adjunto.url,
                mimeType: adjunto.mimeType,
                fileName: adjunto.fileName,
                sizeBytes: adjunto.sizeBytes,
              }
            : null,
        },
      })

      return {
        result,
        cuerpo: payload.cuerpo || (adjunto ? '📎' : ''),
        adjunto,
        tempId: payload.tempId,
      }
    },
    onMutate: (payload) => {
      const optimisticAdjunto = uploadReady
      setMessages((prev) => [
        ...prev,
        {
          id: payload.tempId,
          remitente_id: myUserId,
          destinatario_id: peerId,
          asunto: null,
          cuerpo: payload.cuerpo || (payload.file ? '📎' : ''),
          tipo: 'general',
          leido: false,
          created_at: new Date().toISOString(),
          mine: true,
          url_adjunto: optimisticAdjunto?.url ?? payload.localPreviewUrl,
          tipo_mime: optimisticAdjunto?.mimeType ?? payload.file?.type ?? null,
          nombre_archivo: optimisticAdjunto?.fileName ?? payload.file?.name ?? null,
          tamanio_bytes: optimisticAdjunto?.sizeBytes ?? payload.file?.size ?? null,
        },
      ])
      setText('')
    },
    onSuccess: ({ result, cuerpo, adjunto, tempId }) => {
      if (!result.id) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId))
        clearPendingFile()
        return
      }
      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== tempId && m.id !== result.id)
        const fromServer = result.adjunto
        return [
          ...withoutTemp,
          {
            id: result.id,
            remitente_id: myUserId,
            destinatario_id: peerId,
            asunto: null,
            cuerpo,
            tipo: 'general',
            leido: false,
            created_at: new Date().toISOString(),
            mine: true,
            url_adjunto: fromServer?.url ?? adjunto?.url ?? null,
            tipo_mime: fromServer?.mimeType ?? adjunto?.mimeType ?? null,
            nombre_archivo: fromServer?.fileName ?? adjunto?.fileName ?? null,
            tamanio_bytes: fromServer?.sizeBytes ?? adjunto?.sizeBytes ?? null,
          },
        ]
      })
      // Liberar blob después de pintar la URL real
      window.setTimeout(() => clearPendingFile(), 0)
    },
    onError: (error, payload) => {
      setMessages((prev) => prev.filter((m) => m.id !== payload.tempId))
      alert(error instanceof Error ? error.message : 'No se pudo enviar')
    },
  })

  const handleSend = () => {
    const trimmed = text.trim()
    if ((!trimmed && !pendingFile) || sendMutation.isPending) return
    if (pendingFile && uploadError) {
      alert(uploadError)
      return
    }
    sendMutation.mutate({
      cuerpo: trimmed,
      file: pendingFile,
      tempId: `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      localPreviewUrl: pendingPreviewUrl,
    })
  }

  const avatar = peerAvatar?.trim() || `https://i.pravatar.cc/80?u=${peerId}`
  const showLiveBadge = peerInChat || peerOnlineApprox
  const canSend =
    Boolean(text.trim() || pendingFile) && !sendMutation.isPending && !uploadError

  return (
    <div className="flex h-[min(72vh,640px)] flex-col overflow-hidden rounded-2xl border border-purple-500/25 bg-slate-950/50">
      <div className="flex items-center gap-3 border-b border-purple-500/20 px-4 py-3">
        <Link
          to="/mensajes"
          className="rounded-lg p-2 text-purple-200 transition hover:bg-purple-500/10 hover:text-white"
          aria-label="Volver a mensajes"
        >
          <ArrowLeft size={18} />
        </Link>
        <img src={avatar} alt="" className="h-10 w-10 rounded-full object-cover" />
        <div className="min-w-0 flex-1">
          <Link to="/u/$userId" params={{ userId: peerId }} className="truncate font-bold text-white hover:text-amber-200">
            {peerName}
          </Link>
          <p className="flex items-center gap-2 text-xs text-purple-300/70">
            {liveConnected ? (
              <>
                <Wifi size={12} className="text-emerald-400" />
                Chat en vivo activo
              </>
            ) : (
              <>
                <WifiOff size={12} />
                Conectando...
              </>
            )}
            {showLiveBadge && (
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                {peerInChat ? 'En el chat' : 'En línea'}
              </span>
            )}
          </p>
        </div>
      </div>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <p className="text-center text-sm text-purple-200/50">
            Aún no hay mensajes. Escribe o adjunta un archivo para iniciar.
          </p>
        )}
        {messages.map((msg) => {
          const attachment = attachmentFromRow(msg)
          const showText = msg.cuerpo && msg.cuerpo !== '📎'
          return (
            <div key={msg.id} className={`flex ${msg.mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                  msg.mine
                    ? 'rounded-br-md bg-amber-500 text-slate-950'
                    : 'rounded-bl-md border border-purple-500/20 bg-slate-900/80 text-purple-50'
                }`}
              >
                {msg.asunto && (
                  <p className={`mb-1 text-xs font-bold ${msg.mine ? 'text-slate-800' : 'text-amber-200/90'}`}>
                    {msg.asunto}
                  </p>
                )}
                {showText ? (
                  <p className="whitespace-pre-wrap break-words">
                    <LinkifiedText text={msg.cuerpo} />
                  </p>
                ) : null}
                {attachment ? <ChatAttachmentView attachment={attachment} mine={msg.mine} /> : null}
                <p className={`mt-1 text-[10px] ${msg.mine ? 'text-slate-700' : 'text-purple-400/70'}`}>
                  {new Date(msg.created_at).toLocaleTimeString('es-MX', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-purple-500/20 p-3">
        {pendingFile ? (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
            <Paperclip size={14} />
            <span className="min-w-0 flex-1 truncate">
              {pendingFile.name}
              {formatBytes(pendingFile.size) ? ` · ${formatBytes(pendingFile.size)}` : ''}
            </span>
            <button
              type="button"
              onClick={clearPendingFile}
              className="rounded-lg p-1 hover:bg-white/10"
              aria-label="Quitar adjunto"
            >
              <X size={14} />
            </button>
          </div>
        ) : null}
        {pendingPreviewUrl ? (
          <div className="mb-2 overflow-hidden rounded-xl border border-purple-500/20">
            {pendingFile?.type.startsWith('video/') ? (
              <video src={pendingPreviewUrl} controls className="max-h-40 w-full object-contain" />
            ) : (
              <img src={pendingPreviewUrl} alt="" className="max-h-40 w-full object-contain" />
            )}
          </div>
        ) : null}

        <div className="flex items-end gap-2">
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip"
            onChange={(e) => handlePickFile(e.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={sendMutation.isPending}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-purple-500/30 text-purple-100 hover:bg-white/5 disabled:opacity-50"
            aria-label="Adjuntar archivo"
            title="Imagen, GIF, video, audio o documento"
          >
            <Paperclip size={18} />
          </button>
          <FormattedTextArea
            rows={2}
            value={text}
            onChange={setText}
            tone="dark"
            wrapperClassName="min-w-0 flex-1"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSend()
              }
            }}
            placeholder="Escribe un mensaje o adjunta un archivo…"
            className="min-h-[44px] w-full resize-none rounded-xl border border-purple-500/25 bg-slate-900/70 px-3 py-2 text-sm text-white"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={!canSend}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-slate-950 disabled:opacity-50"
            aria-label="Enviar"
          >
            <Send size={18} />
          </button>
        </div>
        <p className="mt-1 text-[10px] text-purple-400/60">
          {uploadError
            ? uploadError
            : uploading
              ? 'Subiendo archivo en segundo plano… ya puedes enviar'
              : uploadReady
                ? 'Adjunto listo · Enter enviar · Shift+Enter nueva línea'
                : 'Enter enviar · Shift+Enter nueva línea · Adjuntos hasta 20 MB'}
        </p>
      </div>
    </div>
  )
}
