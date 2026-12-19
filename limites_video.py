"""Límites de plan para el video armado de Video Diamante."""

LIMITES_VIDEO = {
    "free": {"minSeg": 5, "maxSeg": 8, "maxImg": 3, "maxVid": 1, "etiqueta": "Gratuito"},
    "premium": {"minSeg": 5, "maxSeg": 3600, "maxImg": 30, "maxVid": 99, "etiqueta": "Premium"},
    "propietario": {"minSeg": 5, "maxSeg": 86400, "maxImg": 9999, "maxVid": 9999, "etiqueta": "Propietario"},
}

HOLGURA_MIN_SEG = 0.2
HOLGURA_MAX_SEG = 0.35


def normalizar_plan(plan):
    valor = str(plan or "").strip().lower()
    if valor in ("propietario", "owner", "permanente"):
        return "propietario"
    if valor in ("premium",):
        return "premium"
    return "free"


def limites_video_para(plan):
    return LIMITES_VIDEO[normalizar_plan(plan)]


def contar_escenas(linea_tiempo):
    imagenes = 0
    videos = 0
    for item in linea_tiempo or []:
        if not isinstance(item, dict):
            continue
        if item.get("tipo") == "video":
            videos += 1
        else:
            imagenes += 1
    return imagenes, videos


def validar_duracion_plan(duracion_seg, plan):
    lim = limites_video_para(plan)
    try:
        dur = float(duracion_seg)
    except (TypeError, ValueError):
        return False, "No se pudo medir la duración del audio."
    if dur <= 0:
        return False, "No se pudo medir la duración del audio."
    if dur + HOLGURA_MIN_SEG < lim["minSeg"]:
        return False, f"El audio dura {dur:.1f} s. El mínimo de Video Diamante es {lim['minSeg']} s."
    if dur - HOLGURA_MAX_SEG > lim["maxSeg"]:
        if normalizar_plan(plan) == "free":
            return False, (
                f"El plan gratuito arma un video de {lim['minSeg']} a {lim['maxSeg']} s "
                "de alta calidad. Premium desbloquea videos de hasta 1 hora."
            )
        return False, f"El audio supera el máximo de {lim['etiqueta']} ({lim['maxSeg']} s)."
    return True, ""


def validar_escenas_plan(linea_tiempo, plan):
    lim = limites_video_para(plan)
    imagenes, videos = contar_escenas(linea_tiempo)
    if imagenes > lim["maxImg"]:
        return False, (
            f"Máximo {lim['maxImg']} imágenes en plan {lim['etiqueta']}. "
            f"Premium sube a {LIMITES_VIDEO['premium']['maxImg']}."
        )
    if videos > lim["maxVid"]:
        extra = "" if lim["maxVid"] == 1 else "s"
        return False, (
            f"Máximo {lim['maxVid']} video{extra} en plan {lim['etiqueta']}. "
            "Premium permite escenas múltiples con más clips."
        )
    return True, ""


def aplicar_plan_a_config(config, plan):
    plan_norm = normalizar_plan(plan)
    config["plan"] = plan_norm
    config["es_propietario"] = plan_norm == "propietario"
    config["es_premium"] = plan_norm in ("premium", "propietario")
    if plan_norm == "free":
        config["sin_marca_agua"] = False
    return config


def validar_render_plan(config, duracion_seg, plan):
    ok, error = validar_duracion_plan(duracion_seg, plan)
    if not ok:
        return False, error
    return validar_escenas_plan(config.get("linea_tiempo") if isinstance(config, dict) else [], plan)
