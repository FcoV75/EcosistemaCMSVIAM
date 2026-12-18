/**
 * Registro del Estudio VIAM Creativo.
 * Las pestañas nativas siguen en video_diamante.html.
 * Cada herramienta nueva de la IA privada es una entrada de CAPACIDADES_IA:
 * pestaña, campos, función Netlify y ruta. El navegador no conoce IA_PRIVADA_CLAVE
 * ni llama a Modal: solo habla con /.netlify/functions/ y consulta por trabajo_id.
 *
 * Para sumar Imágenes (FLUX.2-klein-4B), Transcripción, Búsqueda o Chat:
 * completa la entrada (pestana: true, campos, funcion) sin copiar el polling.
 */
export const PESTANAS_NATIVAS = [
  { id: 'imagen', etiqueta: '🖼️ Imagen IA', tipo: 'nativo' },
  { id: 'letra', etiqueta: '🎙️ Discurso / texto', tipo: 'nativo' },
  { id: 'voz', etiqueta: '🗣️ Voz IA', tipo: 'nativo' },
  { id: 'movimiento', etiqueta: '🎥 Movimiento', tipo: 'nativo' },
  { id: 'clip', etiqueta: '✨ Clip IA', tipo: 'nativo' },
  { id: 'midi', etiqueta: '🎹 MIDI', tipo: 'nativo' },
  { id: 'alldiamante', etiqueta: '💎 AllDiamante', tipo: 'nativo' },
];

const ESTILOS_CANCION = [
  ['balada', 'Balada'],
  ['pop latino', 'Pop latino'],
  ['ranchera', 'Ranchera'],
  ['cumbia', 'Cumbia'],
  ['rap', 'Rap'],
  ['bolero', 'Bolero'],
];

const TONOS_LETRA = [
  ['cercano', 'Cercano'],
  ['inspirador', 'Inspirador'],
  ['nostálgico', 'Nostálgico'],
  ['festivo', 'Festivo'],
];

