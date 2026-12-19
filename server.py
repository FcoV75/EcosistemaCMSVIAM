from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import subprocess
import threading
import os
import json
import shutil
import re
import time
import hmac
import io
import wave

from limites_video import aplicar_plan_a_config, validar_render_plan

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 100 * 1024 * 1024  # 100 MB

CORS(app, resources={r"/*": {"origins": "*"}}, supports_credentials=False)

RAILWAY_INTERNAL_SECRET = os.environ.get('RAILWAY_INTERNAL_SECRET', '').strip()
RUTAS_PROTEGIDAS_RAILWAY = ('/transcribir', '/renderizar', '/estudio', '/status', '/descargar')

def _cors_headers(response):
    response.headers['Access-Control-Allow-Origin'] = '*'
    response.headers['Access-Control-Allow-Headers'] = 'Content-Type,Authorization,X-Requested-With,X-Ecosistema-Token'
    response.headers['Access-Control-Allow-Methods'] = 'GET,PUT,POST,DELETE,OPTIONS'
    return response

@app.before_request
def require_internal_secret():
    if request.method == 'OPTIONS':
        return None
    if not RAILWAY_INTERNAL_SECRET:
        return None
    path = request.path or ''
    if path in ('/health', '/health/detalle') or path.startswith('/health/'):
        return None
    if not any(path.startswith(prefix) for prefix in RUTAS_PROTEGIDAS_RAILWAY):
        return None
    provided = request.headers.get('X-Ecosistema-Internal', '')
    if not provided or not hmac.compare_digest(provided, RAILWAY_INTERNAL_SECRET):
        return jsonify({
            "error": "No autorizado",
            "detalle": "Acceso denegado al motor de renderizado."
        }), 401
    return None

@app.after_request
def after_request(response):
    return _cors_headers(response)

from werkzeug.exceptions import HTTPException

@app.errorhandler(HTTPException)
def handle_http_exception(e):
    resp = jsonify({"error": e.name, "detalle": e.description})
    resp.status_code = e.code
    return _cors_headers(resp)

@app.errorhandler(Exception)
def handle_exception(e):
    resp = jsonify({"error": "Error interno del servidor", "detalle": str(e)})
    resp.status_code = 500
    return _cors_headers(resp)

@app.errorhandler(413)
def handle_payload_too_large(e):
    resp = jsonify({"error": "Archivos demasiado grandes", "detalle": "El paquete supera el límite de 100 MB."})
    resp.status_code = 413
    return _cors_headers(resp)

UPLOAD_FOLDER = "/tmp/viam_uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

ESTADO_RENDER = {"status": "libre", "detalle": "Esperando proyecto..."}
RENDER_SESIONES = {}
SESION_RENDER_TTL = 3600


def _limpiar_sesiones_render():
    ahora = time.time()
    for sid in list(RENDER_SESIONES.keys()):
        if ahora - RENDER_SESIONES[sid].get("created", 0) > SESION_RENDER_TTL:
            carpeta = RENDER_SESIONES[sid].get("dir")
            if carpeta and os.path.isdir(carpeta):
                shutil.rmtree(carpeta, ignore_errors=True)
            del RENDER_SESIONES[sid]


def _plan_video_desde_request(config_data=None):
    header = (request.headers.get("X-Ecosistema-Plan") or "").strip().lower()
    if header in ("free", "premium", "propietario"):
        return header
    if RAILWAY_INTERNAL_SECRET:
        return "free"
    config_data = config_data or {}
    if config_data.get("es_propietario"):
        return "propietario"
    if config_data.get("es_premium"):
        return "premium"
    return "free"


def _preparar_config_con_plan(config_data, audio_path):
    plan = _plan_video_desde_request(config_data)
    aplicar_plan_a_config(config_data, plan)
    duracion = _medir_duracion_audio_estricta(audio_path)
    ok, error = validar_render_plan(config_data, duracion, plan)
    if not ok:
        return {"error": error, "upgrade": plan == "free"}, 403
    return None, None


def _iniciar_render_core(config_data, audio_path):
    global ESTADO_RENDER
    rechazo, codigo = _preparar_config_con_plan(config_data, audio_path)
    if rechazo:
        return rechazo, codigo
    if ESTADO_RENDER["status"] == "procesando":
        return {"message": "Hay un proceso de renderizado en curso.", "status": "procesando"}, 202

    if ESTADO_RENDER["status"] in ("error", "listo"):
        ESTADO_RENDER = {"status": "libre", "detalle": "Preparando nuevo proyecto..."}

    video_final_path = "/tmp/video_viam_output.mp4"
    if os.path.exists(video_final_path):
        try:
            os.remove(video_final_path)
        except Exception:
            pass

    config_json_path = os.path.join(UPLOAD_FOLDER, "render_config.json")
    with open(config_json_path, "w", encoding="utf-8") as f:
        json.dump(config_data, f, ensure_ascii=False)

    hilo = threading.Thread(target=hilo_renderizador, args=(config_json_path, audio_path, video_final_path))
    hilo.start()
    return {"message": "Iniciado correctamente.", "status": "procesando"}, 200


def _parsear_json_form(valor, default):
    try:
        if isinstance(valor, str):
            parsed = json.loads(valor)
        else:
            parsed = valor
        return parsed if isinstance(parsed, type(default)) else default
    except Exception:
        return default


def _reparar_mojibake(texto):
    if not texto or not isinstance(texto, str):
        return texto or ""
    if not re.search(r"[Ãâï¿½]", texto):
        return texto
    for codec in ("utf-8", "cp1252"):
        try:
            reparado = texto.encode("latin-1").decode(codec)
        except (UnicodeDecodeError, UnicodeEncodeError):
            continue
        if reparado and "\ufffd" not in reparado:
            return reparado
    return texto


