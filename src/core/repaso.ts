// Repaso espaciado por cajas (5 cajas). Rápido y bien: sube. Lento y bien: se queda. Mal: caja 1.
import { sumarDias } from './fechas'

export const INTERVALOS = [0, 1, 2, 4, 8] // días hasta el próximo repaso, por caja (1 a 5)

export interface ItemRepaso {
  id: string // "nota:C", "acorde:A-menor"
  caja: number // 1 a 5
  proximo: string // fecha
  aciertos: number
  errores: number
}

export function nuevoItem(id: string, hoy: string): ItemRepaso {
  return { id, caja: 1, proximo: hoy, aciertos: 0, errores: 0 }
}

export type Respuesta = 'rapida' | 'lenta' | 'error'

export function registrar(item: ItemRepaso, r: Respuesta, hoy: string): ItemRepaso {
  let caja = item.caja
  if (r === 'rapida') caja = Math.min(5, caja + 1)
  if (r === 'error') caja = 1
  return {
    ...item,
    caja,
    proximo: sumarDias(hoy, INTERVALOS[caja - 1]),
    aciertos: item.aciertos + (r === 'error' ? 0 : 1),
    errores: item.errores + (r === 'error' ? 1 : 0),
  }
}

/**
 * Elige ítems para repasar: primero los vencidos (caja más baja y más atrasados),
 * y si faltan, los de caja más baja aunque no estén vencidos.
 */
export function elegir(items: ItemRepaso[], hoy: string, n: number): ItemRepaso[] {
  const orden = (a: ItemRepaso, b: ItemRepaso) => a.caja - b.caja || a.proximo.localeCompare(b.proximo) || a.id.localeCompare(b.id)
  const vencidos = items.filter((i) => i.proximo <= hoy).sort(orden)
  const resto = items.filter((i) => i.proximo > hoy).sort(orden)
  return [...vencidos, ...resto].slice(0, n)
}
