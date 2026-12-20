/* Video Diamante — Motor VIAM v2 */

const LIMITES = {
    gratuito: { maxSeg: 8, maxImg: 3, maxVid: 1, maxDia: 3, minSeg: 5, etiqueta: "Gratuito" },
    premium: { maxSeg: 3600, maxImg: 30, maxVid: 99, maxDia: 10, minSeg: 5, etiqueta: "Premium" },
    propietario: {
        maxSeg: 86400,
        maxImg: 9999,
        maxVid: 9999,
        maxDia: Number.POSITIVE_INFINITY,
        minSeg: 5,
        etiqueta: "Propietario"
    }
};

let isPremium = false;
let premiumMeta = { daysLeft: 0, status: "", permanent: false };
let audioFile = null;
let audioDuracionEst = 0;
let rielVozFile = null;
let rielFondoFile = null;
let duracionRielVoz = 0;
let duracionRielFondo = 0;
let nombrePistaEditado = false;
let portadaFile = null;
let cierreFile = null;
let mediaItems = [];
let objectUrls = [];
let letraGuardada = "";
let letraSegmentos = [];
let letraPalabras = [];
/** Subtítulos separados: riel 1 locución vs riel 2 canción. */
let letraLocucion = "";
let letraLocucionSegmentos = [];
let letraLocucionPalabras = [];
let letraFondo = "";
let letraFondoSegmentos = [];
let letraFondoPalabras = [];
let imagenEstudioBlob = null;
let letraEstudioGenerada = "";
let midiEstudioBlob = null;
let midiEstudioAudioFile = null;
let vozEstudioAudioFile = null;
let clipEstudioBlob = null;
let clipEstudioTipo = "imagen";
/** Última placa del clip (base64) para reintento I2V sin regenerar imagen. */
let clipEstudioPlacaB64 = null;
let clipEstudioPlacaMime = "image/jpeg";
/** Cancela una generación de clip anterior si el usuario pulsa otra vez. */
let clipEstudioAbort = null;
let clipEstudioGen = 0;
let previewMovImg = null;
let previewMovRaf = 0;
let previewMovPizarraGen = 0;
let movimientoPendienteRender = 0;
let accessToken = localStorage.getItem("video_diamante_access_token") || "";

const LIMITES_ESTUDIO = { gratuito: 5, premium: 20, propietario: Number.POSITIVE_INFINITY };
const LIMITES_VOZ = {
    gratuito: { maxSeg: 8, maxDia: 3 },
    premium: { maxSeg: 240, maxDia: 20 },
    propietario: { maxSeg: Number.POSITIVE_INFINITY, maxDia: Number.POSITIVE_INFINITY }
};
const LIMITES_MOVIMIENTO = { gratuito: 5, premium: 30, propietario: Number.POSITIVE_INFINITY };
const LIMITES_CLIP = {
    gratuito: { minSeg: 5, maxSeg: 8, maxDia: 1 },
    premium: { minSeg: 5, maxSeg: 12, maxDia: 5 },
    propietario: { minSeg: 5, maxSeg: 60, maxDia: Number.POSITIVE_INFINITY }
};
const ESTILOS_MOVIMIENTO_UI = [
    ["zoom_in", "Zoom adentro"],
    ["zoom_out", "Zoom afuera"],
    ["pan_derecha", "Paneo derecha"],
    ["pan_izquierda", "Paneo izquierda"],
    ["pan_arriba", "Paneo arriba"],
    ["pan_abajo", "Paneo abajo"],
    ["zoom_in_derecha", "Zoom + paneo derecha"],
    ["zoom_in_izquierda", "Zoom + paneo izquierda"],
    ["ken_burns", "Ken Burns diagonal"],
    ["zoom_out_izquierda", "Zoom afuera + izquierda"]
];
/** Netlify rechaza cuerpos ~>6 MB; margen amplio para multipart (campos + boundary). */
const LIMITE_SUBIDA_NETLIFY = 3.8 * 1024 * 1024;
/** A partir de este tamaño siempre se re-encodea el audio antes de subir. */
const UMBRAL_COMPRESION_AUDIO = 2.2 * 1024 * 1024;

const $ = (sel) => document.querySelector(sel);

function guardarAccessToken(token) {
    if (!token) return;
    accessToken = token;
    localStorage.setItem("video_diamante_access_token", token);
}

function authHeaders(extra = {}) {
    const headers = { ...extra };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    return headers;
}

function tokenPareceVigente(token) {
    if (!token) return false;
    try {
        const bodyB64 = token.split(".")[0];
        const json = JSON.parse(atob(bodyB64.replace(/-/g, "+").replace(/_/g, "/")));
        return json.exp > Math.floor(Date.now() / 1000);
    } catch {
        return false;
    }
}

async function ensureAccessToken() {
    if (tokenPareceVigente(accessToken)) return;
    // Si hay código Premium/owner, renovar membresía — NUNCA bajar a guest free
    // (eso cortaba la voz a ~15–30 s aunque la UI dijera propietario).
    const codigo = localStorage.getItem("video_diamante_premium_code");
    if (codigo || isPremium || premiumMeta.permanent) {
        try {
            const r = await verificarMembresiaDetalle(codigo || null);
            if (r.ok && tokenPareceVigente(accessToken)) return;
        } catch (e) {
            console.warn("Renovación de membresía:", e?.message || e);
        }
        if (tokenPareceVigente(accessToken)) return;
    }
    try {
        const r = await fetch("/.netlify/functions/access-token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ product: "video_diamante_premium", tier: "free" })
        });
        const d = await r.json();
        if (d.accessToken) guardarAccessToken(d.accessToken);
        else console.warn("Token de acceso:", d.error || "no disponible");
    } catch (e) {
        console.warn("No se pudo obtener token de acceso:", e.message);
    }
}

function estudioUsoHoy() {
    const raw = localStorage.getItem(`vd_estudio_uso_${hoyKey()}`);
    let uso = { imagen: 0, letra: 0, voz: 0, clip: 0, movimiento: 0 };
    if (raw) {
        try { uso = { ...uso, ...JSON.parse(raw) }; } catch { /* ignore */ }
    }
    const legado = parseInt(localStorage.getItem(`vd_estudio_${hoyKey()}`) || "0", 10);
    if (!raw && legado > 0) uso.imagen = legado;
    return uso;
}

function guardarEstudioUso(uso) {
    localStorage.setItem(`vd_estudio_uso_${hoyKey()}`, JSON.stringify(uso));
    const gens = (uso.imagen || 0) + (uso.letra || 0);
    localStorage.setItem(`vd_estudio_${hoyKey()}`, String(gens));
}

function estudioGensHoy() {
    const u = estudioUsoHoy();
    return (u.imagen || 0) + (u.letra || 0);
}

function incrementarEstudioGens(tipo = "imagen") {
    const u = estudioUsoHoy();
    u[tipo] = (u[tipo] || 0) + 1;
    guardarEstudioUso(u);
    actualizarCuotaEstudio();
}

function esPropietario() {
    return !!(isPremium && premiumMeta.permanent);
}

function limiteEstudio() {
    if (esPropietario()) return LIMITES_ESTUDIO.propietario;
    return isPremium ? LIMITES_ESTUDIO.premium : LIMITES_ESTUDIO.gratuito;
}

function limitesVoz() {
    if (esPropietario()) return LIMITES_VOZ.propietario;
    return isPremium ? LIMITES_VOZ.premium : LIMITES_VOZ.gratuito;
}

function limiteMovimiento() {
    if (esPropietario()) return LIMITES_MOVIMIENTO.propietario;
    return isPremium ? LIMITES_MOVIMIENTO.premium : LIMITES_MOVIMIENTO.gratuito;
}

function limitesClip() {
    if (esPropietario()) return LIMITES_CLIP.propietario;
    return isPremium ? LIMITES_CLIP.premium : LIMITES_CLIP.gratuito;
}

function restarCuota(max, usado) {
    return Math.max(0, max - (usado || 0));
}

function actualizarCuotaEstudio() {
    const el = $("#status-estudio-cuota");
    const det = $("#cuotas-estudio-detalle");
    const uso = estudioUsoHoy();
    const maxEst = limiteEstudio();
    const restEst = restarCuota(maxEst, estudioGensHoy());
    if (el) {
        if (esPropietario()) {
            el.textContent = "Estudio IA propietario: sin límite diario de imágenes/discurso";
        } else {
            el.textContent = isPremium
                ? `Estudio IA Premium: ${restEst}/${maxEst} imágenes+discurso hoy`
                : `Imagen y discurso hoy: ${restEst}/${maxEst}`;
        }
    }
    if (det) {
        const v = limitesVoz();
        const c = limitesClip();
        if (esPropietario()) {
            det.innerHTML = `
                <span>🗣️ Voz ∞</span>
                <span>🎥 Movimiento ∞</span>
                <span>✨ Clip ∞</span>
            `;
        } else {
            det.innerHTML = `
                <span>🗣️ Voz ${restarCuota(v.maxDia, uso.voz)}/${v.maxDia}</span>
                <span>🎥 Movimiento ${restarCuota(limiteMovimiento(), uso.movimiento)}/${limiteMovimiento()}</span>
                <span>✨ Clip ${restarCuota(c.maxDia, uso.clip)}/${c.maxDia}</span>
            `;
        }
    }
    const stMov = $("#status-movimiento-estudio");
    if (stMov && !clipEstudioBlob) {
        stMov.textContent = esPropietario()
            ? "Propietario: movimiento Ken Burns sin cuota diaria."
            : `Cuota de movimiento al renderizar: ${restarCuota(limiteMovimiento(), uso.movimiento)}/${limiteMovimiento()} imágenes con Ken Burns hoy.`;
    }
}

function obtenerEscalaTexto() {
    const val = parseFloat($("#select-escala-texto")?.value || "6");
    return Math.max(1, Math.min(6, isNaN(val) ? 6 : val));
}

function actualizarPreviewTipografia() {
    const canvas = $("#canvas-preview-tipografia");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const escala = obtenerEscalaTexto();
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#1a1a1a";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(20, h - 70, w - 40, 50);

    const tamSub = Math.max(13, Math.round(8 + escala * 5.2));
    const tamEsc = Math.max(11, Math.round(7 + escala * 3.6));
    // Preview a escala relativa (canvas 640×120); el render usa 40×escala / 36×escala en 1280×720.
    const hintPx = `Render ≈ subtítulo ${Math.round(40 * escala)}px · escena ${Math.round(36 * escala)}px`;
    ctx.textAlign = "center";
    ctx.font = `bold ${tamSub}px Arial, sans-serif`;
    ctx.fillStyle = "#FFD700";
    const lineaSub = escala >= 5 ? "Subtítulo karaoke" : "Subtítulo karaoke — palabra resaltada";
    ctx.fillText(lineaSub, w / 2, h - 38);
    ctx.font = `${tamEsc}px Arial, sans-serif`;
    ctx.fillStyle = "#FFF";
    ctx.fillText("Texto de escena en la parte inferior", w / 2, h - 12);

    ctx.font = `bold ${Math.max(12, Math.round(38 * escala * 0.15))}px Arial`;
    ctx.fillStyle = "#D4AF37";
    ctx.fillText(`Escala ×${escala}`, w / 2, 28);
    ctx.font = "11px Arial, sans-serif";
    ctx.fillStyle = "#AAA";
    ctx.fillText(hintPx, w / 2, 48);
}

function etiquetaEstudioFn(fn) {
    if (fn.includes("imagen")) return "imagen";
    if (fn.includes("voz")) return "voz";
    if (fn.includes("clip")) return "clip";
    if (fn.includes("letra")) return "letra";
    if (fn.includes("director")) return "director";
    return "estudio";
}

async function fetchEstudio(endpoint, body, { timeoutMs, onStatus, signal, abortErrorMsg } = {}) {
    await ensureAccessToken();
    let fn = "estudio-imagen";
    if (endpoint.includes("letra")) fn = "estudio-letra";
    else if (endpoint.includes("voz")) fn = "estudio-voz";
    else if (endpoint.includes("clip")) fn = "estudio-clip";
    else if (endpoint.includes("director")) fn = "estudio-director";
    const que = etiquetaEstudioFn(fn);
    const ctrl = timeoutMs || signal ? new AbortController() : null;
    const timer = ctrl && timeoutMs ? setTimeout(() => ctrl.abort("timeout"), timeoutMs) : null;
    const onExternalAbort = () => ctrl?.abort("cancel");
    if (ctrl && signal) {
        if (signal.aborted) ctrl.abort("cancel");
        else signal.addEventListener("abort", onExternalAbort, { once: true });
    }
    try {
        const r2 = await fetch(`/.netlify/functions/${fn}`, {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify(body),
            signal: ctrl?.signal
        });
        const d2 = await parseEstudioResponse(r2, onStatus);
        return { ok: r2.ok && !d2?.error, data: d2 };
    } catch (err) {
        const msg = String(err?.message || err || "");
        if (err?.name === "AbortError" || /abort/i.test(msg)) {
            const cancelado = signal?.aborted || ctrl?.signal?.reason === "cancel";
            return {
                ok: false,
                data: {
                    error: cancelado
                        ? (abortErrorMsg || "Generación cancelada.")
                        : `La petición de ${que} tardó demasiado. Vuelve a intentar; a veces completa al segundo intento.`
                }
            };
        }
        if (/inactivity timeout|too much time has passed/i.test(msg)) {
            return {
                ok: false,
                data: {
                    error: `La conexión quedó en silencio al generar la ${que}. Vuelve a intentar; el Estudio ya envía pulsos para evitar cortes.`
                }
            };
        }
        throw err;
    } finally {
        if (timer) clearTimeout(timer);
        if (signal && onExternalAbort) signal.removeEventListener("abort", onExternalAbort);
    }
}

function textoDirectorStatus(d) {
    const dir = d?.director;
    const esGenerico = (t) => /continuidad temporal/i.test(String(t || ""));
    if (!dir) {
        if (d?.resumen && !esGenerico(d.resumen)) return ` · ${d.resumen}`;
        return "";
    }
    const inferencias = Array.isArray(dir.inferencias) ? dir.inferencias.filter((x) => !esGenerico(x)) : [];
    const res = (!esGenerico(dir.resumen_es) && dir.resumen_es) || (!esGenerico(d.resumen) && d.resumen) || inferencias[0] || "";
    return res ? ` · Director: ${res}` : "";
}

function puedeUsarEstudio() {
    if (esPropietario()) return true;
    if (estudioGensHoy() >= limiteEstudio()) {
        const msg = isPremium
            ? `Has usado tus ${limiteEstudio()} generaciones IA Premium de hoy. Mañana tendrás más disponibles.`
            : `Alcanzaste el límite de ${limiteEstudio()} generaciones IA por día en plan gratuito.`;
        if (isPremium) alert(msg);
        else mostrarUpgrade(msg);
        return false;
    }
    return true;
}

function puedeUsarVoz() {
    if (esPropietario()) return true;
    const lim = limitesVoz();
    if ((estudioUsoHoy().voz || 0) >= lim.maxDia) {
        const msg = `Límite de voz IA: ${lim.maxDia} tomas/día.`;
        if (isPremium) alert(msg);
        else mostrarUpgrade(`${msg} En Premium son 20 tomas de hasta 4 min.`);
        return false;
    }
    return true;
}

function puedeUsarClip() {
    if (esPropietario()) return true;
    const lim = limitesClip();
    if ((estudioUsoHoy().clip || 0) >= lim.maxDia) {
        const msg = `Límite de clip IA: ${lim.maxDia}/día.`;
        if (isPremium) alert(msg);
        else mostrarUpgrade(`${msg} En Premium son 5 clips de 5–12 s.`);
        return false;
    }
    return true;
}

function estiloMovimientoActual() {
    return $("#estudio-estilo-movimiento")?.value || "zoom_in";
}

/**
 * Estilos del panel Movimiento (Imagen + pizarra).
 * NUNCA llamar desde Clip IA: cruzaba zoom_in del menú Movimiento sobre fotos quietas
 * y fingía un “clip” que solo era Ken Burns.
 */
function estiloMovimientoDesdePrompt(prompt) {
    const p = String(prompt || "").toLowerCase();
    if (/zoom.{0,24}(afuera|out|atrás|atras|alej)/.test(p) || /alej(ando|amiento)/.test(p)) {
        return /izq|left/.test(p) ? "zoom_out_izquierda" : "zoom_out";
    }
    if (/paneo?.{0,16}(arriba|up|cielo)/.test(p)) return "pan_arriba";
    if (/paneo?.{0,16}(abajo|down|suelo)/.test(p)) return "pan_abajo";
    if (/paneo?.{0,16}(izq|left)/.test(p)) return "pan_izquierda";
    if (/paneo?.{0,16}(der|right)/.test(p)) return "pan_derecha";
    if (/diagonal|ken.?burns/.test(p)) return "ken_burns";
    if (/bail|danz|danc|actu|gira|camina|corre/.test(p)) return "ken_burns";
    if (/zoom|acerc|progresivo|acabando en|hacia el /.test(p)) {
        if (/izq|left/.test(p)) return "zoom_in_izquierda";
        if (/der|right/.test(p)) return "zoom_in_derecha";
        return "zoom_in";
    }
    return estiloMovimientoActual();
}

function movimientoPorDefecto() {
    return !!$("#chk-movimiento-nuevas")?.checked;
}

function detenerPreviewMovimientoEstudio() {
    if (previewMovRaf) {
        cancelAnimationFrame(previewMovRaf);
        previewMovRaf = 0;
    }
}

function animarPreviewMovimientoEstudio(ts) {
    const canvas = $("#canvas-preview-movimiento");
    if (!canvas || !previewMovImg) {
        previewMovRaf = 0;
        return;
    }
    const ctx = canvas.getContext("2d", { alpha: false });
    const cicloMs = 6500;
    const phase = (ts % (cicloMs * 2)) / cicloMs;
    const t = phase <= 1 ? phase : 2 - phase;
    dibujarKenBurnsCanvas(ctx, previewMovImg, t, canvas.width, canvas.height, estiloMovimientoActual());
    previewMovRaf = requestAnimationFrame(animarPreviewMovimientoEstudio);
}

function mostrarPreviewMovimiento(src) {
    const wrap = $("#preview-movimiento-estudio");
    const canvas = $("#canvas-preview-movimiento");
    const imgLegacy = $("#img-preview-movimiento");
    if (imgLegacy) imgLegacy.style.display = "none";
    if (!wrap || !canvas || !src) return;
    wrap.style.display = "block";
    const img = new Image();
    img.onload = () => {
        previewMovImg = img;
        detenerPreviewMovimientoEstudio();
        previewMovRaf = requestAnimationFrame(animarPreviewMovimientoEstudio);
        const st = $("#status-movimiento-estudio");
        if (st) {
            st.textContent = `Vista previa del estilo «${estiloMovimientoActual()}». Cambia el menú para ver otro movimiento.`;
        }
    };
    img.src = src;
}

function detenerPreviewsMovimientoPizarra() {
    previewMovPizarraGen += 1;
}

function iniciarPreviewMovimientoCelda(canvas, img, getEstilo) {
    if (!canvas || !img) return;
    const gen = previewMovPizarraGen;
    const ctx = canvas.getContext("2d", { alpha: false });
    const cicloMs = 6500;
    const tick = (ts) => {
        if (gen !== previewMovPizarraGen || !canvas.isConnected) return;
        const phase = (ts % (cicloMs * 2)) / cicloMs;
        const t = phase <= 1 ? phase : 2 - phase;
        dibujarKenBurnsCanvas(ctx, img, t, canvas.width, canvas.height, getEstilo() || "zoom_in");
        requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
}

function nombrePistaSucio(nombre) {
    const base = String(nombre || "").replace(/\.[^.]+$/, "").trim();
    if (!base) return true;
    if (/^(estudio-voz|estudio-midi|estudio-clip|estudio|audio[_-]?temp|pista)[-_\s]?\d*$/i.test(base)) return true;
    if (/^[\d_\-\s.]+$/.test(base)) return true;
    return base.length < 3;
}

function sugerirNombrePista(file, riel) {
    const crudo = String(file?.name || "");
    const base = crudo.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
    if (!nombrePistaSucio(crudo) && base.length >= 3) return base.slice(0, 80);
    return riel === "voz" ? "Locución VIAM" : "Pista VIAM";
}

function nombrePistaParaVideo() {
    const escrito = $("#nombre-pista-video")?.value?.trim();
    if (escrito) return escrito.slice(0, 80);
    if (rielFondoFile && !nombrePistaSucio(rielFondoFile.name)) {
        return sugerirNombrePista(rielFondoFile, "fondo");
    }
    if (rielVozFile) return sugerirNombrePista(rielVozFile, "voz");
    return "Pista VIAM";
}

function rellenarNombrePistaSiVacio(sugerido) {
    const el = $("#nombre-pista-video");
    if (!el || nombrePistaEditado) return;
    if (el.value.trim() && !nombrePistaSucio(el.value)) return;
    el.value = sugerido;
}

function mimeRecorderPreferido() {
    if (typeof MediaRecorder === "undefined") return "";
    const candidatos = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
    return candidatos.find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
}

function htmlOpcionesMovimiento(seleccionado) {
    const sel = seleccionado || "zoom_in";
    return ESTILOS_MOVIMIENTO_UI.map(([v, l]) => (
        `<option value="${v}"${v === sel ? " selected" : ""}>${l}</option>`
    )).join("");
}

function dibujarKenBurnsCanvas(ctx, img, t, w, h, estilo) {
    const te = Math.max(0, Math.min(1, t));
    const ease = 0.4 * te + 0.6 * (te * te * (3 - 2 * te));
    const factor = 1.62;
    const esPanPuro = estilo === "pan_derecha" || estilo === "pan_izquierda"
        || estilo === "pan_arriba" || estilo === "pan_abajo";
    let scale = factor;
    if (estilo === "zoom_out" || estilo === "zoom_out_izquierda") scale = factor - ease * (factor - 1);
    else if (!esPanPuro) scale = 1 + ease * (factor - 1);
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const imgRatio = iw / Math.max(1, ih);
    const canvasRatio = w / h;
    let dw;
    let dh;
    if (imgRatio > canvasRatio) {
        dh = h * scale;
        dw = dh * imgRatio;
    } else {
        dw = w * scale;
        dh = dw / imgRatio;
    }
    let x = (w - dw) / 2;
    let y = (h - dh) / 2;
    if (estilo === "pan_derecha" || estilo === "zoom_in_derecha" || estilo === "ken_burns") {
        x = (w - dw) * ease;
    } else if (estilo === "pan_izquierda" || estilo === "zoom_in_izquierda" || estilo === "zoom_out_izquierda") {
        x = (w - dw) * (1 - ease);
    }
    if (estilo === "pan_abajo") y = (h - dh) * ease;
    else if (estilo === "pan_arriba" || estilo === "ken_burns") y = (h - dh) * (1 - ease);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, x, y, dw, dh);
}