def _normalizar_campo_texto(texto):
    if texto is None:
        return ""
    if not isinstance(texto, str):
        texto = str(texto)
    return _reparar_mojibake(texto).strip()


def _construir_config_desde_form(form):
    linea_tiempo = _parsear_json_form(form.get("linea_tiempo", "[]"), [])
    letra_segmentos = _parsear_json_form(form.get("letra_segmentos", "[]"), [])
    letra_palabras = _parsear_json_form(form.get("letra_palabras", "[]"), [])
    try:
        escala_texto = float(form.get("escala_texto", "6"))
    except (TypeError, ValueError):
        escala_texto = 6.0
    escala_texto = max(1.0, min(6.0, escala_texto))
    nombre_pista = form.get("nombre_pista", "")
    return {
        "linea_tiempo": linea_tiempo,
        "ruta_portada": "",
        "ruta_cierre": "",
        "leyenda_portada": _normalizar_campo_texto(form.get("leyenda_portada", "")),
        "leyenda_cierre": _normalizar_campo_texto(form.get("leyenda_cierre", "")),
        "letra_cancion": _normalizar_campo_texto(form.get("letra_cancion", "")),
        "letra_segmentos": letra_segmentos,
        "letra_palabras": letra_palabras,
        "subtitulos_activos": form.get("subtitulos_activos", "false").lower() == "true",
        "es_premium": form.get("es_premium", "false").lower() == "true",
        "es_propietario": form.get("es_propietario", "false").lower() == "true",
        "sin_marca_agua": form.get("sin_marca_agua", "false").lower() == "true",
        "escala_texto": escala_texto,
        "nombre_pista": _normalizar_campo_texto(nombre_pista),
        "volumen_voz": form.get("volumen_voz", "1"),
        "volumen_fondo": form.get("volumen_fondo", "0.48"),
        "audio_ya_mezclado": form.get("audio_ya_mezclado", "false").lower() in ("true", "1", "yes"),
    }


def _as_bool(val):
    if isinstance(val, bool):
        return val
    return str(val).lower() in ("true", "1", "yes")


def _construir_config_desde_json(body):
    linea_tiempo = _parsear_json_form(body.get("linea_tiempo", []), [])
    letra_segmentos = _parsear_json_form(body.get("letra_segmentos", []), [])
    letra_palabras = _parsear_json_form(body.get("letra_palabras", []), [])
    try:
        escala_texto = float(body.get("escala_texto", 6))
    except (TypeError, ValueError):
        escala_texto = 6.0
    escala_texto = max(1.0, min(6.0, escala_texto))
    linea_tiempo_norm = []
    for item in linea_tiempo:
        if isinstance(item, dict):
            copia = dict(item)
            if "texto" in copia:
                copia["texto"] = _normalizar_campo_texto(copia.get("texto", ""))
            linea_tiempo_norm.append(copia)
        else:
            linea_tiempo_norm.append(item)
    return {
        "linea_tiempo": linea_tiempo_norm,
        "ruta_portada": "",
        "ruta_cierre": "",
        "leyenda_portada": _normalizar_campo_texto(body.get("leyenda_portada", "")),
        "leyenda_cierre": _normalizar_campo_texto(body.get("leyenda_cierre", "")),
        "letra_cancion": _normalizar_campo_texto(body.get("letra_cancion", "")),
        "letra_segmentos": letra_segmentos,
        "letra_palabras": letra_palabras,
        "subtitulos_activos": _as_bool(body.get("subtitulos_activos")),
        "es_premium": _as_bool(body.get("es_premium")),
        "es_propietario": _as_bool(body.get("es_propietario")),
        "sin_marca_agua": _as_bool(body.get("sin_marca_agua")),
        "escala_texto": escala_texto,
        "nombre_pista": _normalizar_campo_texto(body.get("nombre_pista", "")),
        "volumen_voz": body.get("volumen_voz", 1.0),
        "volumen_fondo": body.get("volumen_fondo", 0.48),
        "audio_ya_mezclado": _as_bool(body.get("audio_ya_mezclado")),
    }


def _asignar_archivos_a_config(config_data, files_map, audio_path_default=""):
    audio_path = audio_path_default
    for campo, ruta in files_map.items():
        if campo == "audio":
            audio_path = ruta
        elif campo == "audio_fondo":
            config_data["ruta_audio_fondo"] = ruta
        elif campo == "portada_file":
            config_data["ruta_portada"] = ruta
        elif campo == "cierre_file":
            config_data["ruta_cierre"] = ruta
        elif campo.startswith("imagen_") or campo.startswith("video_"):
            try:
                indice = int(campo.split("_")[1])
                tipo = "video" if campo.startswith("video_") else "imagen"
                while len(config_data["linea_tiempo"]) <= indice:
                    config_data["linea_tiempo"].append({
                        "id": len(config_data["linea_tiempo"]),
                        "texto": "",
                        "duracion": 5.0,
                        "tipo": "imagen",
                        "movimiento": False,
                        "estilo_movimiento": "zoom_in",
                    })
                config_data["linea_tiempo"][indice]["ruta"] = ruta
                config_data["linea_tiempo"][indice]["tipo"] = tipo
                # No pisar movimiento/estilo si ya venían en la meta del cliente.
            except Exception as exc:
                print(f"Aviso asignando {campo}: {exc}")
    if not audio_path and config_data.get("ruta_audio_fondo"):
        audio_path = config_data.get("ruta_audio_fondo")
        config_data["ruta_audio_fondo"] = ""
    if not config_data.get("nombre_pista") and audio_path:
        config_data["nombre_pista"] = os.path.splitext(os.path.basename(audio_path))[0]
    return audio_path