export const CAPACIDADES_IA = {
  letra: {
    id: 'letra',
    tabId: 'ia-letra',
    pestana: true,
    etiqueta: '📝 Letra',
    clase: 'musica',
    ruta: 'letra',
    funcion: 'estudio-ia-musica',
    boton: 'Generar letra',
    ayuda: 'Letra en español con verso y coro, a partir de un tema. Cuando esté lista puedes pasarla a Música. No es el discurso de la pestaña Discurso / texto.',
    campos: [
      { name: 'tema', tipo: 'text', label: 'Tema', required: true, placeholder: 'Ej: un anillo que vuelve a quien lo cuida', ancho: 'medio' },
      { name: 'estilo', tipo: 'select', label: 'Estilo', value: 'balada', options: ESTILOS_CANCION, ancho: 'medio' },
      { name: 'tono', tipo: 'select', label: 'Tono', value: 'cercano', options: TONOS_LETRA, ancho: 'medio' },
      { name: 'duracion_s', tipo: 'number', label: 'Duración de referencia (10–120 s)', min: 10, max: 120, value: 30, ancho: 'medio' },
    ],
    acciones: [
      { id: 'pasar-musica', etiqueta: '🎵 Usar esta letra en Música', oculto: true },
    ],
  },
  musica: {
    id: 'musica',
    tabId: 'ia-musica',
    pestana: true,
    etiqueta: '🎵 Música',
    clase: 'musica',
    ruta: 'musica',
    funcion: 'estudio-ia-musica',
    boton: 'Generar canción',
    ayuda: 'Canción con letra o instrumental. Si subes una locución, al terminar se mezcla con la música (la música queda más baja). No se alarga el audio para fingir otra duración.',
    campos: [
      { name: 'tema', tipo: 'text', label: 'Tema', required: true, placeholder: 'De qué trata la canción', ancho: 'medio' },
      { name: 'estilo', tipo: 'text', label: 'Estilo o género', value: 'pop latino', ancho: 'medio' },
      { name: 'letra', tipo: 'textarea', label: 'Letra (opcional)', placeholder: 'Vacío: la IA escribe la letra. O tráela desde la pestaña Letra.' },
      { name: 'duracion_s', tipo: 'number', label: 'Duración (10–120 s)', min: 10, max: 120, value: 30, ancho: 'medio' },
      { name: 'formato', tipo: 'select', label: 'Formato', value: 'wav', options: [['wav', 'WAV'], ['mp3', 'MP3']], ancho: 'medio' },
      { name: 'instrumental', tipo: 'checkbox', label: 'Instrumental, sin canto' },
      { name: 'voz_base64', tipo: 'file', accept: 'audio/*', label: 'Locución para mezclar al terminar (opcional)' },
      { name: 'volumen_musica', tipo: 'number', label: 'Volumen de la música en la mezcla (0 a 1)', min: 0, max: 1, step: 0.05, value: 0.25 },
    ],
    acciones: [
      { id: 'riel-fondo', etiqueta: '🎹 Poner en el riel de fondo', oculto: true },
    ],
  },
  avatar: {
    id: 'avatar',
    tabId: 'ia-avatar',
    pestana: true,
    etiqueta: '🧑 Avatares',
    clase: 'voz',
    ruta: 'avatar',
    funcion: 'estudio-ia-voz',
    boton: 'Generar avatar',
    ayuda: 'Lipsync con una foto o un video, más el texto o el audio de lo que debe decir. El video dura lo que dure esa toma: no se estira.',
    campos: [
      { name: 'medio_base64', tipo: 'file', accept: 'image/*,video/mp4,video/webm', label: 'Foto o video del avatar', required: true },
      { name: 'texto', tipo: 'textarea', label: 'Texto que debe decir', placeholder: 'O sube un audio debajo, si ya tienes la voz.' },
      { name: 'audio_base64', tipo: 'file', accept: 'audio/*', label: 'Audio (si no escribes el texto)' },
    ],
    acciones: [
      { id: 'pizarra', etiqueta: '➕ Añadir a la pizarra', oculto: true },
    ],
  },
  director: {
    id: 'director',
    tabId: 'ia-director',
    pestana: true,
    etiqueta: '🎬 Director',
    clase: 'director',
    ruta: 'director',
    funcion: 'estudio-ia-director',
    reanudar: true,
    almacenamiento: 'viam-estudio-director',
    boton: 'Generar pieza',
    ayuda: 'Pieza de 30 a 60 segundos (canción, minidrama o anuncio). El avance muestra solo las etapas que reporta el director, sin simular porcentaje. Puede tardar 10–20 minutos; si cierras la página, este navegador puede reanudar la consulta.',
    campos: [
      { name: 'tema', tipo: 'textarea', label: 'Tema de la pieza', required: true, placeholder: 'Qué debe contar la pieza, en una o dos frases.' },
      { name: 'tipo', tipo: 'select', label: 'Tipo', value: 'minidrama', options: [['minidrama', 'Minidrama'], ['video_cancion', 'Video canción'], ['anuncio', 'Anuncio']], ancho: 'medio' },
      { name: 'formato', tipo: 'select', label: 'Formato', value: '9:16', options: [['9:16', 'Vertical 9:16'], ['16:9', 'Horizontal 16:9']], ancho: 'medio' },
      { name: 'duracion_s', tipo: 'number', label: 'Duración (30–60 s)', min: 30, max: 60, value: 30, ancho: 'medio' },
      { name: 'estilo', tipo: 'text', label: 'Estilo visual (opcional)', ancho: 'medio' },
      { name: 'marca', tipo: 'text', label: 'Marca', value: 'AllDiamanteAI', ancho: 'medio' },
      { name: 'producto', tipo: 'text', label: 'Producto (opcional)', ancho: 'medio' },
      { name: 'personaje', tipo: 'text', label: 'Nombre del personaje (opcional)' },
      { name: 'imagen_producto_base64', tipo: 'file', accept: 'image/*', label: 'Foto del producto (opcional)' },
      { name: 'subtitulos', tipo: 'checkbox', label: 'Pedir subtítulos' },
    ],
    acciones: [
      { id: 'pizarra', etiqueta: '➕ Añadir a la pizarra', oculto: true },
    ],
  },
  mezcla: {
    id: 'mezcla',
    pestana: false,
    clase: 'musica',
    ruta: 'mezcla',
    funcion: 'estudio-ia-musica',
    nota: 'Se dispara desde Música cuando hay locución. No es una pestaña propia.',
  },
  imagen_flux: {
    id: 'imagen-flux',
    pestana: false,
    etiqueta: '🖼️ Imágenes',
    clase: 'estudio',
    ruta: 'imagen',
    funcion: null,
    nota: 'FLUX.2-klein-4B. Actívala con pestana: true, campos y una función que use IA_PRIVADA_URL /v1/imagen.',
    campos: [],
  },
  transcribir: {
    id: 'transcribir',
    pestana: false,
    etiqueta: '🎙️ Transcripción',
    clase: 'voz',
    ruta: 'transcribir',
    funcion: 'estudio-ia-voz',
    nota: 'Ya vive en AllDiamante. Una pestaña propia es pestana: true más sus campos.',
    campos: [],
  },
  busqueda: {
    id: 'busqueda',
    pestana: false,
    etiqueta: '🔎 Búsqueda',
    clase: 'estudio',
    ruta: 'busqueda',
    funcion: null,
    nota: 'Reservada. No llama a ningún servicio hasta tener ruta y función.',
    campos: [],
  },
  chat: {
    id: 'chat',
    pestana: false,
    etiqueta: '💬 Chat',
    clase: 'estudio',
    ruta: 'chat',
    funcion: null,
    nota: 'Reservada. El asistente de Video Diamante sigue en su diálogo, aparte de este registro.',
    campos: [],
  },
};

const GLOSA_ESTADO = {
  pendiente: 'en espera',
  en_proceso: 'en curso',
  listo: 'lista',
  fallo: 'no se pudo',
  error: 'no se pudo',
};

const resultados = new Map();

export function conCapacidad(extra, base = CAPACIDADES_IA) {
  if (!extra?.id) throw new Error('La capacidad necesita id.');
  return { ...base, [extra.id]: { ...extra } };
}

