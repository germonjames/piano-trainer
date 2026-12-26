// Lo que hacen en pantalla los botones y perillas asignados del teclado MIDI.
// Trabaja sobre los botones que se ven, así sirve en todas las pantallas sin cablear cada una.
import type { Accion } from '../core/controles'

const CLASE = 'foco-midi'

function visible(el: HTMLElement): boolean {
  if (el.closest('[hidden], .sr')) return false
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'
}

/** Los botones y campos de la pantalla, en orden, sin las teclas del teclado de la pantalla. */
export function elegibles(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('button, input, select, a[href]')].filter(
    (el) => !el.closest('.teclado') && !(el as HTMLButtonElement).disabled && visible(el),
  )
}

function marcado(): HTMLElement | null {
  const el = document.querySelector<HTMLElement>(`.${CLASE}`)
  return el && el.isConnected && visible(el) && !(el as HTMLButtonElement).disabled ? el : null
}

function marcar(el: HTMLElement) {
  document.querySelectorAll(`.${CLASE}`).forEach((x) => x.classList.remove(CLASE))
  el.classList.add(CLASE)
  el.focus({ preventScroll: true })
  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

function mover(n: number) {
  const lista = elegibles()
  if (!lista.length) return
  const actual = marcado()
  let i = actual ? lista.indexOf(actual) : -1
  if (i < 0) {
    // sin nada marcado, se arranca desde el botón principal
    const p = principal()
    i = p ? lista.indexOf(p) - (n > 0 ? 1 : -1) : n > 0 ? -1 : 0
  }
  const k = Math.max(0, Math.min(lista.length - 1, i + n))
  marcar(lista[k])
}

/** El botón principal: el último botón violeta que se ve (en una hoja abierta, el de la hoja). */
function principal(): HTMLElement | null {
  const botones = [...document.querySelectorAll<HTMLElement>('.boton')].filter((b) => !(b as HTMLButtonElement).disabled && visible(b))
  return botones[botones.length - 1] ?? null
}

function porTexto(texto: string | RegExp): HTMLElement | null {
  return (
    elegibles().find((b) => {
      const t = (b.textContent ?? '').trim()
      return typeof texto === 'string' ? t === texto : texto.test(t)
    }) ?? null
  )
}

function porEtiqueta(...etiquetas: string[]): HTMLElement | null {
  for (const e of etiquetas) {
    const b = elegibles().find((x) => x.getAttribute('aria-label') === e)
    if (b) return b
  }
  return null
}

function apretar(el: HTMLElement | null): boolean {
  if (!el) return false
  // las teclas de la pantalla y algunos botones escuchan pointerdown; el resto, click
  el.click()
  return true
}

export function ejecutarAccion(accion: Accion, n = 0) {
  switch (accion) {
    case 'mover':
      return mover(n || 1)
    case 'siguiente':
      return mover(1)
    case 'anterior':
      return mover(-1)
    case 'aceptar': {
      const el = marcado() ?? principal()
      if (el) {
        el.classList.remove(CLASE)
        apretar(el)
      }
      return
    }
    case 'atras': {
      const ayuda = document.querySelector<HTMLElement>('.boton-ayuda[aria-expanded="true"]')
      if (ayuda) return apretar(ayuda)
      const dialogo = document.querySelector('[role="alertdialog"]')
      if (dialogo && apretar(porTexto('Salir'))) return
      if (apretar(porTexto('Cerrar'))) return
      if (apretar(porEtiqueta('Salir de la sesión', 'Volver'))) return
      return void apretar(porTexto('Volver al inicio'))
    }
    case 'reiniciar':
      return void apretar(porEtiqueta('Reiniciar ejercicio'))
    case 'ayuda':
      return void apretar(document.querySelector<HTMLElement>('.boton-ayuda'))
    case 'escuchar':
      return void apretar(porTexto(/^Escuchar (otra vez|ejemplo)/) ?? porTexto(/Escuchar/))
  }
}
