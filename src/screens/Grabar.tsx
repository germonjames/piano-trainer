import { useEffect, useRef, useState } from 'preact/hooks'
import { alTocarMidi, appSuenaConTeclado } from '../audio/midi'
import { prepararAudio, tocarNota } from '../audio/piano'
import type { Resultado } from '../core/motor'
import type { Paso } from '../core/tipos'
import { Teclado } from '../ui/Teclado'
import { reloj } from '../ui/textos'

interface Nota {
  nota: number
  t: number
  fin?: number
  volumen: number
}

/** Grabarse tocando un rato y escucharse. No se mide: es para oír cómo suena. */
export function Grabar({ paso, teclas, onTerminar }: { paso: Paso; teclas: number[]; onTerminar: (r: Resultado) => void }) {
  const segundos = paso.grabar!.segundos
  const [fase, setFase] = useState<'listo' | 'grabando' | 'hecho'>('listo')
  const faseRef = useRef(fase)
  faseRef.current = fase
  const notas = useRef<Nota[]>([])
  const inicio = useRef(0)
  const [ahora, setAhora] = useState(0)
  const [cantidad, setCantidad] = useState(0)
  const [escuchando, setEscuchando] = useState(false)

  const apretar = (nota: number, volumen: number) => {
    if (faseRef.current !== 'grabando') return
    notas.current.push({ nota, t: performance.now(), volumen })
    setCantidad(notas.current.length)
  }
  const soltar = (nota: number) => {
    const n = notas.current.findLast((x) => x.nota === nota && x.fin === undefined)
    if (n) n.fin = performance.now()
  }

  useEffect(
    () =>
      alTocarMidi((m) => {
        const volumen = 0.3 + (0.6 * m.velocidad) / 127
        if (m.on && appSuenaConTeclado()) tocarNota(m.nota, { volumen })
        if (m.on) apretar(m.nota, volumen)
        else soltar(m.nota)
      }),
    [],
  )

  const parar = () => {
    const fin = performance.now()
    for (const n of notas.current) n.fin ??= fin
    setFase('hecho')
  }
  useEffect(() => {
    if (fase !== 'grabando') return
    const id = setInterval(() => {
      setAhora(performance.now())
      if (performance.now() - inicio.current >= segundos * 1000) parar()
    }, 200)
    return () => clearInterval(id)
  }, [fase])

  const grabar = () => {
    void prepararAudio()
    notas.current = []
    setCantidad(0)
    inicio.current = performance.now()
    setAhora(inicio.current)
    setFase('grabando')
  }
  const escuchar = () => {
    const t0 = notas.current[0]?.t ?? 0
    for (const n of notas.current) tocarNota(n.nota, { cuando: (n.t - t0) / 1000, duracion: Math.max(0.2, (n.fin! - n.t) / 1000), volumen: n.volumen })
    const largo = notas.current.length ? notas.current.at(-1)!.fin! - t0 : 0
    setEscuchando(true)
    window.setTimeout(() => setEscuchando(false), largo + 800)
  }
  const seguir = () =>
    onTerminar({ pasoId: paso.id, aciertos: 0, errores: 0, tiemposMs: [], erroresDetalle: [], duracionMs: 0, ayudas: 0, porClase: [] })

  const restante = Math.max(0, segundos * 1000 - (ahora - inicio.current))
  return (
    <>
      <div class="pedido">
        <p class="consigna">{paso.consigna}</p>
        <h1 class="texto">{fase === 'hecho' ? 'Escuchate' : `Grabate ${segundos >= 60 ? `${segundos / 60} minuto${segundos > 60 ? 's' : ''}` : `${segundos} segundos`}`}</h1>
      </div>
      <div class="grabar">
        {fase === 'listo' && (
          <>
            <p class="suave">No se mide nada: es para que te escuches como te escucharía otro. Cuando quieras, tocá Grabar y empezá.</p>
            <button class="boton" onClick={grabar}>
              Grabar
            </button>
          </>
        )}
        {fase === 'grabando' && (
          <>
            <p class="reloj-grande" role="timer">
              <span class="rec" aria-hidden="true">● </span>
              {reloj(restante)}
            </p>
            <p class="suave" aria-live="polite">
              {cantidad} {cantidad === 1 ? 'nota' : 'notas'}
            </p>
            <button class="boton2" onClick={parar}>
              Parar
            </button>
          </>
        )}
        {fase === 'hecho' && (
          <>
            <p class="suave">
              {cantidad ? `Grabaste ${cantidad} notas. Escuchá: ¿los cambios caen parejos? ¿Algún acorde suena sucio?` : 'No se grabó ninguna nota. ¿Está conectado el teclado?'}
            </p>
            {cantidad > 0 && (
              <button class="boton2" onClick={escuchar} disabled={escuchando}>
                {escuchando ? 'Sonando…' : 'Escuchar la grabación'}
              </button>
            )}
            <button class="boton2" onClick={grabar}>
              Grabar de nuevo
            </button>
            <button class="boton" onClick={seguir}>
              Seguir
            </button>
          </>
        )}
      </div>
      <span class="espacio" />
      <Teclado
        teclas={teclas}
        marcas={{}}
        onTocar={(m) => {
          tocarNota(m)
          apretar(m, 0.8)
          window.setTimeout(() => soltar(m), 400)
        }}
      />
    </>
  )
}
