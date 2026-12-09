// Ayuda durante un ejercicio: referencias para orientarse, nunca la respuesta directa.
import type { Ronda } from '../core/motor'
import { notaAMidi, type Nombres } from '../core/teoria'
import type { Paso } from '../core/tipos'
import { Pentagrama, lugarEnPentagrama } from './Pentagrama'
import { par } from './textos'

const ANCLAS = { sol: ['C4', 'G4', 'B4', 'F5'], fa: ['G2', 'C3', 'F3', 'C4'] }

const TEXTO_CLAVE = {
  sol: 'Clave de sol (el rulo): se enrosca en la línea 2, que es Sol. El Do del medio va en la rayita de abajo.',
  fa: 'Clave de fa (los dos puntos): rodean la línea 4, que es Fa. El Do del medio va en la rayita de arriba.',
}
const DIFERENCIA = 'La misma línea cambia de nombre según la clave: en clave de fa todo se llama dos notas más arriba. La línea 1 es Mi en sol y Sol en fa.'

function Clave({ clave, nombres }: { clave: 'sol' | 'fa'; nombres: Nombres }) {
  return (
    <>
      <p>{TEXTO_CLAVE[clave]}</p>
      <Pentagrama
        clave={clave}
        etiqueta={false}
        notas={ANCLAS[clave].map((n) => {
          const m = notaAMidi(n)
          return { midi: m, color: true, nombre: par(n.slice(0, -1), nombres)[0], detalle: lugarEnPentagrama(m, clave) }
        })}
      />
    </>
  )
}

/** Teclas que la ayuda marca con su nombre en el teclado (anclas), o ninguna. */
export function anclasEnTeclado(paso: Paso): string[] {
  if (paso.pentagrama || paso.intervalos || paso.textoObjetivo || paso.acordes || paso.escalas || paso.oido) return []
  return ['C', 'F']
}

export function Ayuda({ paso, ronda, nombres, onCerrar }: { paso: Paso; ronda: Ronda; nombres: Nombres; onCerrar: () => void }) {
  let contenido
  if (ronda.nota) {
    const otra = ronda.nota.clave === 'sol' ? 'fa' : 'sol'
    const mezcla = !!paso.pentagrama?.[otra]
    contenido = (
      <>
        <Clave clave={ronda.nota.clave} nombres={nombres} />
        {mezcla && <p class="suave">{DIFERENCIA}</p>}
      </>
    )
  } else if (ronda.melodia) {
    contenido = (
      <>
        <p>Dedos: 1 es el pulgar y 5 el meñique, en las dos manos. Apoyá un dedo sobre cada tecla antes de empezar y no muevas la mano.</p>
        <p class="suave">La nota marcada en el pentagrama es la que sigue. Mirá el pentagrama, no la mano.</p>
      </>
    )
  } else if (paso.pulso && ronda.acorde) {
    contenido = (
      <>
        <p>Contá 1, 2, 3, 4 en voz alta junto con el clic. El acorde va justo en el clic fuerte, el 1.</p>
        <p class="suave">Mientras dura un acorde, mirá cuál viene y llevá la mano antes de que llegue su 1.</p>
        {ronda.acorde.conBajo && <p class="suave">Izquierda: la nota que le da nombre al acorde, abajo. Derecha: las tres notas del acorde.</p>}
      </>
    )
  } else if (ronda.acorde?.conBajo) {
    contenido = (
      <>
        <p>Con la izquierda, la nota que le da nombre al acorde (la fundamental), abajo. Con la derecha, las tres notas del acorde, más arriba.</p>
        <p class="suave">Tocá primero la de la izquierda.</p>
      </>
    )
  } else if (ronda.acorde?.grado) {
    contenido = (
      <>
        <p>Contá en la escala desde la tónica: el I es la tónica, el IV la cuarta nota, el V la quinta, el vi la sexta.</p>
        <p class="suave">En mayúscula (I, IV, V) el acorde es mayor; en minúscula (ii, iii, vi), menor.</p>
      </>
    )
  } else if (ronda.acorde) {
    contenido = (
      <>
        <p>Desde la raíz: mayor es 4 semitonos y después 3. Menor es 3 y después 4. Contá todas las teclas, blancas y negras.</p>
        {ronda.acorde.bajo && <p class="suave">Inversión: tocá primero la nota que va abajo y después las otras dos, a su derecha.</p>}
      </>
    )
  } else if (ronda.escala) {
    contenido = (
      <>
        <p>Tono, tono, semitono, tono, tono, tono, semitono.</p>
        <p class="suave">Tono: salteás una tecla. Semitono: la de al lado, sea blanca o negra.</p>
      </>
    )
  } else if (ronda.oido) {
    contenido = (
      <>
        <p>{paso.pistas?.['*'] ?? 'Escuchalo otra vez y compará.'}</p>
        <p class="suave">Podés volver a escucharlo las veces que quieras.</p>
      </>
    )
  } else if (ronda.intervalo) {
    const porGrados = paso.intervalos?.some((i) => i.grados !== undefined)
    const porSemis = paso.intervalos?.some((i) => i.semitonos !== undefined)
    contenido = (
      <>
        {porSemis && <p>Semitono: la tecla de al lado, sea blanca o negra. Tono: dos semitonos, saltás una tecla.</p>}
        {porGrados && <p>Contá solo blancas, y la tecla marcada es la 1. Segunda: 2. Tercera: 3. Cuarta: 4. Quinta: 5.</p>}
        <p class="suave">Arriba es hacia la derecha; abajo, hacia la izquierda.</p>
      </>
    )
  } else if (paso.textoObjetivo) {
    contenido = <p>Las negras vienen en grupos: dos juntas, después tres juntas, y se repite.</p>
  } else {
    contenido = (
      <>
        <p>Do es la blanca a la izquierda de las 2 negras. Fa, la blanca a la izquierda de las 3. Te las marqué: contá desde la más cercana.</p>
        {ronda.clase.length === 2 && <p class="suave">Sostenido (♯): la negra a la derecha de esa blanca. Bemol (♭): la negra a la izquierda.</p>}
      </>
    )
  }
  return (
    <section class="tarjeta ayuda-panel" aria-label="Ayuda" onClick={onCerrar}>
      {contenido}
    </section>
  )
}
