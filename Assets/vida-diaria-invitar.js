(function () {
  // Enlace único: cámbialo aquí cuando Vida Diaria tenga dominio propio
  // (y también en contacneed/src/lib/vida-diaria.ts).
  var VIDA_DIARIA_URL = 'https://copiloto-vida.apps.grok.bot';
  var TITULO = 'ContacNeed Vida Diaria';
  var TEXTO =
    'Te invito a Vida Diaria, la App de ContacNeed para gastos, comida, pendientes y bienestar.';

  function copiar(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(texto);
    }
    return new Promise(function (resolve, reject) {
      var area = document.createElement('textarea');
      area.value = texto;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (e) {
        ok = false;
      }
      document.body.removeChild(area);
      if (ok) resolve();
      else reject(new Error('copy'));
    });
  }

  function montar(host) {
    if (host.getAttribute('data-vida-listo')) return;
    host.setAttribute('data-vida-listo', '1');
    var claro = host.getAttribute('data-variant') === 'claro';
    host.className = 'vida-invitar' + (claro ? ' vida-invitar--claro' : '');

    var boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'vida-invitar__btn';
    boton.textContent = 'Invita a un amigo a Vida Diaria';
    boton.setAttribute('aria-label', 'Invita a un amigo a Vida Diaria, la App de ContacNeed');

    var estado = document.createElement('p');
    estado.className = 'vida-invitar__estado';
    estado.setAttribute('role', 'status');
    estado.setAttribute('aria-live', 'polite');

    var timer = null;
    function avisar(msg) {
      estado.textContent = msg;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        estado.textContent = '';
      }, 2500);
    }

    boton.addEventListener('click', function () {
      if (navigator.share) {
        navigator
          .share({ title: TITULO, text: TEXTO, url: VIDA_DIARIA_URL })
          .catch(function (err) {
            if (err && err.name === 'AbortError') return;
            copiar(TEXTO + ' ' + VIDA_DIARIA_URL).then(
              function () {
                avisar('Enlace copiado');
              },
              function () {
                avisar('No se pudo compartir');
              }
            );
          });
        return;
      }
      copiar(TEXTO + ' ' + VIDA_DIARIA_URL).then(
        function () {
          avisar('Enlace copiado');
        },
        function () {
          avisar('No se pudo copiar el enlace');
        }
      );
    });

    host.appendChild(boton);
    host.appendChild(estado);
  }

  function iniciar() {
    var hosts = document.querySelectorAll('[data-vida-invitar]');
    for (var i = 0; i < hosts.length; i++) montar(hosts[i]);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
