// THE GROUND FOLLOWS THE ROUTE. The mountains in assets/terrain were shaped around the route that comes with the game.
// When you change PLAN in track.js, this file notices it and moves the ground while loading: a ridge under the new wall, cuts under its gaps, no trees on the walkway.
// It is good enough to ride and to judge a new route at once. For a final version bake your own height map (near.pak: 2048 x 2048 heights, 2 m apart).
import * as K from './track.js'

const ORIGINAL = -241442610                                     // number of the route the mountains were made for
const NX = -2248, NZ = -2708, N = 2048, CELL = 2     // the near height map: first sample, samples per side, metres between two samples
const REACH = 110                                    // how far from the wall the ground is touched, metres

function number() {
  let h = 0
  const add = (v) => { h = Math.imul(h, 31) + Math.round(v * 10) | 0 }
  for (let s = 0; s < K.LEN; s += 10) { const p = K.at(s, 0); add(p.x); add(p.z); add(p.y) }
  for (const g of K.GAPS) { add(g.a); add(g.b) }
  return h
}

export const NUMBER = number(), MOVED = NUMBER !== ORIGINAL

const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
const bumps = (x, z) => Math.sin(x * .13 + 2 * Math.sin(z * .05)) * .9 + Math.sin(z * .19 + 1.7 * Math.sin(x * .07)) * .7 + Math.sin((x + z) * .43) * .25

// heights: metres, row by row. Every cell near the wall learns which place of the wall is closest, then slides towards a ridge of that height
export function raise(H) {
  const best = new Float32Array(N * N).fill(1e9), where = new Float32Array(N * N), r = Math.ceil(REACH / CELL)
  for (let s = 0; s < K.LEN; s += 2) {
    const p = K.at(s, 0), ci = Math.round((p.x - NX) / CELL), cj = Math.round((p.z - NZ) / CELL)
    for (let j = Math.max(0, cj - r); j <= Math.min(N - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(N - 1, ci + r); i++) {
      const dx = NX + i * CELL - p.x, dz = NZ + j * CELL - p.z, d = dx * dx + dz * dz, k = j * N + i
      if (d < best[k]) { best[k] = d; where[k] = s }
    }
  }
  for (let k = 0; k < H.length; k++) {
    const d = Math.sqrt(best[k])
    if (d > REACH) continue
    const s = where[k], x = NX + (k % N) * CELL, z = NZ + Math.floor(k / N) * CELL
    let y = K.axisY(s) - 5.6 - .72 * Math.max(0, d - 4) + bumps(x, z) * smooth(5, 16, d)
    for (const g of K.GAPS) y -= 13 * smooth(g.a - 1, g.a + 2.5, s) * (1 - smooth(g.b - 2.5, g.b + 1, s))      // a cut under every gap
    H[k] += (y - H[k]) * (1 - smooth(12, REACH, d))
  }
}

// distance to the wall in quarter metres, 512 x 512 cells of 8 m: tells the rocks to keep clear
export function distances(W) {
  const P = []
  for (let s = 0; s < K.LEN; s += 8) { const p = K.at(s, 0); P.push(p.x, p.z) }
  for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) {
    const x = NX + 8 * i + 4, z = NZ + 8 * j + 4
    let d = 1e12
    for (let q = 0; q < P.length; q += 2) d = Math.min(d, (P[q] - x) ** 2 + (P[q + 1] - z) ** 2)
    W[j * 512 + i] = Math.min(65535, Math.sqrt(d) * 4)
  }
}

const L = {}
export const onWall = (x, z) => { const l = K.locate(x, z, -1, L); return !!l && l.d < 6.5 }
