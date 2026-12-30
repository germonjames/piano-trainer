import { expect, test, type Page } from '@playwright/test'

const CLASES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const SOLFEO: Record<string, number | undefined> = { Do: 0, Re: 2, Mi: 4, Fa: 5, Sol: 7, La: 9, Si: 11 }

const LETRAS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const GRADOS: Record<string, number> = { segunda: 1, tercera: 2, cuarta: 3, quinta: 4 }
const negra = (m: number) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12)

/** Clase (0 a 11) de un nombre en pantalla: "Do", "Re♭", "F♯". */
function claseDeNombre(nombre: string): number | null {
  const m = /^(Do|Re|Mi|Fa|Sol|La|Si|[A-G])([♯♭]?)$/.exec(nombre)
  if (!m) return null
  const base = SOLFEO[m[1]] ?? LETRAS[m[1]]
  return (base + (m[2] === '♯' ? 1 : m[2] === '♭' ? 11 : 0)) % 12
}

/** Teclas correctas para lo que pide la pantalla. */
async function correctas(page: Page): Promise<number[]> {
  const teclas = await page.locator('.tecla[data-midi]').evaluateAll((els) => els.map((e) => Number((e as HTMLElement).dataset.midi)))
  const yaOk = await page.locator('.tecla.ok').evaluateAll((els) => els.map((e) => Number((e as HTMLElement).dataset.midi)))
  const caja = page.locator('.pedido')
  const datos = (await caja.count()) ? await caja.evaluate((e) => ({ ...(e as HTMLElement).dataset })).catch(() => ({}) as Record<string, string>) : {}
  if (datos.siguiente) return [Number(datos.siguiente)]
  if (datos.faltan !== undefined) {
    // acorde: la de abajo primero (si es inversión) y las demás arriba de la primera tocada
    const faltan = datos.faltan.split(',').filter(Boolean).map((c) => CLASES.indexOf(c))
    const primera = yaOk.length ? Math.min(...yaOk) : null
    const bajo = datos.bajo ? CLASES.indexOf(datos.bajo) : null
    if (primera === null) {
      const inicio = bajo ?? faltan[0]
      const base = teclas.find((m) => m % 12 === inicio && faltan.every((c) => c === inicio || teclas.some((x) => x > m && x % 12 === c)))
      return base === undefined ? [] : [base]
    }
    return faltan.map((c) => teclas.find((x) => x > primera && x % 12 === c)!).filter((x) => x !== undefined)
  }
  const pent = page.locator('.pedido .pentagrama')
  const escrita = (await pent.count()) ? await pent.getAttribute('data-nota', { timeout: 100 }).catch(() => null) : null
  if (escrita !== null) return teclas.filter((m) => m % 12 === Number(escrita) % 12 && !yaOk.includes(m))
  const leido = await page.locator('.pedido h1').innerText({ timeout: 500 }).catch(() => null)
  if (leido === null) return []
  const pedido = leido.trim()
  const marcada = page.locator('.tecla.ref')
  const ref = (await marcada.count()) ? await marcada.getAttribute('data-midi', { timeout: 100 }).catch(() => null) : null
  if (ref !== null) {
    const r = Number(ref)
    const dir = pedido.endsWith('abajo') ? -1 : 1
    let meta = r
    if (pedido.includes('semitono')) meta = r + dir
    else if (pedido.includes('tono')) meta = r + 2 * dir
    else {
      const g = GRADOS[Object.keys(GRADOS).find((k) => pedido.includes(k))!]
      for (let n = 0; n < g; ) if (!negra((meta += dir))) n++
    }
    return [meta]
  }
  let ok: (m: number) => boolean
  if (pedido.includes('grupo de 2')) ok = (m) => [1, 3].includes(m % 12)
  else if (pedido.includes('grupo de 3')) ok = (m) => [6, 8, 10].includes(m % 12)
  else ok = (m) => m % 12 === claseDeNombre(pedido)
  return teclas.filter((m) => ok(m) && !yaOk.includes(m))
}

async function tocar(page: Page, midi: number) {
  // la pantalla puede cambiar entre leer y tocar; en ese caso se vuelve a leer
  const tecla = page.locator(`.tecla[data-midi="${midi}"]`)
  const tactil = await page.evaluate(() => navigator.maxTouchPoints > 0)
  await (tactil ? tecla.tap({ timeout: 1500 }) : tecla.click({ timeout: 1500 })).catch(() => {})
}

/** Juega pasos hasta llegar al resumen. */
async function jugarHastaResumen(page: Page) {
  for (let n = 0; n < 200; n++) {
    if (await page.locator('.veredicto').isVisible()) return
    if (await page.getByRole('button', { name: 'Seguir' }).isVisible()) {
      await page.getByRole('button', { name: 'Seguir' }).click()
      continue
    }
    if (await page.getByRole('button', { name: 'Empezar', exact: true }).isVisible()) {
      await page.getByRole('button', { name: 'Empezar', exact: true }).click()
      continue
    }
    const respuesta = await page.locator('.pedido[data-respuesta]').getAttribute('data-respuesta', { timeout: 100 }).catch(() => null)
    if (respuesta) {
      await page.getByRole('button', { name: new RegExp(`^${respuesta.replace(/[-]/g, '\\-')}`) }).click({ timeout: 1500 }).catch(() => {})
      await page.waitForTimeout(700)
      continue
    }
    const ok = await correctas(page)
    if (ok.length) {
      await tocar(page, ok[0])
      await page.waitForTimeout(ok.length === 1 ? 620 : 60)
    } else await page.waitForTimeout(100)
  }
  throw new Error('No llegó al resumen')
}

