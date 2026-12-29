import { useEffect, useRef, useState } from 'preact/hooks'
import { alAccionMidi, appSuenaConTeclado, midiPorDefecto, reconectarMidi } from './audio/midi'
import { desbloquearConGestos, prepararAudio, setSilencio, tocarNota } from './audio/piano'
import { fechaLocal } from './core/fechas'
import { fusionar } from './core/fusion'
import type { Progreso } from './core/progreso'
import { cargar, guardar } from './store/db'
import { cargarConfig, conectar, guardarConfig, mensajeDeError, sincronizar, type ConfigSync, type EstadoSync } from './store/sync'
import { AjustesPantalla } from './screens/Ajustes'
import { Inicio } from './screens/Inicio'
import { Sesion } from './screens/Sesion'
import { CancionesPantalla, PracticaPantalla } from './screens/Canciones'
import { CascadaPantalla } from './screens/Cascada'
import { useRecordatorio } from './ui/Recordatorio'
import { ejecutarAccion } from './ui/accionesMidi'

export type Ruta =
  | { a: 'inicio' }
  | { a: 'ajustes' }
  | { a: 'sesion'; dia: number; id: number }
  | { a: 'canciones' }
  | { a: 'cascada'; id: string }
  | { a: 'practica'; modo: 'cancion' | 'acordes'; id?: string; volver: 'inicio' | 'canciones' }

/** Fecha de hoy. Para probar se puede forzar con ?hoy=AAAA-MM-DD. */
function hoy(): string {
  const q = new URLSearchParams(location.search).get('hoy')
  return q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : fechaLocal(new Date())
}

export interface Sync {
  config: ConfigSync | null
  estado: EstadoSync
  /** Sube el progreso (después de una sesión) o lo trae de GitHub. */
  ahora: (p?: Progreso) => void
  conectar: (token: string) => Promise<string | null>
  desconectar: () => void
}

export interface Ctx {
  progreso: Progreso
  actualizar: (p: Progreso) => void
  ir: (r: Ruta) => void
  hoy: string
  sync: Sync
}

export function App() {
  const [progreso, setProgreso] = useState<Progreso | null>(null)
  const [ruta, setRuta] = useState<Ruta>({ a: 'inicio' })
  const [config, setConfig] = useState<ConfigSync | null>(null)
  const [estado, setEstado] = useState<EstadoSync>({ tipo: 'apagado' })
  const [, refrescar] = useState(0)
  const actual = useRef<Progreso | null>(null)
  const configRef = useRef<ConfigSync | null>(null)
  const enCurso = useRef<Promise<void> | null>(null)
  actual.current = progreso
  configRef.current = config

  const actualizar = (p: Progreso) => {
    actual.current = p
    setProgreso(p)
    void guardar(p)
  }

  const fijarConfig = (c: ConfigSync | null) => {
    configRef.current = c
    setConfig(c)
    void guardarConfig(c)
  }

  const correrSync = async () => {
    const c = configRef.current
    if (!c || !actual.current) return
    setEstado({ tipo: 'subiendo' })
    try {
      const r = await sincronizar(c, actual.current)
      // por si hubo práctica mientras se subía
      actualizar(fusionar(actual.current, r.progreso))
      fijarConfig(r.config)
      setEstado({ tipo: 'ok', cuando: r.config.ultima! })
    } catch (e) {
      fijarConfig({ ...c, pendiente: true })
      setEstado({ tipo: 'error', mensaje: mensajeDeError(e) })
    }
  }

  const sincronizarAhora = (p?: Progreso) => {
    if (p) actual.current = p
    if (!configRef.current) return
    // una sola a la vez; si piden otra mientras corre, se encadena
    enCurso.current = (enCurso.current ?? Promise.resolve()).then(correrSync).finally(() => undefined)
  }

  useEffect(() => {
    Promise.all([cargar(), cargarConfig()]).then(([p, c]) => {
      actual.current = p
      setProgreso(p)
      configRef.current = c
      setConfig(c)
      if (c) {
        setEstado(c.ultima ? { tipo: 'ok', cuando: c.ultima } : { tipo: 'apagado' })
        sincronizarAhora()
      }
    })
    // al volver a la app (sin recargarla), traer lo que se haya hecho en otro dispositivo
    let ultimaVuelta = 0
    const vis = () => {
      if (document.visibilityState !== 'visible') return
      refrescar((x) => x + 1)
      if (Date.now() - ultimaVuelta > 15_000) {
        ultimaVuelta = Date.now()
        sincronizarAhora()
      }
    }
    const online = () => configRef.current?.pendiente && sincronizarAhora()
    document.addEventListener('visibilitychange', vis)
    addEventListener('online', online)
    return () => {
      document.removeEventListener('visibilitychange', vis)
      removeEventListener('online', online)
    }
  }, [])

  useRecordatorio(progreso?.fechasMeta)

  useEffect(() => {
    if (!progreso) return
    document.documentElement.dataset.tema = progreso.ajustes.tema
    setSilencio(progreso.ajustes.silencio)
  }, [progreso?.ajustes])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [ruta])

  // teclado MIDI: fuera de los ejercicios, cada tecla suena
  useEffect(() => {
    midiPorDefecto((m) => {
      if (!m.on || !appSuenaConTeclado()) return
      void prepararAudio()
      tocarNota(m.nota, { volumen: 0.3 + (0.6 * m.velocidad) / 127 })
    })
    alAccionMidi(ejecutarAccion)
    reconectarMidi()
    desbloquearConGestos()
  }, [])

  if (!progreso) return null
  const ctx: Ctx = {
    progreso,
    hoy: hoy(),
    ir: setRuta,
    actualizar,
    sync: {
      config,
      estado,
      ahora: sincronizarAhora,
      conectar: async (token) => {
        setEstado({ tipo: 'subiendo' })
        try {
          fijarConfig(await conectar(token, actual.current!))
          sincronizarAhora()
          return null
        } catch (e) {
          setEstado({ tipo: 'apagado' })
          return mensajeDeError(e)
        }
      },
      desconectar: () => {
        fijarConfig(null)
        setEstado({ tipo: 'apagado' })
      },
    },
  }
  switch (ruta.a) {
    case 'ajustes':
      return <AjustesPantalla {...ctx} />
    case 'sesion':
      return <Sesion {...ctx} dia={ruta.dia} key={ruta.id} />
    case 'canciones':
      return <CancionesPantalla {...ctx} />
    case 'cascada':
      return <CascadaPantalla {...ctx} id={ruta.id} key={ruta.id} />
    case 'practica':
      return <PracticaPantalla {...ctx} modo={ruta.modo} id={ruta.id} volver={ruta.volver} key={`${ruta.modo}-${ruta.id ?? ''}`} />
    default:
      return <Inicio {...ctx} />
  }
}
