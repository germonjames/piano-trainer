// Motor de ejercicios: genera rondas, evalúa cada tecla y junta el resultado.
import { acorde as notasAcorde, acordeDeGrado, blancasEntre, claseDe, escalaMayor, esNegra, notaAMidi, normalizarClase, ventanaTeclas, type Calidad, type Clase } from './teoria'
import type { AcordePedido, Intervalo, Meta, OpcionOido, Paso } from './tipos'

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
  /** Acorde a armar: sus clases, las que faltan y la nota de abajo si es una inversión. */
  acorde?: { raiz: Clase; calidad: Calidad; inversion: 0 | 1 | 2; grado?: string; tonalidad?: Clase; clases: Clase[]; bajo?: Clase; conBajo?: boolean }
  faltan?: Clase[]
  /** Primera tecla tocada del acorde (las demás van arriba en una inversión). */
  primera?: number
  /** Escala mayor: tónica. Las teclas van en `exacta`, en orden. */
  escala?: Clase
  /** Melodía: sus teclas y dedos. Las que faltan van en `exacta`, en orden. */
  melodia?: { notas: number[]; dedos?: number[] }
  /** Oído: qué suena (pasos, cada uno con sus notas juntas), la respuesta y las opciones. */
  oido?: { sonido: number[][]; respuesta: string; opciones: string[] }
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
  /** Con pulso: cuánto antes (negativo) o después llegó respecto del tiempo. */
  desvioMs?: number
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
  /** Pulso: primer tiempo y el tiempo en que tiene que sonar el acorde actual. */
  private t0: number | null = null
  private objetivo = 0
  /** Pulso: el acorde que viene, elegido antes para poder mostrarlo. */
  private pedidoSig: AcordePedido | null = null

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
    if (this.paso.pulso && this.t0 === null) return { tipo: 'repetida', midi, rondaCompleta: false, terminado: false }
    if (this.inicio === null) this.iniciarRonda(ahora)
    const c = claseDe(midi)
    const r = this.ronda
    const esEncontrar = this.paso.tipo === 'encontrar-notas'

    if (r.acorde) {
      const a = r.acorde
      if (a.conBajo && r.primera === undefined) {
        // la fundamental, abajo: no cuenta como nota del acorde
        if (c !== a.raiz) return this.fallar(midi, a.raiz, c)
        r.primera = midi
        return { tipo: 'parcial', midi, rondaCompleta: false, terminado: false }
      }
      const fueraDeOrden = r.primera === undefined ? a.bajo !== undefined && c !== a.bajo : a.bajo !== undefined && midi <= r.primera
      if (!a.clases.includes(c) || fueraDeOrden) return this.fallar(midi, a.raiz, c)
      if (!r.faltan!.includes(c)) return { tipo: 'repetida', midi, rondaCompleta: false, terminado: false }
      r.faltan = r.faltan!.filter((x) => x !== c)
      if (r.primera === undefined) r.primera = midi
      if (r.faltan.length) return { tipo: 'parcial', midi, rondaCompleta: false, terminado: false }
      return this.completar(r, ahora, midi)
    }
    if (r.escala || r.melodia) {
      if (midi !== r.exacta![0]) return this.fallar(midi, claseDe(r.exacta![0]), c)
      r.exacta = r.exacta!.slice(1)
      if (r.exacta.length) return { tipo: 'parcial', midi, rondaCompleta: false, terminado: false }
      return this.completar(r, ahora, midi)
    }

    if (r.exacta ? !r.exacta.includes(midi) : !r.aceptar.includes(c)) return this.fallar(midi, r.clase, c)

    if (esEncontrar) {
      if (!r.pendientes.includes(midi)) return { tipo: 'repetida', midi, rondaCompleta: false, terminado: false }
      r.pendientes = r.pendientes.filter((m) => m !== midi)
      if (r.pendientes.length) return { tipo: 'parcial', midi, rondaCompleta: false, terminado: false }
    }

    return this.completar(r, ahora, midi)
  }

  /** Oído: elegir una de las opciones. */
  elegir(opcion: string, ahora: number): Evento {
    if (this.terminado) return { tipo: 'repetida', midi: -1, rondaCompleta: false, terminado: true }
    if (this.inicio === null) this.iniciarRonda(ahora)
    const r = this.ronda
    if (!r.oido) throw new Error('Este paso no es de oído')
    if (opcion !== r.oido.respuesta) {
      this.res.errores++
      this.errorEnRonda = true
      return { tipo: 'error', midi: -1, pista: this.pista(r.clase), rondaCompleta: false, terminado: false }
    }
    return this.completar(r, ahora, -1)
  }

  private fallar(midi: number, pedido: Clase, tocado: Clase): Evento {
    this.res.errores++
    this.res.erroresDetalle.push({ pedido, tocado })
    this.errorEnRonda = true
    return { tipo: 'error', midi, pista: this.pista(pedido), rondaCompleta: false, terminado: false }
  }

  private completar(r: Ronda, ahora: number, midi: number): Evento {
    let t = ahora - this.inicioRonda
    let desvio: number | undefined
    if (this.paso.pulso && this.t0 !== null) {
      // a tiempo: lo que cuenta es la distancia al tiempo del acorde
      const unidad = this.unidadMs
      desvio = ahora - this.objetivo
      t = Math.abs(desvio)
      if (t > unidad / 2) {
        this.res.errores++
        this.errorEnRonda = true
      }
      this.objetivo += this.paso.pulso.tiempos * (60000 / this.paso.pulso.bpm)
      // si ya se pasó (o casi) del siguiente, sigue en el próximo golpe del metrónomo
      if (ahora > this.objetivo - unidad / 2) this.objetivo = this.t0 + Math.ceil((ahora + unidad / 2 - this.t0) / unidad) * unidad
    }
    this.res.aciertos++
    this.res.tiemposMs.push(t)
    // solo las rondas de una nota suman al repaso de notas
    if (!this.paso.intervalos && !r.acorde && !r.escala && !r.melodia && !r.oido) this.res.porClase.push({ clase: r.clase, tiempoMs: t, conError: this.errorEnRonda, conAyuda: this.ayudaEnRonda })
    this.indice++
    this.fin = ahora
    const terminado = this.terminado
    if (!terminado) {
      this.ronda = this.crearRonda(r)
      this.errorEnRonda = false
      this.ayudaEnRonda = false
      this.inicioRonda = ahora
    }
    return { tipo: 'acierto', midi, tiempoMs: t, ...(desvio !== undefined ? { desvioMs: desvio } : {}), rondaCompleta: true, terminado }
  }

  /** Pulso: t0 es el primer tiempo después de la cuenta. Desde ahí cuenta cada acorde. */
  empezarPulso(t0: number) {
    this.t0 = t0
    this.objetivo = t0
    this.iniciarRonda(t0)
  }
  /** Pulso: la grilla de los golpes (un tiempo, o menos en corcheas). Más de media unidad afuera es un error. */
  get unidadMs(): number {
    if (!this.paso.pulso) return 0
    const pulso = 60000 / this.paso.pulso.bpm
    return Math.min(pulso, this.paso.pulso.tiempos * pulso)
  }
  /** Pulso: cuándo tiene que sonar el acorde actual (null antes de empezar). */
  get tiempoObjetivo(): number | null {
    return this.t0 === null ? null : this.objetivo
  }
  /** Pulso: el acorde que viene (null si este es el último). */
  get acordeSiguiente(): NonNullable<Ronda['acorde']> | null {
    if (!this.pedidoSig || this.indice + 1 >= this.paso.rondas) return null
    return this.resolver(this.pedidoSig)
  }
  private resolver(p: AcordePedido) {
    const a = resolverAcorde(p)
    return this.paso.conBajo ? { ...a, bajo: a.raiz, conBajo: true } : a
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
    if (this.paso.acordes) return this.rondaAcorde(anterior, mantener)
    if (this.paso.escalas) return this.rondaEscala(anterior, mantener)
    if (this.paso.oido) return this.rondaOido(anterior, mantener)
    if (this.paso.melodias) return this.rondaMelodia(anterior, mantener)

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

  private igual(x: AcordePedido, a: NonNullable<Ronda['acorde']>) {
    const r = resolverAcorde(x)
    return r.raiz === a.raiz && r.calidad === a.calidad && r.inversion === a.inversion
  }

  /** Qué acorde va en la ronda idx, sabiendo cuál fue el anterior. */
  private elegirPedido(idx: number, ant: NonNullable<Ronda['acorde']> | undefined): AcordePedido {
    const lista = this.paso.acordes!
    const golpes = this.paso.pulso?.golpes ?? 1
    if (this.paso.secuencia) return lista[Math.floor(idx / golpes) % lista.length]
    if (ant && idx % golpes !== 0) return lista.find((x) => this.igual(x, ant))!
    const opciones = ant && lista.length > 1 ? lista.filter((x) => !this.igual(x, ant)) : lista
    return opciones[Math.floor(this.opc.rng() * opciones.length)]
  }

  private rondaAcorde(anterior: Ronda | null, mantener?: Ronda): Ronda {
    const lista = this.paso.acordes!
    let pedido: AcordePedido
    if (mantener?.acorde) pedido = this.paso.secuencia ? this.elegirPedido(this.indice, undefined) : lista.find((x) => this.igual(x, mantener.acorde!))!
    else {
      pedido = this.pedidoSig ?? this.elegirPedido(this.indice, anterior?.acorde)
      if (this.paso.pulso) this.pedidoSig = this.elegirPedido(this.indice + 1, resolverAcorde(pedido))
    }
    const acorde = this.resolver(pedido)
    // ventana donde entra el acorde completo arriba de alguna nota de abajo
    const bajo = acorde.bajo ?? acorde.raiz
    const entra = (v: number[]) => v.some((m) => claseDe(m) === bajo && acorde.clases.every((c) => v.some((x) => x > m && claseDe(x) === c) || (c === bajo && !acorde.conBajo)))
    const candidatos = this.inicios()
    const primero = Math.floor(this.opc.rng() * candidatos.length)
    let ventana = ventanaTeclas(candidatos[primero], this.opc.blancas)
    // a tiempo, el teclado de la pantalla no se mueve si el acorde entra
    const quieta = this.paso.pulso && anterior && anterior.ventana.length && entra(anterior.ventana)
    if (quieta) ventana = anterior.ventana
    else
      for (let k = 0; k < candidatos.length; k++) {
        const v = ventanaTeclas(candidatos[(primero + k) % candidatos.length], this.opc.blancas)
        if (entra(v) && (!anterior || candidatos.length === 1 || v[0] !== anterior.ventana[0])) {
          ventana = v
          break
        }
      }
    return { aceptar: acorde.clases, ventana, pendientes: [], clase: acorde.raiz, acorde, faltan: [...acorde.clases] }
  }

  private rondaEscala(anterior: Ronda | null, mantener?: Ronda): Ronda {
    const lista = this.paso.escalas!.map((e) => clase(e.raiz))
    const opciones = anterior?.escala && lista.length > 1 ? lista.filter((x) => x !== anterior.escala) : lista
    const raiz = mantener?.escala ?? opciones[Math.floor(this.opc.rng() * opciones.length)]
    const candidatos = this.inicios()
    const primero = Math.floor(this.opc.rng() * candidatos.length)
    for (let k = 0; k < candidatos.length; k++) {
      const ventana = ventanaTeclas(candidatos[(primero + k) % candidatos.length], this.opc.blancas)
      const tonicas = ventana.filter((m) => claseDe(m) === raiz && ventana.includes(m + 12))
      if (!tonicas.length) continue
      const referencia = tonicas[0]
      return { aceptar: [raiz], ventana, pendientes: [], clase: raiz, escala: raiz, referencia, exacta: escalaMayor(referencia).slice(1) }
    }
    throw new Error(`Paso ${this.paso.id}: la escala de ${raiz} no entra en el teclado`)
  }

  private rondaMelodia(anterior: Ronda | null, mantener?: Ronda): Ronda {
    const lista = this.paso.melodias!.map((m) => ({ notas: m.notas.map(notaAMidi), ...(m.dedos ? { dedos: m.dedos } : {}) }))
    const misma = (x: { notas: number[] }, y: { notas: number[] }) => x.notas.join() === y.notas.join()
    let melodia = mantener?.melodia
    if (!melodia) {
      if (this.paso.secuencia) melodia = lista[this.indice % lista.length]
      else {
        const opciones = anterior?.melodia && lista.length > 1 ? lista.filter((x) => !misma(x, anterior.melodia!)) : lista
        melodia = opciones[Math.floor(this.opc.rng() * opciones.length)]
      }
    }
    const lo = Math.min(...melodia.notas)
    const hi = Math.max(...melodia.notas)
    // la ventana más centrada que muestre todas las notas
    let inicio = lo
    while (esNegra(inicio)) inicio--
    const opciones: number[] = []
    for (let m = inicio; m > inicio - 24; m--) if (!esNegra(m) && ventanaTeclas(m, this.opc.blancas).at(-1)! >= hi) opciones.push(m)
    if (!opciones.length) throw new Error(`Paso ${this.paso.id}: la melodía no entra en ${this.opc.blancas} blancas`)
    const ventana = ventanaTeclas(opciones[Math.floor((opciones.length - 1) / 2)], this.opc.blancas)
    const exacta = mantener?.melodia ? mantener.exacta! : [...melodia.notas]
    return { aceptar: [claseDe(exacta[0])], ventana, pendientes: [], clase: claseDe(melodia.notas[0]), melodia, exacta }
  }

  private rondaOido(anterior: Ronda | null, mantener?: Ronda): Ronda {
    if (mantener?.oido) return mantener
    const { rng } = this.opc
    const opciones = this.paso.oido!.opciones
    const op: OpcionOido = opciones[Math.floor(rng() * opciones.length)]
    const raices = anterior && this.pool.length > 1 ? this.pool.filter((x) => x !== anterior.clase) : this.pool
    const raiz = raices[Math.floor(rng() * raices.length)]
    let sonido: number[][]
    if (op.acorde) {
      const base = 60 + CLASES_IDX(raiz)
      const s = op.acorde === 'mayor' ? [0, 4, 7] : [0, 3, 7]
      sonido = [s.map((x) => base + x)]
    } else if (op.semitonos) {
      const base = 60 + CLASES_IDX(raiz)
      sonido = [[base], [base + op.semitonos[Math.floor(rng() * op.semitonos.length)]]]
    } else {
      const tonica = PROGRESION_BASE + CLASES_IDX(raiz)
      sonido = op.grados!.map((g) => {
        const a = acordeDeGrado(g, raiz)
        const r = tonica + ((CLASES_IDX(a.raiz) - CLASES_IDX(raiz) + 12) % 12)
        return (a.calidad === 'mayor' ? [0, 4, 7] : [0, 3, 7]).map((x) => r + x)
      })
    }
    return { aceptar: [], ventana: [], pendientes: [], clase: raiz, oido: { sonido, respuesta: op.nombre, opciones: opciones.map((o) => o.nombre) } }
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

export const PROGRESION_BASE = 48 // tónica de las progresiones de oído: octava 3

/** Acorde pedido resuelto a raíz, calidad y notas. */
export function resolverAcorde(a: AcordePedido): NonNullable<Ronda['acorde']> {
  const { raiz, calidad } = a.grado ? acordeDeGrado(a.grado, a.tonalidad!) : { raiz: clase(a.raiz!), calidad: a.calidad! as Calidad }
  const clases = notasAcorde(raiz, calidad)
  const inversion = a.inversion ?? 0
  return {
    raiz,
    calidad,
    inversion,
    clases,
    ...(a.grado ? { grado: a.grado, tonalidad: clase(a.tonalidad!) } : {}),
    ...(a.inversion !== undefined ? { bajo: clases[inversion] } : {}),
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

const CLASES_IDX = (c: Clase) => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].indexOf(c)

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
