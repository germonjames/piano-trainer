import { describe, expect, it } from 'vitest'
import { diaAdelantable, diaCumplido, diaDeHoy, estadoDias, proximaLeccion } from '../src/core/planificador'
import type { PlanDia } from '../src/core/tipos'

const plan: PlanDia[] = [1, 2, 3].map((dia) => ({
  dia,
  fase: 1,
  repaso: dia % 7 === 0,
  fecha: '',
  lecciones: dia === 1 ? [{ id: 'L01', titulo: 'a' }, { id: 'L02', titulo: 'b' }] : [{ id: `L0${dia + 1}`, titulo: 'c' }],
}))

describe('planificador', () => {
  it('al empezar solo el día 1 está abierto', () => {
    const e = estadoDias(plan, {}, '2026-12-03')
    expect(e.map((d) => d.estado)).toEqual(['disponible', 'bloqueado', 'bloqueado'])
    expect(diaDeHoy(e).dia).toBe(1)
  })
  it('cumplir el día 1 abre el día 2 recién mañana', () => {
    const hoy = estadoDias(plan, { 1: '2026-12-03' }, '2026-12-03')
    expect(hoy.map((d) => d.estado)).toEqual(['cumplido', 'manana', 'bloqueado'])
    expect(diaDeHoy(hoy).dia).toBe(1)
    const manana = estadoDias(plan, { 1: '2026-12-03' }, '2026-12-04')
    expect(manana[1].estado).toBe('disponible')
    expect(diaDeHoy(manana).dia).toBe(2)
  })
  it('si no se cumple, se repite el mismo día', () => {
    const e = estadoDias(plan, {}, '2026-12-06')
    expect(diaDeHoy(e).dia).toBe(1)
  })
  it('el día se cumple cuando todas sus lecciones cumplen la meta', () => {
    expect(diaCumplido(plan[0], { L01: '2026-12-03' })).toBeNull()
    expect(diaCumplido(plan[0], { L01: '2026-12-03', L02: '2026-12-04' })).toBe('2026-12-04')
  })
  it('la próxima lección es la primera sin cumplir', () => {
    expect(proximaLeccion(plan[0], {})).toBe('L01')
    expect(proximaLeccion(plan[0], { L01: 'x' })).toBe('L02')
    expect(proximaLeccion(plan[0], { L01: 'x', L02: 'y' })).toBe('L01')
  })
})

describe('adelantar un día', () => {
  it('con la meta cumplida hoy, se puede adelantar el día siguiente', () => {
    const e = estadoDias(plan, { 1: '2026-12-03' }, '2026-12-03')
    expect(diaAdelantable(e, {}, '2026-12-03')).toBe(2)
    const ad = estadoDias(plan, { 1: '2026-12-03' }, '2026-12-03', { 2: '2026-12-03' })
    expect(ad[1].estado).toBe('disponible')
    expect(diaDeHoy(ad).dia).toBe(2)
  })
  it('sin la meta cumplida no hay nada para adelantar', () => {
    const e = estadoDias(plan, {}, '2026-12-03')
    expect(diaAdelantable(e, {}, '2026-12-03')).toBeNull()
  })
  it('como máximo un adelanto por día de calendario', () => {
    const e = estadoDias(plan, { 1: '2026-12-03', 2: '2026-12-03' }, '2026-12-03', { 2: '2026-12-03' })
    expect(e[2].estado).toBe('manana')
    expect(diaAdelantable(e, { 2: '2026-12-03' }, '2026-12-03')).toBeNull()
    // al día siguiente vuelve a poder
    const e2 = estadoDias(plan, { 1: '2026-12-03', 2: '2026-12-04' }, '2026-12-04', { 2: '2026-12-03' })
    expect(diaAdelantable(e2, { 2: '2026-12-03' }, '2026-12-04')).toBe(3)
  })
})
