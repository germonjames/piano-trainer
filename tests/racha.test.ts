import { describe, expect, it } from 'vitest'
import { calcularRacha } from '../src/core/racha'
import { fechaLocal, inicioSemana, sumarDias } from '../src/core/fechas'

// 2026-12-07 es lunes
describe('fechas', () => {
  it('corta el día a las 4 de la mañana', () => {
    expect(fechaLocal(new Date(2026, 11, 4, 2, 0))).toBe('2026-12-03')
    expect(fechaLocal(new Date(2026, 11, 4, 5, 0))).toBe('2026-12-04')
  })
  it('suma días y encuentra el lunes', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01')
    expect(inicioSemana('2026-12-13')).toBe('2026-12-07')
    expect(inicioSemana('2026-12-07')).toBe('2026-12-07')
  })
})

describe('racha', () => {
  it('cuenta días seguidos con meta cumplida', () => {
    const r = calcularRacha(['2026-12-08', '2026-12-09', '2026-12-10'], '2026-12-10')
    expect(r.dias).toBe(3)
    expect(r.hoyCumplido).toBe(true)
  })
  it('hoy sin cumplir no corta la racha', () => {
    const r = calcularRacha(['2026-12-08', '2026-12-09'], '2026-12-10')
    expect(r.dias).toBe(2)
    expect(r.hoyCumplido).toBe(false)
  })
  it('sin días cumplidos, racha 0', () => {
    expect(calcularRacha([], '2026-12-10').dias).toBe(0)
  })
  it('un día perdido se salva con la gracia de la semana', () => {
    const r = calcularRacha(['2026-12-08', '2026-12-10'], '2026-12-10')
    expect(r.dias).toBe(2)
    expect(r.gracias).toEqual(['2026-12-09'])
    expect(r.graciaDisponibleEstaSemana).toBe(false)
  })
  it('dos días perdidos en la misma semana cortan la racha', () => {
    const r = calcularRacha(['2026-12-08', '2026-12-11', '2026-12-12'], '2026-12-12')
    expect(r.dias).toBe(2)
    expect(r.gracias).toEqual([])
    expect(r.graciaDisponibleEstaSemana).toBe(true)
  })
  it('cada semana tiene su propia gracia', () => {
    // perdido el jueves 3/12 (semana del 30/11) y el miércoles 9/12 (semana del 7/12)
    const f = ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-10']
    const r = calcularRacha(f, '2026-12-10')
    expect(r.dias).toBe(8)
    expect(r.gracias).toEqual(['2026-12-09', '2026-12-03'])
  })
  it('un día perdido ayer y hoy pendiente: la gracia lo cubre', () => {
    const r = calcularRacha(['2026-12-07', '2026-12-08'], '2026-12-10')
    expect(r.dias).toBe(2)
    expect(r.gracias).toEqual(['2026-12-09'])
  })
  it('ayer y anteayer perdidos en la misma semana: racha cortada', () => {
    const r = calcularRacha(['2026-12-07'], '2026-12-10')
    expect(r.dias).toBe(0)
  })
  it('una gracia sin días cumplidos detrás no cuenta', () => {
    const r = calcularRacha(['2026-12-10'], '2026-12-10')
    expect(r.dias).toBe(1)
    expect(r.gracias).toEqual([])
  })
})
