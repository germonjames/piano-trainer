// El audio se recupera solo: contexto dormido, interrumpido (iPhone), trabado o muestras que no cargaron.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let reloj = 0
const contextos: FakeContext[] = []

class Nodo {
  gain = { value: 1, setValueAtTime() {}, setTargetAtTime() {}, exponentialRampToValueAtTime() {} }
  frequency = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }
  playbackRate = { value: 1 }
  detune = { value: 0 }
  buffer: unknown = null
  type = ''
  constructor(private ctx: FakeContext, private tipo: string) {}
  connect(n: Nodo) {
    return n
  }
  start() {
    this.ctx.sonidos.push(this.tipo)
  }
  stop() {}
}

class FakeContext {
  state: string = 'suspended'
  /** Si es false, resume() no despierta (contexto que el sistema dejó inutilizable). */
  despierta = true
  trabado = false
  inicio = reloj
  sonidos: string[] = []
  destination = {}
  constructor() {
    contextos.push(this)
  }
  get currentTime() {
    return this.trabado ? 0.5 : (reloj - this.inicio) / 1000
  }
  async resume() {
    if (this.despierta) this.state = 'running'
  }
  async close() {
    this.state = 'closed'
  }
  createGain() {
    return new Nodo(this, 'gain')
  }
  createOscillator() {
    return new Nodo(this, 'tono')
  }
  createBufferSource() {
    return new Nodo(this, 'muestra')
  }
  createBiquadFilter() {
    return new Nodo(this, 'filtro')
  }
  async decodeAudioData() {
    return { muestra: true }
  }
}

let fetchFalla = false
const tic = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  vi.resetModules()
  contextos.length = 0
  reloj = 10_000
  fetchFalla = false
  vi.stubGlobal('AudioContext', FakeContext)
  vi.stubGlobal('navigator', {})
  vi.stubGlobal('performance', { now: () => reloj })
  vi.stubGlobal('fetch', async () => {
    if (fetchFalla) throw new Error('sin conexión')
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }
  })
})
afterEach(() => vi.unstubAllGlobals())

const cargar = async () => {
  const a = await import('../src/audio/piano')
  await a.prepararAudio()
  await tic()
  return a
}

describe('audio que se recupera solo', () => {
  it('suena con las muestras cargadas', async () => {
    const a = await cargar()
    reloj += 100
    a.tocarNota(60)
    expect(contextos).toHaveLength(1)
    expect(contextos[0].sonidos).toContain('muestra')
  })

  it('si el contexto se durmió, lo despierta al tocar', async () => {
    const a = await cargar()
    contextos[0].state = 'suspended'
    reloj += 5000
    a.tocarNota(60)
    await tic()
    expect(contextos[0].state).toBe('running')
    expect(contextos).toHaveLength(1)
  })

  it('si quedó interrumpido y no despierta (iPhone después de una llamada), crea uno nuevo', async () => {
    const a = await cargar()
    const viejo = contextos[0]
    viejo.state = 'interrupted'
    viejo.despierta = false
    reloj += 5000
    a.tocarNota(60)
    await tic()
    expect(contextos).toHaveLength(1)
    reloj += 700
    a.tocarNota(62)
    await tic()
    expect(contextos).toHaveLength(2)
    expect(viejo.state).toBe('closed')
    expect(contextos[1].state).toBe('running')
    expect(contextos[1].sonidos).toContain('muestra') // las muestras sirven para el nuevo
  })

  it('si dice "running" pero el reloj del audio no avanza, lo reemplaza', async () => {
    const a = await cargar()
    reloj += 3000
    a.tocarNota(60)
    contextos[0].trabado = true
    reloj += 2000
    a.tocarNota(60)
    expect(contextos).toHaveLength(2)
    expect(contextos[1].sonidos).toContain('muestra')
  })

  it('no reemplaza un contexto sano por tocar seguido o después de una pausa', async () => {
    const a = await cargar()
    for (let i = 0; i < 20; i++) {
      reloj += 1500
      a.tocarNota(60)
    }
    expect(contextos).toHaveLength(1)
  })

  it('si las muestras no cargaron, suena un tono y reintenta la carga', async () => {
    fetchFalla = true
    const a = await cargar()
    expect(a.estadoAudio().muestras).toBe(0)
    fetchFalla = false // vuelve la conexión
    a.tocarNota(60)
    expect(contextos[0].sonidos).toContain('tono')
    await tic()
    await tic()
    expect(a.estadoAudio()).toMatchObject({ muestras: 11, total: 11 })
    a.tocarNota(60)
    expect(contextos[0].sonidos).toContain('muestra')
  })

  it('en silencio no suena nada', async () => {
    const a = await cargar()
    a.setSilencio(true)
    a.tocarNota(60)
    expect(contextos[0].sonidos).toHaveLength(0)
  })
})
