// Pentagrama con una o varias notas escritas, en clave de sol o de fa.
import { esNegra } from '../core/teoria'
import { colorNota } from './Teclado'

const LETRA = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6] // semitono -> grado (C=0 ... B=6)
// grado de la línea de abajo: Mi4 en sol, Sol2 en fa
const BASE = { sol: 4 * 7 + 2, fa: 2 * 7 + 4 }
const PASO = 9 // medio espacio, en px del viewBox
const ABAJO = 126

export interface NotaEscrita {
  midi: number
  /** Nombre debajo del pentagrama (solo cuando se está enseñando). */
  nombre?: string
  /** Cabeza del color de la nota, como en el teclado (solo cuando se está enseñando). */
  color?: boolean
  /** Resaltada (la que está sonando). */
  activa?: boolean
  /** Segunda línea de texto debajo del nombre, ej. "línea 1". */
  detalle?: string
  /** Resaltar la línea o el espacio donde cae (ayuda a distinguir notas vecinas). */
  marcar?: boolean
}

/** "rayita", "línea 2", "espacio 1", "debajo", "arriba": dónde cae una nota, contando desde abajo. */
export function lugarEnPentagrama(midi: number, clave: 'sol' | 'fa'): string {
  const pos = posicion(midi, clave)
  if (pos >= 0 && pos <= 8) return pos % 2 === 0 ? `línea ${pos / 2 + 1}` : `espacio ${(pos + 1) / 2}`
  if (pos === -1) return 'debajo'
  if (pos === 9) return 'arriba'
  return pos % 2 === 0 ? 'rayita' : 'junto a la rayita'
}

const y = (p: number) => ABAJO - p * PASO
const posicion = (midi: number, clave: 'sol' | 'fa') => (Math.floor(midi / 12) - 1) * 7 + LETRA[((midi % 12) + 12) % 12] - BASE[clave]

export function Pentagrama({ notas, clave, etiqueta = true }: { notas: NotaEscrita[]; clave: 'sol' | 'fa'; etiqueta?: boolean }) {
  // con muchas notas el pentagrama se hace más largo para que los nombres no se pisen
  const ancho = notas.length > 1 ? Math.max(240, 92 + 34 * (notas.length - 1) + 28) : 240
  const desde = 92
  const hasta = ancho - 26
  const xs = notas.map((_, k) => (notas.length === 1 ? 150 : desde + ((hasta - desde) * k) / (notas.length - 1)))
  const conNombres = notas.some((n) => n.nombre)
  const conDetalle = notas.some((n) => n.detalle)
  const escalonado = conDetalle && notas.length > 1 // con varias notas, los detalles van en dos filas para que no se pisen
  // se recorta el espacio de arriba que no usa ninguna nota (la clave de sol sobresale unos 26 por encima)
  const arriba = Math.max(0, Math.min(y(8) - 30, ...notas.map((n) => y(posicion(n.midi, clave)) - 16)))
  const alto = escalonado ? 222 : conDetalle ? 206 : conNombres ? 188 : 160
  return (
    <svg
      class="pentagrama"
      data-nota={notas.length === 1 ? notas[0].midi : undefined}
      viewBox={`0 ${arriba} ${ancho} ${alto - arriba}`}
      role="img"
      aria-label={notas.length === 1 ? `Una nota en clave de ${clave}` : `Notas en clave de ${clave}`}
    >
      {notas.map((n, k) => {
          if (!n.marcar) return null
          const pos = posicion(n.midi, clave)
          if (pos < -1 || pos > 9) return null // en una rayita: se marca la rayita
          return pos % 2 === 0 ? (
            <line key={`m${k}`} class="marca-linea" x1="8" x2={ancho - 8} y1={y(pos)} y2={y(pos)} />
          ) : (
            <rect key={`m${k}`} class="marca-espacio" x="8" width={ancho - 16} y={y(pos + 1)} height={2 * PASO} />
          )
        })}
      {[0, 2, 4, 6, 8].map((p) => (
        <line key={p} x1="8" x2={ancho - 8} y1={y(p)} y2={y(p)} />
      ))}
      {clave === 'sol' ? (
        <text class="clave" x="12" y={y(2) + 28} font-size="100">
          𝄞
        </text>
      ) : (
        <text class="clave" x="10" y={y(6) + 54} font-size="92">
          𝄢
        </text>
      )}
      {etiqueta && (
        <text class="nombre-clave" x={ancho - 8} y={arriba + 14} text-anchor="end">
          Clave de {clave}
        </text>
      )}
      {notas.map((n, k) => {
        const pos = posicion(n.midi, clave)
        const x = xs[k]
        const adicionales: number[] = []
        for (let p = -2; p >= pos; p -= 2) adicionales.push(p)
        for (let p = 10; p <= pos; p += 2) adicionales.push(p)
        return (
          <g key={k} class={`nota-escrita ${n.activa ? 'activa' : ''} ${n.color ? 'color' : ''}`} style={n.color ? colorNota(n.midi) : undefined}>
            {adicionales.map((p) => (
              <line key={p} class={`adicional ${n.marcar && p === pos ? 'marca-linea' : ''}`} x1={x - 18} x2={x + 18} y1={y(p)} y2={y(p)} />
            ))}
            {esNegra(n.midi) && (
              <text class="alteracion" x={x - 34} y={y(pos) + 10} font-size="32">
                ♯
              </text>
            )}
            <ellipse class="cabeza" cx={x} cy={y(pos)} rx="12" ry="8.6" transform={`rotate(-20 ${x} ${y(pos)})`} />
            {n.nombre && (
              <text class="nombre-nota" x={x} y="180" text-anchor="middle">
                {n.nombre}
              </text>
            )}
            {n.detalle && (
              <text class="detalle-nota" x={x} y={escalonado ? 198 + (k % 2) * 16 : 198} text-anchor="middle">
                {n.detalle}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
