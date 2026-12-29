# Piano Trainer

App para aprender piano en 56 días con 3 sesiones cortas por día. Funciona en el
celular, se instala como app y anda sin conexión. El progreso se guarda solo en el
dispositivo.

## Usarla en el celular

1. Abrí la dirección de la app (ver "Publicar").
2. **iPhone (Safari):** botón Compartir, después "Agregar a pantalla de inicio".
3. **Android (Chrome):** menú de los tres puntos, después "Instalar app" o "Agregar a la pantalla principal".
4. Abrila una vez con conexión. Desde ahí funciona sin internet.

Si en el iPhone no suena, sacá el modo silencio del costado del teléfono.

Para pasar el progreso a otro dispositivo: Ajustes, "Exportar progreso", y en el
otro dispositivo "Importar progreso" con ese archivo.

## Mis canciones (de oído)

Desde Inicio, **Mis canciones**: cargás un archivo MIDI (.mid) de una canción que te guste, elegís la pista de la melodía y la sacás de oído de a pedacitos (suena, se marca la primera nota y vos seguís). Con **Tocarla con notas cayendo** la tocás entera: las notas caen sobre las teclas, con puntos y racha. En *Me espera* la canción se frena hasta que tocás las amarillas; en *A tiempo* sigue sola y cuenta qué tan justo caés. Se puede bajar la velocidad y empezar desde cualquier parte. También está **El acorde que suena**: suena un acorde, la de abajo está marcada y lo completás. Al terminar cada lección, la tarjeta **Ahora a tocar** te ofrece una de estas prácticas.

Los archivos MIDI quedan solo en el dispositivo (IndexedDB): no se suben a GitHub, no entran en el progreso que se copia y no forman parte de la app. La prueba usa *Oda a la alegría*, que es de dominio público.

## Desarrollo

```bash
npm install
npm run dev        # servidor local, también accesible desde el celular en la misma red
npm test           # pruebas de teoría, motor, planificador, puntos, racha y contenido
npm run test:e2e   # pruebas en navegador con viewport de celular
```

## Publicar

**GitHub Pages** (la app queda en `https://<usuario>.github.io/piano-trainer/`):

1. Creá un repositorio público llamado `piano-trainer` y subí este código.
2. Corré `npm run deploy`. Prueba, compila y publica en la rama `gh-pages`.
3. En GitHub: Settings, Pages, origen "Deploy from a branch", rama `gh-pages`.

Si el repositorio tiene otro nombre: `BASE=/<nombre>/ npm run build` antes de publicar.

**Netlify:** conectá el repositorio. `netlify.toml` ya tiene el comando y la carpeta.

## Contenido

- `src/content/plan.json`: los 56 días y las 69 lecciones (67 del plan más L20a y L20b, inversiones más graduales).
- `src/content/dia-XX/leccion-YY.json`: cada lección. El esquema está en `src/content/schema/`.
- `src/content/pistas.json`: pistas generales por nota, sin revelar la respuesta.
- Para escribir lecciones nuevas: skill `.claude/skills/piano-lesson-author`.

## Licencias

Muestras de piano: Salamander Grand Piano, CC BY 3.0. Detalle en
`public/audio/LICENCIA-AUDIO.md`. Tipografías Bricolage Grotesque y Atkinson
Hyperlegible, licencia SIL Open Font.
