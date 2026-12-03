import { useEffect, useState } from 'preact/hooks'
import { setSilencio } from './audio/piano'
import { fechaLocal } from './core/fechas'
import type { Progreso } from './core/progreso'
import { cargar, guardar } from './store/db'
import { AjustesPantalla } from './screens/Ajustes'
import { Inicio } from './screens/Inicio'
import { Mapa } from './screens/Mapa'
import { Sesion } from './screens/Sesion'

export type Ruta = { a: 'inicio' } | { a: 'mapa' } | { a: 'ajustes' } | { a: 'sesion'; dia: number; id: number }

/** Fecha de hoy. Para probar se puede forzar con ?hoy=AAAA-MM-DD. */
function hoy(): string {
  const q = new URLSearchParams(location.search).get('hoy')
  return q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : fechaLocal(new Date())
}

export interface Ctx {
  progreso: Progreso
  actualizar: (p: Progreso) => void
  ir: (r: Ruta) => void
  hoy: string
}

export function App() {
  const [progreso, setProgreso] = useState<Progreso | null>(null)
  const [ruta, setRuta] = useState<Ruta>({ a: 'inicio' })
  const [, refrescar] = useState(0)

  useEffect(() => {
    cargar().then(setProgreso)
    const vis = () => document.visibilityState === 'visible' && refrescar((x) => x + 1)
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, [])

  useEffect(() => {
    if (!progreso) return
    document.documentElement.dataset.tema = progreso.ajustes.tema
    setSilencio(progreso.ajustes.silencio)
  }, [progreso?.ajustes])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [ruta])

  if (!progreso) return null
  const ctx: Ctx = {
    progreso,
    hoy: hoy(),
    ir: setRuta,
    actualizar: (p) => {
      setProgreso(p)
      void guardar(p)
    },
  }
  switch (ruta.a) {
    case 'mapa':
      return <Mapa {...ctx} />
    case 'ajustes':
      return <AjustesPantalla {...ctx} />
    case 'sesion':
      return <Sesion {...ctx} dia={ruta.dia} key={ruta.id} />
    default:
      return <Inicio {...ctx} />
  }
}
