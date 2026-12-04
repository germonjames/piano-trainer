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
  /** Cómo se nombran las negras: sostenidos (por defecto), bemoles o al azar. */
  alteraciones?: 'sostenidos' | 'bemoles' | 'ambos'
  /** Leer en el pentagrama: notas escritas por clave. Se acepta la nota en cualquier octava. */
  pentagrama?: { sol?: string[]; fa?: string[] }
  /** En lectura: mostrar el nombre y el color de la nota escrita (para aprender, no para medir). */
  mostrarNombre?: boolean
  /** En lectura: resaltar la línea o el espacio donde está la nota. No dice cuál es, ayuda a no confundir vecinas. */
  marcarPosicion?: boolean
  /** Intervalos desde una tecla marcada: en semitonos o en grados (blancas). Negativo, hacia abajo. */
  intervalos?: Intervalo[]
}

export interface Intervalo {
  nombre: string
  semitonos?: number
  grados?: number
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
  /** clave: el ejemplo se muestra también escrito en el pentagrama. */
  intro: { texto: string; ejemplo: { notas: string[]; bpm: number; clave?: 'sol' | 'fa' } }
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
