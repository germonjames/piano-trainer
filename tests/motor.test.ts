import { describe, expect, it } from 'vitest'
import { Ejercicio, evaluarMeta, rngSemilla } from '../src/core/motor'
import { claseDe } from '../src/core/teoria'
import type { Paso } from '../src/core/tipos'

const base = (p: Partial<Paso>): Paso => ({ id: 'p', tipo: 'tocar-tecla', consigna: '', objetivos: ['C'], rondas: 3, ...p })
const opc = { rng: rngSemilla(1), blancas: 8, pistas: { C: 'Mirá los grupos de 2 negras.', '*': 'genérica' } }

function teclaDe(e: Ejercicio, clase: string) {
  return e.rondaActual.ventana.find((m) => claseDe(m) === clase)!
}

describe('motor de ejercicios', () => {
  it('acierta, avanza y termina', () => {
    const e = new Ejercicio(base({}), opc)
    e.iniciarRonda(0)
    expect(e.tocar(teclaDe(e, 'C'), 1500).tipo).toBe('acierto')
    expect(e.numeroRonda).toBe(2)
    e.tocar(teclaDe(e, 'C'), 3000)
    const ult = e.tocar(teclaDe(e, 'C'), 4000)
    expect(ult.terminado).toBe(true)
    const r = e.resultado()
    expect(r.aciertos).toBe(3)
    expect(r.tiemposMs).toEqual([1500, 1500, 1000])
    expect(r.duracionMs).toBe(4000)
  })
  it('el error da pista sin revelar y no avanza', () => {
    const e = new Ejercicio(base({}), opc)
    e.iniciarRonda(0)
    const ev = e.tocar(teclaDe(e, 'D'), 500)
    expect(ev.tipo).toBe('error')
    expect(ev.pista).toBe('Mirá los grupos de 2 negras.')
    expect(ev.pista).not.toMatch(/Do|C\b/)
    expect(e.numeroRonda).toBe(1)
    e.tocar(teclaDe(e, 'C'), 2000)
    const r = e.resultado()
    expect(r.errores).toBe(1)
    expect(r.erroresDetalle).toEqual([{ pedido: 'C', tocado: 'D' }])
    expect(r.porClase[0]).toEqual({ clase: 'C', tiempoMs: 2000, conError: true, conAyuda: false })
  })
  it('la ventana cambia entre rondas y siempre contiene el objetivo', () => {
    const e = new Ejercicio(base({ rondas: 20, objetivos: ['C', 'F', 'G'] }), { ...opc, rng: rngSemilla(7) })
    e.iniciarRonda(0)
    let prev = -1
    for (let i = 0; i < 20; i++) {
      const r = e.rondaActual
      expect(r.ventana[0]).not.toBe(prev)
      prev = r.ventana[0]
      expect(r.ventana.some((m) => claseDe(m) === r.clase)).toBe(true)
      e.tocar(teclaDe(e, r.clase), i * 1000)
    }
    expect(e.terminado).toBe(true)
  })
  it('no repite el mismo objetivo dos rondas seguidas', () => {
    const e = new Ejercicio(base({ rondas: 30, objetivos: ['C', 'F'] }), { ...opc, rng: rngSemilla(3) })
    let prev = ''
    for (let i = 0; i < 30; i++) {
      expect(e.rondaActual.clase).not.toBe(prev)
      prev = e.rondaActual.clase
      e.tocar(teclaDe(e, prev), i)
    }
  })
  it('encontrar-notas pide todas las teclas de esa nota', () => {
    const e = new Ejercicio(base({ tipo: 'encontrar-notas', rondas: 1, rango: ['C4', 'C5'] }), opc)
    expect(e.rondaActual.pendientes).toEqual([60, 72])
    expect(e.tocar(60, 100).tipo).toBe('parcial')
    expect(e.tocar(60, 200).tipo).toBe('repetida')
    expect(e.tocar(72, 300).tipo).toBe('acierto')
    expect(e.terminado).toBe(true)
  })
  it('objetivo de grupo: cualquier negra del grupo de 2 vale', () => {
    const e = new Ejercicio(base({ objetivos: ['C#', 'D#'], textoObjetivo: 'una negra del grupo de 2', rondas: 2 }), opc)
    expect(e.tocar(teclaDe(e, 'D#'), 100).tipo).toBe('acierto')
    expect(e.tocar(teclaDe(e, 'F#'), 200).tipo).toBe('error')
  })
  it('la mezcla suma lo aprendido', () => {
    const e = new Ejercicio(base({ tipo: 'mezcla', objetivos: ['F'], incluirAprendido: true }), { ...opc, aprendido: ['C', 'F'] })
    expect(e.pool.sort()).toEqual(['C', 'F'])
  })
  it('evalúa la meta por promedio y errores', () => {
    const r = { pasoId: 'p', aciertos: 3, errores: 1, tiemposMs: [2000, 3000, 4000], erroresDetalle: [], duracionMs: 9000, porClase: [] }
    expect(evaluarMeta({ paso: 'p', maxPromedioS: 3, maxErrores: 2 }, r)).toMatchObject({ cumplida: true, promedioS: 3 })
    expect(evaluarMeta({ paso: 'p', maxPromedioS: 2.5, maxErrores: 0 }, r)).toMatchObject({ cumplida: false, motivos: ['tiempo', 'errores'] })
  })
})

