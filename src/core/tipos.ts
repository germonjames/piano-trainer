// Tipos del contenido (JSON) y del progreso.

export type TipoPaso = 'tocar-tecla' | 'encontrar-notas' | 'mezcla' | 'leer-pentagrama' | 'construir-acorde' | 'escala' | 'oido' | 'melodia' | 'grabar'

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
  /** Armar acordes: por raíz y calidad, o por grado en una tonalidad. */
  acordes?: AcordePedido[]
  /** Con acordes: ir en el orden de la lista (progresiones) en vez de al azar. */
  secuencia?: boolean
  /** Tocar la escala mayor desde la tónica marcada. */
  escalas?: { raiz: string }[]
  /** Oído: suena algo y se elige qué es entre opciones. Las raíces salen de objetivos. */
  oido?: { opciones: OpcionOido[] }
  /** Melodías: estas teclas exactas, en orden. dedos: número de dedo de cada nota (1 pulgar, 5 meñique). */
  melodias?: { notas: string[]; dedos?: number[]; /** Para hacerla sonar como en la canción: inicio y duración de cada nota. */ tiemposMs?: number[]; duracionesMs?: number[] }[]
  /** De oído: no se muestra qué tocar; suena y se marca solo la primera nota (o la fundamental). */
  deOido?: boolean
  /** Con acordes: primero la fundamental abajo (mano izquierda) y después el acorde arriba (mano derecha). */
  conBajo?: boolean
  /** Con acordes: a tiempo con el metrónomo. tiempos: cuánto dura cada acorde; golpes: cuántas veces se toca cada uno. */
  pulso?: { bpm: number; tiempos: number; golpes?: number }
  /** Grabarse tocando y escucharse. No se mide. */
  grabar?: { segundos: number }
  /** Con acordes y pulso: usar los acordes de la canción que eligió el usuario (los de la lista son el ejemplo). */
  cancion?: boolean
}

export interface AcordePedido {
  raiz?: string
  calidad?: 'mayor' | 'menor'
  grado?: string
  tonalidad?: string
  /** 0 raíz abajo, 1 la tercera abajo, 2 la quinta abajo. */
  inversion?: 0 | 1 | 2
}

export interface OpcionOido {
  nombre: string
  /** Un acorde de esa calidad. */
  acorde?: 'mayor' | 'menor'
  /** Dos notas seguidas a alguna de estas distancias (en semitonos). */
  semitonos?: number[]
  /** Progresión por grados en tonalidad mayor ("I", "V", "vi"). */
  grados?: string[]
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
  intro: { texto: string; ejemplo: { notas: string[]; bpm: number; clave?: 'sol' | 'fa' } } // una nota "C4" o un acorde "C4+E4+G4"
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