test('día 1: lección 1 completa, con error, pista, resumen y progreso guardado', async ({ page }) => {
  test.setTimeout(240_000) // juega tres sesiones enteras; en horizontal tarda más
  await page.goto('./?hoy=2026-12-03')
  await expect(page.locator('.hoy-panel')).toContainText('Día 1')
  await expect(page.locator('.hoy-panel')).toContainText('Negras y Do')
  await expect(page.locator('.racha-chip')).toHaveText('0')
  await expect(page.locator('.globo')).toHaveText('Hoy')
  await page.getByRole('button', { name: 'Empezar sesión 1' }).click()

  // Mini explicación con ejemplo
  await expect(page.getByRole('heading', { name: 'Negras y Do' })).toBeVisible()
  await expect(page.getByText(/grupos de 2 y de 3/)).toBeVisible()
  await page.getByRole('button', { name: /Escuchar ejemplo/ }).click()
  await page.screenshot({ path: 'e2e/capturas/1-intro.png' })
  await page.getByRole('button', { name: 'Empezar', exact: true }).click()

  // Primer paso: un error a propósito (una blanca) muestra la pista y no frena el reloj
  await expect(page.locator('.pedido h1')).toHaveText('una negra del grupo de 2')
  const blanca = await page.locator('.blanca').first().getAttribute('data-midi')
  const t0 = await page.locator('.stat b').first().innerText()
  await tocar(page, Number(blanca))
  await expect(page.locator('.aviso.mal')).toContainText('Buscá dos negras juntas')
  await expect(page.locator('.stat.mal b')).toHaveText('1')
  await page.screenshot({ path: 'e2e/capturas/2-error.png' })
  await page.waitForTimeout(1300)
  expect(await page.locator('.stat b').first().innerText()).not.toBe(t0)

  await jugarHastaResumen(page)
  await expect(page.locator('.veredicto h2')).toHaveText('Meta cumplida')
  await expect(page.getByText('Tus errores')).toBeVisible()
  await expect(page.getByText(/Tocaste una blanca en vez de una negra del grupo de 2/)).toBeVisible()
  await expect(page.getByText('Primera meta cumplida')).toBeVisible()
  await page.screenshot({ path: 'e2e/capturas/3-resumen.png', fullPage: true })
  await page.getByRole('button', { name: 'Volver al inicio' }).click()

  // Inicio: sesión 1 marcada, racha 1, L01 cumplida, L02 pendiente. Persiste al recargar.
  await page.reload()
  await expect(page.locator('.puntos-sesion i.hecha')).toHaveCount(1)
  await expect(page.locator('.racha-chip')).toHaveText('1')
  await page.getByRole('button', { name: /^Día 1:/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Cumplida')
  await expect(page.getByRole('dialog').getByText('Pendiente')).toHaveCount(1)
  await page.getByRole('button', { name: 'Cerrar' }).click()
  await page.screenshot({ path: 'e2e/capturas/4-inicio.png', fullPage: true })

  // Segunda sesión: repaso con lo de antes y después L02 (Fa)
  await page.getByRole('button', { name: 'Empezar sesión 2' }).click()
  await expect(page.getByText(/Repaso de lo anterior/)).toBeVisible()
  await jugarHastaResumen(page)
  await expect(page.locator('.veredicto h2')).toHaveText('Meta cumplida')
  await page.getByRole('button', { name: 'Volver al inicio' }).click()
  await expect(page.getByText(/Día 1 cumplido\. Conviene dejar el día 2 para mañana/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Adelantar el día 2' })).toBeVisible()

  // Camino: 56 días, 8 de repaso, el día 2 se abre mañana, el 3 bloqueado con su título visible
  await expect(page.locator('.nodo')).toHaveCount(56)
  await expect(page.locator('.nodo.repaso')).toHaveCount(8)
  await expect(page.locator('.nodo.manana')).toHaveCount(1)
  await expect(page.locator('.nodo.cumplido')).toHaveCount(1)
  await page.getByRole('button', { name: /^Día 3:/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Se abre cuando cumplas el día 2.')
  await page.getByRole('button', { name: 'Cerrar' }).click()
  await page.screenshot({ path: 'e2e/capturas/5-mapa.png' })

  // Al día siguiente se abre el día 2 con la lección 3
  await page.goto('./?hoy=2026-12-04')
  await expect(page.locator('.hoy-panel')).toContainText('Día 2')
  await expect(page.locator('.hoy-panel')).toContainText('Las 7 notas blancas')
  await page.getByRole('button', { name: 'Empezar sesión 1' }).click()
  await jugarHastaResumen(page)
  await expect(page.locator('.veredicto h2')).toHaveText('Meta cumplida')
  await page.getByRole('button', { name: 'Volver al inicio' }).click()
  await expect(page.locator('.racha-chip')).toHaveText('2')
})

test('meta no cumplida: lo dice claro aunque haya puntos', async ({ page }) => {
  await page.goto('./?hoy=2026-12-03')
  await page.getByRole('button', { name: 'Empezar sesión 1' }).click()
  await page.getByRole('button', { name: 'Empezar', exact: true }).click()
  // jugar mal en la mezcla: 3 errores por ronda
  for (let n = 0; n < 300; n++) {
    if (await page.locator('.veredicto').isVisible()) break
    if (await page.getByRole('button', { name: 'Seguir' }).isVisible()) {
      await page.getByRole('button', { name: 'Seguir' }).click()
      continue
    }
    const enMezcla = (await page.locator('.progreso-pasos i.hecho').count()) >= 4
    if (enMezcla && (await page.locator('.pedido h1').isVisible())) {
      const ok = await correctas(page)
      const mal = (await page.locator('.blanca').evaluateAll((els) => els.map((e) => Number((e as HTMLElement).dataset.midi)))).find((m) => !ok.includes(m))
      if (mal !== undefined) await tocar(page, mal)
      await page.waitForTimeout(80)
    }
    const ok = await correctas(page)
    if (ok.length) {
      await tocar(page, ok[0])
      await page.waitForTimeout(620)
    }
  }
  await expect(page.locator('.veredicto h2')).toHaveText('Meta no cumplida')
  // reintentar va directo al ejercicio final: sin intro ni pasos anteriores
  await page.getByRole('button', { name: 'Repetir el ejercicio final' }).click()
  await expect(page.locator('.pedido h1')).toBeVisible()
  await expect(page.getByRole('button', { name: /Escuchar ejemplo/ })).toHaveCount(0)
  await expect(page.locator('.stat b').nth(2)).toHaveText(/^1\//)
  await jugarHastaResumen(page)
  await expect(page.locator('.veredicto h2')).toHaveText('Meta cumplida')
  await page.getByRole('button', { name: 'Volver al inicio' }).click()
  await expect(page.locator('.puntos-sesion i.hecha')).toHaveCount(1) // la sesión cuenta una sola vez
  await expect(page.locator('.racha-chip')).toHaveText('1')
})

test('funciona sin conexión después de la primera visita', async ({ page, context }) => {
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.hoy-panel')).toContainText('Día 1')
  const audio = await page.evaluate(async () => (await fetch('./audio/C4.mp3')).ok)
  expect(audio).toBe(true)
})

test('sin zoom accidental y teclas de tamaño táctil', async ({ page }) => {
  await page.goto('./')
  const vp = await page.locator('meta[name=viewport]').getAttribute('content')
  expect(vp).toContain('user-scalable=no')
  await page.getByRole('button', { name: 'Empezar sesión 1' }).click()
  await page.getByRole('button', { name: 'Empezar', exact: true }).click()
  for (const sel of ['.blanca', '.negra']) {
    const box = (await page.locator(sel).first().boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(24)
    expect(box.height).toBeGreaterThanOrEqual(100)
  }
  const boton = (await page.getByRole('button', { name: 'Silenciar' }).boundingBox())!
  expect(boton.width).toBeGreaterThanOrEqual(44)
  await page.getByRole('button', { name: 'Silenciar' }).click()
  await expect(page.getByRole('button', { name: 'Activar sonido' })).toBeVisible()
})

test('salir de una sesión pide confirmación dentro de la app', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Empezar sesión 1' }).click()
  await page.getByRole('button', { name: 'Salir de la sesión' }).click()
  await expect(page.getByRole('heading', { name: '¿Salir de la sesión?' })).toBeVisible()
  await page.getByRole('button', { name: 'Seguir practicando' }).click()
  await expect(page.getByRole('heading', { name: 'Negras y Do' })).toBeVisible()
  await page.getByRole('button', { name: 'Salir de la sesión' }).click()
  await page.getByRole('button', { name: 'Salir', exact: true }).click()
  await expect(page.locator('.hoy-panel')).toContainText('Día 1')
  await expect(page.locator('.puntos-sesion i.hecha')).toHaveCount(0)
})

test('se puede seguir adelantando días: el 2 y el 3 el mismo día', async ({ page }) => {
  await page.goto('./?hoy=2026-12-03')
  for (const n of [1, 2]) {
    await page.getByRole('button', { name: `Empezar sesión ${n}` }).click()
    await jugarHastaResumen(page)
    await expect(page.locator('.veredicto h2')).toHaveText('Meta cumplida')
    await page.getByRole('button', { name: 'Volver al inicio' }).click()
  }
  await page.getByRole('button', { name: 'Adelantar el día 2' }).click()
  await expect(page.locator('.hoy-panel')).toContainText('Día 2')
  await expect(page.locator('.hoy-panel')).toContainText('Las 7 notas blancas')
  await page.getByRole('button', { name: /Empezar sesión 3/ }).click()
  await jugarHastaResumen(page)
  await expect(page.locator('.veredicto h2')).toHaveText('Meta cumplida')
  await page.getByRole('button', { name: 'Volver al inicio' }).click()
  await page.getByRole('button', { name: 'Adelantar el día 3' }).click()
  await expect(page.locator('.hoy-panel')).toContainText('Día 3')
  await expect(page.locator('.hoy-panel')).toContainText('Negras con nombre')
  await expect(page.getByRole('button', { name: 'Empezar el día 3' })).toBeVisible()
  await expect(page.locator('.racha-chip')).toHaveText('1') // un solo día de calendario
})

/** Deja el progreso con los días anteriores a `dia` cumplidos, para abrir una lección directo. */
async function abrirDia(page: Page, dia: number, lecciones: Record<string, { cumplidaEn: string }> = {}) {
  // hoy después de todos los días cumplidos (hasta el 28 de diciembre)
  await page.goto('./?hoy=2027-01-10')
  await page.evaluate(
    async ([dia, lecciones]) => {
      const dias: Record<number, string> = {}
      for (let d = 1; d < (dia as number); d++) dias[d] = `2026-12-${String(d).padStart(2, "0")}`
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
    [dia, lecciones] as const,
  )
  await page.reload()
}

test('semana 1: bemoles, intervalos y lectura en las dos claves llegan a la meta', async ({ page }) => {
  test.setTimeout(240_000)
  const casos: [number, Record<string, { cumplidaEn: string }>, string][] = [
    [3, {}, 'Negras con nombre: sostenidos y bemoles'],
    [3, { L04: { cumplidaEn: '2026-12-20' } }, 'Tono y semitono'],
    [4, {}, 'Clave de sol: de Do a Sol'],
    [5, {}, 'Clave de sol: líneas y espacios hasta el Fa agudo'],
    [6, {}, 'Clave de fa: 5 notas'],
    [6, { L10: { cumplidaEn: '2026-12-20' } }, 'Intervalos: cuarta y quinta'],
  ]
  for (const [dia, lecciones, titulo] of casos) {
    await abrirDia(page, dia, lecciones)
    await page.getByRole('button', { name: 'Empezar sesión 1' }).click()
    await expect(page.getByRole('heading', { name: titulo })).toBeVisible()
    if (titulo === 'Tono y semitono') {
      await page.getByRole('button', { name: 'Empezar', exact: true }).click()
      await expect(page.locator('.tecla.ref')).toHaveCount(1)
      await expect(page.locator('.pedido h1')).toHaveText('Un semitono arriba')
      await expect(page.locator('.pedido .equivalente')).toHaveText(/^De .+ a .+$/) // paso guiado: dice de qué nota a qué nota
    }
    if (titulo === 'Clave de sol: de Do a Sol') {
      await page.getByRole('button', { name: 'Empezar', exact: true }).click()
      await expect(page.locator('.pedido .pentagrama')).toBeVisible()
      await page.screenshot({ path: 'e2e/capturas/pentagrama.png' })
    }
    await jugarHastaResumen(page)
    await expect(page.locator('.veredicto h2')).toHaveText('Meta cumplida')
  }
})

test('copiar y pegar el progreso lo pasa a otro dispositivo', async ({ browser }) => {
  const origen = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true })
  const a = await origen.newPage()
  await a.goto('./?hoy=2026-12-03')
  await a.getByRole('button', { name: 'Empezar sesión 1' }).click()
  await jugarHastaResumen(a)
  await a.getByRole('button', { name: 'Volver al inicio' }).click()
  await a.getByRole('button', { name: 'Ajustes' }).click()
  await a.getByRole('button', { name: 'Copiar progreso' }).click()
  await expect(a.getByText('Progreso copiado.', { exact: false })).toBeVisible()
  const texto = await a.evaluate(() => navigator.clipboard.readText())
  expect(texto).toContain('"app":"piano-trainer"')

  const destino = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true })
  const b = await destino.newPage()
  await b.goto('./?hoy=2026-12-03')
  await expect(b.locator('.racha-chip')).toHaveText('0')
  await b.getByRole('button', { name: 'Ajustes' }).click()
  await b.getByRole('button', { name: 'Pegar progreso' }).click()
  await b.getByLabel(/Pegá acá/).fill('esto no es un progreso')
  await b.getByRole('button', { name: 'Usar este progreso' }).click()
  await expect(b.getByText(/no es un progreso válido/)).toBeVisible()
  await b.getByLabel(/Pegá acá/).fill(texto)
  await b.getByRole('button', { name: 'Usar este progreso' }).click()
  await b.getByRole('button', { name: 'Reemplazar progreso' }).click()
  await expect(b.getByText('Progreso importado.')).toBeVisible()
  await b.getByRole('button', { name: 'Volver' }).click()
  await expect(b.locator('.racha-chip')).toHaveText('1')
  await expect(b.locator('.puntos-sesion i.hecha')).toHaveCount(1)
  await origen.close()
  await destino.close()
})

/** GitHub simulado: un usuario y sus gists en memoria. */
function githubFalso() {
  const gists = new Map<string, { id: string; description: string; created_at: string; files: Record<string, { content: string }> }>()
  let patches = 0
  const instalar = async (ctx: import('@playwright/test').BrowserContext) => {
    await ctx.route('https://api.github.com/**', async (route) => {
      const req = route.request()
      const url = new URL(req.url())
      const json = (status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) })
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
      if (req.headers()['authorization'] !== 'Bearer ghp_bueno') return json(401, { message: 'Bad credentials' })
      if (url.pathname === '/user') return json(200, { login: 'pianista' })
      if (url.pathname === '/gists' && req.method() === 'GET') return json(200, [...gists.values()])
      if (url.pathname === '/gists' && req.method() === 'POST') {
        const b = req.postDataJSON()
        const g = { id: `g${gists.size + 1}`, description: b.description, created_at: `2026-12-0${gists.size + 1}T10:00:00Z`, files: b.files }
        gists.set(g.id, g)
        return json(201, g)
      }
      const m = /^\/gists\/(\w+)$/.exec(url.pathname)
      if (m && gists.has(m[1])) {
        const g = gists.get(m[1])!
        if (req.method() === 'PATCH') {
          patches++
          Object.assign(g.files, req.postDataJSON().files)
        }
        return json(200, g)
      }
      return json(404, { message: 'Not Found' })
    })
  }
  return { instalar, gists, patches: () => patches }
}

test('el progreso se sube solo a GitHub después de cada sesión y se trae en otro dispositivo', async ({ browser }) => {
  const gh = githubFalso()
  const opciones = { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true }
  const celu = await browser.newContext(opciones)
  await gh.instalar(celu)
  const a = await celu.newPage()
  await a.goto('./?hoy=2026-12-03')

  // token inválido: mensaje claro
  await a.getByRole('button', { name: 'Ajustes' }).click()
  await a.getByLabel('Token de GitHub').fill('ghp_malo')
  await a.getByRole('button', { name: 'Conectar', exact: true }).click()
  await expect(a.getByRole('alert')).toContainText('GitHub rechazó el token')

  await a.getByLabel('Token de GitHub').fill('ghp_bueno')
  await a.getByRole('button', { name: 'Conectar', exact: true }).click()
  await expect(a.getByText('Conectado como')).toBeVisible()
  await expect(a.getByText(/Última sincronización/)).toBeVisible()
  expect(gh.gists.size).toBe(1)
  await a.getByRole('button', { name: 'Volver' }).click()

  const antes = gh.patches()
  await a.getByRole('button', { name: 'Empezar sesión 1' }).click()
  await jugarHastaResumen(a)
  await expect(a.getByText('Progreso guardado en GitHub.')).toBeVisible()
  expect(gh.patches()).toBeGreaterThan(antes)
  const subido = JSON.parse([...gh.gists.values()][0].files['piano-trainer-progreso.json'].content)
  expect(subido.progreso.sesiones['2026-12-03']).toBe(1)
  expect(JSON.stringify(subido)).not.toContain('ghp_bueno')

  // otro dispositivo: al conectar con el mismo token, aparece el progreso
  const compu = await browser.newContext(opciones)
  await gh.instalar(compu)
  const b = await compu.newPage()
  await b.goto('./?hoy=2026-12-03')
  await expect(b.locator('.racha-chip')).toHaveText('0')
  await b.getByRole('button', { name: 'Ajustes' }).click()
  await b.getByLabel('Token de GitHub').fill('ghp_bueno')
  await b.getByRole('button', { name: 'Conectar', exact: true }).click()
  await expect(b.getByText(/Última sincronización/)).toBeVisible()
  expect(gh.gists.size).toBe(1)
  await b.getByRole('button', { name: 'Volver' }).click()
  await expect(b.locator('.racha-chip')).toHaveText('1')
  await expect(b.locator('.puntos-sesion i.hecha')).toHaveCount(1)

  // la compu queda abierta; el celu hace otra sesión; al volver a la compu (sin recargar) aparece
  await a.getByRole('button', { name: 'Volver al inicio' }).click()
  await a.getByRole('button', { name: 'Empezar sesión 2' }).click()
  await jugarHastaResumen(a)
  await expect(a.getByText('Progreso guardado en GitHub.')).toBeVisible()
  await b.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(b.locator('.puntos-sesion i.hecha')).toHaveCount(2)
  await celu.close()
  await compu.close()
})

test('si hay dos gists de la app, al conectar se usa el más viejo y se suma lo del otro', async ({ browser }) => {
  const gh = githubFalso()
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true })
  await gh.instalar(ctx)
  const progreso = (fecha: string) => ({ content: JSON.stringify({ app: 'piano-trainer', progreso: { version: 1, lecciones: {}, dias: {}, adelantos: {}, sesiones: { [fecha]: 1 }, fechasMeta: [], items: {}, intentos: [], insignias: {}, puntos: 0 } }) })
  gh.gists.set('nuevo', { id: 'nuevo', description: '', created_at: '2026-12-02T10:00:00Z', files: { 'piano-trainer-progreso.json': progreso('2026-12-03') } })
  gh.gists.set('viejo', { id: 'viejo', description: '', created_at: '2026-12-01T10:00:00Z', files: { 'piano-trainer-progreso.json': progreso('2026-12-02') } })
  const p = await ctx.newPage()
  await p.goto('./?hoy=2026-12-03')
  await p.getByRole('button', { name: 'Ajustes' }).click()
  await p.getByLabel('Token de GitHub').fill('ghp_bueno')
  await p.getByRole('button', { name: 'Conectar', exact: true }).click()
  await expect(p.getByText(/Última sincronización/)).toBeVisible()
  await expect(p.getByText('Código del gist')).toContainText('viejo')
  const viejo = JSON.parse(gh.gists.get('viejo')!.files['piano-trainer-progreso.json'].content)
  expect(viejo.progreso.sesiones).toEqual({ '2026-12-02': 1, '2026-12-03': 1 })
  await p.getByRole('button', { name: 'Volver' }).click()
  await expect(p.locator('.puntos-sesion i.hecha')).toHaveCount(1)
  await ctx.close()
})

