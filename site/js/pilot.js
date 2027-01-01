// autopilot for tests: steers, brakes and jumps like a good player. pilot(R, dt, {leap, skill})
import * as K from './track.js'
const cl = (x,a,b) => Math.min(b, Math.max(a, x)), wr = a => {
  a = (a+Math.PI)%(2*Math.PI);
  return a < 0 ? a+Math.PI : a-Math.PI
}
let last = null, OB = []
export function pilot(R,dt,o={}) {
  const r = R.r, i = R.inp, leap = o.leap ?? 1;
  if (r.crash || R.done) {
    i.steer = i.jump = 0;
    return
  }
  let tt = 0;
  for (const q of R.obs === last ? OB : OB = [...(last = R.obs)].sort((a,b) => a.s-b.s))
    if (q.s > r.s-.7 && q.s < r.s+r.v*1.1+5) {
      tt = q.t > 0 ? q.t-q.r-.85 : q.t+q.r+.85;
      break
    }
  const g2 = K.GAPS[1];
  if (K.LEAP && r.s > g2.a-34 && r.s < g2.a) tt = -.75;
  const a = K.LEAP, inL = a && leap && r.s > K.zone('runup').a+6 && r.s < a.s0+24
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

// the same for Stunt Run and Endless: takes the ramps and fills every jump with tricks. skill 0 = rides only, 1 = a turn or a grab, 2 = both
const PLAN = [['flip','nohand'],['spin','whip'],['front','cancan'],['flip','superman'],['spin','table'],['front','whip'],['flip','cancan'],['spin','nohand']]
export function stuntPilot(R,dt,o={}) {
  const r = R.r, i = R.inp, skill = o.skill ?? 2;
  pilot(R, dt, {leap:0});
  i.nose = i.whip = i.nohand = i.superman = i.table = i.cancan = i.boost = i.wheel = 0;
  if (r.crash || R.done) return;
  if (!r.air) {
    const extra = R.ramps.filter(q => q.kind), q = extra.find(q => q.s+q.l > r.s && q.s < r.s+Math.max(14, r.v*1.2)), cv = Math.abs(K.curv(Math.min(r.s+r.v, K.LEN-1)));
    R.pz = null;
    if (q) {
      const a = K.head(Math.min(K.LEN-1, r.s+1.5))-r.h;
      i.steer = cl((wr(a)+Math.atan((q.t-r.t)/Math.max(3, r.v*.35)))*4.5, -1, 1);
      i.jump = skill && r.s > q.s-r.v*.35 && r.s < q.s+q.l-.5 ? 1 : 0;
      if (i.jump) i.brake = 0
    } else if (skill > 1 && R.fuel > .5 && cv < .012 && r.v < 19) i.boost = 1;
    if (!q && skill > 1) i.wheel = 1;
    return
  }
  i.steer = 0;
  if (!skill) return;
  if (!R.pz && r.airT > .1) {
    R.jn = (R.jn || 0)+1;
    R.pz = R.tg > 1.15 ? [...PLAN[R.jn%PLAN.length],R.tg > 2.05 ? 2 : 1] : R.tg > .7 ? ['',PLAN[R.jn%PLAN.length][1],0] : ['','',0]
  }
  const p = R.pz;
  if (!p) return;
  i.steer = 0;
  const goal = p[2]*2*Math.PI-1.5, tg = R.tg ?? 0;
  if (p[0] == 'flip' && r.flip < goal) i.nose = 1;
  if (p[0] == 'front' && r.flip > -goal) i.nose = -1;
  if (p[0] == 'spin' && r.spin < goal) i.steer = 1;
  if (p[1] && (skill > 1 || !p[0]) && tg > .45) i[p[1]] = 1
}
