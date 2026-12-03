// Capturas de la intro y el primer paso de una lección, en celular vertical y horizontal.
// Uso: node .claude/skills/piano-lesson-author/scripts/captura.cjs L13 carpeta [url]
// Necesita la app servida (npm run build && npx vite preview --port 4173).
const { chromium } = require('playwright')
const path = require('node:path')
const plan = require(path.join(process.cwd(), 'src/content/plan.json'))

const [id, carpeta, url = 'http://localhost:4173/piano-trainer/'] = process.argv.slice(2)
if (!id || !carpeta) {
  console.error('Uso: captura.cjs L13 carpeta [url]')
  process.exit(1)
}
const dia = plan.dias.find((d) => d.lecciones.some((l) => l.id === id))
if (!dia) {
  console.error(`No existe ${id} en el plan`)
  process.exit(1)
}
// días anteriores cumplidos y las lecciones previas del mismo día también
const lecciones = {}
for (const l of dia.lecciones) {
  if (l.id === id) break
  lecciones[l.id] = { cumplidaEn: '2026-12-20' }
}
const dias = {}
for (let d = 1; d < dia.dia; d++) dias[d] = '2026-12-01'

;(async () => {
  const b = await chromium.launch()
  for (const [nombre, viewport] of [['vertical', { width: 412, height: 915 }], ['horizontal', { width: 915, height: 412 }]]) {
    const p = await b.newPage({ viewport })
    await p.goto(url + '?hoy=2026-12-20')
    await p.evaluate(
      async ({ dias, lecciones }) => {
        const prog = { version: 1, ajustes: { tema: 'auto', silencio: true, nombres: 'auto' }, lecciones, dias, adelantos: {}, sesiones: {}, fechasMeta: [], items: {}, intentos: [], insignias: {}, puntos: 0 }
        await new Promise((res) => {
          const r = indexedDB.open('piano-trainer', 1)
          r.onupgradeneeded = () => r.result.createObjectStore('estado')
          r.onsuccess = () => {
            const tx = r.result.transaction('estado', 'readwrite')
            tx.objectStore('estado').put(prog, 'progreso')
            tx.oncomplete = res
          }
        })
      },
      { dias, lecciones },
    )
    await p.reload()
    await p.getByRole('button', { name: /Empezar sesión/ }).click()
    await p.waitForTimeout(300)
    await p.screenshot({ path: path.join(carpeta, `${id}-intro-${nombre}.png`) })
    await p.getByRole('button', { name: 'Empezar', exact: true }).click()
    await p.waitForTimeout(300)
    await p.screenshot({ path: path.join(carpeta, `${id}-paso1-${nombre}.png`) })
    await p.close()
  }
  await b.close()
  console.log(`Capturas de ${id} en ${carpeta}`)
})()
