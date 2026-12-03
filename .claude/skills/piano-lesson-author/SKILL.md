---
name: "piano-lesson-author"
description: "Crea o revisa una lección del Piano Trainer en JSON a partir del plan de 56 días: ejercicios, metas medibles y pruebas."
---

# Autor de lecciones del Piano Trainer

Usá esta skill cada vez que haya que escribir o corregir una lección (L1 a L67) de la app de piano.

## Pasos
1. Leé el plan (día, lección, fase) y el brief del proyecto. Confirmá el número de lección y el día.
2. Leé las lecciones anteriores del mismo día y de la fase, para no repetir y para reutilizar lo ya aprendido.
3. Elegí los pasos de la lección entre los tipos de ejercicio existentes: tocar tecla, encontrar notas, mezcla al azar, leer en pentagrama, construir acorde, oído, tocar con MIDI. No inventes un tipo nuevo sin pedirlo.
4. Armá la lección con esta forma: una mini explicación de unos 20 segundos con un ejemplo que suena, 3 a 5 pasos, y una mezcla final que combine lo nuevo con lo ya aprendido.
5. Definí la puerta de la lección con metas medibles (segundos y errores). Poné metas alcanzables en 3 sesiones de 8 a 10 minutos.
6. Escribí el JSON en `src/content/dia-XX/leccion-YY.json` y validalo contra el esquema.
7. Agregá o actualizá las pruebas del contenido (esquema válido, notas existentes, metas definidas).
8. Corré las pruebas y abrí la lección en el navegador, con viewport de celular, para recorrerla una vez.

## Reglas de pedagogía
- Texto en español, corto, sin relleno ni guiones largos.
- Nombres de notas en Do Re Mi con la equivalencia en letras (C D E) a un toque.
- Mostrar el nombre de la nota solo después de acertar.
- Los días múltiplos de 7 son de repaso: sin contenido nuevo.
- Cada lección dura 4 a 5 minutos; el día completo, 25 a 30.

## Al terminar
Decí qué lección escribiste, qué metas pusiste y cómo la probaste, en 3 líneas.
