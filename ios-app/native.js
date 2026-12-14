/* Solo se usa dentro de la app de iPhone (no en la versión web).
   Conecta "Exportar copia", "Guardar como imagen" e "Imprimir" con las funciones del iPhone:
   los archivos se abren en el menú Compartir, desde donde puedes guardarlos en Archivos,
   enviarlos por WhatsApp o tocar "Imprimir" (AirPrint). */
(function () {
  var C = window.capacitorExports;
  if (!C || !C.Capacitor || !C.Capacitor.isNativePlatform()) return;
  var Share = C.registerPlugin('Share');
  var Filesystem = C.registerPlugin('Filesystem');

  function toBase64(file) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(',')[1] || ''); };
      r.onerror = rej;
      r.readAsDataURL(file);
    });
  }

  async function nativeShare(data) {
    data = data || {};
    var files = data.files || [];
    try {
      var uris = [];
      for (var i = 0; i < files.length; i++) {
        var f = files[i];
        var name = String(f.name || ('archivo-' + (i + 1))).replace(/[\\/:*?"<>|]/g, '_');
        var w = await Filesystem.writeFile({ path: name, data: await toBase64(f), directory: 'CACHE' });
        uris.push(w.uri);
      }
      var opts = {};
      if (data.title) { opts.title = data.title; opts.dialogTitle = data.title; }
      if (data.text) opts.text = data.text;
      if (data.url) opts.url = data.url;
      if (uris.length) opts.files = uris;
      await Share.share(opts);
    } catch (e) {
      var msg = String((e && (e.message || e.errorMessage)) || e);
      if (/cancel/i.test(msg)) { var err = new Error('Cancelado'); err.name = 'AbortError'; throw err; }
      throw e;
    }
  }

  Object.defineProperty(navigator, 'share', { value: nativeShare, configurable: true, writable: true });
  Object.defineProperty(navigator, 'canShare', { value: function () { return true; }, configurable: true, writable: true });

  // "Imprimir etiquetas": dentro de la app se generan las imágenes de las etiquetas
  // y se abre Compartir, donde está la opción "Imprimir".
  window.print = function () {
    var b = document.getElementById('l-img');
    if (b) b.click();
  };
})();
