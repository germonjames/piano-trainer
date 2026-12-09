// Progreso guardado en el dispositivo y cómo cambia al terminar un paso o una sesión.
import { evaluarMeta, type ErrorDetalle, type EvaluacionMeta, type Resultado } from './motor'
import { diaCumplido } from './planificador'
import { calcularPuntos } from './puntos'
import { calcularRacha } from './racha'
import { elegir, nuevoItem, registrar, type ItemRepaso } from './repaso'
import type { Leccion, Paso, PlanDia } from './tipos'

export const VERSION = 1

export interface Ajustes {
  tema: 'auto' | 'claro' | 'oscuro'
  silencio: boolean
  nombres: 'auto' | 'solfeo' | 'letras'
  /** La canción que eligió el usuario para practicar con acordes (fase 2). */
  cancion?: { titulo: string; acordes: string; bpm: number }
}

export interface Intento {
  /** Identificador único, para no duplicar intentos al combinar dispositivos. */
  id?: string
  fecha: string
  leccionId: string
  pasoId: string
  aciertos: number
  errores: number
  duracionMs: number
  promedioMs: number
  puntos: number
  metaCumplida?: boolean
  /** Rondas en que se pidió ayuda. */
  ayudas?: number
  erroresDetalle: ErrorDetalle[]
}

export interface Progreso {
  version: number
  ajustes: Ajustes
  lecciones: Record<string, { cumplidaEn?: string; introVista?: boolean; mejorPromedioMs?: number }>
  /** Día del plan -> fecha en que se cumplió. */
  dias: Record<number, string>
  /** Día del plan -> fecha en que se abrió antes de tiempo. */
  adelantos: Record<number, string>
  /** Fecha -> sesiones completas (0 a 3). */
  sesiones: Record<string, number>
  /** Fechas en que se cumplió alguna meta (para la racha). */
  fechasMeta: string[]
  items: Record<string, ItemRepaso>
  intentos: Intento[]
  /** Id de insignia -> fecha. */
  insignias: Record<string, string>
  puntos: number
}

export function progresoInicial(): Progreso {
  return {
    version: VERSION,
    ajustes: { tema: 'auto', silencio: false, nombres: 'auto' },
    lecciones: {},
    dias: {},
    adelantos: {},
    sesiones: {},
    fechasMeta: [],
    items: {},
    intentos: [],
    insignias: {},
    puntos: 0,
  }
}

export function leccionesCumplidas(p: Progreso): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [id, l] of Object.entries(p.lecciones)) if (l.cumplidaEn) out[id] = l.cumplidaEn
  return out
}

export interface Registro {
  progreso: Progreso
  puntos: number
  evaluacion?: EvaluacionMeta
  nuevaMarca: boolean
  nuevasInsignias: string[]
}

