import type { Ctx } from '../app'
import { lecciones } from '../content'
import { plan } from '../content'
import { diaAdelantable, diaDeHoy, estadoDias, proximaLeccion } from '../core/planificador'
import { leccionesCumplidas } from '../core/progreso'
import { calcularRacha } from '../core/racha'
import { prepararAudio } from '../audio/piano'
import { Ajustes, Check } from '../ui/Iconos'
import { FASES, plural, segundos } from '../ui/textos'

export function Inicio({ progreso, hoy, ir, actualizar }: Ctx) {
  const estados = estadoDias(plan, progreso.dias, hoy, progreso.adelantos)
  const dia = diaDeHoy(estados)
  const cumplidas = leccionesCumplidas(progreso)
  const racha = calcularRacha(progreso.fechasMeta, hoy)
  const sesiones = progreso.sesiones[hoy] ?? 0
  const siguiente = estados.find((d) => d.dia === dia.dia + 1)
  const proxima = proximaLeccion(dia, cumplidas)
  const escrita = !!lecciones[proxima]
  const diaHecho = dia.estado === 'cumplido'
  const adelantable = diaHecho ? diaAdelantable(estados, progreso.adelantos, hoy) : null
  const adelantar = () => {
    if (adelantable) actualizar({ ...progreso, adelantos: { ...progreso.adelantos, [adelantable]: hoy } })
  }

  const empezar = () => {
    void prepararAudio()
    ir({ a: 'sesion', dia: dia.dia, id: Date.now() })
  }

  return (
    <main class="pantalla">
      <header class="barra">
        <span class="etiqueta" style={{ background: 'transparent', color: 'var(--ink)', paddingLeft: 0, fontSize: '16px' }}>
          Piano Trainer
        </span>
        <span class="espacio" />
        <span class="suave" aria-label={`${progreso.puntos} puntos`}>
          {progreso.puntos} pts
        </span>
        <button class="icono" aria-label="Ajustes" onClick={() => ir({ a: 'ajustes' })}>
          <Ajustes />
        </button>
      </header>

      <section>
        <p class="suave">{FASES[dia.fase]}</p>
        <h1 style={{ fontSize: '44px' }}>
          Día {dia.dia} <span class="suave" style={{ fontSize: '24px' }}>de 56</span>
        </h1>
        {dia.repaso && <span class="etiqueta repaso" style={{ marginTop: '8px' }}>Día de repaso</span>}
      </section>

      <section class="tarjeta" aria-label="Lecciones de hoy">
        {dia.lecciones.map((l) => {
          const lec = lecciones[l.id]
          const hecha = !!cumplidas[l.id]
          return (
            <div class="renglon" key={l.id}>
              <div>
                <strong>{l.titulo}</strong>
                <small class="suave" style={{ display: 'block', fontSize: '15px' }}>
                  {lec ? `Meta: ${segundos(lec.meta.maxPromedioS * 1000)} por nota y ${plural(lec.meta.maxErrores, 'error', 'errores')} como máximo` : 'Lección en preparación'}
                </small>
              </div>
              <span style={{ color: hecha ? 'var(--ok)' : 'var(--muted)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                {hecha ? (
                  <>
                    <Check /> <span class="sr">Meta cumplida</span>
                  </>
                ) : (
                  'Pendiente'
                )}
              </span>
            </div>
          )
        })}
      </section>

      <section aria-label="Sesiones de hoy">
        <h2 style={{ fontSize: '20px', marginBottom: '8px' }}>Sesiones de hoy</h2>
        <div class="sesiones">
          {[1, 2, 3].map((n) => (
            <div key={n} class={`sesion ${sesiones >= n ? 'hecha' : ''}`}>
              {sesiones >= n ? '✓ ' : ''}Sesión {n}
              <small class="suave" style={{ display: 'block', fontWeight: 400 }}>8 a 10 min</small>
            </div>
          ))}
        </div>
      </section>

      <section class="tarjeta fila" style={{ padding: '16px' }} aria-label="Racha">
        <span class="grande" style={{ fontSize: '40px' }}>{racha.dias}</span>
        <div>
          <strong>{racha.dias === 1 ? 'día de racha' : 'días de racha'}</strong>
          <small class="suave" style={{ display: 'block', fontSize: '15px' }}>
            {racha.hoyCumplido ? 'Hoy ya suma.' : 'Hoy suma cuando cumplas una meta.'}{' '}
            {racha.graciaDisponibleEstaSemana ? 'Te queda el día de gracia de esta semana.' : 'Ya usaste el día de gracia de esta semana.'}
          </small>
        </div>
      </section>

      <span class="espacio" />
      {diaHecho && siguiente && (
        <p class="suave" style={{ textAlign: 'center' }}>
          {adelantable
            ? `Día ${dia.dia} cumplido. Conviene dejar el día ${siguiente.dia} para mañana: dormir ayuda a fijar lo nuevo. Si tenés ganas, podés adelantarlo.`
            : siguiente.estado === 'manana'
              ? `Día ${dia.dia} cumplido. Hoy ya adelantaste un día: el día ${siguiente.dia} se abre mañana.`
              : `Día ${dia.dia} cumplido.`}
        </p>
      )}
      {adelantable && (
        <button class="boton2" onClick={adelantar}>
          Adelantar el día {adelantable}
        </button>
      )}
      <button class="boton" onClick={empezar} disabled={!escrita}>
        {sesiones >= 3 ? 'Practicar otra vez' : diaHecho ? `Repasar: sesión ${sesiones + 1}` : `Empezar sesión ${sesiones + 1}`}
      </button>
      <button class="enlace" onClick={() => ir({ a: 'mapa' })}>
        Ver el mapa de los 56 días
      </button>
    </main>
  )
}
