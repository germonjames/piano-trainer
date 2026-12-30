// Piano muestreado: 11 muestras (Do y Fa♯ de cada octava) y el resto por cambio de tono.
const MUESTRAS: Record<number, string> = {
  36: 'C2', 42: 'Fs2', 48: 'C3', 54: 'Fs3', 60: 'C4', 66: 'Fs4', 72: 'C5', 78: 'Fs5', 84: 'C6', 90: 'Fs6', 96: 'C7',
}
const BASES = Object.keys(MUESTRAS).map(Number)

let ctx: AudioContext | null = null
let salida: GainNode | null = null
const buffers = new Map<number, AudioBuffer>()
let carga: Promise<void> | null = null
let silencio = false

// Para notar un contexto trabado: el reloj del audio tiene que avanzar con el reloj de la página.
let ultimo: { reloj: number; t: number } | null = null
let despertando = 0
let creado = 0

function crear(): AudioContext {
  const viejo = ctx
  // En iPhone, "playback" hace que suene aunque el interruptor de silencio esté activado (Safari 16.4+).
  const nav = navigator as Navigator & { audioSession?: { type: string } }
  if (nav.audioSession) {
    try {
      nav.audioSession.type = 'playback'
    } catch {
      /* sin soporte */
    }
  }
  ctx = new AudioContext({ latencyHint: 'interactive' })
  salida = ctx.createGain()
  salida.gain.value = 0.9
  salida.connect(ctx.destination)
  creado = performance.now()
  despertando = 0
  ultimo = null
  if (ctx.state !== 'running') void ctx.resume().catch(() => {})
  if (viejo && viejo.state !== 'closed') void viejo.close().catch(() => {})
  return ctx
}

/**
 * El contexto de audio, listo para sonar. Si quedó dormido lo despierta y, si no se despierta o quedó
 * mudo (pasa en el celular después de bloquear la pantalla, una llamada o cambiar de app), lo reemplaza
 * por uno nuevo. Las muestras ya cargadas sirven para el nuevo.
 */
function contexto(): AudioContext {
  const ahora = performance.now()
  const puedeReemplazar = ahora - creado > 2000
  if (!ctx || ctx.state === 'closed') crear()
  else if (ctx.state !== 'running') {
    // "suspended" o "interrupted" (iPhone)
    if (despertando && ahora - despertando > 600 && puedeReemplazar) crear()
    else {
      if (!despertando) despertando = ahora
      const c = ctx
      void c.resume().then(
        () => {
          if (c === ctx && c.state === 'running') despertando = 0
        },
        () => {},
      )
    }
  } else {
    despertando = 0
    const pasoReloj = ultimo ? ahora - ultimo.reloj : 0
    // corriendo, pero el reloj del audio casi no avanzó: está trabado aunque diga "running"
    if (ultimo && pasoReloj > 1000 && (ctx.currentTime - ultimo.t) * 1000 < pasoReloj / 4 && puedeReemplazar) crear()
  }
  const c = ctx!
  ultimo = c.state === 'running' ? { reloj: ahora, t: c.currentTime } : null
  return c
}

/** Despierta el audio con cada toque: los navegadores solo lo dejan arrancar después de un gesto. */
export function desbloquearConGestos() {
  const despertar = () => {
    if (ctx && ctx.state !== 'running') contexto()
  }
  for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(ev, despertar, { capture: true, passive: true })
}

async function cargarMuestras(c: AudioContext) {
  const faltan = BASES.filter((m) => !buffers.has(m))
  const r = await Promise.allSettled(
    faltan.map(async (m) => {
      const resp = await fetch(`${import.meta.env.BASE_URL}audio/${MUESTRAS[m]}.mp3`)
      if (!resp.ok) throw new Error(`audio ${resp.status}`)
      buffers.set(m, await c.decodeAudioData(await resp.arrayBuffer()))
    }),
  )
  if (r.some((x) => x.status === 'rejected')) throw new Error('faltan muestras')
}

/** Carga las muestras. Llamar después de un toque del usuario. Si falla (sin conexión), reintenta la próxima vez. */
export function prepararAudio(): Promise<void> {
  const c = contexto()
  carga ??= cargarMuestras(c).catch(() => {
    carga = null
  })
  return carga
}

/** Para Ajustes: cómo está el audio. */
export function estadoAudio(): { estado: string; muestras: number; total: number } {
  return { estado: ctx?.state ?? 'sin-iniciar', muestras: buffers.size, total: BASES.length }
}

export function setSilencio(v: boolean) {
  silencio = v
}

export function estaListo() {
  return buffers.size === BASES.length
}

/** La muestra cargada más cercana (si alguna no cargó, se usa la de al lado). */
function cercana(midi: number): number | null {
  let mejor: number | null = null
  for (const b of buffers.keys()) if (mejor === null || Math.abs(b - midi) < Math.abs(mejor - midi)) mejor = b
  return mejor
}

interface Opciones {
  cuando?: number
  duracion?: number
  volumen?: number
  /** Sonido apagado y desafinado para los errores. */
  error?: boolean
}