async function grabarClipKenBurns(imageBlob, duracionSeg, estilo) {
    const mime = mimeRecorderPreferido();
    if (!mime || typeof document.createElement("canvas").captureStream !== "function") {
        throw new Error("Este navegador no puede grabar el clip en video.");
    }
    const img = await createImageBitmap(imageBlob);
    const w = 1280;
    const h = 720;
    const fps = 24;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { alpha: false });
    const stream = canvas.captureStream(fps);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_400_000 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const terminado = new Promise((resolve, reject) => {
        rec.onstop = () => resolve(new Blob(chunks, { type: mime.split(";")[0] }));
        rec.onerror = () => reject(new Error("No se pudo grabar el movimiento del clip."));
    });
    const msPedido = Math.max(1000, Number(duracionSeg) * 1000);
    // MediaRecorder suele recortar ~1 s al parar; grabamos un margen y el t del zoom usa los segundos pedidos.
    const msGrabacion = msPedido + 900;
    rec.start(200);
    const inicio = performance.now();
    await new Promise((resolve) => {
        const tick = () => {
            const elapsed = performance.now() - inicio;
            const t = Math.min(1, elapsed / msPedido);
            dibujarKenBurnsCanvas(ctx, img, t, w, h, estilo || "zoom_in");
            if (elapsed >= msGrabacion) {
                try { rec.requestData(); } catch { /* ignore */ }
                rec.stop();
                resolve();
                return;
            }
            setTimeout(tick, 1000 / fps);
        };
        tick();
    });
    const blob = await terminado;
    if (!blob || blob.size < 8000) throw new Error("El clip de video quedó vacío.");
    return blob;
}

/** Morph entre placas de actuación — sin zoom Ken Burns (el sujeto cambia de pose/posición).
 * Hold corto en cada placa + crossfade breve = se lee la acción (pesca/lucha), no solo un dissolve. */
async function grabarClipSecuencia(blobs, duracionSeg) {
    const mime = mimeRecorderPreferido();
    if (!mime || typeof document.createElement("canvas").captureStream !== "function") {
        throw new Error("Este navegador no puede grabar el clip en video.");
    }
    if (!Array.isArray(blobs) || blobs.length < 2) {
        throw new Error("Secuencia insuficiente.");
    }
    const bitmaps = [];
    for (const b of blobs) bitmaps.push(await createImageBitmap(b));
    const w = 1280;
    const h = 720;
    const fps = 24;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { alpha: false });
    const stream = canvas.captureStream(fps);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_200_000 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const terminado = new Promise((resolve, reject) => {
        rec.onstop = () => resolve(new Blob(chunks, { type: mime.split(";")[0] }));
        rec.onerror = () => reject(new Error("No se pudo grabar la secuencia del clip."));
    });
    const msPedido = Math.max(2000, Number(duracionSeg) * 1000);
    const msGrabacion = msPedido + 900;
    const nSeg = bitmaps.length - 1;
    // 65% hold / 35% morph por segmento → acción legible cuadro a cuadro.
    const holdFrac = 0.65;
    rec.start(200);
    const inicio = performance.now();
    await new Promise((resolve) => {
        const tick = () => {
            const elapsed = performance.now() - inicio;
            const t = Math.min(0.999, elapsed / msPedido);
            const f = t * nSeg;
            const i0 = Math.min(nSeg - 1, Math.floor(f));
            const i1 = Math.min(bitmaps.length - 1, i0 + 1);
            const local = f - i0;
            let ease = 0;
            if (local > holdFrac) {
                const m = (local - holdFrac) / (1 - holdFrac);
                ease = m * m * (3 - 2 * m);
            }
            const a = bitmaps[i0];
            const b = bitmaps[i1];
            ctx.fillStyle = "#000";
            ctx.fillRect(0, 0, w, h);
            ctx.globalAlpha = 1;
            ctx.drawImage(a, 0, 0, w, h);
            if (ease > 0.01) {
                ctx.globalAlpha = ease;
                ctx.drawImage(b, 0, 0, w, h);
                ctx.globalAlpha = 1;
            }
            if (elapsed >= msGrabacion) {
                try { rec.requestData(); } catch { /* ignore */ }
                rec.stop();
                resolve();
                return;
            }
            setTimeout(tick, 1000 / fps);
        };
        tick();
    });
    for (const bm of bitmaps) bm.close?.();
    const blob = await terminado;
    if (!blob || blob.size < 8000) throw new Error("El clip de secuencia quedó vacío.");
    return blob;
}

function agregarMedioDesdeBlob(blob, nombre, tipoForzado, extra = {}) {
    const file = new File([blob], nombre || "estudio-viam.jpg", { type: blob.type || "image/jpeg" });
    agregarMedios([file], tipoForzado || "imagen", extra);
}

async function agregarImagenDesdeBase64(b64, mime) {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const blob = new Blob([arr], { type: mime || "image/jpeg" });
    agregarMedioDesdeBlob(blob, `estudio-${Date.now()}.jpg`, "imagen");
}

/**
 * Cubre el logo residual de pollinations.ai (esquina inferior derecha)
 * y, en plan gratuito, estampa "video_diamante". Premium: sin marca.
 * Usa recorte/zoom (no un rectángulo de color sólido).
 * Crop agresivo: el logo+texto suele ocupar más del 5%.
 */
async function aplicarMarcaEstudioImagen(blob, opts = {}) {
    const fuente = String(opts.fuente || "");
    const forzarLimpieza = opts.marca_agua_pollinations !== false && (
        !!opts.marca_agua_pollinations || /pollinations/i.test(fuente)
    );
    // Si el caller fuerza scrub explícito (clips/placas), siempre limpiar.
    const scrub = forzarLimpieza || !!opts.scrubPollinations;
    const stampFree = !isPremium;
    if (!scrub && !stampFree) return blob;
    try {
        const bmp = await createImageBitmap(blob);
        const w = bmp.width;
        const h = bmp.height;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (scrub) {
            // ~16% derecho + ~9% inferior cubre logo+texto pollinations.ai
            const cropR = Math.round(w * 0.16);
            const cropB = Math.round(h * 0.09);
            const sw = Math.max(8, w - cropR);
            const sh = Math.max(8, h - cropB);
            ctx.drawImage(bmp, 0, 0, sw, sh, 0, 0, w, h);
        } else {
            ctx.drawImage(bmp, 0, 0, w, h);
        }
        bmp.close?.();
        if (stampFree) {
            const texto = "video_diamante";
            const size = Math.max(14, Math.round(h * 0.028));
            ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
            ctx.textAlign = "right";
            ctx.textBaseline = "bottom";
            const pad = Math.round(size * 0.7);
            ctx.fillStyle = "rgba(0,0,0,0.45)";
            ctx.fillText(texto, w - pad + 1, h - pad + 1);
            ctx.fillStyle = "rgba(230,230,230,0.88)";
            ctx.fillText(texto, w - pad, h - pad);
        }
        const mime = blob.type && blob.type.startsWith("image/") ? blob.type : "image/jpeg";
        const out = await new Promise((resolve) => canvas.toBlob(resolve, mime, 0.92));
        return out || blob;
    } catch (err) {
        console.warn("Marca estudio:", err);
        return blob;
    }
}

async function generarImagenIA() {
    if (!puedeUsarEstudio()) return;
    const prompt = $("#estudio-prompt-imagen")?.value?.trim();
    if (!prompt) { alert("Describe la imagen que deseas generar."); return; }

    const btn = $("#btn-generar-imagen");
    const status = $("#status-imagen-estudio");
    const preview = $("#preview-imagen-estudio");
    const btnAdd = $("#btn-anadir-imagen-pizarra");
    const btnDl = $("#btn-descargar-imagen-estudio");
    if (btn) { btn.disabled = true; btn.textContent = "Generando imagen..."; }
    if (status) status.textContent = "La IA está creando tu escena visual...";

    try {
        // NDJSON + timeout: evita Inactivity Timeout de Safari en waits largos sin bytes.
        let { ok, data: d } = await fetchEstudio("/estudio/imagen", { prompt }, {
            timeoutMs: 88000,
            onStatus: (s) => {
                if (status && s?.msg) status.textContent = String(s.msg);
            },
            abortErrorMsg: "Generación de imagen cancelada.",
        });
        if (ok && d?.pendiente && d.trabajo_id && !d.imagen_base64 && !d.imagen_url) {
            if (status) status.textContent = "IA Privada sigue pintando tu escena…";
            try {
                const api = globalThis.EstudioViam;
                if (!api?.sondearTrabajo) throw new Error("No se cargó el registro del Estudio. Recarga la página.");
                const listo = await api.sondearTrabajo(d, {
                    pedir: async (body) => {
                        await ensureAccessToken();
                        const r = await fetch("/.netlify/functions/estudio-ia-estado", {
                            method: "POST",
                            headers: authHeaders({ "Content-Type": "application/json" }),
                            body: JSON.stringify(body),
                        });
                        const data = await r.json().catch(() => ({}));
                        if (globalThis.EstudioViam?.normalizarConsultaIa) {
                            return globalThis.EstudioViam.normalizarConsultaIa(r, data);
                        }
                        if (!r.ok || data.error) throw new Error(data.error || "No se pudo consultar la IA privada.");
                        return data;
                    },
                    alProgreso(data, seg) {
                        if (status) {
                            status.textContent = data?.despertando
                                ? `IA Privada despertando… (${seg} s)`
                                : `IA Privada pintando… (${seg} s)`;
                        }
                    },
                });
                d = {
                    ...d,
                    ...listo,
                    fuente: "ia-privada",
                    imagen_base64: listo.imagen_base64 || "",
                    imagen_url: listo.imagen_url || "",
                    mime: listo.mime || "image/png",
                };
                ok = !!(d.imagen_base64 || d.imagen_url);
            } catch (iaErr) {
                if (status) status.textContent = "IA Privada no completó; usando respaldo…";
                const respaldo = await fetchEstudio("/estudio/imagen", { prompt, saltar_ia_privada: true }, {
                    timeoutMs: 88000,
                    onStatus: (s) => {
                        if (status && s?.msg) status.textContent = String(s.msg);
                    },
                    abortErrorMsg: "Generación de imagen cancelada.",
                });
                ok = respaldo.ok;
                d = respaldo.data;
                if (!ok) throw new Error(d?.error || iaErr?.message || "No se pudo generar la imagen.");
            }
        }
        if (!ok || (!d.imagen_base64 && !d.imagen_url)) throw new Error(d.error || "No se pudo generar la imagen.");

        incrementarEstudioGens("imagen");
        const mime = d.mime || "image/jpeg";
        let blob;
        if (d.imagen_base64) {
            blob = blobDesdeBase64(d.imagen_base64, mime);
        } else {
            const foto = await fetch(d.imagen_url);
            if (!foto.ok) throw new Error("No se pudo descargar la imagen generada.");
            blob = await foto.blob();
        }
        blob = await aplicarMarcaEstudioImagen(blob, {
            fuente: d.fuente,
            marca_agua_pollinations: d.marca_agua_pollinations,
            scrubPollinations: /pollinations/i.test(String(d.fuente || "")) || !!d.marca_agua_pollinations,
        });
        imagenEstudioBlob = blob;

        const url = URL.createObjectURL(imagenEstudioBlob);
        const img = $("#img-preview-estudio");
        if (img) img.src = url;
        if (preview) preview.style.display = "block";
        if (btnAdd) btnAdd.style.display = "inline-block";
        if (btnDl) btnDl.style.display = "inline-block";
        mostrarPreviewMovimiento(url);
        if (status) {
            status.textContent = `Imagen fija lista (${d.fuente || "IA"})${textoDirectorStatus(d)} — descárgala a tu equipo o añádela a la pizarra.`;
        }
    } catch (e) {
        const msg = String(e?.message || e);
        if (status) status.textContent = "Error: " + msg;
        alert("Error generando imagen: " + msg);
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = "✨ Generar imagen"; }
    }
}

async function generarLetraIA() {
    if (!puedeUsarEstudio()) return;
    const tema = $("#estudio-tema-letra")?.value?.trim();
    if (!tema) {
        const statusTema = $("#status-letra-estudio");
        if (statusTema) {
            statusTema.style.color = "#FF6B6B";
            statusTema.textContent = "Indica el producto o el tema del discurso.";
        } else {
            alert("Indica el producto o el tema del discurso.");
        }
        return;
    }

    const btn = $("#btn-generar-letra");
    const status = $("#status-letra-estudio");
    const preview = $("#preview-letra-estudio");
    const btnUsar = $("#btn-usar-letra-subtitulos");
    const btnVoz = $("#btn-pasar-discurso-a-voz");
    const btnDl = $("#btn-descargar-discurso-estudio");
    const tono = $("#estudio-genero")?.value || "cercano";
    const mood = $("#estudio-mood")?.value || "claro y directo";
    const duracionSeg = clampDuracionEstudio($("#estudio-duracion-discurso")?.value);

    if (btn) { btn.disabled = true; btn.textContent = "Escribiendo discurso..."; }
    if (status) {
        status.style.color = "";
        status.textContent = `La IA está redactando un discurso de ${duracionSeg} s...`;
    }

    try {
        const { ok, data: d } = await fetchEstudio("/estudio/letra", {
            tema,
            tono,
            genero: tono,
            mood,
            estilo: mood,
            duracionSeg,
        }, {
            timeoutMs: 55000,
            abortErrorMsg: "Generación de discurso cancelada.",
        });
        const texto = d.discurso || d.letra;
        if (!ok || !texto) {
            throw new Error(d.error || "No se pudo redactar el discurso. Espera unos segundos y pulsa Generar discurso otra vez.");
        }

        incrementarEstudioGens("letra");
        letraEstudioGenerada = texto;
        const txt = $("#texto-preview-letra");
        if (txt) txt.textContent = letraEstudioGenerada;
        if (preview) preview.style.display = "block";
        if (btnDl) btnDl.style.display = "inline-block";
        if (btnUsar) btnUsar.style.display = "inline-block";
        if (btnVoz) btnVoz.style.display = "inline-block";
        if (status) {
            status.style.color = "";
            status.textContent = `Discurso listo (${d.modelo || "IA"} · ${duracionSeg} s)${textoDirectorStatus(d)} — descárgalo, úsalo en subtítulos o pásalo a Voz IA.`;
        }
    } catch (e) {
        const msg = String(e?.message || e || "No se pudo redactar el discurso.");
        if (status) {
            status.style.color = "#FF6B6B";
            status.textContent = msg;
        } else {
            alert(msg);
        }
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = "✨ Generar discurso"; }
    }
}

function textosLetraEquivalentes(a, b) {
    const norm = (t) => String(t || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    const na = norm(a);
    const nb = norm(b);
    if (!na || !nb) return !na && !nb;
    if (na === nb) return true;
    if (na.slice(0, 80) !== nb.slice(0, 80)) return false;
    return Math.abs(na.length - nb.length) <= Math.max(12, Math.floor(na.length * 0.18));
}

function mostrarSeccionesSubtitulos() {
    const secLoc = $("#seccion-subtitulos-locucion");
    const secFon = $("#seccion-subtitulos-fondo");
    if (secLoc) secLoc.style.display = (rielVozFile || letraLocucion || letraEstudioGenerada) ? "block" : "none";
    if (secFon) secFon.style.display = rielFondoFile || letraFondo ? "block" : "none";
}

/** Guarda la letra editada de un riel; si cambió vs la transcripción, descarta el sync viejo. */
function sincronizarLetraRiel(riel, { anunciar = false } = {}) {
    const esLoc = riel === "voz" || riel === "locucion";
    const area = $(esLoc ? "#letra-locucion" : "#letra-fondo");
    const st = $(esLoc ? "#status-transcripcion-locucion" : "#status-transcripcion-fondo");
    const actual = area?.value || "";
    let palabras = esLoc ? letraLocucionPalabras : letraFondoPalabras;
    let segmentos = esLoc ? letraLocucionSegmentos : letraFondoSegmentos;
    if (esLoc) letraLocucion = actual;
    else letraFondo = actual;

    if (palabras.length) {
        const textoPalabras = palabras
            .map((p) => (p && (p.word || p.text || p.texto)) || "")
            .join(" ");
        if (!textosLetraEquivalentes(actual, textoPalabras)) {
            if (esLoc) {
                letraLocucionPalabras = [];
                letraLocucionSegmentos = [];
            } else {
                letraFondoPalabras = [];
                letraFondoSegmentos = [];
            }
            if (anunciar && st) {
                st.textContent = esLoc
                    ? "Locución corregida — se usará tu texto editado (sync por renglones)."
                    : "Letra corregida — se usará tu texto editado (sync por renglones).";
            }
            return { guardada: true, syncInvalidado: true };
        }
    }
    if (anunciar && st) {
        st.textContent = palabras.length
            ? (esLoc ? "Locución guardada — se conserva el sync." : "Letra guardada — se conserva el sync.")
            : (esLoc ? "Locución guardada — sync por renglones." : "Letra guardada — sync por renglones.");
    }
    return { guardada: true, syncInvalidado: false };
}

/** Compat: guarda ambos paneles antes de renderizar. */
function sincronizarLetraEditada({ anunciar = false } = {}) {
    sincronizarLetraRiel("voz", { anunciar: false });
    sincronizarLetraRiel("fondo", { anunciar: false });
    return { guardada: true };
}

/** Une locución + canción para el karaoke del render (si ambos están activos). */
function construirKaraokeParaRender() {
    sincronizarLetraEditada();
    const useLoc = !!$("#chk-subtitulos-locucion")?.checked && !!(letraLocucion || "").trim();
    const useFon = !!$("#chk-subtitulos-fondo")?.checked && !!(letraFondo || "").trim();
    if (!useLoc && !useFon) {
        return { activo: false, letra: "", segmentos: [], palabras: [] };
    }
    if (useLoc && !useFon) {
        return {
            activo: true,
            letra: letraLocucion,
            segmentos: letraLocucionSegmentos,
            palabras: letraLocucionPalabras,
        };
    }
    if (!useLoc && useFon) {
        return {
            activo: true,
            letra: letraFondo,
            segmentos: letraFondoSegmentos,
            palabras: letraFondoPalabras,
        };
    }
    // Ambos: fusionar por tiempos de palabra; si no hay sync, concatenar textos.
    const palLoc = Array.isArray(letraLocucionPalabras) ? letraLocucionPalabras : [];
    const palFon = Array.isArray(letraFondoPalabras) ? letraFondoPalabras : [];
    if (palLoc.length && palFon.length) {
        const merged = [...palLoc, ...palFon].sort((a, b) => {
            const sa = Number(a?.start ?? a?.inicio ?? 0);
            const sb = Number(b?.start ?? b?.inicio ?? 0);
            return sa - sb;
        });
        return {
            activo: true,
            letra: `${letraLocucion.trim()}\n\n${letraFondo.trim()}`.trim(),
            segmentos: [...(letraLocucionSegmentos || []), ...(letraFondoSegmentos || [])],
            palabras: merged,
        };
    }
    return {
        activo: true,
        letra: `${letraLocucion.trim()}\n\n${letraFondo.trim()}`.trim(),
        segmentos: [],
        palabras: palLoc.length ? palLoc : palFon,
    };
}

function usarLetraEnSubtitulos() {
    if (!letraEstudioGenerada) return;
    const area = $("#letra-locucion");
    const sec = $("#seccion-subtitulos-locucion");
    if (area) area.value = letraEstudioGenerada;
    letraLocucion = letraEstudioGenerada;
    letraLocucionSegmentos = [];
    letraLocucionPalabras = [];
    if (sec) sec.style.display = "block";
    const chk = $("#chk-subtitulos-locucion");
    if (chk) chk.checked = true;
    const st = $("#status-transcripcion-locucion");
    if (st) st.textContent = "Discurso del Estudio VIAM cargado en subtítulos de locución — edítalo y se grabará al renderizar.";
    $("#status-letra-estudio").textContent = "Discurso aplicado a subtítulos del riel 1 (locución).";
    mostrarSeccionesSubtitulos();
}

function pasarDiscursoAVoz() {
    if (!letraEstudioGenerada) {
        alert("Primero genera un discurso.");
        return;
    }
    const area = $("#estudio-texto-voz");
    if (area) area.value = letraEstudioGenerada;
    if (window.EstudioViam?.activarPestana?.("voz")) {
        $("#status-voz-estudio").textContent = "Discurso cargado. Pulsa «Generar voz».";
        return;
    }
    document.querySelectorAll(".tab-estudio").forEach((t) => t.classList.toggle("activo", t.dataset.tab === "voz"));
    document.querySelectorAll(".panel-estudio").forEach((p) => p.classList.remove("activo"));
    $("#panel-estudio-voz")?.classList.add("activo");
    $("#status-voz-estudio").textContent = "Discurso cargado. Pulsa «Generar voz».";
}

function blobDesdeBase64(b64, mime) {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime || "application/octet-stream" });
}