export function pestanasVisibles(capacidades = CAPACIDADES_IA, nativas = PESTANAS_NATIVAS) {
  const ia = Object.values(capacidades)
    .filter((cap) => cap && cap.pestana === true && cap.tabId)
    .map((cap) => ({
      id: cap.tabId,
      etiqueta: cap.etiqueta,
      tipo: 'ia',
      capacidad: cap.id,
    }));
  const corte = nativas.findIndex((p) => p.id === 'alldiamante');
  if (corte < 0) return [...nativas, ...ia];
  return [...nativas.slice(0, corte), ...ia, ...nativas.slice(corte)];
}

export function capacidadPorTab(tabId, capacidades = CAPACIDADES_IA) {
  return Object.values(capacidades).find((cap) => cap.tabId === tabId) || null;
}

export function navegar(estado, id) {
  const pestanas = estado?.pestanas || [];
  if (!pestanas.some((p) => p.id === id)) {
    return { ...estado, error: 'Pestaña desconocida.' };
  }
  return { pestanas, activa: id, error: '' };
}

function escaparHtml(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function rango(valor, min, max) {
  const n = Number(valor);
  if (!Number.isFinite(n)) return { ok: false };
  const redondo = Math.round(n * 100) / 100;
  if (redondo < min || redondo > max) return { ok: false, valor: redondo };
  return { ok: true, valor: redondo };
}

function enteroEnRango(valor, min, max) {
  const n = Math.round(Number(valor));
  if (!Number.isFinite(n) || n < min || n > max) return { ok: false, valor: n };
  return { ok: true, valor: n };
}

export function cuerpoCliente(id, valores = {}) {
  if (id === 'letra') {
    const tema = String(valores.tema || '').trim();
    if (!tema) return { error: 'Escribe el tema de la letra.' };
    const duracion = enteroEnRango(valores.duracion_s ?? 30, 10, 120);
    if (!duracion.ok) return { error: 'La letra usa una duración de referencia de 10 a 120 segundos.' };
    return {
      ruta: 'letra',
      tema,
      estilo: String(valores.estilo || 'balada').trim() || 'balada',
      tono: String(valores.tono || 'cercano').trim() || 'cercano',
      duracion_s: duracion.valor,
    };
  }
  if (id === 'musica') {
    const tema = String(valores.tema || '').trim();
    const letra = String(valores.letra || '').trim();
    const instrumental = valores.instrumental === true;
    if (!tema && !letra) return { error: 'Escribe el tema o la letra de la canción.' };
    const duracion = enteroEnRango(valores.duracion_s ?? 30, 10, 120);
    if (!duracion.ok) return { error: 'La canción acepta de 10 a 120 segundos. No se alarga ni se recorta en silencio.' };
    const cuerpo = {
      ruta: 'musica',
      tema: tema || letra.slice(0, 500),
      estilo: String(valores.estilo || 'pop latino').trim() || 'pop latino',
      duracion_s: duracion.valor,
      instrumental,
      formato: valores.formato === 'mp3' ? 'mp3' : 'wav',
    };
    if (!instrumental && letra) cuerpo.letra = letra;
    return cuerpo;
  }
  if (id === 'mezcla') {
    if (!valores.voz_base64 || !valores.musica_base64) {
      return { error: 'Hacen falta la locución y la música para mezclar.' };
    }
    const volumen = rango(valores.volumen_musica ?? 0.25, 0, 1);
    if (!volumen.ok) return { error: 'El volumen de la música va de 0 a 1.' };
    return {
      ruta: 'mezcla',
      voz_base64: valores.voz_base64,
      musica_base64: valores.musica_base64,
      volumen_musica: volumen.valor,
    };
  }
  if (id === 'avatar') {
    const tipo = String(valores.medio_base64_tipo || '');
    const medio = String(valores.medio_base64 || '');
    const texto = String(valores.texto || '').trim();
    const audio = String(valores.audio_base64 || '');
    if (!medio) return { error: 'Sube una foto o un video para el avatar.' };
    if (!texto && !audio) return { error: 'Escribe el texto o sube el audio que debe decir el avatar.' };
    const cuerpo = { ruta: 'avatar' };
    if (tipo.startsWith('video/')) cuerpo.video_base64 = medio;
    else cuerpo.imagen_base64 = medio;
    if (texto) cuerpo.texto = texto;
    if (audio) cuerpo.audio_base64 = audio;
    return cuerpo;
  }
  if (id === 'director') {
    const tema = String(valores.tema || '').trim();
    const tipo = String(valores.tipo || '');
    const formato = String(valores.formato || '');
    if (!tema) return { error: 'Escribe el tema de la pieza.' };
    if (!['video_cancion', 'minidrama', 'anuncio'].includes(tipo)) {
      return { error: 'El tipo debe ser canción, minidrama o anuncio.' };
    }
    if (!['9:16', '16:9'].includes(formato)) return { error: 'El formato es 9:16 o 16:9.' };
    const duracion = enteroEnRango(valores.duracion_s ?? 30, 30, 60);
    if (!duracion.ok) {
      return { error: 'La duración del director es de 30 a 60 segundos. No se arma una pieza más larga encadenando tomas cortas.' };
    }
    const cuerpo = {
      ruta: 'director',
      tema,
      tipo,
      formato,
      duracion_s: duracion.valor,
      estilo: String(valores.estilo || '').trim(),
      marca: String(valores.marca || 'AllDiamanteAI').trim() || 'AllDiamanteAI',
      producto: String(valores.producto || '').trim(),
      subtitulos: valores.subtitulos === true,
    };
    const nombre = String(valores.personaje || '').trim();
    if (nombre) cuerpo.personajes = [{ nombre }];
    if (valores.imagen_producto_base64) cuerpo.imagen_producto_base64 = valores.imagen_producto_base64;
    return cuerpo;
  }
  const cap = CAPACIDADES_IA[id];
  if (cap && cap.pestana === false) return { error: 'Esta herramienta todavía no está conectada como pestaña.' };
  return { error: 'Esa herramienta no está en el Estudio.' };
}

export function describirEtapas(data = {}) {
  const salida = [];
  const hechas = Number(data.hechas);
  const total = Number(data.total);
  if (Number.isFinite(hechas) && Number.isFinite(total) && total > 0) {
    salida.push({
      tipo: 'conteo',
      texto: `${hechas} de ${total} etapas que reporta el director`,
    });
  }
  const etapas = Array.isArray(data.etapas) ? data.etapas : [];
  for (const etapa of etapas) {
    const id = String(etapa?.id || etapa?.nombre || '').trim();
    if (!id) continue;
    const estado = String(etapa?.estado || 'pendiente');
    const glosa = GLOSA_ESTADO[estado] || estado;
    salida.push({ tipo: 'etapa', id, estado, texto: `${id}: ${glosa}` });
  }
  if (!etapas.length && data.etapa) {
    salida.push({ tipo: 'actual', texto: `Etapa actual: ${String(data.etapa)}` });
  }
  if (data.despertando) {
    salida.push({
      tipo: 'aviso',
      texto: 'El servicio se está despertando. Lo de arriba es solo lo que el director ya confirmó.',
    });
  }
  return salida;
}

export function htmlBarra(pestanas, activa = 'imagen') {
  return pestanas.map((p) => {
    const on = p.id === activa;
    return `<button type="button" class="tab-estudio${on ? ' activo' : ''}" data-tab="${escaparHtml(p.id)}" role="tab" aria-selected="${on ? 'true' : 'false'}">${escaparHtml(p.etiqueta)}</button>`;
  }).join('');
}

function htmlCampo(campo, tabId) {
  const id = `${tabId}-${campo.name}`;
  const label = escaparHtml(campo.label || campo.name);
  if (campo.tipo === 'checkbox') {
    return `<div class="grupo-control"><label class="chk-movimiento" for="${escaparHtml(id)}"><input type="checkbox" id="${escaparHtml(id)}" data-campo="${escaparHtml(campo.name)}"> ${label}</label></div>`;
  }
  if (campo.tipo === 'select') {
    const options = (campo.options || []).map(([valor, texto]) => {
      const selected = String(valor) === String(campo.value ?? '') ? ' selected' : '';
      return `<option value="${escaparHtml(valor)}"${selected}>${escaparHtml(texto)}</option>`;
    }).join('');
    return `<div class="grupo-control"><label for="${escaparHtml(id)}">${label}</label><select id="${escaparHtml(id)}" class="select-tipografia" data-campo="${escaparHtml(campo.name)}">${options}</select></div>`;
  }
  if (campo.tipo === 'textarea') {
    return `<div class="grupo-control"><label for="${escaparHtml(id)}">${label}</label><textarea id="${escaparHtml(id)}" class="pizarra-letra" style="min-height:80px;" data-campo="${escaparHtml(campo.name)}" placeholder="${escaparHtml(campo.placeholder || '')}"></textarea></div>`;
  }
  if (campo.tipo === 'file') {
    return `<div class="grupo-control"><label for="${escaparHtml(id)}">${label}</label><input class="estudio-ia-archivo" type="file" id="${escaparHtml(id)}" data-campo="${escaparHtml(campo.name)}" accept="${escaparHtml(campo.accept || '')}"></div>`;
  }
  const min = campo.min != null ? ` min="${escaparHtml(campo.min)}"` : '';
  const max = campo.max != null ? ` max="${escaparHtml(campo.max)}"` : '';
  const step = campo.step != null ? ` step="${escaparHtml(campo.step)}"` : '';
  const value = campo.value != null ? ` value="${escaparHtml(campo.value)}"` : '';
  const tipo = campo.tipo === 'number' ? 'number' : 'text';
  return `<div class="grupo-control"><label for="${escaparHtml(id)}">${label}</label><input type="${tipo}" id="${escaparHtml(id)}" class="input-texto-premium" data-campo="${escaparHtml(campo.name)}" placeholder="${escaparHtml(campo.placeholder || '')}"${min}${max}${step}${value}></div>`;
}

function htmlCampos(campos, tabId) {
  let html = '';
  let i = 0;
  const lista = campos || [];
  while (i < lista.length) {
    const campo = lista[i];
    const siguiente = lista[i + 1];
    if (campo.ancho === 'medio' && siguiente?.ancho === 'medio') {
      html += `<div class="fila-dos">${htmlCampo(campo, tabId)}${htmlCampo(siguiente, tabId)}</div>`;
      i += 2;
      continue;
    }
    html += htmlCampo(campo, tabId);
    i += 1;
  }
  return html;
}

export function htmlPanel(cap) {
  if (!cap?.pestana || !cap.tabId) return '';
  const acciones = (cap.acciones || []).map((accion) => (
    `<button type="button" class="btn-viam-subir" data-accion="${escaparHtml(accion.id)}" style="background:#1E90FF;${accion.oculto ? 'display:none;' : ''}">${escaparHtml(accion.etiqueta)}</button>`
  )).join('');
  const reanudar = cap.reanudar
    ? '<button type="button" class="btn-viam-subir" data-accion="reanudar" style="display:none;background:#555;">Reanudar consulta</button>'
    : '';
  return `<div id="panel-estudio-${escaparHtml(cap.tabId)}" class="panel-estudio" data-capacidad="${escaparHtml(cap.id)}">
    <p class="estudio-ia-ayuda">${escaparHtml(cap.ayuda || '')}</p>
    <p class="estudio-ia-nota" id="nota-${escaparHtml(cap.tabId)}"></p>
    ${htmlCampos(cap.campos, cap.tabId)}
    <button type="button" class="btn-viam-subir" id="btn-${escaparHtml(cap.tabId)}" data-accion="generar">${escaparHtml(cap.boton || 'Generar')}</button>
    ${reanudar}
    <div class="acciones-estudio">${acciones}</div>
    <div class="estudio-ia-etapas" id="etapas-${escaparHtml(cap.tabId)}"></div>
    <div class="estudio-ia-resultado" id="preview-${escaparHtml(cap.tabId)}"></div>
    <span class="status-archivo" id="status-${escaparHtml(cap.tabId)}" style="display:block;margin-top:8px;"></span>
  </div>`;
}

export function htmlPanelesIa(capacidades = CAPACIDADES_IA) {
  return Object.values(capacidades).map((cap) => htmlPanel(cap)).join('');
}

export function archivoABase64(file, maxBytes = 4_000_000) {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve('');
      return;
    }
    if (file.size > maxBytes) {
      reject(new Error('El archivo pasa de 4 MB. Usa uno más corto.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const texto = String(reader.result || '');
      const coma = texto.indexOf(',');
      resolve(coma >= 0 ? texto.slice(coma + 1) : texto);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

export async function sondearTrabajo(meta, {
  pedir,
  intervaloMs = 4000,
  alProgreso,
  signal,
  ahora = () => Date.now(),
  esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms)),
} = {}) {
  if (typeof pedir !== 'function') throw new Error('Falta la consulta del trabajo.');
  const inicio = Number(meta?.iniciado_en) || ahora();
  const tope = Number(meta?.tope_ms) || 300000;
  let vueltas = 0;
  while (ahora() - inicio < tope) {
    vueltas += 1;
    if (vueltas > 500) throw new Error('La consulta del trabajo se detuvo.');
    if (signal?.aborted) throw new Error('Generación cancelada.');
    await esperar(intervaloMs);
    if (signal?.aborted) throw new Error('Generación cancelada.');
    const data = await pedir({
      clase: meta.clase,
      ruta: meta.ruta,
      trabajo_id: meta.trabajo_id,
      iniciado_en: meta.iniciado_en,
      sello: meta.sello,
    });
    const seg = Math.round((ahora() - inicio) / 1000);
    if (alProgreso) alProgreso(data, seg);
    if (data?.estado === 'listo') return data;
    if (data?.estado === 'fallo') throw new Error(data.error || 'La IA privada no completó el trabajo.');
  }
  throw new Error('La IA privada tardó demasiado. Puedes volver a intentarlo.');
}

export function pintarEtapas(caja, data) {
  if (!caja) return;
  const lineas = describirEtapas(data);
  if (!lineas.length) {
    caja.textContent = '';
    return;
  }
  const etapas = Array.isArray(data?.etapas) ? data.etapas : [];
  const listas = etapas.filter((e) => e?.estado === 'listo').length;
  const barra = etapas.length
    ? `<div class="estudio-ia-barra" aria-hidden="true"><div style="width:${Math.round((listas / etapas.length) * 100)}%"></div></div>`
    : '';
  caja.innerHTML = barra + lineas.map((linea) => `<p class="estudio-ia-etapa">${escaparHtml(linea.texto)}</p>`).join('');
}

function blobDesdeBase64Local(b64, mime) {
  if (typeof globalThis.blobDesdeBase64 === 'function') return globalThis.blobDesdeBase64(b64, mime);
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime || 'application/octet-stream' });
}

