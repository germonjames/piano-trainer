import { claseDe, esNegra } from '../core/teoria'

const COLOR: Record<string, string> = { C: 'do', D: 're', E: 'mi', F: 'fa', G: 'sol', A: 'la', B: 'si' }

export function colorNota(midi: number) {
  const n = COLOR[claseDe(midi)[0]]
  return { '--color-nota': `var(--${n})`, '--color-nota-ink': `var(--${n}-ink)` } as Record<string, string>
}

export interface Marca {
  /** ref: tecla de partida de un intervalo. guia: nombre visible para aprender. */
  estado: 'ok' | 'mal' | 'ref' | 'guia'
  /** Nombre a mostrar en la tecla (solo después de acertar). */
  nombre?: [string, string]
}

interface Props {
  teclas: number[]
  marcas: Record<number, Marca>
  onTocar: (midi: number) => void
  alto?: string
  deshabilitado?: boolean
}

export function Teclado({ teclas, marcas, onTocar, alto, deshabilitado }: Props) {
  const blancas = teclas.filter((m) => !esNegra(m))
  const ancho = 100 / blancas.length
  const pulsar = (m: number) => (e: Event) => {
    e.preventDefault()
    if (!deshabilitado) onTocar(m)
  }
  const teclado = (m: number) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') pulsar(m)(e)
  }
  const contenido = (m: number) => {
    const n = marcas[m]?.nombre
    return n ? (
      <span class="nombre">
        {n[0]}
        <em>{n[1]}</em>
      </span>
    ) : null
  }
  let iBlanca = -1
  return (
    <div class="teclado" style={alto ? { height: alto } : undefined} role="group" aria-label="Teclado">
      {teclas.map((m) => {
        const marca = marcas[m]
        const cls = `tecla ${marca ? marca.estado : ''}`
        if (!esNegra(m)) {
          iBlanca++
          return (
            <button key={m} class={`${cls} blanca`} style={colorNota(m)} data-midi={m} aria-label={`Tecla blanca ${iBlanca + 1}${marca?.estado === 'ref' ? ', marcada' : ''}`} onPointerDown={pulsar(m)} onKeyDown={teclado(m)}>
              {contenido(m)}
            </button>
          )
        }
        const left = (iBlanca + 1) * ancho
        return (
          <button
            key={m}
            class={`${cls} negra`}
            data-midi={m}
            aria-label={`Tecla negra después de la blanca ${iBlanca + 1}${marca?.estado === 'ref' ? ', marcada' : ''}`}
            style={{ ...colorNota(m - 1), left: `calc(${left}% - ${ancho * 0.31}%)`, width: `${ancho * 0.62}%` }}
            onPointerDown={pulsar(m)}
            onKeyDown={teclado(m)}
          >
            {contenido(m)}
          </button>
        )
      })}
    </div>
  )
}
