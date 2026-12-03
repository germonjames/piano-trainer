// Tipos del contenido (JSON) y del progreso.

export type TipoPaso = 'tocar-tecla' | 'encontrar-notas' | 'mezcla' | 'leer-pentagrama' | 'construir-acorde' | 'oido' | 'midi'

export interface Paso {
  id: string
  tipo: TipoPaso
  consigna: string
  /** Clases de nota que valen como respuesta ("C", "F#"). */
  objetivos: string[]
  /** Texto a mostrar en vez del nombre de la nota, ej. "una negra del grupo de 2". */
  textoObjetivo?: string
  rondas: number
  /** Rango donde puede caer la ventana del teclado. */
  rango?: [string, string]
  /** En mezcla: sumar lo ya aprendido en lecciones anteriores. */
  incluirAprendido?: boolean
  /** Pistas propias por clase o "*". Si no hay, se usan las generales. */
  pistas?: Record<string, string>
  /** Mostrar el nombre de la nota al acertar. Por defecto sí. */
  nombreAlAcertar?: boolean
}

export interface Meta {
  paso: string
  maxPromedioS: number
  maxErrores: number
}

export interface Leccion {
  id: string
  dia: number
  fase: 1 | 2 | 3 | 4
  titulo: string
  intro: { texto: string; ejemplo: { notas: string[]; bpm: number } }
  pasos: Paso[]
  meta: Meta
  /** Ítems de repaso que la lección agrega ("nota:C"). */
  introduce: string[]
  minutos: number
}

export interface PlanDia {
  dia: number
  fase: 1 | 2 | 3 | 4
  repaso: boolean
  fecha: string
  lecciones: { id: string; titulo: string }[]
}
