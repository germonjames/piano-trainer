// De un archivo MIDI a una canción para sacar de oído: la melodía (una nota por vez) cortada en pedacitos.
import { acorde as notasAcorde, claseDe, nombreClase } from './teoria'
import type { NotaMidi, PistaMidi } from './smf'
import type { Paso } from './tipos'

export interface NotaCancion {
  /** nota MIDI */
  m: number
  /** inicio en ms */
  t: number
  /** duración en ms */
  d: number
}

export interface Cancion {
  id: string
  titulo: string
  notas: NotaCancion[]
  /** Pedacitos ya sacados. */
  avance: number
  creada: string
  /** Todas las notas de la pista (acordes incluidos), para tocarla con las notas cayendo. */
  todas?: NotaCancion[]
  /** Mejores puntos con las notas cayendo, por modo y velocidad. */
  records?: Record<string, number>
}

/** Todas las notas de una pista, sin quitar acordes. */
export function todasDe(notas: NotaMidi[]): NotaCancion[] {
  return [...notas].sort((a, b) => a.inicioMs - b.inicioMs || a.midi - b.midi).map((n) => ({ m: n.midi, t: Math.round(n.inicioMs), d: Math.max(1, Math.round(n.durMs)) }))
}

/** Notas que empiezan juntas (menos de 40 ms) cuentan como un acorde: de cada una queda la más aguda. */
export function melodiaDe(notas: NotaMidi[]): NotaCancion[] {
  const orden = [...notas].sort((a, b) => a.inicioMs - b.inicioMs || b.midi - a.midi)
  const r: NotaCancion[] = []
  let grupo = -Infinity
  for (const n of orden) {
    const ult = r[r.length - 1]
    if (ult && n.inicioMs - grupo < 40) {
      // misma entrada: queda la más aguda
      if (n.midi > ult.m) Object.assign(ult, { m: n.midi, d: Math.round(n.durMs) })
      continue
    }
    grupo = n.inicioMs
    r.push({ m: n.midi, t: Math.round(n.inicioMs), d: Math.round(n.durMs) })
  }
  // si una sigue sonando cuando empieza la otra, se corta ahí
  for (let k = 0; k + 1 < r.length; k++) if (r[k].t + r[k].d > r[k + 1].t) r[k].d = Math.max(1, r[k + 1].t - r[k].t)
  return r
}

/** Qué tan "melodía" parece una pista: notas sueltas, en registro medio o agudo. Para sugerir cuál usar. */
export function puntajeMelodia(p: PistaMidi): number {
  const n = p.notas.length
  if (n < 4) return 0
  const solas = melodiaDe(p.notas).length / n // 1 si nunca hay acordes
  const altura = p.notas.reduce((a, x) => a + x.midi, 0) / n
  return solas * 2 + Math.min(1, Math.max(0, (altura - 48) / 24)) + Math.min(1, n / 40)
}

export function describirPista(p: PistaMidi, k: number): string {
  const lo = Math.min(...p.notas.map((x) => x.midi))
  const hi = Math.max(...p.notas.map((x) => x.midi))
  const rango = `de ${nombreClase(claseDe(lo), 'letras')}${Math.floor(lo / 12) - 1} a ${nombreClase(claseDe(hi), 'letras')}${Math.floor(hi / 12) - 1}`
  return `${p.nombre || `Pista ${k + 1}`} (${p.notas.length} notas, ${rango})`
}

/** Entra en el teclado de 8 blancas de la pantalla (una octava). */
function entra(notas: NotaCancion[]): boolean {
  const lo = Math.min(...notas.map((n) => n.m))
  const hi = Math.max(...notas.map((n) => n.m))
  const blancaAbajo = [1, 3, 6, 8, 10].includes(lo % 12) ? lo - 1 : lo
  return hi - blancaAbajo <= 12
}

export const MAX_PEDACITO = 5
const SILENCIO_CORTA = 300 // ms sin sonar: termina una frase

/** Corta la melodía en pedacitos de 2 a 5 notas: en los silencios, y siempre que entren en una octava. */
export function pedacitos(notas: NotaCancion[]): NotaCancion[][] {
  const r: NotaCancion[][] = []
  let actual: NotaCancion[] = []
  const cerrar = () => {
    if (actual.length >= 2) r.push(actual)
    else if (actual.length === 1 && r.length && r[r.length - 1].length < MAX_PEDACITO && entra([...r[r.length - 1], ...actual])) r[r.length - 1].push(actual[0])
    actual = []
  }
  for (const n of notas) {
    const ult = actual[actual.length - 1]
    if (ult && n.t - (ult.t + ult.d) > SILENCIO_CORTA) cerrar()
    if (actual.length >= MAX_PEDACITO || (actual.length && !entra([...actual, n]))) cerrar()
    actual.push(n)
  }
  cerrar()
  return r
}

const nombreNota = (m: number) => {
  const c = claseDe(m)
  return `${c}${Math.floor(m / 12) - 1}`
}

/** El ejercicio: los próximos pedacitos, en orden, para tocar de oído. */
export function pasoDeOido(c: Cancion, desde: number, cuantos = 4): Paso | null {
  const ps = pedacitos(c.notas).slice(desde, desde + cuantos)
  if (!ps.length) return null
  const clases = [...new Set(ps.flat().map((n) => claseDe(n.m)))]
  return {
    id: `cancion-${c.id}-${desde}`,
    tipo: 'melodia',
    consigna: 'Escuchá y tocá lo mismo',
    objetivos: clases,
    melodias: ps.map((p) => ({ notas: p.map((n) => nombreNota(n.m)), tiemposMs: p.map((n) => n.t - p[0].t), duracionesMs: p.map((n) => n.d) })),
    secuencia: true,
    deOido: true,
    rondas: ps.length,
    pistas: { '*': 'Escuchalo otra vez y fijate si la que sigue sube o baja.' },
  }
}

/** El acorde que suena, en el teclado: la fundamental marcada y vos lo completás de oído. */
export function pasoAcordesDeOido(conMenores: boolean): Paso {
  const raices = ['C', 'D', 'E', 'F', 'G', 'A']
  const acordes = raices.flatMap((raiz) => [{ raiz, calidad: 'mayor' as const }, ...(conMenores ? [{ raiz, calidad: 'menor' as const }] : [])])
  const objetivos = [...new Set(acordes.flatMap((a) => notasAcorde(a.raiz, a.calidad)))]
  return {
    id: 'acordes-de-oido',
    tipo: 'construir-acorde',
    consigna: '¿Qué acorde suena? Tocalo',
    objetivos,
    acordes,
    deOido: true,
    rondas: 6,
    pistas: { '*': 'Escuchalo otra vez. Alegre es mayor (4 y 3); triste es menor (3 y 4).' },
  }
}
