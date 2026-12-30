import { useState } from 'preact/hooks'
import { buscarVersion, useVersionNueva, VERSION } from './version'

/** En Ajustes: qué versión tenés y un botón para traer la última. */
export function VersionApp() {
  const nueva = useVersionNueva()
  const [buscando, setBuscando] = useState(false)
  const [nada, setNada] = useState(false)
  return (
    <section aria-label="Versión de la app" class="version-app" style={{ display: 'grid', gap: '6px' }}>
      <p class="suave" style={{ fontSize: '14px' }}>Versión {VERSION}</p>
      {nueva ? (
        <button class="boton2" onClick={() => location.reload()}>
          Hay una versión nueva: actualizar
        </button>
      ) : (
        <button
          class="enlace"
          style={{ justifySelf: 'start' }}
          disabled={buscando}
          onClick={async () => {
            setBuscando(true)
            await buscarVersion()
            // si llega una nueva, el aviso cambia solo; si no, se avisa
            window.setTimeout(() => (setBuscando(false), setNada(true)), 4000)
          }}
        >
          {buscando ? 'Buscando…' : nada ? 'Ya tenés la última. Buscar otra vez' : 'Buscar actualización'}
        </button>
      )}
    </section>
  )
}
