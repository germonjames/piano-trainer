// Lectura de archivos MIDI estándar (.mid): formato 0 y 1, con cambios de tempo.
// Solo interesan las notas: cuándo empiezan, cuánto duran, en qué pista y canal.

export interface NotaMidi {
  midi: number
  inicioMs: number
  durMs: number
  velocidad: number
}

export interface PistaMidi {
  /** Nombre de la pista, si el archivo lo trae. */
  nombre: string
  canal: number
  notas: NotaMidi[]
}

export class ErrorMidi extends Error {}

class Lector {
  i = 0
  private d: Uint8Array
  constructor(d: Uint8Array) {
    this.d = d
  }
  get fin() {
    return this.i >= this.d.length
  }
  byte() {
    if (this.i >= this.d.length) throw new ErrorMidi('El archivo está cortado.')
    return this.d[this.i++]
  }
  u16() {
    return (this.byte() << 8) | this.byte()
  }
  u32() {
    return ((this.byte() << 24) >>> 0) + (this.byte() << 16) + (this.byte() << 8) + this.byte()
  }
  texto(n: number) {
    let s = ''
    for (let k = 0; k < n; k++) s += String.fromCharCode(this.byte())
    return s
  }
  /** Número de largo variable (7 bits por byte). */
  vlq() {
    let v = 0
    for (let k = 0; k < 4; k++) {
      const b = this.byte()
      v = (v << 7) | (b & 0x7f)
      if (!(b & 0x80)) return v
    }
    throw new ErrorMidi('El archivo MIDI está dañado.')
  }
}

interface Evento {
  tick: number
  pista: number
  tipo: 'on' | 'off' | 'tempo' | 'nombre'
  canal?: number
  nota?: number
  velocidad?: number
  usPorNegra?: number
  texto?: string
}

/** Lee el archivo y devuelve sus pistas con notas (separadas por canal). La batería (canal 10) se descarta. */
export function leerSmf(bytes: Uint8Array): PistaMidi[] {
  const r = new Lector(bytes)
  if (bytes.length < 14 || r.texto(4) !== 'MThd') throw new ErrorMidi('No es un archivo MIDI (.mid).')
  const largoCab = r.u32()
  const formato = r.u16()
  const nPistas = r.u16()
  const division = r.u16()
  r.i += largoCab - 6
  if (formato > 1) throw new ErrorMidi('Este tipo de archivo MIDI (formato 2) no se puede leer.')
  if (division & 0x8000) throw new ErrorMidi('Este archivo MIDI usa tiempo SMPTE; exportalo con tiempo musical.')
  const tpq = division

  const eventos: Evento[] = []
  for (let p = 0; p < nPistas && !r.fin; p++) {
    const id = r.texto(4)
    const largo = r.u32()
    const fin = r.i + largo
    if (id !== 'MTrk') {
      r.i = fin
      continue
    }
    let tick = 0
    let estado = 0
    while (r.i < fin) {
      tick += r.vlq()
      let b = r.byte()
      if (b === 0xff) {
        const tipo = r.byte()
        const n = r.vlq()
        if (tipo === 0x51 && n === 3) eventos.push({ tick, pista: p, tipo: 'tempo', usPorNegra: (r.byte() << 16) | (r.byte() << 8) | r.byte() })
        else if (tipo === 0x03) eventos.push({ tick, pista: p, tipo: 'nombre', texto: r.texto(n) })
        else r.i += n
        continue
      }
      if (b === 0xf0 || b === 0xf7) {
        r.i += r.vlq()
        continue
      }
      let d1: number
      if (b & 0x80) {
        estado = b
        d1 = r.byte()
      } else {
        // running status: el byte ya es el primer dato
        if (!estado) throw new ErrorMidi('El archivo MIDI está dañado.')
        d1 = b
        b = estado
      }
      const tipo = b & 0xf0
      const canal = (b & 0x0f) + 1
      if (tipo === 0xc0 || tipo === 0xd0) continue
      const d2 = r.byte()
      if (tipo === 0x90 && d2 > 0) eventos.push({ tick, pista: p, tipo: 'on', canal, nota: d1, velocidad: d2 })
      else if (tipo === 0x80 || tipo === 0x90) eventos.push({ tick, pista: p, tipo: 'off', canal, nota: d1 })
    }
    r.i = fin
  }

  // tempo: de ticks a milisegundos (por defecto, 120 bpm)
  const tempos = eventos.filter((e) => e.tipo === 'tempo').sort((a, b) => a.tick - b.tick)
  const aMs = (tick: number) => {
    let ms = 0
    let desde = 0
    let us = 500_000
    for (const t of tempos) {
      if (t.tick >= tick) break
      ms += ((t.tick - desde) * us) / tpq / 1000
      desde = t.tick
      us = t.usPorNegra!
    }
    return ms + ((tick - desde) * us) / tpq / 1000
  }

  const nombres = new Map<number, string>()
  for (const e of eventos) if (e.tipo === 'nombre' && !nombres.has(e.pista)) nombres.set(e.pista, e.texto!.trim())

  const pistas = new Map<string, PistaMidi>()
  const abiertas = new Map<string, { tick: number; velocidad: number }[]>()
  const ordenados = eventos.filter((e) => e.tipo === 'on' || e.tipo === 'off').sort((a, b) => a.tick - b.tick || (a.tipo === 'off' ? -1 : 1))
  for (const e of ordenados) {
    if (e.canal === 10) continue
    const clave = `${e.pista}:${e.canal}`
    const claveNota = `${clave}:${e.nota}`
    if (e.tipo === 'on') {
      const lista = abiertas.get(claveNota) ?? []
      lista.push({ tick: e.tick, velocidad: e.velocidad! })
      abiertas.set(claveNota, lista)
      continue
    }
    const inicio = abiertas.get(claveNota)?.shift()
    if (!inicio) continue
    let pista = pistas.get(clave)
    if (!pista) {
      pista = { nombre: nombres.get(e.pista) ?? '', canal: e.canal!, notas: [] }
      pistas.set(clave, pista)
    }
    const inicioMs = aMs(inicio.tick)
    pista.notas.push({ midi: e.nota!, inicioMs, durMs: Math.max(1, aMs(e.tick) - inicioMs), velocidad: inicio.velocidad })
  }
  const r2 = [...pistas.values()].filter((p) => p.notas.length)
  for (const p of r2) p.notas.sort((a, b) => a.inicioMs - b.inicioMs || b.midi - a.midi)
  return r2
}
