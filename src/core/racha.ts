import { inicioSemana, sumarDias } from './fechas'

export interface Racha {
  dias: number
  /** Fechas salvadas por el día de gracia. */
  gracias: string[]
  graciaDisponibleEstaSemana: boolean
  hoyCumplido: boolean
}

/**
 * Un día cuenta si ese día se cumplió la meta de una lección.
 * Un día sin meta no corta la racha si esa semana (lunes a domingo) no usó su gracia.
 * Hoy, mientras no se cumpla, no corta nada.
 */
export function calcularRacha(fechasCumplidas: Iterable<string>, hoy: string): Racha {
  const set = new Set([...fechasCumplidas].filter((f) => f <= hoy))
  const hoyCumplido = set.has(hoy)
  const primera = [...set].sort()[0]
  const semanasUsadas = new Set<string>()
  let gracias: string[] = []
  let dias = 0
  let masViejaContada: string | null = null

  let f = hoyCumplido ? hoy : sumarDias(hoy, -1)
  while (primera && f >= primera) {
    if (set.has(f)) {
      dias++
      masViejaContada = f
    } else {
      const sem = inicioSemana(f)
      if (semanasUsadas.has(sem)) break
      semanasUsadas.add(sem)
      gracias.push(f)
    }
    f = sumarDias(f, -1)
  }

  // Una gracia solo vale si quedó entre días cumplidos de la racha.
  gracias = masViejaContada ? gracias.filter((g) => g > masViejaContada!) : []
  const semHoy = inicioSemana(hoy)
  return {
    dias,
    gracias,
    graciaDisponibleEstaSemana: !gracias.some((g) => inicioSemana(g) === semHoy),
    hoyCumplido,
  }
}
