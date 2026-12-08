// Motor de ejercicios: genera rondas, evalúa cada tecla y junta el resultado.
import { blancasEntre, claseDe, esNegra, notaAMidi, normalizarClase, ventanaTeclas, type Clase } from './teoria'
import type { Intervalo, Meta, Paso } from './tipos'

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
  /** Nombrar la clase como bemol. */
  bemol?: boolean
  /** Nota escrita en el pentagrama. */
  nota?: { midi: number; clave: 'sol' | 'fa' }
  /** Intervalos: tecla de partida (marcada), nombre del intervalo y la única tecla que vale. */
  referencia?: number
  intervalo?: string
  exacta?: number[]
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
  /** Rondas en que se pidió ayuda. */
  ayudas: number
  /** Por ronda: clase pedida, tiempo, si hubo error y si se pidió ayuda. */
  porClase: { clase: Clase; tiempoMs: number; conError: boolean; conAyuda: boolean }[]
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
  private ayudaEnRonda = false
  private res: Resultado

  constructor(paso: Paso, opc: OpcionesEjercicio) {
    this.paso = paso
    this.opc = opc
    const base = paso.objetivos.map(clase)
    const extra = paso.incluirAprendido ? (opc.aprendido ?? []).map(clase) : []
    this.pool = [...new Set([...base, ...extra])]
    if (!this.pool.length) throw new Error(`Paso ${paso.id} sin objetivos`)
    this.res = { pasoId: paso.id, aciertos: 0, errores: 0, tiemposMs: [], erroresDetalle: [], duracionMs: 0, ayudas: 0, porClase: [] }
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

    if (r.exacta ? !r.exacta.includes(midi) : !r.aceptar.includes(c)) {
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
    if (!this.paso.intervalos) this.res.porClase.push({ clase: r.clase, tiempoMs: t, conError: this.errorEnRonda, conAyuda: this.ayudaEnRonda })
    this.indice++
    this.fin = ahora
    const terminado = this.terminado
    if (!terminado) {
      this.ronda = this.crearRonda(r)
      this.errorEnRonda = false
      this.ayudaEnRonda = false
      this.inicioRonda = ahora
    }
    return { tipo: 'acierto', midi, tiempoMs: t, rondaCompleta: true, terminado }
  }

  /** Se abrió la ayuda en esta ronda (cuenta una vez por ronda). */
  pedirAyuda() {
    if (this.terminado || this.ayudaEnRonda) return
    this.ayudaEnRonda = true
    this.res.ayudas++
  }

  resultado(): Resultado {
    return { ...this.res, duracionMs: this.inicio === null ? 0 : this.fin - this.inicio }
  }

  private pista(c: Clase): string {
    const p = this.paso.pistas ?? {}
    const g = this.opc.pistas ?? {}
    return p[c] ?? p['*'] ?? g[c] ?? g['*'] ?? 'Mirá los grupos de negras.'
  }

  /** Cambia cuántas blancas se ven (al girar el teléfono). La ronda actual se redibuja con la misma nota. */
  cambiarBlancas(blancas: number) {
    if (blancas === this.opc.blancas || this.terminado) return
    this.opc = { ...this.opc, blancas }
    this.ronda = this.crearRonda(null, this.ronda)
  }

  private crearRonda(anterior: Ronda | null, mantener?: Ronda): Ronda {
    const { rng } = this.opc
    const azar = <T,>(xs: T[]) => xs[Math.floor(rng() * xs.length)]
    const otraQue = <T,>(xs: T[], igual: (x: T) => boolean) => (xs.length > 1 ? xs.filter((x) => !igual(x)) : xs)
    if (this.paso.intervalos) return this.rondaIntervalo(anterior, mantener)

    // Si el paso acepta varias clases como una sola respuesta (ej. "una negra del grupo de 2"), es una sola ronda con todas.
    const grupo = !!this.paso.textoObjetivo
    let objetivo: Clase
    let nota: Ronda['nota']
    const pent = this.paso.pentagrama
    if (pent) {
      const escritas = [...(pent.sol ?? []).map((n) => ({ midi: notaAMidi(n), clave: 'sol' as const })), ...(pent.fa ?? []).map((n) => ({ midi: notaAMidi(n), clave: 'fa' as const }))]
      nota = mantener?.nota ?? azar(anterior?.nota ? otraQue(escritas, (x) => x.midi === anterior.nota!.midi && x.clave === anterior.nota!.clave) : escritas)
      objetivo = claseDe(nota.midi)
    } else if (grupo) objetivo = this.pool[0]
    else if (mantener) objetivo = mantener.clase
    else objetivo = azar(anterior ? otraQue(this.pool, (x) => x === anterior.clase) : this.pool)

    const ventana = this.elegirVentana(anterior)
    const aceptar = grupo ? this.pool : [objetivo]
    const pendientes = this.paso.tipo === 'encontrar-notas' ? ventana.filter((m) => aceptar.includes(claseDe(m))) : []
    const alt = this.paso.alteraciones
    const bemol = objetivo.length === 2 && (alt === 'bemoles' || (alt === 'ambos' && (mantener ? !!mantener.bemol : rng() < 0.5)))
    return { aceptar, ventana, pendientes, clase: objetivo, ...(bemol ? { bemol } : {}), ...(nota ? { nota } : {}) }
  }

  private inicios(): number[] {
    const [d, h] = (this.paso.rango ?? RANGO_DEFECTO).map(notaAMidi)
    const inicios = blancasEntre(d, h).filter((m) => ventanaTeclas(m, this.opc.blancas).at(-1)! <= h)
    return inicios.length ? inicios : [d]
  }

  private elegirVentana(anterior: Ronda | null): number[] {
    const candidatos = this.inicios()
    let inicio = candidatos[Math.floor(this.opc.rng() * candidatos.length)]
    // evitar repetir la misma ventana dos veces seguidas
    if (anterior && candidatos.length > 1 && anterior.ventana[0] === inicio) {
      inicio = candidatos[(candidatos.indexOf(inicio) + 1) % candidatos.length]
    }
    return ventanaTeclas(inicio, this.opc.blancas)
  }

  private rondaIntervalo(anterior: Ronda | null, mantener?: Ronda): Ronda {
    const { rng } = this.opc
    const lista = this.paso.intervalos!
    const opciones = anterior && lista.length > 1 ? lista.filter((i) => i.nombre !== anterior.intervalo) : lista
    const iv = mantener ? lista.find((i) => i.nombre === mantener.intervalo)! : opciones[Math.floor(rng() * opciones.length)]
    const candidatos = this.inicios()
    const primero = Math.floor(rng() * candidatos.length)
    for (let k = 0; k < candidatos.length; k++) {
      const ventana = ventanaTeclas(candidatos[(primero + k) % candidatos.length], this.opc.blancas)
      let refs = ventana.filter((m) => this.pool.includes(claseDe(m)) && ventana.includes(destino(m, iv)!))
      if (mantener?.referencia !== undefined && refs.includes(mantener.referencia)) refs = [mantener.referencia]
      else if (anterior?.referencia !== undefined && refs.length > 1) refs = refs.filter((m) => m !== anterior.referencia)
      if (!refs.length) continue
      const referencia = refs[Math.floor(rng() * refs.length)]
      const meta = destino(referencia, iv)!
      return { aceptar: [claseDe(meta)], ventana, pendientes: [], clase: claseDe(meta), referencia, intervalo: iv.nombre, exacta: [meta] }
    }
    throw new Error(`Paso ${this.paso.id}: el intervalo ${iv.nombre} no entra en el teclado`)
  }
}

/** Tecla a la que llega un intervalo. Por grados, solo desde blancas. */
function destino(desde: number, iv: Intervalo): number | null {
  if (iv.semitonos !== undefined) return desde + iv.semitonos
  if (esNegra(desde)) return null
  let m = desde
  const paso = Math.sign(iv.grados!)
  for (let n = 0; n < Math.abs(iv.grados!); ) {
    m += paso
    if (!esNegra(m)) n++
  }
  return m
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
