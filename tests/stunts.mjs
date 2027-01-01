// Stunt Run and Endless without a picture:  node tests/stunts.mjs
// Rules of points, landings, boost and lives; every ramp at five speeds; many layouts; whole runs with the autopilot.
import assert from 'node:assert/strict'
import * as K from '../site/js/track.js'
import {Ride, TS} from '../site/js/ride.js'
import {Stunts, STUNT_MEDALS, tricks} from '../site/js/stunts.js'
import {layout, RAMPS, flight, spans, quiet} from '../site/js/course.js'
import {stuntPilot} from '../site/js/pilot.js'
K.setTerrain(() => -999)
const dt = 1 / 60, part = process.argv[2]

// one jump on a flat-ish straight: keys(t, R) sets the inputs
function jump(keys, { v = 17, s = 113, hold = 0 } = {}) {
  const ev = [], R = new Ride({ event: (n, f, d) => { ev.push([n, d]); S?.event(n, f, d) } }), got = []
  let S = null
  R.setMode('stunt', { ramps: [RAMPS.find(q => q.s === 122 && q.kind === 'big')], obst: [] })
  R.start(); R.reset(s, v); R.grace = 0
  S = new Stunts(R, { emit: (n, d) => got.push([n, d]) })
  for (let k = 0; k < 400; k++) {
    const r = R.r, i = R.inp
    for (const n in i) i[n] = 0
    if (!r.air) { i.steer = Math.max(-1, Math.min(1, (K.head(r.s + 2) - r.h - r.t / 5) * 4)); i.jump = r.s < 128 ? 1 : 0; i.nose = hold } else keys(r.airT, R, i)
    R.update(dt); S.update(dt)
    if (R.falls || ev.some(e => e[0] === 'land' && e[1].t > .5)) break
  }
  const land = ev.filter(e => e[0] === 'land').pop()?.[1]
  return { R, S, got, land, J: land?.J, crash: R.falls }
}
if (!part || part === 'rules') {
  const turn = 2 * Math.PI, until = (k, a) => Math.abs(k) < a
  let q = jump((t, R, i) => { if (until(R.r.flip, turn - 1.3)) i.nose = 1 })
  assert(!q.crash && q.J.flips === 1 && q.J.grade !== 'sketchy', 'backflip ' + JSON.stringify([q.crash, q.J]))
  q = jump((t, R, i) => { if (until(R.r.flip, turn - 1.3)) i.nose = -1 })
  assert(!q.crash && q.J.flips === -1, 'frontflip')
  for (const d of [-1, 1]) {
    q = jump((t, R, i) => { if (until(R.r.spin, turn - 1.3)) i.steer = d; else i.nohand = R.tg > .5 ? 1 : 0 })
    assert(!q.crash && q.J.spins === d && q.J.grabs.nohand > .1, 'spin with a grab ' + JSON.stringify([q.crash, q.J]))
    assert(q.S.done.has('spin'), 'goal: spin with a grab')
  }
  for (const g of ['whip', 'nohand', 'superman', 'table', 'cancan']) {
    q = jump((t, R, i) => { i[g] = R.tg > .5 ? 1 : 0 })
    assert(!q.crash && q.J.grabs[g] > .3 && q.S.sum > 100, g)
  }
  for (const [a,b,id] of [
    ['whip','nohand','bars'], ['whip','cancan','tails'], ['superman','cancan','nacnac'],
    ['superman','nohand','heel'], ['table','nohand','cliff']
  ]) {
    q = jump((t,R,i)=>{if(t<.52)i[a]=i[b]=1})
    assert(!q.crash && (q.J[id]===1 || q.J.grabs[id]>.12),id+' '+JSON.stringify(q.J))
  }
  q = jump((t, R, i) => { i.nose = 1 })
  const held = q.crash
  q = jump((t, R, i) => { i.nose = t > .9 ? 1 : 0 })
  assert(held || q.crash, 'keeping the key down into the ground must be able to end in a fall')
  q = jump(() => {})
  assert(!q.crash && !q.J.flips && !q.J.spins, 'a plain jump')
  q = jump((t, R, i) => { i.nose = t > .2 && t < .28 ? 1 : 0 })
  assert(!q.crash && q.J.flips === 0, 'a short tap comes back level')
  // pedalling (W) is held through the take-off, then changed for S in one step: only S may turn him
  q = jump((t, R, i) => { i.nose = t < .3 ? -1 : until(R.r.flip, turn - 1.3) ? 1 : 0; if (t < .3) assert(until(R.r.flip, .01), 'pedalling must not flip') }, { hold: -1 })
  assert(!q.crash && q.J.flips === 1, 'W then S')
  // points
  const one = { flips: 1, spins: 0, grabs: {} }
  assert.equal(tricks(one)[0][0], 'Backflip'); assert.equal(tricks({ ...one, flips: -2 })[0][0], 'Double Frontflip')
  const R = { r: { x: 0, y: 0, z: 0, s: 100, v: 5 }, obs: [], run: 1, time: 1, fuel: 0 }, out = [], S = new Stunts(R, { emit: (n, d) => out.push([n, d]) })
  const land = (J, grade = 'clean') => S.event('land', .3, { t: 1.2, d: 20, J: { hoops: 0, grade, spins: 0, flips: 0, grabs: {}, ...J } })
  land({ flips: 1 }); const a = S.sum; land({ flips: 1 }); const b = S.sum - a
  assert(b < a, 'a repeated trick is worth less'); assert.equal(S.mult, 2)
  for (let t = 0; t < 3; t += dt) S.update(dt)
  assert.equal(S.score, Math.round((a + b) * 2 / 10) * 10); assert.equal(out.at(-1)[0], 'bank')
  S.start('stunt'); land({ spins: 1 }, 'perfect'); const pf = S.sum; S.start('stunt'); land({ spins: 1 }, 'sketchy'); assert(pf > S.sum * 2)
  S.event('crash', 1, 'wall'); assert.equal(S.sum, 0); assert.equal(S.score, 0)
  S.start('endless')
  S.update(120)
  assert.equal(S.lives,3)
  assert(!('clock' in S))
  S.event('crash')
  assert.equal(S.lives,2)
  const life={kind:'life',s:100,x:0,y:.75,z:0,h:0,r:1}
  S.update(dt,[life])
  assert.equal(S.lives,3)
  S.event('crash')
  S.update(dt,[life])
  assert.equal(S.lives,2)
  S.event('crash')
  assert(!S.over)
  S.event('crash')
  assert(S.over)
  assert.deepEqual(tricks({bars:1,tails:1,grabs:{nacnac:.3,cliff:.4,heel:.4}}).map(t=>t[0]),['Nac-nac','Cliffhanger','Heel-clicker','Barspin','Tailwhip'])
  // boost
  const B = new Ride(); B.setMode('stunt', { ramps: [], obst: [] }); B.start(); B.reset(612, 12); B.fuel = 1
  const N = new Ride(); N.setMode('stunt', { ramps: [], obst: [] }); N.start(); N.reset(612, 12)
  for (let k = 0; k < 90; k++) { B.inp.boost = N.inp.boost = 1; B.update(dt); N.update(dt) }
  assert(B.r.v > N.r.v + 3 && B.fuel < .6, 'boost'); console.log('rules: ok')
}
if (!part || part === 'ramps') {
  let bad = 0
  for (const q of RAMPS) for (const [m, p] of [[.6, 0], [.75, 1], [1, 0], [1, 1], [1.3, 1]]) {
    const P = flight(q, q.v * m, p)
    if (P.crash || !P.length) { bad++; console.log('ramp', q.s, q.kind, q.t, 'speed x' + m, P.crash ? 'falls at ' + Math.round(P.at(-1)?.s) : 'no flight') }
  }
  console.log(`ramps: ${RAMPS.length} x 5 rides, ${bad} bad`); assert.equal(bad, 0)
  let n = 0
  for (let seed = 1; seed <= 25; seed++) for (let lap = 1; lap <= 8; lap++) {
    const c = layout(seed, lap); n++
    assert.deepEqual(JSON.stringify(layout(seed, lap)), JSON.stringify(c))
    assert(c.ramps.length >= 10, `only ${c.ramps.length} ramps`)
    c.ramps.forEach((q, i) => { if (i) assert(q.s >= spans(c.ramps[i - 1])[1], 'ramps too close') })
    for (const o of c.obst) {
      assert((o.kind === 'pots' || !quiet(o.s)) && !c.ramps.some(q => o.s > spans(q)[0] && o.s < spans(q)[1]), 'obstacle in a landing')
      const L = K.half(o.s, -1) + o.t - o.r, R = K.half(o.s, 1) - o.t - o.r
      if (o.kind === 'block') assert(Math.max(L, R) > 1.5, 'no way past')
    }
  }
  const mean = lap => { let b = 0; for (let s = 1; s <= 20; s++) b += layout(s, lap).obst.filter(o => o.kind === 'block').length / 20; return b }
  const m = [1, 3, 6].map(mean); assert(m[0] < m[1] && m[1] < m[2], 'more barrels on later laps ' + m)
  console.log(`layouts: ${n} ok, barrels on lap 1/3/6: ${m.map(x => x.toFixed(1)).join(' / ')}`)
}
export function run(mode, seed, skill, limit = 900) {
  const R = new Ride({ event: (n, f, d) => { if (n === 'crash') falls.push(Math.round(R.r.s) + ' ' + d); S.event(n, f, d) } }), falls = [], out = {}
  let c, lap = 0, t = 0, air = 0
  const S = new Stunts(R, { emit: (n, d) => { out[n] = (out[n] || 0) + 1; if (n === 'over') over = 1 } })
  let over = 0
  c = layout(seed, lap = 1, mode); R.setMode(mode, c); R.start(); S.start(mode)
  while (!R.done && !over && t < limit) { stuntPilot(R, dt, { skill }); R.update(dt); S.update(dt, c.items); t += dt; if (R.r.air) air += dt }
  return { mode, seed, skill, time: +t.toFixed(0), air: +air.toFixed(0), score: S.score, best: S.best, laps: S.laps, falls, out, done: R.done, over }
}
if (!part || part === 'runs') {
  const show = r => console.log(r.mode, 'seed', r.seed, 'skill', r.skill, `${r.time} s, air ${r.air} s, ${r.score} points, best combo ${r.best}, ${r.laps} laps, falls: ${r.falls.join(', ') || 'none'}`, JSON.stringify(r.out))
  const st = [0, 1, 2].map(k => run('stunt', 1, k)); st.forEach(show)
  assert(st.every(r => r.done && r.falls.length <= 3)); assert(st[2].air >= 25); assert(st[2].score > st[1].score && st[1].score > st[0].score)
  console.log('medals', STUNT_MEDALS)
  const pro = layout(1,1,'pro')
  assert(pro.ramps.filter(q=>q.kind=='big').length>layout(1,1,'stunt').ramps.filter(q=>q.kind=='big').length)
}
