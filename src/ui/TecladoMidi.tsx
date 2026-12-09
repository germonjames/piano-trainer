import { useEffect, useState } from 'preact/hooks'
import { activarMidi, alCambiarMidi, alTocarMidi, apagarMidi, appSuenaConTeclado, estadoMidi, setAppSuenaConTeclado, type EstadoMidi } from '../audio/midi'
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
