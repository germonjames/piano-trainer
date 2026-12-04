// Pentagrama con una o varias notas escritas, en clave de sol o de fa.
import { esNegra } from '../core/teoria'
import { colorNota } from './Teclado'

const LETRA = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6] // semitono -> grado (C=0 ... B=6)
// grado de la línea de abajo: Mi4 en sol, Sol2 en fa
const BASE = { sol: 4 * 7 + 2, fa: 2 * 7 + 4 }
const PASO = 7 // medio espacio, en px del viewBox
const ABAJO = 100

export interface NotaEscrita {
  midi: number
  /** Nombre debajo del pentagrama (solo cuando se está enseñando). */
  nombre?: string
  /** Cabeza del color de la nota, como en el teclado (solo cuando se está enseñando). */
  color?: boolean
  /** Resaltada (la que está sonando). */
  activa?: boolean
}

const y = (p: number) => ABAJO - p * PASO
const posicion = (midi: number, clave: 'sol' | 'fa') => (Math.floor(midi / 12) - 1) * 7 + LETRA[((midi % 12) + 12) % 12] - BASE[clave]

export function Pentagrama({ notas, clave }: { notas: NotaEscrita[]; clave: 'sol' | 'fa' }) {
  const desde = 78
  const hasta = 214
  const xs = notas.map((_, k) => (notas.length === 1 ? 150 : desde + ((hasta - desde) * k) / (notas.length - 1)))
  const conNombres = notas.some((n) => n.nombre)
  return (
    <svg
      class="pentagrama"
      data-nota={notas.length === 1 ? notas[0].midi : undefined}
      viewBox={`0 0 240 ${conNombres ? 158 : 140}`}
      role="img"
      aria-label={notas.length === 1 ? `Una nota en clave de ${clave}` : `Notas en clave de ${clave}`}
    >
      {[0, 2, 4, 6, 8].map((p) => (
        <line key={p} x1="8" x2="232" y1={y(p)} y2={y(p)} />
      ))}
      {clave === 'sol' ? (
        <text class="clave" x="14" y={y(2) + 22} font-size="78">
          𝄞
        </text>
      ) : (
        <text class="clave" x="12" y={y(6) + 42} font-size="72">
          𝄢
        </text>
      )}
      <text class="nombre-clave" x="232" y="16" text-anchor="end">
        Clave de {clave}
      </text>
      {notas.map((n, k) => {
        const pos = posicion(n.midi, clave)
        const x = xs[k]
        const adicionales: number[] = []
        for (let p = -2; p >= pos; p -= 2) adicionales.push(p)
        for (let p = 10; p <= pos; p += 2) adicionales.push(p)
        return (
          <g key={k} class={`nota-escrita ${n.activa ? 'activa' : ''} ${n.color ? 'color' : ''}`} style={n.color ? colorNota(n.midi) : undefined}>
            {adicionales.map((p) => (
              <line key={p} class="adicional" x1={x - 15} x2={x + 15} y1={y(p)} y2={y(p)} />
            ))}
            {esNegra(n.midi) && (
              <text class="alteracion" x={x - 28} y={y(pos) + 8} font-size="26">
                ♯
              </text>
            )}
            <ellipse class="cabeza" cx={x} cy={y(pos)} rx="9.5" ry="6.8" transform={`rotate(-20 ${x} ${y(pos)})`} />
            {n.nombre && (
              <text class="nombre-nota" x={x} y="150" text-anchor="middle">
                {n.nombre}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
