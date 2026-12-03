import { nombreClase, type Nombres } from '../core/teoria'
import type { Ajustes } from '../core/progreso'

/** Do Re Mi manda en la fase 1; desde la fase 2, las letras. Salvo que el usuario elija. */
export function primario(a: Ajustes, fase: number): Nombres {
  if (a.nombres === 'auto') return fase >= 2 ? 'letras' : 'solfeo'
  return a.nombres
}
export function otro(n: Nombres): Nombres {
  return n === 'solfeo' ? 'letras' : 'solfeo'
}
export function par(clase: string, p: Nombres): [string, string] {
  return [nombreClase(clase, p), nombreClase(clase, otro(p))]
}
export function doble(clase: string, p: Nombres): string {
  const [a, b] = par(clase, p)
  return `${a} (${b})`
}
export function reloj(ms: number): string {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
export function segundos(ms: number): string {
  return `${(ms / 1000).toLocaleString('es-AR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} s`
}
export function plural(n: number, uno: string, varios: string) {
  return `${n} ${n === 1 ? uno : varios}`
}
export const FASES: Record<number, string> = {
  1: 'Fase 1: sin teclado',
  2: 'Fase 2: teclado y acordes',
  3: 'Fase 3: progresiones y séptimas',
  4: 'Fase 4: producción',
}
export function fechaCorta(f: string) {
  const [a, m, d] = f.split('-').map(Number)
  return new Date(a, m - 1, d).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })
}
