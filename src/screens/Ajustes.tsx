import { VersionApp } from '../ui/VersionApp'
import { AjustarTiempo } from '../ui/AjustarTiempo'
import { useRef, useState } from 'preact/hooks'
import type { Ctx } from '../app'
import type { Ajustes, Progreso } from '../core/progreso'
import { comoTexto, exportar, leerArchivo, leerTexto } from '../store/db'
import { estadoAudio, prepararAudio, tocarPasos } from '../audio/piano'
import { Atras } from '../ui/Iconos'
import { ControlesMidi, TecladoMidi, useMidi } from '../ui/TecladoMidi'
import { AjustesRecordatorio } from '../ui/Recordatorio'
import { primario } from '../ui/textos'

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

export function AjustesPantalla({ progreso, actualizar, ir, hoy, sync }: Ctx) {
  const a = progreso.ajustes
  const midi = useMidi()
  const set = (x: Partial<Ajustes>) => actualizar({ ...progreso, ajustes: { ...a, ...x } })
  const archivo = useRef<HTMLInputElement>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState<Progreso | null>(null)
  const [copiado, setCopiado] = useState<string | null>(null)
  const [pegando, setPegando] = useState(false)
  const [pegado, setPegado] = useState('')
  const [token, setToken] = useState('')
  const [errorToken, setErrorToken] = useState<string | null>(null)
  const [conectando, setConectando] = useState(false)
  const conectarGitHub = async () => {
    setConectando(true)
    setErrorToken(await sync.conectar(token))
    setConectando(false)
    setToken('')
  }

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
        <ProbarSonido silencio={a.silencio} />
        <AjustarTiempo />
      </section>

      <section aria-labelledby="recordatorio-titulo">
        <h2 id="recordatorio-titulo" style={{ fontSize: '20px', marginBottom: '8px' }}>
          Recordatorio diario
        </h2>
        <AjustesRecordatorio />
      </section>

      <section aria-labelledby="midi-titulo">
        <h2 id="midi-titulo" style={{ fontSize: '20px', marginBottom: '8px' }}>
          Teclado MIDI
        </h2>
        <TecladoMidi nombres={primario(a, 2)} />
        {midi.estado === 'conectado' && <ControlesMidi />}
      </section>

      <section aria-labelledby="sync-titulo">
        <h2 id="sync-titulo" style={{ fontSize: '20px', marginBottom: '8px' }}>
          Guardar en GitHub
        </h2>
        {sync.config ? (
          <div class="tarjeta" style={{ padding: '16px', display: 'grid', gap: '8px' }}>
            <p>
              Conectado como <strong>{sync.config.usuario}</strong>. Tu progreso se sube después de cada sesión y se trae al abrir la app o volver a ella.
            </p>
            <p class="suave" style={{ fontSize: '15px' }}>
              Código del gist: <strong>{sync.config.gistId.slice(0, 7)}</strong>. Tiene que ser el mismo en todos tus dispositivos.
            </p>
            <p class="suave" role="status" style={{ fontSize: '15px' }}>
              {sync.estado.tipo === 'subiendo'
                ? 'Sincronizando…'
                : sync.estado.tipo === 'error'
                  ? sync.estado.mensaje
                  : sync.config.ultima
                    ? `Última sincronización: ${new Date(sync.config.ultima).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.`
                    : 'Todavía no se sincronizó.'}
            </p>
            <button class="boton2" onClick={() => sync.ahora()} disabled={sync.estado.tipo === 'subiendo'}>
              Sincronizar ahora
            </button>
            <button class="enlace" onClick={sync.desconectar}>
              Desconectar este dispositivo
            </button>
          </div>
        ) : (
          <div class="tarjeta" style={{ padding: '16px', display: 'grid', gap: '10px' }}>
            <p>Tu progreso se sube solo a un gist privado de tu cuenta después de cada sesión, y se trae al abrir la app en otro dispositivo.</p>
            <ol style={{ margin: 0, paddingLeft: '20px', display: 'grid', gap: '4px' }}>
              <li>
                Creá un token en GitHub con el permiso <strong>gist</strong>:{' '}
                <a href="https://github.com/settings/tokens/new?scopes=gist&description=Piano%20Trainer" target="_blank" rel="noopener">
                  crear token
                </a>
                . En vencimiento podés elegir "No expiration".
              </li>
              <li>Copialo y pegalo acá. Hacé lo mismo en cada dispositivo.</li>
            </ol>
            <label for="token" style={{ fontWeight: 700 }}>
              Token de GitHub
            </label>
            <input
              id="token"
              class="texto-progreso"
              type="password"
              autocomplete="off"
              spellcheck={false}
              value={token}
              onInput={(e) => setToken((e.target as HTMLInputElement).value)}
              placeholder="ghp_…"
            />
            <button class="boton" onClick={conectarGitHub} disabled={!token.trim() || conectando}>
              {conectando ? 'Conectando…' : 'Conectar'}
            </button>
            {errorToken && (
              <p role="alert" style={{ color: 'var(--bad)', fontWeight: 700 }}>
                {errorToken}
              </p>
            )}
            <p class="suave" style={{ fontSize: '14px' }}>
              El token queda guardado solo en este dispositivo y no se incluye al copiar o exportar el progreso.
            </p>
          </div>
        )}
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
                  sync.ahora(pendiente)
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
      <VersionApp />
    </main>
  )
}

function ProbarSonido({ silencio }: { silencio: boolean }) {
  const [texto, setTexto] = useState('')
  const probar = async () => {
    if (silencio) return setTexto('Está en Silencio: elegí "Con sonido".')
    await Promise.race([prepararAudio(), new Promise((r) => setTimeout(r, 4000))])
    tocarPasos([[60], [64], [67], [60, 64, 67, 72]], 160)
    const e = estadoAudio()
    setTexto(
      e.muestras < e.total
        ? `Sonó un tono simple: el piano no terminó de cargar (${e.muestras} de ${e.total}). Revisá la conexión y probá de nuevo.`
        : e.estado === 'running'
          ? 'Tiene que haber sonado Do, Mi, Sol y el acorde. Si no lo escuchaste, subí el volumen multimedia del teléfono (no el del timbre) y revisá que no haya auriculares Bluetooth conectados a otro lado.'
          : 'El navegador no dejó arrancar el audio. Tocá Probar sonido otra vez; si sigue, cerrá la app del todo y volvé a abrirla.',
    )
  }
  return (
    <div style={{ display: 'grid', gap: '8px', marginTop: '8px' }}>
      <button class="boton2" onClick={() => void probar()}>
        Probar sonido
      </button>
      {texto && (
        <p role="status" class="suave estado-sonido" style={{ fontSize: '15px' }}>
          {texto}
        </p>
      )}
      <p class="suave" style={{ fontSize: '15px' }}>
        En iPhone, si no escuchás nada, sacá el modo silencio del costado del teléfono.
      </p>
    </div>
  )
}