def hilo_renderizador(config_path, audio_path, output_path):
    global ESTADO_RENDER
    try:
        ESTADO_RENDER["status"] = "procesando"
        ESTADO_RENDER["detalle"] = "Compilando transiciones fluidas y subtítulos en español estricto..."

        resultado = subprocess.run(
            ["python", "generador_videos.py", "--config", config_path, "--audio", audio_path, "--output", output_path],
            capture_output=True,
            text=True,
            check=True
        )

        if os.path.exists(output_path) and os.path.getsize(output_path) > 1000:
            ESTADO_RENDER["status"] = "listo"
            ESTADO_RENDER["detalle"] = "¡Video Diamante renderizado con éxito!"
        else:
            ESTADO_RENDER["status"] = "error"
            ESTADO_RENDER["detalle"] = "El motor terminó pero el archivo de video final está vacío."

    except subprocess.CalledProcessError as e:
        ESTADO_RENDER["status"] = "error"
        detalle = (e.stderr or e.stdout or str(e)).strip()
        ESTADO_RENDER["detalle"] = f"Error en el motor: {detalle[:900]}"
    except Exception as e:
        ESTADO_RENDER["status"] = "error"
        ESTADO_RENDER["detalle"] = f"Fallo inesperado: {str(e)}"


def _resolver_ffmpeg_bin():
    ffmpeg_bin = shutil.which("ffmpeg")
    if ffmpeg_bin:
        return ffmpeg_bin
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def _medir_duracion_audio(ruta, ffmpeg_bin=None):
    medida = _medir_duracion_audio_estricta(ruta, ffmpeg_bin)
    return medida if medida is not None else 180.0


def _medir_duracion_audio_estricta(ruta, ffmpeg_bin=None):
    try:
        from mutagen import File as MutagenFile
        meta = MutagenFile(ruta)
        if meta and meta.info and getattr(meta.info, "length", None):
            return float(meta.info.length)
    except Exception:
        pass
    ffmpeg_bin = ffmpeg_bin or _resolver_ffmpeg_bin()
    if ffmpeg_bin and ruta and os.path.exists(ruta):
        try:
            res = subprocess.run([ffmpeg_bin, "-i", ruta], capture_output=True, text=True, check=False)
            m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", (res.stderr or "") + (res.stdout or ""))
            if m:
                h, mn, s = m.groups()
                return int(h) * 3600 + int(mn) * 60 + float(s)
        except Exception:
            pass
    return None


def _preparar_audio_groq(ruta_entrada):
    """Normaliza a MP3 mono 16 kHz — formato más estable para Groq Whisper."""
    ffmpeg_bin = _resolver_ffmpeg_bin()
    if not ffmpeg_bin or not os.path.exists(ruta_entrada):
        return ruta_entrada, os.path.basename(ruta_entrada), "audio/mpeg"
    ruta_salida = os.path.join(UPLOAD_FOLDER, "transcribe_groq.mp3")
    res = subprocess.run([
        ffmpeg_bin, "-y", "-i", ruta_entrada,
        "-ar", "16000", "-ac", "1", "-b:a", "64k", "-map", "a:0", ruta_salida
    ], capture_output=True, text=True, check=False)
    if res.returncode == 0 and os.path.exists(ruta_salida) and os.path.getsize(ruta_salida) > 500:
        return ruta_salida, "audio_groq.mp3", "audio/mpeg"
    return ruta_entrada, os.path.basename(ruta_entrada), "audio/mpeg"


def _normalizar_lista_palabras_groq(palabras):
    out = []
    for item in palabras or []:
        if not isinstance(item, dict):
            continue
        text = str(item.get("word") or item.get("text") or "").strip()
        if not text:
            continue
        try:
            inicio = float(item.get("start", 0))
            fin = float(item.get("end", inicio + 0.2))
        except (TypeError, ValueError):
            continue
        if fin <= inicio:
            fin = inicio + 0.35
        elif fin - inicio < 0.15:
            fin = inicio + 0.35
        out.append({"start": round(inicio, 3), "end": round(fin, 3), "text": text, "word": text})
    return out


def _extraer_palabras_de_respuesta_groq(data):
    directas = _normalizar_lista_palabras_groq(data.get("words"))
    if directas:
        return directas
    anidadas = []
    for seg in data.get("segments") or []:
        anidadas.extend(_normalizar_lista_palabras_groq(seg.get("words")))
    return anidadas


def _palabras_desde_segmentos(segmentos):
    palabras = []
    for seg in segmentos or []:
        if not isinstance(seg, dict):
            continue
        texto = str(seg.get("text", "")).strip()
        if not texto:
            continue
        try:
            inicio = float(seg.get("start", 0))
            fin = float(seg.get("end", inicio + 1))
        except (TypeError, ValueError):
            continue
        if fin <= inicio:
            fin = inicio + 1.0
        tokens = re.findall(r"\S+", texto)
        if not tokens:
            continue
        paso = (fin - inicio) / len(tokens)
        t = inicio
        for tok in tokens:
            palabras.append({"start": round(t, 3), "end": round(t + paso, 3), "text": tok, "word": tok})
            t += paso
    return palabras


def _palabras_desde_texto(texto, duracion):
    if not texto or duracion <= 0:
        return []
    inicio = min(15.0, duracion * 0.06)
    fin = max(duracion - 12.0, inicio + 1.0)
    tokens = re.findall(r"\S+", texto.strip())
    if not tokens:
        return []
    paso = (fin - inicio) / len(tokens)
    t, palabras = inicio, []
    for tok in tokens:
        palabras.append({"start": round(t, 3), "end": round(t + paso, 3), "text": tok, "word": tok})
        t += paso
    return palabras


