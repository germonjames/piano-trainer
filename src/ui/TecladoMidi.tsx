import { useEffect, useRef, useState } from 'preact/hooks'
import { activarMidi, alCambiarMidi, alTocarMidi, apagarMidi, appSuenaConTeclado, aprenderControl, asignacionesMidi, estadoMidi, setAppSuenaConTeclado, setAsignacionesMidi, type EstadoMidi } from '../audio/midi'
import { ACCIONES, asignar, describirControl, type Accion, type Asignaciones } from '../core/controles'
import { prepararAudio, tocarNota } from '../audio/piano'
import { claseDe } from '../core/teoria'
import type { Nombres } from '../core/teoria'
import { doble } from './textos'

export function useMidi(): EstadoMidi {
  const [e, setE] = useState(estadoMidi())
  useEffect(() => alCambiarMidi(setE), [])
  return e
}

const TEXTO: Record<EstadoMidi['estado'], string> = {
  'sin-soporte': 'Este navegador no recibe teclados MIDI. Usá Chrome o Edge en la compu, o Chrome en Android. En iPhone y iPad no se puede.',
  apagado: 'Enchufá el teclado por USB (en el celular, con un adaptador OTG) y tocá Conectar. El navegador te va a pedir permiso.',
  pidiendo: 'Esperando el permiso del navegador…',
  'sin-permiso': 'El navegador no dio permiso. Habilitá "Dispositivos MIDI" para este sitio en la configuración del navegador y volvé a intentar.',
  'sin-teclado': 'No encuentro ningún teclado. Revisá el cable y que esté prendido; se conecta solo cuando aparezca.',
  conectado: '',
}

export function TecladoMidi({ nombres }: { nombres: Nombres }) {
  const e = useMidi()
  const [ultima, setUltima] = useState<number | null>(null)
  const [sonar, setSonar] = useState(appSuenaConTeclado())
  // en Ajustes, cada tecla suena y muestra su nombre para probar
  useEffect(
    () =>
      alTocarMidi((m) => {
        if (!m.on) return
        if (appSuenaConTeclado()) tocarNota(m.nota, { volumen: 0.3 + (0.6 * m.velocidad) / 127 })
        setUltima(m.nota)
      }),
    [],
  )
  const activo = e.estado === 'conectado' || e.estado === 'sin-teclado' || e.estado === 'pidiendo'
  return (
    <div class="tarjeta" style={{ padding: '16px', display: 'grid', gap: '8px' }}>
      <p role="status" class="estado-midi">
        {e.estado === 'conectado' ? (
          <>
            Conectado: <strong>{e.teclados.join(', ')}</strong>. Tocá una tecla para probar.
          </>
        ) : (
          TEXTO[e.estado]
        )}
      </p>
      {ultima !== null && (
        <p class="suave" aria-live="polite">
          Última tecla: <strong>{doble(claseDe(ultima), nombres)}</strong>, octava {Math.floor(ultima / 12) - 1}
        </p>
      )}
      {e.estado === 'conectado' && (
        <label class="fila" style={{ gap: '10px', fontSize: '15px' }}>
          <input
            type="checkbox"
            checked={sonar}
            onChange={(ev) => {
              const v = (ev.target as HTMLInputElement).checked
              setAppSuenaConTeclado(v)
              setSonar(v)
            }}
          />
          Que la app toque las notas del teclado (sacalo si tu teclado tiene parlante propio)
        </label>
      )}
      {e.estado !== 'sin-soporte' &&
        (activo ? (
          <button class="enlace" onClick={() => (apagarMidi(), setUltima(null))}>
            No usar el teclado en este dispositivo
          </button>
        ) : (
          <button
            class="boton2"
            onClick={() => {
              void prepararAudio()
              void activarMidi()
            }}
          >
            Conectar teclado
          </button>
        ))}
    </div>
  )
}

/** Asignar botones, pads o perillas del teclado a acciones de la app (aprendiendo: se toca el control). */
export function ControlesMidi() {
  const [asig, setAsig] = useState<Asignaciones>(asignacionesMidi)
  const [aprendiendo, setAprendiendo] = useState<Accion | null>(null)
  const cancelar = useRef<(() => void) | null>(null)
  useEffect(() => () => cancelar.current?.(), [])

  // escucha desde el toque mismo, no después de dibujar
  const aprender = (accion: Accion | null) => {
    cancelar.current?.()
    cancelar.current = null
    setAprendiendo(accion)
    if (!accion) return
    cancelar.current = aprenderControl((c) => {
      const n = asignar(asignacionesMidi(), accion, c)
      setAsignacionesMidi(n)
      setAsig(n)
      setAprendiendo(null)
      cancelar.current = null
    })
  }

  const borrar = (a: Accion) => {
    const n = { ...asig }
    delete n[a]
    setAsignacionesMidi(n)
    setAsig(n)
  }

  return (
    <div class="tarjeta controles-midi" style={{ padding: '16px', display: 'grid', gap: '12px' }}>
      <h3 style={{ fontSize: '19px' }}>Manejar la app con los botones del teclado</h3>
      <p class="suave" style={{ fontSize: '15px' }}>
        Tocá Asignar y después el botón, pad o perilla del teclado que quieras usar (no una tecla de música). Sirve con cualquier teclado, como el MiniLab.
      </p>
      <ul class="lista-controles">
        {ACCIONES.map(({ accion, nombre, detalle }) => {
          const c = asig[accion]
          const esperando = aprendiendo === accion
          return (
            <li key={accion} data-accion={accion}>
              <div>
                <strong>{nombre}</strong>
                <small class="suave">{detalle}</small>
                <span class={`asignado ${c ? '' : 'suave'}`} role={esperando ? 'status' : undefined}>
                  {esperando ? (accion === 'mover' ? 'Girá la perilla…' : 'Tocá el botón o pad…') : c ? describirControl(c) : 'Sin asignar'}
                </span>
                {c?.tipo === 'nota' && !esperando && <small class="suave">Si es una tecla de música, ya no cuenta en los ejercicios: asigná un pad o un botón.</small>}
              </div>
              <div class="acciones-control">
                {esperando ? (
                  <button class="boton2" onClick={() => aprender(null)}>
                    Cancelar
                  </button>
                ) : (
                  <button class="boton2" aria-label={`Asignar: ${nombre}`} onClick={() => aprender(accion)}>
                    Asignar
                  </button>
                )}
                {c && !esperando && (
                  <button class="enlace" aria-label={`Borrar: ${nombre}`} onClick={() => borrar(accion)}>
                    Borrar
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <p class="suave" style={{ fontSize: '14px' }}>
        Si un botón anda una vez sí y otra no, está en modo interruptor: en Arturia MIDI Control Center ponelo en Gate (momentáneo) en vez de Toggle.
      </p>
    </div>
  )
}