test('semana 2: acordes, inversiones, escalas, grados, progresiones y oído llegan a la meta', async ({ page }) => {
  test.setTimeout(600_000)
  const casos: [number, Record<string, { cumplidaEn: string }>, string][] = [
    [8, {}, 'Acorde mayor (4 + 3 semitonos)'],
    [8, { L13: { cumplidaEn: '2026-12-20' } }, 'Oído: mayor contra menor'],
    [11, { L19: { cumplidaEn: '2026-12-20' } }, 'Inversiones de Do mayor, de a una'],
    [11, { L19: { cumplidaEn: '2026-12-20' }, L20a: { cumplidaEn: '2026-12-20' } }, 'Inversiones de Fa y Sol mayor'],
    [11, { L19: { cumplidaEn: '2026-12-20' }, L20a: { cumplidaEn: '2026-12-20' }, L20b: { cumplidaEn: '2026-12-20' } }, 'Inversiones: raíz, primera y segunda'],
    [12, {}, 'Escala mayor (T T S T T T S)'],
    [12, { L21: { cumplidaEn: '2026-12-20' } }, 'Los acordes de Do mayor por grado'],
    [13, {}, 'Progresión I-V-vi-IV en 3 tonalidades'],
    [13, { L23: { cumplidaEn: '2026-12-20' } }, 'Oído: reconocer la progresión'],
  ]
  for (const [dia, lecciones, titulo] of casos) {
    await abrirDia(page, dia, lecciones)
    await page.getByRole('button', { name: 'Empezar sesión 1' }).click()
    await expect(page.getByRole('heading', { name: titulo })).toBeVisible()
    await jugarHastaResumen(page)
    await expect(page.locator('.veredicto h2'), titulo).toHaveText('Meta cumplida')
  }
})

