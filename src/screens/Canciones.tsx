// Canciones propias en MIDI para sacar de oído, y la práctica "Ahora a tocar".
// Los archivos quedan solo en este dispositivo: no se suben a GitHub ni se exportan.
import { useMemo, useRef, useState } from 'preact/hooks'
import type { Ctx } from '../app'
import { prepararAudio, tocarFrase } from '../audio/piano'
import { describirPista, melodiaDe, todasDe, pasoAcordesDeOido, pasoDeOido, pedacitos, puntajeMelodia, type Cancion } from '../core/cancionMidi'
import type { Resultado } from '../core/motor'
import { leccionesCumplidas } from '../core/progreso'
import { ErrorMidi, leerSmf, type PistaMidi } from '../core/smf'
import type { Leccion } from '../core/tipos'
import { Atras, Repetir } from '../ui/Iconos'
import { useMidi } from '../ui/TecladoMidi'
import { plural, primario } from '../ui/textos'
import { Jugar } from './Sesion'
import { acordesDeOido, totalPedacitos, useCanciones } from '../ui/practica'

function escucharPista(p: PistaMidi) {
  void prepararAudio()
  const m = melodiaDe(p.notas).slice(0, 10)
  tocarFrase(
    m.map((n) => n.m),
    m.map((n) => n.t - m[0].t),
    m.map((n) => n.d),
  )
}

