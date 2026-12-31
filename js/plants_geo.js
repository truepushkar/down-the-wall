// Shapes of the small plants, all modelled here: blades with a curved spine and rounded normals, twigs, leaf cards cut from assets/plants/leaf_c.webp.
// Vertex: position = spine point, aS = offset from the spine (xyz, so that far plants can be made thinner in number and wider in blade) + baked shade,
// aK = [rank 0..1 (which parts leave first with distance), own random, bend (metres it may move in the wind), kind], aT = tint rgb + picture variants (whole part = how many, fraction = step in u)
// kinds: 0 leaf card, 1 blade, 2 wood or stem, 3 moss, 4 leaf card with a bent (not flipped) normal, 5 single leaf picked by the instance, 6 dark spot under a near leaf, 7 cushion of litter or matted grass
// three models of each: 0 near (all parts), 1 middle (rank < LOK), 2 far (rank < LOF). The shader has shrunk the missing parts to nothing before the model changes, so nothing pops
import * as T from 'three'
export const mix = (a,b,k) => a+(b-a)*k, clamp = (x,a=0,b=1) => Math.min(b, Math.max(a, x)), sm = (a,b,x) => {
  x = clamp((x-a)/(b-a));
  return x*x*(3-2*x)
}
export const rng = s => {
  s = (s*2654435761)>>>0 || 1;
  return() => {
    s ^= s<<13;
    s >>>= 0;
    s ^= s>>>17;
    s ^= s<<5;
    s >>>= 0;
    return s/4294967296
  }
}
const add = (a,b,k=1) => [a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],
  cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
  dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  nrm = a => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return[a[0]/l,a[1]/l,a[2]/l]
  }, mul = (a,k) => [a[0]*k,a[1]*k,a[2]*k],
  lerp = (a,b,k) => [mix(a[0], b[0], k),mix(a[1], b[1], k),mix(a[2], b[2], k)]
