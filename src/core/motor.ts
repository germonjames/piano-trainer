// Motor de ejercicios: genera rondas, evalúa cada tecla y junta el resultado.
import { blancasEntre, claseDe, notaAMidi, normalizarClase, ventanaTeclas, type Clase } from './teoria'
import type { Meta, Paso } from './tipos'

export type Rng = () => number

export function rngSemilla(semilla: number): Rng {
  let a = semilla >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface Ronda {
  /** Clases que valen como acierto. */
  aceptar: Clase[]
  /** Teclas visibles. */
  ventana: number[]
  /** Teclas que faltan tocar (encontrar-notas). En el resto, vacío. */
  pendientes: number[]
  /** Clase pedida (para el texto y el repaso). */
  clase: Clase
}

export interface ErrorDetalle {
  pedido: Clase
  tocado: Clase
}

export interface Evento {
  tipo: 'acierto' | 'parcial' | 'error' | 'repetida'
  midi: number
  pista?: string
  tiempoMs?: number
  rondaCompleta: boolean
  terminado: boolean
}

export interface Resultado {
  pasoId: string
  aciertos: number
  errores: number
  tiemposMs: number[]
  erroresDetalle: ErrorDetalle[]
  duracionMs: number
  /** Por clase pedida: tiempo de respuesta, o -1 si hubo error en esa ronda. */
  porClase: { clase: Clase; tiempoMs: number; conError: boolean }[]
}

export interface OpcionesEjercicio {
  rng: Rng
  /** Teclas blancas visibles: 8 en vertical, 15 en horizontal. */
  blancas: number
  /** Clases ya aprendidas, para las mezclas. */
  aprendido?: string[]
  /** Pistas generales por clase y "*". */
  pistas?: Record<string, string>
}

const RANGO_DEFECTO: [string, string] = ['C3', 'C6']

export class Ejercicio {
  readonly paso: Paso
  readonly pool: Clase[]
  private opc: OpcionesEjercicio
  private indice = 0
  private ronda: Ronda
  private inicioRonda = 0
  private inicio: number | null = null
  private fin = 0
  private errorEnRonda = false
  private res: Resultado

  constructor(paso: Paso, opc: OpcionesEjercicio) {
    this.paso = paso
    this.opc = opc
    const base = paso.objetivos.map(clase)
    const extra = paso.incluirAprendido ? (opc.aprendido ?? []).map(clase) : []
    this.pool = [...new Set([...base, ...extra])]
    if (!this.pool.length) throw new Error(`Paso ${paso.id} sin objetivos`)
    this.res = { pasoId: paso.id, aciertos: 0, errores: 0, tiemposMs: [], erroresDetalle: [], duracionMs: 0, porClase: [] }
    this.ronda = this.crearRonda(null)
  }

  get numeroRonda() {
    return this.indice + 1
  }
  get totalRondas() {
    return this.paso.rondas
  }
  get terminado() {
    return this.indice >= this.paso.rondas
  }
  get rondaActual(): Ronda {
    return this.ronda
  }

  /** Marca cuándo se mostró la ronda. */
  iniciarRonda(ahora: number) {
    if (this.inicio === null) this.inicio = ahora
    this.inicioRonda = ahora
  }

  tocar(midi: number, ahora: number): Evento {
    if (this.terminado) return { tipo: 'repetida', midi, rondaCompleta: false, terminado: true }
    if (this.inicio === null) this.iniciarRonda(ahora)
    const c = claseDe(midi)
    const r = this.ronda
    const esEncontrar = this.paso.tipo === 'encontrar-notas'

    if (!r.aceptar.includes(c)) {
      this.res.errores++
      this.res.erroresDetalle.push({ pedido: r.clase, tocado: c })
      this.errorEnRonda = true
      return { tipo: 'error', midi, pista: this.pista(r.clase), rondaCompleta: false, terminado: false }
    }

    if (esEncontrar) {
      if (!r.pendientes.includes(midi)) return { tipo: 'repetida', midi, rondaCompleta: false, terminado: false }
      r.pendientes = r.pendientes.filter((m) => m !== midi)
      if (r.pendientes.length) return { tipo: 'parcial', midi, rondaCompleta: false, terminado: false }
    }

    const t = ahora - this.inicioRonda
    this.res.aciertos++
    this.res.tiemposMs.push(t)
    this.res.porClase.push({ clase: r.clase, tiempoMs: t, conError: this.errorEnRonda })
    this.indice++
    this.fin = ahora
    const terminado = this.terminado
    if (!terminado) {
      this.ronda = this.crearRonda(r)
      this.errorEnRonda = false
      this.inicioRonda = ahora
    }
    return { tipo: 'acierto', midi, tiempoMs: t, rondaCompleta: true, terminado }
  }

  resultado(): Resultado {
    return { ...this.res, duracionMs: this.inicio === null ? 0 : this.fin - this.inicio }
  }

  private pista(c: Clase): string {
    const p = this.paso.pistas ?? {}
    const g = this.opc.pistas ?? {}
    return p[c] ?? (this.paso.textoObjetivo ? p['*'] : undefined) ?? g[c] ?? p['*'] ?? g['*'] ?? 'Mirá los grupos de negras.'
  }

  /** Cambia cuántas blancas se ven (al girar el teléfono). La ronda actual se redibuja con la misma nota. */
  cambiarBlancas(blancas: number) {
    if (blancas === this.opc.blancas || this.terminado) return
    this.opc = { ...this.opc, blancas }
    this.ronda = this.crearRonda(null, this.ronda.clase)
  }

  private crearRonda(anterior: Ronda | null, forzada?: Clase): Ronda {
    const { rng, blancas } = this.opc
    // Si el paso acepta varias clases como una sola respuesta (ej. "una negra del grupo de 2"), es una sola ronda con todas.
    const grupo = !!this.paso.textoObjetivo
    let objetivo: Clase
    if (grupo) objetivo = this.pool[0]
    else if (forzada) objetivo = forzada
    else {
      const opciones = this.pool.length > 1 && anterior ? this.pool.filter((x) => x !== anterior.clase) : this.pool
      objetivo = opciones[Math.floor(rng() * opciones.length)]
    }
    const [d, h] = (this.paso.rango ?? RANGO_DEFECTO).map(notaAMidi)
    const inicios = blancasEntre(d, h).filter((m) => ventanaTeclas(m, blancas).at(-1)! <= h)
    const candidatos = inicios.length ? inicios : [d]
    let inicio = candidatos[Math.floor(rng() * candidatos.length)]
    // evitar repetir la misma ventana dos veces seguidas
    if (anterior && candidatos.length > 1 && anterior.ventana[0] === inicio) {
      inicio = candidatos[(candidatos.indexOf(inicio) + 1) % candidatos.length]
    }
    const ventana = ventanaTeclas(inicio, blancas)
    const aceptar = grupo ? this.pool : [objetivo]
    const pendientes = this.paso.tipo === 'encontrar-notas' ? ventana.filter((m) => aceptar.includes(claseDe(m))) : []
    return { aceptar, ventana, pendientes, clase: objetivo }
  }
}

function clase(x: string): Clase {
  const c = normalizarClase(x)
  if (!c) throw new Error(`Clase inválida: ${x}`)
  return c
}

export interface EvaluacionMeta {
  cumplida: boolean
  promedioS: number
  errores: number
  motivos: string[]
}

export function evaluarMeta(meta: Meta, r: Resultado): EvaluacionMeta {
  const promedioS = r.tiemposMs.length ? r.tiemposMs.reduce((a, b) => a + b, 0) / r.tiemposMs.length / 1000 : Infinity
  const motivos: string[] = []
  if (promedioS > meta.maxPromedioS) motivos.push('tiempo')
  if (r.errores > meta.maxErrores) motivos.push('errores')
  return { cumplida: motivos.length === 0, promedioS, errores: r.errores, motivos }
}
