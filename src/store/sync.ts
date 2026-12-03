// Sincronización con un gist privado de GitHub. El token se guarda solo en este dispositivo
// y nunca se incluye al copiar o exportar el progreso.
import { openDB } from 'idb'
import { fusionar, iguales } from '../core/fusion'
import { validarImportado, type Progreso } from '../core/progreso'

const API = 'https://api.github.com'
const ARCHIVO = 'piano-trainer-progreso.json'
const DESCRIPCION = 'Piano Trainer: progreso (lo actualiza la app)'

export interface ConfigSync {
  token: string
  gistId: string
  usuario: string
  /** Fecha y hora ISO de la última subida correcta. */
  ultima?: string
  /** Hay cambios locales sin subir. */
  pendiente?: boolean
}

export type EstadoSync = { tipo: 'apagado' } | { tipo: 'subiendo' } | { tipo: 'ok'; cuando: string } | { tipo: 'error'; mensaje: string }

const db = () => openDB('piano-trainer', 1, { upgrade: (d) => void d.createObjectStore('estado') })

export async function cargarConfig(): Promise<ConfigSync | null> {
  try {
    return ((await (await db()).get('estado', 'sync')) as ConfigSync | undefined) ?? null
  } catch {
    return null
  }
}
export async function guardarConfig(c: ConfigSync | null) {
  const d = await db()
  if (c) await d.put('estado', c, 'sync')
  else await d.delete('estado', 'sync')
}

class ErrorSync extends Error {}

async function gh(token: string, ruta: string, init: RequestInit = {}) {
  let r: Response
  try {
    r = await fetch(API + ruta, {
      // sin caché: el navegador guarda las respuestas de GitHub hasta 60 s y traería un progreso viejo
      cache: 'no-store',
      ...init,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', ...init.headers },
    })
  } catch {
    throw new ErrorSync('Sin conexión. Se va a subir cuando vuelva internet.')
  }
  if (r.status === 401) throw new ErrorSync('GitHub rechazó el token. Revisalo o creá uno nuevo con permiso para gists.')
  if (r.status === 403 || r.status === 404) throw new ErrorSync('El token no tiene permiso para gists. Creá uno nuevo con el permiso "gist".')
  if (!r.ok) throw new ErrorSync(`GitHub respondió con un error (${r.status}). Probá de nuevo más tarde.`)
  return r.json()
}

/**
 * Valida el token y busca el gist de la app; si no existe, lo crea.
 * Si hay más de uno (dos dispositivos que se conectaron casi a la vez), usa el más viejo y le suma el contenido de los otros.
 */
export async function conectar(token: string, local: Progreso): Promise<ConfigSync> {
  token = token.trim()
  const yo = await gh(token, '/user')
  const encontrados: { id: string; created_at?: string }[] = []
  for (let pagina = 1; pagina <= 10; pagina++) {
    const lista = (await gh(token, `/gists?per_page=100&page=${pagina}`)) as { id: string; created_at?: string; files: Record<string, unknown> }[]
    encontrados.push(...lista.filter((g) => ARCHIVO in g.files))
    if (lista.length < 100) break
  }
  encontrados.sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.id.localeCompare(b.id))
  if (!encontrados.length) {
    const nuevo = await gh(token, '/gists', {
      method: 'POST',
      body: JSON.stringify({ description: DESCRIPCION, public: false, files: { [ARCHIVO]: { content: texto(local) } } }),
    })
    return { token, gistId: nuevo.id as string, usuario: yo.login as string }
  }
  const config: ConfigSync = { token, gistId: encontrados[0].id, usuario: yo.login as string }
  if (encontrados.length > 1) {
    let unido = await bajar(config)
    for (const g of encontrados.slice(1)) {
      const otro = await bajar({ ...config, gistId: g.id })
      if (otro) unido = unido ? fusionar(unido, otro) : otro
    }
    if (unido) await gh(token, `/gists/${config.gistId}`, { method: 'PATCH', body: JSON.stringify({ files: { [ARCHIVO]: { content: texto(unido) } } }) })
  }
  return config
}

function texto(p: Progreso) {
  // el progreso viaja sin los ajustes del dispositivo
  return JSON.stringify({ app: 'piano-trainer', progreso: { ...p, ajustes: undefined } })
}

async function bajar(c: ConfigSync): Promise<Progreso | null> {
  const g = await gh(c.token, `/gists/${c.gistId}`)
  const f = g.files?.[ARCHIVO]
  if (!f) return null
  let contenido: string = f.content
  if (f.truncated && f.raw_url) contenido = await (await fetch(f.raw_url, { cache: 'no-store' })).text()
  try {
    const v = validarImportado(JSON.parse(contenido))
    return typeof v === 'string' ? null : v
  } catch {
    return null
  }
}

/**
 * Baja el progreso del gist, lo combina con el local y sube el resultado si cambió.
 * Devuelve el progreso combinado (para guardarlo en el dispositivo) y la config actualizada.
 */
export async function sincronizar(c: ConfigSync, local: Progreso): Promise<{ progreso: Progreso; config: ConfigSync }> {
  const remoto = await bajar(c)
  const combinado = remoto ? fusionar(local, remoto) : local
  if (!remoto || !iguales({ ...combinado, ajustes: remoto.ajustes }, remoto)) {
    await gh(c.token, `/gists/${c.gistId}`, { method: 'PATCH', body: JSON.stringify({ files: { [ARCHIVO]: { content: texto(combinado) } } }) })
  }
  return { progreso: combinado, config: { ...c, ultima: new Date().toISOString(), pendiente: false } }
}

export function mensajeDeError(e: unknown): string {
  return e instanceof ErrorSync ? e.message : 'No se pudo sincronizar. Probá de nuevo más tarde.'
}
