import { describe, expect, it } from 'vitest'
import { acorde, blancasEntre, claseDe, esNegra, midiANota, nombreAcorde, nombreClase, nombreDoble, normalizarClase, notaAMidi, ventanaTeclas, nombreBemol, acordeDeGrado, bajoDeInversion, escalaMayor } from '../src/core/teoria'

describe('teoría', () => {
  it('convierte notas a midi y vuelta', () => {
    expect(notaAMidi('C4')).toBe(60)
    expect(notaAMidi('A4')).toBe(69)
    expect(notaAMidi('Db4')).toBe(61)
    expect(notaAMidi('B#3')).toBe(60)
    expect(midiANota(61)).toBe('C#4')
    expect(() => notaAMidi('H2')).toThrow()
  })
  it('reconoce negras y clases', () => {
    expect(esNegra(61)).toBe(true)
    expect(esNegra(64)).toBe(false)
    expect(claseDe(72)).toBe('C')
    expect(normalizarClase('Bb')).toBe('A#')
    expect(normalizarClase('X')).toBeNull()
  })
  it('nombra en Do Re Mi y en letras', () => {
    expect(nombreClase('C')).toBe('Do')
    expect(nombreClase('G', 'letras')).toBe('G')
    expect(nombreClase('F#')).toBe('Fa♯')
    expect(nombreDoble('A')).toBe('La (A)')
    expect(nombreDoble('A', 'letras')).toBe('A (La)')
  })
  it('arma acordes y los nombra en ambas formas', () => {
    expect(acorde('C', 'mayor')).toEqual(['C', 'E', 'G'])
    expect(acorde('A', 'menor')).toEqual(['A', 'C', 'E'])
    expect(acorde('F#', 'mayor')).toEqual(['F#', 'A#', 'C#'])
    expect(nombreAcorde('A', 'menor')).toBe('La menor (Am)')
    expect(nombreAcorde('G', 'mayor', 'letras')).toBe('G (Sol mayor)')
  })
  it('arma ventanas de teclado', () => {
    const v = ventanaTeclas(60, 8)
    expect(v.filter((m) => !esNegra(m)).length).toBe(8)
    expect(v[0]).toBe(60)
    expect(v.at(-1)).toBe(72)
    expect(() => ventanaTeclas(61, 8)).toThrow()
    expect(blancasEntre(60, 72).length).toBe(8)
  })
})

describe('bemoles', () => {
  it('nombra las negras como bemol de la blanca de arriba', () => {
    expect(nombreBemol('C#', 'solfeo')).toBe('Re♭')
    expect(nombreBemol('A#', 'letras')).toBe('B♭')
    expect(nombreBemol('F#', 'solfeo')).toBe('Sol♭')
  })
})

describe('grados, inversiones y escala', () => {
  it('acorde de un grado en una tonalidad mayor: mayúscula mayor, minúscula menor', () => {
    expect(acordeDeGrado('I', 'C')).toEqual({ raiz: 'C', calidad: 'mayor' })
    expect(acordeDeGrado('V', 'C')).toEqual({ raiz: 'G', calidad: 'mayor' })
    expect(acordeDeGrado('vi', 'C')).toEqual({ raiz: 'A', calidad: 'menor' })
    expect(acordeDeGrado('IV', 'G')).toEqual({ raiz: 'C', calidad: 'mayor' })
    expect(acordeDeGrado('vi', 'F')).toEqual({ raiz: 'D', calidad: 'menor' })
    expect(acordeDeGrado('ii', 'D')).toEqual({ raiz: 'E', calidad: 'menor' })
  })
  it('la nota de abajo de cada inversión', () => {
    expect(bajoDeInversion('C', 'mayor', 0)).toBe('C')
    expect(bajoDeInversion('C', 'mayor', 1)).toBe('E')
    expect(bajoDeInversion('A', 'menor', 2)).toBe('E')
  })
  it('escala mayor: T T S T T T S', () => {
    expect(escalaMayor(notaAMidi('G4')).map(midiANota)).toEqual(['G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F#5', 'G5'])
  })
})
