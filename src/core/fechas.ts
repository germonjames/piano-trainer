// Fechas locales como 'AAAA-MM-DD'. El día cambia a las 4 de la mañana.
export const HORA_CORTE = 4

export function fechaLocal(d: Date, horaCorte = HORA_CORTE): string {
  const x = new Date(d.getTime() - horaCorte * 3600_000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`
}

function aUTC(f: string): number {
  const [a, m, d] = f.split('-').map(Number)
  return Date.UTC(a, m - 1, d)
}

export function sumarDias(f: string, n: number): string {
  return new Date(aUTC(f) + n * 86400_000).toISOString().slice(0, 10)
}

export function diferenciaDias(desde: string, hasta: string): number {
  return Math.round((aUTC(hasta) - aUTC(desde)) / 86400_000)
}

/** Lunes de la semana de esa fecha. */
export function inicioSemana(f: string): string {
  const dow = new Date(aUTC(f)).getUTCDay() // 0 domingo
  return sumarDias(f, -((dow + 6) % 7))
}