/** Aplica el resultado de un paso. Si es el paso de la meta, la evalúa. */
export function registrarPaso(
  prev: Progreso,
  args: { leccion: Leccion; paso: Paso; resultado: Resultado; hoy: string; plan: PlanDia[]; esRepaso?: boolean },
): Registro {
  const { leccion, paso, resultado: r, hoy, plan } = args
  const p: Progreso = structuredClone(prev)
  const metaMs = leccion.meta.maxPromedioS * 1000
  const puntos = calcularPuntos({ aciertos: r.aciertos, errores: r.errores, tiemposMs: r.tiemposMs, metaMs })
  const promedioMs = r.tiemposMs.length ? r.tiemposMs.reduce((a, b) => a + b, 0) / r.tiemposMs.length : 0
  p.puntos += puntos

  // Repaso espaciado: solo notas que ya son ítems o que esta lección introduce.
  if (!paso.textoObjetivo) {
    for (const pc of r.porClase) {
      const id = `nota:${pc.clase}`
      const existente = p.items[id] ?? (leccion.introduce.includes(id) ? nuevoItem(id, hoy) : null)
      if (!existente) continue
      // con ayuda cuenta como lenta: se acertó, pero todavía no está aprendida
      const resp = pc.conError ? 'error' : pc.tiempoMs <= metaMs && !pc.conAyuda ? 'rapida' : 'lenta'
      p.items[id] = registrar(existente, resp, hoy)
    }
  }

  const intento: Intento = {
    id: nuevoId(),
    fecha: hoy,
    leccionId: args.esRepaso ? 'repaso' : leccion.id,
    pasoId: paso.id,
    aciertos: r.aciertos,
    errores: r.errores,
    duracionMs: r.duracionMs,
    promedioMs,
    puntos,
    ...(r.ayudas ? { ayudas: r.ayudas } : {}),
    erroresDetalle: r.erroresDetalle,
  }

  let evaluacion: EvaluacionMeta | undefined
  let nuevaMarca = false
  const antes = new Set(Object.keys(p.insignias))
  if (!args.esRepaso && paso.id === leccion.meta.paso) {
    evaluacion = evaluarMeta(leccion.meta, r)
    intento.metaCumplida = evaluacion.cumplida
    const l = (p.lecciones[leccion.id] ??= {})
    if (evaluacion.cumplida) {
      l.cumplidaEn ??= hoy
      if (!p.fechasMeta.includes(hoy)) p.fechasMeta.push(hoy)
      if (l.mejorPromedioMs !== undefined && promedioMs < l.mejorPromedioMs) {
        nuevaMarca = true
        p.insignias[`marca-${leccion.id}`] = hoy
      }
      if (l.mejorPromedioMs === undefined || promedioMs < l.mejorPromedioMs) l.mejorPromedioMs = promedioMs
      p.insignias['primera-meta'] ??= hoy
      const dia = plan.find((d) => d.dia === leccion.dia)
      if (dia && !p.dias[dia.dia]) {
        const f = diaCumplido(dia, leccionesCumplidas(p))
        if (f) p.dias[dia.dia] = f
      }
      for (const fase of [1, 2, 3, 4]) {
        if (p.dias[fase * 14]) p.insignias[`fase-${fase}`] ??= p.dias[fase * 14]
      }
      const racha = calcularRacha(p.fechasMeta, hoy).dias
      for (const n of [3, 7, 14, 28, 56]) if (racha >= n) p.insignias[`racha-${n}`] ??= hoy
    }
  }
  p.intentos.push(intento)
  const nuevasInsignias = Object.keys(p.insignias).filter((k) => !antes.has(k))
  if (nuevaMarca && antes.has(`marca-${leccion.id}`)) nuevasInsignias.push(`marca-${leccion.id}`)
  return { progreso: p, puntos, evaluacion, nuevaMarca, nuevasInsignias }
}

export function completarSesion(prev: Progreso, hoy: string): Progreso {
  const p = structuredClone(prev)
  p.sesiones[hoy] = Math.min(3, (p.sesiones[hoy] ?? 0) + 1)
  return p
}

/** Paso de repaso (1 minuto) con los ítems vencidos. Null si todavía no hay nada para repasar. */
export function pasoDeRepaso(p: Progreso, hoy: string, n = 6): Paso | null {
  const items = elegir(Object.values(p.items), hoy, n)
  if (!items.length) return null
  return {
    id: 'repaso',
    tipo: 'tocar-tecla',
    consigna: 'Encontrá',
    objetivos: items.map((i) => i.id.slice(5)),
    rondas: Math.max(4, Math.min(n, items.length * 2)),
    rango: ['C2', 'C7'],
  }
}

export const NOMBRES_INSIGNIAS: Record<string, string> = {
  'primera-meta': 'Primera meta cumplida',
  'fase-1': 'Fase 1 completa: sin teclado',
  'fase-2': 'Fase 2 completa: teclado y acordes',
  'fase-3': 'Fase 3 completa: progresiones y séptimas',
  'fase-4': 'Fase 4 completa: producción',
  'racha-3': 'Racha de 3 días',
  'racha-7': 'Racha de 7 días',
  'racha-14': 'Racha de 14 días',
  'racha-28': 'Racha de 28 días',
  'racha-56': 'Racha de 56 días',
}

export function nombreInsignia(id: string): string {
  if (id.startsWith('marca-')) return `Mejor marca en ${id.slice(6)}`
  return NOMBRES_INSIGNIAS[id] ?? id
}

/** Valida un archivo importado. Devuelve el progreso o un mensaje de error. */
export function validarImportado(datos: unknown): Progreso | string {
  if (!datos || typeof datos !== 'object') return 'El archivo no tiene un progreso válido.'
  const d = datos as Partial<Progreso> & { app?: string }
  const p = (d as { progreso?: Progreso }).progreso ?? d
  if (typeof p.version !== 'number' || !p.lecciones || !p.dias || !Array.isArray(p.intentos)) return 'El archivo no tiene un progreso válido.'
  if (p.version > VERSION) return 'El archivo es de una versión más nueva de la app. Actualizá la app primero.'
  return { ...progresoInicial(), ...p, ajustes: { ...progresoInicial().ajustes, ...p.ajustes } } as Progreso
}

function nuevoId(): string {
  const c = globalThis.crypto as Crypto | undefined
  return c?.randomUUID ? c.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}
