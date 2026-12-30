// Ajustar el tiempo: cuánto tarda, en tu equipo, entre que suena el clic y que la app recibe tu nota
// (parlante o auriculares + teclado + tu reacción). Se mide tocando con unos clics y se descuenta.

const CLAVE = 'piano-desfase-ms'
export const DESFASE_MAX = 400

/** Con los clics y los toques, el desfase: la mediana de la distancia de cada toque a su clic más cercano. */
export function medirDesfase(clics: number[], toques: number[]): number | null {
  if (clics.length < 2) return null
  const paso = clics[1] - clics[0]
  const dif: number[] = []
  for (const t of toques) {
    let mejor = Infinity
    for (const c of clics) if (Math.abs(t - c) < Math.abs(mejor)) mejor = t - c
    // un toque a más de medio pulso no es de ningún clic
    if (Math.abs(mejor) < paso / 2) dif.push(mejor)
  }
  if (dif.length < 4) return null
  dif.sort((a, b) => a - b)
  const mitad = Math.floor(dif.length / 2)
  const mediana = dif.length % 2 ? dif[mitad] : (dif[mitad - 1] + dif[mitad]) / 2
  return Math.round(Math.max(-100, Math.min(DESFASE_MAX, mediana)))
}

export function leerDesfase(): number {
  const v = Number(localStorage.getItem(CLAVE))
  return Number.isFinite(v) ? Math.max(-100, Math.min(DESFASE_MAX, v)) : 0
}

export function guardarDesfase(ms: number) {
  localStorage.setItem(CLAVE, String(Math.round(ms)))
}

/** Cuántos tiempos (clics) de diferencia hay, redondeado: para explicar un error grande. */
export function tiemposDeDiferencia(desvioMs: number, pulsoMs: number): number {
  return Math.round(Math.abs(desvioMs) / pulsoMs)
}
