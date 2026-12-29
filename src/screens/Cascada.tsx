// Tocar una canción propia con las notas cayendo sobre las teclas, con puntos y racha.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Ctx } from '../app'
import { alTocarMidi, appSuenaConTeclado } from '../audio/midi'
import { prepararAudio, tocarNota } from '../audio/piano'
import type { Cancion } from '../core/cancionMidi'
import { Cascada, centrarOctava, rangoTeclado, type ModoCascada, type ResultadoCascada } from '../core/cascada'
import { claseDe } from '../core/teoria'
import { Atras, Repetir } from '../ui/Iconos'
import { useCanciones } from '../ui/practica'
import { useMidi } from '../ui/TecladoMidi'
import { par, plural, primario, reloj } from '../ui/textos'

const NEGRAS = [1, 3, 6, 8, 10]
const esNegra = (m: number) => NEGRAS.includes(((m % 12) + 12) % 12)
const VELOCIDADES = [0.5, 0.75, 1]
/** cuánto se ve hacia adelante, en tiempo real */
const VISTA_MS = 2600

export const notasParaTocar = (c: Cancion) => centrarOctava(c.todas?.length ? c.todas : c.notas)
export const claveRecord = (modo: ModoCascada, vel: number) => `${modo}-${Math.round(vel * 100)}`

interface Geometria {
  lo: number
  hi: number
  ancho: number
  alto: number
  teclado: number
  x: (m: number) => { x: number; w: number }
}

function geometria(lo: number, hi: number, ancho: number, alto: number): Geometria {
  const blancas: number[] = []
  for (let m = lo; m <= hi; m++) if (!esNegra(m)) blancas.push(m)
  const wb = ancho / blancas.length
  const teclado = Math.max(70, Math.min(150, alto * 0.24))
  return {
    lo,
    hi,
    ancho,
    alto,
    teclado,
    x: (m) => {
      if (!esNegra(m)) return { x: blancas.indexOf(m) * wb, w: wb }
      const antes = blancas.indexOf(m - 1)
      const w = wb * 0.6
      return { x: (antes + 1) * wb - w / 2, w }
    },
  }
}

function teclaEn(g: Geometria, px: number, py: number): number | null {
  if (py < g.alto - g.teclado || py > g.alto) return null
  const enNegras = py < g.alto - g.teclado * 0.38
  if (enNegras) {
    for (let m = g.lo; m <= g.hi; m++) {
      if (!esNegra(m)) continue
      const { x, w } = g.x(m)
      if (px >= x && px <= x + w) return m
    }
  }
  for (let m = g.lo; m <= g.hi; m++) {
    if (esNegra(m)) continue
    const { x, w } = g.x(m)
    if (px >= x && px < x + w) return m
  }
  return null
}

function colores() {
  const css = getComputedStyle(document.documentElement)
  const v = (n: string, def: string) => css.getPropertyValue(n).trim() || def
  return { marca: v('--brand', '#5b3df5'), linea: v('--line', '#e8dccb'), texto: '#1d1b2e', ok: v('--ok', '#22a06b'), guia: '#ffd43b' }
}

