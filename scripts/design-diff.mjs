// step115b: npm run design:diff [screen ...]
// For each screen: screenshot design-reference/<screen>.html and the real app at /__design/<screen> (1440 wide, fixture data
// via the fake client, `vite --mode design`, browser clock pinned to Wed 9 Dec 2026), write side-by-side + diff PNGs to
// design-diff/ and print a mismatch percentage. Screens that are overlays (menus, dialogs) are compared region by region.
// Needs Microsoft Edge or Chrome installed (Playwright drives the system browser: no browser download).
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { SCREENS } from '../src/dev/design/screens.js'
import { ACTIONS, REGIONS } from '../src/dev/design/actions.js'

const PORT = 5199
const OUT = path.resolve('design-diff')
const wanted = process.argv.slice(2)
const names = wanted.length ? wanted : Object.keys(SCREENS)
fs.mkdirSync(OUT, { recursive: true })

async function up(url) { try { return (await fetch(url)).ok } catch { return false } }
let server = null
if (!(await up(`http://localhost:${PORT}/`))) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--mode', 'design', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' })
  for (let i = 0; i < 60 && !(await up(`http://localhost:${PORT}/`)); i++) await new Promise((r) => setTimeout(r, 500))
}

let browser
try { browser = await chromium.launch({ channel: 'msedge' }) } catch { browser = await chromium.launch({ channel: 'chrome' }) }
const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 })
const TODAY = new Date('2026-12-09T09:00:00')

async function compare(designPng, appPng) {
  const c = await ctx.newPage()
  const res = await c.evaluate(async ([x, y]) => {
    const load = (b64) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = 'data:image/png;base64,' + b64 })
    const [ia, ib] = [await load(x), await load(y)]
    const W = Math.max(ia.width, ib.width), H = Math.max(ia.height, ib.height)
    const mk = (img) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0); return g.getImageData(0, 0, W, H) }
    const A = mk(ia), B = mk(ib)
    const out = document.createElement('canvas'); out.width = W; out.height = H
    const og = out.getContext('2d'); const od = og.createImageData(W, H)
    let bad = 0
    for (let i = 0; i < A.data.length; i += 4) {
      const dlt = Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2])
      if (dlt > 40) { bad++; od.data[i] = 220; od.data[i + 1] = 30; od.data[i + 2] = 60; od.data[i + 3] = 255 }
      else { const g = 255 - Math.min(90, (255 - A.data[i]) * 0.35); od.data[i] = od.data[i + 1] = od.data[i + 2] = g; od.data[i + 3] = 255 }
    }
    og.putImageData(od, 0, 0)
    const sbs = document.createElement('canvas'); sbs.width = W * 2 + 20; sbs.height = H
    const sg = sbs.getContext('2d'); sg.fillStyle = '#888'; sg.fillRect(0, 0, sbs.width, H)
    sg.drawImage(ia, 0, 0); sg.drawImage(ib, W + 20, 0)
    return { pct: (bad / (W * H)) * 100, diff: out.toDataURL('image/png').split(',')[1], sbs: sbs.toDataURL('image/png').split(',')[1], dh: ia.height, ah: ib.height }
  }, [designPng.toString('base64'), appPng.toString('base64')])
  await c.close()
  return res
}

async function openApp(name, height, width = 1440) {
  const a = await ctx.newPage()
  await a.clock.setFixedTime(TODAY)
  await a.setViewportSize({ width, height })
  await a.goto(`http://localhost:${PORT}/__design/${name}${SCREENS[name]?.guest ? '?guest' : ''}`, { waitUntil: 'networkidle' })
  await a.evaluate(() => document.fonts.ready)
  return a
}

const rows = []
for (const name of names) {
  const file = path.resolve('design-reference', `${name}.html`)
  if (!fs.existsSync(file)) { console.log(`skip ${name}: no design file`); continue }
  const d = await ctx.newPage()
  await d.setViewportSize({ width: 1440, height: 960 })
  await d.goto(pathToFileURL(file).href)
  await d.evaluate(() => document.fonts.ready)
  const h = Math.max(960, await d.evaluate(() => document.documentElement.scrollHeight))
  const jobs = []   // { label, designPng, appPng, note }
  let note = ''
  try {
    if (REGIONS[name]) {
      for (const r of REGIONS[name]) {
        const designPng = await r.design(d).screenshot()
        const a = await openApp(name, h + (r.extraH || 0), r.width || 1440)
        const appPng = await (await r.app(a)).screenshot()
        await a.close()
        jobs.push({ label: `${name} / ${r.label}`, file: `${name}.${r.label.replace(/\W+/g, '-')}`, designPng, appPng })
      }
    } else if (name === 'states') {
      const designPng = await d.screenshot({ fullPage: true })
      const a = await ctx.newPage(); await a.setViewportSize({ width: 1440, height: h })
      await a.goto(`http://localhost:${PORT}/__design-states`, { waitUntil: 'networkidle' }); await a.evaluate(() => document.fonts.ready)
      jobs.push({ label: name, file: name, designPng, appPng: await a.screenshot({ fullPage: true }) }); await a.close()
    } else {
      const designPng = await d.screenshot({ fullPage: true })
      const a = await openApp(name, h)
      if (ACTIONS[name]) await ACTIONS[name](a)
      await a.waitForTimeout(400)
      jobs.push({ label: name, file: name, designPng, appPng: await a.screenshot({ fullPage: true }) })
      await a.close()
    }
  } catch (e) { note = 'app did not render: ' + String(e.message).split('\n')[0]; rows.push({ screen: name, 'mismatch %': '-', note }) }
  await d.close()
  for (const j of jobs) {
    const res = await compare(j.designPng, j.appPng)
    fs.writeFileSync(path.join(OUT, `${j.file}.side-by-side.png`), Buffer.from(res.sbs, 'base64'))
    fs.writeFileSync(path.join(OUT, `${j.file}.diff.png`), Buffer.from(res.diff, 'base64'))
    rows.push({ screen: j.label, 'mismatch %': res.pct.toFixed(2), 'design h': res.dh, 'app h': res.ah, note })
  }
}
console.table(rows)
console.log('Images: ' + OUT)
await browser.close()
if (server) server.kill()
