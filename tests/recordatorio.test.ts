import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { fechaLocal, sumarDias } from '../src/core/fechas'
import { calcularRacha } from '../src/core/racha'
import {
  debeRecordar,
  estadoRacha,
  icsRecordatorio,
  msHastaFinDelDia,
  textoHora,
  textoRecordatorio,
  textoRestante,
} from '../src/core/recordatorio'

// 2026-12-14 es lunes
describe('estado de la racha', () => {
  it('a salvo si hoy ya se cumplió la meta', () => {
    expect(estadoRacha(['2026-12-13', '2026-12-14'], '2026-12-14')).toEqual({ tipo: 'a-salvo', dias: 2 })
  })
  it('en peligro si hay racha y hoy falta', () => {
    expect(estadoRacha(['2026-12-12', '2026-12-13'], '2026-12-14')).toEqual({ tipo: 'en-peligro', dias: 2, gracia: true })
  })
  it('sin gracia si esta semana ya se usó', () => {
    // martes 15 se salvó con la gracia; jueves 17 falta
    const f = ['2026-12-13', '2026-12-14', '2026-12-16']
    expect(estadoRacha(f, '2026-12-17')).toEqual({ tipo: 'en-peligro', dias: 3, gracia: false })
  })
  it('sin racha si no hay días', () => {
    expect(estadoRacha([], '2026-12-14')).toEqual({ tipo: 'sin-racha' })
    expect(estadoRacha(['2026-12-01'], '2026-12-14')).toEqual({ tipo: 'sin-racha' })
  })
})

describe('tiempo restante', () => {
  it('cuenta hasta las 4 de la mañana', () => {
    expect(msHastaFinDelDia(new Date(2026, 11, 14, 20, 0))).toBe(8 * 3600_000)
    expect(msHastaFinDelDia(new Date(2026, 11, 15, 2, 30))).toBe(1.5 * 3600_000)
    expect(msHastaFinDelDia(new Date(2026, 11, 15, 4, 0))).toBe(24 * 3600_000)
  })
  it('texto legible', () => {
    expect(textoRestante(8 * 3600_000 + 20 * 60_000)).toBe('8 h 20 min')
    expect(textoRestante(40 * 60_000)).toBe('40 min')
    expect(textoRestante(5_000)).toBe('1 min')
    expect(textoHora(1200)).toBe('20:00')
    expect(textoHora(545)).toBe('9:05')
  })
})

describe('cuándo recordar', () => {
  const c = { activo: true, hora: 20 * 60 }
  it('a la hora elegida, si hoy falta', () => {
    expect(debeRecordar(c, [], new Date(2026, 11, 14, 19, 59))).toBe(false)
    expect(debeRecordar(c, [], new Date(2026, 11, 14, 20, 0))).toBe(true)
    expect(debeRecordar(c, [], new Date(2026, 11, 15, 1, 0))).toBe(true) // sigue siendo el 14
  })
  it('no si está apagado, cumplido o ya avisado', () => {
    const t = new Date(2026, 11, 14, 21, 0)
    expect(debeRecordar({ ...c, activo: false }, [], t)).toBe(false)
    expect(debeRecordar(c, ['2026-12-14'], t)).toBe(false)
    expect(debeRecordar({ ...c, ultimoAviso: '2026-12-14' }, [], t)).toBe(false)
    expect(debeRecordar({ ...c, ultimoAviso: '2026-12-13' }, [], t)).toBe(true)
  })
  it('textos', () => {
    expect(textoRecordatorio(1).titulo).toBe('🔥 Tu racha de 1 día está en peligro')
    expect(textoRecordatorio(7).titulo).toContain('7 días')
    expect(textoRecordatorio(0).titulo).toBe('🎹 Hoy toca piano')
  })
})

describe('calendario .ics', () => {
  it('evento diario con alarma a la hora elegida', () => {
    const ics = icsRecordatorio(20 * 60, 'https://ejemplo.org/app/', new Date(2026, 11, 14, 10, 0))
    expect(ics).toContain('DTSTART:20261214T200000')
    expect(ics).toContain('RRULE:FREQ=DAILY')
    expect(ics).toContain('BEGIN:VALARM')
    expect(ics).toContain('URL:https://ejemplo.org/app/')
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR')
  })
  it('si la hora ya pasó, empieza mañana', () => {
    expect(icsRecordatorio(9 * 60, 'u', new Date(2026, 11, 14, 10, 0))).toContain('DTSTART:20261215T090000')
  })
})

describe('el service worker usa la misma lógica', () => {
  type Logica = {
    fechaLocal: (d: Date) => string
    diasRacha: (f: string[], hoy: string) => number
    debeRecordar: typeof debeRecordar
    textoRecordatorio: typeof textoRecordatorio
  }
  const self: { recordatorioPiano?: Logica } = {}
  runInNewContext(readFileSync('public/recordatorio-sw.js', 'utf8'), { self, Date, Set, Array, String, Number, Math })
  const sw = self.recordatorioPiano!

  it('carga sin errores', () => expect(sw).toBeDefined())

  it('misma racha y mismo aviso en muchos casos', () => {
    let semilla = 7
    const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
    for (let caso = 0; caso < 300; caso++) {
      const hoy = sumarDias('2026-11-01', Math.floor(azar() * 60))
      const fechas = Array.from({ length: 40 }, (_, i) => sumarDias(hoy, -i)).filter(() => azar() < 0.75)
      expect(sw.diasRacha(fechas, hoy)).toBe(calcularRacha(fechas, hoy).dias)
      const ahora = new Date(2026, 10, 1 + Math.floor(azar() * 60), Math.floor(azar() * 24), Math.floor(azar() * 60))
      expect(sw.fechaLocal(ahora)).toBe(fechaLocal(ahora))
      const conf = { activo: azar() < 0.8, hora: Math.floor(azar() * 1440), ultimoAviso: azar() < 0.3 ? fechaLocal(ahora) : undefined }
      expect(sw.debeRecordar(conf, fechas, ahora)).toBe(debeRecordar(conf, fechas, ahora))
    }
    for (const d of [0, 1, 2, 30]) expect(sw.textoRecordatorio(d)).toEqual(textoRecordatorio(d))
  })
})
