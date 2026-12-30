import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Ctx } from '../app'
import type { EstadoSync } from '../store/sync'
import { aprendidoAntes, lecciones, pistas, plan } from '../content'
import { alTocarMidi, appSuenaConTeclado, type MensajeNota } from '../audio/midi'
import { metronomo, prepararAudio, sonidoAcierto, tocarFrase, tocarNota, tocarPasos } from '../audio/piano'
import { ubicarEnVentana, type Anterior } from '../core/fisico'
import { ElegirCancion, pasoConCancion } from './Cancion'
import { Grabar } from './Grabar'
import { Ejercicio, type Resultado, type EvaluacionMeta, type Ronda } from '../core/motor'
import { proximaLeccion } from '../core/planificador'
import { completarSesion, leccionesCumplidas, nombreInsignia, pasoDeRepaso, registrarPaso } from '../core/progreso'
import { calcularRacha } from '../core/racha'
import { blancasEntre, claseDe, esNegra, nombreAcorde, nombreBemol, nombreClase, notaAMidi, notasConNombre, raizBemol, ventanaTeclas, type Clase, type Nombres } from '../core/teoria'
import type { Leccion, Paso } from '../core/tipos'
import { Teclado, colorNota, type Marca } from '../ui/Teclado'
import { Pentagrama, lugarEnPentagrama } from '../ui/Pentagrama'
import { Ayuda, anclasEnTeclado } from '../ui/Ayuda'
import { useMidi } from '../ui/TecladoMidi'
import { AjustarTiempo } from '../ui/AjustarTiempo'
import { leerDesfase, tiemposDeDiferencia } from '../core/desfase'
import { sugerenciaPractica, useCanciones } from '../ui/practica'
import { Cerrar, Play, Repetir, Silencio, Sonido } from '../ui/Iconos'
import { doble, otro, par, plural, primario, reloj, segundos } from '../ui/textos'

type Etapa = { tipo: 'intro' } | { tipo: 'paso'; paso: Paso; repaso?: boolean } | { tipo: 'resumen' }

interface Hecho {
  paso: Paso
  repaso?: boolean
  resultado: Resultado
  puntos: number
}

