import type { PlanDia } from './tipos'

export type EstadoDia = 'cumplido' | 'disponible' | 'manana' | 'bloqueado'

export interface DiaConEstado extends PlanDia {
  estado: EstadoDia
}

/**
 * Día 1 siempre disponible. El día n se abre cuando se cumplió el día n-1
 * en una fecha anterior a hoy, o antes si el usuario eligió adelantarlo.
 * adelantos: día -> fecha en que se adelantó.
 */
export function estadoDias(plan: PlanDia[], diasCumplidos: Record<number, string>, hoy: string, adelantos: Record<number, string> = {}): DiaConEstado[] {
  return plan.map((d) => {
    if (diasCumplidos[d.dia]) return { ...d, estado: 'cumplido' }
    if (d.dia === 1) return { ...d, estado: 'disponible' }
    const prev = diasCumplidos[d.dia - 1]
    if (!prev) return { ...d, estado: 'bloqueado' }
    return { ...d, estado: prev < hoy || adelantos[d.dia] ? 'disponible' : 'manana' }
  })
}

/**
 * Día que se puede adelantar hoy, o null. Como máximo un adelanto por día de calendario,
 * para no hacer una fase entera en una tarde.
 */
export function diaAdelantable(estados: DiaConEstado[], adelantos: Record<number, string>, hoy: string): number | null {
  if (Object.values(adelantos).includes(hoy)) return null
  return estados.find((d) => d.estado === 'manana')?.dia ?? null
}

/** El día que se muestra en la pantalla de inicio. */
export function diaDeHoy(estados: DiaConEstado[]): DiaConEstado {
  const abierto = estados.find((d) => d.estado === 'disponible')
  if (abierto) return abierto
  const cumplidos = estados.filter((d) => d.estado === 'cumplido')
  return cumplidos[cumplidos.length - 1] ?? estados[0]
}

/** Día cumplido cuando todas sus lecciones cumplieron la meta. */
export function diaCumplido(dia: PlanDia, leccionesCumplidas: Record<string, string>): string | null {
  const fechas = dia.lecciones.map((l) => leccionesCumplidas[l.id])
  if (fechas.some((f) => !f)) return null
  return fechas.sort()[fechas.length - 1]!
}

/** Primera lección del día sin cumplir, o la primera si ya están todas. */
export function proximaLeccion(dia: PlanDia, leccionesCumplidas: Record<string, string>): string {
  return (dia.lecciones.find((l) => !leccionesCumplidas[l.id]) ?? dia.lecciones[0]).id
}
