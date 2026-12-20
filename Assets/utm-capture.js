/**
 * Captura UTM de la URL de aterrizaje y los conserva entre páginas
 * para atribuir cada checkout de Stripe a la red social de origen.
 */
(function () {
  var KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
  var STORE = 'ecosistema_utm';

  function leerAlmacen() {
    var raw = '';
    try { raw = sessionStorage.getItem(STORE) || ''; } catch (_) {}
    if (!raw) {
      try { raw = localStorage.getItem(STORE) || ''; } catch (_) {}
    }
    if (!raw) return {};
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function guardarAlmacen(data) {
    var raw = JSON.stringify(data || {});
    try { sessionStorage.setItem(STORE, raw); } catch (_) {}
    try { localStorage.setItem(STORE, raw); } catch (_) {}
  }

  function sanitizar(value) {
    return String(value || '').trim().replace(/[^\w.\-+ :/@]/g, '').slice(0, 80);
  }

  function capturar() {
    var actual = leerAlmacen();
    var params;
    try { params = new URLSearchParams(window.location.search || ''); } catch (_) { params = null; }
    var cambio = false;
    if (params) {
      for (var i = 0; i < KEYS.length; i++) {
        var key = KEYS[i];
        var valor = sanitizar(params.get(key));
        if (valor) {
          actual[key] = valor;
          cambio = true;
        }
      }
    }
    if (cambio) guardarAlmacen(actual);
    return actual;
  }

  function obtener() {
    var stored = leerAlmacen();
    var live = capturar();
    var out = {};
    for (var i = 0; i < KEYS.length; i++) {
      var key = KEYS[i];
      if (live[key] || stored[key]) out[key] = live[key] || stored[key];
    }
    return out;
  }

  function adjuntar(payload) {
    var base = payload && typeof payload === 'object' ? payload : {};
    var utm = obtener();
    var next = {};
    for (var k in base) {
      if (Object.prototype.hasOwnProperty.call(base, k)) next[k] = base[k];
    }
    for (var j = 0; j < KEYS.length; j++) {
      var key = KEYS[j];
      if (utm[key]) next[key] = utm[key];
    }
    return next;
  }

  capturar();

  window.EcosistemaUtm = {
    capturar: capturar,
    obtener: obtener,
    adjuntar: adjuntar,
  };
})();
