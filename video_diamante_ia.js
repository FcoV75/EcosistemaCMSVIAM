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
}

function pintarEtapas(etapas) {
    const caja = document.getElementById("alldiamante-etapas");
    if (!caja) return;
    const lista = Array.isArray(etapas) ? etapas : [];
    if (!lista.length) {
        caja.textContent = "";
        return;
    }
    const listas = lista.filter((e) => e.estado === "listo").length;
    const pct = Math.round((listas / lista.length) * 100);
    caja.innerHTML = `<div style="background:#333;border-radius:6px;overflow:hidden;height:10px;"><div style="width:${pct}%;height:10px;background:#D4AF37;"></div></div><p style="font-size:0.8rem;color:#E8DDB5;">${lista.map((e) => `${e.id}: ${e.estado}`).join(" · ")}</p>`;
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
    if (!respuesta.ok || data.error) {
        throw new Error(data.error || "La IA privada no pudo empezar.");
    }
    return data;
}

async function sondearIa(meta, status, signal) {
    const inicio = Number(meta.iniciado_en) || Date.now();
    const tope = Number(meta.tope_ms) || 300000;
    while (Date.now() - inicio < tope) {
        if (signal?.aborted) throw new Error("Generación cancelada.");
        await new Promise((r) => setTimeout(r, 4000));
        if (status) {
            const seg = Math.round((Date.now() - inicio) / 1000);
            status.textContent = `AllDiamante trabajando… (${seg} s)`;
        }
        const data = await pedirIa("estudio-ia-estado", {
            clase: meta.clase,
            ruta: meta.ruta,
            trabajo_id: meta.trabajo_id,
            iniciado_en: meta.iniciado_en,
            sello: meta.sello,
        });
        if (data.etapas) pintarEtapas(data.etapas);
        if (data.estado === "listo") return data;
        if (data.estado === "fallo") throw new Error(data.error || "La IA privada no completó el trabajo.");
    }
    throw new Error("La IA privada tardó demasiado.");
}

function mostrarResultado(data) {
    const caja = document.getElementById("alldiamante-preview");
    if (!caja) return;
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
            if (audio) body.audio_base64 = await archivoABase64(audio);
        }
        if (cual === "letra" || cual === "musica") {
            body.tema = document.getElementById("alldiamante-tema")?.value || "";
            body.estilo = document.getElementById("alldiamante-estilo")?.value || "";
            body.duracion_s = Number(document.getElementById("alldiamante-duracion")?.value) || 30;
            body.instrumental = !!document.getElementById("alldiamante-instrumental")?.checked;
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
            if (status) status.textContent = "El director tarda unos 10–20 minutos. Puedes cerrar y volver.";
        }
        const funcion = cual === "director" ? "estudio-ia-director" : (cual === "letra" || cual === "musica" || cual === "mezcla" ? "estudio-ia-musica" : "estudio-ia-voz");
        const meta = await pedirIa(funcion, body);
        if (cual === "director") localStorage.setItem(CLAVE_DIRECTOR, JSON.stringify(meta));
        const final = await sondearIa(meta, status);
        if (cual === "director") localStorage.removeItem(CLAVE_DIRECTOR);
        mostrarResultado(final);
        if (status) status.textContent = "Listo.";
    } catch (err) {
        if (status) status.textContent = err.message || "La IA privada no respondió.";
    } finally {
        if (btn) btn.disabled = false;
    }
}

function prepararAllDiamante() {
    document.getElementById("alldiamante-herramienta")?.addEventListener("change", pintarHerramienta);
    document.getElementById("btn-alldiamante")?.addEventListener("click", generarAllDiamante);
    document.getElementById("btn-alldiamante-reanudar")?.addEventListener("click", async () => {
        const crudo = localStorage.getItem(CLAVE_DIRECTOR);
        if (!crudo) return;
        const status = document.getElementById("status-alldiamante");
        try {
            const meta = JSON.parse(crudo);
            const final = await sondearIa(meta, status);
            localStorage.removeItem(CLAVE_DIRECTOR);
            mostrarResultado(final);
            if (status) status.textContent = "La pieza del director está lista.";
        } catch (err) {
            if (status) status.textContent = err.message;
        }
    });
    if (localStorage.getItem(CLAVE_DIRECTOR)) {
        const boton = document.getElementById("btn-alldiamante-reanudar");
        if (boton) boton.style.display = "inline-block";
    }
    pintarHerramienta();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", prepararAllDiamante);
} else {
    prepararAllDiamante();
}
