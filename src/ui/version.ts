// Qué versión de la app está corriendo y aviso cuando hay una nueva.
// La app se actualiza sola en segundo plano; la nueva se ve al recargar. Esto lo avisa en vez de esperar.
import { useEffect, useState } from 'preact/hooks'

declare const __VERSION__: string
export const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : 'desarrollo'

let nueva = false
const avisos = new Set<(v: boolean) => void>()
const marcar = () => {
  nueva = true
  avisos.forEach((f) => f(true))
}

export function vigilarVersion() {
  if (!('serviceWorker' in navigator)) return
  // si ya había una versión controlando la página, un cambio de control es una versión nueva
  const habia = !!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => habia && marcar())
  // al volver a la app, fijarse si hay algo nuevo
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void buscarVersion()
  })
}

export async function buscarVersion(): Promise<void> {
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined)
  await reg?.update().catch(() => {})
}

export function useVersionNueva(): boolean {
  const [v, setV] = useState(nueva)
  useEffect(() => {
    avisos.add(setV)
    return () => void avisos.delete(setV)
  }, [])
  return v
}

/** Para las pruebas: simular que llegó una versión nueva. */
export const simularVersionNueva = marcar
