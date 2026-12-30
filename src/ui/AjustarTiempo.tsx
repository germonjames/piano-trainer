// "Ajustar el tiempo": tocás con unos clics y la app aprende cuánto tarda tu equipo, para descontarlo.
import { useEffect, useRef, useState } from 'preact/hooks'
import { alTocarMidi } from '../audio/midi'
import { metronomo, prepararAudio } from '../audio/piano'
import { guardarDesfase, leerDesfase, medirDesfase } from '../core/desfase'
import { segundos } from './textos'

const PULSO = 800
const CLICS = 12
const IGNORAR = 3 // los primeros clics son para agarrar el ritmo

export function AjustarTiempo({ abierto = false }: { abierto?: boolean }) {
  const [ver, setVer] = useState(abierto)
  const [estado, setEstado] = useState<'listo' | 'midiendo' | 'hecho' | 'fallo'>('listo')
  const [desfase, setDesfase] = useState(leerDesfase())
  const [cuenta, setCuenta] = useState(0)
  const toques = useRef<number[]>([])
  const fin = useRef<(() => void) | null>(null)
  useEffect(() => () => fin.current?.(), [])

  const empezar = () => {
    void prepararAudio()
    toques.current = []
    setCuenta(0)
    setEstado('midiendo')
    const desde = performance.now() + 600
    const clics = Array.from({ length: CLICS }, (_, n) => desde + n * PULSO)
    const parar = metronomo(desde, PULSO, (n) => n % 4 === 0)
    const sacar = alTocarMidi((m) => m.on && anotar(m.t ?? performance.now()))
    const reloj = window.setTimeout(() => {
      parar()
      sacar()
      fin.current = null
      const d = medirDesfase(clics.slice(IGNORAR), toques.current)
      if (d === null) return setEstado('fallo')
      guardarDesfase(d)
      setDesfase(d)
      setEstado('hecho')
    }, desde + CLICS * PULSO - PULSO / 2 - performance.now())
    fin.current = () => (parar(), sacar(), clearTimeout(reloj))
  }
  const anotar = (t: number) => {
    toques.current.push(t)
    setCuenta(toques.current.length)
  }

  if (!ver)
    return (
      <button class="enlace ajustar-tiempo" onClick={() => setVer(true)}>
        ¿Te marca tarde o antes sin razón? Ajustar el tiempo
      </button>
    )
  return (
    <section class="tarjeta ajustar-tiempo" aria-label="Ajustar el tiempo" style={{ padding: '14px 16px', display: 'grid', gap: '10px' }}>
      <strong>Ajustar el tiempo</strong>
      <p class="suave" style={{ fontSize: '15px' }}>
        Van a sonar {CLICS} clics. Tocá una tecla cualquiera (o el botón de abajo) justo con cada clic, como lo escuchás. La app mide cuánto tarda tu equipo y lo descuenta.
      </p>
      {estado === 'midiendo' ? (
        <button class="boton" onPointerDown={(e) => (e.preventDefault(), anotar(performance.now()))}>
          Tocar con el clic ({cuenta})
        </button>
      ) : (
        <button class="boton2" onClick={empezar}>
          {estado === 'listo' ? 'Empezar' : 'Medir otra vez'}
        </button>
      )}
      <p role="status" class="estado-ajuste" style={{ fontSize: '15px' }}>
        {estado === 'hecho'
          ? desfase > 20
            ? `Listo: tu equipo tarda ${segundos(desfase)}. Desde ahora se descuenta.`
            : 'Listo: casi no hay demora. Si te marca tarde, es que estás tocando tarde.'
          : estado === 'fallo'
            ? 'No alcanzaron los toques: tocá con cada clic, no más rápido ni más lento.'
            : desfase
              ? `Ahora se descuenta ${segundos(desfase)}.`
              : ''}
      </p>
      {desfase !== 0 && estado !== 'midiendo' && (
        <button class="enlace" style={{ justifySelf: 'start' }} onClick={() => (guardarDesfase(0), setDesfase(0), setEstado('listo'))}>
          No descontar nada
        </button>
      )}
    </section>
  )
}
