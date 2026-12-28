import { describe, expect, it } from 'vitest'
import { describirPista, melodiaDe, pasoAcordesDeOido, pasoDeOido, pedacitos, puntajeMelodia, type Cancion } from '../src/core/cancionMidi'
import { Ejercicio, rngSemilla } from '../src/core/motor'
import { ErrorMidi, leerSmf } from '../src/core/smf'
import { archivoMidi, ODA, odaMidi, pista } from './escribirMidi'

describe('leer un archivo MIDI', () => {
  it('pistas con nombre y canal, en milisegundos según el tempo; sin batería', () => {
    const ps = leerSmf(odaMidi())
    expect(ps.map((p) => [p.nombre, p.canal, p.notas.length])).toEqual([
      ['Melodia', 1, 15],
      ['Acordes', 2, 3],
    ])
    const mel = ps[0].notas
    expect(mel.map((n) => n.midi)).toEqual(ODA)
    // 120 bpm: una negra son 500 ms
    expect(mel[1].inicioMs).toBeCloseTo(500)
    expect(mel[0].durMs).toBeCloseTo(450)
    expect(mel[8].inicioMs).toBeCloseTo(4500) // después del silencio
  })
  it('sin tempo, 120 bpm; con otro tempo, cambia la duración', () => {
    const a = leerSmf(archivoMidi([pista([{ nota: 60, inicio: 1, dur: 1 }])]))
    expect(a[0].notas[0].inicioMs).toBeCloseTo(500)
    const b = leerSmf(archivoMidi([pista([{ nota: 60, inicio: 1, dur: 1 }], { bpm: 60 })]))
    expect(b[0].notas[0].inicioMs).toBeCloseTo(1000)
  })
  it('avisa si no es MIDI', () => {
    expect(() => leerSmf(new TextEncoder().encode('hola, esto no es un midi'))).toThrow(ErrorMidi)
    expect(() => leerSmf(odaMidi().slice(0, 40))).toThrow(ErrorMidi)
  })
})

describe('de la pista a la melodía', () => {
  it('de un acorde queda la nota más aguda', () => {
    const m = melodiaDe([
      { midi: 48, inicioMs: 0, durMs: 400, velocidad: 90 },
      { midi: 64, inicioMs: 5, durMs: 400, velocidad: 90 },
      { midi: 55, inicioMs: 10, durMs: 400, velocidad: 90 },
      { midi: 65, inicioMs: 500, durMs: 400, velocidad: 90 },
    ])
    expect(m.map((n) => n.m)).toEqual([64, 65])
  })
  it('sugiere la pista de la melodía antes que la de acordes', () => {
    const [mel, ac] = leerSmf(odaMidi())
    expect(puntajeMelodia(mel)).toBeGreaterThan(puntajeMelodia(ac))
    expect(describirPista(mel, 0)).toBe('Melodia (15 notas, de C4 a G4)')
  })
  it('pedacitos de 2 a 5 notas, cortados en los silencios', () => {
    const ps = pedacitos(melodiaDe(leerSmf(odaMidi())[0].notas))
    expect(ps.map((p) => p.map((n) => n.m))).toEqual([
      [64, 64, 65, 67, 67],
      [65, 64, 62],
      [60, 60, 62, 64, 64],
      [62, 62],
    ])
  })
  it('un pedacito nunca pasa de una octava', () => {
    const notas = [60, 72, 84, 62, 74].map((m, k) => ({ m, t: k * 500, d: 400 }))
    for (const p of pedacitos(notas)) {
      const ms = p.map((n) => n.m)
      expect(Math.max(...ms) - Math.min(...ms)).toBeLessThanOrEqual(12)
    }
  })
})

describe('ejercicios de oído', () => {
  const cancion: Cancion = { id: 'x', titulo: 'Oda', notas: melodiaDe(leerSmf(odaMidi())[0].notas), avance: 0, creada: '2026-12-28' }
  it('los próximos pedacitos, en orden, y se pueden completar', () => {
    const p = pasoDeOido(cancion, 1, 2)!
    expect(p.deOido).toBe(true)
    expect(p.melodias!.map((m) => m.notas)).toEqual([['F4', 'E4', 'D4'], ['C4', 'C4', 'D4', 'E4', 'E4']])
    expect(p.melodias![0].tiemposMs).toEqual([0, 500, 1000])
    const e = new Ejercicio(p, { rng: rngSemilla(1), blancas: 8 })
    while (!e.terminado) for (const m of [...e.rondaActual.exacta!]) e.tocar(m, 0)
    expect(e.resultado().errores).toBe(0)
    expect(pasoDeOido(cancion, 99)).toBeNull()
  })
  it('el acorde que suena: mayores, y menores cuando ya se aprendieron', () => {
    const solo = pasoAcordesDeOido(false)
    expect(solo.acordes!.every((a) => 'calidad' in a && a.calidad === 'mayor')).toBe(true)
    const ambos = pasoAcordesDeOido(true)
    const e = new Ejercicio(ambos, { rng: rngSemilla(3), blancas: 8 })
    expect(e.rondaActual.acorde).toBeDefined()
    expect(new Set(ambos.objetivos)).toContain('A#') // Sol menor
  })
})