describe('girar el teléfono', () => {
  it('cambia la cantidad de teclas sin cambiar la nota pedida ni la ronda', () => {
    const e = new Ejercicio(base({ objetivos: ['C', 'F', 'G'], rondas: 5 }), { ...opc, rng: rngSemilla(9) })
    const clase = e.rondaActual.clase
    e.cambiarBlancas(15)
    expect(e.rondaActual.ventana.filter((m) => ![1, 3, 6, 8, 10].includes(m % 12))).toHaveLength(15)
    expect(e.rondaActual.clase).toBe(clase)
    expect(e.numeroRonda).toBe(1)
    e.tocar(teclaDe(e, clase), 1000)
    expect(e.rondaActual.ventana.filter((m) => ![1, 3, 6, 8, 10].includes(m % 12))).toHaveLength(15)
  })
})

describe('intervalos', () => {
  const semitono = base({ objetivos: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], intervalos: [{ nombre: 'Un semitono arriba', semitonos: 1 }], rondas: 20 })
  it('marca una tecla de partida y solo acepta la tecla exacta', () => {
    const e = new Ejercicio(semitono, { ...opc, rng: rngSemilla(3) })
    for (let k = 0; k < 20; k++) {
      const r = e.rondaActual
      expect(r.referencia).toBeDefined()
      expect(r.intervalo).toBe('Un semitono arriba')
      expect(r.exacta).toEqual([r.referencia! + 1])
      expect(r.ventana).toContain(r.referencia! + 1)
      const otraOctava = r.ventana.find((m) => claseDe(m) === r.clase && m !== r.exacta![0])
      if (otraOctava !== undefined) expect(e.tocar(otraOctava, k * 1000).tipo).toBe('error')
      expect(e.tocar(r.exacta![0], k * 1000 + 500).tipo).toBe('acierto')
    }
  })
  it('por grados cuenta blancas: una tercera arriba de Mi es Sol', () => {
    const p = base({ objetivos: ['E'], intervalos: [{ nombre: 'Una tercera arriba', grados: 2 }] })
    const e = new Ejercicio(p, opc)
    const r = e.rondaActual
    expect(claseDe(r.referencia!)).toBe('E')
    expect(r.exacta).toEqual([r.referencia! + 3])
    expect(r.clase).toBe('G')
  })
  it('hacia abajo y con la cuarta y la quinta', () => {
    const e = new Ejercicio(base({ objetivos: ['G'], intervalos: [{ nombre: 'Una segunda abajo', grados: -1 }] }), opc)
    expect(e.rondaActual.exacta).toEqual([e.rondaActual.referencia! - 2])
    const q = new Ejercicio(base({ objetivos: ['C'], intervalos: [{ nombre: 'Una quinta arriba', grados: 4 }] }), opc)
    expect(q.rondaActual.exacta).toEqual([q.rondaActual.referencia! + 7])
  })
  it('no suma ítems de repaso de notas', () => {
    const e = new Ejercicio(semitono, opc)
    e.tocar(e.rondaActual.exacta![0], 1000)
    expect(e.resultado().porClase).toEqual([])
  })
  it('la pista del paso va antes que la general', () => {
    const e = new Ejercicio({ ...semitono, pistas: { '*': 'Contá cada tecla.' } }, opc)
    const r = e.rondaActual
    const mal = r.ventana.find((m) => m !== r.exacta![0])!
    expect(e.tocar(mal, 100).pista).toBe('Contá cada tecla.')
  })
})

