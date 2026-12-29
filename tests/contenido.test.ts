import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import Ajv from 'ajv'
import { describe, expect, it } from 'vitest'
import schema from '../src/content/schema/leccion.schema.json'
import plan from '../src/content/plan.json'
import pistas from '../src/content/pistas.json'
import { claseDe, notaAMidi, normalizarClase, nombreClase } from '../src/core/teoria'
import { Ejercicio, rngSemilla } from '../src/core/motor'
import type { Leccion } from '../src/core/tipos'

const dir = join(__dirname, '../src/content')
const archivos = readdirSync(dir).filter((d) => d.startsWith('dia-')).flatMap((d) =>
  readdirSync(join(dir, d)).map((f) => ({ ruta: `${d}/${f}`, carpeta: d, archivo: f, leccion: JSON.parse(readFileSync(join(dir, d, f), 'utf8')) as Leccion })),
)
const validar = new Ajv({ allErrors: true }).compile(schema)

describe('plan', () => {
  // 67 del plan original y 2 de inversiones más graduales (L20a y L20b)
  it('tiene 56 días y 69 lecciones únicas', () => {
    expect(plan.dias).toHaveLength(56)
    const ids = plan.dias.flatMap((d) => d.lecciones.map((l) => l.id))
    expect(ids).toHaveLength(69)
    expect(new Set(ids).size).toBe(69)
  })
  it('marca como repaso los múltiplos de 7', () => {
    for (const d of plan.dias) expect(d.repaso).toBe(d.dia % 7 === 0)
  })
  it('las pistas generales no nombran la nota que piden', () => {
    for (const [c, texto] of Object.entries(pistas)) {
      if (c === '*') continue
      expect(texto).not.toContain(nombreClase(c, 'solfeo'))
      expect(texto).not.toMatch(new RegExp(`\\b${c}\\b`))
    }
  })
})