export function pintarResultado(caja, data) {
  if (!caja) return null;
  if (caja._objeto) {
    URL.revokeObjectURL(caja._objeto);
    caja._objeto = '';
  }
  caja.innerHTML = '';
  let blob = null;
  const b64 = data?.audio_base64 || data?.video_base64;
  const url = data?.audio_url || data?.video_url;
  const esVideo = !!(data?.video_base64 || data?.video_url);
  const mime = data?.mime || (esVideo ? 'video/mp4' : 'audio/wav');
  if (b64) {
    blob = blobDesdeBase64Local(b64, mime);
    const objeto = URL.createObjectURL(blob);
    caja._objeto = objeto;
    const media = document.createElement(esVideo ? 'video' : 'audio');
    media.src = objeto;
    media.controls = true;
    if (esVideo) media.playsInline = true;
    caja.appendChild(media);
  } else if (url) {
    const media = document.createElement(esVideo ? 'video' : 'audio');
    media.src = url;
    media.controls = true;
    if (esVideo) media.playsInline = true;
    caja.appendChild(media);
  }
  if (data?.letra) {
    const pre = document.createElement('pre');
    pre.textContent = data.letra;
    caja.appendChild(pre);
  }
  if (data?.texto) {
    const pre = document.createElement('pre');
    pre.textContent = data.texto;
    caja.appendChild(pre);
  }
  return blob;
}

