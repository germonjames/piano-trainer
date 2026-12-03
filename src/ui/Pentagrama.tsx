// Pentagrama con una nota escrita, en clave de sol o de fa.
import { esNegra } from '../core/teoria'

const LETRA = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6] // semitono -> grado (C=0 ... B=6)
// grado de la línea de abajo: Mi4 en sol, Sol2 en fa
const BASE = { sol: 4 * 7 + 2, fa: 2 * 7 + 4 }
const PASO = 7 // medio espacio, en px del viewBox

export function Pentagrama({ midi, clave }: { midi: number; clave: 'sol' | 'fa' }) {
  const grado = (Math.floor(midi / 12) - 1) * 7 + LETRA[midi % 12]
  const pos = grado - BASE[clave] // 0 = línea de abajo, 8 = línea de arriba
  const abajo = 96
  const y = (p: number) => abajo - p * PASO
  const x = 150
  const adicionales: number[] = []
  for (let p = -2; p >= pos; p -= 2) adicionales.push(p)
  for (let p = 10; p <= pos; p += 2) adicionales.push(p)
  return (
    <svg class="pentagrama" data-nota={midi} viewBox="0 0 240 140" role="img" aria-label={`Una nota en clave de ${clave}`}>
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
      {adicionales.map((p) => (
        <line key={`a${p}`} class="adicional" x1={x - 17} x2={x + 17} y1={y(p)} y2={y(p)} />
      ))}
      {esNegra(midi) && (
        <text class="alteracion" x={x - 30} y={y(pos) + 8} font-size="26">
          ♯
        </text>
      )}
      <ellipse class="cabeza" cx={x} cy={y(pos)} rx="10" ry="7" transform={`rotate(-20 ${x} ${y(pos)})`} />
      <text class="nombre-clave" x="232" y="134" text-anchor="end">
        Clave de {clave}
      </text>
    </svg>
  )
}