function leerWavCliente(bytes) {
    if (!bytes || bytes.byteLength < 44) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const ascii = (from, len) => String.fromCharCode(...bytes.slice(from, from + len));
    if (ascii(0, 4) !== "RIFF" || ascii(8, 4) !== "WAVE") return null;
    const channels = view.getUint16(22, true);
    const sampleRate = view.getUint32(24, true);
    const bitsPerSample = view.getUint16(34, true);
    let off = 12;
    while (off + 8 <= bytes.byteLength) {
        const id = ascii(off, 4);
        const size = view.getUint32(off + 4, true);
        const start = off + 8;
        const end = Math.min(start + size, bytes.byteLength);
        if (id === "data" && end > start) {
            return { channels, sampleRate, bitsPerSample, data: bytes.slice(start, end) };
        }
        off = end + (size % 2);
    }
    return null;
}

function wavDesdePcmCliente(pcm, sampleRate, channels, bitsPerSample) {
    const bytesPorMuestra = Math.max(1, Math.round(bitsPerSample / 8));
    const header = new ArrayBuffer(44);
    const view = new DataView(header);
    const writeAscii = (off, text) => {
        for (let i = 0; i < text.length; i++) view.setUint8(off + i, text.charCodeAt(i));
    };
    writeAscii(0, "RIFF");
    view.setUint32(4, 36 + pcm.byteLength, true);
    writeAscii(8, "WAVE");
    writeAscii(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * channels * bytesPorMuestra, true);
    view.setUint16(32, channels * bytesPorMuestra, true);
    view.setUint16(34, bitsPerSample, true);
    writeAscii(36, "data");
    view.setUint32(40, pcm.byteLength, true);
    const out = new Uint8Array(44 + pcm.byteLength);
    out.set(new Uint8Array(header), 0);
    out.set(pcm, 44);
    return out;
}

async function unirPartesAudio(partes, mimeFinal) {
    if (!partes?.length) return null;
    const todosWav = partes.every((b) => (b.type || "").includes("wav"));
    if (!todosWav) return new Blob(partes, { type: mimeFinal || "audio/mpeg" });
    try {
        const wavs = [];
        for (const blob of partes) {
            const bytes = new Uint8Array(await blob.arrayBuffer());
            const parsed = leerWavCliente(bytes);
            if (!parsed) throw new Error("chunk WAV inválido");
            wavs.push(parsed);
        }
        const first = wavs[0];
        const compatibles = wavs.every((w) => (
            w.channels === first.channels &&
            w.sampleRate === first.sampleRate &&
            w.bitsPerSample === first.bitsPerSample
        ));
        if (!compatibles) throw new Error("chunks WAV incompatibles");
        const total = wavs.reduce((sum, w) => sum + w.data.byteLength, 0);
        const pcm = new Uint8Array(total);
        let off = 0;
        for (const w of wavs) {
            pcm.set(w.data, off);
            off += w.data.byteLength;
        }
        return new Blob([wavDesdePcmCliente(pcm, first.sampleRate, first.channels, first.bitsPerSample)], { type: "audio/wav" });
    } catch (err) {
        console.warn("No se pudo unir WAV; usando unión binaria:", err);
        return new Blob(partes, { type: mimeFinal || "audio/wav" });
    }
}

/** Alineado con Orpheus TTS: ~200 chars máx. por request Groq. */
const CHUNK_CHARS_VOZ_CLIENTE = 190;
const TIMEOUT_VOZ_CHUNK_MS = 90000;
const PAUSA_GROQ_TTS_CHUNK_MS = 6500;

function esperar(ms) {
    return new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(ms) || 0)));
}

function partirTextoVozCliente(texto, maxChars = CHUNK_CHARS_VOZ_CLIENTE) {
    const t = String(texto || "").trim();
    if (t.length <= maxChars) return t ? [t] : [];
    const partes = [];
    const oraciones = t.split(/(?<=[.!?…])\s+/);
    let actual = "";
    for (const ora of oraciones) {
        if (!ora) continue;
        if (ora.length > maxChars) {
            if (actual) {
                partes.push(actual.trim());
                actual = "";
            }
            for (let i = 0; i < ora.length; i += maxChars) {
                partes.push(ora.slice(i, i + maxChars).trim());
            }
            continue;
        }
        if (`${actual} ${ora}`.trim().length > maxChars) {
            if (actual) partes.push(actual.trim());
            actual = ora;
        } else {
            actual = `${actual} ${ora}`.trim();
        }
    }
    if (actual) partes.push(actual.trim());
    return partes.filter(Boolean);
}

function errorVozDesdeRespuesta(d) {
    const raw = String(d?.error || "No se pudo generar la voz.");
    const det = String(d?.detalle_proveedor || "").trim();
    if (/inactivity timeout|too much time has passed/i.test(raw)) {
        return "El servidor tardó demasiado en responder. Reintenta; los chunks cortos suelen completar.";
    }
    return det ? `${raw} (${det})` : raw;
}

function pedidoVozCatalogo() {
    const api = window.EstudioViam;
    const voz = api?.resolverVozIa
        ? api.resolverVozIa($("#estudio-voz-estilo")?.value)
        : ($("#estudio-voz-estilo")?.value || "mujer-calida");
    const emocion = api?.resolverEmocionIa
        ? api.resolverEmocionIa($("#estudio-voz-emocion")?.value)
        : ($("#estudio-voz-emocion")?.value || "neutral");
    const velocidad = api?.clampVelocidadIa
        ? api.clampVelocidadIa($("#estudio-voz-velocidad")?.value)
        : Number($("#estudio-voz-velocidad")?.value);
    return {
        voz,
        emocion,
        velocidad: Number.isFinite(velocidad) ? velocidad : 1,
    };
}

function estiloRespaldoVozCliente(voz) {
    if (window.EstudioViam?.estiloRespaldoVoz) return window.EstudioViam.estiloRespaldoVoz(voz);
    const id = String(voz || "");
    if (id === "hombre-grave" || id === "hombre-narrador" || id === "anciano" || id === "firme" || id === "masculina") return id === "masculina" ? "masculina" : "firme";
    if (id.startsWith("hombre") || id === "nino") return "masculina";
    if (id === "mujer-calida" || id === "mujer-serena" || id === "anciana" || id === "calida") return "calida";
    return "femenina";
}

function actualizarLecturaVelocidadVoz() {
    const rango = $("#estudio-voz-velocidad");
    const lectura = $("#lectura-voz-velocidad");
    if (!rango || !lectura) return;
    const n = Number(rango.value);
    const valor = Number.isFinite(n) ? n : 1;
    lectura.textContent = `${valor.toFixed(2)}× · ${valor < 0.98 ? "más pausada" : valor > 1.02 ? "más ágil" : "ritmo natural"}`;
}

