// SECTIONS of the endless wall. Pure maths, no three.js: section_worker.js makes them while one rides, tests/sections.mjs rides hundreds of them.
// A section begins and ends with half a gallery: a vaulted passage with a bend, the same one everywhere. In its middle neither end can be seen, and there one section follows the other.
import * as K from './track.js'
import {Ride} from './ride.js'
import {pilot} from './pilot.js'
const clamp = (x,a,b) => Math.min(b, Math.max(a, x)), mix = (a,b,k) => a+(b-a)*k
export const rng = a => () => {
  a = a+0x6D2B79F5|0;
  let t = Math.imul(a^a>>>15, 1|a);
  t = t+Math.imul(t^t>>>7, 61|t)^t;
  return((t^t>>>14)>>>0)/4294967296
}
// the gallery: straight, bend, straight; GAL = its length, MID = where the change happens, LOOP = from lamp to lamp
export const GALLERY = [[6,0],[46,110],[6,0]], GAL = 58, MID = 29, LOOP = 5.8, GSL = -.05, GATE = 16
const gallery = () => GALLERY.map(([l,t]) => [l,t,GSL,'T','gallery'])
// 0 at the start, near 1 after some 8 km, never more
export const hardness = n => 1-Math.exp(-(n-1)/4.5)
// ---- the pieces a section is put together from. R = dice, q = hardness 0..1
const P = {
  stairs:(R,q) => [[mix(34, 58, R()),mix(-14, 14, R()),-mix(.28, mix(.36, .5, q), R()),'s']],
  sweep:(R,q) => {
    const l = mix(56, 76, R());
    return[[l,(R() < .5 ? -1 : 1)*l*mix(.55, mix(.85, 1.15, q), R()),-mix(.13, .18, R()),'d']]
  },
  esses:(R,q) => {
    const d = R() < .5 ? -1 : 1, a = mix(38, mix(50, 62, q), R()), l = mix(46, 54, R());
    return[[l,d*a,-.16,'d'],[l,-d*a,-.17,'d'],[l*.7,d*a*.4,-.12,'d']]
  },
  hairpin:(R,q) => {
    const d = R() < .5 ? -1 : 1, l = mix(30, 25, q);
    return[[18,0,-.06,'d'],[l,d*90,-.05,'d'],[mix(26, 44, R()),0,-.15,'d'],[l,-d*90,-.07,'d']]
  },
  gap:(R,q) => {
    const g = mix(6, mix(9, 15, q), R()), k = mix(.08, .13, R());
    return[[mix(34, 44, R()),0,-mix(.22, .30, q),R() < .5 ? 's' : 'd'],[16,0,k,'d','kick'],[g,0,-.17,'g'],[mix(34, 42, R()),0,-mix(.27, .34, R()),R() < .4 ? 's' : 'd','land']]
  },
  drop:(R,q) => [[28,0,-.14,'d'],[8,0,-.02,'d','kick'],[mix(7, mix(9, 14, q), R()),0,-mix(.34, .52, q*R()),'g'],[mix(36, 46, R()),0,-mix(.36, .44, R()),'d','land']],
  crest:(R) => [[22,0,-.20,'d'],[16,mix(-8, 8, R()),.06,'d','crest'],[30,0,-.27,'d']],
  narrow:(R,q) => [[10,0,-.10,'d'],[mix(24, mix(34, 50, q), R()),mix(-10, 10, R()),-.14,'d','narrow',{w:mix(1.7, mix(1.45, 1.05, q), R()),open:[1,1],r:.25}],[8,0,-.12,'d']],
  straight:(R) => [[mix(50, 76, R()),mix(-12, 12, R()),-mix(.12, .18, R()),'d','straight']]
}
const WEIGHT = {stairs:[3,2],sweep:[4,3],esses:[2,3],hairpin:[.6,2],gap:[3,4.5],drop:[1,3.5],crest:[2,1.5],narrow:[1,3.5],straight:[3.5,2.5]}
export function draw(R,q) {
  const L = [...gallery(),[GATE,0,0,'T','gate'],[14,0,-.16,'d','out'],[26,0,-.26,'s']], want = mix(560, 680, R());
  let n = 0, last = '', l2 = '', r = 0;
  while (n < want) {
    const N = Object.keys(P).filter(k => k != last && k != l2), w = N.map(k => mix(...WEIGHT[k], q));
    let a = R()*w.reduce((x,y) => x+y), k = 0;
    while ((a -= w[k]) > 0 && k < N.length-1) k++;
    l2 = last;
    last = N[k];
    // how broken the wall is: changes slowly along the way, worse as it gets harder
    r = clamp(mix(r, R()*mix(.7, 1.15, q)-.12, .6), 0, .95);
    for (const z of P[last](R, q)) {
      L.push([z[0],z[1],z[2],z[3],z[4] || last,{r,...(last == 'sweep' && {berm:1}),...z[5]}]);
      n += z[0]
    }
  }
  L.push([34,0,-.13,'d','in'],[GATE,0,0,'T','gate'],...gallery());
  return L
}
// does it run into itself? other arms have to keep away far enough for the slopes between them
export function crosses(r,gap=46) {
  for (let i = 0;i < r.X.length;i += 24)
    for (let j = i+440;j < r.X.length;j += 24)
      if ((r.X[i]-r.X[j])**2+(r.Z[i]-r.Z[j])**2 < gap*gap) return true
  return false
}
// ---- a place for it. F = {h: heights, d: distance to the wall that came with the game; n x n samples, cell metres apart, from x0,z0; lake}
const at = (A,F,x,z) => {
  const u = clamp((x-F.x0)/F.cell, 0, F.n-1.001), v = clamp((z-F.z0)/F.cell, 0, F.n-1.001), i = u|0, j = v|0, f = u-i, g = v-j, k = j*F.n+i;
  return(A[k]*(1-f)+A[k+1]*f)*(1-g)+(A[k+F.n]*(1-f)+A[k+F.n+1]*f)*g
}
export function place(r,F,R,tries=420) {
  const L = [];
  for (let s = 0;s < r.LEN;s += 16) L.push([r.at(s).x,r.at(s).z,r.axisY(s),r.head(s)]);
  let best = null;
  for (let k = 0;k < tries;k++) {
    const h = R()*Math.PI*2, c = Math.cos(h), q = Math.sin(h), x = F.x0+330+R()*(F.n*F.cell-660), z = F.z0+330+R()*(F.n*F.cell-660);
    let m = 0, side = 0, ok = true, lo = 1e9;
    const e = [];
    for (const [a,b,y,hh] of L) {
      const X = x+a*c-b*q, Z = z+a*q+b*c;
      if (X < F.x0+300 || Z < F.z0+300 || X > F.x0+F.n*F.cell-300 || Z > F.z0+F.n*F.cell-300 || at(F.d, F, X, Z) < 130) {
        ok = false;
        break
      }
      const g = at(F.h, F, X, Z), rx = Math.cos(h+hh)*38, rz = Math.sin(h+hh)*38;
      if (g < F.lake+5) {
        ok = false;
        break
      }
      e.push(g-y);
      m += g-y;
      side += Math.min(10, g-at(F.h, F, X+rx, Z+rz))+Math.min(10, g-at(F.h, F, X-rx, Z-rz))
    }
    if (!ok) continue;
    m /= e.length;
    let v = 0;
    for (let i = 0;i < e.length;i++) {
      v += (e[i]-m)**2;
      lo = Math.min(lo, L[i][2]+m)
    }
    if (lo < F.lake+14) continue;
    const sc = Math.sqrt(v/e.length)-.35*side/e.length;                   // little to dig and to heap up; rather on a ridge than in a valley
    if (!best || sc < best.sc) best = {x,z,h,y:m+5.5,sc,rms:Math.sqrt(v/e.length)}
  }
  return best
}
// where one comes back after a fall: on firm, wide, fairly straight ground with room before the next gap
const comeback = r => {
  const L = [];
  for (let s = GAL+GATE+3;s < r.LEN-GAL;s += 4) {
    if (L.length && s-L[L.length-1] < 42) continue;
    let ok = true;
    for (let a = s-6;a < s+10;a += 2)
      if (r.zoneAt(a).kind == 'g' || r.half(a, 1) < 1.5 || Math.abs(r.curv(a)) > .03) ok = false;
    if (r.GAPS.some(g => g.a > s && g.a-s < 44)) ok = false;
    if (ok) L.push(s)
  }
  return L.length ? L : [GAL+GATE+3]
}
// rides it without a picture. What the autopilot cannot finish is thrown away
export function tryOut(r,limit=150,course) {
  const keep = K.ROUTE, log = [];
  K.useRoute(r);
  try {
    const R = new Ride({event:(n,f,d) => {
      if (n == 'crash') log.push([Math.round(R.r.s),d])
    }});
    R.setMode('endless',course);
    R.start();
    R.reset(MID, 11);
    let t = 0;
    while (R.r.s < r.LEN-MID && t < limit && log.length < 3) {
      pilot(R, 1/60, {leap:0});
      R.update(1/60);
      t += 1/60
    }
    return{ok:R.r.s >= r.LEN-MID,t,falls:log}
  } finally {K.useRoute(keep)}
}
// section number n of the run `seed`: the same numbers give the same section
export function section(seed,n,F,o={}) {
  const q = o.hard ?? hardness(n);
  for (let k = 0;k < 60;k++) {
    const R = rng(seed*7919+n*104729+k*15485863), plan = draw(R, q), flat = K.makeRoute(plan, {x:0,z:0,h:0,y:0,lake:-999,start:MID,finish:1});
    if (crosses(flat)) continue;
    const p = place(flat, F, R);
    if (!p || p.rms > 17+k*.5) continue;
    const opt = {x:p.x,z:p.z,h:p.h,y:p.y,lake:F.lake,start:MID,finish:flat.LEN-MID};
    let r = K.makeRoute(plan, opt);

    const course = features(r,opt,R,q,n);
    r = K.makeRoute(plan,opt);
    opt.spawns = comeback(r).filter(s=>r.RAMPS.every(a=>s<a.s-9 || s>a.s+a.l+3) && course.obst.every(a=>Math.abs(a.s-s)>6));
    if (!opt.spawns.length) continue;
    course.marks = r.RAMPS;
    const T = tryOut(r,150,course);
    if (!T.ok || T.falls.length) continue;
    return{seed,n,course,hard:q,plan,opt,route:r,rms:p.rms,tries:k+1,seconds:T.t}
  }
  return null
}