def _segmentos_desde_texto(texto, duracion):
    lineas = [ln.strip() for ln in texto.replace("\r", "").split("\n") if ln.strip()]
    if not lineas:
        lineas = [texto.strip()] if texto.strip() else []
    if not lineas:
        return []
    inicio = min(15.0, duracion * 0.06)
    fin = max(duracion - 12.0, inicio + 1.0)
    paso = (fin - inicio) / len(lineas)
    t, segs = inicio, []
    for ln in lineas:
        segs.append({"start": round(t, 3), "end": round(t + paso, 3), "text": ln})
        t += paso
    if segs:
        segs[-1]["end"] = round(fin, 3)
    return segs


def _error_groq_es_interno(mensaje):
    return "internal error" in str(mensaje or "").lower()


def _llamar_groq_whisper(groq_key, ruta, nombre, mime, modelo, response_format, extras=None, prompt=None):
    import requests as http_requests
    payload = [
        ("model", modelo),
        ("language", "es"),
        ("response_format", response_format),
        ("temperature", "0"),
    ]
    if prompt:
        payload.append(("prompt", prompt))
    if extras:
        payload.extend(extras)
    with open(ruta, "rb") as f:
        resp = http_requests.post(
            "https://api.groq.com/openai/v1/audio/transcriptions",
            headers={"Authorization": f"Bearer {groq_key}"},
            files={"file": (nombre, f, mime)},
            data=payload,
            timeout=300,
        )
    try:
        data = resp.json()
    except Exception:
        data = {"error": {"message": resp.text[:300]}}
    return resp, data


def _prompt_transcripcion(modo):
    if str(modo or "").lower() == "cancion":
        return (
            "Transcribe only the Spanish sung lyrics with correct accents. "
            "If the audio is instrumental or MIDI without vocals, return an empty transcription — do not invent lyrics."
        )
    return (
        "Transcribe the Spanish spoken narration or speech with correct accents. "
        "Keep punctuation natural. Do not invent words that were not spoken."
    )


def _transcribir_groq_cascada(groq_key, ruta_audio, nombre, mime, duracion, modo="locucion"):
    """Prioriza timestamps por palabra (Whisper verbose_json) para karaoke sincronizado."""
    prompt = _prompt_transcripcion(modo)
    estrategias = [
        ("whisper-large-v3-turbo", "verbose_json", [("timestamp_granularities[]", "word")]),
        ("whisper-large-v3", "verbose_json", [("timestamp_granularities[]", "word")]),
        ("whisper-large-v3-turbo", "verbose_json", None),
        ("whisper-large-v3", "verbose_json", None),
        ("whisper-large-v3-turbo", "json", None),
        ("whisper-large-v3", "json", None),
    ]
    ultimo_error = "Sin respuesta de Groq"
    for modelo, fmt, extras in estrategias:
        for intento in range(2):
            resp, data = _llamar_groq_whisper(
                groq_key, ruta_audio, nombre, mime, modelo, fmt, extras, prompt=prompt
            )
            if resp.ok:
                texto = (data.get("text") or "").strip()
                if not texto and fmt == "verbose_json":
                    texto = " ".join(
                        str(s.get("text", "")).strip() for s in data.get("segments", []) if s.get("text")
                    ).strip()
                if not texto:
                    if str(modo or "").lower() == "cancion":
                        return {
                            "success": True,
                            "texto": "",
                            "segmentos": [],
                            "palabras": [],
                            "fuente": f"{modelo}/{fmt}",
                            "sync_real": False,
                            "aviso": "No se detectó letra cantada (posible instrumental).",
                        }
                    ultimo_error = "Groq respondió vacío"
                    break
                segmentos = data.get("segments") or []
                palabras = _extraer_palabras_de_respuesta_groq(data)
                sync_real = bool(palabras)
                if not palabras and segmentos:
                    palabras = _palabras_desde_segmentos(segmentos)
                if not palabras:
                    palabras = _palabras_desde_texto(texto, duracion)
                if not segmentos:
                    segmentos = _segmentos_desde_texto(texto, duracion)
                fuente = f"{modelo}/{fmt}"
                if extras:
                    fuente += "+words"
                return {
                    "success": True,
                    "texto": texto,
                    "segmentos": segmentos,
                    "palabras": palabras,
                    "fuente": fuente,
                    "sync_real": sync_real,
                }
            ultimo_error = data.get("error", {}).get("message", str(data))
            if _error_groq_es_interno(ultimo_error) or resp.status_code >= 500:
                time.sleep(1.2 * (intento + 1))
                continue
            break
    raise RuntimeError(ultimo_error)


