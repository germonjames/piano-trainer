// Teclado físico: cada tecla se lleva a una tecla de la ventana de la pantalla.
// La octava del teclado físico no tiene que coincidir con la de la pantalla (los teclados chicos
// cambian de octava con botones). La primera nota de la ronda elige la octava; desde ahí se
// respeta la distancia real entre teclas, así una mano mal ubicada se nota.

export interface Ubicacion {
  /** Teclas visibles. */
  ventana: number[]
  /** Teclas que se esperan ahora (la siguiente de una melodía, las que faltan encontrar). */
  esperadas?: number[]
}

export interface Anterior {
  fisica: number
  pantalla: number
}

export function ubicarEnVentana(midi: number, u: Ubicacion, anterior: Anterior | null): number {
  if (anterior) return anterior.pantalla + (midi - anterior.fisica)
  const iguales = u.ventana.filter((m) => (m - midi) % 12 === 0)
  if (!iguales.length) return midi
  const esperada = (u.esperadas ?? []).find((m) => iguales.includes(m))
  return esperada ?? iguales[0]
}
