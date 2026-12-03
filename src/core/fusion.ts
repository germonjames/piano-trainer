// Combina el progreso de dos dispositivos sin perder nada de lo hecho en ninguno.
import type { Intento, Progreso } from './progreso'
import type { ItemRepaso } from './repaso'

const menor = (a?: string, b?: string) => (!a ? b : !b ? a : a < b ? a : b)

function claveIntento(i: Intento): string {
  return i.id ?? `${i.fecha}|${i.leccionId}|${i.pasoId}|${i.aciertos}|${i.errores}|${i.duracionMs}|${i.puntos}`
}

function unirFechas<K extends string | number>(a: Record<K, string>, b: Record<K, string>): Record<K, string> {
  const out = { ...a }
  for (const k of Object.keys(b) as K[]) out[k] = menor(out[k], b[k])!
  return out
}

/** Ítem con más práctica registrada; si empatan, el de repaso más reciente. */
function mejorItem(a: ItemRepaso | undefined, b: ItemRepaso): ItemRepaso {
  if (!a) return b
  const na = a.aciertos + a.errores
  const nb = b.aciertos + b.errores
  if (na !== nb) return na > nb ? a : b
  if (a.proximo !== b.proximo) return a.proximo > b.proximo ? a : b
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b
}

/**
 * Fusión de `local` con `remoto`. Los ajustes quedan los del dispositivo local.
 * Es conmutativa en todo lo demás: sirve en cualquier orden y repetida no cambia nada.
 */
export function fusionar(local: Progreso, remoto: Progreso): Progreso {
  const lecciones: Progreso['lecciones'] = {}
  for (const id of new Set([...Object.keys(local.lecciones), ...Object.keys(remoto.lecciones)])) {
    const a = local.lecciones[id] ?? {}
    const b = remoto.lecciones[id] ?? {}
    const mejor = [a.mejorPromedioMs, b.mejorPromedioMs].filter((x): x is number => x !== undefined)
    lecciones[id] = {
      ...(menor(a.cumplidaEn, b.cumplidaEn) ? { cumplidaEn: menor(a.cumplidaEn, b.cumplidaEn) } : {}),
      ...(a.introVista || b.introVista ? { introVista: true } : {}),
      ...(mejor.length ? { mejorPromedioMs: Math.min(...mejor) } : {}),
    }
  }

  const sesiones: Record<string, number> = { ...local.sesiones }
  for (const [f, n] of Object.entries(remoto.sesiones)) sesiones[f] = Math.max(sesiones[f] ?? 0, n)

  const items: Record<string, ItemRepaso> = { ...local.items }
  for (const [id, it] of Object.entries(remoto.items)) items[id] = mejorItem(items[id], it)

  const vistos = new Map<string, Intento>()
  for (const i of [...local.intentos, ...remoto.intentos]) vistos.set(claveIntento(i), vistos.get(claveIntento(i)) ?? i)
  const intentos = [...vistos.values()].sort((a, b) => a.fecha.localeCompare(b.fecha) || claveIntento(a).localeCompare(claveIntento(b)))

  return {
    ...local,
    version: Math.max(local.version, remoto.version),
    lecciones,
    dias: unirFechas(local.dias, remoto.dias),
    adelantos: unirFechas(local.adelantos ?? {}, remoto.adelantos ?? {}),
    sesiones,
    fechasMeta: [...new Set([...local.fechasMeta, ...remoto.fechasMeta])].sort(),
    items,
    intentos,
    insignias: unirFechas(local.insignias, remoto.insignias),
    puntos: intentos.reduce((s, i) => s + i.puntos, 0),
  }
}

/** Mismo contenido, sin importar el orden de las claves. */
export function iguales(a: Progreso, b: Progreso): boolean {
  const orden = (x: unknown): unknown =>
    Array.isArray(x) ? x.map(orden) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, orden((x as Record<string, unknown>)[k])])) : x
  return JSON.stringify(orden(a)) === JSON.stringify(orden(b))
}