describe.each(archivos)('lección $ruta', ({ carpeta, archivo, leccion }) => {
  it('cumple el esquema', () => {
    const ok = validar(leccion)
    expect(validar.errors ?? []).toEqual([])
    expect(ok).toBe(true)
  })
  it('está en la carpeta y el día que dice el plan', () => {
    expect(carpeta).toBe(`dia-${String(leccion.dia).padStart(2, '0')}`)
    expect(archivo).toBe(`leccion-${leccion.id.slice(1)}.json`)
    const dia = plan.dias.find((d) => d.dia === leccion.dia)!
    expect(dia.lecciones.map((l) => l.id)).toContain(leccion.id)
    expect(dia.fase).toBe(leccion.fase)
    expect(dia.lecciones.find((l) => l.id === leccion.id)!.titulo).toBe(leccion.titulo)
  })
  it('usa notas que existen', () => {
    for (const n of leccion.intro.ejemplo.notas.flatMap((x) => x.split('+'))) expect(() => notaAMidi(n)).not.toThrow()
    for (const p of leccion.pasos) {
      for (const o of p.objetivos) expect(normalizarClase(o)).not.toBeNull()
      for (const n of p.rango ?? []) expect(() => notaAMidi(n)).not.toThrow()
      const escritas = [...(p.pentagrama?.sol ?? []), ...(p.pentagrama?.fa ?? [])]
      for (const n of escritas) expect(() => notaAMidi(n)).not.toThrow()
      // en lectura, los objetivos son las notas escritas
      if (escritas.length) expect(new Set(p.objetivos)).toEqual(new Set(escritas.map((n) => claseDe(notaAMidi(n)))))
    }
  })
  it('termina con una mezcla y la meta apunta a un paso existente', () => {
    expect(leccion.pasos.at(-1)!.tipo).toBe('mezcla')
    expect(leccion.pasos.map((p) => p.id)).toContain(leccion.meta.paso)
    expect(new Set(leccion.pasos.map((p) => p.id)).size).toBe(leccion.pasos.length)
  })
  it('la lectura queda en el pentagrama: clave de sol de Do4 a La5, clave de fa de Mi2 a Do4', () => {
    for (const p of leccion.pasos) {
      for (const n of p.pentagrama?.sol ?? []) expect(notaAMidi(n)).toBeGreaterThanOrEqual(60), expect(notaAMidi(n)).toBeLessThanOrEqual(81)
      for (const n of p.pentagrama?.fa ?? []) expect(notaAMidi(n)).toBeGreaterThanOrEqual(40), expect(notaAMidi(n)).toBeLessThanOrEqual(60)
    }
  })
  it('las pistas del paso no nombran la nota pedida', () => {
    for (const p of leccion.pasos) {
      if (p.pentagrama || p.intervalos || p.textoObjetivo) continue
      for (const texto of Object.values(p.pistas ?? {})) for (const o of p.objetivos) expect(texto).not.toContain(nombreClase(o, 'solfeo'))
    }
  })
  it('de oído: los días 2 a 28 tienen un paso para sacar de oído, antes del ejercicio final', () => {
    const oido = leccion.pasos.find((p) => p.deOido)
    const ultima = plan.dias.find((d) => d.dia === leccion.dia)!.lecciones.at(-1)!.id === leccion.id
    expect(!!oido, `${leccion.id}`).toBe(leccion.dia >= 2 && ultima)
    if (oido) {
      expect(leccion.pasos.indexOf(oido)).toBe(leccion.pasos.length - 2)
      expect(leccion.meta.paso).not.toBe(oido.id)
    }
  })
  it('no es día de repaso con contenido nuevo', () => {
    if (leccion.dia % 7 === 0) expect(leccion.introduce).toEqual([])
  })
  it('cada paso se puede completar en vertical y en horizontal', () => {
    for (const blancas of [8, 15]) {
      for (const p of leccion.pasos) {
        if (p.grabar) continue
        const e = new Ejercicio(p, { rng: rngSemilla(5), blancas, aprendido: ['C', 'F'] })
        let t = 0
        if (p.pulso) e.empezarPulso(t)
        while (!e.terminado) {
          const r = e.rondaActual
          if (p.pulso) t = e.tiempoObjetivo! - 300 // cada acorde justo a tiempo
          if (r.oido) {
            e.elegir(r.oido.respuesta, (t += 1000))
            continue
          }
          if (r.acorde) {
            // la de abajo primero y las demás arriba de ella
            // con la fundamental abajo (conBajo), el acorde entero va arriba de ella
            const bajo = r.acorde.bajo ?? r.acorde.raiz
            const arriba = r.acorde.conBajo ? r.acorde.clases : r.acorde.clases.filter((c) => c !== bajo)
            const m0 = r.ventana.find((x) => claseDe(x) === bajo && arriba.every((c) => r.ventana.some((y) => y > x && claseDe(y) === c)))
            expect(m0, `${p.id}: el acorde no entra`).toBeDefined()
            expect(e.tocar(m0!, (t += 100)).tipo).not.toBe('error')
            for (const c of arriba) expect(e.tocar(r.ventana.find((y) => y > m0! && claseDe(y) === c)!, (t += 100)).tipo).not.toBe('error')
            continue
          }
          const m = r.exacta?.[0] ?? r.pendientes[0] ?? r.ventana.find((x) => r.aceptar.includes(claseDe(x)))
          expect(m).toBeDefined()
          e.tocar(m!, (t += 1000))
        }
        if (p.pulso) expect(e.resultado().errores, `${p.id}: a tiempo no debería tener errores`).toBe(0)
      }
    }
  })
  it('las melodías entran en el teclado vertical, con un dedo por nota', () => {
    for (const p of leccion.pasos) {
      for (const m of p.melodias ?? []) {
        const midis = m.notas.map(notaAMidi)
        expect(Math.max(...midis) - Math.min(...midis), `${p.id}: la melodía abarca más de una octava`).toBeLessThanOrEqual(12)
        if (m.dedos) expect(m.dedos.length).toBe(m.notas.length)
        if (m.tiemposMs) expect(m.tiemposMs.length).toBe(m.notas.length)
        expect(new Set(p.objetivos)).toEqual(new Set(p.melodias!.flatMap((x) => x.notas.map((n) => claseDe(notaAMidi(n))))))
      }
    }
  })
  it('lo de la fase 2 se toca con el teclado: pulso, bajo y melodías solo desde la fase 2', () => {
    // las melodías de oído se pueden tocar en la pantalla: van desde la fase 1
    for (const p of leccion.pasos) if (p.pulso || p.conBajo || (p.melodias && !p.deOido) || p.grabar || p.cancion) expect(leccion.fase).toBeGreaterThanOrEqual(2)
  })
})

