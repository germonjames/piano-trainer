// Racha en peligro (tarjeta en Inicio) y recordatorio diario (Ajustes, notificaciones y calendario).
// Todo local: sin servidor ni claves. Con la app cerrada avisa el service worker (public/recordatorio-sw.js).
import { useEffect, useState } from 'preact/hooks'
import { fechaLocal } from '../core/fechas'
import { debeRecordar, estadoRacha, icsRecordatorio, msHastaFinDelDia, textoHora, textoRecordatorio, textoRestante } from '../core/recordatorio'
import { calcularRacha } from '../core/racha'
import { guardarRecordatorio, leerRecordatorio } from '../store/db'
import { Llama } from './Iconos'
import { plural } from './textos'

// ---------- configuración (por dispositivo) ----------
const CLAVE = 'piano-recordatorio'
export interface ConfigLocal {
  activo: boolean
  hora: number
}
export function leerConfig(): ConfigLocal {
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE) ?? '')
    if (typeof c.activo === 'boolean' && Number.isInteger(c.hora)) return c
  } catch {
    /* nada guardado */
  }
  return { activo: false, hora: 20 * 60 }
}
function guardarConfigLocal(c: ConfigLocal) {
  localStorage.setItem(CLAVE, JSON.stringify(c))
}

// ---------- capacidades del navegador ----------
type ConSync = ServiceWorkerRegistration & { periodicSync?: { register: (tag: string, o: { minInterval: number }) => Promise<void>; unregister: (tag: string) => Promise<void> } }
type ConBadge = Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }

const hayNotificaciones = () => typeof Notification !== 'undefined'
/** Permiso de notificaciones (algunos navegadores lo informan mejor por la API de permisos). */
async function permisoNotif(): Promise<NotificationPermission> {
  if (!hayNotificaciones()) return 'denied'
  if (Notification.permission === 'granted') return 'granted'
  try {
    if ((await navigator.permissions.query({ name: 'notifications' })).state === 'granted') return 'granted'
  } catch {
    /* sin API de permisos */
  }
  return Notification.permission
}

const registro = async (): Promise<ConSync | null> =>
  'serviceWorker' in navigator ? ((await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 3000))])) as ConSync | null) : null

/** true si el navegador va a despertar la app aunque esté cerrada. */
async function registrarSegundoPlano(activo: boolean): Promise<boolean> {
  const reg = await registro()
  if (!reg?.periodicSync) return false
  try {
    if (!activo) {
      await reg.periodicSync.unregister('recordatorio')
      return false
    }
    const permiso = await navigator.permissions.query({ name: 'periodic-background-sync' as PermissionName })
    if (permiso.state !== 'granted') return false
    await reg.periodicSync.register('recordatorio', { minInterval: 60 * 60 * 1000 })
    return true
  } catch {
    return false
  }
}

async function notificar(titulo: string, cuerpo: string) {
  const reg = await registro()
  const o = { body: cuerpo, tag: 'recordatorio', icon: 'icons/icono-192.png', badge: 'icons/icono-192.png', data: { url: location.href.split('?')[0] } }
  if (reg) await reg.showNotification(titulo, o)
  else new Notification(titulo, o)
}

function insignia(enPeligro: boolean) {
  const n = navigator as ConBadge
  if (enPeligro) void n.setAppBadge?.(1).catch(() => {})
  else void n.clearAppBadge?.().catch(() => {})
}

/**
 * Mantiene al día lo que lee el service worker, la insignia del ícono y, con la app abierta o en
 * segundo plano, revisa cada minuto si toca avisar. Se usa una vez en App.
 */
export function useRecordatorio(fechasMeta: string[] | undefined) {
  useEffect(() => {
    if (!fechasMeta) return
    const c = leerConfig()
    void leerRecordatorio().then((r) => guardarRecordatorio({ ...c, fechasMeta, ultimoAviso: r?.ultimoAviso }))
    const hoy = fechaLocal(new Date())
    insignia(c.activo && estadoRacha(fechasMeta, hoy).tipo === 'en-peligro')

    const revisar = async () => {
      const conf = leerConfig()
      if (!conf.activo || (await permisoNotif()) !== 'granted') return
      // con la app a la vista ya se ve la tarjeta de racha
      if (document.visibilityState === 'visible') return
      const r = await leerRecordatorio()
      const ahora = new Date()
      if (!debeRecordar({ ...conf, ultimoAviso: r?.ultimoAviso }, fechasMeta, ahora)) return
      const t = textoRecordatorio(calcularRacha(fechasMeta, fechaLocal(ahora)).dias)
      await notificar(t.titulo, t.cuerpo)
      await guardarRecordatorio({ ...conf, fechasMeta, ultimoAviso: fechaLocal(ahora) })
    }
    const id = setInterval(() => void revisar(), 60_000)
    return () => clearInterval(id)
  }, [fechasMeta])
}

