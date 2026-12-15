// Racha en peligro y recordatorio diario. Lógica pura: la usan Inicio, Ajustes y (copiada en
// public/recordatorio-sw.js, con una prueba que verifica que coinciden) el service worker.
import { fechaLocal, HORA_CORTE } from './fechas'
import { calcularRacha } from './racha'

export type EstadoRacha =
  | { tipo: 'a-salvo'; dias: number }
  | { tipo: 'sin-racha' }
  | { tipo: 'en-peligro'; dias: number; /** Si hoy falta, la racha sigue gracias al día de gracia de la semana. */ gracia: boolean }

export function estadoRacha(fechasMeta: string[], hoy: string): EstadoRacha {
  const r = calcularRacha(fechasMeta, hoy)
  if (r.hoyCumplido) return { tipo: 'a-salvo', dias: r.dias }
  if (r.dias === 0) return { tipo: 'sin-racha' }
  return { tipo: 'en-peligro', dias: r.dias, gracia: r.graciaDisponibleEstaSemana }
}

/** Cuánto falta para que cambie el día (a las 4 de la mañana). */
export function msHastaFinDelDia(ahora: Date): number {
  const fin = new Date(ahora)
  fin.setHours(HORA_CORTE, 0, 0, 0)
  if (fin <= ahora) fin.setDate(fin.getDate() + 1)
  return fin.getTime() - ahora.getTime()
}

/** "5 h 20 min", "40 min". */
export function textoRestante(ms: number): string {
  const min = Math.max(1, Math.floor(ms / 60000))
  const h = Math.floor(min / 60)
  return h ? `${h} h ${min % 60} min` : `${min} min`
}

export interface ConfigRecordatorio {
  activo: boolean
  /** Minutos desde la medianoche, ej. 20:00 = 1200. */
  hora: number
  /** Fecha (AAAA-MM-DD) del último aviso, para no repetirlo el mismo día. */
  ultimoAviso?: string
}

/** Avisar: activo, ya es la hora, hoy no se cumplió ninguna meta y hoy todavía no se avisó. */
export function debeRecordar(c: ConfigRecordatorio, fechasMeta: string[], ahora: Date): boolean {
  if (!c.activo) return false
  const hoy = fechaLocal(ahora)
  if (fechasMeta.includes(hoy) || c.ultimoAviso === hoy) return false
  const h = ahora.getHours()
  // de medianoche a las 4 sigue siendo el día anterior: ya pasó cualquier hora elegida
  if (h < HORA_CORTE) return true
  return h * 60 + ahora.getMinutes() >= c.hora
}

export function textoRecordatorio(dias: number): { titulo: string; cuerpo: string } {
  if (dias > 0)
    return {
      titulo: `🔥 Tu racha de ${dias} ${dias === 1 ? 'día' : 'días'} está en peligro`,
      cuerpo: 'Hacé una sesión y cumplí la meta hoy para no perderla. Con 5 minutos alcanza.',
    }
  return { titulo: '🎹 Hoy toca piano', cuerpo: 'Una sesión de 5 minutos alcanza para empezar una racha.' }
}

export function textoHora(min: number): string {
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`
}

/** Evento de calendario que se repite todos los días a esa hora, con alarma. Sirve en cualquier teléfono. */
export function icsRecordatorio(hora: number, url: string, ahora: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  const inicio = new Date(ahora)
  inicio.setHours(Math.floor(hora / 60), hora % 60, 0, 0)
  if (inicio <= ahora) inicio.setDate(inicio.getDate() + 1)
  const local = `${inicio.getFullYear()}${p(inicio.getMonth() + 1)}${p(inicio.getDate())}T${p(inicio.getHours())}${p(inicio.getMinutes())}00`
  const sello = ahora.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Piano Trainer//ES',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:recordatorio-diario@piano-trainer',
    `DTSTAMP:${sello}`,
    `DTSTART:${local}`,
    'DURATION:PT10M',
    'RRULE:FREQ=DAILY',
    'SUMMARY:🎹 Practicar piano',
    `DESCRIPTION:Una sesión corta para no perder la racha.\\n${url}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:PT0M',
    'DESCRIPTION:Practicar piano',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
