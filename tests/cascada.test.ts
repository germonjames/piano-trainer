import { describe, expect, it } from 'vitest'
import { Cascada, centrarOctava, rangoTeclado } from '../src/core/cascada'

// Do-Mi-Sol juntos, después Re, después Mi
const cancion = [
  { m: 60, t: 0, d: 400 },
  { m: 64, t: 10, d: 400 },
  { m: 67, t: 20, d: 400 },
  { m: 62, t: 500, d: 400 },
  { m: 64, t: 1000, d: 400 },
]

describe('notas que caen: me espera', () => {
  it('agrupa lo que empieza junto y frena hasta que tocás todo el golpe', () => {
    const c = new Cascada(cancion, 'espera')
    expect(c.golpes.map((g) => g.notas)).toEqual([[60, 64, 67], [62], [64]])
    expect(c.tiempo).toBe(-2000)
    c.avanzar(5000)
    expect(c.tiempo).toBe(0) // frenada en el primer golpe
    expect(c.esperando).toBe(true)
    expect(c.esperadas).toEqual([60, 64, 67])
    expect(c.tocar(61).tipo).toBe('error')
    expect(c.tocar(67).tipo).toBe('acierto')
    expect(c.tocar(67).tipo).toBe('repetida')
    c.tocar(60)
    c.tocar(64)
    expect(c.esperadas).toEqual([62])
    c.avanzar(5000)
    expect(c.tiempo).toBe(500)
    c.tocar(62)
    c.tocar(64)
    c.avanzar(5000)
    expect(c.terminado).toBe(true)
    const r = c.resultado()
    expect([r.aciertos, r.errores, r.total, r.mejorRacha, r.precision]).toEqual([5, 1, 5, 5, 100])
  })
  it('se puede adelantar al golpe que llega si falta poco, no si falta mucho', () => {
    const c = new Cascada(cancion, 'espera')
    c.avanzar(500) // faltan 1,5 s: todavía no se marca
    expect(c.esperadas).toEqual([])
    expect(c.tocar(60).tipo).toBe('error')
    c.avanzar(800) // faltan 0,7 s
    expect(c.tocar(60).tipo).toBe('acierto')
  })
})

describe('notas que caen: a tiempo', () => {
  it('cuenta si cae cerca de su tiempo; perfecto si cae muy cerca', () => {
    const c = new Cascada(cancion, 'tiempo')
    c.avanzar(2000 + 30) // 30 ms tarde para el Do
    expect(c.tocar(60)).toMatchObject({ tipo: 'acierto', calidad: 'perfecto', desvioMs: 30 })
    expect(c.tocar(64).tipo).toBe('acierto')
    expect(c.tocar(67).tipo).toBe('acierto')
    c.avanzar(500 - 30 - 150) // 150 ms antes del Re
    expect(c.tocar(62)).toMatchObject({ tipo: 'acierto', calidad: 'bien' })
    expect(c.tocar(71).tipo).toBe('error')
    expect(c.rachaActual).toBe(0)
    c.avanzar(2000) // el Mi se perdió
    expect(c.terminado).toBe(true)
    const r = c.resultado()
    expect([r.aciertos, r.errores, r.perdidas, r.total, r.precision]).toEqual([4, 1, 1, 5, 80])
    expect(r.puntos).toBe(100 * 3 + 50)
  })
  it('la racha multiplica los puntos: x2 desde 10 seguidas', () => {
    const notas = Array.from({ length: 12 }, (_, k) => ({ m: 60, t: k * 500, d: 300 }))
    const c = new Cascada(notas, 'tiempo')
    c.avanzar(2000)
    for (let k = 0; k < 12; k++) {
      c.tocar(60)
      c.avanzar(500)
    }
    expect(c.resultado().puntos).toBe(9 * 100 + 3 * 200)
  })
  it('empezar desde la mitad: lo de antes no cuenta', () => {
    const c = new Cascada(cancion, 'tiempo', { desdeMs: 500 })
    expect(c.tiempo).toBe(-1500)
    c.avanzar(2000)
    c.tocar(62)
    c.avanzar(500)
    c.tocar(64)
    c.avanzar(2000)
    expect(c.resultado()).toMatchObject({ aciertos: 2, total: 2, precision: 100 })
  })
})

describe('teclado para la canción', () => {
  it('mueve de a octava una canción muy aguda o muy grave', () => {
    expect(centrarOctava([{ m: 88, t: 0, d: 1 }, { m: 91, t: 1, d: 1 }]).map((n) => n.m)).toEqual([64, 67])
    expect(centrarOctava([{ m: 60, t: 0, d: 1 }])[0].m).toBe(60)
  })
  it('el teclado empieza en un Do, termina en blanca y tiene al menos dos octavas', () => {
    const [lo, hi] = rangoTeclado([{ m: 62, t: 0, d: 1 }, { m: 66, t: 0, d: 1 }])
    expect(lo % 12).toBe(0)
    expect(hi - lo).toBeGreaterThanOrEqual(24)
    expect([1, 3, 6, 8, 10]).not.toContain(hi % 12)
  })
})
