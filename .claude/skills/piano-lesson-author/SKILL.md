---
name: "piano-lesson-author"
description: "Escribe a pedido lecciones del Piano Trainer (L01 a L67, más L20a y L20b) en JSON a partir del plan de 56 días, las valida, las prueba y las publica. Usala cuando pidan \"escribí el día N\", \"hacé la lección L13\", \"seguí con la semana 2\" o revisar una lección existente."
---

# Autor de lecciones del Piano Trainer

Se usa a pedido: "escribí el día 9", "hacé L20 y L21", "seguí con la semana 2", "revisá la L06".

## 1. Ubicar qué escribir
- El plan está en `src/content/plan.json`: día, fase, si es repaso y el id y título de cada lección. El título del JSON tiene que ser idéntico al del plan.
- Ver qué ya existe: `ls src/content/dia-*`. Si piden "la semana 2" o "lo que sigue", empezá por la primera lección que falte.
- Leé las lecciones anteriores de la misma fase para no repetir y para saber qué notas, intervalos y lecturas ya se aprendieron.

## 2. Ver si el motor puede
Leé `referencia/ejercicios.md`: lista lo que el motor sabe hacer hoy, con un ejemplo de JSON de cada cosa.
- Si la lección necesita algo que no está (MIDI, tarea fuera de la app), **pará y decilo**. No la simules con otro ejercicio que entrene otra cosa. Proponé el cambio al motor y esperá el visto bueno. No inventes un tipo nuevo sin pedirlo.
- Si solo falta un detalle chico del motor (una opción nueva dentro de un paso), se puede agregar, con su prueba en `tests/motor.test.ts` antes del cambio, y documentarlo en `referencia/ejercicios.md`.

## 3. Escribir la lección
Archivo: `src/content/dia-XX/leccion-YY.json` (día con 2 cifras, id sin la L). Para sumar una lección intermedia sin renumerar, el id lleva una letra: L20a va en `leccion-20a.json` y se agrega en `plan.json` en su lugar del día. Forma:
- `intro.texto`: unos 20 segundos de lectura (máximo 320 caracteres), con `intro.ejemplo` que suena (notas como "C4", y bpm).
- 3 a 5 pasos (máximo 7), de lo simple a lo combinado. Con muchas cosas nuevas, de a dos por vez: un paso guiado y uno de práctica por cada par. El último es de tipo `mezcla` y es el que decide la meta.
- `meta`: `paso` (id de la mezcla), `maxPromedioS` y `maxErrores`. Tienen que poder cumplirse en 3 sesiones de 8 a 10 minutos. Referencia de la semana 1: 3 a 3,5 s para ubicar teclas, 4 a 4,5 s para intervalos y lectura, 2 o 3 errores. Semana 2: 6 s para acordes, 7 s con inversiones, 8 s para grados y progresiones, 14 s para una escala, 5 s para oído, 3 errores. Fase 2: 6 s por melodía de 5 notas, 4 a 4,5 s por acorde, y con `pulso` de 0,2 a 0,4 s de desvío.
- `introduce`: ítems nuevos de la lección (`nota:`, `intervalo:`, `lectura:`, `acorde:`, `escala:`, `oido:`, `mano:`, `pulso:`, `cancion:`). Los días múltiplos de 7 son de repaso: `introduce` vacío y nada nuevo.
- `minutos`: 4 o 5 (hasta 6 en repaso). Calculá unas 50 a 60 rondas en total por lección.

### Reglas de pedagogía
- Español rioplatense, corto, sin relleno y sin guiones largos (—).
- Fase 1: Do Re Mi manda y la letra va al lado, "Do (C)". Desde la fase 2 mandan las letras. La app ya lo hace sola: en los textos, nombrá las dos.
- Acordes: "La menor (Am)".
- Las pistas ayudan sin decir la respuesta: nunca nombran la nota pedida. Las pruebas lo verifican.
- El nombre de la nota aparece solo después de acertar (la app lo hace sola).
- Enseñar antes de medir: si la lección trae algo nuevo para leer o ubicar, el primer paso lo muestra con ayuda (por ejemplo `mostrarNombre`) y recién después se pide sin ayuda.

## 4. Validar
```bash
npm test
```
Las pruebas de `tests/contenido.test.ts` corren sobre cada archivo: esquema, carpeta y título iguales al plan, notas válidas, mezcla al final, pistas que no revelan, lectura dentro del pentagrama y que cada paso se pueda completar con el teclado de 8 y de 15 blancas.

## 5. Verla en pantalla
```bash
npm run build && (npx vite preview --port 4173 >/dev/null 2>&1 &) && sleep 3
node .claude/skills/piano-lesson-author/scripts/captura.cjs L13 /ruta/a/capturas
```
Saca la intro y el primer paso en celular vertical y horizontal. Miralas: que el pedido se lea, que nada quede cortado y que el pentagrama o la tecla marcada estén bien.

Para recorrerla de punta a punta, agregá el caso a la prueba "semana N" de `e2e/leccion.spec.ts` (usa `abrirDia`) y corré:
```bash
npx playwright test --trace off --project celular -g "semana"
```

## 6. Publicar
Un commit por pedido, con mensaje en español que diga qué lecciones se agregaron. Después:
```bash
git push origin main
npx gh-pages -d dist
```

## Al terminar
Contale al usuario en pocas líneas: qué lecciones escribiste, qué metas pusiste, cómo las probaste, y qué quedó sin hacer y por qué (por ejemplo, lecciones que necesitan un ejercicio que el motor no tiene).

## Paso "De oído" (días 2 en adelante)

La última lección de cada día lleva un paso `"id": "de-oido"` con `"deOido": true`, justo antes del ejercicio final (nunca es el paso de la meta).
- Melodías: `"tipo": "melodia"`, fragmentos de canciones de dominio público con `tiemposMs` y `duracionesMs` para que suenen con su ritmo; crecen de 3 notas a frases enteras.
- Acordes (desde que se aprendió el acorde mayor): `"tipo": "construir-acorde"` con `acordes`; menores recién después de L15.
- Nada con derechos de autor: la app es pública.