@app.route('/transcribir', methods=['POST', 'OPTIONS'])
def transcribir_audio():
    if request.method == 'OPTIONS':
        return '', 200

    audio = request.files.get('audio')
    if not audio or not audio.filename:
        return jsonify({"error": "No se recibió archivo de audio."}), 400

    modo = (request.form.get("modo") or "locucion").strip().lower()
    if modo not in ("locucion", "cancion"):
        modo = "locucion"

    groq_key = os.environ.get('GROQ_API_KEY')
    if not groq_key:
        return jsonify({
            "error": "GROQ_API_KEY no está configurada en Railway.",
            "detalle": "Agrégala en Variables del servicio ecosistemacmsviam."
        }), 500

    ext = os.path.splitext(audio.filename or "")[1].lower() or ".mp3"
    temp_entrada = os.path.join(UPLOAD_FOLDER, f"transcribe_in{ext}")
    temp_groq = os.path.join(UPLOAD_FOLDER, "transcribe_groq.mp3")
    audio.save(temp_entrada)

    try:
        duracion = _medir_duracion_audio(temp_entrada)
        ruta_groq, nombre_groq, mime_groq = _preparar_audio_groq(temp_entrada)
        resultado = _transcribir_groq_cascada(
            groq_key, ruta_groq, nombre_groq, mime_groq, duracion, modo=modo
        )
        return jsonify(resultado)
    except RuntimeError as e:
        return jsonify({"error": f"Transcripción fallida: {e}"}), 502
    except Exception as e:
        return jsonify({"error": "Error transcribiendo", "detalle": str(e)}), 500
    finally:
        for p in (temp_entrada, temp_groq):
            try:
                if os.path.exists(p):
                    os.remove(p)
            except Exception:
                pass


@app.route('/estudio/letra', methods=['POST', 'OPTIONS'])
def estudio_generar_letra():
    if request.method == 'OPTIONS':
        return '', 200
    import requests as http_requests
    groq_key = os.environ.get('GROQ_API_KEY')
    if not groq_key:
        return jsonify({"error": "GROQ_API_KEY no configurada."}), 500
    body = request.get_json(silent=True) or {}
    tema = str(body.get("tema", "")).strip()
    genero = str(body.get("genero", "pop")).strip()
    mood = str(body.get("mood", "romántico")).strip()
    if not tema:
        return jsonify({"error": "Indica un tema para la letra."}), 400
    prompt = (
        f"Escribe la letra completa de una canción original en español latino.\n"
        f"Tema: {tema}\nGénero musical: {genero}\nEstado de ánimo: {mood}\n\n"
        "Reglas estrictas:\n"
        "- Solo la letra, sin títulos ni explicaciones.\n"
        "- Usa acentos y tildes correctos (á é í ó ú ñ).\n"
        "- Estructura clara: versos y estribillo separados por líneas en blanco.\n"
        "- Rima natural y cantable.\n"
        "- Entre 16 y 28 líneas."
    )
    modelos = ["openai/gpt-oss-120b", "qwen/qwen3.6-27b", "openai/gpt-oss-20b"]
    ultimo = "Sin respuesta"
    for modelo in modelos:
        try:
            resp = http_requests.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"},
                json={
                    "model": modelo,
                    "temperature": 0.75,
                    "messages": [
                        {"role": "system", "content": "Eres un compositor latinoamericano experto. Solo devuelves letra de canción."},
                        {"role": "user", "content": prompt},
                    ],
                },
                timeout=120,
            )
            data = resp.json()
            if resp.ok:
                letra = (data.get("choices", [{}])[0].get("message", {}).get("content") or "").strip()
                if letra:
                    return jsonify({"success": True, "letra": letra, "modelo": modelo})
            ultimo = data.get("error", {}).get("message", str(data))
        except Exception as exc:
            ultimo = str(exc)
    return jsonify({"error": f"No se pudo generar letra: {ultimo}"}), 502


@app.route('/estudio/imagen', methods=['POST', 'OPTIONS'])
def estudio_generar_imagen():
    if request.method == 'OPTIONS':
        return '', 200
    import requests as http_requests
    from urllib.parse import quote
    body = request.get_json(silent=True) or {}
    prompt = str(body.get("prompt", "")).strip()
    if not prompt:
        return jsonify({"error": "Describe la imagen que deseas."}), 400
    prompt_en = (
        f"SFW fully clothed. MUST INCLUDE every named subject from: {prompt}. "
        f"Photorealistic 16:9 of the EXACT scene. OBEY exactly. "
        f"Do NOT invent landscapes, rivers, meadows or mountains unless asked. "
        f"FORBIDDEN: nude, naked, NSFW, replacing people/indoor scenes with outdoor nature. "
        f"Scene: {prompt}. No text, no watermark, no logo."
    )
    gemini_key = os.environ.get("GEMINI_API_KEY")
    if gemini_key:
        try:
            resp = http_requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-preview-image-generation:generateContent?key={gemini_key}",
                json={
                    "contents": [{"parts": [{"text": f"Generate a professional SFW photograph. Obey the scene exactly: {prompt_en}"}]}],
                    "generationConfig": {"responseModalities": ["TEXT", "IMAGE"]},
                },
                timeout=120,
            )
            data = resp.json()
            if resp.ok:
                for part in data.get("candidates", [{}])[0].get("content", {}).get("parts", []):
                    inline = part.get("inlineData") or part.get("inline_data")
                    if inline and inline.get("data"):
                        return jsonify({
                            "success": True,
                            "imagen_base64": inline["data"],
                            "mime": inline.get("mimeType") or inline.get("mime_type") or "image/png",
                            "fuente": "gemini",
                        })
        except Exception as exc:
            print(f"Gemini imagen falló: {exc}")
    negativo = quote(
        "watermark, text, logo, pollinations, nude, naked, nsfw, topless, outdoor landscape, meadow, river valley, mountains scenery, wrong scene"
    )
    url = (
        f"https://image.pollinations.ai/prompt/{quote(prompt_en[:780])}"
        f"?width=1280&height=720&nologo=true&private=true&nofeed=true&enhance=false&model=flux"
        f"&seed={abs(hash(prompt)) % 900000}&negative={negativo}&referrer=video_diamante"
    )
    try:
        img = http_requests.get(url, timeout=90)
        if img.ok and img.content:
            import base64
            return jsonify({
                "success": True,
                "imagen_base64": base64.b64encode(img.content).decode("ascii"),
                "mime": img.headers.get("Content-Type", "image/jpeg"),
                "fuente": "pollinations",
                "marca_agua_pollinations": True,
            })
    except Exception as exc:
        return jsonify({"error": f"Error generando imagen: {exc}"}), 502
    return jsonify({"error": "No se pudo generar la imagen."}), 502


