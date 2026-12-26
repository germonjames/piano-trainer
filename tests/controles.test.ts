import { describe, expect, it } from 'vitest'
import { accionDe, asignar, describirControl, esApretar, leerAsignaciones, leerControl, moverPerilla, perillaNueva, sirveParaAprender, type EstadoPerilla } from '../src/core/controles'

describe('leer controles MIDI', () => {
  it('control change, programa y notas, con canal de 1 a 16', () => {
    expect(leerControl([0xb0, 22, 127])).toEqual({ tipo: 'cc', canal: 1, numero: 22, valor: 127 })
    expect(leerControl([0xbf, 7, 0])).toEqual({ tipo: 'cc', canal: 16, numero: 7, valor: 0 })
    expect(leerControl([0xc9, 3])).toEqual({ tipo: 'programa', canal: 10, numero: 3, valor: 127 })
    expect(leerControl([0x99, 36, 90])).toEqual({ tipo: 'nota', canal: 10, numero: 36, valor: 90 })
    expect(leerControl([0x89, 36, 40])).toEqual({ tipo: 'nota', canal: 10, numero: 36, valor: 0 })
    expect(leerControl([0xe0, 0, 64])).toBeNull() // pitch bend
    expect(leerControl([0xf8])).toBeNull() // reloj
  })
  it('describe el control en palabras', () => {
    expect(describirControl({ tipo: 'cc', canal: 1, numero: 22 })).toBe('Control 22, canal 1')
    expect(describirControl({ tipo: 'nota', canal: 10, numero: 36 })).toBe('Nota o pad 36, canal 10')
    expect(describirControl({ tipo: 'programa', canal: 1, numero: 0 })).toBe('Programa 1, canal 1')
  })
  it('aprende al apretar, no al soltar', () => {
    expect(sirveParaAprender({ tipo: 'nota', canal: 10, numero: 36, valor: 0 })).toBe(false)
    expect(sirveParaAprender({ tipo: 'nota', canal: 10, numero: 36, valor: 80 })).toBe(true)
    expect(esApretar({ tipo: 'cc', canal: 1, numero: 22, valor: 0 })).toBe(false)
    expect(esApretar({ tipo: 'cc', canal: 1, numero: 22, valor: 127 })).toBe(true)
  })
})

describe('asignaciones', () => {
  it('un control sirve para una sola acción', () => {
    let a = asignar({}, 'aceptar', { tipo: 'cc', canal: 1, numero: 22 })
    a = asignar(a, 'atras', { tipo: 'cc', canal: 1, numero: 23 })
    expect(accionDe(a, { tipo: 'cc', canal: 1, numero: 22 })).toBe('aceptar')
    a = asignar(a, 'reiniciar', { tipo: 'cc', canal: 1, numero: 22 })
    expect(accionDe(a, { tipo: 'cc', canal: 1, numero: 22 })).toBe('reiniciar')
    expect(a.aceptar).toBeUndefined()
    expect(accionDe(a, { tipo: 'cc', canal: 2, numero: 22 })).toBeNull()
  })
  it('se guardan y se leen, descartando basura', () => {
    const a = asignar({}, 'ayuda', { tipo: 'nota', canal: 10, numero: 37 })
    expect(leerAsignaciones(JSON.stringify(a))).toEqual(a)
    expect(leerAsignaciones('{"ayuda":{"tipo":"x","canal":1,"numero":2},"otra":{}}')).toEqual({})
    expect(leerAsignaciones('no es json')).toEqual({})
    expect(leerAsignaciones(null)).toEqual({})
  })
})

describe('perilla para moverse', () => {
  const girar = (valores: number[]) => {
    let e: EstadoPerilla = perillaNueva()
    const movs: number[] = []
    for (const v of valores) {
      const r = moverPerilla(e, v)
      e = r.estado
      movs.push(r.mover)
    }
    return { movs, modo: e.modo }
  }
  it('encoder relativo 64 ± n: cada paso mueve uno', () => {
    expect(girar([65, 65, 65])).toEqual({ movs: [1, 1, 1], modo: 'relativo' })
    expect(girar([63, 63, 65])).toEqual({ movs: [-1, -1, 1], modo: 'relativo' })
  })
  it('encoder relativo en complemento a 2', () => {
    expect(girar([1, 1, 127, 127])).toEqual({ movs: [1, 1, -1, -1], modo: 'relativo' })
  })
  it('perilla absoluta: se mueve uno cada 4 valores, para los dos lados', () => {
    const r = girar([20, 21, 22, 23, 24, 25, 26, 27, 28])
    expect(r.modo).toBe('absoluto')
    expect(r.movs.reduce((a, b) => a + b, 0)).toBe(2)
    expect(girar([90, 85, 80]).movs.reduce((a, b) => a + b, 0)).toBe(-2)
  })
})