export function Sesion(ctx: Ctx & { dia: number }) {
  const { progreso, actualizar, ir, hoy } = ctx
  const diaPlan = plan.find((d) => d.dia === ctx.dia)!
  // Lo que se arma al empezar queda fijo durante la sesión.
  const [{ leccion, etapas }] = useState(() => {
    const leccion = lecciones[proximaLeccion(diaPlan, leccionesCumplidas(progreso))]
    const repaso = pasoDeRepaso(progreso, hoy)
    const etapas: Etapa[] = [
      ...(repaso ? [{ tipo: 'paso', paso: repaso, repaso: true } as Etapa] : []),
      { tipo: 'intro' },
      ...leccion.pasos.map((paso) => ({ tipo: 'paso', paso }) as Etapa),
      { tipo: 'resumen' },
    ]
    return { leccion, etapas }
  })
  const [i, setI] = useState(0)
  const [entre, setEntre] = useState<Hecho | null>(null)
  const [hechos, setHechos] = useState<Hecho[]>([])
  const [evaluacion, setEvaluacion] = useState<EvaluacionMeta | undefined>()
  const [insignias, setInsignias] = useState<string[]>([])
  const [saliendo, setSaliendo] = useState(false)
  // reintentos del ejercicio final: la sesión cuenta una sola vez en el checklist
  const [intento, setIntento] = useState(0)
  const sesionContada = useRef(false)
  // canción: se eligen los acordes antes del paso (una vez por sesión)
  const [cancionElegida, setCancionElegida] = useState(false)
  const progresoRef = useRef(progreso)
  progresoRef.current = progreso
  // con teclado MIDI, el de la pantalla queda chico: solo para mostrar
  const midi = useMidi()
  const [canciones] = useCanciones()
  const sugerencia = canciones ? sugerenciaPractica(canciones, leccionesCumplidas(progreso)) : null

  const nombres = primario(progreso.ajustes, leccion.fase)
  const etapa = etapas[i]
  const pasosTotales = etapas.filter((e) => e.tipo === 'paso').length
  const pasoActual = etapas.slice(0, i + 1).filter((e) => e.tipo === 'paso').length

  const avanzar = () => {
    setEntre(null)
    setI((x) => x + 1)
  }

  const terminarPaso = (paso: Paso, resultado: Resultado, repaso?: boolean) => {
    const r = registrarPaso(progresoRef.current, { leccion, paso, resultado, hoy, plan, esRepaso: repaso })
    let p = r.progreso
    const hecho = { paso, repaso, resultado, puntos: r.puntos }
    setHechos((h) => [...h, hecho])
    if (r.nuevasInsignias.length) setInsignias((x) => [...x, ...r.nuevasInsignias])
    if (r.evaluacion) {
      setEvaluacion(r.evaluacion)
      if (!sesionContada.current) p = completarSesion(p, hoy)
      sesionContada.current = true
      actualizar(p)
      ctx.sync.ahora(p)
      setI(etapas.findIndex((e) => e.tipo === 'resumen'))
      return
    }
    actualizar(p)
    // grabarse no tiene números que mostrar
    if (paso.grabar) avanzar()
    else setEntre(hecho)
  }

  /** Vuelve solo al ejercicio que decide la meta, sin repaso, intro ni pasos anteriores. */
  const repetirMeta = () => {
    setEvaluacion(undefined)
    setInsignias([])
    setEntre(null)
    setIntento((n) => n + 1)
    setI(etapas.findIndex((e) => e.tipo === 'paso' && !e.repaso && e.paso.id === leccion.meta.paso))
  }

  // con un ejercicio en juego: lo que se hizo de ese paso se descarta y empieza de nuevo
  const jugando = etapa.tipo === 'paso' && !entre && !(etapa.paso.cancion && !cancionElegida)
  const reiniciarPaso = () => setIntento((n) => n + 1)

  const cambiarNombres = () => actualizar({ ...progreso, ajustes: { ...progreso.ajustes, nombres: otro(nombres) } })
  const cambiarSonido = () => actualizar({ ...progreso, ajustes: { ...progreso.ajustes, silencio: !progreso.ajustes.silencio } })
  const salir = () => {
    if (etapa.tipo === 'resumen') ir({ a: 'inicio' })
    else setSaliendo(true)
  }

  const barra = (
    <header class="barra">
      <button class="icono" aria-label="Salir de la sesión" onClick={salir}>
        <Cerrar />
      </button>
      <div class="progreso-pasos" role="progressbar" aria-label="Pasos de la sesión" aria-valuemin={0} aria-valuemax={pasosTotales} aria-valuenow={pasoActual}>
        {etapas
          .filter((e) => e.tipo === 'paso')
          .map((_, k) => (
            <i key={k} class={k < pasoActual - (etapa.tipo === 'paso' && !entre ? 1 : 0) ? 'hecho' : ''} />
          ))}
      </div>
      {jugando && (
        <button class="icono" aria-label="Reiniciar ejercicio" title="Reiniciar ejercicio" onClick={reiniciarPaso}>
          <Repetir />
        </button>
      )}
      <button class="chip" onClick={cambiarNombres} aria-label={`Mostrar primero ${nombres === 'solfeo' ? 'las letras' : 'Do Re Mi'}`}>
        {nombres === 'solfeo' ? 'Do = C' : 'C = Do'}
      </button>
      <button class="icono" aria-label={progreso.ajustes.silencio ? 'Activar sonido' : 'Silenciar'} aria-pressed={progreso.ajustes.silencio} onClick={cambiarSonido}>
        {progreso.ajustes.silencio ? <Silencio /> : <Sonido />}
      </button>
    </header>
  )

  if (saliendo) {
    return (
      <main class="pantalla">
        <section class="tarjeta" role="alertdialog" aria-labelledby="salir-titulo" style={{ marginTop: '24px' }}>
          <h2 id="salir-titulo" style={{ fontSize: '30px' }}>¿Salir de la sesión?</h2>
          <p style={{ marginTop: '10px' }}>Lo que hiciste hasta acá queda guardado, pero la sesión no cuenta en el checklist de hoy.</p>
        </section>
        <span class="espacio" />
        <button class="boton2" onClick={() => ir({ a: 'inicio' })}>
          Salir
        </button>
        <button class="boton" onClick={() => setSaliendo(false)} autoFocus>
          Seguir practicando
        </button>
      </main>
    )
  }

  if (entre) {
    return (
      <main class="pantalla">
        {barra}
        <EntrePasos hecho={entre} siguiente={etapas[i + 1]} nombres={nombres} onSeguir={avanzar} />
      </main>
    )
  }

  if (etapa.tipo === 'intro') {
    return (
      <main class="pantalla">
        {barra}
        <Intro
          leccion={leccion}
          nombres={nombres}
          onEmpezar={() => {
            const l = progreso.lecciones[leccion.id]
            if (!l?.introVista) actualizar({ ...progreso, lecciones: { ...progreso.lecciones, [leccion.id]: { ...l, introVista: true } } })
            avanzar()
          }}
        />
      </main>
    )
  }

  if (etapa.tipo === 'resumen') {
    return (
      <main class="pantalla">
        {barra}
        <Resumen
          leccion={leccion}
          hechos={hechos}
          evaluacion={evaluacion}
          insignias={insignias}
          nombres={nombres}
          racha={calcularRacha(progreso.fechasMeta, hoy).dias}
          sync={ctx.sync.config ? textoSync(ctx.sync.estado) : null}
          onReintentar={() => ir({ a: 'sesion', dia: ctx.dia, id: Date.now() })}
          onRepetirMeta={repetirMeta}
          onInicio={() => ir({ a: 'inicio' })}
          practica={sugerencia ? { texto: sugerencia.texto, onIr: () => ir({ a: 'practica', ...sugerencia.ruta, volver: 'inicio' }) } : null}
          onCanciones={() => ir({ a: 'canciones' })}
        />
      </main>
    )
  }

  const paso = etapa.paso
  if (paso.cancion && !cancionElegida) {
    return (
      <main class="pantalla">
        {barra}
        <ElegirCancion
          paso={paso}
          cancion={progreso.ajustes.cancion}
          onElegir={(cancion) => {
            actualizar({ ...progreso, ajustes: { ...progreso.ajustes, cancion } })
            setCancionElegida(true)
          }}
        />
      </main>
    )
  }
  return (
    <main class={`pantalla jugando${midi.estado === 'conectado' ? ' con-midi' : ''}`} style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
      {barra}
      {paso.grabar ? (
        <Grabar key={`${i}-${intento}`} paso={paso} teclas={ventanaTeclas(48, blancasVisibles())} onTerminar={(r) => terminarPaso(paso, r, etapa.repaso)} />
      ) : (
        <Jugar
          key={`${i}-${intento}`}
          paso={paso.cancion && progreso.ajustes.cancion ? pasoConCancion(paso, progreso.ajustes.cancion) : paso}
          repaso={etapa.repaso}
          leccion={leccion}
          nombres={nombres}
          onTerminar={(r) => terminarPaso(paso, r, etapa.repaso)}
        />
      )}
    </main>
  )
}

/** Teclas blancas visibles según la orientación. */
/** Horizontal: celular acostado o compu. Coincide con la media query de estilos.css. */
const HORIZONTAL = '(orientation: landscape) and (min-width: 640px)'
function blancasVisibles() {
  return matchMedia(HORIZONTAL).matches ? 15 : 8
}

