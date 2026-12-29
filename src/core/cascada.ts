// Notas que caen: tocar una canción propia entera, con puntos.
// "espera": la canción se frena hasta que tocás las notas que llegan. "tiempo": sigue sola y cuenta si caés a tiempo.
import type { NotaCancion } from './cancionMidi'

export type ModoCascada = 'espera' | 'tiempo'

export interface NotaCascada extends NotaCancion {
  /** índice del golpe (notas que empiezan juntas) */
  golpe: number
  estado: 'pendiente' | 'tocada' | 'perdida'
}

export interface Golpe {
  t: number
  notas: number[]
}

export interface ResultadoCascada {
  puntos: number
  aciertos: number
  errores: number
  perdidas: number
  total: number
  mejorRacha: number
  /** aciertos sobre el total, de 0 a 100 */
  precision: number
}

export interface Toque {
  tipo: 'acierto' | 'error' | 'repetida'
  /** a tiempo: cuánto antes (negativo) o después */
  desvioMs?: number
  calidad?: 'perfecto' | 'bien'
}

const JUNTAS_MS = 40
const PREVIA_MS = 2000
/** modo espera: cuánto antes se puede tocar el golpe que llega */
const ADELANTO_MS = 1000

/** Si la canción queda muy aguda o muy grave, se mueve de a octavas para que el centro quede cerca del Do central. */
export function centrarOctava(notas: NotaCancion[]): NotaCancion[] {
  if (!notas.length) return notas
  const ord = notas.map((n) => n.m).sort((a, b) => a - b)
  const medio = ord[Math.floor(ord.length / 2)]
  const mover = Math.round((64 - medio) / 12) * 12
  return mover ? notas.map((n) => ({ ...n, m: n.m + mover })) : notas
}

/** El teclado que hace falta: de la blanca de abajo a la blanca de arriba, al menos dos octavas. */
export function rangoTeclado(notas: NotaCancion[]): [number, number] {
  const blanca = (m: number) => ![1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12)
  let lo = Math.min(...notas.map((n) => n.m))
  let hi = Math.max(...notas.map((n) => n.m))
  while (hi - lo < 24) {
    lo--
    hi++
  }
  while (!blanca(lo) || lo % 12 !== 0) lo-- // empieza en un Do
  while (!blanca(hi)) hi++
  return [lo, hi]
}

export class Cascada {
  readonly notas: NotaCascada[]
  readonly golpes: Golpe[]
  readonly fin: number
  modo: ModoCascada
  /** tiempo de la canción, en ms */
  tiempo: number
  /** próximo golpe que espera (modo espera) */
  private sig = 0
  private racha = 0
  private res = { puntos: 0, aciertos: 0, errores: 0, perdidas: 0, mejorRacha: 0 }
  /** a tiempo: más que esto, antes o después, no cuenta */
  readonly ventanaMs: number

  constructor(notas: NotaCancion[], modo: ModoCascada, o: { desdeMs?: number; ventanaMs?: number } = {}) {
    this.modo = modo
    this.ventanaMs = o.ventanaMs ?? 200
    const orden = [...notas].sort((a, b) => a.t - b.t || a.m - b.m)
    this.golpes = []
    this.notas = []
    for (const n of orden) {
      const ult = this.golpes[this.golpes.length - 1]
      if (!ult || n.t - ult.t >= JUNTAS_MS) this.golpes.push({ t: n.t, notas: [] })
      const g = this.golpes[this.golpes.length - 1]
      if (g.notas.includes(n.m)) continue // la misma tecla dos veces en el mismo golpe
      g.notas.push(n.m)
      this.notas.push({ ...n, golpe: this.golpes.length - 1, estado: 'pendiente' })
    }
    this.fin = Math.max(0, ...this.notas.map((n) => n.t + n.d))
    const desde = o.desdeMs ?? 0
    // lo de antes de donde empieza no cuenta
    for (const n of this.notas) if (n.t < desde) n.estado = 'perdida'
    this.sig = this.golpes.findIndex((g) => g.t >= desde)
    if (this.sig < 0) this.sig = this.golpes.length
    const primero = this.golpes[this.sig]?.t ?? desde
    this.tiempo = Math.min(desde, primero) - PREVIA_MS
  }