// ---------- tarjeta de racha en Inicio ----------
export function RachaEnPeligro({ fechasMeta, hoy }: { fechasMeta: string[]; hoy: string }) {
  const [, tic] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tic((x) => x + 1), 60_000)
    return () => clearInterval(id)
  }, [])
  const e = estadoRacha(fechasMeta, hoy)
  if (e.tipo !== 'en-peligro') return null
  const resta = msHastaFinDelDia(new Date())
  const urgente = resta < 4 * 3600_000
  return (
    <section class={`racha-peligro${urgente ? ' urgente' : ''}`} role="status" aria-label="Racha en peligro">
      <Llama />
      <div>
        <p class="titulo-racha">Tu racha de {plural(e.dias, 'día', 'días')} está en peligro</p>
        <p>
          Quedan <b>{textoRestante(resta)}</b> para practicar hoy.{' '}
          {e.gracia ? 'Si no, usás el día de gracia de esta semana.' : 'Si no, la racha vuelve a 0.'}
        </p>
      </div>
    </section>
  )
}

// ---------- sección de Ajustes ----------
const HORAS = Array.from({ length: 35 }, (_, i) => 6 * 60 + i * 30) // 6:00 a 23:00

export function AjustesRecordatorio() {
  const [c, setC] = useState(leerConfig)
  const [aviso, setAviso] = useState('')
  const [permiso, setPermiso] = useState(hayNotificaciones() ? Notification.permission : 'denied')

  const describir = (enFondo: boolean, conf: ConfigLocal, p: NotificationPermission) => {
    if (!conf.activo) return ''
    if (!hayNotificaciones()) return 'Este navegador no muestra notificaciones. Sumalo al calendario y te avisa el teléfono.'
    if (p !== 'granted') return 'Sin permiso no puedo avisarte. Habilitá las notificaciones para este sitio en la configuración del navegador.'
    return enFondo
      ? `Listo: te aviso cerca de las ${textoHora(conf.hora)} si todavía no practicaste, aunque la app esté cerrada. El momento exacto lo decide el navegador.`
      : `Listo: te aviso a las ${textoHora(conf.hora)} si la app quedó abierta o en segundo plano. Para que avise con la app cerrada, instalala (Chrome) o sumalo al calendario.`
  }

  const aplicar = async (n: ConfigLocal) => {
    setC(n)
    guardarConfigLocal(n)
    const r = await leerRecordatorio()
    await guardarRecordatorio({ ...n, fechasMeta: r?.fechasMeta ?? [], ultimoAviso: r?.ultimoAviso })
    let p = await permisoNotif()
    if (n.activo && p === 'default') p = await Notification.requestPermission()
    setPermiso(p)
    const enFondo = await registrarSegundoPlano(n.activo && p === 'granted')
    setAviso(describir(enFondo, n, p))
  }

  useEffect(() => {
    if (!c.activo) return
    void permisoNotif().then(async (p) => {
      setPermiso(p)
      setAviso(describir(await registrarSegundoPlano(p === 'granted'), c, p))
    })
  }, [])

  const probar = async () => {
    const t = textoRecordatorio(1)
    await notificar(t.titulo, t.cuerpo)
  }

  const calendario = () => {
    const url = location.href.split('?')[0]
    const blob = new Blob([icsRecordatorio(c.hora, url, new Date())], { type: 'text/calendar' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'practicar-piano.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }

  return (
    <div class="tarjeta" style={{ padding: '16px', display: 'grid', gap: '12px' }}>
      <label class="fila" style={{ gap: '10px' }}>
        <input type="checkbox" checked={c.activo} onChange={(e) => void aplicar({ ...c, activo: (e.target as HTMLInputElement).checked })} />
        Avisarme si todavía no practiqué
      </label>
      <label class="fila" style={{ gap: '10px' }}>
        A las
        <select class="texto-progreso" style={{ width: 'auto' }} value={c.hora} onChange={(e) => void aplicar({ ...c, hora: Number((e.target as HTMLSelectElement).value) })}>
          {HORAS.map((h) => (
            <option key={h} value={h}>
              {textoHora(h)}
            </option>
          ))}
        </select>
      </label>
      {aviso && (
        <p role="status" class="suave estado-recordatorio" style={{ fontSize: '15px' }}>
          {aviso}
        </p>
      )}
      <div class="fila" style={{ flexWrap: 'wrap' }}>
        {c.activo && permiso === 'granted' && (
          <button class="boton2" onClick={() => void probar()}>
            Probar aviso
          </button>
        )}
        <button class="boton2" onClick={calendario}>
          Agregar al calendario
        </button>
      </div>
      <p class="suave" style={{ fontSize: '14px' }}>
        El calendario sirve en cualquier teléfono, también en iPhone: crea un evento diario a las {textoHora(c.hora)} con alarma.
      </p>
    </div>
  )
}
