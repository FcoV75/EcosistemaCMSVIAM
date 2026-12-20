/* AllDiamante dentro del Estudio. No toca la cascada del clip. */

const CLAVE_DIRECTOR = "viam-alldiamante-director";

function archivoABase64(file, maxBytes = 4_000_000) {
    return new Promise((resolve, reject) => {
        if (!file) return resolve("");
        if (file.size > maxBytes) {
            reject(new Error("El archivo pasa de 4 MB. Usa uno más corto."));
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const texto = String(reader.result || "");
            const coma = texto.indexOf(",");
            resolve(coma >= 0 ? texto.slice(coma + 1) : texto);
        };
        reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
        reader.readAsDataURL(file);
    });
}

function formatoDuracionAllDiamante(segundos) {
    const n = Math.max(0, Math.round(Number(segundos) || 0));
    return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
}

function sincronizarDuracionAllDiamante(avisar) {
    const rango = document.getElementById("alldiamante-duracion");
    const lectura = document.getElementById("alldiamante-duracion-lectura");
    if (!rango) return;
    const instrumental = !!document.getElementById("alldiamante-instrumental")?.checked;
    const max = instrumental ? 480 : 360;
    const previo = Math.round(Number(rango.value) || 30);
    rango.min = "30";
    rango.max = String(max);
    let valor = Math.max(30, Math.min(max, previo));
    rango.value = String(valor);
    if (lectura) {
        lectura.textContent = `${formatoDuracionAllDiamante(valor)} · máximo ${formatoDuracionAllDiamante(max)} en ${instrumental ? "instrumental" : "canción cantada"}`;
    }
    if (avisar && previo > max) {
        const status = document.getElementById("status-alldiamante");
        if (status) status.textContent = `Las canciones cantadas llegan a 6:00. Dejé la duración en ${formatoDuracionAllDiamante(valor)}.`;
    }
}

function lecturaUnidadAllDiamante(valor, defecto) {
    const n = Number(valor);
    const cifra = Number.isFinite(n) ? n : defecto;
    const tono = Math.abs(cifra - defecto) < 0.03 ? "natural" : cifra < 0.35 ? "suave" : cifra > 0.9 ? "marcada" : "media";
    return `${cifra.toFixed(2)} · ${tono}`;
}

function actualizarLecturasAvatarAllDiamante() {
    const velocidad = document.getElementById("alldiamante-voz-velocidad");
    const lecturaVel = document.getElementById("lectura-alldiamante-voz-velocidad");
    if (velocidad && lecturaVel) {
        const n = Number(velocidad.value);
        const valor = Number.isFinite(n) ? n : 1;
        lecturaVel.textContent = `${valor.toFixed(2)}× · ${valor < 0.98 ? "más pausada" : valor > 1.02 ? "más ágil" : "ritmo natural"}`;
    }
    const expresividad = document.getElementById("alldiamante-expresividad");
    const lecturaExp = document.getElementById("lectura-alldiamante-expresividad");
    if (expresividad && lecturaExp) lecturaExp.textContent = lecturaUnidadAllDiamante(expresividad.value, 0.85);
    const movimiento = document.getElementById("alldiamante-movimiento-cabeza");
    const lecturaMov = document.getElementById("lectura-alldiamante-movimiento-cabeza");
    if (movimiento && lecturaMov) lecturaMov.textContent = lecturaUnidadAllDiamante(movimiento.value, 0.7);
}

