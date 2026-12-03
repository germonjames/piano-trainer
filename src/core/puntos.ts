// Puntos por ejercicio: precisión y velocidad, con tope de velocidad.

export interface DatosPuntos {
  aciertos: number
  errores: number
  /** Tiempo de cada respuesta correcta, en ms. */
  tiemposMs: number[]
  /** Tiempo meta por respuesta, en ms. Responder más rápido no suma más. */
  metaMs: number
}

export const PUNTOS_POR_ACIERTO = 10
export const BONUS_VELOCIDAD = 0.5

export function calcularPuntos({ aciertos, errores, tiemposMs, metaMs }: DatosPuntos): number {
  if (aciertos <= 0) return 0
  const precision = aciertos / (aciertos + errores)
  // por respuesta: 1 si llegó a la meta o antes, baja proporcionalmente si tardó más
  const vel = tiemposMs.length
    ? tiemposMs.reduce((s, t) => s + Math.min(1, metaMs / Math.max(t, 1)), 0) / tiemposMs.length
    : 0
  return Math.round(aciertos * PUNTOS_POR_ACIERTO * precision * (1 + BONUS_VELOCIDAD * vel))
}