function dibujar(ctx: CanvasRenderingContext2D, g: Geometria, c: Cascada, vel: number, apretadas: Map<number, number>, ahora: number, nombre: (m: number) => string) {
  const col = colores()
  const area = g.alto - g.teclado
  const px = area / (VISTA_MS * vel)
  ctx.clearRect(0, 0, g.ancho, g.alto)
  // carriles de las negras, apenas marcados, para ubicar las teclas
  ctx.fillStyle = 'rgba(0,0,0,0.035)'
  for (let m = g.lo; m <= g.hi; m++) if (esNegra(m)) ctx.fillRect(g.x(m).x, 0, g.x(m).w, area)
  // las notas
  const esperadas = new Set(c.esperadas)
  for (const n of c.notas) {
    const abajo = area - (n.t - c.tiempo) * px
    const arriba = abajo - Math.max(6, n.d * px)
    if (arriba > area || abajo < 0) continue
    const { x, w } = g.x(n.m)
    ctx.globalAlpha = n.estado === 'perdida' ? 0.25 : n.estado === 'tocada' ? 0.45 : 1
    ctx.fillStyle = n.estado === 'tocada' ? col.ok : n.golpe === c.golpeEsperado ? col.guia : col.marca
    const r = Math.min(6, w / 3)
    ctx.beginPath()
    ctx.roundRect(x + 1.5, Math.max(-10, arriba), w - 3, Math.min(abajo, area) - Math.max(-10, arriba), r)
    ctx.fill()
    if (esNegra(n.m) && n.estado === 'pendiente') {
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'
      ctx.lineWidth = 1.5
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1
  // línea donde caen
  ctx.fillStyle = col.marca
  ctx.fillRect(0, area - 2, g.ancho, 3)
  // progreso de la canción
  ctx.fillStyle = col.linea
  ctx.fillRect(0, 0, g.ancho, 4)
  ctx.fillStyle = col.marca
  ctx.fillRect(0, 0, (g.ancho * Math.max(0, Math.min(1, c.tiempo / c.fin))) || 0, 4)
  // el teclado
  const tecla = (m: number) => {
    const { x, w } = g.x(m)
    const negra = esNegra(m)
    const h = negra ? g.teclado * 0.62 : g.teclado
    const apretada = (apretadas.get(m) ?? 0) > ahora
    ctx.fillStyle = apretada ? col.ok : esperadas.has(m) ? col.guia : negra ? '#24212f' : '#fff'
    ctx.fillRect(x + (negra ? 0 : 0.5), area + 1, w - (negra ? 0 : 1), h - 1)
    if (!negra) {
      ctx.strokeStyle = col.linea
      ctx.strokeRect(x + 0.5, area + 1, w - 1, h - 1)
    }
    // nombre: en los Do y en las que tenés que tocar
    if (esperadas.has(m) || (!negra && m % 12 === 0)) {
      ctx.fillStyle = negra && !esperadas.has(m) ? '#fff' : col.texto
      ctx.font = `600 ${Math.max(9, Math.min(14, w * 0.42))}px system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.fillText(nombre(m), x + w / 2, area + h - 8)
    }
  }
  for (let m = g.lo; m <= g.hi; m++) if (!esNegra(m)) tecla(m)
  for (let m = g.lo; m <= g.hi; m++) if (esNegra(m)) tecla(m)
}

export function CascadaPantalla(ctx: Ctx & { id: string }) {
  const { ir, progreso } = ctx
  const [canciones, guardar] = useCanciones()
  const cancion = canciones?.find((c) => c.id === ctx.id)
  const nombres = primario(progreso.ajustes, 1)
  const midi = useMidi()
  const [modo, setModo] = useState<ModoCascada>('espera')
  const [vel, setVel] = useState(0.75)
  const [desde, setDesde] = useState(0)
  const [fase, setFase] = useState<'listo' | 'jugando' | 'pausa' | 'fin'>('listo')
  const [hud, setHud] = useState({ puntos: 0, racha: 0, mult: 1, aviso: '' })
  const [res, setRes] = useState<(ResultadoCascada & { record: boolean }) | null>(null)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const juego = useRef<Cascada | null>(null)
  const apretadas = useRef(new Map<number, number>())
  const faseRef = useRef(fase)
  faseRef.current = fase

  const notas = useMemo(() => (cancion ? notasParaTocar(cancion) : []), [cancion?.id])
  const [lo, hi] = useMemo(() => (notas.length ? rangoTeclado(notas) : [60, 84]), [notas])
  const duracion = notas.length ? Math.max(...notas.map((n) => n.t + n.d)) : 0
  const nombre = (m: number) => `${par(claseDe(m), nombres)[0]}${m % 12 === 0 ? Math.floor(m / 12) - 1 : ''}`

  // el juego que se ve antes de empezar: quieto, en el punto de partida
  useEffect(() => {
    if (fase === 'listo' && notas.length) juego.current = new Cascada(notas, modo, { desdeMs: desde })
  }, [notas, modo, desde, fase])

  const geo = useRef<Geometria | null>(null)
  useEffect(() => {
    const el = lienzo.current
    if (!el || !notas.length) return
    let raf = 0
    let ultimo = performance.now()
    const cuadro = (ahora: number) => {
      const dpr = window.devicePixelRatio || 1
      const r = el.getBoundingClientRect()
      if (el.width !== Math.round(r.width * dpr) || el.height !== Math.round(r.height * dpr)) {
        el.width = Math.round(r.width * dpr)
        el.height = Math.round(r.height * dpr)
      }
      geo.current = geometria(lo, hi, r.width, r.height)
      const c = juego.current
      const dt = Math.min(100, ahora - ultimo)
      ultimo = ahora
      if (c && faseRef.current === 'jugando') {
        const racha = c.rachaActual
        c.avanzar(dt * vel)
        if (c.rachaActual !== racha) setHud((h) => ({ ...h, racha: 0, mult: 1, aviso: 'Se cortó la racha' }))
        if (c.terminado) terminarRef.current()
      }
      const k = el.getContext('2d')!
      k.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (c) dibujar(k, geo.current, c, vel, apretadas.current, ahora, nombre)
      // para las pruebas y los lectores de pantalla: qué notas esperan
      if (c) el.dataset.esperadas = c.esperadas.join(',')
      raf = requestAnimationFrame(cuadro)
    }
    raf = requestAnimationFrame(cuadro)
    return () => cancelAnimationFrame(raf)
  }, [notas, lo, hi, vel, nombres])

  const terminar = () => {
    const c = juego.current!
    if (faseRef.current !== 'jugando') return
    faseRef.current = 'fin'
    const r = c.resultado()
    const clave = claveRecord(c.modo, vel)
    const antes = cancion?.records?.[clave] ?? 0
    const record = r.puntos > antes && desde === 0
    if (record && cancion && canciones) guardar(canciones.map((x) => (x.id === cancion.id ? { ...x, records: { ...(x.records ?? {}), [clave]: r.puntos } } : x)))
    setRes({ ...r, record })
    setFase('fin')
  }

  const terminarRef = useRef(terminar)
  terminarRef.current = terminar

  const tocar = (m: number) => {
    const c = juego.current
    if (!c || faseRef.current !== 'jugando') return
    const t = c.tocar(m)
    if (t.tipo === 'acierto') {
      apretadas.current.set(m, performance.now() + 180)
      const racha = c.rachaActual
      setHud({
        puntos: c.resultado().puntos,
        racha,
        mult: c.multiplicador,
        aviso: racha && racha % 10 === 0 ? `¡${racha} seguidas! x${c.multiplicador}` : t.calidad === 'perfecto' ? '¡Perfecto!' : t.calidad === 'bien' ? (t.desvioMs! < 0 ? 'Bien, un poco antes' : 'Bien, un poco tarde') : '',
      })
    } else if (t.tipo === 'error') setHud((h) => ({ ...h, racha: 0, mult: 1, aviso: c.modo === 'espera' ? (c.esperadas.length ? `Esa no: tocá ${c.esperadas.length === 1 ? 'la amarilla' : 'las amarillas'}` : 'Todavía no: esperá que llegue') : 'Esa no' }))
    if (c.terminado) terminar()
  }
  const tocarRef = useRef(tocar)
  tocarRef.current = tocar

  // teclado MIDI: cada tecla suena (si la app suena con el teclado) y cuenta
  useEffect(
    () =>
      alTocarMidi((m) => {
        if (!m.on) return
        if (appSuenaConTeclado()) tocarNota(m.nota, { volumen: 0.3 + (0.6 * m.velocidad) / 127 })
        tocarRef.current(m.nota)
      }),
    [],
  )

  const tocarEnPantalla = (e: PointerEvent) => {
    const g = geo.current
    const el = lienzo.current
    if (!g || !el) return
    const r = el.getBoundingClientRect()
    const m = teclaEn(g, e.clientX - r.left, e.clientY - r.top)
    if (m === null) return
    e.preventDefault()
    void prepararAudio()
    tocarNota(m, { duracion: 0.8 })
    apretadas.current.set(m, performance.now() + 180)
    tocar(m)
  }

  const empezar = () => {
    void prepararAudio()
    juego.current = new Cascada(notas, modo, { desdeMs: desde })
    setHud({ puntos: 0, racha: 0, mult: 1, aviso: modo === 'espera' ? 'Tocá las amarillas: la canción te espera' : 'Tocá cada nota cuando llega a la línea' })
    setRes(null)
    setFase('jugando')
  }

  if (!canciones) return null
  if (!cancion) {
    return (
      <main class="pantalla">
        <p>No encontré esa canción en este dispositivo.</p>
        <button class="boton" onClick={() => ir({ a: 'canciones' })}>
          Ir a Mis canciones
        </button>
      </main>
    )
  }
  const record = cancion.records?.[claveRecord(modo, vel)]

  return (
    <main class={`pantalla cascada${midi.estado === 'conectado' ? ' con-midi' : ''}`}>
      <header class="barra">
        <button class="icono" aria-label="Volver" onClick={() => ir({ a: 'canciones' })}>
          <Atras />
        </button>
        <h1 style={{ fontSize: '22px', flex: 1 }}>{cancion.titulo}</h1>
        {fase !== 'listo' && (
          <button class="icono" aria-label="Reiniciar" title="Reiniciar" onClick={() => setFase('listo')}>
            <Repetir />
          </button>
        )}
      </header>
      <div class="hud-cascada" aria-live="polite">
        <div class="stat">
          <b>{hud.puntos}</b>
          <span>puntos</span>
        </div>
        <div class={`stat ${hud.mult > 1 ? 'racha-alta' : ''}`}>
          <b>
            {hud.racha}
            {hud.mult > 1 ? ` x${hud.mult}` : ''}
          </b>
          <span>racha</span>
        </div>
        <p class="aviso-cascada" role="status">
          {hud.aviso}
        </p>
      </div>
      <canvas ref={lienzo} class="lienzo-cascada" aria-label="Notas que caen sobre el teclado" onPointerDown={tocarEnPantalla} />

      {fase === 'listo' && (
        <section class="tarjeta controles-cascada" aria-label="Cómo tocarla">
          <div class="fila" role="radiogroup" aria-label="Modo">
            <button class="chip" role="radio" aria-checked={modo === 'espera'} onClick={() => setModo('espera')}>
              Me espera
            </button>
            <button class="chip" role="radio" aria-checked={modo === 'tiempo'} onClick={() => setModo('tiempo')}>
              A tiempo
            </button>
          </div>
          <p class="suave" style={{ fontSize: '14px' }}>
            {modo === 'espera' ? 'La canción se frena hasta que tocás las notas amarillas. Para aprenderla.' : 'La canción sigue sola: cuanto más justo caés en la línea, más puntos.'}
          </p>
          <div class="fila" role="radiogroup" aria-label="Velocidad">
            {VELOCIDADES.map((v) => (
              <button key={v} class="chip" role="radio" aria-checked={vel === v} onClick={() => setVel(v)}>
                {Math.round(v * 100)}%
              </button>
            ))}
          </div>
          <label class="fila" style={{ gap: '10px', fontSize: '15px' }}>
            Desde {reloj(desde)}
            <input type="range" min={0} max={Math.max(0, Math.floor(duracion / 1000) - 1)} step={1} value={Math.floor(desde / 1000)} onInput={(e) => setDesde(Number((e.target as HTMLInputElement).value) * 1000)} style={{ flex: 1 }} aria-label="Empezar desde" />
          </label>
          {record ? <p class="suave" style={{ fontSize: '14px' }}>Tu récord así: {record} puntos</p> : null}
          <button class="boton" onClick={empezar}>
            Empezar
          </button>
        </section>
      )}
      {fase === 'jugando' && (
        <button class="boton2" onClick={() => setFase('pausa')}>
          Pausa
        </button>
      )}
      {fase === 'pausa' && (
        <div class="fila">
          <button class="boton2" style={{ flex: 1 }} onClick={() => setFase('listo')}>
            Salir
          </button>
          <button class="boton" style={{ flex: 2 }} onClick={() => setFase('jugando')}>
            Seguir
          </button>
        </div>
      )}
      {fase === 'fin' && res && (
        <section class="tarjeta resultado-cascada" aria-labelledby="fin-cascada">
          <h2 id="fin-cascada" style={{ fontSize: '28px' }}>
            {res.record ? '¡Récord nuevo!' : res.precision >= 90 ? '¡Muy bien!' : '¡Terminaste!'}
          </h2>
          <p>
            {res.puntos} puntos · {res.precision}% de las notas · mejor racha {res.mejorRacha}
          </p>
          <p class="suave" style={{ fontSize: '15px' }}>
            {res.errores ? `${plural(res.errores, 'tecla de más', 'teclas de más')}. ` : ''}
            {res.perdidas ? `${plural(res.perdidas, 'nota se pasó', 'notas se pasaron')}. ` : ''}
            {res.precision >= 90 && modo === 'espera' ? 'Probá en A tiempo.' : res.precision >= 90 && vel < 1 ? 'Probá más rápido.' : ''}
          </p>
          <div class="fila">
            <button class="boton2" style={{ flex: 1 }} onClick={() => ir({ a: 'canciones' })}>
              Volver
            </button>
            <button class="boton" style={{ flex: 2 }} onClick={() => setFase('listo')}>
              Otra vez
            </button>
          </div>
        </section>
      )}
    </main>
  )
}
