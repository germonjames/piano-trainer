// "Ahora a tocar": qué práctica de oído conviene y las canciones guardadas en este dispositivo.
import { useEffect, useState } from 'preact/hooks'
import { pedacitos, type Cancion } from '../core/cancionMidi'
import { guardarCanciones, leerCanciones } from '../store/db'

export function useCanciones(): [Cancion[] | null, (c: Cancion[]) => void] {
  const [c, setC] = useState<Cancion[] | null>(null)
  useEffect(() => {
    void leerCanciones().then(setC)
  }, [])
  const guardar = (n: Cancion[]) => {
    setC(n)
    void guardarCanciones(n)
  }
  return [c, guardar]
}

export const totalPedacitos = (c: Cancion) => pedacitos(c.notas).length

/** Qué acordes de oído se pueden practicar: mayores desde el acorde mayor (L13); menores desde L15. */
export function acordesDeOido(cumplidas: Record<string, string>): { conMenores: boolean } | null {
  if (!cumplidas.L13) return null
  return { conMenores: !!cumplidas.L15 }
}

/** Lo que conviene para "Ahora a tocar": la canción empezada más reciente, o el acorde que suena. */
export function sugerenciaPractica(canciones: Cancion[], cumplidas: Record<string, string>): { texto: string; ruta: { modo: 'cancion'; id: string } | { modo: 'acordes' } } | null {
  const pendiente = [...canciones].reverse().find((c) => c.avance < totalPedacitos(c))
  if (pendiente) return { texto: `Sacá de oído un pedacito de «${pendiente.titulo}»`, ruta: { modo: 'cancion', id: pendiente.id } }
  if (acordesDeOido(cumplidas)) return { texto: 'El acorde que suena: escuchalo y tocalo', ruta: { modo: 'acordes' } }
  return null
}