  get rachaActual() {
    return this.racha
  }
  /** multiplicador de puntos: sube cada 10 notas seguidas, hasta x4 */
  get multiplicador() {
    return Math.min(4, 1 + Math.floor(this.racha / 10))
  }
  get terminado() {
    if (this.modo === 'espera') return this.sig >= this.golpes.length && this.tiempo >= this.fin
    return this.tiempo > this.fin + this.ventanaMs
  }
  /** Las notas que tocan ahora (modo espera: las del golpe que se espera, sin tocar). */
  get esperadas(): number[] {
    const g = this.golpes[this.sig]
    // se marcan cuando ya se pueden tocar: falta un segundo o menos
    if (!g || this.modo !== 'espera' || g.t - this.tiempo > ADELANTO_MS) return []
    return this.notas.filter((n) => n.golpe === this.sig && n.estado === 'pendiente').map((n) => n.m)
  }
  /** Modo espera: el golpe que se espera. */
  get golpeEsperado() {
    return this.modo === 'espera' ? this.sig : -1
  }
  /** Modo espera: la canción está frenada esperando que toques. */
  get esperando() {
    const g = this.golpes[this.sig]
    return this.modo === 'espera' && !!g && this.tiempo >= g.t
  }

  /** Avanza el reloj de la canción (ya multiplicado por la velocidad). */
  avanzar(dtMs: number) {
    if (this.modo === 'espera') {
      const g = this.golpes[this.sig]
      this.tiempo = g ? Math.min(this.tiempo + dtMs, g.t) : Math.min(this.tiempo + dtMs, this.fin + 1)
      return
    }
    this.tiempo += dtMs
    for (const n of this.notas) {
      if (n.estado === 'pendiente' && n.t + this.ventanaMs < this.tiempo) {
        n.estado = 'perdida'
        this.res.perdidas++
        this.racha = 0
      }
    }
  }

  tocar(midi: number): Toque {
    if (this.modo === 'espera') {
      const g = this.golpes[this.sig]
      // se puede adelantar al golpe que viene si ya está cerca (un segundo)
      if (!g || g.t - this.tiempo > ADELANTO_MS) return this.errar()
      const n = this.notas.find((x) => x.golpe === this.sig && x.m === midi)
      if (!n) return this.errar()
      if (n.estado === 'tocada') return { tipo: 'repetida' }
      n.estado = 'tocada'
      this.acertar(50)
      if (!this.notas.some((x) => x.golpe === this.sig && x.estado === 'pendiente')) {
        this.sig++
        // lo que se adelantó, ya cayó: la canción sigue desde ahí
        this.tiempo = Math.max(this.tiempo, g.t)
      }
      return { tipo: 'acierto' }
    }
    let mejor: NotaCascada | null = null
    for (const n of this.notas) {
      if (n.estado !== 'pendiente' || n.m !== midi) continue
      const d = Math.abs(n.t - this.tiempo)
      if (d <= this.ventanaMs && (!mejor || d < Math.abs(mejor.t - this.tiempo))) mejor = n
    }
    if (!mejor) {
      const yaTocada = this.notas.some((n) => n.estado === 'tocada' && n.m === midi && Math.abs(n.t - this.tiempo) <= this.ventanaMs)
      return yaTocada ? { tipo: 'repetida' } : this.errar()
    }
    mejor.estado = 'tocada'
    const desvio = this.tiempo - mejor.t
    const perfecto = Math.abs(desvio) <= this.ventanaMs / 3
    this.acertar(perfecto ? 100 : 50)
    return { tipo: 'acierto', desvioMs: desvio, calidad: perfecto ? 'perfecto' : 'bien' }
  }

  private acertar(base: number) {
    this.racha++
    this.res.mejorRacha = Math.max(this.res.mejorRacha, this.racha)
    this.res.puntos += base * this.multiplicador
    this.res.aciertos++
  }
  private errar(): Toque {
    this.res.errores++
    this.racha = 0
    return { tipo: 'error' }
  }

  resultado(): ResultadoCascada {
    const total = this.notas.length - this.notas.filter((n) => n.estado === 'perdida').length + this.res.perdidas
    return { ...this.res, total, precision: total ? Math.round((100 * this.res.aciertos) / total) : 0 }
  }
}