describe('leer en el pentagrama', () => {
  const p = base({ tipo: 'leer-pentagrama', objetivos: ['C', 'D', 'E', 'F', 'G'], pentagrama: { sol: ['C4', 'D4', 'E4', 'F4', 'G4'] }, rondas: 12 })
  it('cada ronda muestra una nota escrita y acepta su nombre en cualquier octava', () => {
    const e = new Ejercicio(p, opc)
    let antes = -1
    for (let k = 0; k < 12; k++) {
      const r = e.rondaActual
      expect(r.nota!.clave).toBe('sol')
      expect(r.nota!.midi).not.toBe(antes)
      antes = r.nota!.midi
      expect(r.clase).toBe(claseDe(r.nota!.midi))
      expect(e.tocar(teclaDe(e, r.clase), k * 1000).tipo).toBe('acierto')
    }
  })
  it('mezcla las dos claves', () => {
    const e = new Ejercicio(base({ tipo: 'mezcla', objetivos: ['C', 'G'], pentagrama: { sol: ['G4'], fa: ['C3'] }, rondas: 20 }), { ...opc, rng: rngSemilla(9) })
    const claves = new Set<string>()
    while (!e.terminado) {
      claves.add(e.rondaActual.nota!.clave)
      e.tocar(teclaDe(e, e.rondaActual.clase), 0)
    }
    expect(claves).toEqual(new Set(['sol', 'fa']))
  })
  it('al girar el teléfono se mantiene la misma nota escrita', () => {
    const e = new Ejercicio(p, opc)
    const n = e.rondaActual.nota
    e.cambiarBlancas(15)
    expect(e.rondaActual.nota).toEqual(n)
  })
})

describe('sostenidos y bemoles', () => {
  it('con bemoles, la ronda pide el nombre en bemol', () => {
    const e = new Ejercicio(base({ objetivos: ['C#'], alteraciones: 'bemoles' }), opc)
    expect(e.rondaActual.bemol).toBe(true)
  })
  it('con ambos, alterna entre sostenido y bemol', () => {
    const e = new Ejercicio(base({ objetivos: ['C#', 'F#'], alteraciones: 'ambos', rondas: 20 }), { ...opc, rng: rngSemilla(4) })
    const vistos = new Set<boolean>()
    while (!e.terminado) {
      vistos.add(!!e.rondaActual.bemol)
      e.tocar(teclaDe(e, e.rondaActual.clase), 0)
    }
    expect(vistos).toEqual(new Set([true, false]))
  })
})

describe('ayuda', () => {
  it('cuenta las rondas en que se pidió ayuda, una vez por ronda', () => {
    const e = new Ejercicio(base({ rondas: 3 }), opc)
    e.pedirAyuda()
    e.pedirAyuda()
    e.tocar(teclaDe(e, 'C'), 1000)
    e.tocar(teclaDe(e, 'C'), 2000)
    e.pedirAyuda()
    e.tocar(teclaDe(e, 'C'), 3000)
    const r = e.resultado()
    expect(r.ayudas).toBe(2)
    expect(r.porClase.map((x) => x.conAyuda)).toEqual([true, false, true])
  })
})
