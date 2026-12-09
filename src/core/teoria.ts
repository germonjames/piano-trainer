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

/** "La menor (Am)" o "Am (La menor)". bemol: la raíz negra se nombra como bemol (Si♭ y no La♯). */
export function nombreAcorde(raiz: string, calidad: Calidad, primero: Nombres = 'solfeo', bemol = false): string {
  const n = bemol ? nombreBemol : nombreClase
  const solfeo = `${n(raiz, 'solfeo')} ${calidad}`
  const letras = `${n(raiz, 'letras')}${calidad === 'menor' ? 'm' : ''}`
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

const ESCALA_MAYOR = [0, 2, 4, 5, 7, 9, 11]
const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']

/** Las 8 teclas de la escala mayor desde una tónica: tono, tono, semitono, tono, tono, tono, semitono. */
export function escalaMayor(tonica: number): number[] {
  return [...ESCALA_MAYOR.map((s) => tonica + s), tonica + 12]
}

/** Acorde de un grado ("V", "vi") en una tonalidad mayor. Mayúscula: mayor; minúscula: menor. */
export function acordeDeGrado(grado: string, tonalidad: string): { raiz: Clase; calidad: Calidad } {
  const i = ROMANOS.indexOf(grado.toUpperCase())
  const t = normalizarClase(tonalidad)
  if (i < 0 || !t) throw new Error(`Grado inválido: ${grado} en ${tonalidad}`)
  return { raiz: CLASES[(CLASES.indexOf(t) + ESCALA_MAYOR[i]) % 12], calidad: grado === grado.toUpperCase() ? 'mayor' : 'menor' }
}

/** Nota de abajo según la inversión: 0 raíz, 1 la tercera, 2 la quinta. */
export function bajoDeInversion(raiz: string, calidad: Calidad, inversion: 0 | 1 | 2): Clase {
  return acorde(raiz, calidad)[inversion]
}

const TONALIDADES_CON_BEMOLES: string[] = ['F', 'A#', 'D#', 'G#', 'C#']

/** Si la raíz negra de un acorde se nombra con bemol. En una tonalidad, según sus alteraciones; si no, el nombre más usado. */
export function raizBemol(raiz: string, calidad: Calidad, tonalidad?: string): boolean {
  const r = normalizarClase(raiz)
  if (!r || r.length === 1) return false
  if (tonalidad) return TONALIDADES_CON_BEMOLES.includes(normalizarClase(tonalidad)!)
  return calidad === 'mayor' ? r !== 'F#' : r === 'D#' || r === 'A#'
}

const LETRAS: Clase[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B']

/** Notas del acorde y si cada una se nombra con bemol: la tercera y la quinta van dos y cuatro letras arriba de la raíz. */
export function notasConNombre(raiz: string, calidad: Calidad, bemolRaiz: boolean): [Clase, boolean][] {
  const clases = acorde(raiz, calidad)
  const r = clases[0]
  const letraRaiz = (r.length === 1 ? r : bemolRaiz ? CLASES[(CLASES.indexOf(r) + 1) % 12] : r[0]) as Clase
  const i = LETRAS.indexOf(letraRaiz)
  return clases.map((c, k) => {
    if (c.length === 1) return [c, false]
    const letra = LETRAS[(i + 2 * k) % 7]
    return [c, CLASES[(CLASES.indexOf(letra) + 11) % 12] === c]
  })
}

const SOLFEO_A_LETRA: Record<string, string> = { do: 'C', re: 'D', mi: 'E', fa: 'F', sol: 'G', la: 'A', si: 'B' }

/** Acordes escritos a mano: "C G Am F", "Bb F#m", "Do Lam Fa Sol". Mayores y menores. Devuelve el error como texto. */
export function leerAcordes(texto: string): { raiz: Clase; calidad: Calidad }[] | string {
  const partes = texto.split(/[\s,|;\-]+/).filter(Boolean)
  if (partes.length < 2) return 'Escribí al menos 2 acordes, separados por espacios. Por ejemplo: C G Am F.'
  if (partes.length > 16) return 'Hasta 16 acordes. Si la canción tiene más, elegí la parte que más se repite.'
  const out: { raiz: Clase; calidad: Calidad }[] = []
  for (const p of partes) {
    const m = /^(do|re|mi|fa|sol|la|si|[a-g])([#♯b♭]?)(m|menor)?$/i.exec(p)
    if (!m) return `No entiendo "${p}". Usá acordes mayores o menores, por ejemplo C, Am, F#m o B♭.`
    const letra = m[1].length === 1 ? m[1].toUpperCase() : SOLFEO_A_LETRA[m[1].toLowerCase()]
    let i = CLASES.indexOf(letra as Clase)
    if (m[2] === '#' || m[2] === '♯') i++
    if (m[2] === 'b' || m[2] === '♭') i--
    out.push({ raiz: CLASES[(i + 12) % 12], calidad: m[3] ? 'menor' : 'mayor' })
  }
  return out
}