export function tocarNota(midi: number, o: Opciones = {}) {
  if (silencio) return
  const c = contexto()
  if (!salida) return
  const base = cercana(midi)
  const t = c.currentTime + (o.cuando ?? 0)
  const dur = o.duracion ?? 1.6
  if (base === null) {
    // las muestras todavía no llegaron: un tono sintetizado, para que nunca quede mudo
    void prepararAudio()
    return tonoDeRespaldo(midi, t, Math.min(dur, 1), o.volumen ?? 0.8)
  }
  const buf = buffers.get(base)!
  const src = c.createBufferSource()
  src.buffer = buf
  src.playbackRate.value = Math.pow(2, (midi - base) / 12)
  const g = c.createGain()
  const vol = o.volumen ?? 0.8
  g.gain.setValueAtTime(vol, t)
  g.gain.setTargetAtTime(0, t + dur, 0.15)
  if (o.error) {
    src.detune.value = -60
    const f = c.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 500
    src.connect(f).connect(g)
    g.gain.setValueAtTime(vol * 0.7, t)
    g.gain.setTargetAtTime(0, t + 0.12, 0.05)
    zumbido(t)
  } else {
    src.connect(g)
  }
  g.connect(salida)
  src.start(t)
  src.stop(t + dur + 1)
}

function tonoDeRespaldo(midi: number, t: number, dur: number, vol: number) {
  const c = contexto()
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = 'triangle'
  o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol * 0.5, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(salida!)
  o.start(t)
  o.stop(t + dur + 0.05)
}

/** Golpe grave y corto que marca el error. */
function zumbido(t: number) {
  const c = contexto()
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = 'square'
  o.frequency.setValueAtTime(110, t)
  o.frequency.exponentialRampToValueAtTime(70, t + 0.18)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.12, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
  o.connect(g).connect(salida!)
  o.start(t)
  o.stop(t + 0.25)
}

/** Toca una secuencia (ejemplo de la explicación). */
export function tocarSecuencia(midis: number[], bpm: number) {
  const paso = 60 / bpm
  midis.forEach((m, i) => tocarNota(m, { cuando: i * paso, duracion: paso * 1.2 }))
  return midis.length * paso * 1000
}

/** Pasos seguidos; cada paso puede ser una nota o varias juntas (un acorde). */
export function tocarPasos(pasos: number[][], bpm: number) {
  const paso = 60 / bpm
  pasos.forEach((g, i) => g.forEach((m) => tocarNota(m, { cuando: i * paso, duracion: paso * 1.2 })))
  return pasos.length * paso * 1000
}

/** Una frase como suena en la canción (tiempos en ms desde la primera nota). lento: 1 normal, más es más lento. Devuelve cuánto dura en ms. */
export function tocarFrase(notas: number[], tiemposMs?: number[], durMs?: number[], lento = 1) {
  const paso = 600
  notas.forEach((m, k) =>
    tocarNota(m, { cuando: ((tiemposMs?.[k] ?? k * paso) * lento) / 1000, duracion: Math.max(0.3, Math.min(2, ((durMs?.[k] ?? paso * 0.9) * lento) / 1000)) }),
  )
  const k = notas.length - 1
  return ((tiemposMs?.[k] ?? k * paso) + (durMs?.[k] ?? paso)) * lento
}

/** Sonido corto de acierto: la nota y su octava suave. */
export function sonidoAcierto(midi: number) {
  tocarNota(midi, { duracion: 0.9 })
}

/** Clic del metrónomo en un momento de performance.now(). Suena aunque la app esté en silencio: con un teclado que tiene parlante, se silencian las notas pero el pulso hace falta. */
/**
 * El tiempo del contexto de audio en que hay que programar un sonido para que SE OIGA en cuandoMs (reloj de performance.now()).
 * Lo que se programa en currentTime sale por el parlante más tarde (latencia de salida; con auriculares bluetooth, 0,2 s o más).
 */
export function tiempoDeAudio(c: AudioContext, cuandoMs: number): number {
  // la demora de salida: cuánto va adelantado el reloj del audio respecto de lo que ya sale por el parlante
  const ts = c.getOutputTimestamp?.()
  const medida = ts && ts.contextTime ? c.currentTime - ts.contextTime : NaN
  const latencia = Number.isFinite(medida) && medida >= 0 && medida <= 0.5 ? medida : Math.min(0.5, (c.outputLatency || 0) + (c.baseLatency || 0))
  return c.currentTime + (cuandoMs - performance.now()) / 1000 - latencia
}

function clic(cuandoMs: number, fuerte: boolean) {
  const c = contexto()
  if (!salida) return
  const t = Math.max(c.currentTime, tiempoDeAudio(c, cuandoMs))
  const o = c.createOscillator()
  const g = c.createGain()
  o.frequency.value = fuerte ? 1760 : 1100
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(fuerte ? 0.5 : 0.3, t + 0.002)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06)
  o.connect(g).connect(salida)
  o.start(t)
  o.stop(t + 0.08)
}

/** Metrónomo: un clic cada pulsoMs desde `desde` (performance.now()). fuerte(n) marca los acentos. Devuelve cómo pararlo. */
export function metronomo(desde: number, pulsoMs: number, fuerte: (n: number) => boolean): () => void {
  let n = 0
  const programar = () => {
    const ahora = performance.now()
    while (desde + n * pulsoMs < ahora + 500) {
      const t = desde + n * pulsoMs
      if (t >= ahora - 15) clic(t, fuerte(n))
      n++
    }
  }
  programar()
  const id = setInterval(programar, 50)
  return () => clearInterval(id)
}