export function Jugar({ paso, repaso, leccion, nombres, onTerminar }: { paso: Paso; repaso?: boolean; leccion: Leccion; nombres: Nombres; onTerminar: (r: Resultado) => void }) {
  const ej = useMemo(
    () => new Ejercicio(paso, { rng: Math.random, blancas: blancasVisibles(), aprendido: [...aprendidoAntes(leccion.id), ...leccion.introduce.filter((x) => x.startsWith('nota:')).map((x) => x.slice(5))], pistas }),
    [paso],
  )
  // Lo que se ve: la ronda queda en pantalla hasta que termina el destello del acierto.
  const [vista, setVista] = useState(() => ({ ronda: ej.rondaActual, numero: ej.numeroRonda }))
  const [marcas, setMarcas] = useState<Record<number, Marca>>({})
  // notas acertadas de la ronda, en el orden en que se tocaron (casilleros con teclado MIDI)
  const [hallados, setHallados] = useState<number[]>([])
  useEffect(() => setHallados([]), [vista.numero])
  const conMidi = useMidi().estado === 'conectado'
  const [aviso, setAviso] = useState<{ tipo: 'bien' | 'mal'; texto: string } | null>(null)
  const [bloqueado, setBloqueado] = useState(false)
  const [ayuda, setAyuda] = useState(false)
  const [elegida, setElegida] = useState<{ opcion: string; ok: boolean } | null>(null)
  const [ahora, setAhora] = useState(performance.now())
  const inicio = useRef(performance.now())
  const errores = useRef(0)
  const timers = useRef<number[]>([])
  // a tiempo: cuenta de 4 clics y después el metrónomo sigue
  const pulsoMs = paso.pulso ? 60000 / paso.pulso.bpm : 0
  const [t0, setT0] = useState<number | null>(null)
  const pararMetronomo = useRef<(() => void) | null>(null)
  useEffect(() => () => pararMetronomo.current?.(), [])
  const empezarPulso = () => {
    void prepararAudio()
    const cuenta = performance.now() + 400
    const t = cuenta + 4 * pulsoMs
    ej.empezarPulso(t)
    inicio.current = t
    setT0(t)
    pararMetronomo.current = metronomo(cuenta, pulsoMs, (n) => n % 4 === 0)
  }

  useEffect(() => {
    ej.iniciarRonda(inicio.current)
    const t = setInterval(() => setAhora(performance.now()), paso.pulso ? 40 : 250)
    // al girar el teléfono, el teclado se adapta en la misma ronda
    const mq = matchMedia(HORIZONTAL)
    const girar = () => {
      ej.cambiarBlancas(blancasVisibles())
      setMarcas({})
      setVista({ ronda: ej.rondaActual, numero: ej.numeroRonda })
    }
    mq.addEventListener('change', girar)
    return () => {
      clearInterval(t)
      mq.removeEventListener('change', girar)
      timers.current.forEach(clearTimeout)
    }
  }, [ej])

  // mientras la ayuda esté abierta, cada ronda nueva cuenta como ronda con ayuda
  useEffect(() => {
    if (ayuda) ej.pedirAyuda()
  }, [ayuda, vista.numero])

  const despues = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, ms))
  const ronda = vista.ronda

  // de oído (canción o acorde): no se ve qué tocar; se marca la primera nota o la de abajo
  const deOido = !!paso.deOido
  const [lento, setLento] = useState(false)
  const lentoRef = useRef(lento)
  lentoRef.current = lento
  const raizOido =
    deOido && ronda.acorde
      ? ronda.ventana.find((m) => claseDe(m) === ronda.acorde!.raiz && ronda.acorde!.clases.every((c) => c === ronda.acorde!.raiz || ronda.ventana.some((x) => x > m && claseDe(x) === c)))
      : undefined
  const sonidoOido = () => {
    if (ronda.melodia) {
      // el ritmo de la melodía que salió (se eligen al azar: no sirve el número de ronda)
      const iguales = (x: { notas: string[] }) => x.notas.length === ronda.melodia!.notas.length && x.notas.every((n, k) => notaAMidi(n) === ronda.melodia!.notas[k])
      const datos = paso.melodias!.find(iguales) ?? paso.melodias![(vista.numero - 1) % paso.melodias!.length]
      tocarFrase(ronda.melodia.notas, datos.tiemposMs, datos.duracionesMs, lentoRef.current ? 1.7 : 1)
    } else if (ronda.acorde && raizOido !== undefined) {
      const notas = [raizOido, ...ronda.acorde.clases.filter((c) => c !== ronda.acorde!.raiz).map((c) => ronda.ventana.find((x) => x > raizOido && claseDe(x) === c)!)]
      // junto y después de a una
      tocarPasos([notas, ...notas.map((n) => [n])], lentoRef.current ? 40 : 66)
    }
  }

  // oído: cada ronda nueva suena sola; se puede volver a escuchar
  const escucharRonda = () => {
    if (deOido) sonidoOido()
    else if (ronda.oido) tocarPasos(ronda.oido.sonido, 70)
  }
  useEffect(() => {
    if (!ronda.oido && !deOido) return
    const t = window.setTimeout(escucharRonda, 250)
    return () => clearTimeout(t)
  }, [vista.numero])

  /** Pasa a la ronda siguiente o termina, después del destello del acierto. */
  const cerrarRonda = (terminado: boolean) => {
    if (paso.pulso) {
      // a tiempo no se espera: el acorde siguiente ya está sonando en el metrónomo
      if (terminado) pararMetronomo.current?.()
      else {
        setMarcas({})
        setVista({ ronda: ej.rondaActual, numero: ej.numeroRonda })
        return
      }
    }
    setBloqueado(true)
    despues(terminado ? 700 : 550, () => {
      setBloqueado(false)
      setMarcas({})
      setElegida(null)
      if (terminado) onTerminar(ej.resultado())
      else {
        ej.iniciarRonda(performance.now())
        setVista({ ronda: ej.rondaActual, numero: ej.numeroRonda })
      }
    })
  }

  const elegir = (opcion: string) => {
    if (bloqueado) return
    const ev = ej.elegir(opcion, performance.now())
    if (ev.tipo === 'error') {
      errores.current++
      setElegida({ opcion, ok: false })
      setAviso({ tipo: 'mal', texto: ev.pista! })
      return
    }
    setElegida({ opcion, ok: true })
    setAviso({ tipo: 'bien', texto: `¡Eso! ${opcion}, ${segundos(ev.tiempoMs!)}.` })
    cerrarRonda(ev.terminado)
  }
  const nombreAlAcertar = paso.nombreAlAcertar !== false

  /** De oído, al errar: si la que sigue sube o baja, sin decir cuál es. */
  const pistaDeOido = (midi: number) => {
    const sigue = ej.rondaActual.exacta?.[0]
    if (sigue === undefined) return paso.pistas?.['*'] ?? ''
    if (ej.rondaActual.exacta!.length === ronda.melodia!.notas.length) return 'Empieza en la tecla marcada.'
    if (claseDe(midi) === claseDe(sigue)) return 'Esa nota, pero en otra octava: buscala más cerca.'
    return midi < sigue ? 'Esa no: la que sigue es más aguda (más a la derecha).' : 'Esa no: la que sigue es más grave (más a la izquierda).'
  }

  /** fisica: con teclado MIDI. La tecla real ya sonó al apretarla, acá no suena nada. */
  /** momento: cuándo se apretó la tecla real (teclado MIDI); si no, ahora. */
  const tocar = (midi: number, fisica?: boolean, momento?: number) => {
    const sonar = !fisica
    if (bloqueado) return
    // a tiempo: se descuenta la demora de este equipo (Ajustar el tiempo)
    const ev = ej.tocar(midi, (momento ?? performance.now()) - (paso.pulso ? leerDesfase() : 0))
    if (ev.tipo === 'error') {
      errores.current++
      if (sonar) tocarNota(midi, { error: true })
      setMarcas((m) => ({ ...m, [midi]: { estado: 'mal' } }))
      setAviso({ tipo: 'mal', texto: deOido && ronda.melodia ? pistaDeOido(midi) : ev.pista! })
      despues(450, () =>
        setMarcas((m) => {
          const n = { ...m }
          if (n[midi]?.estado === 'mal') delete n[midi]
          return n
        }),
      )
      return
    }
    if (ev.tipo === 'repetida') {
      if (sonar) tocarNota(midi, { duracion: 0.6 })
      return
    }
    if (!sonar) {
      /* ya sonó la tecla real */
    } else if (ev.tipo === 'acierto' && ronda.acorde) {
      // suena el acorde completo con las teclas tocadas
      for (const m of [...Object.keys(marcas).map(Number).filter((k) => marcas[k].estado === 'ok'), midi]) tocarNota(m, { duracion: 1.4 })
    } else sonidoAcierto(midi)
    const nombre = par(claseDe(midi), nombres, ronda.bemol || ronda.escala === 'F' || bemolEnAcorde(ronda.acorde, claseDe(midi))) // en Fa mayor, la negra es Si♭
    const marca: Marca = { estado: 'ok', nombre: nombreAlAcertar ? nombre : undefined }
    setMarcas((m) => ({ ...m, [midi]: marca }))
    setHallados((h) => (h.includes(midi) ? h : [...h, midi]))
    if (ev.tipo === 'parcial') {
      const r = ej.rondaActual
      const faltan = r.acorde ? r.faltan!.length : r.escala ? r.exacta!.length : r.pendientes.length
      setAviso({ tipo: 'bien', texto: `Bien. ${faltan === 1 ? 'Falta 1' : `Faltan ${faltan}`}.` })
      return
    }
    const que = ronda.acorde ? nombreDeAcorde(ronda.acorde, nombres) : ronda.escala ? `Escala de ${doble(ronda.escala, nombres)} mayor` : ronda.melodia ? 'La melodía' : `${nombre[0]} (${nombre[1]})`
    if (ev.desvioMs !== undefined) {
      const d = Math.abs(ev.desvioMs)
      const lado = ev.desvioMs > 0 ? 'tarde' : 'antes'
      if (d > ej.unidadMs / 2) {
        errores.current++
        const n = tiemposDeDiferencia(ev.desvioMs, pulsoMs)
        setAviso({
          tipo: 'mal',
          texto:
            n >= 1
              ? `A destiempo: ${n === 1 ? '1 tiempo' : `${n} tiempos`} ${lado}. Cada acorde dura ${paso.pulso!.tiempos} ${paso.pulso!.tiempos === 1 ? 'clic' : 'clics'}: tocá en el clic fuerte.`
              : `A destiempo: ${segundos(d)} ${lado}. Contá con el clic y tocá justo en el 1. Si te pasa siempre igual, probá Ajustar el tiempo.`,
        })
      } else setAviso({ tipo: 'bien', texto: d <= ej.unidadMs / 8 ? `${que}: ¡a tiempo!` : `${que}: un poco ${lado} (${segundos(d)}).` })
      cerrarRonda(ev.terminado)
      return
    }
    setAviso({ tipo: 'bien', texto: nombreAlAcertar ? `¡Eso! ${que}, ${segundos(ev.tiempoMs!)}.` : `¡Eso! ${segundos(ev.tiempoMs!)}.` })
    cerrarRonda(ev.terminado)
  }

  // teclado MIDI: cada tecla real suena al apretarla y se ubica en la ventana de la pantalla.
  // Las que llegan juntas (un acorde) se ordenan de grave a agudo: la de abajo entra primero.
  const fis = useRef<{ numero: number; anterior: Anterior | null; cola: { nota: number; t: number }[]; timer: number }>({ numero: 0, anterior: null, cola: [], timer: 0 })
  const vaciarCola = () => {
    const cola = fis.current.cola
    fis.current.cola = []
    // un acorde cuenta cuando cae: el momento de su primera tecla, no el de la última ni el de la espera para juntarlas
    const momento = Math.min(...cola.map((x) => x.t))
    const notas = cola.map((x) => x.nota).sort((x, y) => x - y)
    for (const nota of notas) {
      if (fis.current.numero !== vista.numero) fis.current = { ...fis.current, numero: vista.numero, anterior: null }
      const r = ej.rondaActual
      // si el teclado de la pantalla cambió (se giró el teléfono), la nota anterior ya no sirve de referencia
      if (fis.current.anterior && !r.ventana.includes(fis.current.anterior.pantalla)) fis.current.anterior = null
      const esperadas = r.exacta ?? (r.pendientes.length ? r.pendientes : r.acorde?.bajo && r.primera === undefined ? r.ventana.filter((k) => claseDe(k) === r.acorde!.bajo) : undefined)
      const pantalla = ubicarEnVentana(nota, { ventana: r.ventana, esperadas }, fis.current.anterior)
      fis.current.anterior = { fisica: nota, pantalla }
      tocarRef.current(pantalla, true, momento)
    }
  }
  const tocarFisica = (m: MensajeNota) => {
    if (!m.on) return
    if (appSuenaConTeclado()) tocarNota(m.nota, { volumen: 0.3 + (0.6 * m.velocidad) / 127 })
    if (ronda.oido) return
    fis.current.cola.push({ nota: m.nota, t: m.t ?? performance.now() })
    // se juntan las que llegan casi juntas (las dos manos nunca caen exactas); el tiempo es el de la tecla, no el de esta espera
    clearTimeout(fis.current.timer)
    fis.current.timer = window.setTimeout(() => vaciarRef.current(), paso.pulso ? 80 : 40)
  }
  const tocarRef = useRef(tocar)
  tocarRef.current = tocar
  const vaciarRef = useRef(vaciarCola)
  vaciarRef.current = vaciarCola
  const fisicaRef = useRef(tocarFisica)
  fisicaRef.current = tocarFisica
  useEffect(() => {
    const dejar = alTocarMidi((m) => fisicaRef.current(m))
    return () => {
      dejar()
      clearTimeout(fis.current.timer)
    }
  }, [])

  const tiempo = Math.max(0, ahora - inicio.current)
  const a = ronda.acorde
  const siguiente = paso.pulso ? ej.acordeSiguiente : null
  const pedido = a
    ? a.grado
      ? `Grado ${a.grado} en ${nombreClase(a.tonalidad!, nombres)} mayor`
      : nombreCorto(a, nombres)
    : ronda.escala
      ? `Escala de ${nombreClase(ronda.escala, nombres)} mayor`
      : ronda.oido
        ? '¿Qué escuchaste?'
        : (ronda.intervalo ?? paso.textoObjetivo ?? par(ronda.clase, nombres, ronda.bemol)[0])
  const equivalente = a
    ? [
        a.grado ? (paso.mostrarNombre ? `= ${nombreDeAcorde(a, nombres)}` : '') : nombreAcorde(a.raiz, a.calidad, otro(nombres), raizBemol(a.raiz, a.calidad)).split(' (')[0],
        a.conBajo ? `izquierda: ${nombreRaiz(a, nombres)} abajo; derecha: el acorde` : a.bajo ? `con ${nombreClase(a.bajo, nombres)} abajo` : '',
        paso.pulso ? (siguiente ? `después: ${nombreCorto(siguiente, nombres)}` : 'el último') : paso.secuencia ? `acorde ${(vista.numero - 1) % paso.acordes!.length + 1} de ${paso.acordes!.length}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : ronda.escala
      ? `Desde ${doble(ronda.escala, nombres)}, la tecla marcada, hacia la derecha`
      : ronda.oido
        ? ''
        : ronda.referencia !== undefined
      ? paso.mostrarNombre
        ? `De ${doble(claseDe(ronda.referencia), nombres)} a ${doble(ronda.clase, nombres)}`
        : `Partís de ${doble(claseDe(ronda.referencia), nombres)}`
      : paso.textoObjetivo
        ? ''
        : par(ronda.clase, nombres, ronda.bemol)[1]
  // paso guiado de teclado: las teclas de las notas que se practican muestran su nombre
  const guia: Record<number, Marca> = {}
  if (paso.mostrarNombre && a?.conBajo) {
    // la fundamental abajo y el acorde arriba de ella
    const v = ronda.ventana
    const bajo = v.find((m) => claseDe(m) === a.raiz && a.clases.every((c) => v.some((x) => x > m && claseDe(x) === c)))
    if (bajo !== undefined) {
      guia[bajo] = { estado: 'guia', nombre: [nombreRaiz(a, nombres), 'izq.'] }
      for (const c of a.clases) {
        const m = v.find((x) => x > bajo && claseDe(x) === c)!
        guia[m] = { estado: 'guia', nombre: par(c, nombres, bemolEnAcorde(a, c)) }
      }
    }
  } else if (paso.mostrarNombre && a) {
    for (const m of ronda.ventana) if (a.clases.includes(claseDe(m))) guia[m] = { estado: 'guia', nombre: par(claseDe(m), nombres, bemolEnAcorde(a, claseDe(m))) }
  } else if (ronda.melodia && paso.mostrarNombre) {
    // cada tecla con su nombre y su dedo
    const mel = ronda.melodia
    mel.notas.forEach((m, k) => {
      guia[m] = { estado: 'guia', nombre: [par(claseDe(m), nombres)[0], mel.dedos ? `dedo ${mel.dedos[k]}` : par(claseDe(m), nombres)[1]] }
    })
  } else if (paso.mostrarNombre && ronda.escala) {
    for (const m of ronda.exacta!) if (ronda.ventana.includes(m)) guia[m] = { estado: 'guia', nombre: par(claseDe(m), nombres, ronda.escala === 'F') }
  } else if (paso.mostrarNombre && !paso.intervalos && !paso.pentagrama && !paso.oido) {
    for (const m of ronda.ventana) {
      const c = claseDe(m)
      // todas las blancas (o todas las negras) si se practican blancas (o negras): sirven de referencia
      if (!ej.pool.some((x) => esNegra(notaAMidi(`${x}4`)) === esNegra(m))) continue
      guia[m] = {
        estado: 'guia',
        nombre: esNegra(m) && paso.alteraciones === 'ambos' ? [nombreClase(c, nombres), nombreBemol(c, nombres)] : par(c, nombres, paso.alteraciones === 'bemoles'),
      }
    }
  }
  if (ayuda) {
    const anclas = anclasEnTeclado(paso)
    for (const m of ronda.ventana) if (anclas.includes(claseDe(m))) guia[m] = { estado: 'guia', nombre: par(claseDe(m), nombres) }
  }
  const marcasVista: Record<number, Marca> = { ...guia, ...marcas }
  if (ronda.referencia !== undefined && !marcas[ronda.referencia]) marcasVista[ronda.referencia] = { estado: 'ref' }
  if (deOido && ronda.melodia && !hallados.length) marcasVista[ronda.melodia.notas[0]] = { estado: 'ref' }
  if (raizOido !== undefined && !marcas[raizOido]) marcasVista[raizOido] = { estado: 'ref' }

  return (
    <>
      <div class="juego-cabecera">
      <div class="stats">
        <div class="stat">
          <b>{reloj(tiempo)}</b>
          <span>tiempo</span>
        </div>
        <div class={`stat ${errores.current ? 'mal' : ''}`}>
          <b>{errores.current}</b>
          <span>{errores.current === 1 ? 'error' : 'errores'}</span>
        </div>
        <div class="stat">
          <b>
            {vista.numero}/{ej.totalRondas}
          </b>
          <span>ronda</span>
        </div>
      </div>
      <div
        class="pedido"
        aria-live="polite"
        data-faltan={a ? ronda.faltan!.join(',') : undefined}
        data-bajo={a ? (a.bajo ?? '') : undefined}
        data-siguiente={ronda.escala || ronda.melodia ? ronda.exacta![0] : undefined}
        data-conbajo={a?.conBajo ? '1' : undefined}
        data-objetivo={paso.pulso && t0 !== null ? ej.tiempoObjetivo! : undefined}
        data-respuesta={ronda.oido ? ronda.oido.respuesta : undefined}
      >
        <p class="consigna">{repaso ? `Repaso de lo anterior. ${paso.consigna}` : paso.consigna}</p>
        {deOido ? (
          <>
            <h1 class="texto">{ronda.melodia ? `Empieza en ${par(claseDe(ronda.melodia.notas[0]), nombres).join(' (')})` : '¿Qué acorde suena?'}</h1>
            <p class="equivalente">
              {ronda.melodia
                ? `${ronda.melodia.notas.length} notas · la primera está marcada`
                : a
                  ? `La de abajo es ${par(a.raiz, nombres, bemolEnAcorde(a, a.raiz))[0]}: está marcada`
                  : ''}
            </p>
            <Casilleros
              total={ronda.melodia ? ronda.melodia.notas.length : (a?.clases.length ?? 0)}
              hallados={hallados}
              nombre={(m) => par(claseDe(m), nombres, bemolEnAcorde(a, claseDe(m)))[0]}
            />
          </>
        ) : ronda.melodia ? (
          <>
            <Pentagrama
              clave={ronda.melodia.notas.every((m) => m >= 60) ? 'sol' : 'fa'}
              notas={ronda.melodia.notas.map((m, k) => ({
                midi: m,
                activa: k === ronda.melodia!.notas.length - ronda.exacta!.length,
                ...(ronda.melodia!.dedos ? { detalle: `dedo ${ronda.melodia!.dedos[k]}` } : {}),
                ...(paso.mostrarNombre ? { color: true, nombre: par(claseDe(m), nombres)[0] } : {}),
              }))}
            />
          </>
        ) : ronda.nota ? (
          <Pentagrama
            clave={ronda.nota.clave}
            notas={[
              {
                midi: ronda.nota.midi,
                marcar: paso.marcarPosicion,
                ...(paso.mostrarNombre ? { color: true, nombre: doble(claseDe(ronda.nota.midi), nombres), detalle: lugarEnPentagrama(ronda.nota.midi, ronda.nota.clave) } : {}),
              },
            ]}
          />
        ) : (
          <>
            <h1 class={paso.textoObjetivo || ronda.intervalo || a?.grado || ronda.escala || ronda.oido ? 'texto' : ''}>{pedido}</h1>
            <p class="equivalente">{equivalente}</p>
            {conMidi && (a || ronda.escala) && (
              <Casilleros
                total={a ? a.clases.length + (a.conBajo ? 1 : 0) : 7}
                hallados={hallados}
                nombre={(m) => par(claseDe(m), nombres, ronda.escala === 'F' || bemolEnAcorde(a, claseDe(m)))[0]}
              />
            )}
          </>
        )}
      </div>
      <div class="aviso-fila">
        <div class={`aviso ${aviso ? aviso.tipo : 'vacio'}`} role="status">
          {aviso && (
            <>
              <span aria-hidden="true">{aviso.tipo === 'mal' ? '💡' : '✓'}</span>
              <span>{aviso.texto}</span>
            </>
          )}
        </div>
        {!deOido && (
          <button class="chip boton-ayuda" aria-expanded={ayuda} onClick={() => setAyuda((x) => !x)}>
            {ayuda ? 'Ocultar ayuda' : 'Ayuda'}
          </button>
        )}
      </div>
      </div>
      {ayuda ? <Ayuda paso={paso} ronda={ronda} nombres={nombres} onCerrar={() => setAyuda(false)} /> : <span class="espacio" />}
      {paso.pulso && (
        <div class="pulso">
          {t0 === null ? (
            <>
              <button class="boton" onClick={empezarPulso}>
                Empezar: 4 clics y tocás ({paso.pulso.bpm} por minuto)
              </button>
              <AjustarTiempo />
            </>
          ) : (
            <Pulsos t0={t0} pulsoMs={pulsoMs} ahora={ahora} />
          )}
        </div>
      )}
      {deOido && (
        <div class="fila escuchar-oido">
          <button class="boton2 fila" style={{ justifyContent: 'center', flex: 1 }} onClick={escucharRonda}>
            <Play /> Escuchar otra vez
          </button>
          <button class="chip" aria-pressed={lento} onClick={() => setLento((x) => !x)}>
            {lento ? 'Más lento: sí' : 'Más lento'}
          </button>
        </div>
      )}
      {ronda.oido ? (
        <div class="oido">
          <button class="boton2 fila" style={{ justifyContent: 'center' }} onClick={escucharRonda}>
            <Play /> Escuchar otra vez
          </button>
          <div class="opciones-oido">
            {ronda.oido.opciones.map((o) => {
              const marca = elegida?.opcion === o ? (elegida.ok ? 'ok' : 'mal') : paso.mostrarNombre && o === ronda.oido!.respuesta ? 'pista' : ''
              return (
                <button key={o} class={`opcion-oido ${marca}`} onClick={() => elegir(o)} disabled={bloqueado}>
                  {o}
                  {marca === 'pista' && <small>Esto es lo que suena</small>}
                </button>
              )
            })}
          </div>
        </div>
      ) : (
        <Teclado teclas={ronda.ventana} marcas={marcasVista} onTocar={(m) => tocar(m)} deshabilitado={bloqueado} />
      )}
    </>
  )
}

/** Una casilla por nota: se llenan con lo que se va acertando, en el orden tocado. Las que faltan no se nombran. */
function Casilleros({ total, hallados, nombre }: { total: number; hallados: number[]; nombre: (m: number) => string }) {
  const n = Math.max(total, hallados.length)
  return (
    <div class="casilleros" aria-label={`${hallados.length} de ${total} notas`}>
      {Array.from({ length: n }, (_, k) => {
        const m = hallados[k]
        return m === undefined ? (
          <span key={k} class="casillero" aria-hidden="true">
            ?
          </span>
        ) : (
          <span key={k} class="casillero ok" style={colorNota(m)}>
            {nombre(m)}
          </span>
        )
      })}
    </div>
  )
}

function Intro({ leccion, nombres, onEmpezar }: { leccion: Leccion; nombres: Nombres; onEmpezar: () => void }) {
  const grupos = leccion.intro.ejemplo.notas.map((x) => x.split('+').map(notaAMidi))
  const notas = grupos.flat()
  const desde = Math.min(...notas) - (Math.min(...notas) % 12)
  const hasta = Math.max(...notas)
  const teclas = ventanaTeclas(desde, Math.min(15, Math.max(8, blancasEntre(desde, hasta).length)))
  const [sonando, setSonando] = useState<number[]>([])
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const escuchar = async () => {
    await prepararAudio()
    tocarPasos(grupos, leccion.intro.ejemplo.bpm)
    const paso = 60000 / leccion.intro.ejemplo.bpm
    grupos.forEach((g, k) => timers.current.push(window.setTimeout(() => setSonando(g), k * paso)))
    timers.current.push(window.setTimeout(() => setSonando([]), grupos.length * paso + 200))
  }
  const marcas: Record<number, Marca> = Object.fromEntries(sonando.map((m) => [m, { estado: 'ok' as const }]))

  return (
    <>
      <section class="tarjeta">
        <span class="etiqueta">
          Día {leccion.dia}, lección {leccion.id.slice(1).replace(/^0/, '')}
        </span>
        <h2 style={{ fontSize: '34px', margin: '14px 0 10px' }}>{leccion.titulo}</h2>
        <p style={{ fontSize: '18px' }}>{leccion.intro.texto}</p>
        {leccion.intro.ejemplo.clave && (
          <Pentagrama
            clave={leccion.intro.ejemplo.clave}
            notas={notas.map((m) => ({
              midi: m,
              color: true,
              nombre: par(claseDe(m), nombres)[0],
              detalle: lugarEnPentagrama(m, leccion.intro.ejemplo.clave!),
              activa: sonando.includes(m),
              marcar: sonando.includes(m),
            }))}
          />
        )}
        <div style={{ marginTop: '16px' }} aria-hidden="true">
          <Teclado teclas={teclas} marcas={marcas} onTocar={(m) => tocarNota(m)} alto="110px" />
        </div>
      </section>
      <button class="boton2 fila" style={{ justifyContent: 'center' }} onClick={escuchar}>
        <Play /> Escuchar ejemplo
      </button>
      <span class="espacio" />
      <p class="suave" style={{ textAlign: 'center' }}>
        {plural(leccion.pasos.length, 'paso', 'pasos')}, unos {leccion.minutos} minutos
      </p>
      <button class="boton" onClick={onEmpezar}>
        Empezar
      </button>
    </>
  )
}

/** Marca del pulso: cuatro puntos, el que suena encendido; durante la cuenta, el número. */
function Pulsos({ t0, pulsoMs, ahora }: { t0: number; pulsoMs: number; ahora: number }) {
  const n = Math.floor((ahora - (t0 - 4 * pulsoMs)) / pulsoMs)
  const cuenta = n < 4
  return (
    <div class={`pulsos ${cuenta ? 'cuenta' : ''}`}>
      <span class="cuenta-texto" aria-hidden="true">{cuenta ? (n < 0 ? 'Preparate' : `${n + 1}`) : ''}</span>
      <div class="puntos-pulso" aria-hidden="true">
        {[0, 1, 2, 3].map((k) => (
          <i key={k} class={n >= 0 && n % 4 === k ? 'on' : ''} />
        ))}
      </div>
    </div>
  )
}

function bemolEnAcorde(a: Ronda['acorde'], c: Clase): boolean {
  if (!a) return false
  return notasConNombre(a.raiz, a.calidad, raizBemol(a.raiz, a.calidad, a.tonalidad)).find(([x]) => x === c)?.[1] ?? false
}
function nombreRaiz(a: NonNullable<Ronda['acorde']>, nombres: Nombres): string {
  return (raizBemol(a.raiz, a.calidad, a.tonalidad) ? nombreBemol : nombreClase)(a.raiz, nombres)
}
/** "C", "Am", "B♭" o "Do mayor", "La menor" según cuál manda. */
function nombreCorto(a: NonNullable<Ronda['acorde']>, nombres: Nombres): string {
  return nombreAcorde(a.raiz, a.calidad, nombres, raizBemol(a.raiz, a.calidad, a.tonalidad)).split(' (')[0]
}

function nombreDeAcorde(a: NonNullable<Ronda['acorde']>, nombres: Nombres): string {
  return nombreAcorde(a.raiz, a.calidad, nombres, raizBemol(a.raiz, a.calidad, a.tonalidad))
}

function descripcionPaso(p: Paso, nombres: Nombres): string {
  if (p.grabar) return 'Grabarte y escucharte'
  if (p.cancion) return 'Los acordes de tu canción, a tiempo'
  if (p.melodias) return `${p.consigna}: ${p.melodias.length === 1 ? 'una melodía' : `${p.melodias.length} melodías`} de ${p.melodias[0].notas.length} notas`
  if (p.pulso && p.acordes) return `${p.consigna}, a ${p.pulso.bpm} por minuto`
  if (p.oido) return `Escuchar y elegir: ${p.oido.opciones.map((o) => o.nombre).join(' o ')}`
  if (p.escalas) return `Escalas mayores de ${p.escalas.map((e) => nombreClase(e.raiz, nombres)).join(', ')}`
  if (p.acordes) {
    if (p.acordes.some((x) => x.grado)) return `Acordes por grado: ${[...new Set(p.acordes.map((x) => x.grado))].join(', ')}`
    return `Armar acordes: ${[...new Set(p.acordes.map((x) => `${nombreClase(x.raiz!, nombres)} ${x.calidad}`))].slice(0, 4).join(', ')}${p.acordes.length > 4 ? '…' : ''}`
  }
  if (p.intervalos) return `${p.consigna}: ${p.intervalos.map((i) => i.nombre.toLowerCase()).join(', ')}`
  if (p.pentagrama) return `Leer notas en ${[p.pentagrama.sol && 'clave de sol', p.pentagrama.fa && 'clave de fa'].filter(Boolean).join(' y ')}`
  return `${p.consigna} ${p.textoObjetivo ?? p.objetivos.map((o) => par(o, nombres, p.alteraciones === 'bemoles')[0]).join(', ')}`
}

function EntrePasos({ hecho, siguiente, nombres, onSeguir }: { hecho: Hecho; siguiente: Etapa | undefined; nombres: Nombres; onSeguir: () => void }) {
  const r = hecho.resultado
  const prom = r.tiemposMs.length ? r.tiemposMs.reduce((a, b) => a + b, 0) / r.tiemposMs.length : 0
  const prox = siguiente?.tipo === 'paso' ? siguiente.paso : null
  const textoProx = prox ? descripcionPaso(prox, nombres) : null
  return (
    <>
      <section class="tarjeta">
        <h2 style={{ fontSize: '32px' }}>{hecho.repaso ? 'Repaso listo' : 'Paso listo'}</h2>
        <div style={{ marginTop: '12px' }}>
          <div class="renglon">
            <span>Tiempo</span>
            <b>{reloj(r.duracionMs)}</b>
          </div>
          <div class="renglon">
            <span>Errores</span>
            <b>{r.errores}</b>
          </div>
          <div class="renglon">
            <span>{hecho.paso.pulso ? 'Desvío promedio del pulso' : 'Promedio por respuesta'}</span>
            <b>{segundos(prom)}</b>
          </div>
          <div class="renglon">
            <span>Puntos</span>
            <b>{hecho.puntos}</b>
          </div>
        </div>
      </section>
      {textoProx && (
        <p class="suave" style={{ textAlign: 'center' }}>
          Sigue: {textoProx}
          {prox?.tipo === 'mezcla' ? '. Esta mezcla decide la meta.' : ''}
        </p>
      )}
      <span class="espacio" />
      <button class="boton" onClick={onSeguir} autoFocus>
        Seguir
      </button>
    </>
  )
}

function Resumen(props: {
  leccion: Leccion
  hechos: Hecho[]
  evaluacion?: EvaluacionMeta
  insignias: string[]
  nombres: Nombres
  racha: number
  sync: string | null
  onReintentar: () => void
  onRepetirMeta: () => void
  onInicio: () => void
  /** "Ahora a tocar": una práctica de oído corta, o null si todavía no hay ninguna. */
  practica: { texto: string; onIr: () => void } | null
  onCanciones: () => void
}) {
  const { leccion, hechos, evaluacion: ev, nombres } = props
  const meta = leccion.meta
  const total = hechos.reduce((a, h) => a + h.resultado.duracionMs, 0)
  const errores = hechos.reduce((a, h) => a + h.resultado.errores, 0)
  const puntos = hechos.reduce((a, h) => a + h.puntos, 0)
  const ayudas = hechos.reduce((a, h) => a + h.resultado.ayudas, 0)

  // Errores agrupados: "Tocaste Re (D) en vez de Do (C)".
  const grupos = new Map<string, number>()
  for (const h of hechos) {
    if (h.paso.acordes) continue // en acordes, "en vez de" no dice nada útil
    for (const e of h.resultado.erroresDetalle) {
      const pedido = h.paso.textoObjetivo ?? doble(e.pedido, nombres)
      const tocado = h.paso.textoObjetivo ? (esNegra(notaAMidi(`${e.tocado}4`)) ? 'una negra del otro grupo' : 'una blanca') : doble(e.tocado, nombres)
      const k = `Tocaste ${tocado} en vez de ${pedido}`
      grupos.set(k, (grupos.get(k) ?? 0) + 1)
    }
  }
  const lista = [...grupos.entries()].sort((a, b) => b[1] - a[1])
  const cumplida = !!ev?.cumplida
  const promTxt = ev ? segundos(ev.promedioS * 1000) : '-'
  const aTiempo = !!props.leccion.pasos.find((p) => p.id === meta.paso)?.pulso

  return (
    <>
      <section class={`veredicto ${cumplida ? 'bien' : 'mal'}`} role="status">
        <h2>{cumplida ? 'Meta cumplida' : 'Meta no cumplida'}</h2>
        <p style={{ marginTop: '4px' }}>
          {aTiempo
            ? `En el ejercicio final: ${promTxt} de desvío del pulso en promedio y ${plural(ev?.errores ?? 0, 'error', 'errores')}. La meta es ${segundos(meta.maxPromedioS * 1000)} y ${plural(meta.maxErrores, 'error', 'errores')} como máximo.`
            : `En la mezcla: ${promTxt} por nota y ${plural(ev?.errores ?? 0, 'error', 'errores')}. La meta es ${segundos(meta.maxPromedioS * 1000)} y ${plural(meta.maxErrores, 'error', 'errores')} como máximo.`}
          {!cumplida &&
            ev &&
            (aTiempo
              ? ' Contá en voz alta con el clic y mirá el acorde que viene antes de que llegue.'
              : ev.motivos.includes('errores')
                ? ' Bajá un poco la velocidad y buscá el patrón antes de tocar.'
                : ' Ya sabés dónde están: ahora es cuestión de soltura.')}
        </p>
      </section>
      <section class="tarjeta" style={{ padding: '8px 16px' }}>
        <div class="renglon">
          <span>Tiempo total</span>
          <b>{reloj(total)}</b>
        </div>
        <div class="renglon">
          <span>Errores en la sesión</span>
          <b>{errores}</b>
        </div>
        {ayudas > 0 && (
          <div class="renglon">
            <span>Rondas con ayuda</span>
            <b>{ayudas}</b>
          </div>
        )}
        <div class="renglon">
          <span>Puntos</span>
          <b>{puntos}</b>
        </div>
        <div class="renglon">
          <span>Racha</span>
          <b>{plural(props.racha, 'día', 'días')}</b>
        </div>
      </section>
      {lista.length > 0 && (
        <section class="tarjeta" style={{ padding: '12px 16px' }}>
          <h3 style={{ fontSize: '20px' }}>Tus errores</h3>
          {lista.map(([t, n]) => (
            <div class="renglon" key={t}>
              <span>{t}</span>
              <b>×{n}</b>
            </div>
          ))}
        </section>
      )}
      {props.sync && (
        <p class="suave" role="status" style={{ textAlign: 'center', fontSize: '15px' }}>
          {props.sync}
        </p>
      )}
      {props.insignias.length > 0 && (
        <section class="tarjeta" style={{ padding: '12px 16px' }}>
          <h3 style={{ fontSize: '20px' }}>Insignias nuevas</h3>
          {props.insignias.map((x) => (
            <div class="renglon" key={x}>
              <span>🏅 {nombreInsignia(x)}</span>
            </div>
          ))}
        </section>
      )}
      <section class="tarjeta ahora-a-tocar" aria-labelledby="a-tocar-titulo" style={{ padding: '14px 16px', display: 'grid', gap: '8px' }}>
        <h3 id="a-tocar-titulo" style={{ fontSize: '20px' }}>
          Ahora a tocar
        </h3>
        {props.practica ? (
          <>
            <p class="suave" style={{ fontSize: '15px' }}>
              {props.practica.texto}. Unos 2 minutos, no cuenta para la meta.
            </p>
            <button class="boton2" onClick={props.practica.onIr}>
              Practicar de oído
            </button>
          </>
        ) : null}
        <button class="enlace" style={{ justifySelf: 'start' }} onClick={props.onCanciones}>
          Cargar una canción que te guste (MIDI)
        </button>
      </section>
      <span class="espacio" />
      {cumplida ? (
        <>
          <button class="boton2" onClick={props.onReintentar}>
            Otra sesión
          </button>
          <button class="boton" onClick={props.onInicio}>
            Volver al inicio
          </button>
        </>
      ) : (
        <>
          <button class="boton2" onClick={props.onInicio}>
            Volver al inicio
          </button>
          <button class="boton" onClick={props.onRepetirMeta}>
            Repetir el ejercicio final
          </button>
        </>
      )}
    </>
  )
}

function textoSync(e: EstadoSync): string {
  if (e.tipo === 'subiendo') return 'Guardando tu progreso en GitHub…'
  if (e.tipo === 'ok') return 'Progreso guardado en GitHub.'
  if (e.tipo === 'error') return e.mensaje
  return ''
}
