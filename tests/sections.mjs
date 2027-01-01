// Makes and rides many sections of the endless wall, without a picture:  node tests/sections.mjs [how many]
import fs from 'node:fs'
import * as K from '../site/js/track.js'
import { maps } from '../site/js/pak.js'
import { section, crosses, MID } from '../site/js/sections.js'

K.setTerrain(() => -999)
const open = async f => { const b = fs.readFileSync(new URL('../site/assets/terrain/' + f, import.meta.url)); return maps(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
const [near] = await open('near.pak'), [, , , wall] = await open('field.pak'), n = 512, h = new Float32Array(n * n), d = new Float32Array(n * n)
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { h[j * n + i] = near[j * 4 * 2048 + i * 4] * .03 - 100; d[j * n + i] = wall[j * n + i] * .25 }
export const F = { h, d, n, cell: 8, x0: -2248, z0: -2708, lake: K.LAKE }

const many = +process.argv[2] || 500, runs = Math.ceil(many / 25), all = []
const features = new Set()
let bad = 0, worst = 0
const t0 = performance.now()
for (let seed = 1; seed <= runs; seed++) for (let i = 1; i <= 25 && all.length < many; i++) {
  const t = performance.now(), q = section(seed, i, F), ms = performance.now() - t
  worst = Math.max(worst, ms)
  if (!q) { bad++; console.log(`seed ${seed} section ${i}: nothing found`); continue }
  const r = q.route, a = r.BOUNDS
  for(const ramp of r.RAMPS) features.add(ramp.kind)
  if (r.BERMS.length) features.add('berm')
  if (r.GAPS.length) features.add('gap')
  if (r.opt.spawns.some(s=>r.RAMPS.some(o=>s>=o.s && s<=o.s+o.l))) bad++
  if (crosses(r, 40)) { bad++; console.log('crosses itself', seed, i) }
  if (a[0] < -2248 + 290 || a[1] < -2708 + 290 || a[2] > 1848 - 290 || a[3] > 1388 - 290) { bad++; console.log('leaves the map', seed, i, a) }
  if (r.axisY(r.LEN - MID) < K.LAKE + 10) { bad++; console.log('in the lake', seed, i) }
  all.push({ n: i, ms, len: r.LEN, s: q.seconds, tries: q.tries, rms: q.rms, gaps: r.GAPS.length, far: Math.max(0, ...r.GAPS.map(g => g.b - g.a)) })
}
const one = section(3, 7, F), two = section(3, 7, F)
if (JSON.stringify([one.plan, one.opt]) !== JSON.stringify([two.plan, two.opt])) { bad++; console.log('not the same twice') }
const avg = (l, k) => l.reduce((a, b) => a + b[k], 0) / l.length
for (const [a, b] of [[1, 3], [4, 8], [9, 15], [16, 25]]) {
  const l = all.filter(q => q.n >= a && q.n <= b)
  if (l.length) console.log(`sections ${a}-${b}: ${avg(l, 'len').toFixed(0)} m, ${avg(l, 's').toFixed(0)} s, ${avg(l, 'gaps').toFixed(1)} gaps, longest ${Math.max(...l.map(q => q.far)).toFixed(1)} m, ground moved ${avg(l, 'rms').toFixed(1)} m, ${avg(l, 'tries').toFixed(1)} tries, ${avg(l, 'ms').toFixed(0)} ms`)
}
console.log(`${all.length} sections, ${bad} bad, slowest ${worst.toFixed(0)} ms, ${((performance.now() - t0) / 1000).toFixed(1)} s`)
if (many>=500) for(const name of ['berm','gap','whoops','step-up','step-down','hip','tabletop','beam','double','triple'])
  if(!features.has(name)) {bad++; console.error('Never generated',name)}
process.exitCode = bad ? 1 : 0
