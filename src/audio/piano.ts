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

function contexto(): AudioContext {
  if (!ctx) {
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
  }
  return ctx
}

/** Carga las muestras. Llamar después de un toque del usuario. */
export function prepararAudio(): Promise<void> {
  const c = contexto()
  if (c.state === 'suspended') void c.resume()
  carga ??= Promise.all(
    BASES.map(async (m) => {
      const r = await fetch(`${import.meta.env.BASE_URL}audio/${MUESTRAS[m]}.mp3`)
      const buf = await c.decodeAudioData(await r.arrayBuffer())
      buffers.set(m, buf)
    }),
  ).then(() => undefined)
  return carga
}

export function setSilencio(v: boolean) {
  silencio = v
}

export function estaListo() {
  return buffers.size === BASES.length
}

function cercana(midi: number): number {
  return BASES.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a))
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
  if (c.state === 'suspended') void c.resume()
  const base = cercana(midi)
  const buf = buffers.get(base)
  if (!buf || !salida) return
  const t = c.currentTime + (o.cuando ?? 0)
  const dur = o.duracion ?? 1.6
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

/** Sonido corto de acierto: la nota y su octava suave. */
export function sonidoAcierto(midi: number) {
  tocarNota(midi, { duracion: 0.9 })
}

/** Clic del metrónomo en un momento de performance.now(). Suena aunque la app esté en silencio: con un teclado que tiene parlante, se silencian las notas pero el pulso hace falta. */
function clic(cuandoMs: number, fuerte: boolean) {
  const c = contexto()
  if (c.state === 'suspended') void c.resume()
  if (!salida) return
  const t = Math.max(c.currentTime, c.currentTime + (cuandoMs - performance.now()) / 1000)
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
    while (desde + n * pulsoMs < ahora + 200) {
      const t = desde + n * pulsoMs
      if (t >= ahora - 15) clic(t, fuerte(n))
      n++
    }
  }
  programar()
  const id = setInterval(programar, 50)
  return () => clearInterval(id)
}