@app.route('/estudio/voz', methods=['POST', 'OPTIONS'])
def estudio_generar_voz():
    if request.method == 'OPTIONS':
        return '', 200
    import base64
    import math
    import requests as http_requests
    body = request.get_json(silent=True) or {}
    texto = str(body.get("texto") or body.get("text") or "").strip()
    if not texto:
        return jsonify({"error": "Escribe el texto que quieres convertir a voz."}), 400

    solo_tts = bool(body.get("solo_tts") or body.get("soloTts"))
    chunk_index = max(0, int(body.get("chunkIndex") or 0))
    es_owner = bool(
        body.get("es_propietario")
        or body.get("permanent")
        or str(body.get("plan") or "").lower() == "propietario"
        or str(body.get("tier") or "").lower() == "owner"
    )
    raw_max = body.get("maxSeg")
    if es_owner or solo_tts or raw_max is None or raw_max == "" or (
        isinstance(raw_max, (int, float)) and not math.isfinite(float(raw_max))
    ):
        # Propietario / solo_tts: sin tope artificial de 240 s.
        max_seg = None if (es_owner or solo_tts) else max(5, min(240, int(raw_max or 8)))
    else:
        try:
            max_seg = max(5, min(240, int(raw_max)))
        except (TypeError, ValueError):
            max_seg = 8

    palabras = texto.split()
    recortado = False
    adaptado = False
    if max_seg is not None:
        max_palabras = max(18, int(round(max_seg * 2.4)))
        recortado = len(palabras) > max_palabras
        if recortado:
            texto = " ".join(palabras[:max_palabras]) + "."

    if solo_tts and len(texto) > 1200:
        texto = texto[:1200]

    voz = str(body.get("voz") or "femenina").lower()
    voces_groq = {
        "femenina": "diana",
        "masculina": "daniel",
        "calida": "hannah",
        "firme": "austin",
    }
    groq_key = os.environ.get("GROQ_API_KEY")
    gemini_key = os.environ.get("GEMINI_API_KEY")
    detalles = []
    timeout_groq = 28 if solo_tts else (40 if es_owner else 20)
    timeout_gemini = 18 if solo_tts else (30 if es_owner else 12)

    # Groq primero (rápido); Gemini como respaldo con prompt TTS envuelto.
    if groq_key:
        try:
            groq_model = os.environ.get("GROQ_TTS_MODEL", "canopylabs/orpheus-v1-english").strip()
            groq_format = os.environ.get(
                "GROQ_TTS_RESPONSE_FORMAT",
                "wav" if "orpheus" in groq_model else "mp3",
            ).strip()
            groq_max_chars = max(80, min(900, int(os.environ.get("GROQ_TTS_MAX_CHARS", "190"))))
            partes_texto = [texto[i:i + groq_max_chars].strip() for i in range(0, len(texto), groq_max_chars)]
            partes_audio = []
            for parte in [p for p in partes_texto if p]:
                resp = http_requests.post(
                    "https://api.groq.com/openai/v1/audio/speech",
                    headers={"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"},
                    json={
                        "model": groq_model,
                        "voice": os.environ.get("GROQ_TTS_VOICE") or voces_groq.get(voz, "diana"),
                        "input": parte,
                        "response_format": groq_format,
                    },
                    timeout=timeout_groq,
                )
                if resp.ok and resp.content and len(resp.content) > 400:
                    partes_audio.append(resp.content)
                    continue
                detalles.append(f"groq HTTP {resp.status_code}: {(resp.text or '')[:220]}")
                partes_audio = []
                break
            if partes_audio:
                audio_bytes = b"".join(partes_audio)
                mime = "audio/wav" if groq_format == "wav" else "audio/mpeg"
                if groq_format == "wav" and len(partes_audio) > 1:
                    try:
                        params = None
                        frames = []
                        for raw in partes_audio:
                            with wave.open(io.BytesIO(raw), "rb") as wav_in:
                                if params is None:
                                    params = wav_in.getparams()
                                elif wav_in.getparams()[:3] != params[:3]:
                                    raise ValueError("WAV chunks incompatibles")
                                frames.append(wav_in.readframes(wav_in.getnframes()))
                        out = io.BytesIO()
                        with wave.open(out, "wb") as wav_out:
                            wav_out.setparams(params)
                            wav_out.writeframes(b"".join(frames))
                        audio_bytes = out.getvalue()
                    except Exception as exc:
                        detalles.append(f"groq wav stitch: {exc}")
                return jsonify({
                    "success": True,
                    "audio_base64": base64.b64encode(audio_bytes).decode("ascii"),
                    "mime": mime,
                    "modelo": groq_model,
                    "formato": groq_format,
                    "recortado": recortado,
                    "adaptado": adaptado,
                    "fuente": "groq",
                    "solo_tts": solo_tts,
                    "chunkIndex": chunk_index,
                    "sin_limite_duracion": es_owner,
                    "maxSeg": max_seg,
                })
        except Exception as exc:
            detalles.append(f"groq: {exc}")
            print(f"Groq voz falló: {exc}")
    else:
        detalles.append("groq: GROQ_API_KEY ausente")

    if gemini_key:
        try:
            modelo = "gemini-2.5-flash-preview-tts"
            voces = {"femenina": "Kore", "masculina": "Charon", "calida": "Aoede", "firme": "Fenrir"}
            prompt_tts = (
                "Lee en voz alta el siguiente texto en español, con naturalidad y claridad. "
                "No añadas comentarios ni explicaciones:\n\n" + texto[:2000]
            )
            resp = http_requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent?key={gemini_key}",
                json={
                    "contents": [{"parts": [{"text": prompt_tts}]}],
                    "generationConfig": {
                        "responseModalities": ["AUDIO"],
                        "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voces.get(voz, "Kore")}}},
                    },
                },
                timeout=timeout_gemini,
            )
            data = resp.json() if resp.content else {}
            if resp.ok:
                for part in data.get("candidates", [{}])[0].get("content", {}).get("parts", []):
                    inline = part.get("inlineData") or part.get("inline_data") or {}
                    if inline.get("data"):
                        return jsonify({
                            "success": True,
                            "audio_base64": inline["data"],
                            "mime": inline.get("mimeType") or inline.get("mime_type") or "audio/wav",
                            "modelo": modelo,
                            "recortado": recortado,
                            "adaptado": adaptado,
                            "fuente": "gemini",
                            "solo_tts": solo_tts,
                            "chunkIndex": chunk_index,
                            "sin_limite_duracion": es_owner,
                            "maxSeg": max_seg,
                        })
                detalles.append("gemini: sin audio en respuesta")
            else:
                detalles.append(f"gemini HTTP {resp.status_code}: {str(data)[:220]}")
        except Exception as exc:
            detalles.append(f"gemini: {exc}")
            print(f"Gemini voz falló: {exc}")
    else:
        detalles.append("gemini: GEMINI_API_KEY ausente")

    return jsonify({
        "error": "No se pudo generar la voz. Revisa el detalle del proveedor o intenta de nuevo.",
        "detalle_proveedor": " · ".join(str(d)[:360] for d in detalles)[:1200],
        "solo_tts": solo_tts,
        "chunkIndex": chunk_index,
    }), 502


