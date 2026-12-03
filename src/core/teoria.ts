// Teoría básica: notas, nombres en Do Re Mi y en letras, teclas y acordes.

export const CLASES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
export type Clase = (typeof CLASES)[number]

const SOLFEO: Record<string, string> = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' }
const BEMOLES: Record<string, string> = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#', Cb: 'B', Fb: 'E', 'E#': 'F', 'B#': 'C' }

export type Nombres = 'solfeo' | 'letras'

/** Normaliza "Db", "C#", "c#" a la clase con sostenido. Devuelve null si no es una nota. */
export function normalizarClase(texto: string): Clase | null {
  const m = /^([A-Ga-g])([#b]?)$/.exec(texto.trim())
  if (!m) return null
  const base = m[1].toUpperCase() + m[2]
  const c = BEMOLES[base] ?? base
  return (CLASES as readonly string[]).includes(c) ? (c as Clase) : null
}

/** "C4" -> 60 (Do central). Acepta sostenidos y bemoles. */
export function notaAMidi(nota: string): number {
  const m = /^([A-Ga-g][#b]?)(-?\d)$/.exec(nota.trim())
  if (!m) throw new Error(`Nota inválida: ${nota}`)
  const letra = m[1][0].toUpperCase()
  const alter = m[1].slice(1)
  let semis = CLASES.indexOf(letra as Clase)
  if (alter === '#') semis += 1
  if (alter === 'b') semis -= 1
  return (Number(m[2]) + 1) * 12 + semis
}

export function midiANota(midi: number): string {
  return `${CLASES[mod12(midi)]}${Math.floor(midi / 12) - 1}`
}

export function claseDe(midi: number): Clase {
  return CLASES[mod12(midi)]
}

export function esNegra(midi: number): boolean {
  return claseDe(midi).length === 2
}

function mod12(n: number) {
  return ((n % 12) + 12) % 12
}

/** Nombre de una clase en Do Re Mi o en letras: "C#" -> "Do♯" / "C♯". */
export function nombreClase(clase: string, nombres: Nombres = 'solfeo'): string {
  const c = normalizarClase(clase)
  if (!c) throw new Error(`Clase inválida: ${clase}`)
  const letra = c[0]
  const sost = c.length === 2 ? '♯' : ''
  return nombres === 'solfeo' ? SOLFEO[letra] + sost : letra + sost
}

/** Negra nombrada como bemol de la blanca de arriba: "C#" -> "Re♭" / "D♭". */
export function nombreBemol(clase: string, nombres: Nombres = 'solfeo'): string {
  const c = normalizarClase(clase)
  if (!c) throw new Error(`Clase inválida: ${clase}`)
  if (c.length === 1) return nombreClase(c, nombres)
  return nombreClase(CLASES[(CLASES.indexOf(c) + 1) % 12], nombres) + '♭'
}

/** "Do (C)" o "C (Do)" según cuál manda. */
export function nombreDoble(clase: string, primero: Nombres = 'solfeo'): string {
  const otro: Nombres = primero === 'solfeo' ? 'letras' : 'solfeo'
  return `${nombreClase(clase, primero)} (${nombreClase(clase, otro)})`
}

export type Calidad = 'mayor' | 'menor'
const FORMULAS: Record<Calidad, number[]> = { mayor: [0, 4, 7], menor: [0, 3, 7] }

export function acorde(raiz: string, calidad: Calidad): Clase[] {
  const r = normalizarClase(raiz)
  if (!r) throw new Error(`Raíz inválida: ${raiz}`)
  const i = CLASES.indexOf(r)
  return FORMULAS[calidad].map((s) => CLASES[(i + s) % 12])
}

/** "La menor (Am)" o "Am (La menor)". */
export function nombreAcorde(raiz: string, calidad: Calidad, primero: Nombres = 'solfeo'): string {
  const solfeo = `${nombreClase(raiz, 'solfeo')} ${calidad}`
  const letras = `${nombreClase(raiz, 'letras')}${calidad === 'menor' ? 'm' : ''}`
  return primero === 'solfeo' ? `${solfeo} (${letras})` : `${letras} (${solfeo})`
}

/** Teclas (midi) de una ventana que empieza en una blanca y abarca n blancas. */
export function ventanaTeclas(inicio: number, blancas: number): number[] {
  if (esNegra(inicio)) throw new Error('La ventana debe empezar en una tecla blanca')
  const out: number[] = []
  let m = inicio
  let cuenta = 0
  while (cuenta < blancas) {
    out.push(m)
    if (!esNegra(m)) cuenta++
    m++
  }
  return out
}

/** Blancas entre desde y hasta, inclusive. */
export function blancasEntre(desde: number, hasta: number): number[] {
  const out: number[] = []
  for (let m = desde; m <= hasta; m++) if (!esNegra(m)) out.push(m)
  return out
}
