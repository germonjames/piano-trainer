import { describe, expect, it } from 'vitest'
import { elegir, nuevoItem, registrar } from '../src/core/repaso'

const hoy = '2026-12-10'
describe('repaso espaciado', () => {
  it('rápido sube de caja y se aleja', () => {
    const i = registrar(nuevoItem('nota:C', hoy), 'rapida', hoy)
    expect(i.caja).toBe(2)
    expect(i.proximo).toBe('2026-12-11')
  })
  it('lento se queda en la caja', () => {
    const i = registrar({ ...nuevoItem('nota:C', hoy), caja: 3 }, 'lenta', hoy)
    expect(i.caja).toBe(3)
    expect(i.proximo).toBe('2026-12-12')
  })
  it('error vuelve a la caja 1 y se repasa hoy', () => {
    const i = registrar({ ...nuevoItem('nota:C', hoy), caja: 4 }, 'error', hoy)
    expect(i.caja).toBe(1)
    expect(i.proximo).toBe(hoy)
    expect(i.errores).toBe(1)
  })
  it('no pasa de la caja 5', () => {
    const i = registrar({ ...nuevoItem('nota:C', hoy), caja: 5 }, 'rapida', hoy)
    expect(i.caja).toBe(5)
    expect(i.proximo).toBe('2026-12-18')
  })
  it('elige primero los vencidos y de caja baja', () => {
    const items = [
      { ...nuevoItem('nota:A', hoy), caja: 3, proximo: '2026-12-20' },
      { ...nuevoItem('nota:B', hoy), caja: 2, proximo: '2026-12-09' },
      { ...nuevoItem('nota:C', hoy), caja: 1, proximo: hoy },
      { ...nuevoItem('nota:D', hoy), caja: 4, proximo: '2026-12-15' },
    ]
    expect(elegir(items, hoy, 3).map((i) => i.id)).toEqual(['nota:C', 'nota:B', 'nota:A'])
  })
})