@app.route('/estudio/clip', methods=['POST', 'OPTIONS'])
def estudio_generar_clip():
    if request.method == 'OPTIONS':
        return '', 200
    import base64
    import requests as http_requests
    from urllib.parse import quote
    body = request.get_json(silent=True) or {}
    prompt = str(body.get("prompt") or "").strip()
    if not prompt:
        return jsonify({"error": "Describe el clip que quieres generar."}), 400
    duracion = int(body.get("duracionSeg") or body.get("duracion") or 8)
    duracion = max(5, min(12, duracion))
    prompt_en = (
        f"SFW fully clothed. MUST INCLUDE: {prompt}. Photorealistic cinematic 16:9 film plate of the EXACT user scene. "
        "OBEY THIS SCENE EXACTLY. If volcano/eruption/lightning: show ash, lava, lightning and drama — "
        "FORBIDDEN peaceful lake postcard or flowers meadow. "
        "FORBIDDEN: nude, naked, NSFW, solo beauty portrait when a car/store was asked. "
        f"Scene: {prompt}. Sharp details, no text, no watermark, no logo"
    )
    negativo = quote(
        "peaceful lake, calm postcard, tourist flowers meadow, watermark, text, logo, pollinations, nude, naked, nsfw, topless"
    )
    url = (
        f"https://image.pollinations.ai/prompt/{quote(prompt_en[:780])}"
        f"?width=1280&height=720&nologo=true&private=true&nofeed=true&enhance=false&model=flux"
        f"&seed={abs(hash('clip:' + prompt)) % 900000}&negative={negativo}&referrer=video_diamante"
    )
    try:
        img = http_requests.get(url, timeout=90)
        if img.ok and img.content:
            return jsonify({
                "success": True,
                "tipo": "cinematico",
                "imagen_base64": base64.b64encode(img.content).decode("ascii"),
                "mime": img.headers.get("Content-Type", "image/jpeg"),
                "duracionSeg": duracion,
                "movimiento": True,
                "fuente": "pollinations-cinematico",
                "marca_agua_pollinations": True,
                "prompt_en": prompt_en[:400],
                "aviso": f"Clip de {duracion} s (placa + Ken Burns): no es Imagen IA; el navegador graba el movimiento.",
            })
    except Exception as exc:
        return jsonify({"error": f"Error generando clip: {exc}"}), 502
    return jsonify({"error": "No se pudo generar el clip."}), 502


@app.route('/renderizar/sesion', methods=['POST', 'OPTIONS'])
def crear_sesion_render():
    if request.method == 'OPTIONS':
        return '', 200
    import uuid
    _limpiar_sesiones_render()
    sid = uuid.uuid4().hex[:16]
    carpeta = os.path.join(UPLOAD_FOLDER, f"sesion_{sid}")
    os.makedirs(carpeta, exist_ok=True)
    RENDER_SESIONES[sid] = {"created": time.time(), "dir": carpeta, "files": {}}
    return jsonify({"success": True, "upload_id": sid})


@app.route('/renderizar/subir', methods=['POST', 'OPTIONS'])
def subir_archivo_render():
    if request.method == 'OPTIONS':
        return '', 200
    sid = str(request.form.get("upload_id", "")).strip()
    campo = str(request.form.get("campo", "")).strip()
    if not sid or sid not in RENDER_SESIONES:
        return jsonify({"error": "Sesión de subida inválida o expirada."}), 400
    if not re.match(r"^[a-zA-Z0-9_]+$", campo):
        return jsonify({"error": "Nombre de campo inválido."}), 400
    archivo = request.files.get("archivo")
    if not archivo or not archivo.filename:
        return jsonify({"error": "No se recibió archivo."}), 400

    sesion = RENDER_SESIONES[sid]
    ext = os.path.splitext(archivo.filename)[1].lower() or ".bin"
    ruta = os.path.join(sesion["dir"], f"{campo}{ext}")
    archivo.save(ruta)
    sesion["files"][campo] = ruta
    return jsonify({
        "success": True,
        "campo": campo,
        "bytes": os.path.getsize(ruta),
    })


