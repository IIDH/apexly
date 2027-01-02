// Si un archivo de la app no carga (pasa cuando la copia guardada quedó a medias
// entre dos versiones), la pantalla quedaría en blanco. Aquí se borra esa copia
// y se recarga una vez. Va aparte y sin compilar para funcionar aunque falle el
// resto. No toca localStorage: la sesión y lo pendiente de subir se conservan.
(function () {
  var KEY = 'apexly:recover'
  var working = false

  function message(text) {
    var root = document.getElementById('root')
    if (!root || root.childElementCount) return
    var box = document.createElement('div')
    box.style.cssText = 'min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;text-align:center;background:#0a0a0c;color:#f5f5f5;font:16px/1.5 system-ui,sans-serif'
    var p = document.createElement('p')
    p.textContent = text
    var b = document.createElement('button')
    b.textContent = 'Reintentar'
    b.style.cssText = 'padding:12px 22px;border:0;border-radius:12px;background:#ff5e1a;color:#fff;font:700 16px system-ui,sans-serif;cursor:pointer'
    b.onclick = function () {
      try { sessionStorage.removeItem(KEY) } catch (e) { /* sin almacenamiento */ }
      location.reload()
    }
    box.append(p, b)
    root.replaceChildren(box)
  }

  async function recover() {
    if (working) return
    working = true
    try {
      // Sin conexión no se borra nada: la copia guardada es lo único que hay
      var res = await fetch('/version.json', { cache: 'no-store' })
      if (!res.ok) throw new Error('sin respuesta')
    } catch (e) {
      return message('No se pudo abrir Apexly. Revisa tu conexión.')
    }
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY)) < 60000) return message('Apexly no pudo cargar. Espera un momento e intenta de nuevo.')
      sessionStorage.setItem(KEY, String(Date.now()))
    } catch (e) {
      return message('Apexly no pudo cargar. Intenta de nuevo.') // sin esta marca podría recargar sin fin
    }
    try {
      var regs = navigator.serviceWorker ? await navigator.serviceWorker.getRegistrations() : []
      await Promise.all(regs.map(function (r) { return r.unregister() }))
      var keys = window.caches ? await caches.keys() : []
      await Promise.all(keys.map(function (k) { return caches.delete(k) }))
    } catch (e) { /* se recarga igual */ }
    location.reload()
  }

  // Los errores de carga no suben por la página: se escuchan en la captura
  window.addEventListener('error', function (e) {
    var t = e.target
    var url = t && (t.tagName === 'SCRIPT' ? t.src : t.tagName === 'LINK' && /stylesheet|modulepreload/.test(t.rel) ? t.href : '')
    if (url && url.indexOf(location.origin + '/assets/') === 0) recover()
  }, true)
})()
