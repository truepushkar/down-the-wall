// Plays the real game in a hidden Chrome with the autopilot, takes pictures and counts errors.
//   npm install playwright        (once)
//   node tests/browser.mjs        pictures go to tests/shots
// It never locks the mouse pointer: a locked pointer in a hidden browser can take the real mouse of your computer.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { serve } from '../start.mjs'

const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, 'shots')
const places = (process.argv[2] || '60,330,700,900,1200,1560').split(',').map(Number)      // metres along the wall
fs.mkdirSync(out, { recursive: true })
const server = await serve(0), port = server.address().port
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('response', (r) => { if (r.status() >= 400 && !/\.avif$/.test(r.url())) errors.push(`${r.status()} ${r.url()}`) })
// bot = autopilot, man = the page stands still until the test moves it on by 1/60 s, so every run is the same
await page.goto(`http://localhost:${port}/?bot=1&man=1`)
await page.waitForFunction('window.READY', null, { timeout: 120000 })
await page.evaluate('G.play()')
let last = {}
for (const s of [...places, 1e9]) {
  for (;;) {
    last = await page.evaluate((s) => { let n = 0; while (n++ < 120 && G.r.s < s && G.st.mode === 'play') G.step(1 / 60); return { s: G.r.s, done: G.ride.done, time: G.ride.time, falls: G.ride.falls, mode: G.st.mode } }, s)
    if (last.s >= s || last.mode === 'end') break
  }
  // only the picture of the game, without the menu that lies over it
  if (s < 1e9) fs.writeFileSync(path.join(out, `${s}.jpg`), Buffer.from((await page.evaluate("document.querySelector('canvas').toDataURL('image/jpeg', .93)")).split(',')[1], 'base64'))
}
console.log(last.done ? `finish in ${last.time.toFixed(1)} s, ${last.falls} falls` : `stopped at ${Math.round(last.s)} m`, `| errors: ${errors.length}`)
for (const e of new Set(errors)) console.log('  ' + e.slice(0, 300))
await browser.close()
server.close()
process.exitCode = last.done && !errors.length ? 0 : 1
