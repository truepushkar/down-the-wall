// THE COURSE of Stunt Run and Endless: ramps, hoops, pickups and extra obstacles on top of the wall. Pure data, no three.js; tests/stunts.mjs rides all of it.
// Every ramp of every slot exists from the start (props.js only shows and hides them), so a new lap costs nothing to build.
import * as K from './track.js'
import {Ride,SPAWNS} from './ride.js'
export const rng = a => () => {
  a = a+0x6D2B79F5|0;
  let t = Math.imul(a^a>>>15, 1|a);
  t = t+Math.imul(t^t>>>7, 61|t)^t;
  return((t^t>>>14)>>>0)/4294967296
}
// [place on the wall, usual speed there]. Found by riding every metre of the wall at five speeds: clear of gates, gaps and tight bends
const SLOTS = [
  [62,15],[122,17],[158,18],[226,17],[282,18],[320,18],[420,17,'side'],[479,17,'side'],[536,17],[610,19],[650,23],[690,23],[806,18],[978,11],
  [1042,11],[1082,12],[1166,16],[1230,19],[1286,19],[1338,18],[1382,18],[1450,17],[1498,19],[1519,19],[1610,17],[1670,15]
]
export const TYPES = {
  kick:{l:4.2,w:1.9,rise:1.0,curve:1.7},big:{l:6.4,w:2.3,rise:1.55,curve:1.8},
  side:{l:4,w:1.5,rise:1.0,curve:1.7,t:.85},beam:{l:10,w:.8,rise:1.15,curve:1.15}
}
export const RAMPS = [];
SLOTS.forEach(([s,v,no],i) => {
  for (const k in TYPES)
    if (k != no)
    for (const sd of k == 'side' ? [-1,1] : [0]) {
      const o = TYPES[k], q = K.mk(s, (o.t || 0)*sd, o.l, o.w, o.rise, {curve:o.curve,id:k});
      RAMPS.push(Object.assign(q, {i,kind:k,v,key:RAMPS.length}))
    }
})
// the path of a good jump from this ramp, ridden once by the real physics: list of {s,x,y,z,h}, last = landing
export function flight(q,speed=q.v,pop=1) {
  const P = [], R = new Ride({event:(n,f,d) => {
    if (n == 'land' && d.t > .3) end = 1;
    if (n == 'crash') end = 2
  }});
  let end = 0;
  R.start();
  R.setMode('stunt', {ramps:[q],obst:[]});
  R.reset(q.s-9, speed);
  R.grace = 0;
  for (let k = 0;k < 300 && !end;k++) {
    const r = R.r, a = K.head(r.s+2)-r.h;
    R.inp.steer = r.air ? 0 : Math.max(-1, Math.min(1, (Math.atan2(Math.sin(a), Math.cos(a))+Math.atan((q.t-r.t)/5))*4.5));
    R.inp.jump = pop && !r.air && r.s > q.s-8 && r.s < q.s+q.l-.45 ? 1 : 0;
    R.update(1/60);
    if (r.air && r.s > q.s+q.l-.6 || end) P.push({s:r.s,x:r.x,y:r.y,z:r.z,h:Math.atan2(r.vx, -r.vz),t:r.airT})
  }
  P.crash = end == 2;
  return P
}
const original = K.ROUTE, paths = new Map, path = q => {
  if (!paths.has(q.key)) paths.set(q.key, flight(q));
  return paths.get(q.key)
}
// works out all paths beforehand, one per call; true while there is more to do
export const warm = () => {
  if (K.ROUTE !== original) return true;
  const q = RAMPS.find(q => !paths.has(q.key));
  if (q) path(q);
  return !!q
}
const Z = n => K.zone(n), GAPS = K.GAPS
// places where nothing may stand: gates, gaps with their run-up, the great leap, tight bends, stairs
export const quiet = s => K.TOWERS.some(w => s > w.s0-16 && s < w.s1+14) || GAPS.some(g => s > g.a-34 && s < g.b+30) || (s > Z('runup').a-6 && s < Z('leapLand').a+22) || Math.abs(K.curv(s)) > .03 || K.zoneAt(s).kind == 's'
export const spans = q => [q.s-16,(path(q).at(-1)?.s ?? q.s+30)+12]
// layout(seed, lap, mode): the same numbers give the same course
export function layout(seed,lap=1,mode='endless') {
  const R = rng(seed*7919+lap*104729), ramps = [], obst = [], items = [], hard = Math.min(1, (lap-1)/6);
  let free = 40, last = '';
  SLOTS.forEach(([s,,no],i) => {
    if (s < free) return;
    if (mode == 'endless' && R() < .1+.12*hard) return;
    const a = R();
    let k = a < .36 ? 'kick' : a < .70 ? 'big' : a < .86 ? 'side' : 'beam';
    if (mode == 'pro' && k == 'kick' && i%3) k = 'big';
    if (k == no || k == last && k != 'kick') k = 'kick';
    last = k;
    const c = RAMPS.filter(q => q.i == i && q.kind == k), q = c[R()*c.length|0], P = path(q);
    ramps.push(q);
    free = P.at(-1).s+18;
    if (k != 'beam' && R() < .62) {
      const p = P[P.length*.52|0];
      items.push({kind:'hoop',s:p.s,x:p.x,y:p.y+.75,z:p.z,h:p.h,r:2.1})
    }
  });
  const taken = ramps.map(spans), clear = (s,m=0) => !(m ? quiet(s) : K.zoneAt(s).kind != 's' && quiet(s) || K.TOWERS.some(w => s > w.s0-9 && s < w.s1+9)) && !taken.some(([a,b]) => s > a-m && s < b+m*8) && K.OBST.every(o => Math.abs(o.s-s) > 9+m*5) && obst.every(o => Math.abs(o.s-s) > (m ? 11 : 9)) && K.ruin(s) < .5 && !SPAWNS.some(q => s > q-3 && s < q+(m ? 14 : 4));
  // jars to smash, then stone blocks: more on every lap, one side only, so there is always a way past
  const spot = m => {
    for (let k = 0;k < 400;k++) {
      const s = 45+R()*1640;
      if (clear(s, m)) return s
    }
    return 0
  }, solid = mode == 'pro' ? 8 : mode == 'stunt' ? 4 : Math.min(14, 2+lap*2), jars = 6;
  for (let k = 0;k < solid+jars;k++) {
    const s = spot(k < solid ? 1 : 0), block = k < solid;
    if (!s) continue;
    const t = (R() < .5 ? -1 : 1)*(block ? .95+R()*.45 : .3+R()*.8), p = K.at(s, t);
    obst.push({s,t,x:p.x,z:p.z,y:K.axisY(s),r:block ? .38 : .34,h:block ? .75 : .7,kind:block ? 'block' : 'pots',extra:1})
  }
  // things to pick up, on the ground between the jumps
  const put = (kind,n) => {
    for (let j = 0;j < n;j++) {
      const a = 90+(j+.15+R()*.7)*1580/n;
      let s = a;
      for (let k = 0;k < 60 && (quiet(s) && K.zoneAt(s).kind != 's' || ramps.some(q => s > q.s-3 && s < spans(q)[1]-9) || [...K.OBST,...obst].some(o => Math.abs(o.s-s) < 5));k++) s += 3;
      if (s > 1700) continue;
      const t = (R()-.5)*2, p = K.at(s, t);
      items.push({kind,s,t,x:p.x,y:K.axisY(s)+.85,z:p.z,h:p.h,r:1.25})
    }
  };
  put('boost', 6);
  if (mode == 'endless') put('life', 1);
  if (mode == 'stunt' || mode == 'pro') {
    // The landing pieces are inside the existing jump envelopes.
    const pieces = [], pro = mode == 'pro';
    for (const q of ramps) {
      const add = (offset,l,rise,shape) => {
        const s = q.s+offset, w = pro ? 1.75 : 2.15;
        const part = K.mk(s,0,l,w,rise,{id:shape,g:(K.axisY(s+l)-K.axisY(s))/l});
        pieces.push({...part,shape,key:mode+'-'+s})
      };
      if (q.s == 1286) {
        add(q.l,8,q.rise,'flat');
        add(q.l+8,8,q.rise,'down')
      }
      if (q.s == 320 || q.s == 690 || q.s == 1382) {
        if (q.s == 1382) add(11,6,.72,'roll');
        add(pro?24:20,9,q.s == 320 ? 1.65 : q.s == 690 ? .75 : 1.25,'down')
      }
      if (q.s == 479) for (let j=0;j<3;j++) add(14+j*6,5,pro?.5:.32,'roll')
    }
    ramps.push(...pieces)
  }
  return{ramps,obst,items,seed,lap}
}
