# Qué sabe hacer el motor

Fuente de verdad: `src/core/motor.ts`, `src/core/tipos.ts` y `src/content/schema/leccion.schema.json`. Si cambian, actualizá este archivo.

Cada paso tiene `id`, `tipo`, `consigna`, `objetivos` (clases de nota: "C", "F#"), `rondas` (1 a 30). Opcionales: `rango` (dónde cae la ventana del teclado, por defecto C3 a C6), `pistas` (por clase o "*"), `nombreAlAcertar`.

En cada ronda se ve una ventana al azar de 8 blancas (vertical) o 15 (horizontal) dentro de `rango`.

## Tipos disponibles
| tipo | qué es |
|---|---|
| `tocar-tecla` | Una ronda pide una nota; vale en cualquier octava. |
| `encontrar-notas` | Tocar todas las teclas de esa nota que se ven. |
| `mezcla` | Igual que `tocar-tecla`, pero es el paso final que decide la meta. Puede usar las opciones de abajo. |
| `leer-pentagrama` | Una nota escrita en el pentagrama (requiere `pentagrama`). |
| `construir-acorde`, `oido`, `midi` | **Están en el esquema pero el motor todavía no los implementa.** No usarlos. |

## Opciones dentro de un paso

### Grupo como una sola respuesta: `textoObjetivo`
Cualquier clase de `objetivos` vale. Se muestra el texto en vez del nombre.
```json
{ "id": "grupo-2", "tipo": "tocar-tecla", "consigna": "Tocá", "objetivos": ["C#", "D#"], "textoObjetivo": "una negra del grupo de 2", "nombreAlAcertar": false, "rondas": 5, "pistas": { "*": "Buscá dos negras juntas, no tres." } }
```

### Sumar lo aprendido: `incluirAprendido`
Agrega a `objetivos` las notas que introdujeron las lecciones anteriores.

### Bemoles: `alteraciones`
`"sostenidos"` (por defecto), `"bemoles"` o `"ambos"` (al azar por ronda). Solo cambia cómo se nombra la negra pedida.
```json
{ "id": "negras", "tipo": "tocar-tecla", "consigna": "Encontrá", "objetivos": ["C#", "D#", "F#", "G#", "A#"], "alteraciones": "ambos", "rondas": 10 }
```

### Intervalos: `intervalos`
Se marca una tecla de partida (de una clase de `objetivos`) y vale solo la tecla exacta. `semitonos` cuenta todas las teclas; `grados` cuenta blancas (la de partida es 1, así que una tercera es `grados: 2`) y parte solo de blancas. Negativo: hacia abajo.
```json
{ "id": "mezcla", "tipo": "mezcla", "consigna": "Desde la tecla marcada", "objetivos": ["C", "D", "E", "F", "G", "A", "B"],
  "intervalos": [{ "nombre": "Una tercera arriba", "grados": 2 }, { "nombre": "Un semitono abajo", "semitonos": -1 }], "rondas": 12 }
```
El intervalo tiene que entrar en 8 blancas: hasta una séptima por grados, hasta 12 semitonos. Los pasos de intervalos no suman ítems de repaso de notas.

### Lectura: `pentagrama`
Notas escritas por clave; cada ronda elige una (sin repetir la anterior). Vale la nota en cualquier octava. `objetivos` tiene que ser exactamente el conjunto de clases de las notas escritas.
- Clave de sol: de C4 a A5. Clave de fa: de E2 a C4.
- Se pueden mezclar las dos claves en un paso.
```json
{ "id": "test-lectura", "tipo": "mezcla", "consigna": "¿Qué nota es?", "objetivos": ["C", "D", "E", "F", "G"],
  "pentagrama": { "sol": ["E4", "G4"], "fa": ["C3", "D3", "F3"] }, "rondas": 16 }
```

### Enseñar antes de medir: `mostrarNombre` e `intro.ejemplo.clave`
Todo lo nuevo se muestra primero en un paso guiado con `"mostrarNombre": true`. Ese paso nunca es la meta. Según el paso:
- Lectura: nombre y color de la nota escrita debajo del pentagrama.
- Teclado: nombres escritos en todas las blancas (o en todas las negras, con sus dos nombres si `alteraciones` es `"ambos"`).
- Intervalos: dice de qué nota a qué nota se va ("De Do (C) a Mi (E)").
Las pruebas de `tests/contenido.test.ts` ("enseñar antes de medir") exigen el paso guiado para cada nota nueva (desde L03), cada nombre en bemol, cada intervalo y cada nota escrita nueva, y que la meta no pida un intervalo ni una dirección (arriba o abajo) que no se practicó antes.
En la intro, `"clave": "sol"` (o `"fa"`) dentro de `intro.ejemplo` dibuja las notas del ejemplo en el pentagrama, con nombre y color, y resalta la que suena.

### Distinguir notas vecinas: `marcarPosicion`
En lectura, `"marcarPosicion": true` resalta la línea o el espacio donde está la nota, sin decir cuál es. Usarlo en todos los pasos de la primera lección de cada clave y en los pasos de práctica de la segunda. Para notas nuevas, practicarlas primero de a pares de vecinas (por ejemplo Do-Re, Re-Mi) antes de mezclar.

## Ideas que encajan sin tocar el motor
- Escala mayor (L21): `encontrar-notas` o `tocar-tecla` con las clases de la escala, y `intervalos` de tono y semitono.
- Grados de una tonalidad: `intervalos` por grados desde la tónica.

## Lo que necesita trabajo de motor antes de escribir la lección
- Armar acordes (L13, L15 a L17, L19 a L23): tocar 3 teclas como una respuesta.
- Oído (L14, L18, L24): escuchar y elegir entre opciones.
- Todo lo que pida teclado físico (fase 2 en adelante): MIDI.
- Tareas fuera de la app (Ableton, fase 4): tarea externa, que el usuario marca como hecha.
