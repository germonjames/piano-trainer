import { describe, expect, it } from 'vitest'
import { calcularPuntos } from '../src/core/puntos'

describe('puntos', () => {
  it('perfecto y en tiempo meta: 10 por acierto más 50%', () => {
    expect(calcularPuntos({ aciertos: 10, errores: 0, tiemposMs: Array(10).fill(2000), metaMs: 2000 })).toBe(150)
  })
  it('ir más rápido que la meta no suma más', () => {
    const meta = calcularPuntos({ aciertos: 10, errores: 0, tiemposMs: Array(10).fill(2000), metaMs: 2000 })
    const apurado = calcularPuntos({ aciertos: 10, errores: 0, tiemposMs: Array(10).fill(300), metaMs: 2000 })
    expect(apurado).toBe(meta)
  })
  it('los errores bajan los puntos', () => {
    const sin = calcularPuntos({ aciertos: 10, errores: 0, tiemposMs: Array(10).fill(2000), metaMs: 2000 })
    const con = calcularPuntos({ aciertos: 10, errores: 5, tiemposMs: Array(10).fill(2000), metaMs: 2000 })
    expect(con).toBeLessThan(sin)
    expect(con).toBe(100)
  })
  it('lento baja el bonus pero no los puntos base', () => {
    expect(calcularPuntos({ aciertos: 10, errores: 0, tiemposMs: Array(10).fill(4000), metaMs: 2000 })).toBe(125)
  })
  it('sin aciertos, cero', () => {
    expect(calcularPuntos({ aciertos: 0, errores: 3, tiemposMs: [], metaMs: 2000 })).toBe(0)
  })
})