const turn = (v,x,a) => {
  const c = Math.cos(a), s = Math.sin(a), d = dot(v, x)*(1-c), q = cross(x, v);
  return[v[0]*c+q[0]*s+x[0]*d,v[1]*c+q[1]*s+x[1]*d,v[2]*c+q[2]*s+x[2]*d]
}
// atlas cell in units of 256 px, counted from the top left
export const cell = (x,y,w=1,h=1) => [x/8,1-(y+h)/8,(x+w)/8,1-y/8]
export class Geo{
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.s = [];
    this.k = [];
    this.t = [];
    this.i = [];
    this.c = 0
  }
  v(p,n,u,v,s,ao,k,t,w=0) {
    this.p.push(p[0], p[1], p[2]);
    this.n.push(n[0], n[1], n[2]);
    this.u.push(u, v);
    this.s.push(s[0], s[1], s[2], ao);
    this.k.push(k[0], k[1], k[2], k[3]);
    this.t.push(t[0], t[1], t[2], w);
    return this.c++
  }
  tri(a,b,c) {this.i.push(a, b, c)}
  quad(a,b,c,d) {this.i.push(a, b, c, a, c, d)}
  // attributes shared by all chunks
  done() {
    const f = (d,n) => new T.BufferAttribute(new Float32Array(d),n);
    let r = 0, y0 = 9, y1 = -9;
    for (let i = 0;i < this.c;i++) {
      const x = this.p[i*3]+this.s[i*4], y = this.p[i*3+1]+this.s[i*4+1], z = this.p[i*3+2]+this.s[i*4+2];
      r = Math.max(r, Math.hypot(x, y, z));
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y)
    }
    return{
      at:{position:f(this.p, 3),normal:f(this.n, 3),uv:f(this.u, 2),aS:f(this.s, 4),aK:f(this.k, 4),aT:f(this.t, 4)},
      ix:new T.BufferAttribute(new Uint16Array(this.i),1),tris:this.i.length/3,r,y1
    }
  }
}
// a curved spine: start, heading a, elevation e, length L, n steps, bend = how much the elevation falls to the tip, kink = place where a dry blade is broken (0 = none)
export function spine(o,a,e,L,n,bend,kink=0,drift=0) {
  const P = [o];
  let q = o;
  for (let i = 0;i < n;i++) {
    const t = (i+.5)/n;
    let el = e-bend*Math.pow(t, 1.35);
    if (kink && t > kink) el -= 1.25*sm(kink, kink+.12, t);
    const az = a+drift*t, c = Math.cos(el);
    q = add(q, [Math.cos(az)*c,Math.sin(el),Math.sin(az)*c], L/n);
    P.push(q)
  }
  return P
}
const tang = (P,i) => nrm(add(P[Math.min(P.length-1, i+1)], P[Math.max(0, i-1)], -1))
// grass blade: two rows of points, normals rounded across, twisted along; width w at its widest
export function blade(g,P,w,{twist=0,rank=0,rnd=0,flex=1,tint=[1,1,1],ao=[.45,1],keel=.55,tip=1}={}) {
  const n = P.length-1;
  let sd = null, A = -1, B = -1;
  for (let i = 0;i <= n;i++) {
    const t = i/n, tg = tang(P, i);
    if (!sd) {
      sd = nrm(cross(tg, [0,1,0]));
      if (Math.hypot(...cross(tg, [0,1,0])) < .05) sd = [1,0,0];
      sd = turn(sd, tg, twist*-.3)
    } else {
      sd = nrm(add(sd, tg, -dot(sd, tg)));
      sd = turn(sd, tg, twist/n)
    }
    const nn = nrm(cross(sd, tg)), nu = nn, wd = w*.5*(.42+.58*sm(0, .28, t))*Math.pow(1-t*tip, .62), f = flex*t*t, k = [rank,rnd,f,1], a = mix(ao[0], ao[1], sm(0, .55, t));
    if (i == n && tip >= 1) {
      const c = g.v(P[i], nu, 0, 1, [0,0,0], a, k, tint);
      g.tri(A, B, c);
      return
    }
    const L = g.v(P[i], nrm(add(nu, sd, -keel)), -1, t, mul(sd, -wd), a, k, tint), R = g.v(P[i], nrm(add(nu, sd, keel)), 1, t, mul(sd, wd), a, k, tint);
    if (A >= 0) g.quad(A, B, R, L);
    A = L;
    B = R
  }
}
// thin round stem or twig, 3..5 sides
export function stem(g,P,r0,r1,{sides=3,rank=0,rnd=0,f0=0,f1=0,tint=[.2,.13,.07],ao=[.5,1],kind=2}={}) {
  const n = P.length-1;
  let sd = null, last = null;
  for (let i = 0;i <= n;i++) {
    const t = i/n, tg = tang(P, i);
    if (!sd) {sd = nrm(cross(tg, Math.abs(tg[1]) > .9 ? [1,0,0] : [0,1,0]))} else sd = nrm(add(sd, tg, -dot(sd, tg)));
    const b = cross(tg, sd), r = mix(r0, r1, t), row = [];
    for (let j = 0;j <= sides;j++) {
      const a = j/sides*6.28319, d = add(mul(sd, Math.cos(a)), b, Math.sin(a));
      row.push(g.v(P[i], d, j/sides, t, mul(d, r), mix(ao[0], ao[1], t), [rank,rnd,mix(f0, f1, t*t),kind], tint))
    }
    if (last)
      for (let j = 0;j < sides;j++) g.quad(last[j], last[j+1], row[j+1], row[j]);
    last = row
  }
}
// picture card along a spine; side = across direction, w = width; r = atlas cell; bn = direction towards which the normals are bent
export function card(g,P,side,w,r,{rank=0,rnd=0,f0=0,f1=0,tint=[1,1,1],ao=[1,1],fold=0,bn=null,bk=.6,kind=0,vary=0,prof=null}={}) {
  const n = P.length-1;
  let last = null;
  const cols = fold ? [-1,0,1] : [-1,1];
  for (let i = 0;i <= n;i++) {
    const t = i/n, tg = tang(P, i), sd = nrm(add(side, tg, -dot(side, tg)));
    let up = nrm(cross(sd, tg));
    if (up[1] < -.001) up = mul(up, -1);
    const row = [], hw = w*.5*(prof ? prof(t) : 1);
    for (const s of cols) {
      let q = mul(sd, s*hw);
      if (s && fold) q = add(q, up, -fold*w);
      let m = fold ? nrm(add(up, sd, s*fold*1.6)) : up;
      if (bn) m = nrm(add(mul(m, 1-bk), bn, bk));
      row.push(g.v(P[i], m, mix(r[0], r[2], t), mix(r[1], r[3], (s+1)/2), q, mix(ao[0], ao[1], t), [rank,rnd,mix(f0, f1, t),kind], tint, vary))
    }
    if (last)
      for (let j = 0;j < cols.length-1;j++) g.quad(last[j], last[j+1], row[j+1], row[j]);
    last = row
  }
}
// ------------------------------------------------------------------ colours of grass, linear
const STRAW = [.44,.315,.140], GOLD = [.47,.290,.085], PALE = [.52,.430,.255], GREEN = [.105,.160,.034], OLIVE = [.215,.205,.055], RUST = [.30,.135,.050]
const pick = (r,L) => {
  let q = r(), s = 0;
  for (const[,w]of L) s += w;
  q *= s;
  for (const[c,w]of L) {
    if ((q -= w) <= 0) {
      const k = .78+.44*r();
      return[c[0]*k,c[1]*k,c[2]*k]
    }
  }
  return L[0][0]
}
const DRY = [[STRAW,4],[GOLD,3],[PALE,1.6],[OLIVE,1.2],[RUST,.7]],
  MID = [[STRAW,2.4],[GOLD,2.2],[OLIVE,2.4],[GREEN,2],[RUST,.5]], WET = [[GREEN,4],[OLIVE,2.4],[GOLD,1],[STRAW,.7]]
