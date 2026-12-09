import { describe, expect, it } from 'vitest'
import { leerMensaje } from '../src/audio/midi'

describe('mensajes MIDI', () => {
  it('Note On en cualquier canal', () => {
    expect(leerMensaje([0x90, 60, 100])).toEqual({ nota: 60, on: true, velocidad: 100 })
    expect(leerMensaje([0x93, 64, 5])).toEqual({ nota: 64, on: true, velocidad: 5 })
  })
  it('Note Off, y Note On con velocidad 0 es soltar', () => {
    expect(leerMensaje([0x80, 60, 40])).toEqual({ nota: 60, on: false, velocidad: 40 })
    expect(leerMensaje([0x90, 60, 0])).toEqual({ nota: 60, on: false, velocidad: 0 })
  })
  it('ignora pedal, ruedas, reloj y mensajes cortos', () => {
    expect(leerMensaje([0xb0, 64, 127])).toBeNull()
    expect(leerMensaje([0xe0, 0, 64])).toBeNull()
    expect(leerMensaje([0xf8])).toBeNull()
    expect(leerMensaje([0x90, 60])).toBeNull()
  })
})
