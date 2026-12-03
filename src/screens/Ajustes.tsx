import { useRef, useState } from 'preact/hooks'
import type { Ctx } from '../app'
import type { Ajustes, Progreso } from '../core/progreso'
import { comoTexto, exportar, leerArchivo, leerTexto } from '../store/db'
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
  const [copiado, setCopiado] = useState<string | null>(null)
  const [pegando, setPegando] = useState(false)
  const [pegado, setPegado] = useState('')

  const copiar = async () => {
    const texto = comoTexto(progreso, hoy)
    setMensaje(null)
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(null)
      setMensaje('Progreso copiado. En el otro dispositivo, abrí Ajustes y tocá "Pegar progreso".')
    } catch {
      // sin portapapeles: mostrar el texto para copiarlo a mano
      setCopiado(texto)
    }
  }
  const importarPegado = () => {
    const r = leerTexto(pegado)
    setMensaje(null)
    if (typeof r === 'string') return setMensaje(r)
    setPegando(false)
    setPegado('')
    setPendiente(r)
  }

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
          Se guarda solo en este dispositivo. Para pasarlo a otro, copialo acá y pegalo allá, o usá un archivo.
        </p>
        <div style={{ display: 'grid', gap: '8px' }}>
          <button class="boton2" onClick={copiar}>
            Copiar progreso
          </button>
          <button class="boton2" aria-expanded={pegando} onClick={() => setPegando(!pegando)}>
            Pegar progreso
          </button>
          {pegando && (
            <div class="tarjeta" style={{ padding: '16px', display: 'grid', gap: '8px' }}>
              <label for="pegado" style={{ fontWeight: 700 }}>
                Pegá acá el texto que copiaste en el otro dispositivo
              </label>
              <textarea id="pegado" class="texto-progreso" rows={5} value={pegado} onInput={(e) => setPegado((e.target as HTMLTextAreaElement).value)} />
              <button class="boton" onClick={importarPegado} disabled={!pegado.trim()}>
                Usar este progreso
              </button>
            </div>
          )}
          {copiado && (
            <div class="tarjeta" style={{ padding: '16px', display: 'grid', gap: '8px' }}>
              <label for="copiado" style={{ fontWeight: 700 }}>
                Este navegador no deja copiar solo. Mantené apretado el texto, elegí "Seleccionar todo" y copialo.
              </label>
              <textarea id="copiado" class="texto-progreso" rows={5} readOnly value={copiado} onFocus={(e) => (e.target as HTMLTextAreaElement).select()} />
            </div>
          )}
          <button class="boton2" onClick={() => exportar(progreso, hoy)}>
            Exportar archivo
          </button>
          <button class="boton2" onClick={() => archivo.current?.click()}>
            Importar archivo
          </button>
          <input ref={archivo} type="file" accept="application/json,.json" class="sr" onChange={importar} aria-label="Archivo de progreso" />
        </div>
        {pendiente && (
          <div class="tarjeta" role="alertdialog" aria-labelledby="importar-titulo" style={{ marginTop: '8px', padding: '16px' }}>
            <p id="importar-titulo" style={{ fontWeight: 700 }}>
              Esto reemplaza el progreso de este dispositivo por el que trajiste.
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
