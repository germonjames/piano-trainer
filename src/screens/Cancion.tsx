import { useState } from 'preact/hooks'
import type { Ajustes } from '../core/progreso'
import { leerAcordes } from '../core/teoria'
import type { Paso } from '../core/tipos'

const cache = new Map<string, Paso>()

/** El paso con los acordes de la canción elegida (los del JSON quedan de ejemplo). El mismo objeto mientras no cambie. */
export function pasoConCancion(paso: Paso, c: NonNullable<Ajustes['cancion']>): Paso {
  const clave = `${paso.id}|${c.acordes}|${c.bpm}`
  const listo = cache.get(clave)
  if (listo) return listo
  const acordes = leerAcordes(c.acordes)
  const nuevo = typeof acordes === 'string' ? paso : { ...paso, acordes, objetivos: [...new Set(acordes.map((a) => a.raiz))], pulso: { ...paso.pulso!, bpm: c.bpm } }
  cache.set(clave, nuevo)
  return nuevo
}

/** Antes del paso: escribir los acordes de la canción que se quiere tocar. */
export function ElegirCancion({ paso, cancion, onElegir }: { paso: Paso; cancion?: Ajustes['cancion']; onElegir: (c: NonNullable<Ajustes['cancion']>) => void }) {
  const ejemplo = paso.acordes!.map((a) => `${a.raiz}${a.calidad === 'menor' ? 'm' : ''}`).join(' ')
  const [titulo, setTitulo] = useState(cancion?.titulo ?? '')
  const [acordes, setAcordes] = useState(cancion?.acordes ?? ejemplo)
  const [bpm, setBpm] = useState(cancion?.bpm ?? paso.pulso!.bpm)
  const [error, setError] = useState<string | null>(null)
  const usar = () => {
    const r = leerAcordes(acordes)
    if (typeof r === 'string') return setError(r)
    onElegir({ titulo: titulo.trim(), acordes: acordes.trim(), bpm })
  }
  return (
    <section class="tarjeta" style={{ padding: '16px', display: 'grid', gap: '12px' }}>
      <h2 style={{ fontSize: '24px' }}>Tu canción</h2>
      <p class="suave">
        Elegí una canción que te guste con pocos acordes. Buscá sus acordes (por ejemplo, "nombre de la canción acordes") y escribilos en el orden en que suenan, la parte que más se repite.
      </p>
      <label style={{ display: 'grid', gap: '4px' }}>
        Nombre (opcional)
        <input class="texto-progreso" value={titulo} onInput={(e) => setTitulo((e.target as HTMLInputElement).value)} maxLength={60} />
      </label>
      <label style={{ display: 'grid', gap: '4px' }}>
        Acordes, separados por espacios
        <input class="texto-progreso" value={acordes} onInput={(e) => (setAcordes((e.target as HTMLInputElement).value), setError(null))} autoCapitalize="off" spellcheck={false} />
      </label>
      <label style={{ display: 'grid', gap: '4px' }}>
        Velocidad: {bpm} por minuto
        <input type="range" min={50} max={100} step={5} value={bpm} onInput={(e) => setBpm(Number((e.target as HTMLInputElement).value))} />
      </label>
      {error && (
        <p class="aviso mal" role="alert">
          {error}
        </p>
      )}
      <button class="boton" onClick={usar}>
        Practicar con estos acordes
      </button>
    </section>
  )
}