// ------------------------------------------------------------------ species. hi = near model, lo = the parts that stay (rank < LOK), with fewer steps
export const LOK = .36, LOF = .13
const rk = (i,n) => (i+.5)/n, LIM = [1,LOK,LOF]
// every blade has its own random number: with it the shader turns and stretches it anew in every instance, so one model gives endless different tufts. thatch = dead blades of last year lying round the foot
export function tuft(seed,o) {
  const mk = l => {
    const g = new Geo, r = rng(seed), hi = l == 0;
    for (let i = 0;i < o.n;i++) {
      const q = rk((i*7)%o.n, o.n), a = i*2.39996+r()*.9, rr = o.rad*Math.sqrt(r()), L = mix(o.h[0], o.h[1], Math.pow(r(), 1.25)),
        e = mix(o.el[0], o.el[1], r()), bd = o.bend*(.5+1.1*r()), kk = r() < (o.kink || 0) ? .3+.45*r() : 0, tw = (r()-.5)*3.2,
        w = o.w*(.65+.7*r()), rn = r(), dr = (r()-.5)*.9, tint = pick(r, o.pal), oa = a+(r()-.5)*1.6;
      if (q > LIM[l]) continue
      const P = spine([Math.cos(oa)*rr*(o.sx || 1),-.02,Math.sin(oa)*rr], a, e, L, [o.seg,Math.max(2, o.seg-2),2][l], bd, kk, dr);
      blade(g, P, w, {twist:tw,rank:q,rnd:rn,flex:L*.62,tint,ao:[.30+.2*rr/o.rad,1]})
    }
    for (let i = 0;i < (o.thatch || 0);i++) {
      const q = .14+.86*rk(i, o.thatch), a = r()*6.283, L = mix(o.h[0], o.h[1], .25+.5*r()), rn = r(), k = .62+.5*r(), e = .5*r(),
        bd = .35+.5*r(), dr = (r()-.5)*1.8, w = o.w*(.8+.6*r());
      if (q > LIM[l]) continue;
      blade(g, spine([Math.cos(a)*o.rad*.5,.006+.02*r(),Math.sin(a)*o.rad*.5], a, e, L, hi ? 4 : 2, bd, 0, dr), w, {twist:(r()-.5)*4,rank:q,rnd:rn,flex:0,tint:[.30*k,.215*k,.118*k],ao:[.35,.8]})
    }
    for (let i = 0;i < (o.heads || 0);i++) {
      const q = rk(i, o.heads), a = r()*6.283, L = mix(o.hh[0], o.hh[1], r()), rr = o.rad*.6*r(), bd = .25+.55*r(), e = 1.5-.25*r(), rn = r(), vr = r(), k = .85+.35*r();
      if (l == 2 || !hi && q > LOK+.2) continue;
      const P = spine([Math.cos(a)*rr,-.02,Math.sin(a)*rr], a, e, L, hi ? 5 : 2, bd), tp = P.length-1;
      blade(g, P, (o.sw || .0016)*3.2, {rank:q*.6,rnd:rn,flex:L*.5,tint:[.36*k,.25*k,.10*k],ao:[.5,1],tip:.45,twist:1.2})
      const hl = o.hl*(.8+.45*r()), d = tang(P, tp), el = Math.asin(clamp(d[1], -1, 1)),
        Q = spine(add(P[tp], d, -hl*.32), Math.atan2(d[2], d[0]), el, hl, hi ? 3 : 1, .55+.5*r()), cl = o.hc[vr*o.hc.length|0],
        sd = [Math.sin(a),0,-Math.cos(a)];
      for (let c = 0;c < (hi ? 2 : 1);c++)
        card(g, Q, c ? nrm(cross(d, sd)) : sd, hl*o.hw, cl, {rank:q*.6,rnd:rn,f0:L*.5*(1-.32*hl/L)**2,f1:L*.5*(1+.68*hl/L)**2,tint:[k,k,k],bn:[0,.7,0],bk:.3})
    }
    return g.done()
  };
  return[mk(0),mk(1),mk(2)]
}
export const joint = s => tuft(s, {n:22,rad:.020,sx:2.2,h:[.025,.115],el:[.45,1.4],bend:1.1,w:.0034,seg:4,kink:.12,pal:DRY})
// low turf: short blades leaning every way over a patch as wide as a hand, small three-part leaves between them
export const sod = s => {
  const mk = l => {
    const g = new Geo, r = rng(s+17), n = 70;
    for (let i = 0;i < n;i++) {
      const q = rk((i*29)%n, n), a = r()*6.283, rr = .17*Math.sqrt(r()), oa = r()*6.283, L = .022+.055*r()*r()+.012, e = .25+1.1*r(), rn = r(),
        tint = pick(r, DRY), tw = (r()-.5)*3, w = .0030*(.7+.7*r()), b = .5+.9*r();
      if (q > LIM[l]) continue;
      blade(g, spine([Math.cos(oa)*rr,-.004,Math.sin(oa)*rr], a, e, L, 2, b), w, {twist:tw,rank:q,rnd:rn,flex:L*.4,tint,ao:[.38,1]})
    }
    for (let i = 0;i < 9;i++) {
      const q = rk(i, 9), oa = r()*6.283, rr = .15*Math.sqrt(r()), a = r()*6.283, h = .012+.022*r(), z = .017+.013*r(), rn = r(), k = .7+.5*r(), tx = (r()-.5)*.5, tz = (r()-.5)*.5;
      if (q > LIM[l]*.8) continue;
      const o = [Math.cos(oa)*rr,h,Math.sin(oa)*rr];
      for (let j = 0;j < 3;j++) {
        const b = a+j*2.094;
        card(g, [o,[o[0]+Math.cos(b)*z,h+z*(.18+tx*Math.cos(b)+tz*Math.sin(b)),o[2]+Math.sin(b)*z]], [-Math.sin(b),0,Math.cos(b)], z*1.0, cell(3, 7), {rank:q,rnd:rn,ao:[.6,1],tint:[k*.75,k*.95,k*.8],bn:[0,1,0],bk:.5})
      }
    }
    return g.done()
  };
  return[mk(0),mk(1),mk(2)]
}
export const clump = s => tuft(s, {
  n:42,rad:.055,h:[.11,.42],el:[.70,1.5],bend:1.5,w:.0054,seg:4,kink:.24,pal:DRY,thatch:9,heads:4,hh:[.26,.50],
  hl:.085,hw:.42,hc:[cell(4, 6, 2, 1),cell(6, 6, 2, 1)]
})
export const tall = s => tuft(s, {
  n:50,rad:.080,h:[.25,.76],el:[.90,1.52],bend:1.45,w:.0062,seg:5,kink:.24,pal:DRY,thatch:9,heads:7,hh:[.55,.98],
  hl:.24,hw:.45,sw:.002,hc:[cell(4, 5, 2, 1),cell(6, 5, 2, 1)]
})
export function plumes(seed) {
  const mk = hi => {
    const g = new Geo, r = rng(seed+9), nB = 70, nS = 9;
    for (let i = 0;i < nB;i++) {
      const q = rk(i, nB), a = i*2.39996+r(), rr = .13*Math.sqrt(r()), L = .55+.75*r(), e = 1.12+.4*r(), bd = 1.5+1.0*r(),
        kk = r() < .15 ? .4+.3*r() : 0, tw = (r()-.5)*2.4, w = .0105*(.7+.6*r()), rn = r(), t = pick(r, DRY);
      if (!hi && q > LOK) continue;
      blade(g, spine([Math.cos(a)*rr,-.03,Math.sin(a)*rr], a, e, L, hi ? 7 : 4, bd, kk, (r()-.5)*.7), w, {twist:tw,rank:q,rnd:rn,flex:L*.55,tint:t,ao:[.3,1]})
    }
    for (let i = 0;i < nS;i++) {
      const q = rk(i, nS), a = r()*6.283, rr = .09*r(), L = 1.05+.62*r(), e = 1.53-.17*r(), bd = .16+.26*r(), rn = r(), k = .85+.3*r(), c = r()*4|0, hl = .34+.16*r();
      if (!hi && q > .6) continue;
      const P = spine([Math.cos(a)*rr,-.03,Math.sin(a)*rr], a, e, L, hi ? 7 : 3, bd);
      stem(g, P, .0032, .0017, {rank:q*.6,rnd:rn,f1:L*.42,tint:[.42*k,.29*k,.115*k]});
      const tp = P.length-1, d = tang(P, tp), Q = spine(add(P[tp], d, -hl*.26), a, Math.asin(clamp(d[1], -1, 1)), hl, hi ? 5 : 2, .95+.5*r()),
        sd = [Math.sin(a),0,-Math.cos(a)], R = cell((c&1)*2, 5+(c>>1), 2, 1);
      for (let x = 0;x < (hi ? 2 : 1);x++)
        card(g, Q, x ? nrm(cross(d, sd)) : sd, hl*.48, R, {rank:q*.6,rnd:rn,f0:L*.42*(1-.26*hl/L)**2,f1:L*.42*(1+.74*hl/L)**2,tint:[k,k,k],bn:[0,.6,0],bk:.25})
    }
    return g.done()
  };
  return[mk(1),mk(0),mk(0)]
}
// wormwood, goldenrod: dry branching stalks
export function weed(seed) {
  const mk = hi => {
    const g = new Geo, r = rng(seed+31), n = 5;
    for (let i = 0;i < n;i++) {
      const q0 = rk(i, n), a = i*2.4+r(), L = .38+.42*r(), e = 1.50-.34*r(), bd = .10+.35*r(), rn = r(), k = .75+.45*r(), v = r() < .6 ? 0 : 1,
        P = spine([Math.cos(a)*.035*r(),-.02,Math.sin(a)*.035], a, e, L, hi ? 6 : 3, bd), n0 = P.length-1;
      if (hi || q0 < .7)
        stem(g, P, .0027, .0011, {rank:q0*.5,rnd:rn,f1:L*.4,tint:[.24*k,.15*k,.07*k]});
      const m = 13;
      for (let j = 0;j < m;j++) {
        const f = .22+.78*(j+r()*.5)/m, x = Math.min(n0-.001, f*n0), b = lerp(P[x|0], P[(x|0)+1], x%1), az = a+j*2.39996+r()*.6,
          l = (.17*(1.12-f)+.055)*(.75+.6*r()), el = .35+.75*r()*f+.25, q = ((i*13+j)*.61803)%1, tl = (r()-.5)*1.6, kk = k*(.8+.4*r());
        if (!hi && q > .42) continue;
        card(g, spine(b, az, Math.min(1.5, el), l*(hi ? 1 : 1.5), hi ? 3 : 2, .55), [-Math.sin(az),tl,Math.cos(az)], l*(hi ? .62 : .95), cell(4+v*2, 4, 2, 1), {rank:q*LOK/.42,rnd:rn,f0:L*.4*f*f,f1:L*.4*f*f+l*.12,tint:[kk,kk*.97,kk*.90],bn:[Math.cos(az)*.5,.6,Math.sin(az)*.5],bk:.45,ao:[.55+.3*f,1],kind:4})
      }
    }
    return g.done()
  };
  return[mk(1),mk(0),mk(0)]
}
// wild chrysanthemum, asters
export function flowers(seed) {
  const mk = hi => {
    const g = new Geo, r = rng(seed+51), n = 11;
    for (let i = 0;i < n;i++) {
      const q = rk(i, n), a = i*2.4+r()*.8, L = .10+.20*r(), e = 1.5-.75*r(), bd = .1+.3*r(), rn = r(), S = (.030+.014*r()), yaw = r()*6.283, tl = r();
      if (!hi && q > .6) continue;
      const P = spine([Math.cos(a)*.03*r(),-.015,Math.sin(a)*.03*r()], a, e, L, hi ? 4 : 2, bd), tp = P[P.length-1],
        up = nrm([Math.cos(a)*.55*tl+uSx*.3,1,Math.sin(a)*.55*tl+uSz*.3]);
      stem(g, P, .0017, .0011, {rank:q*.6,rnd:rn,f1:L*.5,tint:[.13,.14,.045]})
      let X = nrm(cross(up, [Math.cos(yaw),.1,Math.sin(yaw)])), Y = cross(X, up);
      const k = [q*.6,rn,L*.5,0], t = [1,1,1], c = cell(0, 7), u = (a,b) => [mix(c[0], c[2], a*.5+.5),mix(c[1], c[3], b*.5+.5)],
        c0 = g.v(tp, up, ...u(0, 0), mul(up, -S*.10), 1, k, t, 2.125), m = hi ? 8 : 5, R = [];
      for (let j = 0;j <= m;j++) {
        const f = j/m*6.28319, x = Math.cos(f), y = Math.sin(f), d = add(mul(X, x), Y, y), dr = .10+.16*((j*7%5)/5)*tl;
        R.push(g.v(tp, nrm(add(up, d, .35)), ...u(x*.98, y*.98), add(mul(d, S*.62), up, S*(.12-dr)), 1, k, t, 2.125))
      }
      for (let j = 0;j < m;j++) g.tri(c0, R[j+1], R[j])
      if (hi)
        for (let j = 0;j < 3;j++) {
          const b = P[1+j%3], az = a+(j-1)*2.2+r(), l = .035+.03*r();
          card(g, spine(b, az, .5-.8*r(), l, 2, .6), [Math.sin(az),.1,-Math.cos(az)], l*.55, cell(3, 7), {rank:q*.6,rnd:rn,f0:L*.2,f1:L*.25,ao:[.6,.9],tint:[.9,.95,.9]})
        }
    }
    // leaves at the foot
    for (let i = 0;i < 10;i++) {
      const q = rk(i, 10), a = i*2.4+r(), l = .045+.05*r(), el = .25+.6*r(), rn = r();
      if (!hi && q > .5) continue;
      card(g, spine([0,.004,0], a, el, l*1.3, 2, .7), [Math.sin(a),(r()-.5)*.5,-Math.cos(a)], l*.62, cell(3, 7), {rank:q,rnd:rn,f1:.01,ao:[.4,.85],tint:[.85,.95,.85]})
    }
    return g.done()
  };
  return[mk(1),mk(0),mk(0)]
}
let uSx = 0, uSz = 0;
export const setSun = (x,z) => {
  uSx = x;
  uSz = z
}
export function fern(seed) {
  const mk = hi => {
    const g = new Geo, r = rng(seed+71), n = 9;
    for (let i = 0;i < n;i++) {
      const q = rk(i, n), a = (i*.618034%1-.5)*3.6+(r()-.5)*.3, L = .24+.26*r()*(1-.3*Math.abs(i*.618034%1-.5)), e = 1.30-.75*r(), bd = .75+.55*r(), rn = r(), k = .80+.3*r();
      if (!hi && q > .6) continue;
      card(g, spine([0,-.01,0], a, e, L, hi ? 6 : 3, bd, 0, (r()-.5)*.6), [-Math.sin(a),(r()-.5)*.35,Math.cos(a)], L*.42, cell(0, 4, 2, 1), {rank:q*.6,rnd:rn,f1:L*.35,fold:.07,ao:[.35,1],tint:[k,k,k],vary:r() < .3 ? 1.25 : 0})
    }
    return g.done()
  };
  return[mk(1),mk(0),mk(0)]
}
// moss cushion: a low bumpy dome with a fringe of short shoots
export function moss(seed) {
  const mk = hi => {
    const g = new Geo, r = rng(seed+91), N = hi ? 14 : 8, M = hi ? 5 : 3, rows = [];
    const top = g.v([0,.34,0], [0,1,0], .5, .5, [0,0,0], 1, [0,0,0,3], [1,1,1]);
    const w = Array.from({length:N}, () => .72+.5*r());
    for (let j = 1;j <= M;j++) {
      const t = j/M, row = [];
      for (let i = 0;i < N;i++) {
        const a = i/N*6.28319, q = t*(1+(w[i]-1)*t), y = .34*(1-t*t)*(.85+.3*r())-(j == M ? .10 : 0);
        row.push(g.v([Math.cos(a)*q,y,Math.sin(a)*q], nrm([Math.cos(a)*t*.9,.9,Math.sin(a)*t*.9]), .5+Math.cos(a)*q*.5, .5+Math.sin(a)*q*.5, [0,0,0], mix(1, .42, t*t), [0,0,0,3], [1,1,1]))
      }
      rows.push(row)
    }
    for (let i = 0;i < N;i++) g.tri(top, rows[0][(i+1)%N], rows[0][i]);
    for (let j = 0;j < M-1;j++)
      for (let i = 0;i < N;i++) {
        const k = (i+1)%N;
        g.quad(rows[j][i], rows[j][k], rows[j+1][k], rows[j+1][i])
      }
    if (hi)
      for (let i = 0;i < 120;i++) {
        const a = r()*6.283, t = Math.sqrt(r())*1.0, q = t*.95, o = [Math.cos(a)*q,.34*(1-t*t)-.02,Math.sin(a)*q], aa = a+(r()-.5)*2;
        blade(g, spine(o, aa, .6+.8*r(), .10+.13*r(), 2, .5), .035, {rank:.1+.9*r(),rnd:r(),flex:0,tint:[.070,.092,.020].map(x => x*(.8+.9*r())),ao:[.5,1]})
      }
    return g.done()
  };
  return[mk(1),mk(0),mk(0)]
}
// one fallen or climbing leaf, base at the origin, length 1 along +x, upper side +y. The vertex shader curls it. The near model has a soft dark spot that the shader lays on the ground under it
export function leaf() {
  const mk = (nx,nz,sp) => {
    const g = new Geo, R = [];
    for (let i = 0;i <= nx;i++) {
      const row = [];
      for (let j = 0;j <= nz;j++) {
        const x = i/nx, z = j/nz*2-1;
        row.push(g.v([x,0,z*.5], [0,1,0], x/8, 1-(1-(z*.5+.5))/8, [0,0,0], 1, [0,.5,0,5], [1,1,1]))
      }
      R.push(row)
    }
    for (let i = 0;i < nx;i++)
      for (let j = 0;j < nz;j++) g.quad(R[i][j], R[i][j+1], R[i+1][j+1], R[i+1][j]);
    if (sp) {
      const c = [[-1,-1],[-1,1],[1,1],[1,-1]].map(([x,z]) => g.v([x,0,z], [0,1,0], x, z, [0,0,0], 1, [0,.5,0,6], [1,1,1]));
      g.quad(...c)
    }
    return g.done()
  };
  return[mk(4, 4, 1),mk(1, 2, 0),mk(1, 2, 0)]
}
// a cushion: a flat dome of radius 1. The shader gives it its size, its picture (fallen leaves or matted grass) and a ragged edge
export function pad() {
  const mk = (N,M) => {
    const g = new Geo, top = g.v([0,1,0], [0,1,0], 0, 0, [0,0,0], 1, [0,0,0,7], [1,1,1]);
    let last = null;
    for (let j = 1;j <= M;j++) {
      const t = j/M, row = [];
      for (let i = 0;i < N;i++) {
        const a = i/N*6.28319;
        row.push(g.v([Math.cos(a)*t,1-t*t,Math.sin(a)*t], [Math.cos(a)*t,1,Math.sin(a)*t], t, 0, [0,0,0], 1, [0,i/N,0,7], [1,1,1]))
      }
      if (!last)
        for (let i = 0;i < N;i++) g.tri(top, row[(i+1)%N], row[i]);
      else
        for (let i = 0;i < N;i++) {
          const k = (i+1)%N;
          g.quad(last[i], last[k], row[k], row[i])
        }
      last = row
    }
    return g.done()
  };
  return[mk(16, 4),mk(10, 2),mk(7, 1)]
}
// a fallen twig, 1 long along +x: crooked, thinner to its end, with two side shoots
export function twig() {
  const mk = (n,s,hi) => {
    const g = new Geo, r = rng(7), P = [];
    for (let i = 0;i <= n;i++) {
      const t = i/n;
      P.push([t*1.06-.03,.03*Math.sin(t*5)+.02*Math.sin(t*11),.055*Math.sin(t*4+1)+.02*Math.sin(t*13)])
    }
    stem(g, P, .022, .008, {sides:s,tint:[.150,.100,.066],ao:[1,1]});
    if (hi)
      for (const[f,z,l,e]of[[.38,1,.34,.35],[.62,-1,.26,.15]]) {
        const b = P[Math.round(f*n)], Q = [b];
        for (let i = 1;i <= 3;i++) {
          const t = i/3;
          Q.push([b[0]+l*t*.75,b[1]+l*t*e,b[2]+z*l*t*(.75-.2*t)])
        }
        stem(g, Q, .011, .005, {sides:3,tint:[.150,.095,.060],ao:[1,1]})
      }
    return g.done()
  };
  return[mk(7, 5, 1),mk(3, 3, 0),mk(2, 3, 0)]
}
// shrubs: bent stems from one foot, each ending in sprays; o: cells, number of stems, size, colour of the wood
function shrub(seed,o) {
  const mk = l_ => {
    const hi = l_ == 0, g = new Geo, r = rng(seed), C = [];
    const spr = (b,az,el,l,f) => C.push([b,az,el,l,f,r(),r(),(r()-.5)*2.2,r(),r()]);
    for (let i = 0;i < o.ns;i++) {
      const a = i*2.39996+r()*.9, L = o.h*(.62+.5*r()), e = o.el+(r()-.5)*.5,
        P = spine([Math.cos(a)*.05,-.06,Math.sin(a)*.05], a, e, L, 6, o.bend*(.5+r()), 0, (r()-.5)*.9), rk0 = i/o.ns;
      if (l_ < 2 && (hi || rk0 < .7))
        stem(g, P, .013*o.h, .0035*o.h, {sides:hi ? 5 : 3,rank:rk0*.5,rnd:r(),f1:L*.10,tint:o.wood,ao:[.35,.8]});
      else r();
      const at = f => {
        const m = Math.min(5.999, f*6), k = m|0;
        return lerp(P[k], P[Math.min(6, k+1)], m-k)
      }
      for (let j = 0;j < o.nk;j++) {
        const f = .22+.78*(j+.4*r())/(o.nk-1 || 1), b = at(Math.min(1, f)), sg = j%2 ? 1 : -1, az = a+sg*(1.35-.75*f)+(r()-.5)*.8,
          el = e*.45-.5*r()+.25*f, l = o.sp*(.70+.55*r())*(1-.25*f);
        // side twig: carries three sprays of its own, turned all ways
        const tl = o.h*(.30-.16*f)*(.7+.6*r()), Q = spine(b, az, el+.15, tl, 3, .35+.4*r(), 0, (r()-.5)*.8), tk = .36*r();
        if (hi)
          stem(g, Q, .0050*o.h, .0018*o.h, {sides:3,rank:.37+tk,rnd:r(),f0:b[1]*.10,f1:b[1]*.10+tl*.1,tint:o.wood.map(x => x*1.15),ao:[.5,.9]});
        else r()
        spr(Q[3], az, el-.1, l, f);
        spr(Q[1], az+sg*(.7+.6*r()), el+.5*(r()-.3), l*(.75+.3*r()), f*.8);
        if (r() < .6)
          spr(Q[2], az-sg*(.6+.7*r()), el+.4*(r()-.5), l*(.7+.3*r()), f*.9)
      }
    }
    C.forEach(([b,az,el,l,f,rn,q,tl,c,k2],i) => {
      const rank = ((i*.61803)%1);
      if (rank > [1,o.lo,o.lo*.45][l_]) return;
      const w = [1,1.45,2.1][l_]*l, P = spine(b, az, el, w, hi ? 3 : 2, .7+.5*q, 0, (rn-.5)*.5),
        out = nrm([b[0]+Math.cos(az)*.3,b[1]*.55+.25,b[2]+Math.sin(az)*.3]),
        rad = clamp(Math.hypot(b[0], b[1]-o.h*.35, b[2])/(o.h*.75)), kk = .72+.5*k2;
      card(g, P, nrm([-Math.sin(az),tl,Math.cos(az)]), w*.94, cell(o.c[c*o.c.length|0], 2, 2, 2), {rank:rank*LOK/o.lo,rnd:rn,f0:b[1]*.10,f1:b[1]*.10+l*.16,tint:[kk,kk,kk],ao:[mix(.26, .75, rad),mix(.50, 1, rad)],bn:out,bk:.55,kind:4,fold:hi ? .06 : 0})
    });
    return g.done()
  };
  return[mk(0),mk(1),mk(2)]
}
export const smoke = s => shrub(s+131, {ns:7,nk:7,h:1.0,el:1.12,bend:.55,sp:.29,c:[0,2],wood:[.15,.105,.085],lo:.40})
export const thorn = s => shrub(s+171, {ns:9,nk:6,h:1.0,el:.95,bend:1.05,sp:.27,c:[4,6],wood:[.17,.12,.095],lo:.40})
// bramble: long arching canes with three-part leaves
export function bramble(seed) {
  const mk = hi => {
    const g = new Geo, r = rng(seed+211), n = 7;
    for (let i = 0;i < n;i++) {
      const a = i*2.4+r(), L = .7+.8*r(), e = 1.0-.55*r(), bd = 1.7+.6*r(), rn = r(), P = spine([0,-.03,0], a, e, L, 9, bd, 0, (r()-.5)*1.2);
      stem(g, P, .0042, .0018, {sides:hi ? 4 : 3,rank:i/n*.4,rnd:rn,f1:L*.12,tint:[.19,.060,.042],ao:[.5,1]});
      const m = 13;
      for (let j = 1;j < m;j++) {
        const f = j/m*9, k = f|0, b = lerp(P[k], P[Math.min(9, k+1)], f-k), az = a+(j%2 ? 1 : -1)*(.95+.5*r()), l = (.085+.055*r())*(1-.35*j/m),
          el = .35-.9*r(), q = ((i*13+j)*.61803)%1, v = r(), t = .8+.4*r();
        if (!hi && q > .5) continue;
        card(g, spine(b, az, el, l*(hi ? 1 : 1.4), hi ? 3 : 2, .8), [-Math.sin(az),(r()-.5)*.9,Math.cos(az)], l*(hi ? .95 : 1.3), cell(4, 1), {rank:q*LOK/.5,rnd:rn,f0:L*.12*j/m,f1:L*.12*j/m+.02,fold:hi ? .08 : 0,ao:[.7,1],tint:[t,t,t],vary:v < .45 ? 1.125 : 0})
      }
    }
    return g.done()
  };
  return[mk(1),mk(0),mk(0)]
}