test('ayuda: muestra la diferencia de la clave sin dar la respuesta y queda contada en el resumen', async ({ page }) => {
  test.setTimeout(120_000)
  await abrirDia(page, 6)
  await page.getByRole('button', { name: 'Empezar sesión 1' }).click()
  await page.getByRole('button', { name: 'Empezar', exact: true }).click()
  await page.getByRole('button', { name: 'Ayuda' }).click()
  await expect(page.getByRole('region', { name: 'Ayuda' })).toContainText('rodean la línea 4, que es Fa')
  await expect(page.locator('.teclado .tecla.ok')).toHaveCount(0) // no marca la respuesta
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0)
  await page.getByRole('button', { name: 'Ocultar ayuda' }).click()
  await expect(page.getByRole('region', { name: 'Ayuda' })).toHaveCount(0)
  await jugarHastaResumen(page)
  await expect(page.locator('.renglon', { hasText: 'Rondas con ayuda' })).toContainText('1')
})

test('al girar el teléfono el teclado pasa de 8 a 15 blancas sin perder la ronda', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 })
  await page.goto('./?hoy=2026-12-03')
  await page.getByRole('button', { name: 'Empezar sesión 1' }).click()
  await page.getByRole('button', { name: 'Empezar', exact: true }).click()
  await expect(page.locator('.blanca')).toHaveCount(8)
  const pedido = await page.locator('.pedido h1').innerText()
  await page.setViewportSize({ width: 915, height: 412 })
  await expect(page.locator('.blanca')).toHaveCount(15)
  await expect(page.locator('.pedido h1')).toHaveText(pedido)
  await expect(page.locator('.stat b').nth(2)).toHaveText('1/5')
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0)
  await page.setViewportSize({ width: 412, height: 915 })
  await expect(page.locator('.blanca')).toHaveCount(8)
})