export function CancionesPantalla({ ir, progreso, hoy }: Ctx) {
  const [canciones, guardar] = useCanciones()
  const archivo = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [eligiendo, setEligiendo] = useState<{ titulo: string; pistas: PistaMidi[]; elegida: number } | null>(null)
  const [borrando, setBorrando] = useState<string | null>(null)
  const acordes = acordesDeOido(leccionesCumplidas(progreso))

  const cargar = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0]
    ;(e.target as HTMLInputElement).value = ''
    if (!f) return
    setError('')
    try {
      const pistas = leerSmf(new Uint8Array(await f.arrayBuffer()))
        .filter((p) => pedacitos(melodiaDe(p.notas)).length > 0)
        .sort((a, b) => puntajeMelodia(b) - puntajeMelodia(a))
      // con varias pistas, también todas juntas (por ejemplo, las dos manos del piano)
      if (pistas.length > 1) pistas.push({ nombre: 'Todas juntas', canal: 0, notas: pistas.flatMap((p) => p.notas).sort((a, b) => a.inicioMs - b.inicioMs) })
      if (!pistas.length) return setError('Ese archivo no tiene una melodía que se pueda sacar: no encontré notas fuera de la batería.')
      setEligiendo({ titulo: f.name.replace(/\.(mid|midi)$/i, '').replace(/[_-]+/g, ' ').trim(), pistas, elegida: 0 })
    } catch (x) {
      setError(x instanceof ErrorMidi ? x.message : 'No pude leer ese archivo. Tiene que ser un MIDI (.mid).')
    }
  }

  const guardarElegida = () => {
    if (!eligiendo || !canciones) return
    const p = eligiendo.pistas[eligiendo.elegida]
    const c: Cancion = { id: Date.now().toString(36), titulo: eligiendo.titulo.trim() || 'Mi canción', notas: melodiaDe(p.notas), todas: todasDe(p.notas), avance: 0, creada: hoy }
    guardar([...canciones, c])
    setEligiendo(null)
  }

  return (
    <main class="pantalla">
      <header class="barra">
        <button class="icono" aria-label="Volver" onClick={() => ir({ a: 'inicio' })}>
          <Atras />
        </button>
        <h1 style={{ fontSize: '28px' }}>Mis canciones</h1>
      </header>
      <p class="suave">
        Cargá un archivo MIDI (.mid) de una canción que te guste y sacala de oído, de a pedacitos. Queda guardada solo en este dispositivo.
      </p>

      {eligiendo ? (
        <section class="tarjeta" aria-labelledby="pista-titulo" style={{ padding: '16px', display: 'grid', gap: '12px' }}>
          <h2 id="pista-titulo" style={{ fontSize: '22px' }}>
            ¿Cuál es la melodía?
          </h2>
          <p class="suave" style={{ fontSize: '15px' }}>
            La primera es la que más parece una melodía. Escuchalas y elegí la que se canta.
          </p>
          <div class="lista-pistas" role="radiogroup" aria-label="Pistas del archivo">
            {eligiendo.pistas.map((p, k) => (
              <div key={k} class="fila pista-midi">
                <label class="fila" style={{ flex: 1, gap: '10px' }}>
                  <input type="radio" name="pista" checked={eligiendo.elegida === k} onChange={() => setEligiendo({ ...eligiendo, elegida: k })} />
                  {describirPista(p, k)}
                </label>
                <button class="chip" aria-label={`Escuchar ${describirPista(p, k)}`} onClick={() => escucharPista(p)}>
                  Escuchar
                </button>
              </div>
            ))}
          </div>
          <label style={{ display: 'grid', gap: '4px' }}>
            Nombre
            <input class="texto-progreso" value={eligiendo.titulo} onInput={(e) => setEligiendo({ ...eligiendo, titulo: (e.target as HTMLInputElement).value })} />
          </label>
          <button class="boton" onClick={guardarElegida}>
            Guardar canción
          </button>
          <button class="boton2" onClick={() => setEligiendo(null)}>
            Cancelar
          </button>
        </section>
      ) : (
        <button class="boton2" onClick={() => archivo.current?.click()}>
          Cargar archivo MIDI
        </button>
      )}
      <input ref={archivo} type="file" accept=".mid,.midi,audio/midi,audio/x-midi" class="sr" onChange={(e) => void cargar(e)} aria-label="Archivo MIDI" />
      {error && (
        <p role="alert" class="aviso mal" style={{ padding: '12px' }}>
          {error}
        </p>
      )}

      {canciones && canciones.length > 0 && (
        <section aria-label="Canciones guardadas" style={{ display: 'grid', gap: '10px' }}>
          {canciones.map((c) => {
            const total = totalPedacitos(c)
            const fin = c.avance >= total
            return (
              <div key={c.id} class="tarjeta cancion" style={{ padding: '14px 16px', display: 'grid', gap: '8px' }}>
                <div class="fila" style={{ justifyContent: 'space-between' }}>
                  <strong>{c.titulo}</strong>
                  <span class="suave">{fin ? 'Sacada entera' : `${Math.min(c.avance, total)} de ${plural(total, 'pedacito', 'pedacitos')}`}</span>
                </div>
                <div class="barra-avance" aria-hidden="true">
                  <i style={{ width: `${(100 * Math.min(c.avance, total)) / total}%` }} />
                </div>
                <div class="fila" style={{ flexWrap: 'wrap' }}>
                  <button class="boton2" onClick={() => ir({ a: 'cascada', id: c.id })}>
                    Tocarla con notas cayendo
                  </button>
                  <button class="boton2" onClick={() => ir({ a: 'practica', modo: 'cancion', id: c.id, volver: 'canciones' })}>
                    {fin ? 'Tocarla otra vez' : c.avance ? 'Seguir sacándola' : 'Sacarla de oído'}
                  </button>
                  {borrando === c.id ? (
                    <>
                      <button class="enlace" onClick={() => (guardar(canciones.filter((x) => x.id !== c.id)), setBorrando(null))}>
                        Sí, borrar
                      </button>
                      <button class="enlace" onClick={() => setBorrando(null)}>
                        No
                      </button>
                    </>
                  ) : (
                    <button class="enlace" aria-label={`Borrar ${c.titulo}`} onClick={() => setBorrando(c.id)}>
                      Borrar
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </section>
      )}

      <section class="tarjeta" style={{ padding: '14px 16px', display: 'grid', gap: '8px' }}>
        <strong>El acorde que suena</strong>
        <p class="suave" style={{ fontSize: '15px' }}>
          {acordes ? 'Suena un acorde, la de abajo está marcada y lo completás de oído.' : 'Se abre cuando aprendas el acorde mayor (día 8).'}
        </p>
        {acordes && (
          <button class="boton2" onClick={() => ir({ a: 'practica', modo: 'acordes', volver: 'canciones' })}>
            Practicar de oído
          </button>
        )}
      </section>
      <p class="suave" style={{ fontSize: '14px' }}>
        ¿De dónde saco un MIDI? Buscá "nombre de la canción midi" en internet, o exportá un clip MIDI desde Ableton (clic derecho en el clip, Exportar clip MIDI).
      </p>
    </main>
  )
}

const LECCION_PRACTICA = { id: 'practica', introduce: [] } as unknown as Leccion

export function PracticaPantalla(ctx: Ctx & { modo: 'cancion' | 'acordes'; id?: string; volver: 'inicio' | 'canciones' }) {
  const { progreso, ir, modo } = ctx
  const [canciones, guardar] = useCanciones()
  const [intento, setIntento] = useState(0)
  const [resultado, setResultado] = useState<{ r: Resultado; avance: number; rondas: number } | null>(null)
  const midi = useMidi()
  const nombres = primario(progreso.ajustes, 1)
  const volver = () => ir(ctx.volver === 'canciones' ? { a: 'canciones' } : { a: 'inicio' })
  const cancion = canciones?.find((c) => c.id === ctx.id)
  const acordes = acordesDeOido(leccionesCumplidas(progreso))

  const total = cancion ? totalPedacitos(cancion) : 0
  // terminada la canción, se vuelve a tocar desde el principio
  const desde = cancion ? (cancion.avance >= total ? 0 : cancion.avance) : 0
  const conMenores = acordes?.conMenores ?? false
  // el mismo paso mientras no cambie: Jugar arma el ejercicio a partir de él
  const paso = useMemo(
    () => (modo === 'cancion' ? (cancion ? pasoDeOido(cancion, desde) : null) : pasoAcordesDeOido(conMenores)),
    [modo, cancion?.id, cancion?.notas, desde, conMenores],
  )

  if (modo === 'cancion' && !canciones) return null
  const barra = (
    <header class="barra">
      <button class="icono" aria-label="Volver" onClick={volver}>
        <Atras />
      </button>
      <h1 style={{ fontSize: '22px', flex: 1 }}>{modo === 'cancion' ? (cancion?.titulo ?? 'Canción') : 'El acorde que suena'}</h1>
      {!resultado && paso && (
        <button class="icono" aria-label="Reiniciar ejercicio" title="Reiniciar ejercicio" onClick={() => setIntento((n) => n + 1)}>
          <Repetir />
        </button>
      )}
    </header>
  )

  if (!paso) {
    return (
      <main class="pantalla">
        {barra}
        <p>No encontré esa canción en este dispositivo.</p>
        <button class="boton" onClick={() => ir({ a: 'canciones' })}>
          Ir a Mis canciones
        </button>
      </main>
    )
  }

  if (resultado) {
    const { avance, rondas, r: res } = resultado
    const terminada = cancion && avance >= total
    return (
      <main class="pantalla">
        {barra}
        <section class="tarjeta">
          <h2 style={{ fontSize: '30px' }}>{terminada ? '¡Sacaste la canción entera!' : modo === 'cancion' ? `Sacaste ${plural(rondas, 'pedacito', 'pedacitos')}` : '¡Listo!'}</h2>
          <p style={{ marginTop: '8px' }}>
            {res.errores ? `Con ${plural(res.errores, 'error', 'errores')}: es parte de sacar de oído.` : 'Sin errores.'}
            {cancion && !terminada ? ` Vas ${avance} de ${total}.` : ''}
          </p>
        </section>
        {cancion && (
          <button
            class="boton2"
            onClick={() => {
              void prepararAudio()
              const n = pedacitos(cancion.notas).slice(0, avance).flat()
              tocarFrase(
                n.map((x) => x.m),
                n.map((x) => x.t - n[0].t),
                n.map((x) => x.d),
              )
            }}
          >
            Escuchar lo que llevás
          </button>
        )}
        <span class="espacio" />
        <button class="boton2" onClick={volver}>
          Volver
        </button>
        <button
          class="boton"
          onClick={() => {
            setResultado(null)
            setIntento((n) => n + 1)
          }}
        >
          {modo === 'acordes' ? 'Otra vez' : terminada ? 'Tocarla desde el principio' : 'Seguir con los próximos'}
        </button>
      </main>
    )
  }

  return (
    <main class={`pantalla jugando${midi.estado === 'conectado' ? ' con-midi' : ''}`} style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
      {barra}
      {progreso.ajustes.silencio && (
        <p class="aviso mal" role="alert" style={{ padding: '8px 12px' }}>
          La app está en silencio: activá el sonido en Ajustes para escuchar.
        </p>
      )}
      <Jugar
        key={`${desde}-${intento}`}
        paso={paso}
        leccion={LECCION_PRACTICA}
        nombres={nombres}
        onTerminar={(r) => {
          const avance = Math.min(total, desde + paso.rondas)
          if (cancion && canciones) guardar(canciones.map((c) => (c.id === cancion.id ? { ...c, avance } : c)))
          setResultado({ r, avance, rondas: paso.rondas })
        }}
      />
    </main>
  )
}
