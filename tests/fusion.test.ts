import { describe, expect, it } from 'vitest'
import { fusionar, iguales } from '../src/core/fusion'
import { progresoInicial, type Intento, type Progreso } from '../src/core/progreso'

const intento = (id: string, fecha: string, puntos: number): Intento => ({
  id, fecha, leccionId: 'L01', pasoId: 'mezcla', aciertos: 10, errores: 0, duracionMs: 20000, promedioMs: 2000, puntos, erroresDetalle: [],
})
function celular(): Progreso {
  const p = progresoInicial()
  p.lecciones = { L01: { cumplidaEn: '2026-12-03', introVista: true, mejorPromedioMs: 2100 } }
  p.dias = {}
  p.sesiones = { '2026-12-03': 2 }
  p.fechasMeta = ['2026-12-03']
  p.items = { 'nota:C': { id: 'nota:C', caja: 3, proximo: '2026-12-05', aciertos: 20, errores: 1 } }
  p.intentos = [intento('a', '2026-12-03', 100), intento('b', '2026-12-03', 50)]
  p.insignias = { 'primera-meta': '2026-12-03' }
  p.puntos = 150
  p.ajustes = { ...p.ajustes, tema: 'oscuro' }
  return p
}
function compu(): Progreso {
  const p = progresoInicial()
  p.lecciones = { L01: { cumplidaEn: '2026-12-04', mejorPromedioMs: 1800 }, L02: { cumplidaEn: '2026-12-04' } }
  p.dias = { 1: '2026-12-04' }
  p.adelantos = {}
  p.sesiones = { '2026-12-03': 1, '2026-12-04': 1 }
  p.fechasMeta = ['2026-12-04']
  p.items = { 'nota:C': { id: 'nota:C', caja: 2, proximo: '2026-12-05', aciertos: 5, errores: 0 }, 'nota:F': { id: 'nota:F', caja: 1, proximo: '2026-12-04', aciertos: 3, errores: 1 } }
  p.intentos = [intento('b', '2026-12-03', 50), intento('c', '2026-12-04', 70)]
  p.insignias = { 'primera-meta': '2026-12-04', 'racha-3': '2026-12-04' }
  p.puntos = 120
  return p
}

describe('fusión de progreso entre dispositivos', () => {
  const f = fusionar(celular(), compu())
  it('suma los intentos sin duplicar y recalcula los puntos', () => {
    expect(f.intentos.map((i) => i.id)).toEqual(['a', 'b', 'c'])
    expect(f.puntos).toBe(220)
  })
  it('conserva la fecha más temprana de cada meta, día e insignia', () => {
    expect(f.lecciones.L01).toEqual({ cumplidaEn: '2026-12-03', introVista: true, mejorPromedioMs: 1800 })
    expect(f.lecciones.L02.cumplidaEn).toBe('2026-12-04')
    expect(f.dias[1]).toBe('2026-12-04')
    expect(f.insignias).toEqual({ 'primera-meta': '2026-12-03', 'racha-3': '2026-12-04' })
  })
  it('une fechas de racha y toma el máximo de sesiones por día', () => {
    expect(f.fechasMeta).toEqual(['2026-12-03', '2026-12-04'])
    expect(f.sesiones).toEqual({ '2026-12-03': 2, '2026-12-04': 1 })
  })
  it('en el repaso se queda con el ítem más practicado', () => {
    expect(f.items['nota:C'].aciertos).toBe(20)
    expect(f.items['nota:F']).toBeDefined()
  })
  it('los ajustes son los del dispositivo local', () => {
    expect(f.ajustes.tema).toBe('oscuro')
    expect(fusionar(compu(), celular()).ajustes.tema).toBe('auto')
  })
  it('da lo mismo en cualquier orden y repetirla no cambia nada', () => {
    const g = fusionar(compu(), celular())
    expect(iguales({ ...f, ajustes: g.ajustes }, g)).toBe(true)
    expect(iguales(fusionar(f, f), f)).toBe(true)
    expect(iguales(fusionar(f, compu()), f)).toBe(true)
  })
  it('con un progreso vacío no cambia nada', () => {
    const c = celular()
    expect(iguales(fusionar(c, progresoInicial()), { ...c, adelantos: {} })).toBe(true)
  })
})
