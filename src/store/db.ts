// Guardado local en IndexedDB y exportar/importar un archivo JSON.
import { openDB } from 'idb'
import { progresoInicial, validarImportado, type Progreso } from '../core/progreso'

const db = () =>
  openDB('piano-trainer', 1, {
    upgrade(d) {
      d.createObjectStore('estado')
    },
  })

export async function cargar(): Promise<Progreso> {
  try {
    const p = await (await db()).get('estado', 'progreso')
    const v = p ? validarImportado(p) : progresoInicial()
    return typeof v === 'string' ? progresoInicial() : v
  } catch {
    return progresoInicial()
  }
}

export async function guardar(p: Progreso): Promise<void> {
  await (await db()).put('estado', p, 'progreso')
}

export function comoTexto(p: Progreso, hoy: string, sangria?: number): string {
  return JSON.stringify({ app: 'piano-trainer', exportado: hoy, progreso: p }, null, sangria)
}

export function leerTexto(texto: string): Progreso | string {
  try {
    return validarImportado(JSON.parse(texto.trim()))
  } catch {
    return 'Ese texto no es un progreso válido. Copialo completo con "Copiar progreso".'
  }
}

export function exportar(p: Progreso, hoy: string) {
  const blob = new Blob([comoTexto(p, hoy, 1)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `piano-trainer-${hoy}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

export async function leerArchivo(f: File): Promise<Progreso | string> {
  try {
    return validarImportado(JSON.parse(await f.text()))
  } catch {
    return 'No pude leer el archivo. Tiene que ser el .json que exporta la app.'
  }
}

/** Lo que el service worker necesita para el recordatorio diario (ver public/recordatorio-sw.js). */
export interface DatosRecordatorio {
  activo: boolean
  hora: number
  fechasMeta: string[]
  ultimoAviso?: string
}

export async function leerRecordatorio(): Promise<DatosRecordatorio | undefined> {
  try {
    return await (await db()).get('estado', 'recordatorio')
  } catch {
    return undefined
  }
}

export async function guardarRecordatorio(r: DatosRecordatorio): Promise<void> {
  try {
    await (await db()).put('estado', r, 'recordatorio')
  } catch {
    /* sin IndexedDB no hay recordatorio en segundo plano */
  }
}

// ---------- canciones MIDI propias: solo en este dispositivo (no se suben ni se exportan) ----------
import type { Cancion } from '../core/cancionMidi'

export async function leerCanciones(): Promise<Cancion[]> {
  try {
    return ((await (await db()).get('estado', 'canciones')) as Cancion[] | undefined) ?? []
  } catch {
    return []
  }
}

export async function guardarCanciones(c: Cancion[]): Promise<void> {
  await (await db()).put('estado', c, 'canciones')
}