test('teclado MIDI: se conecta en Ajustes y un acorde apretado de golpe cuenta, en cualquier octava', async ({ page }) => {
  await page.addInitScript(() => {
    const entrada = { name: 'Teclado de prueba', state: 'connected', onmidimessage: null as null | ((e: { data: Uint8Array }) => void) }
    const acceso = { inputs: new Map([['1', entrada]]), outputs: new Map(), onstatechange: null }
    Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => acceso })
    ;(window as unknown as { midi: (n: number[]) => void }).midi = (notas) => notas.forEach((n) => entrada.onmidimessage?.({ data: new Uint8Array([0x90, n, 100]) }))
  })
  const midi = (p: Page, notas: number[]) => p.evaluate((n) => (window as unknown as { midi: (n: number[]) => void }).midi(n), notas)

  await page.goto('./?hoy=2026-12-03')
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByRole('button', { name: 'Conectar teclado' }).click()
  await expect(page.locator('.estado-midi')).toContainText('Conectado: Teclado de prueba')
  await midi(page, [62 + 24])
  await expect(page.getByText(/Última tecla: D \(Re\), octava 6/)).toBeVisible()

  // al volver a abrir la app se reconecta sola; un acorde invertido apretado de golpe, de agudo a grave
  await abrirDia(page, 11, { L19: { cumplidaEn: '2026-12-20' }, L20a: { cumplidaEn: '2026-12-20' }, L20b: { cumplidaEn: '2026-12-20' } })
  await page.getByRole('button', { name: 'Empezar sesión 1' }).click()
  await expect(page.getByRole('heading', { name: 'Inversiones: raíz, primera y segunda' })).toBeVisible()
  await page.getByRole('button', { name: 'Empezar', exact: true }).click()
  // con teclado: una casilla por nota, vacías hasta acertar
  await expect(page.locator('.casillero')).toHaveCount(3)
  await expect(page.locator('.casillero.ok')).toHaveCount(0)
  for (let ronda = 0; ronda < 3; ronda++) {
    const caja = page.locator('.pedido')
    await expect(caja).toHaveAttribute('data-faltan', /.+/)
    const faltan = (await caja.getAttribute('data-faltan'))!.split(',').map((c) => CLASES.indexOf(c))
    const bajo = CLASES.indexOf((await caja.getAttribute('data-bajo')) || CLASES[faltan[0]])
    const abajo = 84 + bajo // dos octavas más arriba que la pantalla
    const notas = [abajo, ...faltan.filter((c) => c !== bajo).map((c) => abajo + ((c - bajo + 12) % 12))]
    await midi(page, notas.reverse())
    await expect(page.locator('.aviso.bien')).toContainText('¡Eso!')
    await expect(page.locator('.stat.mal')).toHaveCount(0)
    await page.waitForTimeout(650)
  }
})

// ---- Fase 2: con un teclado MIDI simulado ----

async function conTecladoMidi(page: Page) {
  await page.addInitScript(() => {
    const entrada = { name: 'Teclado de prueba', state: 'connected', onmidimessage: null as null | ((e: { data: Uint8Array }) => void) }
    const acceso = { inputs: new Map([['1', entrada]]), outputs: new Map(), onstatechange: null }
    Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => acceso })
    localStorage.setItem('piano-midi', '1')
    const w = window as unknown as { midi: (n: number[]) => void; midiEn: (n: number[], t: number) => void }
    w.midi = (notas) => notas.forEach((n) => entrada.onmidimessage?.({ data: new Uint8Array([0x90, n, 100]) }))
    // las notas juntas, en un momento de performance.now()
    w.midiEn = (notas, t) => setTimeout(() => w.midi(notas), Math.max(0, t - performance.now()))
    // como un teclado real: cada evento trae el momento en que se apretó la tecla, aunque llegue más tarde
    ;(w as unknown as { midiConMomento: (n: number, t: number) => void }).midiConMomento = (n, t) => entrada.onmidimessage?.({ data: new Uint8Array([0x90, n, 100]), timeStamp: t } as { data: Uint8Array })
  })
}

/** Notas reales de un acorde pedido: la de abajo (o la fundamental con la izquierda) y las demás arriba. */
function notasDeAcorde(d: Record<string, string | undefined>): number[] {
  const faltan = d.faltan!.split(',').filter(Boolean).map((c) => CLASES.indexOf(c))
  const bajo = d.bajo ? CLASES.indexOf(d.bajo) : faltan[0]
  const abajo = 48 + bajo
  if (d.conbajo) return [abajo - 12, ...faltan.map((c) => abajo + ((c - bajo + 12) % 12))]
  return [abajo, ...faltan.filter((c) => c !== bajo).map((c) => abajo + ((c - bajo + 12) % 12))]
}

/** Juega con el teclado MIDI: los acordes a tiempo caen justo en su clic. */
async function jugarConTeclado(page: Page) {
  let programado = -1
  const hasta = Date.now() + 6 * 60_000 // con metrónomo, el tiempo lo marca la lección
  while (Date.now() < hasta) {
    if (await page.locator('.veredicto').isVisible()) return
    for (const nombre of [/^Empezar: 4 clics/, /^Practicar con estos acordes$/, /^Grabar$/, /^Parar$/, /^Seguir$/, /^Empezar$/]) {
      const b = page.getByRole('button', { name: nombre })
      if (await b.isVisible().catch(() => false)) {
        // con límite: si el botón se redibuja justo al apretarlo, se vuelve a mirar en la vuelta siguiente
        await b.click({ timeout: 2000 }).catch(() => {})
        if (nombre.source === '^Grabar$') {
          await midi(page, [60, 64, 67])
          await page.waitForTimeout(300)
        }
        break
      }
    }
    const caja = page.locator('.pedido')
    if (!(await caja.count())) continue
    const d = await caja.evaluate((e) => ({ ...(e as HTMLElement).dataset })).catch(() => ({}) as Record<string, string>)
    if (d.objetivo) {
      const objetivo = Number(d.objetivo)
      // si el acorde no entró (se perdió en el camino), se vuelve a tocar: no hay que esperar al límite
      const vencido = objetivo === programado && (await page.evaluate(() => performance.now())) > objetivo + 2500
      if ((objetivo !== programado || vencido) && d.faltan) {
        programado = objetivo
        await page.evaluate(([notas, t]) => (window as unknown as { midiEn: (n: number[], t: number) => void }).midiEn(notas as number[], t as number), [notasDeAcorde(d), objetivo] as const)
      }
      await page.waitForTimeout(40)
      continue
    }
    if (d.siguiente) {
      await midi(page, [Number(d.siguiente) + 12]) // otra octava: la primera nota elige
      await page.waitForTimeout(80)
      continue
    }
    if (d.faltan) {
      await midi(page, notasDeAcorde(d))
      await page.waitForTimeout(650)
      continue
    }
    const ok = await correctas(page)
    if (ok.length) {
      await midi(page, [ok[0]])
      await page.waitForTimeout(620)
    } else await page.waitForTimeout(100)
  }
  throw new Error('No llegó al resumen')
}
const midi = (p: Page, notas: number[]) => p.evaluate((n) => (window as unknown as { midi: (n: number[]) => void }).midi(n), notas)

test('fase 2 con teclado: melodías, a tiempo con metrónomo, grabación y las dos manos llegan a la meta', async ({ page }, info) => {
  test.skip(info.project.name !== 'celular', 'larga: alcanza con un tamaño')
  test.setTimeout(600_000)
  await conTecladoMidi(page)
  const casos: [number, Record<string, { cumplidaEn: string }>, string][] = [
    [15, {}, 'Mano derecha en posición de Do: 5 notas'],
    [18, {}, 'Cambios Do-Fa-Sol-Do sin mirar, a 60 bpm'],
    [21, {}, 'Repaso y grabación de 1 minuto para escucharte'],
    [24, {}, 'Izquierda con la fundamental, derecha con el acorde'],
  ]
  for (const [dia, lecciones, titulo] of casos) {
    await abrirDia(page, dia, lecciones)
    await expect(page.locator('.aviso-midi')).toHaveCount(0) // con el teclado conectado no hace falta el aviso
    await page.getByRole('button', { name: 'Empezar sesión 1' }).click()
    await expect(page.getByRole('heading', { name: titulo })).toBeVisible()
    await jugarConTeclado(page)
    await expect(page.locator('.veredicto h2'), titulo).toHaveText('Meta cumplida')
    if (dia === 18) await expect(page.locator('.veredicto')).toContainText('de desvío del pulso')
  }
})

