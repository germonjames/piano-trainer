import { useRef, useState } from 'preact/hooks'
import type { Ctx } from '../app'
import type { Ajustes, Progreso } from '../core/progreso'
import { exportar, leerArchivo } from '../store/db'
import { Atras } from '../ui/Iconos'

function Opciones<T extends string>({ valor, opciones, onCambio, etiqueta }: { valor: T; opciones: [T, string][]; onCambio: (v: T) => void; etiqueta: string }) {
  return (
    <div class="opciones" role="group" aria-label={etiqueta}>
      {opciones.map(([v, t]) => (
        <button key={v} aria-pressed={valor === v} onClick={() => onCambio(v)}>
          {t}
        </button>
      ))}
    </div>
  )
}

export function AjustesPantalla({ progreso, actualizar, ir, hoy }: Ctx) {
  const a = progreso.ajustes
  const set = (x: Partial<Ajustes>) => actualizar({ ...progreso, ajustes: { ...a, ...x } })
  const archivo = useRef<HTMLInputElement>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState<Progreso | null>(null)

  const importar = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0]
    ;(e.target as HTMLInputElement).value = ''
    if (!f) return
    const r = await leerArchivo(f)
    setMensaje(null)
    if (typeof r === 'string') return setMensaje(r)
    setPendiente(r)
  }

  return (
    <main class="pantalla">
      <header class="barra">
        <button class="icono" aria-label="Volver" onClick={() => ir({ a: 'inicio' })}>
          <Atras />
        </button>
        <h1 style={{ fontSize: '28px' }}>Ajustes</h1>
      </header>

      <section>
        <h2 style={{ fontSize: '20px', marginBottom: '8px' }}>Tema</h2>
        <Opciones etiqueta="Tema" valor={a.tema} onCambio={(tema) => set({ tema })} opciones={[['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']]} />
      </section>

      <section>
        <h2 style={{ fontSize: '20px', marginBottom: '8px' }}>Nombres de las notas</h2>
        <Opciones
          etiqueta="Nombres de las notas"
          valor={a.nombres}
          onCambio={(nombres) => set({ nombres })}
          opciones={[['auto', 'Según la fase'], ['solfeo', 'Do Re Mi'], ['letras', 'C D E']]}
        />
        <p class="suave" style={{ marginTop: '8px', fontSize: '15px' }}>
          Según la fase: Do Re Mi en la fase 1 y letras desde la fase 2, como en Ableton. La otra forma siempre se ve al lado.
        </p>
      </section>

      <section>
        <h2 style={{ fontSize: '20px', marginBottom: '8px' }}>Sonido</h2>
        <Opciones etiqueta="Sonido" valor={a.silencio ? 'no' : 'si'} onCambio={(v) => set({ silencio: v === 'no' })} opciones={[['si', 'Con sonido'], ['no', 'Silencio']]} />
        <p class="suave" style={{ marginTop: '8px', fontSize: '15px' }}>
          Si no escuchás nada en el iPhone, sacá el modo silencio del costado del teléfono.
        </p>
      </section>

      <section>
        <h2 style={{ fontSize: '20px', marginBottom: '8px' }}>Tu progreso</h2>
        <p class="suave" style={{ fontSize: '15px', marginBottom: '8px' }}>
          Se guarda solo en este dispositivo. Para pasarlo a otro, exportalo acá y importalo allá.
        </p>
        <div style={{ display: 'grid', gap: '8px' }}>
          <button class="boton2" onClick={() => exportar(progreso, hoy)}>
            Exportar progreso
          </button>
          <button class="boton2" onClick={() => archivo.current?.click()}>
            Importar progreso
          </button>
          <input ref={archivo} type="file" accept="application/json,.json" class="sr" onChange={importar} aria-label="Archivo de progreso" />
        </div>
        {pendiente && (
          <div class="tarjeta" role="alertdialog" aria-labelledby="importar-titulo" style={{ marginTop: '8px', padding: '16px' }}>
            <p id="importar-titulo" style={{ fontWeight: 700 }}>
              Esto reemplaza el progreso de este dispositivo por el del archivo.
            </p>
            <div style={{ display: 'grid', gap: '8px', marginTop: '12px' }}>
              <button
                class="boton"
                onClick={() => {
                  actualizar(pendiente)
                  setPendiente(null)
                  setMensaje('Progreso importado.')
                }}
              >
                Reemplazar progreso
              </button>
              <button class="boton2" onClick={() => setPendiente(null)}>
                Cancelar
              </button>
            </div>
          </div>
        )}
        {mensaje && (
          <p role="status" style={{ marginTop: '8px', fontWeight: 700 }}>
            {mensaje}
          </p>
        )}
      </section>

      <section class="suave" style={{ fontSize: '14px' }}>
        <p>
          Sonido de piano: Salamander Grand Piano, de Alexander Holm, licencia CC BY 3.0.
        </p>
      </section>
    </main>
  )
}
