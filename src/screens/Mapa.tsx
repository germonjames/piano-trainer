import type { Ctx } from '../app'
import { plan } from '../content'
import { diaDeHoy, estadoDias } from '../core/planificador'
import { Atras, Candado, Check } from '../ui/Iconos'
import { FASES, fechaCorta } from '../ui/textos'

const ESTADO: Record<string, string> = { cumplido: 'Cumplido', disponible: 'Disponible', manana: 'Se abre mañana', bloqueado: 'Bloqueado' }

export function Mapa({ progreso, hoy, ir }: Ctx) {
  const estados = estadoDias(plan, progreso.dias, hoy, progreso.adelantos)
  const actual = diaDeHoy(estados).dia
  return (
    <main class="pantalla">
      <header class="barra">
        <button class="icono" aria-label="Volver" onClick={() => ir({ a: 'inicio' })}>
          <Atras />
        </button>
        <h1 style={{ fontSize: '28px' }}>Mapa de 56 días</h1>
      </header>
      {[1, 2, 3, 4].map((fase) => (
        <section key={fase} aria-label={FASES[fase]}>
          <h2 class="fase-titulo">{FASES[fase]}</h2>
          <ol style={{ listStyle: 'none', padding: 0, margin: '8px 0 0', display: 'grid', gap: '8px' }}>
            {estados
              .filter((d) => d.fase === fase)
              .map((d) => (
                <li key={d.dia}>
                  <div class={`dia ${d.estado} ${d.repaso ? 'repaso' : ''} ${d.dia === actual ? 'actual' : ''}`} aria-current={d.dia === actual ? 'step' : undefined}>
                    <span class="num">{d.dia}</span>
                    <span>
                      {d.lecciones.map((l) => (
                        <span key={l.id} style={{ display: 'block', fontWeight: 700 }}>
                          {l.titulo}
                        </span>
                      ))}
                      <small>
                        {d.repaso ? 'Repaso, sin contenido nuevo. ' : ''}
                        {fechaCorta(d.fecha)}
                      </small>
                    </span>
                    <span aria-label={ESTADO[d.estado]} title={ESTADO[d.estado]} style={{ color: d.estado === 'cumplido' ? 'var(--ok)' : 'var(--muted)' }}>
                      {d.estado === 'cumplido' ? <Check /> : d.estado === 'bloqueado' ? <Candado /> : d.estado === 'manana' ? <small>Mañana</small> : null}
                    </span>
                  </div>
                </li>
              ))}
          </ol>
        </section>
      ))}
    </main>
  )
}