function sincronizarAvatarAllDiamante() {
    const cual = document.getElementById("alldiamante-herramienta")?.value || "voz";
    const esAvatar = cual === "avatar";
    const audioPropio = esAvatar && !!document.getElementById("alldiamante-archivo-2")?.files?.[0];
    const tts = document.getElementById("alldiamante-avatar-tts");
    const cara = document.getElementById("alldiamante-avatar-cara");
    const aviso = document.getElementById("alldiamante-avatar-audio-aviso");
    const estilo = document.getElementById("alldiamante-voz-estilo")?.closest(".grupo-control");
    const emocion = document.getElementById("alldiamante-voz-emocion")?.closest(".grupo-control");
    if (tts) tts.style.display = esAvatar && !audioPropio ? "block" : "none";
    if (cara) cara.style.display = esAvatar ? "block" : "none";
    if (estilo) estilo.style.display = esAvatar && audioPropio ? "none" : "";
    if (emocion) emocion.style.display = esAvatar && audioPropio ? "none" : "";
    if (aviso) {
        aviso.textContent = audioPropio
            ? "Se usará tu audio original, sin generar otra voz. La expresividad facial y el movimiento de cabeza se siguen aplicando."
            : "Si no subes un audio propio, el avatar habla con la voz, la emoción y la velocidad que elijas.";
    }
    actualizarLecturasAvatarAllDiamante();
}

function pintarHerramienta() {
    const cual = document.getElementById("alldiamante-herramienta")?.value || "voz";
    const mostrar = (id, si) => {
        const el = document.getElementById(id);
        if (el) el.style.display = si ? "block" : "none";
    };
    mostrar("alldiamante-voz", cual === "voz" || cual === "avatar");
    mostrar("alldiamante-archivos", cual === "transcribir" || cual === "avatar" || cual === "mezcla");
    mostrar("alldiamante-cancion", cual === "letra" || cual === "musica");
    mostrar("alldiamante-director", cual === "director");
    sincronizarDuracionAllDiamante(false);
    sincronizarAvatarAllDiamante();
}

function pintarEtapas(etapas) {
    const caja = document.getElementById("alldiamante-etapas");
    if (!caja) return;
    if (globalThis.EstudioViam?.pintarEtapas) {
        globalThis.EstudioViam.pintarEtapas(caja, { etapas });
        return;
    }
    caja.textContent = "";
}

