import { describe, expect, it, vi } from 'vitest'
import { guardarDesfase, leerDesfase, medirDesfase, tiemposDeDiferencia } from '../src/core/desfase'

describe('ajustar el tiempo', () => {
  const clics = [0, 750, 1500, 2250, 3000, 3750, 4500, 5250]
  it('mide la demora típica con la mediana (un toque raro no la mueve)', () => {
    const toques = [180, 940, 1690, 2420, 3190, 4300, 4700]
    expect(medirDesfase(clics, toques)).toBe(190)
  })
  it('con pocos toques no se puede medir', () => {
    expect(medirDesfase(clics, [180, 940, 1690])).toBeNull()
  })
  it('no pasa de 0,4 s', () => {
    expect(medirDesfase(clics, clics.map((c) => c + 370))).toBe(370)
    expect(medirDesfase([0, 2000, 4000, 6000, 8000], [900, 2900, 4900, 6900])).toBe(400)
  })
  it('se guarda en el dispositivo', () => {
    const datos = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => datos.set(k, v) })
    expect(leerDesfase()).toBe(0)
    guardarDesfase(123.4)
    expect(leerDesfase()).toBe(123)
  })
  it('explica un error grande en tiempos', () => {
    expect(tiemposDeDiferencia(-1020, 1000)).toBe(1)
    expect(tiemposDeDiferencia(2900, 1000)).toBe(3)
  })
})