// Timber is baked into the section mesh. Only the movable props go to props.js.
function features(r,opt,R,q,n) {
  const items = [], obst = [], ramps = opt.ramps = [];
  const put = (kind,s,t=0,h=.85) => {
    const p = r.at(s,t);
    items.push({kind,s,t,x:p.x,y:r.axisY(s)+h,z:p.z,h:p.h,r:kind=='hoop'?2.1:1.25})
  };
  put('boost',83);
  if (n%3 == 0) put('life',r.LEN-GAL-GATE-18);
  for (const z of r.ZONES) {
    const s = z.a+9, len = z.b-z.a;
    if (z.kind == 'g') put('hoop',z.a+len*.52,0,3.2);
    if (z.tag == 'straight') {
      const a = R(), w = 2.25-.55*q, rise = 1.1+.35*q;
      const plank = (x,l,y,kind,shape,t=0,width=w,curve=1.7) =>
        ramps.push([s+x,t,l,width,y,{id:kind,kind,shape,curve,v:17,g:z.slope}]);
      if (a < .2) {
        for (let i=0;i<5;i++) plank(i*6,5,.32+.12*q,'whoops','roll')
      } else if (a < .35) plank(0,11,1,'beam',null,0,.9-.2*q,1.15);
      else if (a < .48) plank(0,5,rise,'hip',null,.72);
      else {
        const kind = a < .61 ? 'tabletop' : a < .75 ? 'double' : a < .85 ? 'triple' : a < .93 ? 'step-up' : 'step-down';
        plank(0,6,rise,kind);
        if (kind == 'tabletop') plank(6,10,rise,kind,'flat',0,w,1);
        if (kind == 'triple') plank(11,6,rise*.7,kind,'roll');
        plank(kind=='tabletop'?16:20,9,kind=='step-up'?rise*1.45:kind=='step-down'?rise*.55:rise,kind,'down');
        put('hoop',s+15,0,3.6)
      }
    } else if (z.kind=='d' && len>34 && !z.berm && z.tag!='land' && z.tag!='narrow' && R()<.35+.6*q) {
      const t = R()<.5?-1.27:1.27, p = r.at(s,t);
      obst.push({s,t,x:p.x,z:p.z,y:r.axisY(s),kind:R()<q?'block':'pots',r:.36,h:.74,extra:1})
    }
  }
  if (R()>q) put('boost',r.LEN-GAL-GATE-30);
  return {ramps:[],items,obst}
}