async function pedirFuncionIa(funcion, body) {
    await ensureAccessToken();
    const headers = typeof authHeaders === "function"
        ? authHeaders({ "Content-Type": "application/json" })
        : { "Content-Type": "application/json" };
    const respuesta = await fetch(`/.netlify/functions/${funcion}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
    });
    const data = await respuesta.json().catch(() => ({}));
    if (body?.trabajo_id && window.EstudioViam?.normalizarConsultaIa) {
        return window.EstudioViam.normalizarConsultaIa(respuesta, data);
    }
    if (!respuesta.ok || data.error) {
        throw new Error(data.error || "La IA privada no pudo empezar la locución.");
    }
    return data;
}

async function blobDesdeEntregaVoz(data) {
    const mime = data?.mime || "audio/wav";
    if (data?.audio_base64) return blobDesdeBase64(data.audio_base64, mime);
    if (data?.audio_url) {
        const respuesta = await fetch(data.audio_url);
        if (!respuesta.ok) throw new Error("No pude recoger el audio de la locución.");
        return new Blob([await respuesta.arrayBuffer()], { type: mime });
    }
    throw new Error("La IA privada no devolvió el audio de la locución.");
}

async function generarVozIaPrivada(texto, pedido, status) {
    const api = window.EstudioViam;
    if (!api?.sondearTrabajo) throw new Error("No se cargó el registro del Estudio. Recarga la página.");
    if (status) status.textContent = "Enviando la locución a la IA privada…";
    const meta = await pedirFuncionIa("estudio-ia-voz", {
        ruta: "voz",
        texto,
        voz: pedido.voz,
        emocion: pedido.emocion,
        velocidad: pedido.velocidad,
        formato: "wav",
    });
    const data = await api.sondearTrabajo(meta, {
        pedir: (body) => pedirFuncionIa("estudio-ia-estado", body),
        alProgreso(estado, seg) {
            if (!status) return;
            status.textContent = estado?.despertando
                ? `La IA privada se está despertando… (${seg} s)`
                : `Creando la voz… (${seg} s)`;
        },
    });
    const blob = await blobDesdeEntregaVoz(data);
    return {
        blob,
        mime: blob.type || data.mime || "audio/wav",
        fuente: data.voz_etiqueta || data.modelo || "IA privada",
        tesitura: data.tesitura || "",
        emocion: data.emocion || pedido.emocion,
    };
}

async function generarVozIA() {
    if (!puedeUsarVoz()) return;
    const texto = $("#estudio-texto-voz")?.value?.trim() || letraEstudioGenerada;
    if (!texto) {
        alert("Escribe o pega el texto, o genera un discurso y pásalo a Voz IA.");
        return;
    }
    const btn = $("#btn-generar-voz");
    const status = $("#status-voz-estudio");
    const preview = $("#preview-voz-estudio");
    const audioEl = $("#audio-preview-voz");
    const btnUsar = $("#btn-usar-voz-audio");
    const btnDl = $("#btn-descargar-voz-estudio");
    const lim = limitesVoz();
    const maxSeg = lim.maxSeg;
    const pedido = pedidoVozCatalogo();
    const voz = estiloRespaldoVozCliente(pedido.voz);
    const owner = esPropietario();
    // Free/premium: respetar tope de duración ANTES de chunkear (solo_tts no condensa en servidor).
    let textoParaChunks = texto;
    if (!owner && Number.isFinite(maxSeg) && maxSeg > 0) {
        const maxPalabras = Math.max(maxSeg <= 8 ? 8 : 18, Math.round(maxSeg * 2.4));
        const words = texto.split(/\s+/).filter(Boolean);
        if (words.length > maxPalabras) {
            textoParaChunks = `${words.slice(0, maxPalabras).join(" ")}.`;
        }
    }
    const palabras = textoParaChunks.split(/\s+/).filter(Boolean).length;
    const chunks = partirTextoVozCliente(textoParaChunks, CHUNK_CHARS_VOZ_CLIENTE);

    if (btn) { btn.disabled = true; btn.textContent = "Generando locución..."; }
    if (status) {
        if (chunks.length > 1) {
            status.textContent = `Preparando locución en ${chunks.length} bloques (~${palabras} palabras)…`;
        } else if (owner) {
            status.textContent = `Creando la voz completa (~${palabras} palabras, sin tope de duración)…`;
        } else {
            status.textContent = `Creando la voz (hasta ${maxSeg} s). Suele tardar unos segundos…`;
        }
    }

    try {
        let blobFinal = null;
        let mimeFinal = "audio/mpeg";
        let fuente = "IA";
        let metaExtra = { sin_limite_duracion: false, adaptado: false, recortado: false };

        try {
            const privada = await generarVozIaPrivada(textoParaChunks, pedido, status);
            blobFinal = privada.blob;
            mimeFinal = privada.mime;
            fuente = privada.fuente;
            if (privada.tesitura) fuente += ` · ${privada.tesitura}`;
        } catch (iaErr) {
            console.warn("Voz IA privada:", iaErr?.message || iaErr);
            if (status) status.textContent = "La IA privada no completó la locución. Sigo con el respaldo…";
        }

        if (!blobFinal && chunks.length <= 1) {
            // Texto corto: un solo request (con director/condensar como antes).
            const timeoutMs = owner
                ? Math.min(90000, Math.max(55000, Math.round(palabras * 200) + 40000))
                : isPremium ? 90000 : 55000;
            const { ok, data: d } = await fetchEstudio("/estudio/voz", {
                texto: textoParaChunks,
                voz,
                maxSeg: Number.isFinite(maxSeg) ? maxSeg : null,
                adaptar: !owner,
            }, { timeoutMs });
            if (!ok || !d.audio_base64) throw new Error(errorVozDesdeRespuesta(d));
            mimeFinal = d.mime || "audio/mpeg";
            blobFinal = blobDesdeBase64(d.audio_base64, mimeFinal);
            fuente = d.fuente || d.modelo || "IA";
            metaExtra = {
                sin_limite_duracion: !!d.sin_limite_duracion,
                adaptado: !!d.adaptado,
                recortado: !!d.recortado,
            };
        } else if (!blobFinal) {
            // Speeches largos: un invoke Netlify por chunk (evita timeout 120 s / Safari).
            const partes = [];
            const fuentes = [];
            for (let i = 0; i < chunks.length; i++) {
                if (status) status.textContent = `Locución ${i + 1}/${chunks.length}…`;
                if (btn) btn.textContent = `Locución ${i + 1}/${chunks.length}…`;
                const { ok, data: d } = await fetchEstudio("/estudio/voz", {
                    texto: chunks[i],
                    voz,
                    solo_tts: true,
                    chunkIndex: i,
                    chunkTotal: chunks.length,
                    maxSeg: null,
                    adaptar: false,
                }, { timeoutMs: TIMEOUT_VOZ_CHUNK_MS });
                if (!ok || !d.audio_base64) {
                    throw new Error(`Bloque ${i + 1}/${chunks.length}: ${errorVozDesdeRespuesta(d)}`);
                }
                const mime = d.mime || "audio/mpeg";
                partes.push(blobDesdeBase64(d.audio_base64, mime));
                if (d.fuente || d.modelo) fuentes.push(d.fuente || d.modelo);
                if (d.sin_limite_duracion) metaExtra.sin_limite_duracion = true;
                if ((d.fuente === "groq" || /orpheus/i.test(String(d.modelo || ""))) && i < chunks.length - 1) {
                    if (status) status.textContent = `Pausa breve por límite IA (${i + 1}/${chunks.length})…`;
                    await esperar(PAUSA_GROQ_TTS_CHUNK_MS);
                }
            }
            mimeFinal = partes.every((b) => (b.type || "").includes("wav"))
                ? "audio/wav"
                : "audio/mpeg";
            blobFinal = await unirPartesAudio(partes, mimeFinal);
            mimeFinal = blobFinal?.type || mimeFinal;
            fuente = [...new Set(fuentes)].join("+") || "IA";
        }

        incrementarEstudioGens("voz");
        const ext = mimeFinal.includes("wav") ? "wav" : "mp3";
        vozEstudioAudioFile = new File([blobFinal], `estudio-voz-${Date.now()}.${ext}`, { type: mimeFinal });
        const url = URL.createObjectURL(vozEstudioAudioFile);
        if (audioEl) audioEl.src = url;
        if (preview) preview.style.display = "block";
        if (btnUsar) btnUsar.style.display = "inline-block";
        if (btnDl) btnDl.style.display = "inline-block";
        let extra = "";
        if (chunks.length > 1) extra = ` ${chunks.length} bloques unidos.`;
        if (metaExtra.sin_limite_duracion) extra += " Speech completo (sin límite de duración para propietario).";
        else if (metaExtra.adaptado) extra += " La IA condensó el texto para que cupiera en la toma.";
        else if (metaExtra.recortado) extra += " Se ajustó al tope de tu plan.";
        if (status) {
            status.textContent = `Voz lista (${fuente}).${extra} Descárgala o ponla en el riel de locución.`;
        }
    } catch (e) {
        const msg = String(e?.message || e);
        if (status) {
            status.textContent = /inactivity timeout|too much time/i.test(msg)
                ? "No se pudo generar la voz: la conexión se cortó por espera larga. Pulsa Generar voz otra vez."
                : "No se pudo generar la voz: " + msg;
        }
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = "🗣️ Generar voz"; }
    }
}

async function usarVozComoAudio() {
    if (!vozEstudioAudioFile) {
        alert("Primero genera la voz.");
        return;
    }
    await cargarAudio(vozEstudioAudioFile, "voz");
    $("#status-voz-estudio").textContent = "Locución en el riel 1. El MP3 o MIDI de fondo no se toca.";
}

function esperarAbortable(ms, signal) {
    if (signal?.aborted) return Promise.resolve(false);
    return new Promise((resolve) => {
        const timer = setTimeout(() => resolve(!signal?.aborted), Math.max(0, Number(ms) || 0));
        if (!signal) return;
        signal.addEventListener("abort", () => {
            clearTimeout(timer);
            resolve(false);
        }, { once: true });
    });
}

/** La IA privada filma fuera del tope de ~60 s. Este bucle consulta el estado y, si no llega, sigue la cascada. */
async function consultarEstadoIaPrivada(meta, signal) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort("timeout"), 15000);
    const onAbort = () => ctrl.abort("cancel");
    if (signal) {
        if (signal.aborted) ctrl.abort("cancel");
        else signal.addEventListener("abort", onAbort, { once: true });
    }
    try {
        await ensureAccessToken();
        const respuesta = await fetch("/.netlify/functions/estudio-clip-ia", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
                trabajo_id: meta.trabajo_id,
                iniciado_en: meta.iniciado_en,
                sello: meta.sello,
            }),
            signal: ctrl.signal,
        });
        const data = await parseJsonSeguro(respuesta);
        return { ok: respuesta.ok && !data?.error, data };
    } catch (err) {
        const cancelado = signal?.aborted || ctrl.signal.reason === "cancel";
        if (cancelado) {
            return { ok: false, data: { error: "Generación de clip cancelada (nueva solicitud)." } };
        }
        return { ok: false, data: { transitorio: true } };
    } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener("abort", onAbort);
    }
}

async function consultarEstadoGemini(meta, signal) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort("timeout"), 20000);
    const onAbort = () => ctrl.abort("cancel");
    if (signal) {
        if (signal.aborted) ctrl.abort("cancel");
        else signal.addEventListener("abort", onAbort, { once: true });
    }
    try {
        await ensureAccessToken();
        const respuesta = await fetch("/.netlify/functions/estudio-clip-ia", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
                proveedor: "gemini",
                operacion_id: meta.operacion_id,
                iniciado_en: meta.iniciado_en,
                duracion_seg: meta.duracionSeg,
                sello: meta.sello,
            }),
            signal: ctrl.signal,
        });
        const data = await parseJsonSeguro(respuesta);
        return { ok: respuesta.ok && !data?.error, data };
    } catch (err) {
        const cancelado = signal?.aborted || ctrl.signal.reason === "cancel";
        if (cancelado) {
            return { ok: false, data: { error: "Generación de clip cancelada (nueva solicitud)." } };
        }
        return { ok: false, data: { transitorio: true } };
    } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener("abort", onAbort);
    }
}

async function completarGemini(meta, { duracionSeg, status, signal, bodyClip, onStatus }) {
    const iniciado = Number(meta.iniciado_en) || Date.now();
    const topePedido = Number(meta.tope_ms);
    const tope = Number.isFinite(topePedido)
        ? Math.min(300000, Math.max(60000, topePedido))
        : 270000;
    let motivo = "timeout";
    while (Date.now() - iniciado < tope) {
        const queda = tope - (Date.now() - iniciado);
        const sigue = await esperarAbortable(Math.min(4000, Math.max(700, queda)), signal);
        if (!sigue) {
            return { ok: false, data: { error: "Generación de clip cancelada (nueva solicitud)." } };
        }
        if (status) {
            const seg = Math.max(1, Math.round((Date.now() - iniciado) / 1000));
            status.textContent = `Filmando con Gemini… (${seg} s)`;
        }
        const consulta = await consultarEstadoGemini(meta, signal);
        const st = consulta.data || {};
        if (/cancelad/i.test(String(st.error || ""))) return { ok: false, data: st };
        if (st.estado === "listo" && (st.video_base64 || st.video_url)) return { ok: true, data: st };
        if (st.usar_respaldo) {
            motivo = st.motivo === "fallo" ? "fallo" : "timeout";
            break;
        }
    }
    if (status) status.textContent = `Gemini no alcanzó. Siguiendo con Vidu (${duracionSeg} s)…`;
    const previos = Array.isArray(meta.errores_proveedor) ? meta.errores_proveedor.slice(0, 3) : [];
    previos.push(`gemini-veo ${motivo}`);
    return fetchEstudio("/estudio/clip", {
        ...bodyClip,
        saltar_ia_privada: true,
        saltar_gemini: true,
        operacion_id: meta.operacion_id,
        continuacion: meta.continuacion,
        continuacion_exp: meta.continuacion_exp,
        errores_previos: previos,
    }, {
        timeoutMs: 70000,
        signal,
        abortErrorMsg: "Generación de clip cancelada (nueva solicitud).",
        onStatus,
    });
}

async function completarClipIaPrivada(meta, { duracionSeg, status, signal, bodyClip, onStatus }) {
    const iniciado = Number(meta.iniciado_en) || Date.now();
    const topePedido = Number(meta.tope_ms);
    const tope = Number.isFinite(topePedido)
        ? Math.min(300000, Math.max(60000, topePedido))
        : 270000;
    let motivoIa = "timeout";
    while (Date.now() - iniciado < tope) {
        const queda = tope - (Date.now() - iniciado);
        const sigue = await esperarAbortable(Math.min(4000, Math.max(700, queda)), signal);
        if (!sigue) {
            return { ok: false, data: { error: "Generación de clip cancelada (nueva solicitud)." } };
        }
        if (status) {
            const seg = Math.max(1, Math.round((Date.now() - iniciado) / 1000));
            status.textContent = `Filmando con la IA privada… (${seg} s)`;
        }
        const consulta = await consultarEstadoIaPrivada(meta, signal);
        const st = consulta.data || {};
        if (/cancelad/i.test(String(st.error || ""))) return { ok: false, data: st };
        if (st.estado === "listo" && (st.video_base64 || st.video_url)) return { ok: true, data: st };
        if (st.usar_respaldo) {
            motivoIa = /fallo|usar_respaldo|sin_imagen|sin_config|red/.test(String(st.motivo || ""))
                ? String(st.motivo)
                : "timeout";
            break;
        }
    }
    if (status) status.textContent = `La IA privada no alcanzó. Siguiendo con Gemini (${duracionSeg} s)…`;
    return fetchEstudio("/estudio/clip", {
        ...bodyClip,
        saltar_ia_privada: true,
        trabajo_id: meta.trabajo_id,
        continuacion: meta.continuacion,
        continuacion_exp: meta.continuacion_exp,
        errores_previos: [`ia-privada ${motivoIa}`],
    }, {
        timeoutMs: 70000,
        signal,
        abortErrorMsg: "Generación de clip cancelada (nueva solicitud).",
        onStatus,
    });
}

async function generarClipIA() {
    if (!puedeUsarClip()) return;
    const prompt = $("#estudio-prompt-clip")?.value?.trim();
    if (!prompt) { alert("Describe el clip que deseas generar."); return; }
    const lim = limitesClip();
    let duracionSeg = Number($("#estudio-duracion-clip")?.value) || lim.minSeg;
    duracionSeg = Math.max(lim.minSeg, Math.min(lim.maxSeg, duracionSeg));

    // Abortar petición anterior: evita solapar estados y no mezclar con Movimiento.
    if (clipEstudioAbort) {
        try { clipEstudioAbort.abort("cancel"); } catch { /* ignore */ }
    }
    const gen = ++clipEstudioGen;
    const abortLocal = new AbortController();
    clipEstudioAbort = abortLocal;

    const btn = $("#btn-generar-clip");
    const status = $("#status-clip-estudio");
    const preview = $("#preview-clip-estudio");
    const img = $("#img-preview-clip");
    const vid = $("#video-preview-clip");
    const btnAdd = $("#btn-anadir-clip-pizarra");
    const btnDl = $("#btn-descargar-clip-estudio");
    if (btn) { btn.disabled = true; btn.textContent = "Generando clip..."; }
    if (status) status.textContent = `Creando clip de ${duracionSeg} s...`;
    // Limpiar preview anterior (p. ej. zoom Ken Burns viejo) al empezar.
    clipEstudioBlob = null;
    clipEstudioTipo = "imagen";
    if (img) { img.style.display = "none"; img.removeAttribute("src"); }
    if (vid) { vid.style.display = "none"; vid.removeAttribute("src"); }
    if (btnAdd) btnAdd.style.display = "none";
    if (btnDl) btnDl.style.display = "none";

    try {
        let d = null;
        // Streaming Netlify ~60s: timeout cliente 70s. Reintento con modo fiable + placa.
        // El segundo intento no vuelve a encolar la IA privada (ya se esperó el tope).
        for (let intento = 0; intento < 2; intento += 1) {
            const bodyClip = { prompt, duracionSeg, modo: intento ? "fiable" : "normal" };
            if (intento > 0) {
                bodyClip.saltar_ia_privada = true;
                bodyClip.saltar_gemini = true;
            }
            if (clipEstudioPlacaB64) {
                bodyClip.imagen_base64 = clipEstudioPlacaB64;
                bodyClip.mime = clipEstudioPlacaMime;
                if (status) {
                    status.textContent = intento
                        ? `Reintento fiable con placa (${duracionSeg} s)…`
                        : `Reintentando microfilme con la placa anterior (${duracionSeg} s)…`;
                }
            } else if (intento && status) {
                status.textContent = `Reintento fiable del clip (${duracionSeg} s)…`;
            }
            const onStatusClip = (st) => {
                if (gen !== clipEstudioGen || !status || !st) return;
                if (st.type === "status" && st.msg) status.textContent = st.msg;
                else if (st.type === "ping") status.textContent = `Creando clip de ${duracionSeg} s… (sigue activo)`;
            };
            const primera = await fetchEstudio("/estudio/clip", bodyClip, {
                timeoutMs: 70000,
                signal: abortLocal.signal,
                abortErrorMsg: "Generación de clip cancelada (nueva solicitud).",
                onStatus: onStatusClip,
            });
            if (gen !== clipEstudioGen) return;
            let ok = primera.ok;
            let data = primera.data;
            if (ok && data?.pendiente && data.proveedor !== "gemini" && data.trabajo_id && !data.video_base64 && !data.video_url) {
                if (data.imagen_base64) {
                    bodyClip.imagen_base64 = data.imagen_base64;
                    bodyClip.mime = data.mime || "image/jpeg";
                }
                if (status) status.textContent = `Filmando con la IA privada (${duracionSeg} s)…`;
                const seguido = await completarClipIaPrivada(data, {
                    duracionSeg,
                    status,
                    signal: abortLocal.signal,
                    bodyClip,
                    onStatus: onStatusClip,
                });
                if (gen !== clipEstudioGen) return;
                ok = seguido.ok;
                data = seguido.data;
            }
            if (ok && data?.pendiente && data.proveedor === "gemini" && data.operacion_id && !data.video_base64 && !data.video_url) {
                if (data.imagen_base64) {
                    bodyClip.imagen_base64 = data.imagen_base64;
                    bodyClip.mime = data.mime || "image/jpeg";
                }
                if (status) status.textContent = `Filmando con Gemini (${data.duracionSeg || duracionSeg} s)…`;
                const seguido = await completarGemini(data, {
                    duracionSeg,
                    status,
                    signal: abortLocal.signal,
                    bodyClip,
                    onStatus: onStatusClip,
                });
                if (gen !== clipEstudioGen) return;
                ok = seguido.ok;
                data = seguido.data;
            }
            // Si llegó placa en respuesta de error parcial, guardarla para el reintento.
            if (data?.imagen_base64 && !clipEstudioPlacaB64) {
                clipEstudioPlacaB64 = data.imagen_base64;
                clipEstudioPlacaMime = data.mime || "image/jpeg";
            }
            if (ok && !data?.error && !data?.pendiente) {
                d = data;
                break;
            }
            const raw = String(data?.error || "No se pudo generar el clip.");
            if (/cancelad/i.test(raw)) return;
            const cortado = /incompleta|tardó demasiado|inactivity timeout|too much time|timeout de presupuesto|cortó a mitad/i.test(raw);
            if (cortado && intento === 0) {
                if (status) status.textContent = `La conexión se cortó (~60s streaming); reintento fiable ${duracionSeg} s…`;
                continue;
            }
            if (/incompleta|cortó a mitad|timeout de presupuesto/i.test(raw)) {
                throw new Error("El clip se cortó a mitad (límite streaming ~60s). Pulsa Generar clip otra vez.");
            }
            if (/inactivity timeout|too much time has passed|tardó demasiado/i.test(raw)) {
                throw new Error("El servidor tardó demasiado. Intenta de nuevo; suele completar en el segundo intento.");
            }
            throw new Error(raw);
        }
        if (!d) throw new Error("No se pudo generar el clip.");
        incrementarEstudioGens("clip");
        if (Array.isArray(d.registro) && d.registro.length && status) {
            const ultima = d.registro[d.registro.length - 1];
            console.info("[clip registro]", d.registro);
            if (ultima?.t_ms) {
                // Deja rastro en consola; el status final se pisa abajo con el mensaje de éxito.
            }
        }

        if (d.video_url || d.video_base64) {
            let blob;
            if (d.video_base64) blob = blobDesdeBase64(d.video_base64, d.mime || "video/mp4");
            else {
                const vr = await fetch(d.video_url);
                if (!vr.ok) throw new Error("No se pudo descargar el clip de video.");
                blob = await vr.blob();
            }
            if (gen !== clipEstudioGen) return;
            clipEstudioBlob = blob;
            clipEstudioTipo = "video";
            clipEstudioPlacaB64 = null;
            const url = URL.createObjectURL(blob);
            if (vid) { vid.src = url; vid.style.display = "block"; }
            if (img) img.style.display = "none";
        } else if (d.imagen_base64) {
            clipEstudioPlacaB64 = d.imagen_base64;
            clipEstudioPlacaMime = d.mime || "image/jpeg";
            let still = blobDesdeBase64(d.imagen_base64, d.mime || "image/jpeg");
            still = await aplicarMarcaEstudioImagen(still, {
                fuente: d.fuente,
                marca_agua_pollinations: d.marca_agua_pollinations,
                scrubPollinations: true,
            });
            if (gen !== clipEstudioGen) return;
            const framesSecuencia = Array.isArray(d.secuencia) ? d.secuencia.filter((f) => f?.imagen_base64) : [];
            // Secuencia de actuación (poses distintas): morph OK. NUNCA Ken Burns / menú Movimiento.
            if (framesSecuencia.length >= 2) {
                if (status) {
                    status.textContent = `Secuencia de actuación (${framesSecuencia.length} placas). Grabando morph (${duracionSeg} s)…`;
                }
                try {
                    const blobs = [];
                    for (const fr of framesSecuencia) {
                        let b = blobDesdeBase64(fr.imagen_base64, fr.mime || "image/jpeg");
                        b = await aplicarMarcaEstudioImagen(b, {
                            fuente: d.fuente,
                            marca_agua_pollinations: fr.marca_agua_pollinations ?? d.marca_agua_pollinations,
                            scrubPollinations: true,
                        });
                        blobs.push(b);
                    }
                    const videoBlob = await grabarClipSecuencia(blobs, duracionSeg);
                    if (gen !== clipEstudioGen) return;
                    clipEstudioBlob = videoBlob;
                    clipEstudioTipo = "video";
                    const urlVid = URL.createObjectURL(videoBlob);
                    if (vid) { vid.src = urlVid; vid.style.display = "block"; }
                    if (img) img.style.display = "none";
                } catch (grabErr) {
                    console.warn("Clip secuencia:", grabErr);
                    clipEstudioBlob = still;
                    clipEstudioTipo = "cinematico";
                    const urlStill = URL.createObjectURL(still);
                    if (img) { img.src = urlStill; img.style.display = "block"; }
                    if (vid) vid.style.display = "none";
                    if (status) {
                        status.textContent = `Placa lista (sin morph). Reintenta para microfilme nativo. ${grabErr.message}`;
                    }
                }
            } else {
                // Placa sola: NO inventar zoom_in (cruzaba con panel Movimiento).
                clipEstudioBlob = still;
                clipEstudioTipo = "cinematico";
                const urlStill = URL.createObjectURL(still);
                if (img) { img.src = urlStill; img.style.display = "block"; }
                if (vid) vid.style.display = "none";
            }
        } else {
            throw new Error("Respuesta de clip incompleta.");
        }
        if (gen !== clipEstudioGen) return;
        if (preview) preview.style.display = "block";
        if (btnAdd) btnAdd.style.display = "inline-block";
        if (btnDl) {
            btnDl.style.display = "inline-block";
            btnDl.textContent = clipEstudioTipo === "video" ? "⬇️ Descargar video" : "⬇️ Descargar imagen";
        }
        if (status && clipEstudioTipo === "video") {
            let via;
            if (d.tipo === "video" && d.actuacion) via = " (video nativo con actuación)";
            else if (d.tipo === "video") via = " (video nativo)";
            else if (Array.isArray(d.secuencia) && d.secuencia.length >= 2 && d.actuacion) {
                via = ` (secuencia de actuación · ${d.secuencia.length} placas)`;
            }
            else if (d.sin_actuacion) via = " (solo cámara — sin baile/actuación del sujeto)";
            else via = " (secuencia)";
            let nota = "";
            if ((d.fuente === "ia-privada" || /^gemini-veo/.test(String(d.fuente || ""))) && d.aviso) nota = `${d.aviso} `;
            else if (d.aviso && d.sin_actuacion) nota = `${d.aviso} `;
            const realSeg = Number(d.duracionSeg);
            if (d.fuente === "ia-privada" && Number.isFinite(realSeg) && duracionSeg - realSeg >= 1 && !/Pediste/.test(nota)) {
                nota += `Pediste ${duracionSeg} s; no se alarga ni se encadena el clip para no inventar duración. `;
            }
            status.textContent = `Clip de ${d.duracionSeg || duracionSeg} s listo${via}${textoDirectorStatus(d)}. ${nota}Descárgalo o añádelo a la pizarra.`;
        } else if (status && clipEstudioTipo === "cinematico") {
            const aviso = d.aviso
                || "Sin video nativo esta vez (I2V/T2V no respondió a tiempo).";
            const yaExplica = /IA privada|Gemini/i.test(aviso);
            const saldo = /saldo_agotado|sin crédito|exhausted|CreditInsufficient/i.test(
                `${d.motivo_fallback || ""} ${aviso}`,
            );
            const extraDir = saldo || yaExplica ? "" : textoDirectorStatus(d);
            const cierre = yaExplica
                ? ""
                : (saldo
                    ? " Recarga Fal/Vidu o espera a Gemini y pulsa Generar clip otra vez."
                    : " Puedes descargarla o pulsar Generar clip otra vez.");
            status.textContent = saldo || yaExplica
                ? `Placa lista (sin video). ${aviso}${cierre}`
                : `Placa del clip lista — no es un video con actuación. ${aviso}${cierre}${extraDir}`;
        }
    } catch (e) {
        if (gen !== clipEstudioGen) return;
        const msg = String(e?.message || e);
        if (status) {
            status.textContent = /inactivity timeout|too much time|tardó demasiado/i.test(msg)
                ? "No se pudo generar el clip: la conexión se cortó por espera larga. Pulsa Generar clip otra vez."
                : "Error: " + msg;
        }
        alert("Error generando clip: " + msg);
    } finally {
        if (gen === clipEstudioGen) {
            if (btn) { btn.disabled = false; btn.textContent = "✨ Generar clip"; }
            if (clipEstudioAbort === abortLocal) clipEstudioAbort = null;
        }
    }
}

function anadirClipAPizarra() {
    if (!clipEstudioBlob) return;
    if (clipEstudioTipo === "video") {
        const ext = (clipEstudioBlob.type || "").includes("mp4") ? "mp4" : "webm";
        agregarMedioDesdeBlob(clipEstudioBlob, `estudio-clip-${Date.now()}.${ext}`, "video", {
            origen: "clip_video"
        });
        $("#status-clip-estudio").textContent = "Clip de video añadido a la pizarra (no es imagen fija).";
        return;
    }
    // Placa de Clip: NUNCA heredar el menú Movimiento (zoom_in) — eso fingía un clip.
    const file = new File([clipEstudioBlob], `estudio-clip-${Date.now()}.jpg`, { type: clipEstudioBlob.type || "image/jpeg" });
    agregarMedios([file], "imagen", {
        movimiento: false,
        movimientoIncluido: false,
        origen: "clip_placa"
    });
    $("#status-clip-estudio").textContent = "Placa del clip añadida como foto fija (sin Ken Burns). Genera de nuevo para video nativo.";
}

function midiU16(n) { return [(n >> 8) & 255, n & 255]; }
function midiU32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
function midiVarLen(value) {
    const bytes = [value & 0x7f];
    let v = value >>> 7;
    while (v > 0) {
        bytes.unshift((v & 0x7f) | 0x80);
        v >>>= 7;
    }
    return bytes;
}

function progresionMidi(estilo) {
    if (estilo === "energia") return [[60, 64, 67, 72], [62, 65, 69, 74], [64, 67, 71, 76], [62, 65, 69, 74]];
    if (estilo === "cinematico") return [[53, 60, 64, 67], [50, 57, 62, 65], [48, 55, 60, 64], [55, 62, 67, 71]];
    if (estilo === "corporativo") return [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
    if (estilo === "regional") return [[67, 71, 74], [65, 69, 72], [64, 67, 71], [62, 65, 69]];
    return [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
}

function construirArchivoMidi(segundos, estilo) {
    const tpq = 480;
    const bpm = estilo === "energia" ? 128 : estilo === "cinematico" ? 84 : 110;
    const usPQ = Math.round(60000000 / bpm);
    const ticksPorSeg = (tpq * bpm) / 60;
    const totalTicks = Math.max(tpq, Math.round(segundos * ticksPorSeg));
    const chords = progresionMidi(estilo);
    const beatsPorAcorde = 2;
    const ticksAcorde = tpq * beatsPorAcorde;

    const events = [
        { tick: 0, bytes: [0xff, 0x51, 0x03, (usPQ >> 16) & 255, (usPQ >> 8) & 255, usPQ & 255] },
        { tick: 0, bytes: [0xff, 0x03, 0x09, ...[..."VIAM MIDI"].map((c) => c.charCodeAt(0))] },
        { tick: 0, bytes: [0xc0, estilo === "regional" ? 25 : estilo === "energia" ? 81 : 89] },
        { tick: 0, bytes: [0xc1, 33] },
    ];

    let tick = 0;
    let i = 0;
    while (tick < totalTicks) {
        const chord = chords[i % chords.length];
        const dur = Math.min(ticksAcorde, totalTicks - tick);
        const vel = 64 + (i % 3) * 6;
        events.push({ tick, bytes: [0x91, chord[0] - 12, 72] });
        chord.forEach((note) => events.push({ tick, bytes: [0x90, note, vel] }));
        const off = tick + dur;
        events.push({ tick: off, bytes: [0x81, chord[0] - 12, 0] });
        chord.forEach((note) => events.push({ tick: off, bytes: [0x80, note, 0] }));
        const melody = chord[chord.length - 1] + (i % 2 === 0 ? 0 : 2);
        events.push({ tick, bytes: [0x90, melody, 80] });
        events.push({ tick: tick + Math.floor(dur * 0.7), bytes: [0x80, melody, 0] });
        tick += dur;
        i += 1;
    }

    events.sort((a, b) => a.tick - b.tick);
    const body = [];
    let last = 0;
    for (const ev of events) {
        body.push(...midiVarLen(Math.max(0, ev.tick - last)), ...ev.bytes);
        last = ev.tick;
    }
    body.push(...midiVarLen(0), 0xff, 0x2f, 0x00);
    const track = [0x4d, 0x54, 0x72, 0x6b, ...midiU32(body.length), ...body];
    const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, ...midiU16(tpq)];
    return new Blob([new Uint8Array([...header, ...track])], { type: "audio/midi" });
}

function frecuenciaMidi(note) {
    return 440 * Math.pow(2, (note - 69) / 12);
}

function muestraMidiEn(t, estilo) {
    const chords = progresionMidi(estilo);
    const loopSeg = 8;
    const acordeDur = loopSeg / chords.length;
    const local = ((t % loopSeg) + loopSeg) % loopSeg;
    const idx = Math.min(chords.length - 1, Math.floor(local / acordeDur));
    const chord = chords[idx];
    const env = Math.min(1, (local % acordeDur) / 0.04) * Math.min(1, (acordeDur - (local % acordeDur)) / 0.08);
    let sample = Math.sin(2 * Math.PI * frecuenciaMidi(chord[0] - 12) * t) * 0.22;
    chord.forEach((note, n) => {
        sample += Math.sin(2 * Math.PI * frecuenciaMidi(note) * t) * (n === 0 ? 0.16 : 0.07);
    });
    return Math.max(-1, Math.min(1, sample * env));
}

async function midiBufferAMp3(segundos, estilo) {
    if (typeof lamejs === "undefined" || !lamejs.Mp3Encoder) {
        throw new Error("Motor MP3 no cargado. Recarga la página (Ctrl+F5).");
    }
    const sampleRate = 22050;
    const total = Math.max(1, Math.ceil(segundos * sampleRate));
    const encoder = new lamejs.Mp3Encoder(1, sampleRate, 96);
    const bloque = 1152;
    const pcm = new Int16Array(bloque);
    const parts = [];
    for (let i = 0; i < total; i += bloque) {
        const n = Math.min(bloque, total - i);
        for (let j = 0; j < bloque; j++) {
            const t = (i + j) / sampleRate;
            const v = j < n ? muestraMidiEn(t, estilo) : 0;
            pcm[j] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
        }
        const buf = encoder.encodeBuffer(pcm);
        if (buf.length > 0) parts.push(buf);
        if (i % (bloque * 80) === 0) await new Promise((r) => setTimeout(r, 0));
    }
    const fin = encoder.flush();
    if (fin.length > 0) parts.push(fin);
    return new File([new Blob(parts, { type: "audio/mpeg" })], `estudio-midi-${segundos}s.mp3`, { type: "audio/mpeg" });
}

async function generarMidiEstudio() {
    const status = $("#status-midi-estudio");
    const btn = $("#btn-generar-midi");
    const btnDl = $("#btn-descargar-midi");
    const btnDlAudio = $("#btn-descargar-midi-audio");
    const btnUsar = $("#btn-usar-midi-audio");
    let estilo = $("#estudio-estilo-midi")?.value || "calma";
    const duracionSeg = clampDuracionEstudio($("#estudio-duracion-midi")?.value);
    const pistaHint = ($("#nombre-pista-video")?.value || $("#estudio-prompt-imagen")?.value || $("#estudio-tema-letra")?.value || "").trim();

    if (btn) { btn.disabled = true; btn.textContent = "Componiendo..."; }
    if (status) status.textContent = `Director Semántico + MIDI (${duracionSeg} s)...`;

    try {
        if (pistaHint.length >= 8) {
            try {
                const { ok, data: d } = await fetchEstudio("/estudio/director", {
                    orden: pistaHint,
                    modalidad: "musica"
                }, { timeoutMs: 20000 });
                const mood = String(d?.director?.brief_musica?.estilo || d?.director?.brief_musica?.mood || "").toLowerCase();
                if (ok && mood) {
                    if (/energia|energet|accion|upbeat/.test(mood)) estilo = "energia";
                    else if (/cinema|drama|epico|epic/.test(mood)) estilo = "cinematico";
                    else if (/corpo|negocio|clean/.test(mood)) estilo = "corporativo";
                    else if (/region|folk|acust/.test(mood)) estilo = "regional";
                    else if (/calma|suave|pad|ambient/.test(mood)) estilo = "calma";
                    const sel = $("#estudio-estilo-midi");
                    if (sel && [...sel.options].some((o) => o.value === estilo)) sel.value = estilo;
                }
            } catch {
                /* MIDI local sigue aunque el director falle */
            }
        }

        midiEstudioBlob = construirArchivoMidi(duracionSeg, estilo);
        midiEstudioAudioFile = await midiBufferAMp3(duracionSeg, estilo);
        if (btnDl) btnDl.style.display = "inline-block";
        if (btnDlAudio) btnDlAudio.style.display = "inline-block";
        if (btnUsar) btnUsar.style.display = "inline-block";
        if (status) {
            status.textContent = `Listo: ${duracionSeg} s · estilo ${estilo} · ${(midiEstudioAudioFile.size / 1024).toFixed(0)} KB. Descarga el MIDI, el audio o ponlo en el riel de fondo.`;
        }
    } catch (e) {
        if (status) status.textContent = "Error: " + e.message;
        alert("No se pudo generar el MIDI: " + e.message);
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = "🎹 Generar MIDI y audio"; }
    }
}

function nombreDescargaEstudio(base, mime) {
    if (globalThis.EstudioViam?.nombreArchivoEstudio) {
        return globalThis.EstudioViam.nombreArchivoEstudio(base, mime);
    }
    const tipo = String(mime || "");
    let ext = "bin";
    if (tipo.includes("mp4")) ext = "mp4";
    else if (tipo.includes("webm")) ext = "webm";
    else if (tipo.includes("mpeg") || tipo.includes("mp3")) ext = "mp3";
    else if (tipo.includes("wav")) ext = "wav";
    else if (tipo.includes("png")) ext = "png";
    else if (tipo.includes("webp")) ext = "webp";
    else if (tipo.includes("jpeg") || tipo.includes("jpg") || tipo.startsWith("image/")) ext = "jpg";
    else if (tipo.includes("midi")) ext = "mid";
    else if (tipo.includes("text")) ext = "txt";
    const hoy = new Date();
    const fecha = `${hoy.getFullYear()}${String(hoy.getMonth() + 1).padStart(2, "0")}${String(hoy.getDate()).padStart(2, "0")}`;
    return `${base}-${fecha}.${ext}`;
}

function descargarMidiEstudio() {
    if (!midiEstudioBlob) {
        alert("Primero genera el MIDI.");
        return;
    }
    descargarBlobEstudio(midiEstudioBlob, "midi-viam");
}

function descargarMidiAudioEstudio() {
    if (!midiEstudioAudioFile) {
        alert("Primero genera el MIDI.");
        return;
    }
    descargarBlobEstudio(midiEstudioAudioFile, "midi-audio-viam");
    const st = $("#status-midi-estudio");
    if (st) st.textContent = "Audio MIDI descargado a tu dispositivo.";
}

/** Descarga al dispositivo un blob del Estudio (foto, clip, voz). */
function descargarBlobEstudio(blob, nombreBase) {
    if (!blob) return false;
    const nombre = nombreDescargaEstudio(nombreBase, blob.type);
    if (globalThis.EstudioViam?.descargarBlobEstudio) {
        return globalThis.EstudioViam.descargarBlobEstudio(blob, nombre);
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return true;
}

function descargarImagenEstudio() {
    if (!imagenEstudioBlob) {
        alert("Primero genera una imagen.");
        return;
    }
    descargarBlobEstudio(imagenEstudioBlob, "imagen-viam");
    const st = $("#status-imagen-estudio");
    if (st) st.textContent = "Imagen descargada a tu dispositivo. También puedes añadirla a la pizarra.";
}

function descargarClipEstudio() {
    if (!clipEstudioBlob) {
        alert("Primero genera un clip.");
        return;
    }
    const base = clipEstudioTipo === "video" ? "clip-viam" : "placa-viam";
    descargarBlobEstudio(clipEstudioBlob, base);
    const st = $("#status-clip-estudio");
    if (st) {
        st.textContent = clipEstudioTipo === "video"
            ? "Video descargado a tu dispositivo."
            : "Placa del clip descargada a tu dispositivo (foto). Reintenta Generar clip para video nativo.";
    }
}

function descargarVozEstudio() {
    if (!vozEstudioAudioFile) {
        alert("Primero genera la voz.");
        return;
    }
    descargarBlobEstudio(vozEstudioAudioFile, "voz-viam");
    const st = $("#status-voz-estudio");
    if (st) st.textContent = "Voz descargada a tu dispositivo. También puedes ponerla en el riel de locución.";
}

function descargarDiscursoEstudio() {
    if (!letraEstudioGenerada) {
        alert("Primero genera un discurso.");
        return;
    }
    const blob = new Blob([letraEstudioGenerada], { type: "text/plain;charset=utf-8" });
    descargarBlobEstudio(blob, "discurso-viam");
    const st = $("#status-letra-estudio");
    if (st) st.textContent = "Discurso descargado a tu dispositivo.";
}

async function usarMidiComoAudio() {
    if (!midiEstudioAudioFile) {
        alert("Primero genera el MIDI.");
        return;
    }
    await cargarAudio(midiEstudioAudioFile, "fondo");
    $("#status-midi-estudio").textContent = "MIDI en el riel 2 de fondo. La locución se queda en el riel 1.";
}

function clampDuracionEstudio(seg) {
    const lim = limitesActuales();
    const n = Number(seg);
    if (!Number.isFinite(n)) return lim.minSeg;
    return Math.max(lim.minSeg, Math.min(lim.maxSeg, Math.round(n)));
}

function actualizarCamposDuracionEstudio() {
    const lim = limitesActuales();
    ["estudio-duracion-discurso", "estudio-duracion-midi"].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.min = String(lim.minSeg);
        el.max = String(lim.maxSeg);
        const actual = Number(el.value);
        if (!Number.isFinite(actual) || actual < lim.minSeg) el.value = String(lim.minSeg);
        if (actual > lim.maxSeg) el.value = String(lim.maxSeg);
    });
    const voz = limitesVoz();
    const vozEl = $("#estudio-voz-maxseg");
    if (vozEl) vozEl.value = String(voz.maxSeg);
    const hintVoz = $("#hint-duracion-voz");
    if (hintVoz) {
        if (esPropietario()) {
            hintVoz.textContent = "Propietario: sin tope de duración. El speech completo se respeta (120 s o más).";
        } else if (isPremium) {
            hintVoz.textContent = "Automático (Premium): la IA usa el tiempo que necesita, hasta 4 min por toma.";
        } else {
            hintVoz.textContent = "Automático: la IA usa el tiempo que necesita, hasta 8 s, para un video gratuito de 5 a 8 s. Premium sube a 4 min.";
        }
    }
    const clipSel = $("#estudio-duracion-clip");
    if (clipSel) {
        const c = limitesClip();
        Array.from(clipSel.options).forEach((opt) => {
            const n = Number(opt.value);
            opt.disabled = n > c.maxSeg || n < c.minSeg;
        });
        if (Number(clipSel.value) > c.maxSeg) clipSel.value = String(c.maxSeg);
        if (Number(clipSel.value) < c.minSeg) clipSel.value = String(c.minSeg);
        if (![...clipSel.options].some((opt) => Number(opt.value) === Number(clipSel.value) && !opt.disabled)) {
            clipSel.value = String(c.maxSeg);
        }
    }
    const hint = $("#hint-duracion-discurso");
    if (hint) {
        hint.textContent = isPremium
            ? "Premium: 5 segundos a 1 hora. El discurso sale corto o largo según este tiempo."
            : "Gratis: 5 a 8 segundos de alta calidad. El discurso se ajusta a ese tiempo.";
    }
}

function configurarTabsEstudio() {
    const barra = document.querySelector("#seccion-estudio-viam .tabs-estudio");
    if (!barra || barra.dataset.registro === "1" || barra.dataset.delegado === "1") return;
    barra.dataset.delegado = "1";
    barra.addEventListener("click", (ev) => {
        const tab = ev.target.closest(".tab-estudio");
        if (!tab || !barra.contains(tab)) return;
        if (window.EstudioViam?.activarPestana?.(tab.dataset.tab)) return;
        document.querySelectorAll(".tab-estudio").forEach((t) => t.classList.remove("activo"));
        document.querySelectorAll(".panel-estudio").forEach((p) => p.classList.remove("activo"));
        tab.classList.add("activo");
        const panel = document.getElementById(`panel-estudio-${tab.dataset.tab}`);
        if (panel) panel.classList.add("activo");
    });
}

async function fetchRailwayViaProxy(endpoint, options = {}) {
    await ensureAccessToken();
    const proxyUrl = `/.netlify/functions/railway-path-proxy?path=${encodeURIComponent(endpoint)}`;
    const isFormData = options.body instanceof FormData;
    if (isFormData) {
        return fetch(proxyUrl, {
            method: options.method || "POST",
            headers: authHeaders(),
            body: options.body
        });
    }
    const headers = authHeaders({ Accept: "application/json", ...(options.headers || {}) });
    if (options.body) headers["Content-Type"] = "application/json";
    return fetch(proxyUrl, {
        method: options.method || "POST",
        headers,
        body: options.body
    });
}

function mensajeErrorMotorRailway(status, detalle) {
    if (status === 413 || /payload too large|demasiado grande|entity too large/i.test(String(detalle || ""))) {
        return "El archivo supera el límite de subida (~3.8 MB por archivo vía Netlify). El sistema comprimirá el audio automáticamente; si persiste, usa un MP3 más corto o un clip de video más ligero.";
    }
    if (status === 502 || status === 503 || /failed to respond/i.test(String(detalle || ""))) {
        return "Motor Railway no responde (502). Entra a Railway → EcosistemaCMSVIAM → Deployments → Redeploy. Revisa también que la variable PORT exista.";
    }
    if (/failed to fetch/i.test(String(detalle || ""))) {
        return "No hay conexión con Railway. El servicio puede estar caído o reiniciándose — espera 1 minuto e intenta de nuevo.";
    }
    return detalle || `Error del motor (${status || "desconocido"})`;
}

async function motorRailwayDisponible() {
    try {
        const r = await fetch("/.netlify/functions/railway-path-proxy?path=%2Fhealth", { method: "GET" });
        if (r.ok) return true;
        console.warn("Health Railway:", r.status);
    } catch (e) {
        console.warn("Health Railway no disponible:", e.message);
    }
    return false;
}

async function fetchRailwayPreferProxy(endpoint, options = {}) {
    try {
        const r = await fetchRailwayViaProxy(endpoint, options);
        if (r.ok || r.status === 202) return r;
        const d = await r.clone().json().catch(() => ({}));
        const msg = d.error || d.detalle || d.message || r.status;
        console.warn(`Proxy ${endpoint}:`, msg);
        if (r.status === 502 || r.status === 503) {
            throw new Error(mensajeErrorMotorRailway(r.status, msg));
        }
        return r;
    } catch (e) {
        if (/Motor Railway|No hay conexión/i.test(e.message)) throw e;
        throw new Error(mensajeErrorMotorRailway(0, e.message));
    }
}

async function comprimirImagenParaRender(file, maxW = 1280, maxH = 720, calidad = 0.85) {
    if (!file.type.startsWith("image/")) return file;
    if (file.size <= 900000) return file;
    const bitmap = await createImageBitmap(file);
    const escala = Math.min(1, maxW / bitmap.width, maxH / bitmap.height);
    const w = Math.max(1, Math.round(bitmap.width * escala));
    const h = Math.max(1, Math.round(bitmap.height * escala));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d").drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", calidad));
    if (!blob) return file;
    if (blob.size > LIMITE_SUBIDA_NETLIFY && calidad > 0.45) {
        return comprimirImagenParaRender(file, Math.round(maxW * 0.85), Math.round(maxH * 0.85), calidad - 0.15);
    }
    const nombre = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    console.info(`Imagen optimizada: ${(file.size / 1024).toFixed(0)} KB → ${(blob.size / 1024).toFixed(0)} KB`);
    return new File([blob], nombre, { type: "image/jpeg" });
}

async function prepararArchivosRender({ audio, audioFondo, portada, cierre, mediaItems }) {
    const archivos = [];
    async function prepararAudio(file, campo, etiqueta) {
        let audioSubida = file;
        const necesitaReducir = file.size > UMBRAL_COMPRESION_AUDIO || esAudioSinComprimir(file);
        if (necesitaReducir) {
            logAudioAviso(
                esAudioSinComprimir(file)
                    ? `${etiqueta} sin comprimir — convirtiendo a MP3 ligero para subida...`
                    : `${etiqueta} ${(file.size / (1024 * 1024)).toFixed(1)} MB — comprimiendo para subida segura...`
            );
            audioSubida = await comprimirAudioParaSubida(file);
            if (
                esAudioYaComprimido(file) &&
                audioSubida.size >= file.size &&
                file.size <= LIMITE_SUBIDA_NETLIFY
            ) {
                logAudioAviso("La compresión no redujo el peso — se usa el MP3 original.");
                audioSubida = file;
            } else {
                logAudioOk(`${etiqueta} listo para render (${(audioSubida.size / (1024 * 1024)).toFixed(1)} MB MP3)`);
            }
        }
        if (audioSubida.size > LIMITE_SUBIDA_NETLIFY) {
            logAudioAviso("Aún supera el límite — recompresión agresiva...");
            audioSubida = await comprimirAudioParaSubida(audioSubida, { forzarAgresivo: true });
        }
        if (audioSubida.size > LIMITE_SUBIDA_NETLIFY) {
            throw new Error(
                `El audio sigue pesando ${(audioSubida.size / (1024 * 1024)).toFixed(1)} MB tras comprimir. Usa un MP3 más corto o a menor bitrate.`
            );
        }
        archivos.push({ campo, file: audioSubida, etiqueta: etiqueta || audioSubida.name });
    }
    if (audio) await prepararAudio(audio, "audio", audio.name || "locución");
    if (audioFondo) await prepararAudio(audioFondo, "audio_fondo", audioFondo.name || "fondo");
    if (portada) {
        const img = await comprimirImagenParaRender(portada);
        archivos.push({ campo: "portada_file", file: img, etiqueta: img.name });
    }
    if (cierre) {
        const img = await comprimirImagenParaRender(cierre);
        archivos.push({ campo: "cierre_file", file: img, etiqueta: img.name });
    }
    for (let i = 0; i < mediaItems.length; i++) {
        const item = mediaItems[i];
        const campo = item.tipo === "video" ? `video_${i}` : `imagen_${i}`;
        let file = item.tipo === "imagen" ? await comprimirImagenParaRender(item.file) : item.file;
        if (file.size > LIMITE_SUBIDA_NETLIFY) {
            throw new Error(
                `"${file.name}" pesa ${(file.size / (1024 * 1024)).toFixed(1)} MB. Cada archivo debe ser menor a ~3.8 MB para subirse al motor. Usa un clip más corto o comprímelo antes.`
            );
        }
        archivos.push({ campo, file, etiqueta: file.name });
    }
    return archivos;
}

async function subirArchivoRenderSesion(uploadId, campo, file, { reintento = true } = {}) {
    const fd = new FormData();
    fd.append("upload_id", uploadId);
    fd.append("campo", campo);
    fd.append("archivo", file, file.name || campo);
    const r = await fetchRailwayPreferProxy("/renderizar/subir", { method: "POST", body: fd });

    let d = {};
    try {
        d = await parseJsonSeguro(r);
    } catch (parseErr) {
        if (r.status === 413) d = { error: "payload too large" };
        else d = { error: parseErr.message || `HTTP ${r.status}` };
    }

    if (r.ok && d.success) return d;

    const es413 = r.status === 413 || /413|payload too large|entity too large|demasiado grande/i.test(
        String(d.error || d.detalle || d.message || "")
    );

    if (es413 && reintento && (campo === "audio" || campo === "audio_fondo")) {
        logAudioAviso("Subida rechazada (413) — recomprimiendo audio más agresivo...");
        const masLiviano = await comprimirAudioParaSubida(file, { forzarAgresivo: true });
        if (masLiviano.size >= file.size && file.size > LIMITE_SUBIDA_NETLIFY * 0.98) {
            throw new Error(mensajeErrorMotorRailway(413, "payload too large"));
        }
        return subirArchivoRenderSesion(uploadId, campo, masLiviano, { reintento: false });
    }

    if (es413) throw new Error(mensajeErrorMotorRailway(413, d.error || d.detalle || "413"));
    throw new Error(d.error || d.detalle || mensajeErrorMotorRailway(r.status, "Fallo al subir " + campo));
}

async function enviarRenderizadoPorPartes(meta, archivos, onProgreso) {
    if (onProgreso) onProgreso("Verificando motor Railway...");
    const online = await motorRailwayDisponible();
    if (!online) {
        throw new Error(mensajeErrorMotorRailway(502, "Application failed to respond"));
    }

    const rSesion = await fetchRailwayPreferProxy("/renderizar/sesion", { method: "POST" });
    const sesion = await parseJsonSeguro(rSesion);
    if (!rSesion.ok || !sesion.upload_id) {
        throw new Error(mensajeErrorMotorRailway(rSesion.status, sesion.error || sesion.detalle || sesion.message));
    }
    const uploadId = sesion.upload_id;

    for (let i = 0; i < archivos.length; i++) {
        const { campo, file, etiqueta } = archivos[i];
        if (onProgreso) onProgreso(`Subiendo ${i + 1}/${archivos.length}: ${etiqueta || campo}...`);
        await subirArchivoRenderSesion(uploadId, campo, file);
    }

    if (onProgreso) onProgreso("Iniciando renderizado en Railway...");
    const body = JSON.stringify({ upload_id: uploadId, ...meta });
    const rInicio = await fetchRailwayPreferProxy("/renderizar/iniciar", {
        method: "POST",
        body
    });
    return { respuesta: rInicio, resultado: await parseJsonSeguro(rInicio) };
}

async function enviarRenderizado(formData) {
    await ensureAccessToken();
    return fetch("/.netlify/functions/render-proxy", {
        method: "POST",
        headers: authHeaders(),
        body: formData
    });
}

async function parseJsonSeguro(respuesta) {
    const texto = await respuesta.text();
    try {
        return JSON.parse(texto);
    } catch {
        const limpio = texto.replace(/<[^>]+>/g, " ").trim();
        throw new Error(limpio.slice(0, 160) || "El servidor respondió con un error interno.");
    }
}

/** Clip puede responder NDJSON con pings para evitar Inactivity Timeout de Safari. */
async function parseEstudioResponse(respuesta, onStatus) {
    const ctype = String(respuesta.headers.get("content-type") || "").toLowerCase();
    if (ctype.includes("ndjson") || ctype.includes("x-ndjson")) {
        if (!respuesta.body || !respuesta.body.getReader) {
            const texto = await respuesta.text();
            const lineas = texto.split("\n").map((l) => l.trim()).filter(Boolean);
            let last = null;
            for (const line of lineas) {
                try {
                    const obj = JSON.parse(line);
                    if (obj.type === "result") last = obj;
                    else if (typeof onStatus === "function" && obj.type === "status") onStatus(obj);
                } catch { /* ignore */ }
            }
            if (last) {
                const { type, ...rest } = last;
                return rest;
            }
            return { error: "Respuesta del Estudio incompleta. Vuelve a intentar." };
        }
        const reader = respuesta.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        let last = null;
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const partes = buf.split("\n");
            buf = partes.pop() || "";
            for (const line of partes) {
                const t = line.trim();
                if (!t) continue;
                try {
                    const obj = JSON.parse(t);
                    if (obj.type === "result") last = obj;
                    else if (typeof onStatus === "function" && (obj.type === "status" || obj.type === "ping")) {
                        onStatus(obj);
                    }
                } catch { /* ignore partial */ }
            }
        }
        if (last) {
            const { type, ...rest } = last;
            return rest;
        }
        return { error: "Respuesta del Estudio incompleta. Vuelve a intentar." };
    }
    return parseJsonSeguro(respuesta);
}

async function descargarVideoFinal() {
    const r = await fetchRailwayViaProxy("/descargar", { method: "GET" });
    if (!r.ok) throw new Error("No se pudo descargar el video.");
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "video_diamante.mp4";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function finalizarRenderizadoExitoso() {
    const statusText = $("#status-text");
    const loadingBox = $("#loading-box");
    if (statusText) {
        statusText.textContent = "✅ ¡Video generado y descargado con éxito!";
        statusText.style.color = "#00FF66";
    }
    if (loadingBox) loadingBox.style.display = "none";
    window.renderInterval = null;
}

function mostrarGraciasCompra() {
    const modal = $("#gracias-modal");
    if (modal) modal.showModal();
    if (typeof window.mostrarGraciasEcosistema === "function") {
        window.mostrarGraciasEcosistema();
    }
}

function aplicarCuotaMovimientoEnLista(lista) {
    if (esPropietario()) {
        let cobrados = 0;
        for (let i = 0; i < lista.length; i++) {
            if (lista[i]?.movimiento) cobrados += 1;
        }
        return { cobrados, recortados: 0 };
    }
    const max = limiteMovimiento();
    let remaining = Math.max(0, max - (estudioUsoHoy().movimiento || 0));
    let cobrados = 0;
    let recortados = 0;
    for (let i = 0; i < lista.length; i++) {
        const item = lista[i];
        if (!item.movimiento) continue;
        if (mediaItems[i]?.movimientoIncluido) continue;
        if (remaining <= 0) {
            item.movimiento = false;
            recortados += 1;
        } else {
            remaining -= 1;
            cobrados += 1;
        }
    }
    return { cobrados, recortados };
}

function registrarMovimientoRender(cantidad) {
    if (cantidad <= 0) return;
    const u = estudioUsoHoy();
    u.movimiento = (u.movimiento || 0) + cantidad;
    guardarEstudioUso(u);
    actualizarCuotaEstudio();
}

function limitesActuales() {
    if (esPropietario()) return LIMITES.propietario;
    return isPremium ? LIMITES.premium : LIMITES.gratuito;
}

function hoyKey() {
    return new Date().toISOString().slice(0, 10);
}

function rendersHoy() {
    return parseInt(localStorage.getItem(`vd_renders_${hoyKey()}`) || "0", 10);
}

function incrementarRenders() {
    const k = `vd_renders_${hoyKey()}`;
    localStorage.setItem(k, String(rendersHoy() + 1));
    actualizarIndicadorPlan();
}

function revocarUrls() {
    objectUrls.forEach((u) => URL.revokeObjectURL(u));
    objectUrls = [];
}

function estimarDuracionAudio(file) {
    return new Promise((resolve) => {
        const url = URL.createObjectURL(file);
        const audio = new Audio();
        audio.preload = "metadata";
        audio.onloadedmetadata = () => {
            URL.revokeObjectURL(url);
            resolve(audio.duration && isFinite(audio.duration) ? audio.duration : 0);
        };
        audio.onerror = () => {
            URL.revokeObjectURL(url);
            resolve(0);
        };
        audio.src = url;
    });
}

function aplicarModoPremiumUI() {
    const banner = $("#banner-upgrade");
    const panel = $("#panel-bienvenida-premium");
    const hintEstudio = $("#hint-estudio");
    const hintPizarra = $("#hint-pizarra");
    const hintSub = $("#hint-subtitulos");
    const welcomeMsg = $("#premium-welcome-msg");

    if (banner) banner.style.display = isPremium ? "none" : "block";
    if (panel) panel.style.display = isPremium ? "block" : "none";

    if (isPremium) {
        if (welcomeMsg) {
            if (premiumMeta.permanent) {
                welcomeMsg.textContent = "Acceso de propietario — sin límites diarios en render ni Estudio VIAM. Todo desbloqueado para ti.";
            } else if (premiumMeta.status === "warning") {
                welcomeMsg.textContent = `Membresía activa — te quedan ${premiumMeta.daysLeft} días. Considera renovar pronto.`;
            } else if (premiumMeta.status === "last_day") {
                welcomeMsg.textContent = "¡Hoy es el último día de tu membresía Premium! Renueva para no perder beneficios.";
            } else {
                welcomeMsg.textContent = `Membresía activa — ${premiumMeta.daysLeft} días restantes. Todo desbloqueado para ti.`;
            }
        }
        if (hintEstudio) {
            hintEstudio.textContent = esPropietario()
                ? "Estudio VIAM propietario: imagen, voz, clip y movimiento sin cuota diaria."
                : "Estudio VIAM Premium: voz IA hasta 4 min (20/día) en el riel de locución, MIDI/MP3 en el riel de fondo, movimiento Ken Burns en 30 imágenes, clips 5–12 s (5/día).";
            hintEstudio.style.color = "#E8DDB5";
        }
        if (hintPizarra) {
            hintPizarra.textContent = "Pizarra Premium: hasta 30 imágenes y videos MP4. Activa movimiento cinematográfico en cada foto. Arrastra para alternar el orden.";
            hintPizarra.style.color = "#E8DDB5";
        }
        if (hintSub) {
            hintSub.textContent = "Transcribe con IA, corrige la letra y activa subtítulos karaoke sincronizados con la voz.";
            hintSub.style.color = "#E8DDB5";
        }
    } else {
        if (hintEstudio) {
            hintEstudio.textContent = "Plan gratuito: video de 5 a 8 s en alta calidad. Imagen HD, discurso, MIDI, voz IA (8 s, 3/día), movimiento (5/día) y clip 5–8 s (1/día). Premium abre videos largos y más escenas.";
            hintEstudio.style.color = "#BCB4B4";
        }
        if (hintPizarra) {
            hintPizarra.textContent = "Arrastra imágenes y videos. Activa movimiento Ken Burns en las fotos (5/día gratis). Gratuito: 3 imgs + 1 video para un clip de 5–8 s · Premium: 30 imgs y escenas múltiples.";
            hintPizarra.style.color = "#BCB4B4";
        }
        if (hintSub) {
            hintSub.textContent = "La IA transcribe respetando acentos en español. Puedes corregir la letra antes de renderizar.";
            hintSub.style.color = "#BCB4B4";
        }
    }
    actualizarCuotaEstudio();
    actualizarCamposDuracionEstudio();
}

function mostrarBienvenidaPremium(esNuevo = false) {
    aplicarModoPremiumUI();
    if (esNuevo) {
        $("#guia-premium-modal")?.showModal();
    }
}

function cerrarSesionPremium() {
    if (!confirm("¿Cerrar sesión Premium en este dispositivo? Podrás volver a entrar con tu código CMS-XXXXXX.")) return;
    localStorage.removeItem("video_diamante_premium_code");
    localStorage.removeItem("video_diamante_access_token");
    accessToken = "";
    isPremium = false;
    premiumMeta = { daysLeft: 0, status: "", permanent: false };
    aplicarModoPremiumUI();
    actualizarIndicadorPlan();
    actualizarAvisoAudio();
    ensureAccessToken();
}

function agregarMensajeChat(rol, texto) {
    const hist = $("#chat-asistente-historial");
    if (!hist) return;
    const div = document.createElement("div");
    div.className = rol === "user" ? "chat-msg-user" : "chat-msg-bot";
    div.textContent = texto;
    hist.appendChild(div);
    hist.scrollTop = hist.scrollHeight;
}

async function enviarConsultaAsistente() {
    if (!isPremium) {
        alert("El asistente IA está disponible solo para miembros Premium.");
        return;
    }
    const input = $("#asistente-input");
    const status = $("#asistente-status");
    const btn = $("#btn-enviar-asistente");
    const code = localStorage.getItem("video_diamante_premium_code");
    const msg = input?.value.trim();
    if (!msg) return alert("Escribe tu pregunta.");
    if (!code) return alert("No hay código de membresía activo.");

    if (btn) btn.disabled = true;
    if (status) status.textContent = "El asistente está pensando...";
    agregarMensajeChat("user", msg);
    if (input) input.value = "";

    try {
        const r = await fetch("/.netlify/functions/video-diamante-guia", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code, message: msg })
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "No se pudo obtener respuesta.");
        agregarMensajeChat("bot", d.reply);
        if (status) {
            status.textContent = typeof d.consultasRestantes === "number"
                ? `Consultas restantes hoy: ${d.consultasRestantes}`
                : "";
        }
    } catch (e) {
        agregarMensajeChat("bot", "Error: " + e.message);
        if (status) status.textContent = "";
    } finally {
        if (btn) btn.disabled = false;
    }
}

function actualizarIndicadorPlan() {
    const el = $("#plan-indicator");
    const lim = limitesActuales();
    const restantes = lim.maxDia - rendersHoy();
    const secMarca = $("#seccion-marca-agua");
    const avisoGratuito = $("#aviso-marca-gratuito");
    if (secMarca) secMarca.style.display = isPremium ? "block" : "none";
    if (avisoGratuito) avisoGratuito.style.display = isPremium ? "none" : "block";
    if (!el) return;
    if (isPremium) {
        if (esPropietario()) {
            el.textContent = `👑 Propietario — renders/estudio sin límite · audio libre · tipografía a tu escala`;
        } else {
            const dias = premiumMeta.daysLeft > 0
                ? ` · ${premiumMeta.daysLeft} días`
                : "";
            el.textContent = `💎 Premium activo — ${restantes} renders hoy (máx. ${lim.maxDia}) · audio 5 s – 1 h · ${lim.maxImg} imgs${dias}`;
        }
        el.style.color = "#FFFD00";
        el.title = "Clic para gestionar tu membresía Premium";
        el.style.cursor = "pointer";
    } else {
        el.textContent = `🆓 Plan Gratuito — ${restantes}/${lim.maxDia} renders hoy · video 5–8 s de alta calidad · ${lim.maxImg} imgs`;
        el.style.color = "#D4AF37";
        el.title = "";
        el.style.cursor = "default";
    }
}

async function verificarMembresiaDetalle(codigo = null) {
    const codigoLimpio = codigo ? String(codigo).trim().toUpperCase() : "";
    const headers = window.EcosistemaCuenta
        ? await window.EcosistemaCuenta.authHeaders({ "Content-Type": "application/json" })
        : { "Content-Type": "application/json" };
    const body = { productoRequerido: "video_diamante_premium" };
    if (codigoLimpio.length >= 5) body.code = codigoLimpio;
    else if (!window.EcosistemaCuenta) {
        return { ok: false, error: "Ingresa un código válido (ej. CMS-XXXXXX)." };
    }
    try {
        const r = await fetch("/.netlify/functions/member-status", {
            method: "POST",
            headers,
            body: JSON.stringify(body),
        });
        const d = await r.json();
        if (!r.ok) return { ok: false, error: d.error || "Código no encontrado." };
        if (d.status === "expired") return { ok: false, error: "Tu membresía expiró. Renueva tu plan Premium." };
        if (!["active", "warning", "last_day"].includes(d.status)) {
            return { ok: false, error: "Membresía no activa para Video Diamante." };
        }
        if (d.accessToken) guardarAccessToken(d.accessToken);
        if (d.legacy_code) localStorage.setItem("video_diamante_premium_code", d.legacy_code);
        return { ok: true, status: d.status, daysLeft: d.daysLeft, permanent: !!d.permanent, legacy_code: d.legacy_code };
    } catch {
        return { ok: false, error: "Error de conexión. Intenta de nuevo." };
    }
}

async function verificarMembresia(codigo) {
    const r = await verificarMembresiaDetalle(codigo);
    return r.ok;
}

function abrirModalPremium(foco = "codigo") {
    const modal = $("#premium-modal");
    const memberInput = $("#member-code-input");
    const stripeInput = $("#stripe-session-code");
    const memberStatus = $("#member-code-status");
    const stripeStatus = $("#verification-status");
    if (memberStatus) memberStatus.textContent = "";
    if (stripeStatus) stripeStatus.textContent = "";
    const guardado = localStorage.getItem("video_diamante_premium_code");
    if (memberInput && guardado) memberInput.value = guardado;
    modal?.showModal();
    if (foco === "stripe" && stripeInput) stripeInput.focus();
    else memberInput?.focus();
}

async function activarConCodigoMiembro() {
    const input = $("#member-code-input");
    const status = $("#member-code-status");
    const codigo = input?.value.trim().toUpperCase();
    if (!codigo) return alert("Ingresa tu código CMS-XXXXXX.");
    if (status) { status.textContent = "Verificando..."; status.style.color = "#D4AF37"; }
    const r = await verificarMembresiaDetalle(codigo);
    if (r.ok) {
        isPremium = true;
        premiumMeta = { daysLeft: r.daysLeft, status: r.status, permanent: !!r.permanent };
        localStorage.setItem("video_diamante_premium_code", codigo);
        if (status) {
            const aviso = r.permanent
                ? "¡Bienvenido, propietario! Sin límites diarios en render ni Estudio VIAM."
                : r.status === "warning"
                ? `¡Bienvenido! Te quedan ${r.daysLeft} días de membresía.`
                : r.status === "last_day"
                    ? "¡Bienvenido! Hoy es el último día de tu membresía."
                    : `¡Premium activo! Te quedan ${r.daysLeft} días.`;
            status.textContent = aviso;
            status.style.color = "#00FF66";
        }
        actualizarIndicadorPlan();
        actualizarAvisoAudio();
        mostrarBienvenidaPremium(true);
        setTimeout(() => $("#premium-modal")?.close(), 1200);
    } else if (status) {
        status.textContent = r.error || "Código inválido";
        status.style.color = "#FF3333";
    }
}

function configurarDragZone(zona, onFiles) {
    if (!zona) return;
    ["dragenter", "dragover"].forEach((ev) => {
        zona.addEventListener(ev, (e) => {
            e.preventDefault();
            zona.classList.add("zona-activa");
        });
    });
    ["dragleave", "drop"].forEach((ev) => {
        zona.addEventListener(ev, (e) => {
            e.preventDefault();
            zona.classList.remove("zona-activa");
        });
    });
    zona.addEventListener("drop", (e) => {
        e.preventDefault();
        if (e.dataTransfer?.files?.length) onFiles(e.dataTransfer.files);
    });
}

function agregarMedios(files, tipoForzado, extra = {}) {
    const lim = limitesActuales();

    Array.from(files).forEach((file) => {
        const mime = String(file.type || "").toLowerCase();
        const nombre = String(file.name || "").toLowerCase();
        const mimeVideo = mime.startsWith("video/");
        const mimeImage = mime.startsWith("image/");
        const extVideo = /\.(mp4|webm|mov|mkv|m4v)$/i.test(nombre);
        const extImage = /\.(jpe?g|png|gif|webp|bmp|avif)$/i.test(nombre);

        // MIME/extensión mandan para no cruzar clips con fotos fijas.
        let esVideo = false;
        let esImagen = false;
        if (mimeVideo || (!mimeImage && extVideo)) {
            esVideo = true;
        } else if (mimeImage || (!mimeVideo && extImage)) {
            esImagen = true;
        } else if (tipoForzado === "video") {
            esVideo = true;
        } else if (tipoForzado === "imagen") {
            esImagen = true;
        } else {
            return;
        }

        const imgsActuales = mediaItems.filter((m) => m.tipo === "imagen").length;
        const vidsActuales = mediaItems.filter((m) => m.tipo === "video").length;

        if (esImagen && imgsActuales >= lim.maxImg) {
            const msg = `Máximo ${lim.maxImg} imágenes en plan ${lim.etiqueta}.`;
            if (isPremium) alert(msg);
            else mostrarUpgrade(msg);
            return;
        }
        if (!isPremium && esVideo && vidsActuales >= lim.maxVid) {
            mostrarUpgrade(`Límite de videos alcanzado en plan gratuito (${lim.maxVid}).`);
            return;
        }

        const movimiento = esImagen
            ? (typeof extra.movimiento === "boolean" ? extra.movimiento : movimientoPorDefecto())
            : false;

        mediaItems.push({
            id: Date.now() + Math.random(),
            tipo: esVideo ? "video" : "imagen",
            file,
            texto: extra.texto || "",
            silenciado: true,
            movimiento,
            movimientoIncluido: !!extra.movimientoIncluido,
            estilo_movimiento: extra.estilo_movimiento || estiloMovimientoActual(),
            origen: extra.origen || (esVideo ? "video" : "imagen")
        });
    });
    renderizarPizarras();
}

function renderizarPizarras() {
    revocarUrls();
    detenerPreviewsMovimientoPizarra();
    const cont = $("#pizarra-secuencia");
    if (!cont) return;
    cont.innerHTML = "";

    if (mediaItems.length === 0) {
        cont.innerHTML = '<p style="color:#888;font-size:0.9rem;padding:12px;">Arrastra aquí imágenes y videos, o usa los botones de arriba. Luego reordénalos alternando como quieras.</p>';
        configurarDragZone(cont, (files) => agregarMedios(files, null));
        return;
    }

    mediaItems.forEach((item, index) => {
        const url = URL.createObjectURL(item.file);
        objectUrls.push(url);

        const celda = document.createElement("div");
        celda.className = `celda-media tipo-${item.tipo}`;
        celda.draggable = true;
        celda.dataset.index = String(index);

        const preview = item.tipo === "video"
            ? `<video src="${url}" class="miniatura-media" muted playsinline></video>`
            : (item.movimiento
                ? `<canvas class="miniatura-media canvas-mov-celda" data-index="${index}" width="320" height="180"></canvas>
                   <img src="${url}" class="src-mov-celda" data-index="${index}" alt="" hidden>`
                : `<img src="${url}" class="miniatura-media" alt="">`);

        let badge = item.tipo === "video" ? "🎬 Video" : "🖼️ Imagen";
        if (item.origen === "clip_video") badge = "✨ Clip video";
        else if (item.origen === "clip_placa" || item.origen === "clip_cinematico") badge = "✨ Clip (placa)";
        else if (item.origen === "imagen_ia") badge = "🖼️ Imagen IA";

        const muteHtml = item.tipo === "video"
            ? `<label class="chk-silencio"><input type="checkbox" class="chk-mute" data-index="${index}" ${item.silenciado ? "checked" : ""}> Silenciar audio del clip</label>`
            : "";
        const movHtml = item.tipo === "imagen"
            ? `<label class="chk-movimiento"><input type="checkbox" class="chk-mov" data-index="${index}" ${item.movimiento ? "checked" : ""}> Movimiento cinematográfico</label>
               <select class="select-tipografia select-movimiento-celda" data-index="${index}" ${item.movimiento ? "" : "disabled"} title="Estilo Ken Burns de esta imagen">
                 ${htmlOpcionesMovimiento(item.estilo_movimiento || "zoom_in")}
               </select>
               <p class="hint-mov-celda">${item.movimiento ? "La miniatura anima el estilo elegido." : "Activa el movimiento para elegir estilo."}</p>`
            : "";

        celda.innerHTML = `
            <span class="tipo-badge">${badge}<span class="orden-badge">#${index + 1}</span></span>
            <span class="arrastrar-hint">⠿ Arrastrar para reordenar</span>
            ${preview}
            <input type="text" class="input-subtitulo input-texto-premium" data-index="${index}" placeholder="Texto para esta escena..." value="${item.texto.replace(/"/g, "&quot;")}">
            ${muteHtml}
            ${movHtml}
            <button type="button" class="btn-eliminar-celda" data-index="${index}">Remover</button>
        `;
        cont.appendChild(celda);
    });

    document.querySelectorAll(".input-subtitulo").forEach((inp) => {
        inp.addEventListener("input", function () {
            const i = parseInt(this.dataset.index, 10);
            if (mediaItems[i]) mediaItems[i].texto = this.value;
        });
    });
    document.querySelectorAll(".chk-mute").forEach((chk) => {
        chk.addEventListener("change", function () {
            const i = parseInt(this.dataset.index, 10);
            if (mediaItems[i]) mediaItems[i].silenciado = this.checked;
        });
    });
    document.querySelectorAll(".chk-mov").forEach((chk) => {
        chk.addEventListener("change", function () {
            const i = parseInt(this.dataset.index, 10);
            if (!mediaItems[i]) return;
            mediaItems[i].movimiento = this.checked;
            renderizarPizarras();
        });
    });
    document.querySelectorAll(".select-movimiento-celda").forEach((sel) => {
        sel.addEventListener("change", function () {
            const i = parseInt(this.dataset.index, 10);
            if (mediaItems[i]) mediaItems[i].estilo_movimiento = this.value;
        });
    });
    document.querySelectorAll(".btn-eliminar-celda").forEach((btn) => {
        btn.addEventListener("click", function () {
            mediaItems.splice(parseInt(this.dataset.index, 10), 1);
            renderizarPizarras();
        });
    });

    cont.querySelectorAll(".canvas-mov-celda").forEach((canvas) => {
        const i = parseInt(canvas.dataset.index, 10);
        const srcImg = cont.querySelector(`.src-mov-celda[data-index="${i}"]`);
        if (!srcImg || !mediaItems[i]) return;
        const boot = () => {
            iniciarPreviewMovimientoCelda(canvas, srcImg, () => mediaItems[i]?.estilo_movimiento || "zoom_in");
        };
        if (srcImg.complete && srcImg.naturalWidth) boot();
        else srcImg.addEventListener("load", boot, { once: true });
    });

    configurarReorden(cont);
    configurarDragZone(cont, (files) => agregarMedios(files, null));
}

function configurarReorden(contenedor) {
    let arrastrado = null;
    contenedor.querySelectorAll(".celda-media").forEach((celda) => {
        celda.addEventListener("dragstart", () => { arrastrado = celda; celda.classList.add("arrastrando"); });
        celda.addEventListener("dragend", () => { arrastrado = null; celda.classList.remove("arrastrando"); });
        celda.addEventListener("dragover", (e) => { e.preventDefault(); });
        celda.addEventListener("drop", (e) => {
            e.preventDefault();
            if (!arrastrado || arrastrado === celda) return;
            const from = parseInt(arrastrado.dataset.index, 10);
            const to = parseInt(celda.dataset.index, 10);
            const [moved] = mediaItems.splice(from, 1);
            mediaItems.splice(to, 0, moved);
            renderizarPizarras();
        });
    });
}

function formatoDuracion(seg) {
    const s = Math.ceil(seg);
    const min = Math.floor(s / 60);
    const resto = s % 60;
    return `${min}:${String(resto).padStart(2, "0")}`;
}

function mostrarUpgrade(mensaje) {
    if (isPremium) {
        alert(mensaje);
        return;
    }
    const modal = $("#upgrade-modal");
    const txt = $("#upgrade-mensaje");
    if (txt) txt.textContent = mensaje;
    if (modal) modal.showModal();
}

async function iniciarStripe(planTipo) {
    const origin = window.location.origin;
    const btn = planTipo === "anual" ? $("#btn-plan-anual") : $("#btn-plan-mensual");
    const txtOrig = btn?.textContent;
    if (btn) { btn.disabled = true; btn.textContent = "Redirigiendo a Stripe..."; }
    try {
        const headers = window.EcosistemaCuenta
            ? await window.EcosistemaCuenta.authHeaders({ "Content-Type": "application/json" })
            : { "Content-Type": "application/json" };
        const checkoutBody = {
                producto: "video_diamante_premium",
                planTipo,
                successUrl: `${origin}/video_diamante.html?payment_success=true&session_id={CHECKOUT_SESSION_ID}`,
                cancelUrl: `${origin}/video_diamante.html?payment_cancelled=true`
            };
        const r = await fetch("/.netlify/functions/create-checkout-session", {
            method: "POST",
            headers,
            body: JSON.stringify(window.EcosistemaUtm ? window.EcosistemaUtm.adjuntar(checkoutBody) : checkoutBody)
        });
        const d = await r.json();
        if (r.ok && d.url) window.location.href = d.url;
        else alert("Error Stripe: " + (d.error || "Desconocido"));
    } catch (e) {
        alert("No se pudo conectar con Stripe.");
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = txtOrig; }
    }
}

function formatearLetraDesdeSegmentos(segmentos, textoPlano) {
    if (Array.isArray(segmentos) && segmentos.length) {
        return segmentos.map((s) => String(s.text || "").trim()).filter(Boolean).join("\n");
    }
    return textoPlano || "";
}

function humanizarErrorTranscripcion(msg) {
    const m = String(msg || "");
    if (/GROQ_API_KEY/i.test(m)) {
        return "El servicio de transcripción IA no está configurado en el servidor (falta GROQ_API_KEY en Railway y Netlify). Contacta al administrador del ecosistema.";
    }
    if (/413|payload too large|entity too large|demasiado grande/i.test(m)) {
        return "El audio es demasiado pesado para enviarse al servidor (~3.8 MB máx. por petición). Recarga la página e intenta de nuevo; el sistema comprimirá el audio automáticamente.";
    }
    if (/internal error/i.test(m)) {
        return "Groq (IA de transcripción) respondió con error interno. Espera 30 segundos e intenta de nuevo. Si el audio es muy largo (>4 min), prueba con un fragmento más corto.";
    }
    return m || "Transcripción fallida";
}

function floatAInt16(float32Array) {
    const int16 = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
        const s = Math.max(-1, Math.min(1, float32Array[i]));
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return int16;
}

function logAudioOk(mensaje) {
    console.log(`[Video Diamante] ✅ ${mensaje}`);
}

function logAudioAviso(mensaje) {
    console.warn(`[Video Diamante] ⚠️ ${mensaje}`);
}

function logAudioError(mensaje, err) {
    console.error(`[Video Diamante] ❌ ${mensaje}`, err || "");
}

function nombreBaseSinExtension(nombre) {
    return String(nombre || "pista").replace(/\.[^.]+$/, "");
}

function extensionArchivo(file) {
    const nombre = String(file?.name || "").trim();
    const partes = nombre.split(".");
    if (partes.length < 2) return "";
    return partes.pop().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function mimeAudio(file) {
    return String(file?.type || "").toLowerCase();
}

/** MP3 / AAC / OGG / etc. ya comprimidos: no reencodear al cargar. */
function esAudioYaComprimido(file) {
    const ext = extensionArchivo(file);
    const mime = mimeAudio(file);
    if (["mp3", "mpeg", "mpga", "m4a", "aac", "ogg", "oga", "opus", "webm", "mp4"].includes(ext)) {
        return true;
    }
    if (
        mime.includes("mpeg") ||
        mime.includes("mp3") ||
        mime.includes("mp4") ||
        mime.includes("m4a") ||
        mime.includes("aac") ||
        mime.includes("ogg") ||
        mime.includes("opus") ||
        mime.includes("webm")
    ) {
        return true;
    }
    return false;
}

/** WAV / FLAC / AIFF: sí conviene convertir a MP3 al cargar. */
function esAudioSinComprimir(file) {
    const ext = extensionArchivo(file);
    const mime = mimeAudio(file);
    if (["wav", "wave", "aiff", "aif", "flac"].includes(ext)) return true;
    if (mime.includes("wav") || mime.includes("flac") || mime.includes("aiff")) return true;
    return false;
}

function esArchivoAudio(file) {
    if (!file) return false;
    if (mimeAudio(file).startsWith("audio/")) return true;
    if (esAudioYaComprimido(file) || esAudioSinComprimir(file)) return true;
    const ext = extensionArchivo(file);
    return ["mp3", "mpeg", "wav", "wave", "m4a", "aac", "ogg", "flac", "aiff", "aif", "opus", "webm"].includes(ext);
}

/** Solo formatos sin comprimir se convierten al cargar. El tamaño NO fuerza conversión. */
function necesitaConversionMp3(file) {
    if (esAudioYaComprimido(file)) return false;
    return esAudioSinComprimir(file);
}

/** Detecta MP3 por cabecera ID3 o frame sync (por si el nombre/MIME fallan). */
async function pareceMp3PorCabecera(file) {
    try {
        const buf = await file.slice(0, 12).arrayBuffer();
        const u8 = new Uint8Array(buf);
        if (u8.length >= 3 && u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) return true; // ID3
        if (u8.length >= 2 && u8[0] === 0xff && (u8[1] & 0xe0) === 0xe0) return true; // frame sync
    } catch {
        /* ignore */
    }
    return false;
}

async function decodificarArchivoAudio(file) {
    const arrayBuffer = await file.arrayBuffer();
    const ctx = new AudioContext();
    try {
        return await ctx.decodeAudioData(arrayBuffer.slice(0));
    } finally {
        await ctx.close();
    }
}

async function resampleAudioBuffer(audioBuffer, sampleRate, canales = 1) {
    const ch = Math.min(canales, audioBuffer.numberOfChannels) || 1;
    const offline = new OfflineAudioContext(
        ch,
        Math.max(1, Math.ceil(audioBuffer.duration * sampleRate)),
        sampleRate
    );
    const src = offline.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(offline.destination);
    src.start(0);
    return offline.startRendering();
}

async function encodeMp3FromBuffer(rendered, { sampleRate = 44100, canales = 1, kbps = 128 } = {}) {
    if (typeof lamejs === "undefined" || !lamejs.Mp3Encoder) {
        throw new Error("Motor MP3 no cargado. Recarga la página (Ctrl+F5).");
    }
    const mp3encoder = new lamejs.Mp3Encoder(canales, sampleRate, kbps);
    const bloque = 1152;
    const mp3Chunks = [];

    if (canales === 1) {
        const mono = floatAInt16(rendered.getChannelData(0));
        for (let i = 0; i < mono.length; i += bloque) {
            const buf = mp3encoder.encodeBuffer(mono.subarray(i, i + bloque));
            if (buf.length > 0) mp3Chunks.push(buf);
        }
    } else {
        const izq = floatAInt16(rendered.getChannelData(0));
        const der = floatAInt16(
            rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : rendered.getChannelData(0)
        );
        for (let i = 0; i < izq.length; i += bloque) {
            const buf = mp3encoder.encodeBuffer(
                izq.subarray(i, i + bloque),
                der.subarray(i, i + bloque)
            );
            if (buf.length > 0) mp3Chunks.push(buf);
        }
    }
    const fin = mp3encoder.flush();
    if (fin.length > 0) mp3Chunks.push(fin);

    return new Blob(mp3Chunks, { type: "audio/mpeg" });
}

async function convertirAudioAMp3(file, kbps = 128) {
    const audioBuffer = await decodificarArchivoAudio(file);
    const sampleRate = 44100;
    const canales = audioBuffer.numberOfChannels >= 2 ? 2 : 1;
    const rendered = await resampleAudioBuffer(audioBuffer, sampleRate, canales);
    const blob = await encodeMp3FromBuffer(rendered, { sampleRate, canales, kbps });
    return new File([blob], `${nombreBaseSinExtension(file.name)}.mp3`, { type: "audio/mpeg" });
}

async function comprimirAudioParaSubida(file, { forzarAgresivo = false } = {}) {
    // Si ya es MP3 y cabe en el límite, no tocar.
    if (!forzarAgresivo && esAudioYaComprimido(file) && file.size <= LIMITE_SUBIDA_NETLIFY) {
        return file;
    }

    const audioBuffer = await decodificarArchivoAudio(file);
    const ladder = forzarAgresivo
        ? [
            { sampleRate: 22050, kbps: 48 },
            { sampleRate: 16000, kbps: 32 },
            { sampleRate: 16000, kbps: 24 },
          ]
        : [
            { sampleRate: 44100, kbps: 96 },
            { sampleRate: 44100, kbps: 64 },
            { sampleRate: 22050, kbps: 48 },
            { sampleRate: 16000, kbps: 32 },
          ];

    let mejor = null;
    for (const paso of ladder) {
        const rendered = await resampleAudioBuffer(audioBuffer, paso.sampleRate, 1);
        const blob = await encodeMp3FromBuffer(rendered, {
            sampleRate: paso.sampleRate,
            canales: 1,
            kbps: paso.kbps,
        });
        if (!mejor || blob.size < mejor.size) mejor = blob;
        if (blob.size <= LIMITE_SUBIDA_NETLIFY && blob.size < file.size) {
            logAudioOk(`Audio comprimido a ${paso.kbps} kbps / ${paso.sampleRate} Hz (${(blob.size / (1024 * 1024)).toFixed(1)} MB)`);
            return new File([blob], `${nombreBaseSinExtension(file.name)}_render.mp3`, { type: "audio/mpeg" });
        }
        if (blob.size <= LIMITE_SUBIDA_NETLIFY) {
            // Cabe en el límite aunque no haya reducido: útil para WAV grandes.
            if (!esAudioYaComprimido(file) || blob.size < file.size * 0.98) {
                logAudioOk(`Audio listo a ${paso.kbps} kbps / ${paso.sampleRate} Hz (${(blob.size / (1024 * 1024)).toFixed(1)} MB)`);
                return new File([blob], `${nombreBaseSinExtension(file.name)}_render.mp3`, { type: "audio/mpeg" });
            }
        }
    }

    // Preferir el más pequeño entre original y mejor intento.
    if (mejor && mejor.size < file.size) {
        return new File([mejor], `${nombreBaseSinExtension(file.name)}_render.mp3`, { type: "audio/mpeg" });
    }
    if (esAudioYaComprimido(file)) return file;
    return new File([mejor], `${nombreBaseSinExtension(file.name)}_render.mp3`, { type: "audio/mpeg" });
}

async function comprimirAudioParaIA(file) {
    // MP3/AAC livianos: enviar tal cual (nunca WAV: infla el body).
    if (file.size <= LIMITE_SUBIDA_NETLIFY && esAudioYaComprimido(file)) {
        return file;
    }

    const audioBuffer = await decodificarArchivoAudio(file);
    const targetRate = 16000;
    const rendered = await resampleAudioBuffer(audioBuffer, targetRate, 1);
    let kbps = 48;
    let blob = await encodeMp3FromBuffer(rendered, { sampleRate: targetRate, canales: 1, kbps });
    if (blob.size > LIMITE_SUBIDA_NETLIFY) {
        kbps = 32;
        blob = await encodeMp3FromBuffer(rendered, { sampleRate: targetRate, canales: 1, kbps });
    }
    if (blob.size > LIMITE_SUBIDA_NETLIFY) {
        kbps = 24;
        blob = await encodeMp3FromBuffer(rendered, { sampleRate: targetRate, canales: 1, kbps });
    }
    if (blob.size > LIMITE_SUBIDA_NETLIFY) {
        throw new Error(
            `Audio de transcripción ${(blob.size / (1024 * 1024)).toFixed(1)} MB tras comprimir — supera el límite de Netlify. Usa un fragmento más corto.`
        );
    }
    // Si el reencode salió más pesado y el original ya cabe, conservar el original.
    if (esAudioYaComprimido(file) && file.size <= LIMITE_SUBIDA_NETLIFY && blob.size >= file.size) {
        logAudioAviso("Reencode IA más pesado que el original — se envía el MP3 original.");
        return file;
    }
    const mb = (blob.size / (1024 * 1024)).toFixed(1);
    logAudioOk(`Audio listo para transcripción IA (${mb} MB MP3 mono 16 kHz @ ${kbps} kbps).`);
    return new File([blob], "transcribe_16k.mp3", { type: "audio/mpeg" });
}

async function transcribirConGroq(audioFile, opts = {}) {
    await ensureAccessToken();
    const audio = await comprimirAudioParaIA(audioFile);
    const modo = opts.modo === "cancion" ? "cancion" : "locucion";

    const crearFormData = () => {
        const fd = new FormData();
        fd.append("audio", audio, audio.name || "transcribe_16k.mp3");
        fd.append("modo", modo);
        return fd;
    };

    const intentos = [
        {
            nombre: "proxy",
            fn: () => fetch("/.netlify/functions/transcribe-proxy", {
                method: "POST",
                headers: authHeaders(),
                body: crearFormData()
            })
        },
        {
            nombre: "netlify-groq",
            fn: () => fetch("/.netlify/functions/transcribe-audio", {
                method: "POST",
                headers: authHeaders(),
                body: crearFormData()
            })
        }
    ];

    let ultimoError = "Transcripción fallida";

    for (const intento of intentos) {
        try {
            const r = await intento.fn();
            const d = await parseJsonSeguro(r);
            if (r.ok && d.texto) return d;
            ultimoError = d.error || d.detalle || ultimoError;
            console.warn(`Transcribir ${intento.nombre}:`, ultimoError);
        } catch (e) {
            ultimoError = e.message || ultimoError;
            console.warn(`Transcribir ${intento.nombre} no disponible:`, e.message);
        }
    }

    throw new Error(humanizarErrorTranscripcion(ultimoError));
}

async function transcribirAudioRiel(riel) {
    const esLoc = riel === "voz" || riel === "locucion";
    const file = esLoc ? rielVozFile : rielFondoFile;
    const etiqueta = esLoc ? "locución (riel 1)" : "canción de fondo (riel 2)";
    if (!file) {
        alert(esLoc
            ? "Pon una locución en el riel 1 (o genera Voz IA y úsala ahí)."
            : "Pon un MP3 con voz cantada en el riel 2. El MIDI instrumental no tiene letra.");
        return;
    }
    const btn = $(esLoc ? "#btn-transcribir-locucion" : "#btn-transcribir-fondo");
    const area = $(esLoc ? "#letra-locucion" : "#letra-fondo");
    const status = $(esLoc ? "#status-transcripcion-locucion" : "#status-transcripcion-fondo");
    const txtOrig = btn?.textContent || "";
    if (btn) { btn.disabled = true; btn.textContent = "IA escuchando..."; }
    if (status) status.textContent = `Preparando ${etiqueta}…`;
    try {
        if (status) status.textContent = esLoc
            ? "Transcribiendo locución (español)…"
            : "Transcribiendo letra de la canción (español, sin inventar si es instrumental)…";
        const d = await transcribirConGroq(file, { modo: esLoc ? "locucion" : "cancion" });
        const letraFmt = formatearLetraDesdeSegmentos(d.segmentos, d.texto);
        if (area) area.value = letraFmt;
        const segs = Array.isArray(d.segmentos) ? d.segmentos : [];
        const pals = Array.isArray(d.palabras) ? d.palabras : [];
        if (esLoc) {
            letraLocucion = letraFmt;
            letraLocucionSegmentos = segs;
            letraLocucionPalabras = pals;
        } else {
            letraFondo = letraFmt;
            letraFondoSegmentos = segs;
            letraFondoPalabras = pals;
        }
        const chk = $(esLoc ? "#chk-subtitulos-locucion" : "#chk-subtitulos-fondo");
        if (chk && letraFmt.trim()) chk.checked = true;
        if (status) {
            const n = pals.length;
            const syncMsg = d.sync_real
                ? `${esLoc ? "Locución" : "Letra"} lista (${n} palabras con sync real) — edítala y pulsa Guardar.`
                : n
                    ? `${esLoc ? "Locución" : "Letra"} lista (${n} palabras, sync aproximado) — vuelve a transcribir si se desfasa.`
                    : `${esLoc ? "Locución" : "Letra"} lista — edítala y pulsa Guardar.`;
            status.textContent = syncMsg;
        }
        mostrarSeccionesSubtitulos();
    } catch (e) {
        const msg = humanizarErrorTranscripcion(e.message);
        if (status) status.textContent = "Error: " + msg;
        alert(`No se pudo transcribir la ${etiqueta}: ` + msg);
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = txtOrig; }
    }
}

async function transcribirAudio() {
    // Compat: si hay locución, prioriza riel 1; si no, riel 2.
    if (rielVozFile) return transcribirAudioRiel("voz");
    if (rielFondoFile) return transcribirAudioRiel("fondo");
    alert("Pon una locución en el riel 1 o un MP3 en el riel 2.");
}

function validarProyecto() {
    const lim = limitesActuales();
    if (rendersHoy() >= lim.maxDia) {
        if (isPremium) {
            alert(`Has usado tus ${lim.maxDia} renders Premium de hoy. Vuelve mañana para continuar.`);
        } else {
            mostrarUpgrade(`Alcanzaste el límite de ${lim.maxDia} videos por día en plan gratuito.`);
        }
        return false;
    }
    if (!rielVozFile && !rielFondoFile) {
        alert("Pon una locución en el riel 1, un MP3/MIDI en el riel 2, o ambos.");
        return false;
    }
    if (audioDuracionEst > 0 && audioDuracionEst < lim.minSeg) {
        alert(`El audio es demasiado corto. Usa al menos ${lim.minSeg} segundos de locución o un MP3 de fondo.`);
        return false;
    }

    const imgs = mediaItems.filter((m) => m.tipo === "imagen");
    const vids = mediaItems.filter((m) => m.tipo === "video");
    if (imgs.length === 0 && vids.length === 0 && !portadaFile && !cierreFile) {
        alert("Añade al menos una imagen o video a la pizarra.");
        return false;
    }
    if (imgs.length > lim.maxImg) {
        const msg = `Máximo ${lim.maxImg} imágenes en plan ${lim.etiqueta}. Elimina algunas${isPremium ? "." : " o suscríbete a Premium."}`;
        alert(msg);
        if (!isPremium) mostrarUpgrade(msg);
        return false;
    }
    if (!isPremium) {
        if (vids.length > lim.maxVid) {
            alert(`Máximo ${lim.maxVid} videos en plan gratuito. Elimina algunos o suscríbete a Premium.`);
            mostrarUpgrade(`Máximo ${lim.maxVid} videos en plan gratuito.`);
            return false;
        }
        if (audioDuracionEst > lim.maxSeg) {
            const msg = `Tu audio dura ${Math.ceil(audioDuracionEst)} s. El plan gratuito arma un video de ${lim.minSeg} a ${lim.maxSeg} s de alta calidad. Usa un audio más corto o pasa a Premium para videos de hasta 1 hora y escenas múltiples.`;
            alert(msg);
            mostrarUpgrade(msg);
            return false;
        }
    } else if (audioDuracionEst > lim.maxSeg) {
        alert("El audio supera el máximo Premium de 1 hora.");
        return false;
    }
    return true;
}

window.verificarEstatusRenderizado = function () {
    if (window.renderInterval) clearInterval(window.renderInterval);
    const statusText = $("#status-text");
    const loadingBox = $("#loading-box");
    window.renderInterval = setInterval(async () => {
        try {
            const r = await fetchRailwayViaProxy("/status", { method: "GET" });
            if (!r.ok) return;
            const d = await r.json();
            const estado = String(d.status || "").toLowerCase();
            if (estado === "procesando") {
                if (statusText) statusText.textContent = `Renderizando: ${d.detalle || "..."}`;
            } else if (["listo", "success", "completed"].includes(estado)) {
                clearInterval(window.renderInterval);
                window.renderInterval = null;
                incrementarRenders();
                registrarMovimientoRender(movimientoPendienteRender);
                movimientoPendienteRender = 0;
                if (statusText) statusText.textContent = "¡Video listo! Descargando...";
                try {
                    await descargarVideoFinal();
                    finalizarRenderizadoExitoso();
                } catch (err) {
                    if (statusText) statusText.textContent = "Video listo pero falló la descarga: " + err.message;
                    if (loadingBox) loadingBox.style.display = "none";
                }
            } else if (estado === "error") {
                clearInterval(window.renderInterval);
                alert("Error: " + (d.detalle || "Motor detenido"));
                if (loadingBox) loadingBox.style.display = "none";
            }
        } catch (e) {
            console.error(e);
        }
    }, 4000);
};

window.generarVideo = async function () {
    if (!validarProyecto()) return;

    const loadingBox = $("#loading-box");
    const statusText = $("#status-text");
    if (loadingBox) loadingBox.style.display = "block";
    if (statusText) statusText.textContent = "Preparando archivos para subida...";

    try {
        const lista = mediaItems.map((item, index) => ({
            id: index,
            tipo: item.tipo,
            texto: item.texto,
            silenciado: item.silenciado,
            duracion: 5.0,
            movimiento: !!(item.tipo === "imagen" && item.movimiento),
            estilo_movimiento: item.estilo_movimiento || "zoom_in"
        }));
        const cuotaMov = aplicarCuotaMovimientoEnLista(lista);
        movimientoPendienteRender = cuotaMov.cobrados;
        if (cuotaMov.recortados > 0) {
            alert(`La cuota de movimiento de hoy es ${limiteMovimiento()} imágenes. ${cuotaMov.recortados} se renderizarán fijas. Mañana se reinicia, o activa Premium (30/día).`);
        }

        const karaoke = construirKaraokeParaRender();
        const subtitulosOn = karaoke.activo;
        const letra = karaoke.letra || "";
        letraGuardada = letra;
        letraSegmentos = karaoke.segmentos || [];
        letraPalabras = karaoke.palabras || [];
        const volVoz = volumenRielVoz();
        const volFondo = volumenRielFondo();
        let audio = audioFile || rielVozFile || rielFondoFile;
        let audioFondo = null;
        let audioYaMezclado = false;

        if (rielVozFile && rielFondoFile) {
            if (statusText) statusText.textContent = "Mezclando locución y música de fondo…";
            try {
                audio = await mezclarRielesCliente(rielVozFile, rielFondoFile, volVoz, volFondo);
                audioYaMezclado = true;
            } catch (mixErr) {
                console.warn("[estudio] mezcla local:", mixErr);
                audio = rielVozFile;
                audioFondo = rielFondoFile;
            }
        }

        const meta = {
            linea_tiempo: lista,
            leyenda_portada: $("#texto-portada")?.value || "",
            leyenda_cierre: $("#texto-cierre")?.value || "",
            letra_cancion: letra,
            letra_segmentos: letraSegmentos,
            letra_palabras: letraPalabras,
            subtitulos_activos: !!subtitulosOn,
            es_premium: isPremium,
            es_propietario: esPropietario(),
            sin_marca_agua: !!isPremium,
            escala_texto: obtenerEscalaTexto(),
            nombre_pista: nombrePistaParaVideo(),
            volumen_voz: volVoz,
            volumen_fondo: volFondo,
            audio_ya_mezclado: audioYaMezclado
        };

        if (statusText) statusText.textContent = "Optimizando imágenes y audio...";
        const archivos = await prepararArchivosRender({
            audio,
            audioFondo: audioYaMezclado ? null : audioFondo,
            portada: portadaFile,
            cierre: cierreFile,
            mediaItems
        });

        const { respuesta, resultado } = await enviarRenderizadoPorPartes(
            meta,
            archivos,
            (msg) => { if (statusText) statusText.textContent = msg; }
        );
        const estado = String(resultado.status || "").toLowerCase();

        if (respuesta.ok && (estado === "procesando" || respuesta.status === 202)) {
            if (statusText) statusText.textContent = "¡Procesamiento iniciado en la nube!";
            window.verificarEstatusRenderizado();
        } else {
            const msg = resultado.detalle || resultado.error || "Respuesta inválida";
            if (loadingBox) loadingBox.style.display = "none";
            if (!isPremium && (resultado.upgrade || respuesta.status === 403)) {
                mostrarUpgrade(msg);
                return;
            }
            throw new Error(msg);
        }
    } catch (e) {
        const msg = mensajeErrorMotorRailway(0, e.message);
        alert("No se pudo iniciar el renderizado: " + msg);
        if (loadingBox) loadingBox.style.display = "none";
    }
};

function volumenRielVoz() {
    const n = Number($("#vol-riel-voz")?.value);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n / 100)) : 1;
}

function volumenRielFondo() {
    const n = Number($("#vol-riel-fondo")?.value);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n / 100)) : 0.5;
}

function sincronizarAudioPrincipal() {
    audioFile = rielVozFile || rielFondoFile;
    audioDuracionEst = rielVozFile ? duracionRielVoz : duracionRielFondo;
}

function sincronizarVolumenPrevia() {
    const vozEl = $("#previa-audio-voz");
    const fondoEl = $("#previa-audio-fondo");
    const vozVal = $("#vol-riel-voz-val");
    const fondoVal = $("#vol-riel-fondo-val");
    if (vozEl) vozEl.volume = volumenRielVoz();
    if (fondoEl) fondoEl.volume = volumenRielFondo();
    if (vozVal) vozVal.textContent = `${Math.round(volumenRielVoz() * 100)}%`;
    if (fondoVal) fondoVal.textContent = `${Math.round(volumenRielFondo() * 100)}%`;
}

function asignarPreviaRiel(audioEl, file) {
    if (!audioEl) return;
    if (audioEl.dataset.url) URL.revokeObjectURL(audioEl.dataset.url);
    if (!file) {
        audioEl.removeAttribute("src");
        audioEl.dataset.url = "";
        audioEl.style.display = "none";
        return;
    }
    const url = URL.createObjectURL(file);
    audioEl.dataset.url = url;
    audioEl.src = url;
    audioEl.style.display = "block";
    sincronizarVolumenPrevia();
}

function detenerMezclaRieles() {
    ["previa-audio-voz", "previa-audio-fondo"].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.pause();
        try { el.currentTime = 0; } catch { /* ignore */ }
    });
}

async function escucharMezclaRieles() {
    if (!rielVozFile && !rielFondoFile) {
        alert("Carga primero la locución y/o el fondo.");
        return;
    }
    detenerMezclaRieles();
    sincronizarVolumenPrevia();
    const vozEl = $("#previa-audio-voz");
    const fondoEl = $("#previa-audio-fondo");
    const st = $("#status-mezcla-rieles");
    try {
        if (fondoEl?.src && rielFondoFile) {
            fondoEl.loop = true;
            fondoEl.currentTime = 0;
            await fondoEl.play();
        }
        if (vozEl?.src && rielVozFile) {
            vozEl.loop = false;
            vozEl.currentTime = 0;
            vozEl.onended = () => {
                if (fondoEl) fondoEl.pause();
            };
            await vozEl.play();
        }
        if (st) st.textContent = "Reproduciendo mezcla con los volúmenes actuales…";
    } catch (err) {
        if (st) st.textContent = "No se pudo reproducir la previa: " + err.message;
    }
}

async function mezclarRielesCliente(vozFile, fondoFile, volVoz, volFondo) {
    const vozBuf = await decodificarArchivoAudio(vozFile);
    const fondoBuf = await decodificarArchivoAudio(fondoFile);
    const sr = 44100;
    const dur = Math.max(vozBuf.duration, 0.8);
    const offline = new OfflineAudioContext(2, Math.max(1, Math.ceil(dur * sr)), sr);
    const gVoz = offline.createGain();
    gVoz.gain.value = volVoz;
    gVoz.connect(offline.destination);
    const gFondo = offline.createGain();
    gFondo.gain.value = volFondo;
    gFondo.connect(offline.destination);
    const vozSrc = offline.createBufferSource();
    vozSrc.buffer = vozBuf;
    vozSrc.connect(gVoz);
    vozSrc.start(0);
    const fondoSrc = offline.createBufferSource();
    fondoSrc.buffer = fondoBuf;
    fondoSrc.loop = true;
    fondoSrc.connect(gFondo);
    fondoSrc.start(0);
    const rendered = await offline.startRendering();
    const blob = await encodeMp3FromBuffer(rendered, { sampleRate: sr, canales: 2, kbps: 192 });
    if (!blob || blob.size < 800) throw new Error("La mezcla quedó vacía.");
    return new File([blob], "mezcla-rieles.mp3", { type: "audio/mpeg" });
}

function actualizarAvisoAudio(extra = "", riel = "fondo") {
    const st = riel === "voz" ? $("#status-audio-voz") : $("#status-audio");
    const file = riel === "voz" ? rielVozFile : rielFondoFile;
    const dur = riel === "voz" ? duracionRielVoz : duracionRielFondo;
    if (!st) return;
    if (!file) {
        st.style.color = "";
        st.textContent = riel === "voz"
            ? "Vacío — usa Voz IA o sube un speech"
            : "Vacío — sube un MP3 o genera MIDI";
        return;
    }
    const lim = limitesActuales();
    const seg = Math.ceil(dur);
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    let texto = `${file.name} (${seg}s · ${formatoDuracion(dur)} min · ${mb} MB)`;
    if (extra) texto += ` · ${extra}`;
    if (!isPremium && audioDuracionEst > lim.maxSeg) {
        texto += ` — supera el límite gratuito (${lim.maxSeg} s)`;
        st.style.color = "#FF6B6B";
    } else if (isPremium && audioDuracionEst > lim.maxSeg) {
        texto += ` — supera el máximo Premium (1 h)`;
        st.style.color = "#FF6B6B";
    } else if (audioDuracionEst > 0 && audioDuracionEst < lim.minSeg) {
        texto += ` — mínimo ${lim.minSeg} s`;
        st.style.color = "#FF6B6B";
    } else {
        st.style.color = "";
    }
    st.textContent = texto;
}

async function cargarAudio(file, riel = "fondo") {
    const st = riel === "voz" ? $("#status-audio-voz") : $("#status-audio");
    if (st) {
        st.textContent = "Analizando audio...";
        st.style.color = "#00FFCC";
    }

    if (!esArchivoAudio(file)) {
        // Último recurso: cabecera MP3 con nombre/MIME raros.
        const esMp3 = await pareceMp3PorCabecera(file);
        if (!esMp3) {
            alert("El archivo no parece audio (MP3/WAV/M4A/OGG). Selecciona un MP3.");
            if (st) {
                st.textContent = "Archivo no reconocido como audio.";
                st.style.color = "#FF6B6B";
            }
            return;
        }
    }

    let finalFile = file;
    let notaConversion = "";
    const mbEntrada = (file.size / (1024 * 1024)).toFixed(1);

    // MP3/M4A/OGG: nunca reconvertir al cargar (evita archivos más pesados).
    let yaComprimido = esAudioYaComprimido(file);
    if (!yaComprimido && !esAudioSinComprimir(file)) {
        yaComprimido = await pareceMp3PorCabecera(file);
        if (yaComprimido && !/\.mp3$/i.test(file.name || "")) {
            finalFile = new File([file], `${nombreBaseSinExtension(file.name) || "pista"}.mp3`, {
                type: "audio/mpeg",
            });
            logAudioOk(`MP3 detectado por cabecera (${mbEntrada} MB) — se conserva sin reconvertir.`);
        }
    }

    if (yaComprimido || esAudioYaComprimido(finalFile)) {
        const mb = (finalFile.size / (1024 * 1024)).toFixed(1);
        notaConversion = finalFile.size > LIMITE_SUBIDA_NETLIFY
            ? `MP3 ${mb} MB — se comprimirá al renderizar si hace falta`
            : "";
        logAudioOk(`Audio cargado sin conversión (${finalFile.name}, ${mb} MB) — ya es MP3/comprimido.`);
    } else if (necesitaConversionMp3(file)) {
        if (st) st.textContent = `Convirtiendo ${file.name} (${mbEntrada} MB) a MP3...`;
        try {
            finalFile = await convertirAudioAMp3(file, 128);
            // Si la conversión engorda, intentar bitrate más bajo; si sigue peor, avisar.
            if (finalFile.size > file.size) {
                const liviano = await convertirAudioAMp3(file, 96);
                if (liviano.size < finalFile.size) finalFile = liviano;
            }
            if (finalFile.size > file.size * 1.05 && file.size > 0) {
                logAudioAviso(
                    `La conversión salió más pesada (${mbEntrada} → ${(finalFile.size / (1024 * 1024)).toFixed(1)} MB). Se mantiene el archivo original.`
                );
                finalFile = file;
                notaConversion = "se conservó el original (la conversión engordaba)";
            } else {
                const mbSalida = (finalFile.size / (1024 * 1024)).toFixed(1);
                notaConversion = `convertido de ${mbEntrada} MB a MP3 ${mbSalida} MB`;
                logAudioOk(`Audio convertido a MP3 (${mbEntrada} MB → ${mbSalida} MB).`);
            }
        } catch (e) {
            logAudioError(`Fallo al convertir ${file.name} a MP3`, e.message);
            alert("No se pudo convertir el audio a MP3: " + e.message);
            if (st) st.textContent = "Error al convertir audio.";
            st.style.color = "#FF6B6B";
            return;
        }
    } else {
        // Formato desconocido pero pasó esArchivoAudio: cargar tal cual.
        logAudioOk(`Audio cargado (${finalFile.name}, ${mbEntrada} MB) sin reconversión.`);
    }

    const dur = await estimarDuracionAudio(finalFile);
    if (riel === "voz") {
        rielVozFile = finalFile;
        duracionRielVoz = dur;
    } else {
        rielFondoFile = finalFile;
        duracionRielFondo = dur;
    }
    sincronizarAudioPrincipal();
    asignarPreviaRiel(
        riel === "voz" ? $("#previa-audio-voz") : $("#previa-audio-fondo"),
        finalFile
    );
    actualizarAvisoAudio(notaConversion, riel);
    rellenarNombrePistaSiVacio(sugerirNombrePista(finalFile, riel));
    mostrarSeccionesSubtitulos();
}

document.addEventListener("DOMContentLoaded", async () => {
    await ensureAccessToken();
    let premiumOk = false;
    if (window.EcosistemaCuenta) {
        try {
            const session = await window.EcosistemaCuenta.getSession();
            if (session) {
                const r = await verificarMembresiaDetalle();
                premiumOk = r.ok;
                if (r.ok) {
                    isPremium = true;
                    premiumMeta = { daysLeft: r.daysLeft, status: r.status, permanent: !!r.permanent };
                    if (r.legacy_code) localStorage.setItem("video_diamante_premium_code", r.legacy_code);
                }
            }
        } catch { /* ignore */ }
    }
    if (!premiumOk) {
        const codigo = localStorage.getItem("video_diamante_premium_code");
        if (codigo) {
            const r = await verificarMembresiaDetalle(codigo);
            isPremium = r.ok;
            if (r.ok) {
                premiumMeta = { daysLeft: r.daysLeft, status: r.status, permanent: !!r.permanent };
            } else {
                localStorage.removeItem("video_diamante_premium_code");
            }
        }
    }
    aplicarModoPremiumUI();
    actualizarIndicadorPlan();
    actualizarCuotaEstudio();
    actualizarPreviewTipografia();
    configurarTabsEstudio();

    $("#select-escala-texto")?.addEventListener("change", actualizarPreviewTipografia);

    $("#btn-generar-imagen")?.addEventListener("click", generarImagenIA);
    $("#btn-generar-letra")?.addEventListener("click", generarLetraIA);
    $("#btn-generar-midi")?.addEventListener("click", generarMidiEstudio);
    $("#btn-descargar-midi")?.addEventListener("click", descargarMidiEstudio);
    $("#btn-descargar-midi-audio")?.addEventListener("click", descargarMidiAudioEstudio);
    $("#btn-usar-midi-audio")?.addEventListener("click", usarMidiComoAudio);
    $("#btn-descargar-imagen-estudio")?.addEventListener("click", descargarImagenEstudio);
    $("#btn-anadir-imagen-pizarra")?.addEventListener("click", () => {
        if (!imagenEstudioBlob) return;
        agregarMedioDesdeBlob(imagenEstudioBlob, `estudio-${Date.now()}.jpg`, "imagen", {
            movimiento: !!$("#chk-imagen-con-movimiento")?.checked,
            estilo_movimiento: estiloMovimientoActual(),
            origen: "imagen_ia"
        });
        $("#status-imagen-estudio").textContent = "Imagen IA añadida a la pizarra (foto fija"
            + ($("#chk-imagen-con-movimiento")?.checked ? " + Ken Burns)." : ").");
    });
    $("#btn-descargar-discurso-estudio")?.addEventListener("click", descargarDiscursoEstudio);
    $("#btn-usar-letra-subtitulos")?.addEventListener("click", usarLetraEnSubtitulos);
    $("#btn-pasar-discurso-a-voz")?.addEventListener("click", pasarDiscursoAVoz);
    $("#btn-generar-voz")?.addEventListener("click", generarVozIA);
    $("#estudio-voz-velocidad")?.addEventListener("input", actualizarLecturaVelocidadVoz);
    actualizarLecturaVelocidadVoz();
    $("#btn-descargar-voz-estudio")?.addEventListener("click", descargarVozEstudio);
    $("#btn-usar-voz-audio")?.addEventListener("click", usarVozComoAudio);
    $("#btn-generar-clip")?.addEventListener("click", generarClipIA);
    $("#btn-descargar-clip-estudio")?.addEventListener("click", descargarClipEstudio);
    $("#btn-anadir-clip-pizarra")?.addEventListener("click", anadirClipAPizarra);
    $("#estudio-estilo-movimiento")?.addEventListener("change", () => {
        if (previewMovImg) {
            detenerPreviewMovimientoEstudio();
            previewMovRaf = requestAnimationFrame(animarPreviewMovimientoEstudio);
            const st = $("#status-movimiento-estudio");
            if (st) st.textContent = `Vista previa del estilo «${estiloMovimientoActual()}».`;
        }
    });
    $("#chk-movimiento-nuevas")?.addEventListener("change", () => {
        const chkImg = $("#chk-imagen-con-movimiento");
        if (chkImg) chkImg.checked = movimientoPorDefecto();
    });
    $("#chk-imagen-con-movimiento")?.addEventListener("change", () => {
        const chkNuevas = $("#chk-movimiento-nuevas");
        if (chkNuevas) chkNuevas.checked = !!$("#chk-imagen-con-movimiento")?.checked;
    });

    $("#input-audio-real")?.addEventListener("change", (e) => {
        if (e.target.files[0]) cargarAudio(e.target.files[0], "fondo");
    });
    $("#input-audio-voz")?.addEventListener("change", (e) => {
        if (e.target.files[0]) cargarAudio(e.target.files[0], "voz");
    });
    $("#vol-riel-voz")?.addEventListener("input", sincronizarVolumenPrevia);
    $("#vol-riel-fondo")?.addEventListener("input", sincronizarVolumenPrevia);
    $("#btn-escuchar-mezcla")?.addEventListener("click", () => {
        escucharMezclaRieles().catch((err) => {
            const st = $("#status-mezcla-rieles");
            if (st) st.textContent = "No se pudo previsualizar: " + err.message;
        });
    });
    $("#btn-detener-mezcla")?.addEventListener("click", detenerMezclaRieles);
    sincronizarVolumenPrevia();
    $("#nombre-pista-video")?.addEventListener("input", () => {
        nombrePistaEditado = true;
    });
    configurarDragZone($("#zona-audio"), (files) => {
        const f = Array.from(files).find((x) => esArchivoAudio(x));
        if (f) cargarAudio(f, "fondo");
        else alert("Arrastra un MP3 o MIDI convertido para el riel de fondo.");
    });
    configurarDragZone($("#zona-audio-voz"), (files) => {
        const f = Array.from(files).find((x) => esArchivoAudio(x));
        if (f) cargarAudio(f, "voz");
        else alert("Arrastra un audio de locución al riel 1.");
    });

    $("#input-portada-img")?.addEventListener("change", (e) => {
        if (e.target.files[0]) {
            portadaFile = e.target.files[0];
            $("#status-portada-img").textContent = portadaFile.name;
        }
    });
    $("#input-cierre-img")?.addEventListener("change", (e) => {
        if (e.target.files[0]) {
            cierreFile = e.target.files[0];
            $("#status-cierre-img").textContent = cierreFile.name;
        }
    });

    $("#input-imagenes")?.addEventListener("change", (e) => agregarMedios(e.target.files, "imagen"));
    $("#input-videos")?.addEventListener("change", (e) => agregarMedios(e.target.files, "video"));
    $("#input-medios")?.addEventListener("change", (e) => agregarMedios(e.target.files, null));
    configurarDragZone($("#pizarra-secuencia"), (f) => agregarMedios(f, null));
    renderizarPizarras();

    $("#btn-transcribir-locucion")?.addEventListener("click", () => transcribirAudioRiel("voz"));
    $("#btn-transcribir-fondo")?.addEventListener("click", () => transcribirAudioRiel("fondo"));
    $("#btn-guardar-letra-locucion")?.addEventListener("click", () => {
        sincronizarLetraRiel("voz", { anunciar: true });
    });
    $("#btn-guardar-letra-fondo")?.addEventListener("click", () => {
        sincronizarLetraRiel("fondo", { anunciar: true });
    });
    $("#letra-locucion")?.addEventListener("input", () => {
        sincronizarLetraRiel("voz", { anunciar: false });
    });
    $("#letra-fondo")?.addEventListener("input", () => {
        sincronizarLetraRiel("fondo", { anunciar: false });
    });

    $("#btn-plan-mensual")?.addEventListener("click", () => iniciarStripe("mensual"));
    $("#btn-plan-anual")?.addEventListener("click", () => iniciarStripe("anual"));
    $("#btn-ya-soy-miembro")?.addEventListener("click", () => abrirModalPremium("codigo"));
    $("#plan-indicator")?.addEventListener("click", () => abrirModalPremium("codigo"));
    $("#btn-ingresar-codigo")?.addEventListener("click", activarConCodigoMiembro);
    $("#member-code-input")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") activarConCodigoMiembro();
    });
    $("#btn-cerrar-premium-modal")?.addEventListener("click", () => $("#premium-modal")?.close());
    $("#btn-guia-premium")?.addEventListener("click", () => $("#guia-premium-modal")?.showModal());
    $("#btn-asistente-ia")?.addEventListener("click", () => $("#asistente-premium-modal")?.showModal());
    $("#btn-gestionar-membresia")?.addEventListener("click", () => abrirModalPremium("codigo"));
    $("#btn-cerrar-sesion-premium")?.addEventListener("click", cerrarSesionPremium);
    $("#btn-enviar-asistente")?.addEventListener("click", enviarConsultaAsistente);
    $("#btn-cerrar-asistente")?.addEventListener("click", () => $("#asistente-premium-modal")?.close());
    $("#asistente-input")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            enviarConsultaAsistente();
        }
    });

    const stripeSessionCode = $("#stripe-session-code");
    const verificationStatus = $("#verification-status");
    const btnVerificarStripe = $("#btn-verificar-stripe");
    const premiumModal = $("#premium-modal");

    btnVerificarStripe?.addEventListener("click", async () => {
        const val = stripeSessionCode?.value.trim();
        if (!val) return alert("Ingresa el ID de sesión.");
        verificationStatus.textContent = "Consultando Stripe...";
        verificationStatus.style.color = "#D4AF37";
        try {
            const headers = window.EcosistemaCuenta
                ? await window.EcosistemaCuenta.authHeaders({ "Content-Type": "application/json" })
                : { "Content-Type": "application/json" };
            const r = await fetch("/.netlify/functions/verify-payment", {
                method: "POST",
                headers,
                body: JSON.stringify({ transactionId: val, productoRequerido: "video_diamante_premium" })
            });
            const d = await r.json();
            if (r.ok && d.success) {
                isPremium = true;
                localStorage.setItem("video_diamante_premium_code", d.code || val);
                const vr = await verificarMembresiaDetalle(d.code || val);
                if (vr.ok) premiumMeta = { daysLeft: vr.daysLeft, status: vr.status, permanent: !!vr.permanent };
                verificationStatus.textContent = d.code
                    ? `¡Premium activado! Tu código es ${d.code}. Si pagaste sin cuenta, entra en /mi-ecosistema con el mismo correo de Stripe.`
                    : "¡Premium activado!";
                verificationStatus.style.color = "#00FF66";
                actualizarIndicadorPlan();
                actualizarAvisoAudio();
                mostrarBienvenidaPremium(true);
                premiumModal?.close();
                mostrarGraciasCompra();
            } else {
                const errMsg = [d.error, d.detalle].filter(Boolean).join(" — ") || "ID inválido";
                verificationStatus.textContent = errMsg;
                verificationStatus.style.color = "#FF3333";
                if (/sk_test_|sk_live_|STRIPE_SECRET/i.test(errMsg)) {
                    console.error("[Video Diamante] Config Stripe:", errMsg);
                }
            }
        } catch {
            verificationStatus.textContent = "Error de conexión";
        }
    });

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("payment_success") === "true" && urlParams.get("session_id")) {
        mostrarGraciasCompra();
        abrirModalPremium("stripe");
        if (stripeSessionCode) stripeSessionCode.value = urlParams.get("session_id");
        history.replaceState({}, "", window.location.pathname);
        setTimeout(() => btnVerificarStripe?.click(), 1500);
    } else if (urlParams.get("payment_cancelled") === "true") {
        alert("Pago cancelado.");
        history.replaceState({}, "", window.location.pathname);
    }
});

const botonDisparador = document.querySelector(".btn-disparador-motor");
if (botonDisparador) botonDisparador.addEventListener("click", window.generarVideo);
