// Teclado MIDI por USB (Web MIDI). Funciona en Chrome y Edge (compu y Android); Safari no lo tiene.

export type Estado = 'sin-soporte' | 'apagado' | 'pidiendo' | 'sin-permiso' | 'sin-teclado' | 'conectado'
export interface EstadoMidi {
  estado: Estado
  teclados: string[]
}

export interface MensajeNota {
  nota: number
  /** true al apretar, false al soltar. */
  on: boolean
  velocidad: number
}

/** Lee un mensaje MIDI. Solo interesan Note On y Note Off; Note On con velocidad 0 es soltar. */
export function leerMensaje(data: ArrayLike<number>): MensajeNota | null {
  if (data.length < 3) return null
  const tipo = data[0] & 0xf0
  const nota = data[1]
  const velocidad = data[2]
  if (nota > 127) return null
  if (tipo === 0x90) return { nota, on: velocidad > 0, velocidad }
  if (tipo === 0x80) return { nota, on: false, velocidad }
  return null
}

const CLAVE = 'piano-midi'
const CLAVE_SONAR = 'piano-midi-sonar'

/** Si la app toca las notas del teclado. No, cuando el teclado tiene su propio parlante. */
export function appSuenaConTeclado(): boolean {
  return typeof localStorage === 'undefined' || localStorage.getItem(CLAVE_SONAR) !== '0'
}
export function setAppSuenaConTeclado(v: boolean) {
  localStorage.setItem(CLAVE_SONAR, v ? '1' : '0')
}
let estado: EstadoMidi = { estado: hayMidi() ? 'apagado' : 'sin-soporte', teclados: [] }
let acceso: MIDIAccess | null = null
const alNota = new Set<(m: MensajeNota) => void>()
const alEstado = new Set<(e: EstadoMidi) => void>()
/** Lo que pasa con una nota cuando ningún ejercicio la está escuchando (que suene). */
let porDefecto: ((m: MensajeNota) => void) | null = null

function hayMidi() {
  return typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator
}

function cambiar(e: EstadoMidi) {
  estado = e
  alEstado.forEach((f) => f(e))
}

function escuchar(a: MIDIAccess) {
  const teclados: string[] = []
  a.inputs.forEach((entrada) => {
    if (entrada.state === 'disconnected') return
    teclados.push(entrada.name || 'Teclado MIDI')
    entrada.onmidimessage = (ev) => {
      const m = ev.data && leerMensaje(ev.data)
      if (!m) return
      if (alNota.size) alNota.forEach((f) => f(m))
      else porDefecto?.(m)
    }
  })
  cambiar({ estado: teclados.length ? 'conectado' : 'sin-teclado', teclados })
}

/** Pide permiso y empieza a escuchar todos los teclados (también los que se enchufen después). */
export async function activarMidi(): Promise<EstadoMidi> {
  if (!hayMidi()) return estado
  localStorage.setItem(CLAVE, '1')
  if (acceso) {
    escuchar(acceso)
    return estado
  }
  cambiar({ estado: 'pidiendo', teclados: [] })
  try {
    acceso = await navigator.requestMIDIAccess()
  } catch {
    cambiar({ estado: 'sin-permiso', teclados: [] })
    return estado
  }
  acceso.onstatechange = () => escuchar(acceso!)
  escuchar(acceso)
  return estado
}

export function apagarMidi() {
  localStorage.removeItem(CLAVE)
  acceso?.inputs.forEach((e) => (e.onmidimessage = null))
  if (acceso) acceso.onstatechange = null
  acceso = null
  cambiar({ estado: hayMidi() ? 'apagado' : 'sin-soporte', teclados: [] })
}

/** Al abrir la app: si ya se había activado en este dispositivo, reconecta sin preguntar. */
export function reconectarMidi() {
  if (hayMidi() && localStorage.getItem(CLAVE) === '1') void activarMidi()
}

export function estadoMidi(): EstadoMidi {
  return estado
}

export function alTocarMidi(f: (m: MensajeNota) => void): () => void {
  alNota.add(f)
  return () => alNota.delete(f)
}

export function midiPorDefecto(f: (m: MensajeNota) => void) {
  porDefecto = f
}

export function alCambiarMidi(f: (e: EstadoMidi) => void): () => void {
  alEstado.add(f)
  return () => alEstado.delete(f)
}