test('canción propia: se escriben los acordes, se avisa lo que no se entiende y Si bemol se llama Si bemol', async ({ page }) => {
  await abrirDia(page, 26)
  await expect(page.locator('.aviso-midi')).toContainText('conectá el teclado')
  await page.getByRole('button', { name: 'Empezar sesión 1' }).click()
  await page.getByRole('button', { name: 'Empezar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Tu canción' })).toBeVisible()
  const acordes = page.getByLabel('Acordes, separados por espacios')
  await expect(acordes).toHaveValue('C G Am F')
  await acordes.fill('Dm Bb F C7')
  await page.getByRole('button', { name: 'Practicar con estos acordes' }).click()
  await expect(page.getByRole('alert')).toContainText('No entiendo "C7"')
  await acordes.fill('Dm Bb F C')
  await page.getByRole('button', { name: 'Practicar con estos acordes' }).click()
  await expect(page.locator('.pedido h1')).toHaveText('Dm')
  await expect(page.locator('.pedido .equivalente')).toContainText('después: B♭')
  await page.screenshot({ path: 'e2e/capturas/6-cancion.png' })
  await page.getByRole('button', { name: /^Empezar: 4 clics/ }).click()
  await expect(page.locator('.cuenta-texto')).toHaveText(/Preparate|[1-4]/)
})

async function sembrarRacha(page: Page, hoy: string, fechasMeta: string[]) {
  await page.goto(`./?hoy=${hoy}`)
  await page.evaluate(async (fechasMeta) => {
    const prog = { version: 1, ajustes: { tema: 'auto', silencio: true, nombres: 'auto' }, lecciones: {}, dias: {}, adelantos: {}, sesiones: {}, fechasMeta, items: {}, intentos: [], insignias: {}, puntos: 0 }
    await new Promise((res) => {
      const r = indexedDB.open('piano-trainer', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('estado')
      r.onsuccess = () => {
        const tx = r.result.transaction('estado', 'readwrite')
        tx.objectStore('estado').put(prog, 'progreso')
        tx.oncomplete = res
      }
    })
  }, fechasMeta)
  await page.reload()
}

test('racha en peligro: avisa cuánto falta y qué pasa si no practicás', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 11, 1, 0))
  await sembrarRacha(page, '2027-01-10', ['2027-01-08', '2027-01-09'])
  const tarjeta = page.getByRole('status', { name: 'Racha en peligro' })
  await expect(tarjeta).toContainText('Tu racha de 2 días está en peligro')
  await expect(tarjeta).toContainText('Quedan 3 h 0 min')
  await expect(tarjeta).toContainText('día de gracia')
  await expect(tarjeta).toHaveClass(/urgente/)

  // con la meta de hoy cumplida, no aparece
  await sembrarRacha(page, '2027-01-10', ['2027-01-09', '2027-01-10'])
  await expect(page.locator('.racha-chip')).toHaveText('2')
  await expect(page.locator('.racha-peligro')).toHaveCount(0)

  // gracia ya usada esta semana (martes 5): si no practica, vuelve a 0
  await sembrarRacha(page, '2027-01-07', ['2027-01-03', '2027-01-04', '2027-01-06'])
  await expect(page.locator('.racha-peligro')).toContainText('la racha vuelve a 0')
})

test('recordatorio diario: se activa con permiso, elige la hora y baja el evento de calendario', async ({ page, context }) => {
  await context.grantPermissions(['notifications'])
  await sembrarRacha(page, '2027-01-10', ['2027-01-09'])
  await page.getByRole('button', { name: 'Ajustes' }).click()
  const seccion = page.getByRole('region', { name: 'Recordatorio diario' })
  await seccion.getByRole('combobox').selectOption({ label: '21:30' })
  await seccion.getByRole('checkbox', { name: 'Avisarme si todavía no practiqué' }).check()
  await expect(seccion.locator('.estado-recordatorio')).toContainText('21:30')
  await expect(seccion.getByRole('button', { name: 'Probar aviso' })).toBeVisible()
  // lo que lee el service worker con la app cerrada
  const guardado = await page.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('piano-trainer')
        r.onsuccess = () => {
          const g = r.result.transaction('estado').objectStore('estado').get('recordatorio')
          g.onsuccess = () => res(g.result)
        }
      }),
  )
  expect(guardado).toMatchObject({ activo: true, hora: 21 * 60 + 30, fechasMeta: ['2027-01-09'] })

  const descarga = page.waitForEvent('download')
  await seccion.getByRole('button', { name: 'Agregar al calendario' }).click()
  const d = await descarga
  expect(d.suggestedFilename()).toBe('practicar-piano.ics')
  const texto = await (await import('node:fs/promises')).readFile(await d.path(), 'utf8')
  expect(texto).toContain('RRULE:FREQ=DAILY')
  expect(texto).toMatch(/DTSTART:\d{8}T213000/)

  // se conserva al volver a abrir
  await page.reload()
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await expect(seccion.getByRole('checkbox')).toBeChecked()
})

test('probar sonido: carga el piano y dice qué revisar, o avisa si está en Silencio', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByRole('button', { name: 'Probar sonido' }).click()
  await expect(page.locator('.estado-sonido')).toContainText('Tiene que haber sonado Do, Mi, Sol')
  await page.getByRole('button', { name: 'Silencio', exact: true }).click()
  await page.getByRole('button', { name: 'Probar sonido' }).click()
  await expect(page.locator('.estado-sonido')).toContainText('Está en Silencio')
})

