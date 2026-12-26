// Botones y perillas del teclado MIDI (los que no son teclas de música) para manejar la app.
// Se asignan aprendiendo: el usuario elige una acción y toca el control. Lógica pura, sin DOM ni Web MIDI.

export type Accion = 'aceptar' | 'siguiente' | 'anterior' | 'mover' | 'atras' | 'reiniciar' | 'ayuda' | 'escuchar'

export const ACCIONES: { accion: Accion; nombre: string; detalle: string }[] = [
  { accion: 'aceptar', nombre: 'Aceptar', detalle: 'Aprieta el botón elegido, o el principal de la pantalla: Empezar sesión, Empezar, Seguir.' },
  { accion: 'mover', nombre: 'Moverse con una perilla', detalle: 'Girar a la derecha pasa al botón siguiente; a la izquierda, al anterior.' },
  { accion: 'siguiente', nombre: 'Botón siguiente', detalle: 'Marca el botón siguiente de la pantalla.' },
  { accion: 'anterior', nombre: 'Botón anterior', detalle: 'Marca el botón anterior.' },
  { accion: 'atras', nombre: 'Atrás o salir', detalle: 'Cierra la ayuda, vuelve al inicio o sale de la sesión (pide confirmar; otra vez, sale).' },
  { accion: 'reiniciar', nombre: 'Reiniciar ejercicio', detalle: 'Vuelve a la ronda 1 del ejercicio en curso.' },
  { accion: 'ayuda', nombre: 'Ayuda', detalle: 'Abre o cierra la ayuda del ejercicio.' },
  { accion: 'escuchar', nombre: 'Escuchar', detalle: 'Escuchar el ejemplo o escuchar otra vez.' },
]

export interface Control {
  tipo: 'cc' | 'nota' | 'programa'
  /** 1 a 16 */
  canal: number
  numero: number
}

export interface MensajeControl extends Control {
  /** 0 a 127. En programa, siempre 127. En nota, la velocidad (0 = soltar). */
  valor: number
}

export type Asignaciones = Partial<Record<Accion, Control>>

/** Lee un mensaje que puede ser un control: Control Change, Program Change o Note On/Off. */
export function leerControl(data: ArrayLike<number>): MensajeControl | null {
  if (!data.length) return null
  const tipo = data[0] & 0xf0
  const canal = (data[0] & 0x0f) + 1
  if (tipo === 0xc0 && data.length >= 2) return { tipo: 'programa', canal, numero: data[1], valor: 127 }
  if (data.length < 3) return null
  if (tipo === 0xb0) return { tipo: 'cc', canal, numero: data[1], valor: data[2] }
  if (tipo === 0x90) return { tipo: 'nota', canal, numero: data[1], valor: data[2] }
  if (tipo === 0x80) return { tipo: 'nota', canal, numero: data[1], valor: 0 }
  return null
}

export function mismoControl(a: Control, b: Control): boolean {
  return a.tipo === b.tipo && a.canal === b.canal && a.numero === b.numero
}

export function describirControl(c: Control): string {
  const canal = `canal ${c.canal}`
  if (c.tipo === 'cc') return `Control ${c.numero}, ${canal}`
  if (c.tipo === 'programa') return `Programa ${c.numero + 1}, ${canal}`
  return `Nota o pad ${c.numero}, ${canal}`
}

/** La acción asignada a ese control, si hay. */
export function accionDe(asig: Asignaciones, m: Control): Accion | null {
  for (const { accion } of ACCIONES) {
    const c = asig[accion]
    if (c && mismoControl(c, m)) return accion
  }
  return null
}

/** Asigna, sacándole ese control a cualquier otra acción. */
export function asignar(asig: Asignaciones, accion: Accion, c: Control): Asignaciones {
  const r: Asignaciones = {}
  for (const [k, v] of Object.entries(asig) as [Accion, Control][]) if (!mismoControl(v, c)) r[k] = v
  r[accion] = { tipo: c.tipo, canal: c.canal, numero: c.numero }
  return r
}

/** Al aprender, sirve: un botón apretado (no al soltar), una perilla que se mueve o un cambio de programa. */
export function sirveParaAprender(m: MensajeControl): boolean {
  if (m.tipo === 'nota') return m.valor > 0
  if (m.tipo === 'cc') return true
  return true
}

/** Un botón (o pad) se dispara al apretarlo; soltarlo no hace nada. */
export function esApretar(m: MensajeControl): boolean {
  return m.valor > 0
}

// ---------- perillas ----------
// Una perilla absoluta manda su posición (0 a 127) y nunca repite el mismo valor seguido.
// Un encoder relativo manda siempre lo mismo por cada paso: 65 o 1 a la derecha, 63 o 127 a la izquierda.
export interface EstadoPerilla {
  modo: 'desconocido' | 'absoluto' | 'relativo'
  ultimo?: number
  acumulado: number
}

export function perillaNueva(): EstadoPerilla {
  return { modo: 'desconocido', acumulado: 0 }
}

/** Paso de un encoder relativo: +1, -1 o 0. Entiende las dos formas comunes (64 ± n y complemento a 2). */
function pasoRelativo(v: number): number {
  if (v === 64 || v === 0) return 0
  if (v > 64) return v < 96 ? 1 : -1 // 65..95 suma (64 ± n); 96..127 resta (complemento a 2)
  return v > 32 ? -1 : 1 // 33..63 resta (64 ± n); 1..32 suma (complemento a 2)
}

const PASO_ABSOLUTO = 4

/** Lee un movimiento de perilla. Devuelve cuántos botones moverse (con signo) y el estado nuevo. */
export function moverPerilla(e: EstadoPerilla, valor: number): { mover: number; estado: EstadoPerilla } {
  let modo = e.modo
  if (e.ultimo !== undefined && modo === 'desconocido') modo = valor === e.ultimo ? 'relativo' : 'absoluto'
  if (modo === 'relativo') return { mover: pasoRelativo(valor), estado: { modo, ultimo: valor, acumulado: 0 } }
  if (modo === 'desconocido') {
    // primer mensaje: si tiene pinta de encoder relativo, ya se mueve
    const p = Math.abs(valor - 64) <= 3 || valor <= 3 || valor >= 125 ? pasoRelativo(valor) : 0
    return { mover: p, estado: { modo, ultimo: valor, acumulado: 0 } }
  }
  const acumulado = e.acumulado + (valor - (e.ultimo ?? valor))
  const mover = Math.trunc(acumulado / PASO_ABSOLUTO)
  return { mover, estado: { modo, ultimo: valor, acumulado: acumulado - mover * PASO_ABSOLUTO } }
}

export function leerAsignaciones(texto: string | null): Asignaciones {
  if (!texto) return {}
  try {
    const o = JSON.parse(texto) as Record<string, Control>
    const r: Asignaciones = {}
    for (const { accion } of ACCIONES) {
      const c = o[accion]
      if (c && ['cc', 'nota', 'programa'].includes(c.tipo) && Number.isInteger(c.canal) && Number.isInteger(c.numero)) r[accion] = { tipo: c.tipo, canal: c.canal, numero: c.numero }
    }
    return r
  } catch {
    return {}
  }
}