@app.route('/renderizar/iniciar', methods=['POST', 'OPTIONS'])
def iniciar_render_sesion():
    if request.method == 'OPTIONS':
        return '', 200
    body = request.get_json(silent=True) or {}
    sid = str(body.get("upload_id", "")).strip()
    if not sid or sid not in RENDER_SESIONES:
        return jsonify({"error": "Sesión inválida o expirada."}), 400
    try:
        sesion = RENDER_SESIONES.get(sid)
        config_data = _construir_config_desde_json(body)
        audio_path = _asignar_archivos_a_config(config_data, sesion["files"])
        if not audio_path or not os.path.exists(audio_path):
            return jsonify({"error": "Falta el archivo de audio en la sesión."}), 400
        rechazo, codigo_rechazo = _preparar_config_con_plan(config_data, audio_path)
        if rechazo:
            return jsonify(rechazo), codigo_rechazo
        RENDER_SESIONES.pop(sid, None)
        payload, code = _iniciar_render_core(config_data, audio_path)
        return jsonify(payload), code
    except Exception as exc:
        return jsonify({"error": "No se pudo iniciar el renderizado", "detalle": str(exc)}), 500


@app.route('/renderizar', methods=['POST', 'OPTIONS'])
def renderizar():
    if request.method == 'OPTIONS':
        return '', 200

    try:
        audio_file = request.files.get('audio')
        audio_path = os.path.join(UPLOAD_FOLDER, "audio_temp.mp3")
        if audio_file:
            audio_file.save(audio_path)
        else:
            audio_path = ""

        config_data = _construir_config_desde_form(request.form)
        if not config_data.get("nombre_pista") and audio_file and audio_file.filename:
            config_data["nombre_pista"] = os.path.splitext(os.path.basename(audio_file.filename))[0]

        def guardar_archivo(file_storage, prefijo, extension_default):
            nombre_orig = file_storage.filename or prefijo
            extension = os.path.splitext(nombre_orig)[1].lower() or extension_default
            ruta = os.path.join(UPLOAD_FOLDER, f"{prefijo}{extension}")
            file_storage.save(ruta)
            return ruta

        portada_file = request.files.get('portada_file')
        if portada_file and portada_file.filename:
            config_data["ruta_portada"] = guardar_archivo(portada_file, "portada_temp", ".jpg")

        cierre_file = request.files.get('cierre_file')
        if cierre_file and cierre_file.filename:
            config_data["ruta_cierre"] = guardar_archivo(cierre_file, "cierre_temp", ".jpg")

        files_map = {}
        if audio_path:
            files_map["audio"] = audio_path

        for key in request.files:
            if key.startswith("imagen_") or key.startswith("video_"):
                try:
                    indice = int(key.split("_")[1])
                    media_file = request.files[key]
                    nombre_orig = media_file.filename or f"media_{indice}.jpg"
                    extension = os.path.splitext(nombre_orig)[1].lower() or ".jpg"
                    if extension in (".mp4", ".mov", ".webm", ".avi"):
                        media_path = os.path.join(UPLOAD_FOLDER, f"video_{indice}_temp{extension}")
                    else:
                        if extension not in (".jpg", ".jpeg", ".png", ".webp", ".bmp"):
                            extension = ".jpg"
                        media_path = os.path.join(UPLOAD_FOLDER, f"img_{indice}_temp{extension}")
                    media_file.save(media_path)
                    files_map[key] = media_path
                except Exception as error_media:
                    print(f"Aviso procesando media {key}: {error_media}")

        _asignar_archivos_a_config(config_data, files_map, audio_path)
        payload, code = _iniciar_render_core(config_data, audio_path)
        return jsonify(payload), code

    except Exception as e:
        return jsonify({"error": "No se pudo iniciar el renderizado", "detalle": str(e)}), 500

@app.route('/health', methods=['GET', 'OPTIONS'])
def health_check():
    if request.method == 'OPTIONS':
        return '', 200
    return jsonify({"status": "ok", "servicio": "ecosistemacmsviam"})


@app.route('/health/detalle', methods=['GET', 'OPTIONS'])
def health_check_detalle():
    if request.method == 'OPTIONS':
        return '', 200
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        try:
            import imageio_ffmpeg
            ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
        except Exception:
            ffmpeg = None
    return jsonify({
        "status": "ok" if ffmpeg else "degraded",
        "ffmpeg": ffmpeg or "no disponible",
    })

@app.route('/status', methods=['GET'])
def obtener_status():
    global ESTADO_RENDER
    return jsonify(ESTADO_RENDER)

@app.route('/descargar', methods=['GET'])
def descargar_video():
    global ESTADO_RENDER
    video_final_path = "/tmp/video_viam_output.mp4"
    if os.path.exists(video_final_path) and os.path.getsize(video_final_path) > 1000:
        response = send_file(video_final_path, as_attachment=True)
        ESTADO_RENDER = {"status": "libre", "detalle": "Esperando proyecto..."}
        return response
    return jsonify({"error": "El archivo de video no está listo o no existe."}), 404

if __name__ == '__main__':
    puerto = int(os.environ.get("PORT", 5000))
    app.run(host='0.0.0.0', port=puerto, debug=False)