async function pedirIa(funcion, body) {
    if (typeof ensureAccessToken === "function") await ensureAccessToken();
    const headers = typeof authHeaders === "function"
        ? authHeaders({ "Content-Type": "application/json" })
        : { "Content-Type": "application/json" };
    const respuesta = await fetch(`/.netlify/functions/${funcion}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
    });
    const data = await respuesta.json().catch(() => ({}));
    if (body?.trabajo_id && globalThis.EstudioViam?.normalizarConsultaIa) {
        return globalThis.EstudioViam.normalizarConsultaIa(respuesta, data);
    }
    if (!respuesta.ok || data.error) {
        throw new Error(data.error || "La IA privada no pudo empezar.");
    }
    return data;
}

async function sondearIa(meta, status, signal) {
    const api = globalThis.EstudioViam;
    if (!api?.sondearTrabajo) throw new Error("No se cargó el registro del Estudio. Recarga la página.");
    return api.sondearTrabajo(meta, {
        signal,
        pedir: (body) => pedirIa("estudio-ia-estado", body),
        alProgreso(data, seg) {
            if (status) {
                status.textContent = api.textoEstadoSondeo
                    ? api.textoEstadoSondeo(data, seg, meta)
                    : (data?.despertando
                        ? `AllDiamante se está despertando… (${seg} s)`
                        : `AllDiamante trabajando… (${seg} s)`);
            }
            if (data?.etapas || data?.etapa || data?.despertando || data?.detalle || data?.hechas != null) {
                api.pintarEtapas(document.getElementById("alldiamante-etapas"), data);
            }
        },
    });
}

function mostrarResultado(data, capacidad) {
    const caja = document.getElementById("alldiamante-preview");
    if (!caja) return;
    if (globalThis.EstudioViam?.pintarResultado) {
        globalThis.EstudioViam.pintarResultado(caja, data, { capacidad: capacidad || data?.ruta || "" });
        return;
    }
    caja.innerHTML = "";
    const b64 = data.audio_base64 || data.video_base64;
    const url = data.audio_url || data.video_url;
    if (b64 && typeof blobDesdeBase64 === "function") {
        const blob = blobDesdeBase64(b64, data.mime || (data.video_base64 ? "video/mp4" : "audio/wav"));
        const objeto = URL.createObjectURL(blob);
        caja.appendChild(data.video_base64 ? Object.assign(document.createElement("video"), { src: objeto, controls: true }) : Object.assign(document.createElement("audio"), { src: objeto, controls: true }));
    } else if (url) {
        const media = data.video_url ? document.createElement("video") : document.createElement("audio");
        media.src = url;
        media.controls = true;
        caja.appendChild(media);
    }
    if (data.letra) {
        const pre = document.createElement("pre");
        pre.textContent = data.letra;
        caja.appendChild(pre);
    }
    if (data.texto) {
        const pre = document.createElement("pre");
        pre.textContent = data.texto;
        if (Array.isArray(data.segmentos)) {
            pre.textContent += `\n\n${data.segmentos.map((s) => `${s.inicio}–${s.fin} ${s.texto}`).join("\n")}`;
        }
        caja.appendChild(pre);
    }
}

async function generarAllDiamante() {
    const status = document.getElementById("status-alldiamante");
    const cual = document.getElementById("alldiamante-herramienta")?.value || "voz";
    const btn = document.getElementById("btn-alldiamante");
    if (btn) btn.disabled = true;
    try {
        const body = { ruta: cual };
        if (cual === "voz" || cual === "avatar") body.texto = document.getElementById("alldiamante-texto")?.value || "";
        if (cual === "voz" || cual === "avatar") {
            body.voz = document.getElementById("alldiamante-voz-estilo")?.value || "mujer-calida";
            body.emocion = document.getElementById("alldiamante-voz-emocion")?.value || "neutral";
        }
        if (cual === "voz" && document.getElementById("alldiamante-clonar")?.checked) {
            body.audio_referencia_base64 = await archivoABase64(document.getElementById("alldiamante-ref")?.files?.[0]);
        }
        if (cual === "transcribir") {
            body.audio_base64 = await archivoABase64(document.getElementById("alldiamante-archivo")?.files?.[0]);
        }
        if (cual === "avatar") {
            const archivo = document.getElementById("alldiamante-archivo")?.files?.[0];
            const b64 = await archivoABase64(archivo);
            if (archivo && String(archivo.type).startsWith("video/")) body.video_base64 = b64;
            else body.imagen_base64 = b64;
            const audio = document.getElementById("alldiamante-archivo-2")?.files?.[0];
            if (audio) {
                body.audio_base64 = await archivoABase64(audio);
                delete body.voz;
                delete body.emocion;
            } else {
                body.velocidad = Number(document.getElementById("alldiamante-voz-velocidad")?.value) || 1;
            }
            body.expresividad = Number(document.getElementById("alldiamante-expresividad")?.value);
            body.movimiento_cabeza = Number(document.getElementById("alldiamante-movimiento-cabeza")?.value);
        }
        if (cual === "letra" || cual === "musica") {
            body.tema = document.getElementById("alldiamante-tema")?.value || "";
            body.estilo = document.getElementById("alldiamante-estilo")?.value || "";
            sincronizarDuracionAllDiamante(false);
            body.duracion_s = Number(document.getElementById("alldiamante-duracion")?.value) || 30;
            body.instrumental = !!document.getElementById("alldiamante-instrumental")?.checked;
            if (cual === "musica") {
                const indicaciones = String(document.getElementById("alldiamante-indicaciones")?.value || "").trim().slice(0, 2000);
                if (indicaciones) body.indicaciones_compositor = indicaciones;
            }
        }
        if (cual === "mezcla") {
            body.voz_base64 = await archivoABase64(document.getElementById("alldiamante-archivo")?.files?.[0]);
            body.musica_base64 = await archivoABase64(document.getElementById("alldiamante-archivo-2")?.files?.[0]);
            body.volumen_musica = 0.25;
        }
        if (cual === "director") {
            body.tema = document.getElementById("alldiamante-brief")?.value || "";
            body.tipo = document.getElementById("alldiamante-tipo")?.value;
            body.formato = document.getElementById("alldiamante-formato")?.value;
            body.duracion_s = Number(document.getElementById("alldiamante-director-seg")?.value) || 30;
            body.marca = document.getElementById("alldiamante-marca")?.value || "";
            body.producto = document.getElementById("alldiamante-producto")?.value || "";
            body.imagen_producto_base64 = await archivoABase64(document.getElementById("alldiamante-producto-foto")?.files?.[0]);
            const nombre = document.getElementById("alldiamante-personaje")?.value?.trim();
            if (nombre) body.personajes = [{ nombre, voz: "es-mx" }];
            if (status) status.textContent = "El director puede tardar 20–45 minutos. Puedes cerrar y volver.";
        }
        const funcion = cual === "director" ? "estudio-ia-director" : (cual === "letra" || cual === "musica" || cual === "mezcla" ? "estudio-ia-musica" : "estudio-ia-voz");
        const meta = await pedirIa(funcion, body);
        if (cual === "director") localStorage.setItem(CLAVE_DIRECTOR, JSON.stringify(meta));
        const final = await sondearIa(meta, status);
        if (cual === "director") localStorage.removeItem(CLAVE_DIRECTOR);
        mostrarResultado(final, cual);
        if (status) status.textContent = "Listo.";
    } catch (err) {
        if (status) status.textContent = err.message || "La IA privada no respondió.";
        if (cual === "director" && /tardó demasiado|despertando|cancelada/i.test(String(err.message || ""))) {
            const reanudar = document.getElementById("btn-alldiamante-reanudar");
            if (reanudar) reanudar.style.display = "inline-block";
        } else if (cual === "director") {
            localStorage.removeItem(CLAVE_DIRECTOR);
        }
    } finally {
        if (btn) btn.disabled = false;
    }
}

function prepararAllDiamante() {
    document.getElementById("alldiamante-herramienta")?.addEventListener("change", pintarHerramienta);
    document.getElementById("alldiamante-archivo-2")?.addEventListener("change", sincronizarAvatarAllDiamante);
    document.getElementById("alldiamante-voz-velocidad")?.addEventListener("input", actualizarLecturasAvatarAllDiamante);
    document.getElementById("alldiamante-expresividad")?.addEventListener("input", actualizarLecturasAvatarAllDiamante);
    document.getElementById("alldiamante-movimiento-cabeza")?.addEventListener("input", actualizarLecturasAvatarAllDiamante);
    document.getElementById("alldiamante-duracion")?.addEventListener("input", () => sincronizarDuracionAllDiamante(false));
    document.getElementById("alldiamante-instrumental")?.addEventListener("change", () => sincronizarDuracionAllDiamante(true));
    document.getElementById("btn-alldiamante")?.addEventListener("click", generarAllDiamante);
    document.getElementById("btn-alldiamante-reanudar")?.addEventListener("click", async () => {
        const crudo = localStorage.getItem(CLAVE_DIRECTOR);
        if (!crudo) return;
        const status = document.getElementById("status-alldiamante");
        try {
            const meta = JSON.parse(crudo);
            const final = await sondearIa(meta, status);
            localStorage.removeItem(CLAVE_DIRECTOR);
            mostrarResultado(final, "director");
            if (status) status.textContent = "La pieza del director está lista.";
        } catch (err) {
            if (status) status.textContent = err.message;
            const boton = document.getElementById("btn-alldiamante-reanudar");
            if (boton) boton.style.display = "inline-block";
        }
    });
    if (localStorage.getItem(CLAVE_DIRECTOR)) {
        const boton = document.getElementById("btn-alldiamante-reanudar");
        if (boton) boton.style.display = "inline-block";
        const arrancar = () => boton?.click();
        if (globalThis.EstudioViam?.sondearTrabajo) arrancar();
        else {
            const espera = setInterval(() => {
                if (!globalThis.EstudioViam?.sondearTrabajo) return;
                clearInterval(espera);
                arrancar();
            }, 50);
            setTimeout(() => clearInterval(espera), 8000);
        }
    }
    pintarHerramienta();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", prepararAllDiamante);
} else {
    prepararAllDiamante();
}
