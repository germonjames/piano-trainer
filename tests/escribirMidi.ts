// Arma archivos .mid chicos para las pruebas (unitarias y e2e).

const vlq = (n: number) => {
  const b = [n & 0x7f]
  while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80)
  return b
}
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]

export interface NotaPrueba {
  nota: number
  /** en negras */
  inicio: number
  dur: number
  canal?: number
}

/** Una pista: nombre opcional, tempo opcional y notas (en negras; 480 ticks por negra). */
export function pista(notas: NotaPrueba[], o: { nombre?: string; bpm?: number; runningStatus?: boolean } = {}): number[] {
  const ev: { tick: number; bytes: number[] }[] = []
  if (o.nombre) ev.push({ tick: 0, bytes: [0xff, 0x03, ...vlq(o.nombre.length), ...[...o.nombre].map((c) => c.charCodeAt(0))] })
  if (o.bpm) {
    const us = Math.round(60_000_000 / o.bpm)
    ev.push({ tick: 0, bytes: [0xff, 0x51, 0x03, (us >> 16) & 255, (us >> 8) & 255, us & 255] })
  }
  for (const n of notas) {
    const c = (n.canal ?? 1) - 1
    ev.push({ tick: Math.round(n.inicio * 480), bytes: [0x90 | c, n.nota, 100] })
    // apagar como Note On con velocidad 0, el modo más común
    ev.push({ tick: Math.round((n.inicio + n.dur) * 480), bytes: [0x90 | c, n.nota, 0] })
  }
  ev.sort((a, b) => a.tick - b.tick || (a.bytes[2] === 0 ? -1 : 1))
  const datos: number[] = []
  let tick = 0
  let estado = 0
  for (const e of ev) {
    datos.push(...vlq(e.tick - tick))
    tick = e.tick
    if (o.runningStatus && e.bytes[0] === estado && e.bytes[0] < 0xf0) datos.push(...e.bytes.slice(1))
    else datos.push(...e.bytes)
    if (e.bytes[0] < 0xf0) estado = e.bytes[0]
  }
  datos.push(0x00, 0xff, 0x2f, 0x00)
  return [...[...'MTrk'].map((c) => c.charCodeAt(0)), ...u32(datos.length), ...datos]
}

export function archivoMidi(pistas: number[][]): Uint8Array {
  const cab = [...[...'MThd'].map((c) => c.charCodeAt(0)), ...u32(6), 0, pistas.length > 1 ? 1 : 0, 0, pistas.length, 0x01, 0xe0]
  return new Uint8Array([...cab, ...pistas.flat()])
}

/** "Oda a la alegría" (dominio público), las dos primeras frases, en negras. */
export const ODA = [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62]
export function odaMidi(): Uint8Array {
  const mel = ODA.map((nota, k) => ({ nota, inicio: k + (k >= 8 ? 1 : 0), dur: k === 7 ? 0.5 : 0.9 }))
  const acordes = [48, 52, 55].map((nota) => ({ nota, inicio: 0, dur: 4, canal: 2 }))
  const bateria = [{ nota: 36, inicio: 0, dur: 0.5, canal: 10 }]
  return archivoMidi([pista([], { bpm: 120, nombre: 'Tempo' }), pista(mel, { nombre: 'Melodia' }), pista([...acordes, ...bateria], { nombre: 'Acordes', runningStatus: true })])
}
