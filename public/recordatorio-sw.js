/* Recordatorio diario de la racha. Lo carga el service worker de la app (workbox importScripts).
   Sin servidor ni claves: usa Periodic Background Sync (Chrome con la app instalada) y lee lo que la app
   guardó en IndexedDB ('piano-trainer' > 'estado' > 'recordatorio'). La lógica copia src/core/racha.ts y
   src/core/recordatorio.ts; tests/recordatorio.test.ts verifica que den lo mismo. */
;(function (alcance) {
  var HORA_CORTE = 4
  var p = function (n) {
    return String(n).padStart(2, '0')
  }
  function fechaLocal(d) {
    var x = new Date(d.getTime() - HORA_CORTE * 3600000)
    return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate())
  }
  function aUTC(f) {
    var a = f.split('-').map(Number)
    return Date.UTC(a[0], a[1] - 1, a[2])
  }
  function sumarDias(f, n) {
    return new Date(aUTC(f) + n * 86400000).toISOString().slice(0, 10)
  }
  function inicioSemana(f) {
    var dow = new Date(aUTC(f)).getUTCDay()
    return sumarDias(f, -((dow + 6) % 7))
  }
  /** Días de racha (como calcularRacha) */
  function diasRacha(fechas, hoy) {
    var set = new Set(fechas.filter(function (f) { return f <= hoy }))
    var primera = Array.from(set).sort()[0]
    var semanas = new Set()
    var dias = 0
    var f = set.has(hoy) ? hoy : sumarDias(hoy, -1)
    while (primera && f >= primera) {
      if (set.has(f)) dias++
      else {
        var sem = inicioSemana(f)
        if (semanas.has(sem)) break
        semanas.add(sem)
      }
      f = sumarDias(f, -1)
    }
    return dias
  }
  function debeRecordar(c, fechas, ahora) {
    if (!c.activo) return false
    var hoy = fechaLocal(ahora)
    if (fechas.indexOf(hoy) >= 0 || c.ultimoAviso === hoy) return false
    var h = ahora.getHours()
    if (h < HORA_CORTE) return true
    return h * 60 + ahora.getMinutes() >= c.hora
  }
  function textoRecordatorio(dias) {
    if (dias > 0)
      return {
        titulo: '🔥 Tu racha de ' + dias + ' ' + (dias === 1 ? 'día' : 'días') + ' está en peligro',
        cuerpo: 'Hacé una sesión y cumplí la meta hoy para no perderla. Con 5 minutos alcanza.',
      }
    return { titulo: '🎹 Hoy toca piano', cuerpo: 'Una sesión de 5 minutos alcanza para empezar una racha.' }
  }

  var logica = { fechaLocal: fechaLocal, diasRacha: diasRacha, debeRecordar: debeRecordar, textoRecordatorio: textoRecordatorio }
  alcance.recordatorioPiano = logica

  // ---------- IndexedDB sin librerías ----------
  function conEstado(modo, fn) {
    return new Promise(function (ok, mal) {
      var pedido = indexedDB.open('piano-trainer')
      pedido.onerror = function () { mal(pedido.error) }
      pedido.onsuccess = function () {
        var db = pedido.result
        if (!db.objectStoreNames.contains('estado')) { db.close(); ok(undefined); return }
        var tx = db.transaction('estado', modo)
        var r = fn(tx.objectStore('estado'))
        tx.oncomplete = function () { db.close(); ok(r && r.result) }
        tx.onerror = function () { db.close(); mal(tx.error) }
      }
    })
  }

  function revisar() {
    return conEstado('readonly', function (s) { return s.get('recordatorio') }).then(function (c) {
      if (!c) return
      var ahora = new Date()
      var hoy = fechaLocal(ahora)
      var fechas = c.fechasMeta || []
      var cumplido = fechas.indexOf(hoy) >= 0
      if (alcance.navigator && navigator.setAppBadge) {
        if (cumplido) navigator.clearAppBadge().catch(function () {})
        else if (c.activo && diasRacha(fechas, hoy) > 0) navigator.setAppBadge(1).catch(function () {})
      }
      if (!debeRecordar(c, fechas, ahora)) return
      var t = textoRecordatorio(diasRacha(fechas, hoy))
      return alcance.registration
        .showNotification(t.titulo, { body: t.cuerpo, tag: 'recordatorio', icon: 'icons/icono-192.png', badge: 'icons/icono-192.png', data: { url: alcance.registration.scope } })
        .then(function () {
          c.ultimoAviso = hoy
          return conEstado('readwrite', function (s) { return s.put(c, 'recordatorio') })
        })
    })
  }

  if (typeof alcance.addEventListener === 'function') {
    alcance.addEventListener('periodicsync', function (e) {
      if (e.tag === 'recordatorio') e.waitUntil(revisar())
    })
    alcance.addEventListener('message', function (e) {
      if (e.data && e.data.tipo === 'revisar-recordatorio') e.waitUntil(revisar())
    })
    alcance.addEventListener('notificationclick', function (e) {
      e.notification.close()
      var url = (e.notification.data && e.notification.data.url) || alcance.registration.scope
      e.waitUntil(
        alcance.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (lista) {
          for (var i = 0; i < lista.length; i++) if ('focus' in lista[i]) return lista[i].focus()
          return alcance.clients.openWindow(url)
        }),
      )
    })
  }
})(self)
