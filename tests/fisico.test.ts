import { describe, expect, it } from 'vitest'
import { ubicarEnVentana } from '../src/core/fisico'
import { ventanaTeclas } from '../src/core/teoria'

// ventana de 15 blancas desde Do3 (48): 48..72
const ventana = ventanaTeclas(48, 15)

describe('tecla física en la ventana de la pantalla', () => {
  it('lleva la nota a la tecla de la pantalla con el mismo nombre, en cualquier octava', () => {
    expect(ubicarEnVentana(64 + 24, { ventana }, null)).toBe(52) // Mi de arriba de todo -> el Mi de la ventana
    expect(ubicarEnVentana(30, { ventana }, null)).toBe(54) // Fa# grave -> el Fa# de la ventana
  })
  it('si hay dos, prefiere la que se espera', () => {
    expect(ubicarEnVentana(60, { ventana, esperadas: [72] }, null)).toBe(72)
    expect(ubicarEnVentana(84, { ventana, esperadas: [55, 48] }, null)).toBe(48)
  })
  it('sin preferencia, la más grave', () => {
    expect(ubicarEnVentana(60, { ventana }, null)).toBe(48)
  })
  it('después de la primera nota respeta la distancia real entre las teclas', () => {
    const antes = { fisica: 60, pantalla: 48 }
    expect(ubicarEnVentana(64, { ventana, esperadas: [64] }, antes)).toBe(52) // tercera arriba, aunque se esperara otra octava
    expect(ubicarEnVentana(76, { ventana, esperadas: [52] }, antes)).toBe(64) // una octava más: no se corrige
    expect(ubicarEnVentana(96, { ventana }, antes)).toBe(84) // fuera de la ventana: queda afuera
  })
  it('una nota que no está en la ventana queda como está', () => {
    expect(ubicarEnVentana(61, { ventana: [60, 62, 64] }, null)).toBe(61)
  })
})