export function activarPestana(id, doc = globalThis.document) {
  if (!doc) return false;
  const barra = doc.querySelector('#seccion-estudio-viam .tabs-estudio');
  const boton = barra?.querySelector(`.tab-estudio[data-tab="${CSS.escape(id)}"]`);
  if (!boton) return false;
  barra.querySelectorAll('.tab-estudio').forEach((nodo) => {
    const activo = nodo === boton;
    nodo.classList.toggle('activo', activo);
    nodo.setAttribute('aria-selected', activo ? 'true' : 'false');
  });
  doc.querySelectorAll('#seccion-estudio-viam .panel-estudio').forEach((panel) => {
    panel.classList.toggle('activo', panel.id === `panel-estudio-${id}`);
  });
  return true;
}

async function pedirFuncion(funcion, body) {
  if (typeof globalThis.ensureAccessToken === 'function') await globalThis.ensureAccessToken();
  const headers = typeof globalThis.authHeaders === 'function'
    ? globalThis.authHeaders({ 'Content-Type': 'application/json' })
    : { 'Content-Type': 'application/json' };
  let respuesta;
  try {
    respuesta = await fetch(`/.netlify/functions/${funcion}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('No hay conexión con la función del Estudio. Si el sitio acaba de publicar, espera un momento y vuelve a intentar.');
  }
  const data = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok || data.error) {
    if (data.error) throw new Error(data.error);
    if (respuesta.status === 404 || respuesta.status === 405 || respuesta.status === 501) {
      throw new Error('No está la función del servidor. Publica el sitio con las funciones del Estudio o ábrelo donde Netlify las sirve.');
    }
    throw new Error('La función del Estudio no respondió con un resultado. Vuelve a intentar en un momento.');
  }
  return data;
}

async function leerDiagnostico() {
  try {
    if (typeof globalThis.ensureAccessToken === 'function') await globalThis.ensureAccessToken();
    const headers = typeof globalThis.authHeaders === 'function' ? globalThis.authHeaders() : {};
    const respuesta = await fetch('/.netlify/functions/estudio-ia-estado?diagnostico=1', { headers });
    if (!respuesta.ok) return null;
    const data = await respuesta.json();
    if (!data || typeof data.clave !== 'boolean' || !data.clases) return null;
    return data;
  } catch {
    return null;
  }
}

function pintarNota(doc, tabId, diag, clase) {
  const nota = doc.getElementById(`nota-${tabId}`);
  if (!nota) return;
  const info = diag?.clases?.[clase];
  nota.textContent = info?.mensaje || '';
  const fallo = !!(diag && (diag.clave === false || info?.lista === false));
  nota.classList.toggle('error', fallo);
}

async function leerValores(panel) {
  const valores = {};
  for (const input of panel.querySelectorAll('[data-campo]')) {
    const nombre = input.dataset.campo;
    if (input.type === 'file') {
      const file = input.files?.[0];
      if (!file) continue;
      valores[nombre] = await archivoABase64(file);
      valores[`${nombre}_tipo`] = file.type || '';
    } else if (input.type === 'checkbox') {
      valores[nombre] = input.checked;
    } else {
      valores[nombre] = input.value;
    }
  }
  return valores;
}

async function urlABase64(url) {
  const respuesta = await fetch(url);
  if (!respuesta.ok) return '';
  const bytes = new Uint8Array(await respuesta.arrayBuffer());
  if (bytes.length > 4_000_000) return '';
  let bin = '';
  const paso = 0x8000;
  for (let i = 0; i < bytes.length; i += paso) {
    bin += String.fromCharCode(...bytes.subarray(i, i + paso));
  }
  return btoa(bin);
}

function guardarDirector(cap, meta) {
  if (!cap.almacenamiento || typeof localStorage === 'undefined') return;
  localStorage.setItem(cap.almacenamiento, JSON.stringify(meta));
  const boton = document.querySelector(`#panel-estudio-${cap.tabId} [data-accion="reanudar"]`);
  if (boton) boton.style.display = 'inline-block';
}

function olvidarDirector(cap) {
  if (!cap.almacenamiento || typeof localStorage === 'undefined') return;
  localStorage.removeItem(cap.almacenamiento);
  const boton = document.querySelector(`#panel-estudio-${cap.tabId} [data-accion="reanudar"]`);
  if (boton) boton.style.display = 'none';
}

function mostrarAccion(panel, id, visible) {
  const boton = panel.querySelector(`[data-accion="${id}"]`);
  if (boton) boton.style.display = visible ? 'inline-block' : 'none';
}

async function consultarHastaElFinal(meta, status, etapas) {
  return sondearTrabajo(meta, {
    pedir: (body) => pedirFuncion('estudio-ia-estado', body),
    alProgreso(data, seg) {
      if (status) {
        status.textContent = data?.despertando
          ? `La IA privada se está despertando… (${seg} s)`
          : `Trabajando… (${seg} s)`;
      }
      pintarEtapas(etapas, data);
    },
  });
}

async function ejecutarCapacidad(cap, valores, status, etapas) {
  if (!cap.funcion) throw new Error('Esta herramienta todavía no está conectada al servidor.');
  const cuerpo = cuerpoCliente(cap.id, valores);
  if (cuerpo.error) throw new Error(cuerpo.error);
  if (status) status.textContent = cap.id === 'director'
    ? 'El director tarda unos 10–20 minutos. Puedes cerrar y volver a consultar.'
    : 'Enviando a la IA privada…';
  const meta = await pedirFuncion(cap.funcion, cuerpo);
  if (cap.reanudar) guardarDirector(cap, meta);
  return consultarHastaElFinal(meta, status, etapas);
}

async function generarDesdePanel(cap, doc) {
  const panel = doc.getElementById(`panel-estudio-${cap.tabId}`);
  const status = doc.getElementById(`status-${cap.tabId}`);
  const etapas = doc.getElementById(`etapas-${cap.tabId}`);
  const preview = doc.getElementById(`preview-${cap.tabId}`);
  const boton = doc.getElementById(`btn-${cap.tabId}`);
  if (!panel || !boton) return;
  boton.disabled = true;
  try {
    const valores = await leerValores(panel);
    let data = await ejecutarCapacidad(cap, valores, status, etapas);
    let blob = pintarResultado(preview, data);
    let cierre = 'Listo.';
    if (cap.id === 'musica' && valores.voz_base64 && (data.audio_base64 || data.audio_url)) {
      if (status) status.textContent = 'Canción lista. Mezclando con la locución…';
      let musica = data.audio_base64 || '';
      if (!musica && data.audio_url) musica = await urlABase64(data.audio_url);
      if (!musica) {
        cierre = 'La canción está lista, pero no pude leerla para mezclarla. La mezcla no se inventa.';
      } else {
        const mezcla = await ejecutarCapacidad(CAPACIDADES_IA.mezcla, {
          voz_base64: valores.voz_base64,
          musica_base64: musica,
          volumen_musica: valores.volumen_musica,
        }, status, etapas);
        mezcla.mezclada = true;
        data = mezcla;
        blob = pintarResultado(preview, data);
        cierre = 'Mezcla lista.';
      }
    }
    resultados.set(cap.tabId, { data, blob });
    if (cap.id === 'letra' && data.letra) {
      panel.dataset.letra = data.letra;
      panel.dataset.tema = valores.tema || '';
      mostrarAccion(panel, 'pasar-musica', true);
    }
    mostrarAccion(panel, 'riel-fondo', !!(blob && (data.audio_base64 || data.audio_url)));
    mostrarAccion(panel, 'pizarra', !!(blob && (data.video_base64 || data.video_url)));
    if (cap.reanudar) olvidarDirector(cap);
    if (status) status.textContent = cierre;
  } catch (err) {
    const mensaje = err?.message || 'La IA privada no respondió.';
    if (status) status.textContent = mensaje;
    const conservar = /tardó demasiado|despertando|cancelada/i.test(mensaje);
    if (cap.reanudar && !conservar) olvidarDirector(cap);
  } finally {
    boton.disabled = false;
  }
}

async function reanudarDirector(cap, doc) {
  const status = doc.getElementById(`status-${cap.tabId}`);
  const etapas = doc.getElementById(`etapas-${cap.tabId}`);
  const preview = doc.getElementById(`preview-${cap.tabId}`);
  let meta = null;
  try {
    meta = JSON.parse(localStorage.getItem(cap.almacenamiento) || 'null');
  } catch {
    meta = null;
  }
  if (!meta?.trabajo_id) {
    if (status) status.textContent = 'No hay una pieza pendiente en este navegador.';
    return;
  }
  try {
    if (status) status.textContent = 'Retomando la consulta del director…';
    const data = await consultarHastaElFinal(meta, status, etapas);
    const blob = pintarResultado(preview, data);
    resultados.set(cap.tabId, { data, blob });
    mostrarAccion(doc.getElementById(`panel-estudio-${cap.tabId}`), 'pizarra', !!blob);
    olvidarDirector(cap);
    if (status) status.textContent = 'La pieza del director está lista.';
  } catch (err) {
    if (status) status.textContent = err?.message || 'No se pudo reanudar.';
  }
}

function ponerEnRiel(tabId, status) {
  const guardado = resultados.get(tabId);
  if (!guardado?.blob) {
    if (status) status.textContent = 'Primero genera el audio.';
    return;
  }
  if (typeof globalThis.cargarAudio !== 'function') {
    if (status) status.textContent = 'El riel de fondo no está listo en esta página.';
    return;
  }
  const mime = guardado.blob.type || 'audio/wav';
  const ext = mime.includes('mpeg') || mime.includes('mp3') ? 'mp3' : 'wav';
  const file = new File([guardado.blob], `estudio-musica-${Date.now()}.${ext}`, { type: mime });
  Promise.resolve(globalThis.cargarAudio(file, 'fondo')).then(() => {
    if (status) status.textContent = 'Audio en el riel de fondo. La locución del riel 1 no se toca.';
  }).catch((err) => {
    if (status) status.textContent = err?.message || 'No se pudo poner el audio en el riel.';
  });
}

function ponerEnPizarra(tabId, status) {
  const guardado = resultados.get(tabId);
  if (!guardado?.blob) {
    if (status) status.textContent = 'Primero genera el video.';
    return;
  }
  if (typeof globalThis.agregarMedioDesdeBlob !== 'function') {
    if (status) status.textContent = 'La pizarra no está lista en esta página.';
    return;
  }
  const ext = (guardado.blob.type || '').includes('webm') ? 'webm' : 'mp4';
  globalThis.agregarMedioDesdeBlob(guardado.blob, `estudio-ia-${Date.now()}.${ext}`, 'video', {
    origen: 'ia_privada',
    movimiento: false,
  });
  if (status) status.textContent = 'Video añadido a la pizarra, con la duración que entregó la IA.';
}

function pestanaInicial(doc) {
  const panel = doc.querySelector('#seccion-estudio-viam .panel-estudio.activo');
  if (panel?.id?.startsWith('panel-estudio-')) return panel.id.slice('panel-estudio-'.length);
  return 'imagen';
}

export function montarEstudio(doc = globalThis.document) {
  const seccion = doc?.getElementById?.('seccion-estudio-viam');
  const barra = seccion?.querySelector('.tabs-estudio');
  const hueco = doc.getElementById?.('estudio-paneles-ia');
  if (!seccion || !barra || !hueco || barra.dataset.registro === '1') return false;
  const activa = pestanaInicial(doc);
  barra.setAttribute('role', 'tablist');
  barra.innerHTML = htmlBarra(pestanasVisibles(), activa);
  hueco.innerHTML = htmlPanelesIa();
  barra.dataset.registro = '1';
  for (const cap of Object.values(CAPACIDADES_IA)) {
    if (!cap.pestana || !cap.almacenamiento) continue;
    try {
      if (localStorage.getItem(cap.almacenamiento)) {
        const boton = doc.querySelector(`#panel-estudio-${cap.tabId} [data-accion="reanudar"]`);
        if (boton) boton.style.display = 'inline-block';
      }
    } catch { /* navegador sin almacenamiento */ }
  }
  barra.addEventListener('click', (ev) => {
    const tab = ev.target.closest?.('.tab-estudio');
    if (!tab || !barra.contains(tab)) return;
    activarPestana(tab.dataset.tab, doc);
  });
  hueco.addEventListener('click', (ev) => {
    const boton = ev.target.closest?.('[data-accion]');
    if (!boton || !hueco.contains(boton)) return;
    const panel = boton.closest('.panel-estudio');
    const cap = CAPACIDADES_IA[panel?.dataset.capacidad];
    if (!cap) return;
    const accion = boton.dataset.accion;
    const status = doc.getElementById(`status-${cap.tabId}`);
    if (accion === 'generar') {
      generarDesdePanel(cap, doc);
      return;
    }
    if (accion === 'reanudar') {
      reanudarDirector(cap, doc);
      return;
    }
    if (accion === 'pasar-musica') {
      activarPestana('ia-musica', doc);
      const letra = doc.getElementById('ia-musica-letra');
      const tema = doc.getElementById('ia-musica-tema');
      if (letra) letra.value = panel.dataset.letra || '';
      if (tema && panel.dataset.tema && !tema.value.trim()) tema.value = panel.dataset.tema;
      const aviso = doc.getElementById('status-ia-musica');
      if (aviso) aviso.textContent = 'Letra cargada. Revisa el tema y pulsa Generar.';
      return;
    }
    if (accion === 'riel-fondo') ponerEnRiel(cap.tabId, status);
    if (accion === 'pizarra') ponerEnPizarra(cap.tabId, status);
  });
  leerDiagnostico().then((diag) => {
    if (!diag) return;
    for (const cap of Object.values(CAPACIDADES_IA)) {
      if (!cap.pestana) continue;
      pintarNota(doc, cap.tabId, diag, cap.clase);
    }
  });
  return true;
}

function iniciarEnNavegador() {
  if (typeof document === 'undefined') return;
  const arrancar = () => {
    try {
      montarEstudio(document);
    } catch (err) {
      console.error('[estudio-viam]', err?.message || err);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar);
  else arrancar();
}

if (typeof globalThis !== 'undefined') {
  globalThis.EstudioViam = {
    CAPACIDADES_IA,
    pestanasVisibles,
    activarPestana,
    sondearTrabajo,
    pintarEtapas,
    pintarResultado,
    describirEtapas,
    archivoABase64,
    cuerpoCliente,
    montarEstudio,
  };
}

iniciarEnNavegador();
