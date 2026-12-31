// autopilot for tests: steers, brakes and jumps like a good player. pilot(R, dt, {leap, skill})
import * as K from './track.js'
const cl = (x,a,b) => Math.min(b, Math.max(a, x)), wr = a => {
  a = (a+Math.PI)%(2*Math.PI);
  return a < 0 ? a+Math.PI : a-Math.PI
}
const OB = [...K.OBST].sort((a,b) => a.s-b.s)
export function pilot(R,dt,o={}) {
  const r = R.r, i = R.inp, leap = o.leap ?? 1;
  if (r.crash || R.done) {
    i.steer = i.jump = 0;
    return
  }
  let tt = 0;
  for (const q of OB)
    if (q.s > r.s-.7 && q.s < r.s+r.v*1.1+5) {
      tt = q.t > 0 ? q.t-q.r-.85 : q.t+q.r+.85;
      break
    }
  const g2 = K.GAPS[1];
  if (r.s > g2.a-34 && r.s < g2.a) tt = -.75;
  const a = K.LEAP, inL = leap && r.s > K.zone('runup').a+6 && r.s < a.s0+24
  const e = inL ? wr(Math.atan2(a.x+Math.sin(a.h)*120-r.x, -(a.z-Math.cos(a.h)*120-r.z))-r.h) : wr(K.head(Math.min(K.LEN-1, r.s+1.5+r.v*.12))-r.h)+Math.atan((tt-r.t)/Math.max(4, r.v*.45));
  i.steer = r.air && r.airT < .3 ? 0 : cl(e*4.5, -1, 1)
  let vm = 40;
  if (!inL)
    for (let q = 0;q < r.v*2.4+4;q += 2) {
      const c = Math.abs(K.curv(Math.min(r.s+q, K.LEN-1))), v = Math.sqrt((leap ? 8 : 5)/Math.max(c, 1e-4)+12*q);
      if (v < vm) vm = v
    }
  i.brake = r.v > vm ? 1 : 0;
  i.pedal = !i.brake && r.v < 13 ? 1 : 0;
  let j = 0;
  for (const g of K.GAPS)
    if (r.s > g.a-14 && r.s < g.a-.3) j = 1;
  if (inL && r.s > K.zone('runup').a+10 && r.s < a.s0+10.1) j = 1;
  i.jump = j;
  if (o.tricks && r.air && r.airT > .5 && r.hgt > 3) {i.whip = 1} else i.whip = 0
}
