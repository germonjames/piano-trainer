import { describe, expect, it } from 'vitest'
import { momentoDeNota } from '../src/audio/midi'
import { tiempoDeAudio } from '../src/audio/piano'

describe('a tiempo con el metrónomo', () => {
  it('la nota cuenta cuando se apretó (el evento MIDI), no cuando la app la procesó', () => {
    expect(momentoDeNota(9_950, 10_000)).toBe(9_950)
    // sin dato, o con uno que no es de este reloj: ahora
    expect(momentoDeNota(undefined, 10_000)).toBe(10_000)
    expect(momentoDeNota(0, 10_000)).toBe(10_000)
    expect(momentoDeNota(1_000, 10_000)).toBe(10_000)
    expect(momentoDeNota(10_500, 10_000)).toBe(10_000)
  })
  it('el clic se programa antes, para que se oiga justo en el tiempo a pesar de la latencia', () => {
    // el navegador dice qué parte del audio está saliendo por el parlante ahora: va 0,25 s atrás
    const conMarca = { currentTime: 5.25, getOutputTimestamp: () => ({ contextTime: 5, performanceTime: 1 }) } as unknown as AudioContext
    expect(tiempoDeAudio(conMarca, performance.now() + 1000)).toBeCloseTo(5.25 + 1 - 0.25, 1)
    // una marca absurda no se usa
    const rara = { currentTime: 9, outputLatency: 0.02, getOutputTimestamp: () => ({ contextTime: 1, performanceTime: 1 }) } as unknown as AudioContext
    expect(tiempoDeAudio(rara, performance.now() + 1000)).toBeCloseTo(9 + 1 - 0.02, 1)
    // sin esa marca: lo programado en currentTime suena después de la latencia
    const sinMarca = { currentTime: 5, outputLatency: 0.2, baseLatency: 0.01, getOutputTimestamp: undefined } as unknown as AudioContext
    const ahora = performance.now()
    expect(tiempoDeAudio(sinMarca, ahora + 1000)).toBeCloseTo(5 + 1 - 0.21, 1)
  })
})