test('reiniciar el ejercicio en curso: vuelve a la ronda 1 sin errores, en el mismo paso', async ({ page }) => {
  await page.goto('./?hoy=2026-12-03')
  await expect(page.getByRole('button', { name: 'Reiniciar ejercicio' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Empezar sesión 1' }).click()
  // en la explicación todavía no hay ejercicio que reiniciar
  await expect(page.getByRole('button', { name: 'Reiniciar ejercicio' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Empezar', exact: true }).click()

  const ronda = page.locator('.stat').nth(2).locator('b')
  await expect(ronda).toHaveText(/^1\//)
  // un error y un acierto
  await tocar(page, Number(await page.locator('.blanca').first().getAttribute('data-midi')))
  await expect(page.locator('.stat.mal b')).toHaveText('1')
  const pedido = await page.locator('.pedido h1').innerText()
  await tocar(page, (await correctas(page))[0])
  await expect(ronda).toHaveText(/^2\//)

  await page.getByRole('button', { name: 'Reiniciar ejercicio' }).click()
  await expect(ronda).toHaveText(/^1\//)
  await expect(page.locator('.stat').nth(1).locator('b')).toHaveText('0')
  await expect(page.locator('.stat.mal')).toHaveCount(0)
  await expect(page.locator('.pedido h1')).toHaveText(pedido)
  await expect(page.locator('.progreso-pasos i.hecho')).toHaveCount(0)
})

test('botones del teclado MIDI: se asignan tocándolos y manejan la app; con teclado, el de la pantalla queda chico', async ({ page }) => {
  await page.addInitScript(() => {
    const entrada = { name: 'MiniLab de prueba', state: 'connected', onmidimessage: null as null | ((e: { data: Uint8Array }) => void) }
    const acceso = { inputs: new Map([['1', entrada]]), outputs: new Map(), onstatechange: null }
    Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => acceso })
    localStorage.setItem('piano-midi', '1')
    ;(window as unknown as { crudo: (b: number[]) => void }).crudo = (b) => entrada.onmidimessage?.({ data: new Uint8Array(b) })
  })
  const crudo = (b: number[]) => page.evaluate((x) => (window as unknown as { crudo: (b: number[]) => void }).crudo(x), b)
  const ACEPTAR = [0xb0, 22, 127]
  const SOLTAR_ACEPTAR = [0xb0, 22, 0]
  const PAD_ATRAS = [0x99, 36, 100]
  const REINICIAR = [0xb0, 23, 127]

  await page.goto('./?hoy=2026-12-03')
  await page.getByRole('button', { name: 'Ajustes' }).click()
  const fila = (a: string) => page.locator(`.lista-controles li[data-accion="${a}"]`)
  for (const [nombre, accion, mensaje, texto] of [
    ['Aceptar', 'aceptar', ACEPTAR, 'Control 22, canal 1'],
    ['Atrás o salir', 'atras', PAD_ATRAS, 'Nota o pad 36, canal 10'],
    ['Reiniciar ejercicio', 'reiniciar', REINICIAR, 'Control 23, canal 1'],
    ['Moverse con una perilla', 'mover', [0xb0, 28, 65], 'Control 28, canal 1'],
  ] as const) {
    await page.getByRole('button', { name: `Asignar: ${nombre}` }).click()
    await expect(fila(accion).locator('.asignado')).toContainText('…')
    await crudo([...mensaje])
    await expect(fila(accion).locator('.asignado')).toHaveText(texto)
  }
  // un control sirve para una sola acción: el 23 pasa a Ayuda
  await page.getByRole('button', { name: 'Asignar: Ayuda' }).click()
  await crudo(REINICIAR)
  await expect(fila('reiniciar').locator('.asignado')).toHaveText('Sin asignar')
  await page.getByRole('button', { name: 'Asignar: Reiniciar ejercicio' }).click()
  await crudo([0xb0, 24, 127])

  // atrás (un pad) vuelve al inicio; aceptar empieza la sesión y, en la intro, el ejercicio
  await crudo(PAD_ATRAS)
  await expect(page.locator('.home')).toBeVisible()
  await crudo(ACEPTAR)
  await crudo(SOLTAR_ACEPTAR) // soltar no hace nada
  await expect(page.getByRole('heading', { name: 'Negras y Do' })).toBeVisible()
  await crudo(ACEPTAR)
  await expect(page.locator('.pedido h1')).toBeVisible()

  // teclado de la pantalla chico
  const alto = await page.locator('.teclado').evaluate((el) => el.getBoundingClientRect().height)
  expect(alto).toBeLessThan(140)

  // una tecla de música equivocada cuenta; reiniciar (otro botón) vuelve a 0
  const blanca = Number(await page.locator('.blanca').first().getAttribute('data-midi'))
  await crudo([0x90, blanca, 100])
  await expect(page.locator('.stat.mal b')).toHaveText('1')
  await crudo([0xb0, 24, 127])
  await expect(page.locator('.stat.mal')).toHaveCount(0)
  // el pad asignado no cuenta como nota
  await crudo([0x99, 36, 100])
  await expect(page.getByRole('heading', { name: '¿Salir de la sesión?' })).toBeVisible()
  await expect(page.locator('.stat.mal')).toHaveCount(0)
  await crudo(PAD_ATRAS)
  await expect(page.locator('.home')).toBeVisible()

  // la perilla marca otro botón y aceptar aprieta el marcado
  await crudo([0xb0, 28, 63])
  await expect(page.locator('.foco-midi')).toHaveCount(1)
  await crudo([0xb0, 28, 63])
  await crudo([0xb0, 28, 65])
  await crudo([0xb0, 28, 65])
  await expect(page.locator('.foco-midi')).toHaveText(/Empezar sesión 1/)
  await crudo([0xb0, 28, 63])
  const marcado = await page.locator('.foco-midi').textContent()
  expect(marcado).not.toMatch(/Empezar sesión 1/)
})

test('mis canciones: se carga un MIDI, se elige la pista y se saca de oído de a pedacitos', async ({ page }) => {
  const { odaMidi, ODA } = await import('../tests/escribirMidi')
  await abrirDia(page, 9, { L13: { cumplidaEn: '2026-12-08' } })
  await page.getByRole('button', { name: 'Mis canciones' }).click()
  await expect(page.getByRole('heading', { name: 'Mis canciones' })).toBeVisible()

  // un archivo que no es MIDI: se avisa
  await page.getByLabel('Archivo MIDI').setInputFiles({ name: 'nota.mid', mimeType: 'audio/midi', buffer: Buffer.from('hola') })
  await expect(page.getByRole('alert')).toContainText('No es un archivo MIDI')

  await page.getByLabel('Archivo MIDI').setInputFiles({ name: 'oda_a_la_alegria.mid', mimeType: 'audio/midi', buffer: Buffer.from(odaMidi()) })
  // la batería y una pista de un solo acorde no aparecen: no tienen melodía
  const pistas = page.getByRole('radiogroup', { name: 'Pistas del archivo' }).getByRole('radio')
  await expect(pistas).toHaveCount(1)
  await expect(pistas.first()).toBeChecked()
  await expect(page.getByText('Melodia (15 notas, de C4 a G4)')).toBeVisible()
  await expect(page.getByLabel('Nombre')).toHaveValue('oda a la alegria')
  await page.getByLabel('Nombre').fill('Oda')
  await page.getByRole('button', { name: 'Guardar canción' }).click()
  await expect(page.getByText('0 de 4 pedacitos')).toBeVisible()

  await page.getByRole('button', { name: 'Sacarla de oído' }).click()
  await expect(page.getByRole('heading', { name: 'Empieza en Mi (E)' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Escuchar otra vez' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ayuda' })).toHaveCount(0)
  // no se ve qué tocar: solo la primera tecla marcada
  await expect(page.locator('.tecla[data-midi="64"]')).toHaveAttribute('aria-label', /marcada/)
  await expect(page.locator('.tecla[aria-label*="marcada"]')).toHaveCount(1)

  // error: dice para dónde va, sin nombrar la nota
  const frases = [ODA.slice(0, 5), ODA.slice(5, 8), ODA.slice(8, 13), ODA.slice(13)]
  await tocar(page, 64)
  await tocar(page, 60)
  await expect(page.getByRole('status')).toContainText('Esa no: la que sigue es más aguda')
  for (const f of frases) {
    await expect(page.locator('.casillero')).toHaveCount(f.length)
    const desde = f === frases[0] ? 1 : 0
    for (const m of f.slice(desde)) await tocar(page, m)
  }
  await expect(page.getByRole('heading', { name: '¡Sacaste la canción entera!' })).toBeVisible()
  await expect(page.getByText('Con 1 error')).toBeVisible()
  await page.getByRole('button', { name: 'Volver' }).last().click()
  await expect(page.getByText('Sacada entera')).toBeVisible()

  // queda guardada en el dispositivo
  await page.reload()
  await page.getByRole('button', { name: 'Mis canciones' }).click()
  await expect(page.getByText('Oda', { exact: true })).toBeVisible()
  await expect(page.getByText('Sacada entera')).toBeVisible()

  // el acorde que suena: la de abajo marcada y se completa de oído
  await page.getByRole('button', { name: 'Practicar de oído' }).click()
  await expect(page.getByRole('heading', { name: '¿Qué acorde suena?' })).toBeVisible()
  await expect(page.locator('.tecla[aria-label*="marcada"]')).toHaveCount(1)
  for (let k = 0; k < 6; k++) {
    await expect(page.getByText(`${k + 1}/6`)).toBeVisible()
    for (let n = 0; n < 3; n++) {
      const [m] = await correctas(page)
      if (m === undefined) break
      await tocar(page, m)
    }
  }
  await expect(page.getByRole('heading', { name: '¡Listo!' })).toBeVisible()
  await expect(page.getByText('Sin errores.')).toBeVisible()
})

test('ahora a tocar: al terminar una lección se ofrece una práctica de oído', async ({ page }) => {
  await abrirDia(page, 9, { L13: { cumplidaEn: '2026-12-08' } })
  await page.getByRole('button', { name: /Empezar|Seguir/ }).first().click()
  await jugarHastaResumen(page)
  const tarjeta = page.getByRole('region', { name: 'Ahora a tocar' })
  await expect(tarjeta).toContainText('El acorde que suena')
  await tarjeta.getByRole('button', { name: 'Practicar de oído' }).click()
  await expect(page.getByRole('heading', { name: '¿Qué acorde suena?' })).toBeVisible()
  await page.getByRole('button', { name: 'Volver' }).click()
  await expect(page.getByRole('button', { name: 'Mis canciones' })).toBeVisible()
})

test('a tiempo con teclado: cuenta cuando se aprieta la tecla, aunque las manos no caigan exactas ni el aviso llegue enseguida', async ({ page }, info) => {
  test.skip(info.project.name !== 'celular', 'alcanza con un tamaño')
  await conTecladoMidi(page)
  await abrirDia(page, 18)
  await page.getByRole('button', { name: 'Empezar sesión 1' }).click()
  await page.getByRole('button', { name: 'Empezar', exact: true }).click()
  await page.getByRole('button', { name: /^Empezar: 4 clics/ }).click()
  for (let k = 0; k < 4; k++) {
    const caja = page.locator('.pedido[data-objetivo]')
    await expect(caja).toHaveCount(1)
    const d = await caja.evaluate((e) => ({ ...(e as HTMLElement).dataset }))
    const objetivo = Number(d.objetivo)
    // el acorde cae justo en el tiempo, nota por nota con 30 ms entre cada una; los eventos llegan 120 ms tarde
    await page.evaluate(
      ([notas, t]) => {
        const w = window as unknown as { midiConMomento: (n: number, t: number) => void }
        ;(notas as number[]).forEach((n, i) => setTimeout(() => w.midiConMomento(n, (t as number) + 30 * i), Math.max(0, (t as number) + 30 * i + 120 - performance.now())))
      },
      [notasDeAcorde(d), objetivo] as const,
    )
    await expect(page.getByRole('status')).toContainText('¡a tiempo!', { timeout: 8000 })
    await expect(page.locator('.pedido[data-objetivo]')).not.toHaveAttribute('data-objetivo', d.objetivo!, { timeout: 8000 }).catch(() => {})
  }
})

test('notas que caen: una canción propia se toca entera con el teclado, me espera, y queda el récord', async ({ page }) => {
  const { odaMidi, ODA } = await import('../tests/escribirMidi')
  await conTecladoMidi(page)
  await abrirDia(page, 3)
  await page.getByRole('button', { name: 'Mis canciones' }).click()
  await page.getByLabel('Archivo MIDI').setInputFiles({ name: 'oda.mid', mimeType: 'audio/midi', buffer: Buffer.from(odaMidi()) })
  await page.getByRole('button', { name: 'Guardar canción' }).click()
  await page.getByRole('button', { name: 'Tocarla con notas cayendo' }).click()
  await expect(page.getByRole('heading', { name: 'oda' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Me espera' })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('radio', { name: '100%' }).click()
  await page.getByRole('button', { name: 'Empezar' }).click()
  const lienzo = page.locator('.lienzo-cascada')
  // una equivocada corta la racha
  await expect(lienzo).toHaveAttribute('data-esperadas', '64', { timeout: 5000 })
  await midi(page, [61])
  await expect(page.getByRole('status').filter({ hasText: 'Esa no' })).toBeVisible()
  for (const [k, nota] of ODA.entries()) {
    await expect(lienzo, `nota ${k + 1}`).toHaveAttribute('data-esperadas', String(nota), { timeout: 5000 })
    await midi(page, [nota])
    // la misma nota dos veces seguidas: esperar a que la primera cuente
    if (ODA[k + 1] === nota) await expect(lienzo).not.toHaveAttribute('data-esperadas', String(nota), { timeout: 2000 }).catch(() => {})
  }
  await expect(page.getByRole('heading', { name: '¡Récord nuevo!' })).toBeVisible({ timeout: 10000 })
  await expect(page.getByText('100% de las notas')).toBeVisible()
  await page.getByRole('button', { name: 'Otra vez' }).click()
  await expect(page.getByText(/Tu récord así: \d+ puntos/)).toBeVisible()
})

test('ajustar el tiempo: mide la demora del equipo y la descuenta en los ejercicios con metrónomo', async ({ page }, info) => {
  test.skip(info.project.name !== 'celular', 'alcanza con un tamaño')
  await conTecladoMidi(page)
  await abrirDia(page, 18)
  await page.getByRole('button', { name: 'Empezar sesión 1' }).click()
  await page.getByRole('button', { name: 'Empezar', exact: true }).click()
  await page.getByRole('button', { name: /Ajustar el tiempo/ }).click()
  // un equipo que tarda 0,2 s: cada toque llega 200 ms después de su clic
  await page.evaluate(() => {
    const w = window as unknown as { midiConMomento: (n: number, t: number) => void }
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent === 'Empezar' && x.closest('.ajustar-tiempo'))!
    b.click()
    const desde = performance.now() + 600
    for (let n = 0; n < 12; n++) setTimeout(() => w.midiConMomento(60, desde + n * 800 + 200), desde + n * 800 + 230 - performance.now())
  })
  await expect(page.locator('.estado-ajuste')).toContainText('tu equipo tarda 0,2 s', { timeout: 15000 })
  // ahora un acorde que llega 0,2 s tarde cuenta a tiempo
  await page.getByRole('button', { name: /^Empezar: 4 clics/ }).click()
  const caja = page.locator('.pedido[data-objetivo]')
  await expect(caja).toHaveCount(1)
  const d = await caja.evaluate((e) => ({ ...(e as HTMLElement).dataset }))
  await page.evaluate(
    ([notas, t]) => {
      const w = window as unknown as { midiConMomento: (n: number, t: number) => void }
      ;(notas as number[]).forEach((n) => setTimeout(() => w.midiConMomento(n, (t as number) + 200), (t as number) + 230 - performance.now()))
    },
    [notasDeAcorde(d), Number(d.objetivo)] as const,
  )
  await expect(page.getByRole('status').filter({ hasText: '¡a tiempo!' })).toBeVisible({ timeout: 8000 })
})

test('versión: Ajustes dice cuál tenés y el inicio avisa cuando hay una nueva', async ({ page }) => {
  await page.goto('./?hoy=2027-01-10')
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await expect(page.getByText(/^Versión \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/)).toBeVisible()
  await expect(page.getByRole('region', { name: 'Ajustar el tiempo' }).or(page.getByRole('button', { name: /Ajustar el tiempo/ }))).toBeVisible()
  await page.getByRole('button', { name: 'Volver' }).click()
  await expect(page.getByRole('button', { name: /Hay una versión nueva/ })).toHaveCount(0)
  await page.evaluate(() => (window as unknown as { versionNueva: () => void }).versionNueva())
  await expect(page.getByRole('button', { name: /Hay una versión nueva/ })).toBeVisible()
})
