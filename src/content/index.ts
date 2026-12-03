import type { Leccion, PlanDia } from '../core/tipos'
import planJson from './plan.json'
import pistasJson from './pistas.json'

const modulos = import.meta.glob<Leccion>('./dia-*/leccion-*.json', { eager: true, import: 'default' })

export const lecciones: Record<string, Leccion> = Object.fromEntries(Object.values(modulos).map((l) => [l.id, l]))
export const plan: PlanDia[] = planJson.dias as PlanDia[]
export const inicioPlan: string = planJson.inicio
export const pistas: Record<string, string> = pistasJson

/** Orden de las lecciones según el plan. */
export const ordenLecciones: string[] = plan.flatMap((d) => d.lecciones.map((l) => l.id))

/** Clases de nota aprendidas antes de una lección (sin incluirla). */
export function aprendidoAntes(id: string): string[] {
  const i = ordenLecciones.indexOf(id)
  return ordenLecciones
    .slice(0, i)
    .flatMap((x) => lecciones[x]?.introduce ?? [])
    .filter((x) => x.startsWith('nota:'))
    .map((x) => x.slice(5))
}
