import { describe, expect, it } from 'vitest'
import { completarSesion, pasoDeRepaso, progresoInicial, registrarPaso, validarImportado } from '../src/core/progreso'
import type { Resultado } from '../src/core/motor'
import type { Leccion, PlanDia } from '../src/core/tipos'

const plan: PlanDia[] = [
  { dia: 1, fase: 1, repaso: false, fecha: '2026-12-03', lecciones: [{ id: 'L01', titulo: 'a' }, { id: 'L02', titulo: 'b' }] },
  { dia: 2, fase: 1, repaso: false, fecha: '2026-12-04', lecciones: [{ id: 'L03', titulo: 'c' }] },
]
const leccion = (id: string, introduce: string[]): Leccion => ({
  id, dia: 1, fase: 1, titulo: id, minutos: 4,
  intro: { texto: 'x', ejemplo: { notas: ['C4'], bpm: 80 } },
  pasos: [{ id: 'mezcla', tipo: 'mezcla', consigna: '', objetivos: ['C'], rondas: 3 }],
  meta: { paso: 'mezcla', maxPromedioS: 3, maxErrores: 1 },
  introduce,
})
const res = (tiempos: number[], errores = 0, clase: 'C' | 'F' = 'C'): Resultado => ({
  pasoId: 'mezcla', aciertos: tiempos.length, errores, tiemposMs: tiempos, erroresDetalle: [], duracionMs: tiempos.reduce((a, b) => a + b, 0), ayudas: 0,
  porClase: tiempos.map((t) => ({ clase, tiempoMs: t, conError: false, conAyuda: false })),
})
const L1 = leccion('L01', ['nota:C'])
const L2 = leccion('L02', ['nota:F'])
const hoy = '2026-12-03'

describe('progreso', () => {
  it('meta cumplida: marca la lección, suma puntos, crea ítems y cuenta para la racha', () => {
    const r = registrarPaso(progresoInicial(), { leccion: L1, paso: L1.pasos[0], resultado: res([2000, 2000, 2000]), hoy, plan })
    expect(r.evaluacion?.cumplida).toBe(true)
    expect(r.progreso.lecciones.L01.cumplidaEn).toBe(hoy)
    expect(r.progreso.fechasMeta).toEqual([hoy])
    expect(r.puntos).toBe(45)
    expect(r.progreso.items['nota:C'].caja).toBe(4) // tres respuestas rápidas
    expect(r.nuevasInsignias).toContain('primera-meta')
    expect(r.progreso.dias[1]).toBeUndefined() // falta L02
  })
  it('meta no cumplida: no cuenta para la racha pero guarda el intento y los puntos', () => {
    const r = registrarPaso(progresoInicial(), { leccion: L1, paso: L1.pasos[0], resultado: res([5000, 5000, 5000], 3), hoy, plan })
    expect(r.evaluacion?.cumplida).toBe(false)
    expect(r.progreso.fechasMeta).toEqual([])
    expect(r.progreso.lecciones.L01.cumplidaEn).toBeUndefined()
    expect(r.progreso.intentos[0].metaCumplida).toBe(false)
    expect(r.puntos).toBeGreaterThan(0)
  })
  it('cumplir todas las lecciones del día cumple el día', () => {
    let p = registrarPaso(progresoInicial(), { leccion: L1, paso: L1.pasos[0], resultado: res([2000]), hoy, plan }).progreso
    p = registrarPaso(p, { leccion: L2, paso: L2.pasos[0], resultado: res([2000], 0, 'F'), hoy, plan }).progreso
    expect(p.dias[1]).toBe(hoy)
  })
  it('mejor marca personal da insignia', () => {
    let p = registrarPaso(progresoInicial(), { leccion: L1, paso: L1.pasos[0], resultado: res([2500]), hoy, plan }).progreso
    const r = registrarPaso(p, { leccion: L1, paso: L1.pasos[0], resultado: res([1500]), hoy: '2026-12-04', plan })
    expect(r.nuevaMarca).toBe(true)
    expect(r.nuevasInsignias).toContain('marca-L01')
    p = r.progreso
    expect(p.lecciones.L01.mejorPromedioMs).toBe(1500)
    expect(p.lecciones.L01.cumplidaEn).toBe(hoy)
  })
  it('el paso de repaso no cumple metas', () => {
    const r = registrarPaso(progresoInicial(), { leccion: L1, paso: L1.pasos[0], resultado: res([1000]), hoy, plan, esRepaso: true })
    expect(r.evaluacion).toBeUndefined()
    expect(r.progreso.fechasMeta).toEqual([])
  })
  it('cuenta hasta 3 sesiones por día', () => {
    let p = progresoInicial()
    for (let i = 0; i < 5; i++) p = completarSesion(p, hoy)
    expect(p.sesiones[hoy]).toBe(3)
  })
  it('arma el repaso con los ítems guardados', () => {
    expect(pasoDeRepaso(progresoInicial(), hoy)).toBeNull()
    const p = registrarPaso(progresoInicial(), { leccion: L1, paso: L1.pasos[0], resultado: res([2000]), hoy, plan }).progreso
    expect(pasoDeRepaso(p, hoy)?.objetivos).toEqual(['C'])
  })
  it('valida archivos importados', () => {
    expect(typeof validarImportado({ hola: 1 })).toBe('string')
    expect(typeof validarImportado({ ...progresoInicial(), version: 99 })).toBe('string')
    const ok = validarImportado({ app: 'piano-trainer', progreso: progresoInicial() })
    expect(typeof ok).toBe('object')
  })
})

describe('repaso con ayuda', () => {
  it('una respuesta rápida pero con ayuda no sube de caja, igual que una lenta', () => {
    const resultado: Resultado = { ...res([500]), ayudas: 1, porClase: [{ clase: 'C', tiempoMs: 500, conError: false, conAyuda: true }] }
    const r = registrarPaso(progresoInicial(), { leccion: L1, paso: L1.pasos[0], resultado, hoy, plan })
    expect(r.progreso.items['nota:C'].caja).toBe(1)
    expect(r.progreso.intentos[0].ayudas).toBe(1)
  })
})
