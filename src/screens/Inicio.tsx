import { useVersionNueva } from '../ui/version'
import { useEffect, useRef, useState } from 'preact/hooks'
import type { Ctx } from '../app'
import { lecciones, plan } from '../content'
import { diaAdelantable, diaDeHoy, estadoDias, proximaLeccion, type DiaConEstado } from '../core/planificador'
import { leccionesCumplidas } from '../core/progreso'
import { calcularRacha } from '../core/racha'
import { prepararAudio } from '../audio/piano'
import { Ajustes, Candado, Check, Llama, Repetir } from '../ui/Iconos'
import { useMidi } from '../ui/TecladoMidi'
import { RachaEnPeligro } from '../ui/Recordatorio'
import { POR_FASE, Trofeo } from '../ui/ilustraciones'
import { FASES, METAS_FASE, fechaCorta, plural, segundos } from '../ui/textos'

const FILA = 116 // alto de cada día en el camino
const DESVIO = 58 // px por unidad de desvío lateral
const ZIGZAG = [0, 0.9, 1.4, 0.9, 0, -0.9, -1.4, -0.9]
const ANCHO = 360
const ARRIBA = 44 // lugar para el globo "Hoy" sobre el primer día

export function Inicio({ progreso, hoy, ir, actualizar }: Ctx) {
  const versionNueva = useVersionNueva()
  const estados = estadoDias(plan, progreso.dias, hoy, progreso.adelantos)
  const dia = diaDeHoy(estados)
  const midi = useMidi()
  const cumplidas = leccionesCumplidas(progreso)
  const racha = calcularRacha(progreso.fechasMeta, hoy)
  const sesiones = progreso.sesiones[hoy] ?? 0
  const proxima = proximaLeccion(dia, cumplidas)
  const escrita = !!lecciones[proxima]
  const diaHecho = dia.estado === 'cumplido'
  const adelantable = diaHecho ? diaAdelantable(estados) : null
  const [abierto, setAbierto] = useState<DiaConEstado | null>(null)
  const actualRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    actualRef.current?.scrollIntoView({ block: 'center' })
  }, [])

  const empezar = (d: number) => {
    void prepararAudio()
    ir({ a: 'sesion', dia: d, id: Date.now() })
  }
  const adelantar = () => {
    if (!adelantable) return
    actualizar({ ...progreso, adelantos: { ...progreso.adelantos, [adelantable]: hoy } })
    setAbierto(null)
    requestAnimationFrame(() => actualRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }

  // con las 3 sesiones de hoy hechas, un día adelantado arranca igual
  const textoBoton = diaHecho
    ? sesiones >= 3
      ? 'Practicar otra vez'
      : `Repasar: sesión ${sesiones + 1}`
    : sesiones >= 3
      ? `Empezar el día ${dia.dia}`
      : `Empezar sesión ${sesiones + 1}`

  return (
    <main class="home">
      <header class="home-barra">
        <div class="racha-chip" aria-label={`${plural(racha.dias, 'día', 'días')} de racha`}>
          <Llama />
          <b>{racha.dias}</b>
        </div>
        <span class="suave">{progreso.puntos} pts</span>
        <span class="espacio" />
        <button class="chip" onClick={() => ir({ a: 'canciones' })}>
          Mis canciones
        </button>
        <button class="icono" aria-label="Ajustes" onClick={() => ir({ a: 'ajustes' })}>
          <Ajustes />
        </button>
      </header>
      {versionNueva && (
        <button class="boton2 version-nueva" onClick={() => location.reload()}>
          Hay una versión nueva de la app: tocá para actualizar
        </button>
      )}

      <div class="camino">
        {[1, 2, 3, 4].map((fase) => {
          const dias = estados.filter((d) => d.fase === fase)
          const ilus = POR_FASE[fase]
          const alto = dias.length * FILA + ARRIBA
          const pos = (i: number) => ({ x: ZIGZAG[(dias[i].dia - 1) % 8] * DESVIO, y: ARRIBA + i * FILA + FILA / 2 })
          return (
            <section key={fase} class={`fase fase-${fase}`} aria-label={FASES[fase]}>
              <div class="fase-banda">
                <h2>{FASES[fase]}</h2>
                <p>Meta: {METAS_FASE[fase]}</p>
              </div>
              <div class="fase-camino" style={{ height: `${alto}px` }}>
                <svg class="cinta" width={ANCHO} height={alto} viewBox={`${-ANCHO / 2} 0 ${ANCHO} ${alto}`} aria-hidden="true">
                  {dias.slice(1).map((d, k) => {
                    const a = pos(k)
                    const b = pos(k + 1)
                    const hecho = dias[k].estado === 'cumplido' && d.estado !== 'bloqueado'
                    const dPath = `M${a.x} ${a.y} C${a.x} ${a.y + FILA / 2} ${b.x} ${b.y - FILA / 2} ${b.x} ${b.y}`
                    return (
                      <g key={d.dia}>
                        <path d={dPath} class="cinta-fondo" />
                        {hecho && <path d={dPath} class="cinta-hecha" />}
                      </g>
                    )
                  })}
                </svg>
                {dias.map((d, i) => {
                  const { x, y } = pos(i)
                  const esHoy = d.dia === dia.dia
                  const examen = d.dia % 14 === 0
                  const lado = x > 0 ? 'izq' : 'der'
                  const ilu = (d.dia - 1) % 8 === 4 ? ilus[Math.floor(i / 8) % ilus.length] : null
                  const Ilu = ilu
                  return (
                    <div key={d.dia}>
                      {Ilu && (
                        <div class="ilustracion" style={{ top: `${y - 48}px`, right: 'calc(50% + 70px)' }}>
                          <Ilu />
                        </div>
                      )}
                      <button
                        ref={esHoy ? actualRef : undefined}
                        class={`nodo ${d.estado} ${d.repaso ? 'repaso' : ''} ${esHoy ? 'hoy' : ''}`}
                        style={{ top: `${y - 38}px`, left: `calc(50% + ${x}px - 38px)` }}
                        aria-label={`Día ${d.dia}: ${d.lecciones.map((l) => l.titulo).join(', ')}. ${ESTADO[d.estado]}${d.repaso ? ', repaso' : ''}${esHoy ? ', hoy' : ''}`}
                        aria-current={esHoy ? 'step' : undefined}
                        onClick={() => setAbierto(d)}
                      >
                        {examen ? <Trofeo /> : d.repaso ? <Repetir /> : <span class="nodo-num">{d.dia}</span>}
                        {d.estado === 'cumplido' && (
                          <span class="nodo-insignia ok">
                            <Check />
                          </span>
                        )}
                        {d.estado === 'bloqueado' && (
                          <span class="nodo-insignia">
                            <Candado />
                          </span>
                        )}
                      </button>
                      {esHoy && (
                        <span class="globo" style={{ top: `${y - 74}px`, left: `calc(50% + ${x}px)` }} aria-hidden="true">
                          Hoy
                        </span>
                      )}
                      <div class={`nodo-texto ${lado} ${d.estado}`} style={{
                          top: `${y - 26}px`,
                          ...(lado === 'der'
                            ? { left: `calc(50% + ${x}px + 56px)`, maxWidth: `min(190px, calc(50% - ${x}px - 68px))` }
                            : { right: `calc(50% - ${x}px + 56px)`, maxWidth: `min(190px, calc(50% + ${x}px - 68px))` }),
                        }} aria-hidden="true">
                        <b>Día {d.dia}</b>
                        <span>{d.lecciones.map((l) => l.titulo).join(', ')}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}
        <p class="suave fin">Día 56: examen final y plan siguiente.</p>
      </div>

      <footer class="hoy-panel" aria-label="Hoy">
        {escrita && <RachaEnPeligro fechasMeta={progreso.fechasMeta} hoy={hoy} />}
        <div class="fila" style={{ justifyContent: 'space-between' }}>
          <div>
            <b>Día {dia.dia}</b>{' '}
            <span class="suave">{lecciones[proxima] ? lecciones[proxima].titulo : 'Lección en preparación'}</span>
          </div>
          <div class="puntos-sesion" aria-label={`${sesiones} de 3 sesiones hechas hoy`}>
            {[1, 2, 3].map((n) => (
              <i key={n} class={sesiones >= n ? 'hecha' : ''} />
            ))}
          </div>
        </div>
        {dia.fase >= 2 && !diaHecho && midi.estado !== 'conectado' && (
          <p class="suave aviso-midi" style={{ fontSize: '15px' }}>
            Desde la fase 2 se toca con las manos: conectá el teclado en{' '}
            <button class="enlace" onClick={() => ir({ a: 'ajustes' })}>
              Ajustes
            </button>
            . Sin teclado, funciona en la pantalla.
          </p>
        )}
        {diaHecho && (
          <p class="suave" style={{ fontSize: '15px' }}>
            {adelantable
              ? `Día ${dia.dia} cumplido. Conviene dejar el día ${adelantable} para mañana: dormir ayuda a fijar lo nuevo.`
              : estados.some((d) => d.estado === 'manana')
                ? `Día ${dia.dia} cumplido. El día ${dia.dia + 1} se abre mañana.`
                : `Día ${dia.dia} cumplido.`}
          </p>
        )}
        <div class="fila">
          {adelantable && (
            <button class="boton2" style={{ flex: 'none' }} onClick={adelantar}>
              Adelantar el día {adelantable}
            </button>
          )}
          <button class="boton" style={{ flex: 1 }} onClick={() => empezar(dia.dia)} disabled={!escrita}>
            {textoBoton}
          </button>
        </div>
      </footer>

      {abierto && (
        <Hoja
          d={abierto}
          esHoy={abierto.dia === dia.dia}
          cumplidas={cumplidas}
          sesiones={sesiones}
          textoBoton={textoBoton}
          adelantable={adelantable === abierto.dia}
          onAdelantar={adelantar}
          onEmpezar={() => empezar(abierto.dia)}
          onCerrar={() => setAbierto(null)}
        />
      )}
    </main>
  )
}

const ESTADO: Record<string, string> = { cumplido: 'cumplido', disponible: 'disponible', manana: 'se abre mañana', bloqueado: 'bloqueado' }

function Hoja(props: {
  d: DiaConEstado
  esHoy: boolean
  cumplidas: Record<string, string>
  sesiones: number
  textoBoton: string
  adelantable: boolean
  onAdelantar: () => void
  onEmpezar: () => void
  onCerrar: () => void
}) {
  const { d, cumplidas } = props
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && props.onCerrar()
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [])
  const escrito = d.lecciones.some((l) => lecciones[l.id])
  let estado: string
  if (d.estado === 'cumplido') estado = 'Cumplido. Podés volver a practicarlo cuando quieras.'
  else if (d.estado === 'bloqueado') estado = `Se abre cuando cumplas el día ${d.dia - 1}.`
  else if (d.estado === 'manana') estado = props.adelantable ? 'Se abre mañana. Si tenés ganas, podés adelantarlo.' : 'Se abre mañana.'
  else estado = escrito ? 'Disponible.' : 'Lección en preparación.'

  return (
    <div class="hoja-fondo" onClick={props.onCerrar}>
      <div class={`hoja fase-${d.fase}`} role="dialog" aria-modal="true" aria-labelledby="hoja-titulo" tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}>
        <div class="hoja-asa" aria-hidden="true" />
        <p class="suave">
          {FASES[d.fase]}, {fechaCorta(d.fecha)}
        </p>
        <h2 id="hoja-titulo" style={{ fontSize: '32px', margin: '4px 0 8px' }}>
          Día {d.dia}
        </h2>
        {d.repaso && <span class="etiqueta repaso">Día de repaso, sin contenido nuevo</span>}
        <p style={{ margin: '8px 0' }}>{estado}</p>
        <div>
          {d.lecciones.map((l) => {
            const lec = lecciones[l.id]
            return (
              <div class="renglon" key={l.id}>
                <div>
                  <strong>{l.titulo}</strong>
                  <small class="suave" style={{ display: 'block', fontSize: '15px' }}>
                    {lec ? `Meta: ${segundos(lec.meta.maxPromedioS * 1000)} por nota y ${plural(lec.meta.maxErrores, 'error', 'errores')} como máximo` : 'En preparación'}
                  </small>
                </div>
                <span style={{ color: cumplidas[l.id] ? 'var(--ok)' : 'var(--muted)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                  {cumplidas[l.id] ? 'Cumplida' : 'Pendiente'}
                </span>
              </div>
            )
          })}
        </div>
        {props.esHoy && (
          <div class="sesiones" style={{ marginTop: '12px' }} aria-label="Sesiones de hoy">
            {[1, 2, 3].map((n) => (
              <div key={n} class={`sesion ${props.sesiones >= n ? 'hecha' : ''}`}>
                {props.sesiones >= n ? '✓ ' : ''}Sesión {n}
                <small class="suave" style={{ display: 'block', fontWeight: 400 }}>8 a 10 min</small>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'grid', gap: '10px', marginTop: '16px' }}>
          {props.adelantable && (
            <button class="boton" onClick={props.onAdelantar}>
              Adelantar el día {d.dia}
            </button>
          )}
          {(d.estado === 'disponible' || d.estado === 'cumplido') && escrito && (
            <button class="boton" onClick={props.onEmpezar}>
              {props.esHoy ? props.textoBoton : 'Practicar este día'}
            </button>
          )}
          <button class="boton2" onClick={props.onCerrar}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}