// Enseñar antes de medir: nada se evalúa sin haberse mostrado y practicado antes.
describe('enseñar antes de medir', () => {
  const orden = plan.dias.flatMap((d) => d.lecciones.map((l) => l.id))
  const escritas = archivos.map((a) => a.leccion).sort((a, b) => orden.indexOf(a.id) - orden.indexOf(b.id))
  const clavesIntervalo = (p: Leccion['pasos'][number]) => (p.intervalos ?? []).map((i) => (i.semitonos !== undefined ? `s${i.semitonos}` : `g${i.grados}`))
  const notasEscritas = (p: Leccion['pasos'][number]) => [...(p.pentagrama?.sol ?? []).map((n) => `sol:${n}`), ...(p.pentagrama?.fa ?? []).map((n) => `fa:${n}`)]

  it('la meta solo pide intervalos ya practicados (incluida la dirección: arriba o abajo)', () => {
    const vistos = new Set<string>()
    for (const l of escritas) {
      const meta = l.pasos.find((p) => p.id === l.meta.paso)!
      const antes = new Set([...vistos, ...l.pasos.filter((p) => p !== meta).flatMap(clavesIntervalo)])
      const faltan = clavesIntervalo(meta).filter((k) => !antes.has(k))
      expect(faltan, `${l.id}: la meta pide intervalos que no se practicaron`).toEqual([])
      for (const p of l.pasos) for (const k of clavesIntervalo(p)) vistos.add(k)
    }
  })
  it('cada intervalo nuevo aparece primero en un paso guiado', () => {
    const vistos = new Set<string>()
    for (const l of escritas) {
      for (const p of l.pasos) {
        const nuevos = clavesIntervalo(p).filter((k) => !vistos.has(k))
        if (nuevos.length) expect(p.mostrarNombre, `${l.id}/${p.id}: ${nuevos.join(', ')} sin guía`).toBe(true)
        for (const k of nuevos) vistos.add(k)
      }
    }
  })
  it('cada nota escrita en el pentagrama aparece primero en un paso guiado', () => {
    const vistas = new Set<string>()
    for (const l of escritas) {
      for (const p of l.pasos) {
        const nuevas = notasEscritas(p).filter((n) => !vistas.has(n))
        if (nuevas.length) expect(p.mostrarNombre, `${l.id}/${p.id}: ${nuevas.join(', ')} sin guía`).toBe(true)
        for (const n of nuevas) vistas.add(n)
      }
    }
  })
  const clavesNuevas = (p: Leccion['pasos'][number]) => [
    ...(p.acordes ?? []).map((a) => `acorde:${a.grado ? 'grado' : a.calidad}:${a.inversion ?? 0}`),
    ...(p.escalas ? ['escala:mayor'] : []),
    ...(p.oido?.opciones ?? []).map((o) => `oido:${o.nombre}`),
    ...(p.deOido ? [] : (p.melodias ?? [])).map((m) => `mano:${notaAMidi(m.notas[0]) >= 60 ? 'derecha' : 'izquierda'}`),
    ...(p.conBajo ? ['dos-manos'] : []),
    ...(p.pulso ? [`pulso:${p.pulso.tiempos < 1 ? "corcheas" : "negras"}`] : []),
  ]
  it('cada tipo de acorde, inversión, escala y sonido de oído aparece primero en un paso guiado', () => {
    const vistos = new Set<string>()
    for (const l of escritas) {
      for (const p of l.pasos) {
        const nuevos = clavesNuevas(p).filter((k) => !vistos.has(k))
        if (nuevos.length) expect(p.mostrarNombre, `${l.id}/${p.id}: ${nuevos.join(', ')} sin guía`).toBe(true)
        for (const k of nuevos) vistos.add(k)
      }
    }
  })
  it('las notas y los nombres en bemol se muestran en el teclado antes de pedirlos sin ayuda', () => {
    const vistas = new Set<string>()
    let bemoles = false
    for (const l of escritas) {
      for (const p of l.pasos) {
        if (p.intervalos || p.pentagrama || p.textoObjetivo || p.acordes || p.escalas || p.oido || p.melodias || p.grabar) continue
        const nuevas = p.objetivos.filter((o) => !vistas.has(o))
        const pideBemol = p.alteraciones === 'bemoles' || p.alteraciones === 'ambos'
        // L01 y L02 enseñan Do y Fa por los grupos de negras; desde ahí, toda nota nueva va primero con guía
        if (l.id !== 'L01' && l.id !== 'L02' && (nuevas.length || (pideBemol && !bemoles))) expect(p.mostrarNombre, `${l.id}/${p.id} sin guía`).toBe(true)
        for (const o of p.objetivos) vistas.add(o)
        if (pideBemol) bemoles = true
      }
    }
  })
})
