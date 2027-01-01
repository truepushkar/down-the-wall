// THE WALL, laid brick by brick from track.js. Pure maths: runs in the worker (wall_worker.js), and in node too.
// Output: instance records of single bricks and stones per 12 m chunk + merged "shells" (mortar beds, joints, faces) per 48 m group.
import * as K from './track.js'
export const CL = 12, GL = 4, NC = Math.ceil(K.LEN/CL), NG = Math.ceil(NC/GL)
export const CATS = ['pave','laid','free']      // bricks of the walkway (cast no shadow of their own) | bricks and granite courses laid in the walls | everything seen from all sides: kerbs, treads, coping, loose bricks, rocks
export const CH = .105, BL = .39, TH = .40, CAP = .175                         // course height, brick module, parapet thickness, height of the coping
const J = .011, JP = .007, clamp = (x,a,b) => Math.min(b, Math.max(a, x)), sm = (a,b,x) => {
  x = clamp((x-a)/(b-a), 0, 1);
  return x*x*(3-2*x)
}, mix = (a,b,k) => a+(b-a)*k
export const hs = (a,b=0,c=0) => {
  let h = Math.imul(a|0, 374761393)^Math.imul(b|0, 668265263)^Math.imul(c|0, 2246822519);
  h = Math.imul(h^h>>>13, 1274126177);
  h = Math.imul(h^h>>>15, 2654435761);
  return((h^h>>>16)>>>0)/4294967296
}
export const vn2 = (x,y,c=0) => {
  const i = Math.floor(x), j = Math.floor(y);
  let f = x-i, g = y-j;
  f = f*f*(3-2*f);
  g = g*g*(3-2*g);
  return mix(mix(hs(i, j, c), hs(i+1, j, c), f), mix(hs(i, j+1, c), hs(i+1, j+1, c), f), g)
}
const fb = (x,y,c) => vn2(x, y, c)*.5+vn2(x*2.1+3, y*2.1, c+1)*.28+vn2(x*4.3, y*4.3+5, c+2)*.22
// ------------------------------------------------------------------ the two edges of the walkway: smoothed half width, arc length along each edge
// a made section (sections.js) has no yard, and galleries: the wall runs on under them (wall_gallery.js puts the vault on top)
const YARD = K.zone('yard'), GAL = K.TOWERS.filter(w => w.kind == 'gallery'), T = K.TOWERS.filter(w => w.kind != 'gallery'), Y0 = YARD ? YARD.a : 1e9, END = K.LEN-.45
export const RUNS = YARD ? T.map((w,i) => ({a:w.s1,b:i < T.length-1 ? T[i+1].s0 : END})) : [-1,...T.keys()].map(i => ({a:i < 0 ? 0 : T[i].s1,b:i < T.length-1 ? T[i+1].s0 : K.LEN-.02}))
const inGal = s => GAL.some(w => s >= w.s0 && s <= w.s1), parapet = (s,sd) => inGal(s) ? sd < 0 ? 1.12 : .85 : K.parapet(s, sd)
const HS = .1, NH = Math.ceil(K.LEN/HS)+2, runOf = new Int8Array(NH).fill(-1)
RUNS.forEach((r,k) => {
  for (let i = Math.ceil(r.a/HS);i*HS <= r.b;i++) runOf[i] = k
})
const HT = [-1,1].map(sd => {
  const a = new Float32Array(NH), k = new Float32Array(NH);
  for (let i = 0;i < NH;i++) k[i] = inGal(i*HS) ? 2.45 : K.half(Math.min(i*HS, K.LEN-.01), sd);
  for (let i = 0;i < NH;i++) {
    const q = runOf[i];
    if (q < 0) {
      a[i] = 2.45;
      continue
    }
    const lo = Math.ceil(RUNS[q].a/HS)+1, hi = Math.floor(RUNS[q].b/HS)-1;
    let v = 0;
    for (let j = -5;j <= 5;j++) v += k[clamp(i+j, lo, hi)];
    a[i] = clamp(v/11, k[clamp(i, lo, hi)]-.04, k[clamp(i, lo, hi)]+.04)
  }
  return a
})
export const hw = (s,sd) => {
  const a = HT[sd < 0 ? 0 : 1], f = clamp(s/HS, 0, NH-1.01), i = f|0;
  return a[i]+(a[i+1]-a[i])*(f-i)
}
const hd = (s,sd) => {
  const q = runOf[clamp(Math.round(s/HS), 0, NH-1)];
  const r = q < 0 ? {a:s-1,b:s+1} : RUNS[q], a = Math.max(r.a+.1, s-.2), b = Math.min(r.b-.1, s+.2);
  return b-a < .05 ? 0 : (hw(b, sd)-hw(a, sd))/(b-a)
}
const UT = [-1,1].map(sd => {
  const a = new Float64Array(NH);
  for (let i = 1;i < NH;i++) {
    const s = (i-.5)*HS, H = hw(s, sd);
    a[i] = a[i-1]+HS*Math.hypot(1-sd*H*K.curv(s), runOf[i] < 0 || runOf[i-1] < 0 ? 0 : (HT[sd < 0 ? 0 : 1][i]-HT[sd < 0 ? 0 : 1][i-1])/HS)
  }
  return a
})
const uOf = (s,sd) => {
  const a = UT[sd < 0 ? 0 : 1], f = clamp(s/HS, 0, NH-1.01), i = f|0;
  return a[i]+(a[i+1]-a[i])*(f-i)
}
const sOf = (u,sd) => {
  const a = UT[sd < 0 ? 0 : 1];
  let lo = 0, hi = NH-1;
  while (hi-lo > 1) {
    const m = lo+hi>>1;
    if (a[m] <= u) lo = m; else hi = m
  }
  return(lo+clamp((u-a[lo])/Math.max(1e-6, a[hi]-a[lo]), 0, 1))*HS
}
// a line on which a parapet stands: u = metres along it, off = metres outwards from its inner face
const edge = sd => ({
  sd,run:null,u:s => uOf(s, sd),s:u => sOf(u, sd),
  at(u,off,r) {
    const s = sOf(u, sd), H = hw(s, sd), d = hd(s, sd), c = 1-sd*H*K.curv(s);
    K.at(s, sd*H, O);
    let x = O.fx*c+O.rx*sd*d, z = O.fz*c+O.rz*sd*d, l = Math.hypot(x, z);
    x /= l;
    z /= l;
    r.tx = x;
    r.tz = z;
    r.nx = -z*sd;
    r.nz = x*sd;
    r.x = O.x+r.nx*off;
    r.z = O.z+r.nz*off;
    r.s = s;
    r.y = K.axisY(s);
    return r
  }
})
const cross = (s0,h) => ({
  sd:0,u:u => u,s:() => s0,
  at(u,off,r) {
    K.at(s0+off, u, r);
    r.tx = -r.rx;
    r.tz = -r.rz;
    const fx = r.fx, fz = r.fz;
    r.nx = fx;
    r.nz = fz;
    r.tx = r.rx;
    r.tz = r.rz;
    r.s = s0;
    r.y = K.axisY(s0);
    return r
  }
})
const O = {}
// ------------------------------------------------------------------ the torn edges at the gaps: how far the masonry is broken back at t metres right of the axis, d metres under the walkway
// distance to the nearest torn end: z metres, far = the side where one lands
export const gapAt = (s,o={}) => {
  o.z = 99;
  for (let i = 0;i < K.GAPS.length;i++) {
    const g = K.GAPS[i];
    const a = g.a-s, b = s-g.b;
    if (a >= 0 && a < o.z) {
      o.z = a;
      o.far = 0;
      o.i = i
    }
    if (b >= 0 && b < o.z) {
      o.z = b;
      o.far = 1;
      o.i = i
    }
  }
  return o
}
const GE = K.GAPS.map(g => [0,1].map(f => {
  const s = f ? g.b+.1 : g.a-.1;
  return[-hw(s, -1)-TH,hw(s, 1)+TH]
}))
export function rec(i,far,t,d) {
  const id = 500+i*20+far*10, [W0,W1] = GE[i][far], e = clamp(Math.min(t-W0, W1-t), 0, 9), k = Math.floor(d/CH), lane = sm(1.95, 1.2, Math.abs(t)), sd = t < 0 ? 0 : 1;
  const edge = .12+1.05*Math.pow(vn2(d*.55+3, sd*7, id), 1.4)+.42*(hs(k>>1, sd, id)-.5)+.25*sm(.8, .0, d),
    mid = .10+(1-lane)*(.10+.95*vn2(t*.9+5, 2.5, id+1))*sm(1.8, .0, d)+1.25*sm(.10, 1.7, d)*sm(7.5, 2.6, d)*(.65+.7*vn2(t*.7, d*.6, id+2))+.45*(vn2(t*1.9, d*1.7, id+3)-.5)*sm(.1, .8, d)
  return Math.max(.03, mix(edge, mid, sm(.15, 1.0, e)))
}
// ------------------------------------------------------------------ growing typed stores
class Buf{
  constructor(A,n,w) {
    this.A = A;
    this.w = w;
    this.a = new A(n*w);
    this.n = 0
  }
  need(k) {
    if ((this.n+k)*this.w > this.a.length) {
      const b = new this.A(Math.max(this.a.length*2, (this.n+k)*this.w));
      b.set(this.a);
      this.a = b
    }
  }
  out() {return this.a.slice(0, this.n*this.w)}
}
class Inst{
  constructor() {
    this.p = new Buf(Float32Array,256,3);
    this.q = new Buf(Int16Array,256,4);
    this.b = new Buf(Uint16Array,256,4);
    this.c = new Buf(Uint8Array,256,4);
    this.d = new Buf(Uint8Array,256,4);
    this.n = 0
  }
}
const u8 = x => x <= 0 ? 0 : x >= 1 ? 255 : x*255+.5|0
export class Shell{
  constructor(o) {
    this.o = o;
    this.p = new Buf(Float32Array,2048,3);
    this.k = new Buf(Int8Array,2048,4);
    this.t = new Buf(Float32Array,2048,2);
    this.c = new Buf(Uint8Array,2048,4);
    this.ix = {}
  }
  v(x,y,z,nx,ny,nz,u,w,a,b,c,d=0) {
    const n = this.p.n;
    for (const q of[this.p,this.k,this.t,this.c]) {
      q.need(1);
      q.n++
    }
    const P = this.p.a, N = this.k.a, U = this.t.a, C = this.c.a;
    P[n*3] = x-this.o[0];
    P[n*3+1] = y-this.o[1];
    P[n*3+2] = z-this.o[2];
    N[n*4] = nx*127;
    N[n*4+1] = ny*127;
    N[n*4+2] = nz*127;
    U[n*2] = u;
    U[n*2+1] = w;
    C[n*4] = u8(a);
    C[n*4+1] = u8(b);
    C[n*4+2] = u8(c);
    C[n*4+3] = u8(d);
    return n
  }
  L(k) {return this.ix[k] || (this.ix[k] = [])}
  q(k,a,b,c,d) {this.L(k).push(a, b, c, a, c, d)}
  // quad from vertex numbers, turned so that it agrees with the normal of its first corner
  quadI(k,a,b,c,d) {
    const V = this.p.a, N = this.k.a, A = a*3, B = b*3, D = c*3, x = (V[B+1]-V[A+1])*(V[D+2]-V[A+2])-(V[B+2]-V[A+2])*(V[D+1]-V[A+1]),
      y = (V[B+2]-V[A+2])*(V[D]-V[A])-(V[B]-V[A])*(V[D+2]-V[A+2]),
      z = (V[B]-V[A])*(V[D+1]-V[A+1])-(V[B+1]-V[A+1])*(V[D]-V[A]);
    x*N[a*4]+y*N[a*4+1]+z*N[a*4+2] > 0 ? this.q(k, a, b, c, d) : this.q(k, b, a, d, c)
  }
  // flat quad a b c d (counter-clockwise seen from outside), uv per corner, C=[wear,moss,occ] or per corner function
  quadN(k,W,U,m,ty,nx,ny,nz) {
    const[A,B,C] = W, x = (B[1]-A[1])*(C[2]-A[2])-(B[2]-A[2])*(C[1]-A[1]), y = (B[2]-A[2])*(C[0]-A[0])-(B[0]-A[0])*(C[2]-A[2]),
      z = (B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);
    x*nx+y*ny+z*nz < 0 ? this.quad(k, W[3], W[2], W[1], W[0], U[3], U[2], U[1], U[0], m, ty) : this.quad(k, W[0], W[1], W[2], W[3], U[0], U[1], U[2], U[3], m, ty)
  }
  quad(k,A,B,C,D,ua,ub,uc,ud,m,ty=0) {
    let x = (B[1]-A[1])*(D[2]-A[2])-(B[2]-A[2])*(D[1]-A[1]), y = (B[2]-A[2])*(D[0]-A[0])-(B[0]-A[0])*(D[2]-A[2]),
      z = (B[0]-A[0])*(D[1]-A[1])-(B[1]-A[1])*(D[0]-A[0]);
    const l = Math.hypot(x, y, z) || 1;
    x /= l;
    y /= l;
    z /= l;
    const i = [];
    for (const[p,u]of[[A,ua],[B,ub],[C,uc],[D,ud]]) {
      const c = typeof m == 'function' ? m(p) : m;
      i.push(this.v(p[0], p[1], p[2], x, y, z, u[0], u[1], c[0], c[1], c[2], ty))
    }
    this.q(k, ...i)
  }
}
// ------------------------------------------------------------------ state of one build
export function generate({lamps=null,ground=null,gaps=null,only=null,log=() => {}}={}) {
  const org = Array.from({length:NC}, (_,i) => {
    const s = Math.min((i+.5)*CL, K.LEN-.1), p = K.at(s);
    return[p.x,K.axisY(s),p.z]
  })
  const I = CATS.map(() => Array.from({length:NC}, () => null)), S = Array.from({length:NG}, (_,g) => new Shell(org[Math.min(NC-1, g*GL+2)]))
  const ck = s => clamp(Math.floor(s/CL), 0, NC-1), sh = s => S[ck(s)/GL|0]
  let seq = 0
  // one brick: chunk by s, centre, X = along, Y = outward (visible) direction, half sizes, wear/moss/occlusion, corner radius, taper of the top, damage 0..1, flags 64 = sides are visible, 128 = rock
  // kind: 0 brick, 1 paver, 2 granite. seed: 12 bits; bricks of the flat faces take it from their place, so that the shader of the far view finds the same brick there
  const KD = [1,0,2];
  function put(cat,s,x,y,z,ax,ay,az,bx,by,bz,hx,hy,hz,w,m,o,rr=.006,tp=0,dm=0,fl=0,kind=KD[cat],seed=-1) {
    if (hx < .012 || hy < .004 || hz < .008) return;
    const c = ck(s), A = I[cat], q = A[c] || (A[c] = new Inst), g = org[c];
    for (const k of['p','q','b','c','d']) {q[k].need(1)}
    const n = q.n++;
    for (const k of['p','q','b','c','d']) q[k].n++
    const cx = ay*bz-az*by, cy = az*bx-ax*bz, cz = ax*by-ay*bx, t = ax+by+cz;
    let X, Y, Z, W
    if (t > 0) {
      const r = Math.sqrt(1+t)*2;
      W = r/4;
      X = (bz-cy)/r;
      Y = (cx-az)/r;
      Z = (ay-bx)/r
    } else if (ax > by && ax > cz) {
      const r = Math.sqrt(1+ax-by-cz)*2;
      W = (bz-cy)/r;
      X = r/4;
      Y = (bx+ay)/r;
      Z = (cx+az)/r
    } else if (by > cz) {
      const r = Math.sqrt(1+by-ax-cz)*2;
      W = (cx-az)/r;
      X = (bx+ay)/r;
      Y = r/4;
      Z = (cy+bz)/r
    } else {
      const r = Math.sqrt(1+cz-ax-by)*2;
      W = (ay-bx)/r;
      X = (cx+az)/r;
      Y = (cy+bz)/r;
      Z = r/4
    }
    if (seed < 0) seed = Math.floor(hs(seq++, cat, 77)*4095+.5)
    q.p.a.set([x-g[0],y-g[1],z-g[2]], n*3);
    q.q.a.set([X*32767,Y*32767,Z*32767,W*32767], n*4);
    q.b.a.set([hx*32767,hy*32767,hz*32767,Math.round(seed/4095*65535)], n*4)
    q.c.a.set([u8(w),u8(m),u8(o),255], n*4);
    q.d.a.set([kind+fl,u8(rr/.1),u8(tp),u8(dm)], n*4)
  }
  // the same with a small random turn, basis from two vectors
  const B = [0,0,0,0,0,0];
  function skew(ax,ay,az,bx,by,bz,e1,e2,e3) {
    const cx = ay*bz-az*by, cy = az*bx-ax*bz, cz = ax*by-ay*bx;
    let X = ax+e1*bx+e2*cx, Y = ay+e1*by+e2*cy, Z = az+e1*bz+e2*cz, l = 1/Math.hypot(X, Y, Z);
    X *= l;
    Y *= l;
    Z *= l;
    let P = bx+e3*cx, Q = by+e3*cy, R = bz+e3*cz;
    const d = P*X+Q*Y+R*Z;
    P -= d*X;
    Q -= d*Y;
    R -= d*Z;
    l = 1/Math.hypot(P, Q, R);
    B[0] = X;
    B[1] = Y;
    B[2] = Z;
    B[3] = P*l;
    B[4] = Q*l;
    B[5] = R*l;
    return B
  }
  const rnd = (a,b,c) => hs(a, b, c)-.5
  // ================================================================ surface of the walkway: colours, holes
  const parH = (s,sd) => {
    const p = parapet(s, sd);
    return p > 5 ? 1.1 : p
  }
  const HEAPS = K.OBST.filter(o => o.kind == 'rubble' || o.kind == 'cart'), GQ = {}, C3 = [0,0,0];
  function dc(s,t) {
    const HL = hw(s, -1), HR = hw(s, 1), dl = Math.max(.02, t+HL), dr = Math.max(.02, HR-t), r = K.ruin(s), a = parH(s, -1), b = parH(s, 1),
      oc = .5*(dl/Math.hypot(dl, a)+dr/Math.hypot(dr, b)), n = fb(s*.31, t*.6, 11);
    let du = 0;
    for (const o of HEAPS) {
      const d = Math.abs(s-o.s);
      if (d < 3)
        du = Math.max(du, .85*sm(o.r+.75, o.r-.05, Math.hypot(d, t-o.t)+(fb(s*2.1, t*2.1, 19)-.5)*.6))
    }
    gapAt(s, GQ);
    if (GQ.z < 5)
      du = Math.max(du, .5*sm(4.5, .5, GQ.z)*(.4+.6*sm(.7, 1.6, Math.abs(t))));
    C3[0] = clamp(.06+.55*sm(.55, 2.1, Math.abs(t))+r*.40+(n-.5)*.75+du, 0, 1);
    C3[1] = clamp((.75*Math.exp(-dl/.30)+.45*Math.exp(-dr/.22)+r*.30)*sm(.30, .62, fb(s*.5, t*.9, 17))*1.3+.10*sm(.6, .8, n), 0, 1);
    C3[2] = clamp(.18+.9*oc, .3, 1);
    return C3
  }
  const gmiss = (s,t) => {
      gapAt(s, GQ);
      return GQ.z > 3.4 ? 0 : sm(3.4, .4, GQ.z)*(.10+.80*sm(.75, 1.7, Math.abs(t)))*(.55+.9*vn2(s*1.3, t*1.3, 31))
    },
    miss = (s,t) => Math.max(gmiss(s, t), miss0(s, t)),
    miss0 = (s,t) => {
      const r = K.ruin(s);
      if (r < .04) return 0;
      const f = .6*vn2(s*.45, t*.55+9, 5)+.4*vn2(s*1.6, t*1.7+30, 6), h = 1-.45*r-.05*sm(2.6, 1.2, Math.abs(t))*-1;
      return sm(h-.06, h+.06, f)
    }
  const stepRuns = [];
  for (const q of K.STEPS) {
    const l = stepRuns[stepRuns.length-1];
    if (l && Math.abs(l.b-q.a) < 1e-6) {
      l.b = q.b;
      l.q.push(q)
    } else stepRuns.push({a:q.a,b:q.b,q:[q]})
  }
  const ramps = [];
  {
    for (const r of RUNS) {
      let a = r.a;
      const cut = [...stepRuns.map(x => [x.a,x.b]),...K.GAPS.map(g => [g.a,g.b]),...GAL.map(w => [w.s0,Math.min(w.s1, r.b)])].filter(x => x[0] >= r.a && x[1] <= r.b).sort((p,q) => p[0]-q[0]);
      for (const c of cut) {
        if (c[0]-a > .02) ramps.push({a,b:c[0]});
        a = c[1]
      }
      if (r.b-a > .02) ramps.push({a,b:YARD && r === RUNS[RUNS.length-1] ? r.b+.3 : r.b})
    }
  }
  const kerbed = s => K.ruin(s) < .22 && s < Y0-.5, KW = .30
  // one row of paving bricks across the walkway: from arc sa to sb, flat (stairs) or on the slope
  function paveRow(sa,sb,y,id,o={}) {
    const sc = (sa+sb)/2, p = sb-sa, kb = kerbed(sc) && !o.noKerb ? KW : 0, HL = -hw(sc, -1)+kb+.003, HR = hw(sc, 1)-kb-.003,
      sl = y === null ? (K.axisY(sb-.001)-K.axisY(sa+.001))/(p-.002) : 0, c = 1/Math.sqrt(1+sl*sl), r = K.ruin(sc), kv = K.curv(sc),
      off = ((id&1)*.5+hs(id, 1, 1)*.16)*.385;
    let P = [];
    for (let t = Math.floor((HL-off)/.385)*.385+off;t < HR;t += .385) {
      const a = Math.max(HL, t), b = Math.min(HR, t+.385);
      if (b-a > .03) P.push([a,b,Math.round((t-off)/.385)])
    }
    if (P.length > 1 && P[0][1]-P[0][0] < .11) {
      P[1][0] = P[0][0];
      P.shift()
    }
    {
      const l = P.length;
      if (l > 1 && P[l-1][1]-P[l-1][0] < .11) {
        P[l-2][1] = P[l-1][1];
        P.pop()
      }
    }
    // old repairs: here and there two half bricks lie in the place of a whole one, or two rows were patched with narrow ones
    const L = [];
    for (const q of P) {
      const h = hs(id, q[2], 12), pt = vn2(sc*.33, (q[0]+q[1])*.35+4, 14) > .74;
      if (q[1]-q[0] > .30 && (h < .045+r*.10 || pt)) {
        const m = q[0]+(q[1]-q[0])*(pt ? .5 : .36+.28*hs(id, q[2], 13));
        L.push([q[0],m,q[2],1], [m,q[1],q[2]+5000,1])
      } else L.push(q)
    }
    P = L
    gapAt(sc, GP);
    K.at(sc, 0, O);
    const fx = O.fx, fz = O.fz, rx = O.rx, rz = O.rz, x0 = O.x, z0 = O.z, yy = y === null ? K.axisY(sc) : y
    for (let i = 0;i < P.length;i++) {
      const[a,b,I0] = P[i], t = (a+b)/2, h1 = hs(id, I0, 1), h2 = hs(id, I0, 2);
      if (GP.z < 2.2 && GP.z-p*.5 < rec(GP.i, GP.far, t, .03)+.02) continue;
      const ms = miss(sc, t);
      if (ms > .05 && h1 < ms*1.02) continue;
      const lone = h1 > 1-.003-r*.05;
      if (lone && Math.abs(t) > .3) continue
      const lane = sm(1.7, 1.1, Math.abs(t)), cf = 1-t*kv, D = dc(sc, t), am = 1+r*1.8*(1-lane*.65)+Math.min(1.5, ms*4)*(1-lane*.5)
      const dy = -.0075*Math.exp(-(t*t)/.8)+rnd(id, I0, 3)*.0065*am+(vn2(sc*.55, t*.6, 8)-.5)*.009-Math.min(.024, ms*.045)*(1-lane*.6)*(.4+hs(id, I0, 15)),
        q = skew(rx, 0, rz, -fx*sl*c, c, -fz*sl*c, rnd(id, I0, 4)*.018*am, rnd(id, I0, 5)*.014*am, rnd(id, I0, 6)*.030*am), hy = .045
      const br = h2 < .035+r*.30 ? .5+.5*hs(id, I0, 7) : h2*.42;
      put(0, sc, x0+rx*t-q[3]*hy, yy+dy-hy, z0+rz*t-q[5]*hy, q[0], q[1], q[2], q[3], q[4], q[5], (b-a-JP-.004*hs(id, I0, 16))/2, hy, (p/c*cf-JP-.004*hs(id, I0, 17))/2, D[0]+rnd(id, I0, 8)*.30, D[1], D[2]*(o.oc || 1), .0032+.0035*h1*h1+r*.003+(h2 > .9 ? .004 : 0), 0, br, 0, 1, y === null && I0 < 5000 ? Math.floor(hs(I0, id&1023, 6)*4095) : -1)
    }
  }
  // nothing lies on thin air at the torn edges
  const GP = {},
    firm = (s,t) => {
      gapAt(s, GP);
      return GP.z > 2.5 || GP.z > rec(GP.i, GP.far, clamp(t, GE[GP.i][GP.far][0]+.01, GE[GP.i][GP.far][1]-.01), .03)+.16
    },
    looseOn = (s,t,...a) => firm(s, t) && loose(s, t, ...a), rockOn = (s,t,...a) => firm(s, t) && rock(s, t, ...a)
  // a line of long dressed stones along both edges of the walkway
  function kerbs(a,b,y,id) {
    const n0 = Math.floor(a);
    for (const sd of[-1,1]) {
      let s = a, i = 0;
      while (s < b-.01) {
        const cv = Math.abs(K.curv((a+b)/2)), L = (.62+.62*hs(id*7+i, sd+3, 9))*(cv > .02 ? .6 : 1);
        let e = s+L;
        if (b-e < .3) e = b;
        const sc = (s+e)/2, H = hw(sc, sd), t = sd*(H-KW/2), sl = y === null ? K.slope(sc) : 0, c = 1/Math.sqrt(1+sl*sl);
        K.at(sc, t, O);
        const q = skew(O.fx*c, sl*c, O.fz*c, -O.fx*sl*c, c, -O.fz*sl*c, rnd(id+i, sd, 1)*.008, rnd(id+i, sd, 2)*.01, rnd(id+i, sd, 3)*.02),
          D = dc(sc, t), yy = (y === null ? K.axisY(sc) : y)-.002+rnd(id+i, sd, 4)*.010;
        put(2, sc, O.x-q[3]*.07, yy-.07, O.z-q[5]*.07, q[0], q[1], q[2], q[3], q[4], q[5], ((e-s)*(1-t*K.curv(sc))/c-J)/2, .07, (KW-J)/2, D[0]*.9, D[1], D[2], .008+.008*hs(id+i, sd, 5), 0, .2+.5*hs(id+i, sd, 6));
        s = e;
        i++
      }
    }
  }
  // shell under the paving: mortar, grit, bare earth
  function deckShell(a,b) {
    const r0 = K.ruin(a), r1 = K.ruin(b), r = Math.max(r0, r1, K.ruin((a+b)/2));
    gapAt(a, GQ);
    const za = GQ.z;
    gapAt(b, GQ);
    const zb = Math.min(za, GQ.z), wild = r > .25 || zb < 4;
    const ds = zb < 4 ? .22 : wild ? .3 : Math.abs(K.curv((a+b)/2)) > .02 ? .45 : .8, n = Math.max(1, Math.round((b-a)/ds)), W = Math.max(hw(a, -1), hw(b, -1));
    const fr = wild ? [0,.06,.14,.22,.3,.38,.46,.54,.62,.7,.78,.86,.94,1] : W > 4 ? [0,.05,.12,.25,.4,.5,.6,.75,.88,.95,1] : [0,.055,.16,.32,.5,.68,.84,.945,1];
    const G = sh((a+b)/2), k = 'd'+ck((a+b)/2), gq = {};
    let pr = null
    for (let i = 0;i <= n;i++) {
      const s = clamp(a+(b-a)*i/n, a+1e-4, b-1e-4), HL = -hw(s, -1), HR = hw(s, 1), y = K.axisY(s), sl = K.slope(s), c = 1/Math.hypot(1, sl), row = [];
      K.at(s, 0, O);
      const x0 = O.x, z0 = O.z, rx = O.rx, rz = O.rz, fx = O.fx, fz = O.fz;
      gapAt(s, gq)
      for (let j = -1;j <= fr.length;j++) {
        const t = j < 0 ? HL-TH : j == fr.length ? HR+TH : mix(HL, HR, fr[j]), m = miss(s, t), D = dc(s, clamp(t, HL+.05, HR-.05));
        const pz = j < 0 || j == fr.length ? ((parapet(s, j < 0 ? -1 : 1) == 0) ? 1 : 0) : 0;
        let u = -.0068-.0045*vn2(s*2.1, t*2.3, 25)-.0045*r+.007*sm(.1, .7, m)+(m > .05 ? (fb(s*2.3, t*2.3, 21)-.5)*.020*m : 0);
        if (pz) u = (fb(s*1.1, t*2, 23)-.45)*.10
        let e = 0;
        if (gq.z < 2.4) {
          const q = rec(gq.i, gq.far, t, .03);
          if (gq.z < q) e = (gq.far ? 1 : -1)*(q-gq.z);
          u -= .10*sm(q+.35, q, gq.z)
        }
        const ye = (e ? K.axisY(clamp(s+e, 0, K.LEN)) : y)+u;
        row.push(G.v(x0+rx*t+fx*e, ye, z0+rz*t+fz*e, -fx*sl*c, c, -fz*sl*c, t, s+e, m > .1 ? 1 : D[0], Math.max(D[1], pz*.5), D[2]*(e ? .6 : 1), (.36+.62*Math.max(sm(.05, .45, m), sm(.35, .8, r)*.6, pz, e ? 1 : 0))*.498))
      }
      if (pr)
        for (let j = 0;j < row.length-1;j++) G.q(k, pr[j], pr[j+1], row[j+1], row[j]);
      pr = row
    }
  }
  // rocks and crumbs lying on bare earth
  const rock = (s,t,y,z,id,lay=.35) => {
    K.at(s, t, O);
    const q = skew(1, 0, 0, 0, 1, 0, rnd(id, 1, 1)*2, rnd(id, 1, 2)*3, rnd(id, 1, 3)*2), a = z*(.8+.5*hs(id, 4)), b = z*(.55+.4*hs(id, 5)), c = z*(.7+.4*hs(id, 6));
    put(2, s, O.x, y+b*(1-2*lay), O.z, q[0], q[1], q[2], q[3], q[4], q[5], a, b, c, .5+.5*hs(id, 7), .25*hs(id, 8), .85, Math.min(a, b, c)*.9, 0, hs(id, 9), 192)
  }
  const loose = (s,t,y,id,fr=1) => {
    K.at(s, t, O);
    const an = hs(id, 1)*6.283, x = Math.cos(an), z = Math.sin(an), up = hs(id, 2) < .75,
      q = skew(x, 0, z, up ? 0 : -z, up ? 1 : 0, up ? 0 : x, rnd(id, 3)*.25, rnd(id, 4)*.1, rnd(id, 5)*.22),
      L = (hs(id, 6) < .5*fr ? .19 : .10+.05*hs(id, 7)), hy = up ? .046 : .09, hz = up ? .09 : .046;
    put(2, s, O.x, y+hy*.82, O.z, q[0], q[1], q[2], q[3], q[4], q[5], L, hy, hz, .5+.4*hs(id, 8), .2*hs(id, 9), .8, .010, 0, L < .18 ? .95 : .35+.5*hs(id, 10), 64, 0)
  }
  // ---------------------------------------------------------------- ramps
  if (!only || only.deck) {
    ramps.forEach((g,gi) => {
      const n = Math.max(1, Math.round((g.b-g.a)/.196)), p = (g.b-g.a)/n;
      for (let i = 0;i < n;i++) paveRow(g.a+i*p, g.a+(i+1)*p, null, gi*4096+i)
      let a = g.a;
      while (a < g.b-.01) {
        let b = Math.min(g.b, (Math.floor(a/CL+1e-6)+1)*CL);
        deckShell(a, b);
        a = b
      }
      for (let s = g.a;s < g.b-.01;) {
        let e = Math.min(g.b, (Math.floor(s/6+1e-6)+1)*6);
        const k = kerbed(s+.01) && kerbed(e-.01);
        if (k) kerbs(s, e, null, (s*10|0)+gi);
        s = e
      }
      for (let i = 0, s = g.a+.1;s < g.b-.1;s += .13,i++) {
        const q = gapAt(s, GQ);
        if (q.z > 9 || q.z < .9) continue;
        const id = (s*100|0)*7+3, e = hs(id, 1) < .5 ? -1 : 1, pr = (q.far ? .42 : .30)*sm(9, 3, q.z);
        if (hs(id, 2) < pr)
          looseOn(s, e*(hw(s, e)-.12-.62*hs(id, 3)**1.6), K.axisY(s)-.008, id*3, .8);
        else if (hs(id, 4) < pr*1.4)
          rockOn(s, e*(hw(s, e)-.05-.9*hs(id, 5)**1.4), K.axisY(s)-.005, .012+.05*hs(id, 6)**2, id*3+1, .5)
      }
      for (let i = 0, s = g.a+.1;s < g.b-.1;s += .11,i++) {
        const r = K.ruin(s);
        if (r < .05) continue;
        const id = (s*100|0)*3+1, HL = hw(s, -1), HR = hw(s, 1);
        for (let j = 0;j < 3;j++) {
          const t = mix(-HL, HR, hs(id, j, 1)), m = miss(s, t);
          if (hs(id, j, 2) < m*.75) {
            const big = hs(id, j, 3)**3, l = Math.abs(t) < 1.25;
            rockOn(s, t, K.axisY(s)-.006, l ? .010+.016*big : .014+.05*big, id*3+j, l ? .62 : .4)
          }
        }
        const e = hs(id, 5) < .5 ? -1 : 1;
        if (parapet(s, e) < .75 && hs(id, 6) < r*.55) {
          const t = e*(hw(s, e)-.30*hs(id, 7)**1.5+.10);
          looseOn(s, t, K.axisY(s)-.01, id*5)
        } else if (parapet(s, e) == 0 && gapAt(s, GQ).z > rec(GQ.i, GQ.far, e*2.3, .03)+.1 && hs(id, 8) < .55)
          rockOn(s, e*(hw(s, e)+.05+.3*hs(id, 9)), K.axisY(s), .03+.07*hs(id, 10)**2, id*5+2)
      }
    })
  }
  // ---------------------------------------------------------------- stairs
  const stone = (z,i) => {
    const n = z.tag, v = vn2(i*.41, z.a, 31)*.75+hs(i, 31)*.25;
    return v < (n == 'firstStairs' || n == 'runup' || n == 'valleyStairs' ? .72 : n == 'skyStair' ? .36 : .48)
  }
  if (!only || only.deck)
    stepRuns.forEach((R,ri) => {
      const L = R.q.length;
      for (let i = 0;i < L;i++) {
        const q = R.q[i], tr = q.b-q.a, sc = (q.a+q.b)/2, yn = i < L-1 ? R.q[i+1].y : K.axisY(q.b+.01), rise = Math.max(.03, q.y-yn),
          id = 90000+ri*4000+i, r = K.ruin(sc), z = K.zoneAt(sc);
        let nd = Math.min(tr, .315);
        if (tr-nd < .09) nd = tr;
        const HL = hw(q.b, -1), HR = hw(q.b, 1), sb = q.b-nd/2+.006
        K.at(sb, 0, O);
        const fx = O.fx, fz = O.fz, rx = O.rx, rz = O.rz, x0 = O.x, z0 = O.z, isS = stone(z, id) && rise > .09
        const lay = (t0,t1,y,hh,dp,ds,j,cat,o) => {
          const t = (t0+t1)/2, lane = sm(1.75, 1.2, Math.abs(t)), st = cat == 2, D = dc(sb, t),
            side = (vn2(sc*.21, t < 0 ? 3.3 : 7.7, 41)-.5)*.02*(1-lane), dy = rnd(id, j, 2)*mix(.022, .006, lane)+side-.003*lane,
            e = q => rnd(id, j, q), w = skew(rx, 0, rz, 0, 1, 0, e(3)*mix(.02, .006, lane)*(1+r), e(4)*.012*(1+r), e(5)*.012);
          const hx = (t1-t0-(st ? J : JP+.002))/2;
          put(cat, sb, x0+rx*t+fx*ds-w[3]*hh, y+dy-hh, z0+rz*t+fz*ds-w[5]*hh, w[0], w[1], w[2], w[3], w[4], w[5], hx, hh, dp+(st ? .006*hs(id, j, 33) : 0), D[0]*.8+e(6)*.3, D[1]*.8+.06, D[2]*o.oc, o.rr+(st ? .005*lane : .003*lane), st ? mix(.30+.55*hs(id, j, 32), .12, lane) : 0, o.dm+(hs(id, j, 7) < .06+r*.4 ? .5 : 0), 64)
        }
        const cutUp = (A,B,o,m) => {
          const L = [];
          for (let t = -HL+o-m;t < HR;t += m) {
            const a = Math.max(A, t), b = Math.min(B, t+m);
            if (b-a < .004) continue;
            L.push([a,b])
          }
          for (let i = 0;i < L.length;i++)
            if (L[i][1]-L[i][0] < .085 && L.length > 1) {
              if (i) L[i-1][1] = L[i][1]; else L[1][0] = L[0][0];
              L.splice(i--, 1)
            }
          return L
        }
        const heads = (A,B,rise) => {
          const two = rise > .13, h1 = two ? .094 : rise+.03, m = .192, o = (hs(id, 1)-.5)*m;
          let j = Math.round(A*50)&1023;
          for (const[a,b]of cutUp(A, B, o, m)) {
            j++;
            if (r > .2 && hs(id, j, 9) < r*.07 && a*b > 0 && Math.min(Math.abs(a), Math.abs(b)) > 1.35) continue;
            lay(a, b, q.y, h1/2, (nd-.004)/2, 0, j, 0, {rr:.007+.006*hs(id, j, 8),dm:.42*hs(id, j, 10),oc:1})
          }
          if (two) {
            j = 1500;
            for (const[a,b]of cutUp(A, B, o, .385)) {
              j++;
              lay(a, b, q.y-.105, (rise-.105+.03)/2, nd/2-.012, -.006, j, 0, {rr:.006,dm:.4*hs(id, j, 10),oc:.7})
            }
          }
        }
        if (isS) {
          let t = -HL, j = 0;
          while (t < HR-.01) {
            let e = t+.55+.75*hs(id, j, 1);
            if (HR-e < .35) e = HR;
            const c = (t+e)/2;
            if (hs(id, j, 34) < .09) heads(t, e, rise);
            else if (!(r > .2 && hs(id, j, 9) < r*.10 && t*e > 0 && Math.min(Math.abs(t), Math.abs(e)) > 1.35))
              lay(t, e, q.y, (rise+.05)/2, (nd-.004)/2, 0, j, 2, {rr:.007+.007*hs(id, j, 8),dm:.45*hs(id, j, 10),oc:1});
            t = e;
            j++
          }
        }
      else heads(-HL, HR, rise)
        const rest = tr-nd;
        if (rest > .05) {
          const n = Math.max(1, Math.round(rest/.196)), p = rest/n;
          for (let k = 0;k < n;k++)
            paveRow(q.a+k*p, q.a+(k+1)*p, q.y+.002, id*3+k, {noKerb:1,oc:k == 0 ? .80 : 1})
        }
        // bed under the tread and behind the riser
        const G = sh(sc), k = 'd'+ck(sc), W = [-HL-TH,-HL+.02,-HL*.6,0,HR*.6,HR-.02,HR+TH], P = (s,t,y) => {
          K.at(s, t, O);
          return[O.x,y,O.z]
        };
        for (let j = 0;j < 6;j++) {
          const a = W[j], b = W[j+1], s0 = q.a-.03, s1 = q.b-.03, y = q.y-.010, y1 = yn-.010, D = dc(sc, clamp((a+b)/2, -HL+.1, HR-.1)), c = [D[0],D[1],D[2]];
          G.quad(k, P(s0, a, y), P(s0, b, y), P(s1, b, y), P(s1, a, y), [a,s0], [b,s0], [b,s1], [a,s1], c, (.36+.4*sm(.2, .8, r))*.498);
          G.quad(k, P(s1, a, y), P(s1, b, y), P(s1, b, y1-.02), P(s1, a, y1-.02), [a+sc*.37,0], [b+sc*.37,0], [b+sc*.37,-rise], [a+sc*.37,-rise], [c[0],c[1]*.4,c[2]*.75], 0)
        }
        if (r > .2)
          for (let j = 0;j < 4;j++)
            if (hs(id, j, 60) < r*.22) {
              const sd = hs(id, j, 61) < .5 ? -1 : 1, t = sd*(hw(sc, sd)-.32*hs(id, j, 62)-.05), s = mix(q.a+.05, q.b-.1, hs(id, j, 63));
              hs(id, j, 64) < .45 ? looseOn(s, t, q.y-.01, id*7+j) : rockOn(s, t, q.y-.005, .02+.06*hs(id, j, 65)**2, id*7+j)
            }
      }
    // foot of the riser at the very top of the flight
    })
  log('deck')
  // ================================================================ parapets
  // vertical masonry between s-stations: segments {a,b (u), k1 = first empty course, cap, hole, rn = ruin}
  const pa = {}, pb = {}
  const dkY = (s) => {
    const y = K.deckY(s);
    return y < -500 ? K.axisY(s) : y
  }
  const DR = [[],[]];
  for (let c = 0;c < 220;c++)
    if (hs(c, 74) < .42) {
      const u = c*9+1.2+6.6*hs(c, 75), s = sOf(u, -1);
      if (s < K.LEN-3) DR[0][c] = [u,K.axisY(s)-.30-1.2*hs(c, 76)**2,1.4+2.6*hs(c, 77)]
    }
  // broken height of a parapet of full height `prof` at s
  function crumble(s,sd,prof) {
    const p = parapet(s, sd), full = sd < 0 ? 1.12 : .85, r = K.ruin(s), i = Math.round(s/.39);
    gapAt(s, GQ);
    const z = GQ.z, far = GQ.far;
    if (p == 0) {
      if (z < 1.6 && z < rec(GQ.i, far, sd*2.6, .0)+.25) return -1;
      return hs(i, sd+2, 51) < .30 ? .10 : hs(i, sd+2, 52) < .10 ? .2 : -.05
    }
    if (p > 5) return prof
    let q = 9;
    for (let d = .2;d <= 1.8;d += .2)
      if (parapet(s-d, sd) == 0 || parapet(s+d, sd) == 0) {
        q = d;
        break
      }
    const f = p/full;
    let h = prof*f+(vn2(s*.62, sd*5+9, 52)-.5)*1.05*r+(vn2(s*2.3, sd*5+2, 53)-.5)*.45*r
    // the last metres before a gap: down in ragged steps to a low stub; on the far side a tall piece is left standing
    if (z < 12) {
      const st = (vn2(Math.floor(s/.74)*1.7, sd*3+5, 55)-.5)*.62+(hs(i, sd+4, 56)-.5)*.24;
      if (far) {
        const e = z < 5.2 ? mix(.35, sd < 0 ? 1.95 : 1.62, sm(1.5, 2.5, z)*sm(5.4, 4.1, z)) : mix(.50, 1.45, sm(5.6, 11, z));
        h = z < 5.2 ? Math.min(sd < 0 ? 2.05 : 1.75, e+st*.55) : Math.min(h, e+st*.7)
      }
      else h = Math.min(h, mix(.36, 1.5, sm(3.4, 10.5, z))+st*sm(1.8, 4, z));
      h = Math.max(h, .24)
    }
    else if (q < 2) h = Math.min(h, q*.75+(vn2(s*2.3, sd*5+31, 54)-.35)*.45);
    return z < 12 ? h : Math.min(prof, h)
  }
  function segsFor(sd,run) {
    const L = [], E = edge(sd), add = (a,b,h,cap,hole) => {
      if (b-a > .02) L.push({a,b,h,cap,hole})
    }
    const cut = (a,b,prof,hole) => {
      const mid = (a+b)/2, r = K.ruin(mid);
      let z = gapAt(mid, GQ).z < 12;
      for (let d = a-1.9;d <= b+1.9;d += .3)
        if (parapet(clamp(d, run.a+.21, run.b-.21), sd) == 0) z = true
      if (r < .06 && !z) {
        add(a, b, prof(mid), 1, hole);
        return
      }
      const n = Math.max(1, Math.round((b-a)/.37)), d = (b-a)/n;
      let l = null;
      for (let i = 0;i < n;i++) {
        const s = a+(i+.5)*d, h = prof(s), c = crumble(s, sd, h), full = c > h-.05 && r < .35 && c <= h+.02;
        const x = {a:a+i*d,b:a+(i+1)*d,h:c,cap:full ? 1 : 0,hole:hole && c > .85 && r < .5 ? hole : null,rn:1};
        L.push(x)
      }
    }
    const yOf = (s0,h) => s => h
    if (sd < 0) {
      const M = K.MERLON, o = K.OPEN/2;
      for (let m = Math.floor(run.a/M)-1;m*M < run.b+M;m++) {
        const c = (x) => clamp(x, run.a, run.b), a = c(m*M-o), b = c(m*M+o), e = c((m+1)*M-o);
        if (b-a > .02) cut(a, b, () => .78);
        if (e-b > .02) {
          const sl = Math.abs(K.slope((b+e)/2)), n = sl > .46 ? 3 : sl > .24 ? 2 : 1, wd = (e-b)/n;
          const hc = (m+.5)*M, hole = e-b > 1.5 && K.ruin(hc) < .6 ? {a:hc-.13,b:hc+.13,lo:.26,hi:.56} : null;
          for (let i = 0;i < n;i++)
            cut(b+i*wd, b+(i+1)*wd, () => 1.45, n == 1 ? hole : n == 3 && i == 1 ? hole : n == 2 && i == 1 ? {...(hole || {}),a:b+wd*1.5-.13,b:b+wd*1.5+.13,none:!hole} : null)
        }
      }
    }
    else {
      let s = run.a;
      while (s < run.b-.05) {
        const sl = Math.abs(K.slope(s+.6)), l = sl < .10 ? 2.6 : sl < .22 ? 1.3 : sl < .42 ? .8 : .6;
        let e = s+l;
        if (run.b-e < l*.5) e = run.b;
        const cx = Math.floor(uOf((s+e)/2, 1)/9),
          dr = e-s > .75 && !DR[1][cx] && hs(cx, 71) < .55 && K.ruin(s) < .3 && uOf((s+e)/2, 1)-cx*9 > 1 && uOf((s+e)/2, 1)-cx*9 < 8 && hs(s*10|0, 73) < .5 && gapAt(s, GQ).z > 13 ? {a:(s+e)/2-.11,b:(s+e)/2+.11,lo:-.02,hi:.20,drain:1} : null;
        if (dr)
          DR[1][cx] = [uOf((s+e)/2, 1),K.axisY((s+e)/2)-.16,2.2+3.2*hs(cx, 72)];
        cut(s, e, () => .85, dr);
        s = e
      }
    }
    return L.map(x => {
      const mid = (x.a+x.b)/2, y = K.axisY(mid);
      const o = {sd,s0:x.a,s1:x.b,a:E.u(x.a),b:E.u(x.b),k1:Math.round((y+x.h-(x.cap ? CAP : 0))/CH),cap:x.cap,rn:x.rn ? Math.max(K.ruin(mid), .3) : 0,r:K.ruin(mid)};
      if (x.hole && !x.hole.none) {
        const h = x.hole, yh = K.axisY((h.a+h.b)/2);
        o.hole = {a:E.u(h.a),b:E.u(h.b),k0:Math.round((yh+h.lo)/CH),k1:Math.round((yh+h.hi)/CH),drain:h.drain,s:(h.a+h.b)/2}
      }
      return o
    })
  }
  // lay the courses of a list of neighbouring segments on a line
  function build(E,L,o={}) {
    const G = u => sh(E.s(u)), K1 = x => x ? x.k1 : -1e9
    for (let j = 0;j < L.length;j++) {
      const g = L[j], pv = j ? L[j-1] : o.closeA ? {k1:1e9} : null, nx = j < L.length-1 ? L[j+1] : o.closeB ? {k1:1e9} : null, ya = dkY(E.s(g.a+.01)),
        yb = dkY(E.s(g.b-.01)), k0 = Math.floor((Math.min(ya, yb)-.32)/CH), rn = g.rn
      for (let k = k0;k < g.k1;k++) {
        const fa = K1(pv) <= k, fb_ = K1(nx) <= k, h = g.hole;
        if (h && k >= h.k0 && k < h.k1) {
          const nr = k == h.k1-1 && !h.drain ? .06 : 0;
          course(E, g, k, g.a, h.a+nr, fa, true, rn, o);
          course(E, g, k, h.b-nr, g.b, true, fb_, rn, o)
        } else course(E, g, k, g.a, g.b, fa, fb_, rn, o)
      }
      shellSeg(E, g, K1(pv), K1(nx), k0);
      if (g.cap) coping(E, g, K1(pv), K1(nx), o)
      if (g.hole && g.hole.drain) {
        E.at((g.hole.a+g.hole.b)/2, .62, pa);
        const y = K.axisY(pa.s)-.09;
        const q = skew(pa.nx, -.10, pa.nz, 0, 1, 0, 0, 0, 0);
        put(2, pa.s, pa.x, y, pa.z, q[0], q[1], q[2], q[3], q[4], q[5], .52, .075, .115, .8, .35, .8, .02, .12, .4, 64)
      }
    }
  }
  // is the brick i of the outer (f=1) or inner (0) wythe of course k gone? Decided once, for the brick and for the mortar under and behind it
  const gone = (g,k,i,f) => g.rn && !g.cap && k >= g.k1-1 && hs(i*4+f+(g.sd < 0 ? 0 : 2), k, 11) < .34
  function course(E,g,k,a,b,fa,fb_,rn,o) {
    if (b-a < .03) return;
    const y = (k+.5)*CH, off = (k&1)*.5*BL+(hs(k, 9, 3)-.5)*.05, P = [];
    const top = k >= g.k1-1, sd = E.sd
    let i = Math.floor((a-off)/BL)-1;
    for (;;i++) {
      let p = i*BL+off, q = p+BL;
      if (p >= b) break;
      const c = (p+q)/2;
      if (fa) {
        if (q <= a+.004) continue;
        p = Math.max(p, a)
      } else if (c < a) continue;
      if (fb_) {
        if (p >= b-.004) break;
        q = Math.min(q, b)
      } else if (c >= b) break;
      P.push([p,q,i])
    }
    if (P.length > 1 && P[0][1]-P[0][0] < .10) {
      P[1][0] = P[0][0];
      P.shift()
    }
    {
      const l = P.length;
      if (l > 1 && P[l-1][1]-P[l-1][0] < .10) {
        P[l-2][1] = P[l-1][1];
        P.pop()
      }
    }
    // header bricks at free ends on every other course
    const J1 = [];
    if (!rn && (k&1) && b-a > .5) {
      if (fa) J1.push([a,a+.19]);
      if (fb_) J1.push([b-.19,b])
    }
    for (const[p,q]of J1) {
      const u = (p+q)/2;
      E.at(u, TH/2, pa);
      if (y+CH/2 < dkY(pa.s)-.22) continue;
      const D = pcol(pa, y, 0, sd), e = p == a ? -1 : 1;
      put(1, pa.s, pa.x, y, pa.z, pa.nx, 0, pa.nz, pa.tx*e, 0, pa.tz*e, TH/2-.001, (.19-J)/2, (CH-.010)/2, D[0], D[1], D[2], .006, 0, .45*hs(k, p*100|0, 5), 64)
    }
    if (J1.length) {
      for (const e of P)
        for (const[x,z]of J1) {
          if (x == a && e[0] < z) e[0] = z;
          if (z == b && e[1] > x) e[1] = x
        }
      for (let j = 0;j < P.length;j++)
        if (P[j][1]-P[j][0] < .115) {
          const w = P[j][1] > P[j][0], n = P[j+1] && j < P.length/2 ? P[j+1] : P[j-1] || P[j+1];
          if (w && n) {
            if (n == P[j+1]) n[0] = P[j][0]; else n[1] = P[j][1]
          }
          if (!w || n) P.splice(j--, 1)
        }
    }
    for (let[p,q,i]of P) {
      if (q-p < .05) continue;
      const u = (p+q)/2
      for (let f = 0;f < 2;f++) {
        const id = i*4+f+(sd < 0 ? 0 : 2);
        E.at(u, f ? TH-.093 : .093, pa);
        const dy = y+CH/2-dkY(pa.s);
        if (dy < (f ? -.30 : -.09)) continue;
        const near = rn ? g.k1-k : 9;
        if (gone(g, k, i, f)) continue
        const wob = rn ? (near < 3 ? 1 : .10)*g.r+(near < 3 ? .1 : 0) : 0, ou = (hs(id, k, 1)-.5)*.006+wob*(hs(id, k, 2)-.5)*.045, sgn = f ? 1 : -1,
          Q = skew(pa.tx, 0, pa.tz, pa.nx*sgn, 0, pa.nz*sgn, (hs(id, k, 3)-.5)*(.011+wob*.16), (hs(id, k, 4)-.5)*(.010+wob*.05), (hs(id, k, 5)-.5)*(.02+wob*.06)),
          D = pcol(pa, y, f, sd);
        const len = q-p, free = (fa && p <= a+.01) || (fb_ && q >= b-.01), open = rn && (near <= 2 || free)
        put(open ? 2 : 1, pa.s, pa.x+pa.nx*(sgn*ou), y+(hs(id, k, 6)-.5)*.004, pa.z+pa.nz*(sgn*ou), Q[0], Q[1], Q[2], Q[3], Q[4], Q[5], (len-J+.001)/2, .092, (CH-.010)/2, D[0]+(hs(id, k, 7)-.5)*.35, D[1], D[2], .0045+.004*hs(id, k, 8)+(rn ? .004 : 0), 0, hs(id, k, 9) < .035+(rn ? (near < 4 ? .32 : .08) : 0)+g.r*.08 ? .55+.45*hs(id, k, 10) : .42*hs(id, k, 10), (top || free) ? 64 : 0, 0, Math.floor(hs(i, k, 5)*4095+.5))
      }
    }
  }
  const PC = [0,0,0];
  function pcol(p,y,out,sd) {
    const d = y-K.axisY(p.s), r = K.ruin(p.s), n = fb(p.s*.6+out*31, y*.7, 61);
    PC[0] = clamp(.25+(n-.5)*1.1+(out ? .12 : 0)+r*.2+.25*sm(1.0, 1.5, d), 0, 1);
    PC[1] = clamp((sm(.45, 0, d)*.55+(sd < 0 && !out ? .12 : .02)+r*.22)*sm(.32, .62, fb(p.s*.45, y*.8+out*9, 67))*1.5, 0, 1);
    PC[2] = clamp(out ? .9 : .50+.5*sm(-.05, .75, d), .4, 1);
    return PC
  }
  function shellSeg(E,g,kp,kn,k0) {
    const R = g.rn ? .015 : .0055, Re = g.rn && !g.cap ? .07 : R,
      n = Math.max(1, Math.ceil((g.b-g.a)/(Math.abs(K.curv((g.s0+g.s1)/2)) > .01 || g.s0 > Y0-1 ? .5 : 1.4))),
      kt = g.cap ? g.k1 : g.k1-1, top = kt*CH-.003, h = g.hole, sc = (g.s0+g.s1)/2, G = sh(sc), k = 'p'+ck(sc),
      P = (u,off,y) => {
        E.at(u, off, pb);
        return[pb.x,y,pb.z]
      }, bot = u => K.axisY(E.s(u))-.30, SD = E.sd > 0 ? .502 : 0
    E.at((g.a+g.b)/2, 0, pb);
    const nx = pb.nx, nz = pb.nz, tx = pb.tx, tz = pb.tz
    // free ends: the mortar stays back behind the bricks, all of it, so that no sheet hangs in the air
    const A = kp < kt ? g.a+Re : g.a, Bb = kn < kt ? g.b-Re : g.b;
    if (Bb-A < .02) return
    const face = (u0,u1,y0,y1,f) => {
      const o = f ? TH-R : R, a = P(u0, o, y0 === null ? bot(u0) : y0), b = P(u1, o, y0 === null ? bot(u1) : y0), c = P(u1, o, y1), d = P(u0, o, y1);
      if (y1-Math.min(a[1], b[1]) < .002) return;
      const q = f ? 1 : -1;
      G.quadN(k, [a,b,c,d], [[u0,a[1]],[u1,b[1]],[u1,y1],[u0,y1]], p => {
        pb.s = E.s(u0);
        const D = pcol(pb, p[1], f, E.sd);
        return[D[0],D[1],D[2]*.95]
      }, SD, nx*q, 0, nz*q)
    }
    const cuts = [A];
    for (let i = 1;i < n;i++) {
      const u = g.a+(g.b-g.a)*i/n;
      if (u > A+.02 && u < Bb-.02) cuts.push(u)
    }
    cuts.push(Bb);
    if (h) {
      for (const x of[h.a,h.b]) cuts.push(x);
      cuts.sort((x,y) => x-y)
    }
    const slab = (a,b,o0,o1,y,rough) => {
      if (!rough) {
        G.quadN(k, [P(a, o0, y),P(b, o0, y),P(b, o1, y),P(a, o1, y)], [[a,o0],[b,o0],[b,o1],[a,o1]], [.8,.2,.95], SD, 0, 1, 0);
        return
      }
      // broken top: lumpy lime and grit, three strips across, sinking towards the rim
      const m = Math.max(1, Math.round((b-a)/.13)), O = [o0,o0+.07,(o0+o1)/2,o1-.07,o1];
      let pr = null;
      for (let i = 0;i <= m;i++) {
        const u = mix(a, b, i/m),
          row = O.map((o,j) => {
            const p = P(u, o, y+(j == 0 || j == 4 ? -.012 : -.004+(vn2(u*7.3, o*19, 57)-.35)*.034));
            return G.v(p[0], p[1], p[2], nx*(j-2)*.12, .97, nz*(j-2)*.12, u, o, .8, .22+.5*vn2(u*1.3, 3, 58), .9, SD+.30)
          });
        if (pr)
          for (let j = 0;j < 4;j++) G.quadI(k, pr[j], pr[j+1], row[j+1], row[j]);
        pr = row
      }
    }
    for (let i = 0;i < cuts.length-1;i++) {
      const a = cuts[i], b = cuts[i+1];
      if (b-a < .005) continue;
      const inH = h && a >= h.a-.001 && b <= h.b+.001;
      for (let f = 0;f < 2;f++) {
        if (inH) {
          face(a, b, null, h.k0*CH, f);
          face(a, b, h.k1*CH, top, f)
        } else face(a, b, null, top, f)
      }
      slab(a, b, R, TH-R, top, g.rn && !g.cap)
      if (g.cap) {
        const f0 = .012, yy = g.k1*CH, a1 = i ? a : g.a-(kp > g.k1 ? 0 : .014), b1 = i < cuts.length-2 ? b : g.b+(kn > g.k1 ? 0 : .014),
          L = [
            [f0-.02,yy-.004],[f0-.02,yy+.066],[.050,yy+.069],[.155,yy+.146],[TH-.155,yy+.146],[TH-.050,yy+.069],
            [TH-f0+.02,yy+.066],[TH-f0+.02,yy-.004],[f0-.02,yy-.004]
          ],
          m = [.6,.35,.9];
        let ql = yy;
        for (let jj = 0;jj < 8;jj++) {
          const[o0,y0] = L[jj], [o1,y1] = L[jj+1], q0 = ql, q1 = ql += Math.hypot(o1-o0, y1-y0), j = [0,1,1,2,3,3,4,5][jj];
          const q = j < 2 ? -1 : j == 2 ? 0 : 1;
          G.quadN(k, [P(a1, o0, y0),P(b1, o0, y0),P(b1, o1, y1),P(a1, o1, y1)], [[a,q0],[b,q0],[b,q1],[a,q1]], j == 5 ? [.6,.2,.35] : m, SD, j == 5 ? 0 : nx*q, j == 5 ? -1 : j == 0 || j == 4 ? 0 : 1, j == 5 ? 0 : nz*q)
        }
        for (const[u,d,on]of[[a1,-1,!i],[b1,1,i == cuts.length-2]])
          if (on) {
            G.quadN(k, [P(u, L[0][0], L[0][1]),P(u, L[7][0], L[7][1]),P(u, L[6][0], L[6][1]),P(u, L[1][0], L[1][1])], [[0,0],[TH,0],[TH,.08],[0,.08]], m, SD, tx*d, 0, tz*d);
            G.quadN(k, [P(u, L[2][0], L[2][1]),P(u, L[5][0], L[5][1]),P(u, L[4][0], L[4][1]),P(u, L[3][0], L[3][1])], [[0,.08],[TH,.08],[.3,.14],[.1,.14]], m, SD, tx*d, 0, tz*d)
          }
      }
    }
    const end = (v,y0,y1,dir) => {
      if (y1-y0 < .01) return;
      G.quadN(k, [P(v, R, y0),P(v, TH-R, y0),P(v, TH-R, y1),P(v, R, y1)], [[0,y0],[TH,y0],[TH,y1],[0,y1]], [.4,.1,.75], SD, tx*dir, 0, tz*dir)
    }
    if (kp < kt) end(A, Math.max(bot(g.a), kp > -1e8 ? (kp-1)*CH-.02 : -1e9), top, -1);
    if (kn < kt) end(Bb, Math.max(bot(g.b), kn > -1e8 ? (kn-1)*CH-.02 : -1e9), top, 1)
    if (h) {
      end(h.a-R, h.k0*CH, h.k1*CH, 1);
      end(h.b+R, h.k0*CH, h.k1*CH, -1);
      for (const[y,d]of[[h.k0*CH,1],[h.k1*CH,-1]])
        G.quadN(k, [P(h.a, R, y),P(h.b, R, y),P(h.b, TH-R, y),P(h.a, TH-R, y)], [[0,0],[.3,0],[.3,TH],[0,TH]], [.6,.2,.5], SD, 0, d, 0)
    }
  }
  function coping(E,g,kp,kn,o) {
    const y = g.k1*CH, ha = kp > g.k1 ? 0 : .026, hb = kn > g.k1 ? 0 : .026, a = g.a-ha, b = g.b+hb, n = Math.max(1, Math.round((b-a)/.195)), d = (b-a)/n,
      key = Math.round(g.a*50)+(E.sd < 0 ? 0 : 7e5);
    let gone = g.r*.8
    for (let i = 0;i < n;i++) {
      const h = hs(key, i, 1);
      if (h < .006+gone*.3) continue;
      const u = a+(i+.5)*d;
      E.at(u, TH/2, pa);
      const D = pcol(pa, y+.03, 0, E.sd), Q = skew(pa.nx, 0, pa.nz, 0, 1, 0, rnd(key, i, 2)*.02, rnd(key, i, 3)*.016, rnd(key, i, 4)*.03);
      put(2, pa.s, pa.x+pa.nx*rnd(key, i, 5)*.008, y+.036+rnd(key, i, 6)*.004, pa.z+pa.nz*rnd(key, i, 5)*.008, Q[0], Q[1], Q[2], Q[3], Q[4], Q[5], TH/2+.032, .037, (d-.007)/2, D[0]*.8+.15+rnd(key, i, 7)*.5, .15+D[1]*.5, .66+.3*hs(key, i, 9), .006, 0, h > .93 ? .8 : .42*hs(key, i, 8), 64, 1)
    }
    const m = Math.max(1, Math.round((b-a)/.375)), e = (b-a)/m;
    for (let i = 0;i < m;i++) {
      const h = hs(key, i, 11);
      if (h < .010+gone*.45) continue;
      const u = a+(i+.5)*e;
      E.at(u, TH/2, pa);
      const D = pcol(pa, y+.12, 0, E.sd), Q = skew(pa.tx, 0, pa.tz, 0, 1, 0, rnd(key, i, 12)*.022, rnd(key, i, 13)*.022, rnd(key, i, 14)*.03);
      // Place festival lamps only on coping stones that survived the damage pass.
      if (lamps && E.sd && e>.23 && g.r<.36 && i===Math.floor(m/2))
        lamps.push([pa.s,E.sd,pa.x,y+.177,pa.z])
      put(2, pa.s, pa.x+pa.nx*rnd(key, i, 15)*.01, y+.072+.052, pa.z+pa.nz*rnd(key, i, 15)*.01, Q[0], Q[1], Q[2], Q[3], Q[4], Q[5], (e-.007)/2, .053, TH/2-.004, D[0]*.8+.2+rnd(key, i, 17)*.5, .30*hs(key, i, 20)+D[1]*.6, .72+.28*hs(key, i, 19), .010, .72, h > .9 ? .85 : .4*hs(key, i, 18), 64, 1)
    }
  }
  if (!only || only.par)
    for (const run of RUNS)
      for (const sd of[-1,1]) {
        const parts = [];
        let a = run.a;
        for (const g of K.GAPS)
          if (g.a > run.a && g.b < run.b) {
            parts.push({a,b:g.a,cb:0,ca:a == run.a});
            a = g.b
          }
        parts.push({a,b:run.b,ca:a == run.a,cb:1});
        for (const w of GAL)
          for (const p of parts) {
            if (p.b <= w.s0 || p.a >= w.s1) continue;
            if (p.a < w.s0) p.b = w.s0; else if (p.b > w.s1) p.a = w.s1; else p.b = p.a
          }
        for (const p of parts) {
          if (p.b-p.a < .05) continue;
          const L = segsFor(sd, p);
          build(edge(sd), L, {closeA:p.ca,closeB:p.cb})
        }
      }
  // the wall that closes the yard at the end
  if (YARD && (!only || only.par)) {
    const E = cross(END, 0), W = hw(END-.1, 1)+TH, L = [], y = K.axisY(END);
    for (let u = -W;u < W-.1;u += 2.6) {
      const e = Math.min(W, u+2.6);
      L.push({sd:0,s0:END,s1:END,a:u,b:e,k1:Math.round((y+.85-CAP)/CH),cap:1,rn:0,r:0,hole:null})
    }
    build(E, L)
  }
  log('parapets')
  // ================================================================ outer faces: string course, brick skin, granite foot
  const D0 = 3.55, FH = .42, bat = .075
  const gY = (s,sd) => {
    if (!ground) return 1e9;
    const a = ground[sd < 0 ? 0 : 1], f = clamp(s/2, 0, a.length-1.01), i = f|0;
    return Math.min(a[i], a[i+1])
  }
  const HG = (s,sd,y) => ground ? y-gY(s, sd) : 9
  // top of the granite foot: whole courses, stepping by one at a time where the ground or the walkway asks for it
  const FT = [-1,1].map(sd => {
    const n = Math.ceil(K.LEN/.25)+2, a = new Float32Array(n);
    let k = null, last = -9;
    for (let i = 0;i < n;i++) {
      const s = Math.min(i*.25, K.LEN-.1), y = K.axisY(s), g = gY(s, sd),
        want = Math.min(y-1.7, Math.max(y-4.6, (g > 1e8 ? y-3.55 : Math.max(g+.75+.9*vn2(s*.09, sd+4, 91), y-D0-.5))+(vn2(s*.37, sd*7+2, 92)-.5)*.9))/FH;
      if (k === null) k = Math.round(want);
      const e = want-k, sl = Math.abs(K.slope(s));
      if (Math.abs(e) > .55 && s-last > (Math.abs(e) > 1.6 ? .4 : .8+1.5*hs(i, sd, 93)*(sl < .25 ? 1.6 : 1))) {
        k += Math.sign(e)*(Math.abs(e) > 2.5 ? 2 : 1);
        last = s
      }
      a[i] = k*FH
    }
    return a
  })
  const footTop = (s,sd) => FT[sd < 0 ? 0 : 1][clamp(Math.floor(s/.25+1e-4), 0, FT[0].length-1)]
  const bulge = (s,d,sd) => (fb(s*.11+sd*9, d*.22, 81)-.5)*.10*sm(0, 1.5, d)
  const outAt = (s,d,sd) => TH+.035+bat*d+bulge(s, d, sd)
  function faces(E,sd,a,b) {
    const I0 = Math.round(a/.25), I1 = Math.round(b/.25), br = [a];
    for (let i = I0+1;i < I1;i++) {
      const s = i*.25, l = br[br.length-1];
      if (b-s < .3) break;
      if (s-l > .3 && (footTop(s, sd) != footTop(s-.25, sd) || s-l > 3.9)) br.push(s)
    }
    br.push(b);
    const fl = sd < 0
    const bot = s => {
      const y = K.axisY(s)-K.WALLH;
      return clamp(Math.min(y, gY(s, sd)-.7), y-14, y)
    };
    let u = E.u(a);
    const cu = {}
    for (let i = 0;i < br.length-1;i++) {
      const s0 = br[i], s1 = br[i+1], mid = (s0+s1)/2, cv = Math.abs(K.curv(mid)),
        nc = Math.max(1, Math.ceil((s1-s0)/(cv > .01 || mid > Y0 ? .7 : 1.4))), G = sh(mid), ft = footTop(mid, sd), gz = gapAt(mid, GQ),
        ga = gz.z < 3.2 ? {...gz} : null, SDf = sd > 0 ? .75 : .25
      const P = (s,y,ex,k) => {
        const d = K.axisY(s)-y;
        if (ga) {
          const g = K.GAPS[ga.i], q = rec(ga.i, ga.far, sd*2.75, d);
          s = ga.far ? Math.max(s, g.b+q) : Math.min(s, g.a-q)
        }
        const u = E.u(s);
        E.at(u, outAt(s, d, sd)+ex, pb);
        const r = K.ruin(s), n = fb(s*.17, y*.62, 83), hg = HG(s, sd, y), low = sm(1.7, .1, hg+(vn2(s*.8, y, 85)-.5)*1.1),
          mo = clamp(low*.95*sm(.22, .5, fb(s*.4, y*.5, 84))+sm(2.5, 6, d)*.35*sm(.35, .6, fb(s*.3, y*.5, 86))+r*.15, 0, 1);
        const l = Math.hypot(1, bat);
        return G.v(pb.x, y, pb.z, pb.nx/l, bat/l, pb.nz/l, u, y, clamp(.24+(n-.5)*.95+.35*sm(.9, 0, d)+.45*low, 0, 1), mo, mix(1, .72, sm(3, 6.2, d))*(1-.25*low)*mix(.55, 1, sm(.02, .34, d)), SDf)
      }
      const grid = (k,ys,ex) => {
        let pr = null;
        for (let c = 0;c <= nc;c++) {
          const s = mix(s0, s1, c/nc), col = ys(s).map(y => P(s, y, ex, k));
          if (pr)
            for (let j = 0;j < col.length-1;j++)
              fl ? G.q(k, pr[j], col[j], col[j+1], pr[j+1]) : G.q(k, col[j], pr[j], pr[j+1], col[j+1]);
          pr = col
        }
      }
      const nr = ga ? 24 : 5;
      grid('b', s => {
        const y = K.axisY(s)-.06, L = [];
        for (let j = 0;j <= nr;j++) L.push(mix(y, ft-.1, j/nr));
        return L
      }, 0)
      grid('g', s => {
        const y = bot(s), L = [], m = ga ? 8 : 3;
        for (let j = 0;j <= m;j++) L.push(mix(ft, y, j/m));
        return L
      }, .05)
      // ledge on the granite foot, and the cheeks where it steps
      {
        let pr = null;
        for (let c = 0;c <= nc;c++) {
          let s = mix(s0, s1, c/nc);
          const d = K.axisY(s)-ft;
          if (ga) {
            const g = K.GAPS[ga.i], q = rec(ga.i, ga.far, sd*2.75, d);
            s = ga.far ? Math.max(s, g.b+q) : Math.min(s, g.a-q)
          }
          const u = E.u(s);
          E.at(u, outAt(s, d, sd)-.03, pb);
          const p = G.v(pb.x, ft, pb.z, 0, 1, 0, u, ft, .8, .7, .7, SDf);
          E.at(u, outAt(s, d, sd)+.05, pb);
          const q = G.v(pb.x, ft, pb.z, 0, 1, 0, u, ft+.1, .7, .7, .9, SDf);
          if (pr) fl ? G.q('g', pr[1], q, p, pr[0]) : G.q('g', q, pr[1], pr[0], p);
          pr = [p,q]
        }
        for (const e of[0,1]) {
          const s = e ? s1 : s0, o = e ? (i < br.length-2 ? footTop((br[i+1]+br[i+2])/2, sd) : ft) : (i ? footTop((br[i-1]+br[i])/2, sd) : ft);
          if (o >= ft-.01) continue;
          const V = [[ft,-.03],[ft,.05],[o,.05],[o,-.03]].map(([y,x]) => {
            const d = K.axisY(s)-y;
            E.at(E.u(s), outAt(s, d, sd)+x, pb);
            return[pb.x,y,pb.z]
          });
          G.quadN('g', V, [[0,ft],[.08,ft],[.08,o],[0,o]], [.5,.3,.8], SDf, pb.tx*(e ? 1 : -1), 0, pb.tz*(e ? 1 : -1))
        }
      }
      // granite courses as real blocks. They run on over the steps: every course goes on from where its last block ended
      const u0 = E.u(s0), u1 = E.u(s1), kt = Math.round(ft/FH)-1, kb = Math.floor((Math.min(bot(s0), bot(s1)))/FH);
      for (let k = kt;k >= kb;k--) {
        let u = cu[k] === undefined || cu[k] < u0-.02 ? u0 : cu[k];
        const lim = i < br.length-2 && footTop((br[i+1]+br[i+2])/2, sd)/FH > k+.5 ? u1+.45 : u1;
        for (let j = 0;u < u1-.01;j++) {
          const id = k*911+Math.round(u*50)*3+(sd+1)*77;
          let e = u+.50+.72*hs(id, 1);
          if (e > u1-.28) e = lim > u1 ? Math.min(e, lim) : u1;
          if (e-u < .12) {
            u = e;
            break
          }
          const c = (u+e)/2, y = (k+.5)*FH, s = E.s(c), d = K.axisY(s)-y;
          if (ga) {
            const g = K.GAPS[ga.i], q = rec(ga.i, ga.far, sd*2.75, d);
            if (ga.far ? E.s(u) < g.b+q-.15 : E.s(e) > g.a-q+.15) {
              u = e;
              continue
            }
          }
          const hg = HG(s, sd, y), low = sm(1.5, .0, hg+(hs(id, 11)-.5)*.6);
          E.at(c, outAt(s, d, sd)+.05-.13+.045*hs(id, 2), pa);
          const lb = Math.hypot(1, bat), Q = skew(pa.tx, 0, pa.tz, pa.nx/lb, bat/lb, pa.nz/lb, rnd(id, 3)*.02, rnd(id, 4)*.01, rnd(id, 5)*.04);
          put(1, s, pa.x, y+rnd(id, 9)*.008, pa.z, Q[0], Q[1], Q[2], Q[3], Q[4], Q[5], (e-u-.014)/2, .14, (FH-.014)/2, .12+.6*hs(id, 6)+.3*low, clamp(low*(.35+.75*hs(id, 7)), 0, 1), mix(1, .75, sm(3, 6.2, d))*(1-.2*low), .014+.014*hs(id, 8), 0, .5*hs(id, 10), 0, 2);
          u = e
        }
        cu[k] = u
      }
    }
    // the string course from afar: a ledge of two steps that throws a shadow
    const L = [[.0,-.05],[.115,-.072],[.115,-.158],[.080,-.160],[.080,-.250],[.02,-.262]];
    let pr = null;
    const n = Math.max(1, Math.ceil((b-a)/1.4));
    for (let i = 0;i <= n;i++) {
      const s = mix(a, b, i/n), z = gapAt(s, GQ).z;
      if (z < 1.5 && i && i < n) continue;
      const gs = GQ.z < 1.5 ? (GQ.far ? 1 : -1)*(1.4-GQ.z) : 0;
      const u = E.u(s+gs), y = K.axisY(s+gs), G = sh((a+b)/2);
      E.at(u, 0, pb);
      const row = [], y9 = Math.round(K.axisY((a+b)/2)/CH)*CH;
      let q = 0;
      for (let j = 0;j < L.length-1;j++) {
        const[o0,h0] = L[j], [o1,h1] = L[j+1], l = Math.hypot(o1-o0, h1-h0), nn = (h0-h1)/l, nu = (o1-o0)/l;
        for (const[o,h,e]of[[o0,h0,0],[o1,h1,1]])
          row.push(G.v(pb.x+pb.nx*(TH+o), y+h, pb.z+pb.nz*(TH+o), pb.nx*nn, nu > 0 ? 1 : nu < 0 ? -1 : 0, pb.nz*nn, u, y9-q-e*l+j*.105, .6, .4, j == 2 || j == 4 ? .5 : .9, sd > 0 ? .75 : .25));
        q += l
      }
      if (pr)
        for (let j = 0;j < row.length;j += 2) G.quadI('s', pr[j], pr[j+1], row[j+1], row[j]);
      pr = row
    }
  }
  function string_(E,sd,a,b) {
    const u0 = E.u(a), u1 = E.u(b);
    for (let k = 0;k < 2;k++) {
      const n = Math.max(1, Math.round((u1-u0)/(k ? .385 : .195))), d = (u1-u0)/n, id = (a*10|0)+sd*50000+k*9999;
      for (let i = 0;i < n;i++) {
        const u = u0+(i+.5)*d, s = E.s(u), r = K.ruin(s);
        if (hs(id, i, 1) < .01+r*.45) continue;
        gapAt(s, GQ);
        if (GQ.z < 1.6 && GQ.z < rec(GQ.i, GQ.far, sd*2.75, .15)+.1) continue;
        E.at(u, TH-.06+(k ? .02 : .055), pa);
        const sl = (K.axisY(E.s(u+.1))-K.axisY(E.s(u-.1)))/.2, c = 1/Math.hypot(1, sl), D = pcol(pa, pa.y+.2, 1, sd),
          Q = skew(pa.tx*c, sl*c, pa.tz*c, pa.nx, 0, pa.nz, rnd(id, i, 2)*.02, rnd(id, i, 3)*.015, rnd(id, i, 4)*.03);
        put(2, s, pa.x, pa.y-.115-k*.095, pa.z, Q[0], Q[1], Q[2], Q[3], Q[4], Q[5], (d/c-J)/2, .14, .042, D[0]+.15, D[1]+.12, .95-k*.15, .006, 0, .45*hs(id, i, 5), 64, 0)
      }
    }
  }
  const solid = [];
  for (const run of RUNS) {
    let a = run.a;
    for (const g of K.GAPS)
      if (g.a > run.a && g.b < run.b) {
        solid.push({a,b:g.a});
        a = g.b
      }
    solid.push({a,b:run.b})
  }
  if (!only || only.face)
    for (const p of solid)
      for (const sd of[-1,1]) {
        const E = edge(sd);
        let a = p.a;
        while (a < p.b-.01) {
          const b = Math.min(p.b, (Math.floor(a/48+1e-6)+1)*48);
          faces(E, sd, a, b);
          string_(E, sd, a, b);
          a = b
        }
      }
  log('faces')
  // ================================================================ torn ends at the gaps
  function tear(gi,far) {
    const g = K.GAPS[gi], s0 = far ? g.b : g.a, dir = far ? -1 : 1, G = sh(s0-dir*.1), yT = K.axisY(clamp(s0-dir*.02, 0, K.LEN)), dep = 13, nt = 40,
      nd = 46, id = 5000+gi*100+(far ? 50 : 0), pr = [], k = 'r';
    const wd = (d,sd) => hw(s0-dir*.3, sd)+outAt(s0-dir*.3, d, sd)-.015, T_ = (d,f) => mix(-wd(d, -1), wd(d, 1), f)
    const P = (f,d) => {
      const t = T_(d, f), q = rec(gi, far, clamp(t, GE[gi][far][0]+.001, GE[gi][far][1]-.001), d);
      K.at(clamp(s0, 0, K.LEN), t, O);
      return[O.x-O.fx*dir*q,yT-d,O.z-O.fz*dir*q]
    }
    K.at(s0, 0, O);
    const fx = O.fx*dir, fz = O.fz*dir, rx = O.rx, rz = O.rz
    for (let j = 0;j <= nd;j++) {
      const d = .012+dep*(j/nd)**1.7, row = [];
      for (let i = 0;i <= nt;i++) {
        const f = i/nt, p = P(f, d), a = P(f+.006, d), b = P(f, d+.05);
        let x = (a[1]-p[1])*(b[2]-p[2])-(a[2]-p[2])*(b[1]-p[1]), y = (a[2]-p[2])*(b[0]-p[0])-(a[0]-p[0])*(b[2]-p[2]),
          z = (a[0]-p[0])*(b[1]-p[1])-(a[1]-p[1])*(b[0]-p[0]);
        const l = (x*fx+z*fz) < 0 ? -1/Math.hypot(x, y, z) : 1/Math.hypot(x, y, z), q = rec(gi, far, T_(d, f), d);
        row.push(G.v(p[0], p[1], p[2], x*l, y*l, z*l, T_(d, f), -d, .6, clamp(d*.04+.1*vn2(f*7, d, 9), 0, .5), clamp(1.05-.42*q*sm(3, .3, d)-.15*q+.1*fb(f*9, d*1.7, id+9), .26, 1)))
      }
      if (j)
        for (let i = 0;i < nt;i++) G.quadI(k, pr[i], pr[i+1], row[i+1], row[i]);
      pr.length = 0;
      pr.push(...row)
    }
    // brick courses under the paving, broken off at random
    for (let c = 0;c < 4;c++) {
      const W0 = GE[gi][far][0]+.25, W1 = GE[gi][far][1]-.25, n = Math.round((W1-W0)/.205);
      for (let i = 0;i < n;i++) {
        const h = hs(id, i, c+1);
        if (h < .10+c*.20) continue;
        const t = mix(W0, W1, (i+.5)/n), d = .10+(c+.5)*CH, so = -rec(gi, far, t, d)+.02+(h > .55 ? .13 : .03)*hs(id, i, c+11);
        const Q = skew(rx, 0, rz, fx, 0, fz, rnd(id, i, c+21)*.10, rnd(id, i, c+31)*.06, rnd(id, i, c+41)*.10);
        put(2, s0-dir*.05, O.x*0+K.at(s0, t, O).x+fx*(so-.15), yT-d, O.z+fz*(so-.15), Q[0], Q[1], Q[2], Q[3], Q[4], Q[5], .096, .15, .047, .35+.5*h, .12, .85, .006, 0, h > .7 ? .85 : .3, 64, 0)
      }
    }
    // the two brick skins: every course broken off at its own place, some bricks hang out, some are gone
    for (const sd of[-1,1]) {
      const E = edge(sd), yF = footTop(s0-dir*.3, sd);
      for (let c = 0;c < 44;c++) {
        const y = yT-.29-c*CH;
        if (y < yF-.02) break;
        const d = yT-y, b = rec(gi, far, sd*2.75, d);
        for (let f = 0;f < 3;f++) {
          let e = -b+(f ? -.05-.10*f : 0)+(hs(id+sd, c, 61+f) < .30 ? .10+.20*hs(id+sd, c, 64+f) : .10*hs(id+sd, c, 67+f)-.03);
          if (hs(id+sd, c>>1, 70+f) < .12) e -= .19;
          for (let j = 0;j < (f ? 2 : 4);j++) {
            const L = (j == 0 && hs(id+sd, c, 73+f) < .45 ? .10+.09*hs(id+sd, c, 76+f) : .19);
            const cen = e-L;
            e -= L*2;
            if (j && hs(id+sd, c*7+j, 79) < .04) continue;
            const ss = clamp(s0+dir*cen, .1, K.LEN-.1);
            E.at(E.u(ss), outAt(ss, d, sd)-.088-f*.19, pa);
            const Q = skew(pa.tx, 0, pa.tz, pa.nx, 0, pa.nz, rnd(id+sd, c*5+j, 82+f)*(j ? .02 : .12), rnd(id+sd, c*5+j, 85+f)*(j ? .02 : .09), rnd(id+sd, c*5+j, 88+f)*(j ? .02 : .10));
            const D = .25+.6*hs(id+c, j, 91+f);
            put(2, s0-dir*.05, pa.x, y, pa.z, Q[0], Q[1], Q[2], Q[3], Q[4], Q[5], L-J/2, .093, .0475, D, clamp(d*.07, 0, .4), f ? .72 : .95, .005, 0, j == 0 ? .45+.5*hs(id+c, f, 94) : .3, 64, 0)
          }
        }
      }
    }
    // stones of the core, sunk to their middle
    for (let i = 0;i < 170;i++) {
      const f = .07+.86*hs(id, i, 71), d = .45+7*hs(id, i, 72)**1.25, z = .05+.15*hs(id, i, 73)**2, p = P(f, d),
        q = skew(1, 0, 0, 0, 1, 0, rnd(id, i, 74)*2, rnd(id, i, 75)*3, rnd(id, i, 76)*2), sk = z*(.10+.55*hs(id, i, 79));
      put(2, s0-dir*.05, p[0]-fx*sk, p[1], p[2]-fz*sk, q[0], q[1], q[2], q[3], q[4], q[5], z*1.25, z*.85, z, .4+.6*hs(id, i, 77), clamp(d*.05, 0, .4), .8-.3*sm(3, .6, d), z*.6, 0, hs(id, i, 78), i%4 == 0 ? 64 : 192, i%4 == 0 ? 0 : 2)
    }
  }
  if (!only || only.gap) K.GAPS.forEach((g,i) => {
    tear(i, 0);
    tear(i, 1)
  })
  // a piece of brickwork that fell in one lump: n bricks long, m courses high, two wythes, corners knocked off
  function block(s,x,y,z,Q,n,m,id) {
    const q = [...Q], C = [q[1]*q[5]-q[2]*q[4],q[2]*q[3]-q[0]*q[5],q[0]*q[4]-q[1]*q[3]],
      W = (a,b,c) => [x+q[0]*a+C[0]*b+q[3]*c,y+q[1]*a+C[1]*b+q[4]*c,z+q[2]*a+C[2]*b+q[5]*c], Lx = n*BL, G = sh(s), k = 'p'+ck(s);
    const row = c => [hs(id, c, 1)*.8*(Math.abs(c/m-.5)*2)**1.5*Lx*.4,Lx-hs(id, c, 2)*.8*(Math.abs(c/m-.5)*2)**1.5*Lx*.4]
    for (let c = 0;c < m;c++) {
      const[r0,r1] = row(c);
      for (let i = -1;i <= n;i++) {
        const a = i*BL+(c&1)*BL/2, b = a+BL, A = Math.max(a, r0), B = Math.min(b, r1);
        if (B-A < .09) continue;
        for (let f = 0;f < 2;f++) {
          if (hs(id*31+f, c, i+9) < .05) continue;
          const p = W((A+B)/2-Lx/2, (c+.5-m/2)*CH, (f ? 1 : -1)*.096);
          put(2, s, p[0], p[1], p[2], q[0], q[1], q[2], q[3]*(f ? 1 : -1), q[4]*(f ? 1 : -1), q[5]*(f ? 1 : -1), (B-A-J)/2, .092, (CH-.010)/2, .3+.6*hs(id, c, i+3), .12, .9, .006, 0, hs(id+f, c, i+5) < .25 ? .8 : .35, 64, 0)
        }
      }
      const V = [[-1,-1],[1,-1],[1,1],[-1,1]], a = r0+.03, b = r1-.03, y0 = (c-m/2)*CH-.004, y1 = (c+1-m/2)*CH+.004, zz = .176;
      if (b-a < .08) continue;
      for (const e of[-1,1])
        G.quadN(k, [W(a-Lx/2, y0, e*zz),W(b-Lx/2, y0, e*zz),W(b-Lx/2, y1, e*zz),W(a-Lx/2, y1, e*zz)], [[a,y0],[b,y0],[b,y1],[a,y1]], [.5,.2,.8], 0, q[3]*e, q[4]*e, q[5]*e);
      for (const e of[-1,1])
        G.quadN(k, [W((e < 0 ? a : b)-Lx/2, y0, -zz),W((e < 0 ? a : b)-Lx/2, y0, zz),W((e < 0 ? a : b)-Lx/2, y1, zz),W((e < 0 ? a : b)-Lx/2, y1, -zz)], [[0,y0],[.35,y0],[.35,y1],[0,y1]], [.5,.2,.7], 0, q[0]*e, q[1]*e, q[2]*e);
      for (const e of[-1,1])
        G.quadN(k, [W(a-Lx/2, e < 0 ? y0 : y1, -zz),W(b-Lx/2, e < 0 ? y0 : y1, -zz),W(b-Lx/2, e < 0 ? y0 : y1, zz),W(a-Lx/2, e < 0 ? y0 : y1, zz)], [[a,0],[b,0],[b,.35],[a,.35]], [.5,.2,.7], 0, C[0]*e, C[1]*e, C[2]*e)
    }
  }
  // the masonry that fell into the ravine, let slide until no slope is steeper than about 38 degrees (needs the real ground)
  if (!only || only.gap) {
    K.GAPS.forEach((g,gi) => {
      const A = gaps && gaps[gi];
      if (!A) return;
      const{n,m,ds} = A, H = A.h, R = new Float32Array(n*m), B = new Float32Array(n*m), wall = new Uint8Array(n*m), id = 7000+gi*400, yM = K.axisY(g.a-.1);
      for (let i = 0;i < n;i++)
        for (let j = 0;j < m;j++) {
          const s = A.s0+i*ds, t = A.t0+j*ds;
          if ((s < g.a-.3 || s > g.b+.3) && t > -hw(s, -1)-TH && t < hw(s, 1)+TH) wall[i*m+j] = 1;
          const a = s-g.a, b = g.b-s;
          for (const q of[a,b])
            if (q >= 0 && q < 1.9 && Math.abs(t) < 3.6) R[i*m+j] += 4.6*(1-Math.abs(t)/6)*(.7+.6*hs(i, j, id))
        }
      const N = [[1,0,ds],[-1,0,ds],[0,1,ds],[0,-1,ds],[1,1,ds*1.414],[-1,1,ds*1.414],[1,-1,ds*1.414],[-1,-1,ds*1.414]];
      for (let q = 0;q < 420;q++) {
        B.fill(0);
        for (let i = 1;i < n-1;i++)
          for (let j = 1;j < m-1;j++) {
            const c = i*m+j;
            if (R[c] < .01 || wall[c]) continue;
            let tot = 0;
            const y = H[c]+R[c], mv = [];
            for (const[a,b,l]of N) {
              const e = (i+a)*m+j+b;
              if (wall[e]) continue;
              const v = y-H[e]-R[e]-.74*l;
              if (v > 0) {
                mv.push(e, v);
                tot += v
              }
            }
            if (!tot) continue;
            const k = Math.min(R[c], tot*.16)/tot;
            for (let u = 0;u < mv.length;u += 2) {
              B[mv[u]] += mv[u+1]*k;
              B[c] -= mv[u+1]*k
            }
          }
        for (let c = 0;c < n*m;c++) R[c] += B[c]
      }
      const bl = (F,s,t) => {
          const x = clamp((s-A.s0)/ds, 0, n-1.01), y = clamp((t-A.t0)/ds, 0, m-1.01), i = x|0, j = y|0, f = x-i, e = y-j;
          return mix(mix(F[i*m+j], F[i*m+j+1], e), mix(F[(i+1)*m+j], F[(i+1)*m+j+1], e), f)
        },
        Y = (s,t) => {
          const r = bl(R, s, t);
          return bl(H, s, t)+r+(r > .04 ? (fb(s*1.1, t*1.1, id)-.5)*.55*sm(.1, .8, r)+(vn2(s*3.7, t*3.7, id)-.5)*.14*sm(.1, .4, r) : 0)-.16*sm(.25, .0, r)
        }
      const G = sh((g.a+g.b)/2), k = 'd'+ck((g.a+g.b)/2), e = .36, sa = g.a-1.6, nn = Math.ceil((g.b+1.6-sa)/e), mm = Math.ceil(27/e);
      let pr = null;
      for (let i = 0;i <= nn;i++) {
        const row = [];
        for (let j = 0;j <= mm;j++) {
          const s = sa+i*e, t = -13.5+j*e;
          if (bl(R, s, t) < .03) {
            row.push(-1);
            continue
          }
          const p = (s,t) => {
            K.at(clamp(s, 0, K.LEN), t, O);
            return[O.x,Y(s, t),O.z]
          }, a = p(s, t), b = p(s+.1, t), c = p(s, t+.1);
          let x = (b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]), y = (b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),
            z = (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
          const l = (y < 0 ? -1 : 1)/Math.hypot(x, y, z);
          row.push(G.v(a[0], a[1], a[2], x*l, y*l, z*l, a[0], a[2], .7, .25+.4*vn2(s*.6, t*.6, 7), .85, .498))
        }
        if (pr)
          for (let j = 0;j < mm;j++) {
            const L = [pr[j],pr[j+1],row[j+1],row[j]].filter(x => x >= 0);
            if (L.length == 4) G.quadI(k, ...L)
          }
        pr = row
      }
      const at = (s,t) => bl(R, s, t);
      for (let i = 0;i < 560;i++) {
        const s = mix(g.a-.5, g.b+.5, hs(id, i, 1)), t = (hs(id, i, 2)-.5)*22;
        if (at(s, t) < .10 || Math.abs(t) > 2.9 && (s < g.a || s > g.b) && at(s, t) < .3) continue;
        const h = hs(id, i, 4);
        if (h < .42) loose(s, t, Y(s, t)-.05, id+i*3, .7); else rock(s, t, Y(s, t), .04+.22*hs(id, i, 3)**2.6, id+i*3, .35)
      }
      for (let i = 0, c = 0;i < 60 && c < 5;i++) {
        const s = mix(g.a+1.1, g.b-1.1, hs(id, i, 21)), t = (hs(id, i, 22)-.5)*9;
        if (at(s, t) < .35) continue;
        c++;
        K.at(s, t, O);
        const a = hs(id, i, 23)*6.28, Q = skew(Math.cos(a), 0, Math.sin(a), -Math.sin(a), 0, Math.cos(a), rnd(id, i, 24)*1.1, rnd(id, i, 25)*.9, rnd(id, i, 26)*1.7);
        block(s, O.x, Y(s, t)+.12+.12*hs(id, i, 27), O.z, Q, 2+(hs(id, i, 28)*2.6|0), 4+(hs(id, i, 29)*5|0), id+i*17)
      }
    })
  }
  // heaps of bricks on the walkway: every brick is dropped on what lies there already
  if (!only || only.obst) {
    for (const o of K.OBST)
      if (o.kind == 'rubble') {
        const id = (o.s*10|0)*7, y0 = K.axisY(o.s), sl = K.slope(o.s), q = .03, N = Math.ceil(o.r/q), M = 2*N+1, Hm = new Float32Array(M*M), n = 40,
          sq = 1+.25*(hs(id, 1)-.5), an = hs(id, 2)*3.14
        for (let i = 0;i < n;i++) {
          const u = i/n, wh = hs(id, i, 3), hx = wh < .42 ? .185 : wh < .78 ? .095+.05*hs(id, i, 4) : .055, hz = wh < .78 ? .09 : .045+.03*hs(id, i, 5),
            up = hs(id, i, 6) < .22 && hx > .1, hy = up ? .088 : .046, hz2 = up ? .046 : hz, ya = hs(id, i, 7)*6.283, rm = o.r-Math.hypot(hx, hz2)-.01,
            rr = Math.min(rm, o.r*(.80-.62*u)*Math.sqrt(hs(id, i, 8))), a = hs(id, i, 9)*6.283;
          let ds = Math.cos(a)*rr*sq, dt = Math.sin(a)*rr/sq;
          const l = Math.hypot(ds, dt);
          if (l > rm) {
            ds *= rm/l;
            dt *= rm/l
          }
          const cx = Math.cos(ya), sx = Math.sin(ya), L = [];
          for (let e = -2;e <= 2;e++)
            for (let f = -1;f <= 1;f++) {
              const a1 = ds+cx*hx*e*.46-sx*hz2*f*.9, b1 = dt+sx*hx*e*.46+cx*hz2*f*.9;
              const c = (Math.round(a1/q)+N)*M+Math.round(b1/q)+N;
              L.push([Hm[c] || 0,e,f])
            }
          const S = L.map(x => x[0]).sort((a,b) => a-b), base = S[11];
          if (base+hy*2 > o.h*1.12) continue
          const m = (k,s) => {
              let v = 0, c = 0;
              for (const x of L)
                if (Math.sign(x[k]) == s) {
                  v += x[0];
                  c++
                }
              return v/c
            },
            px = clamp((m(1, 1)-m(1, -1))/(hx*1.3), -.45, .45), pz = clamp((m(2, 1)-m(2, -1))/(hz2*1.8), -.45, .45),
            mean = S.reduce((a,b) => a+b)/15, yy = mix(mean, base, .55)+hy*.96;
          K.at(o.s+ds, o.t+dt, O);
          const F = [O.fx,O.fz], Rr = [O.rx,O.rz], X = [F[0]*cx+Rr[0]*sx,sl*cx,F[1]*cx+Rr[1]*sx],
            Z = [-F[0]*sx+Rr[0]*cx,-sl*sx,-F[1]*sx+Rr[1]*cx],
            Q = skew(X[0], px+X[1], X[2], -X[0]*px-Z[0]*pz, 1, -X[2]*px-Z[2]*pz, 0, 0, 0), q2 = [...Q];
          if (up)
            put(2, o.s, O.x, y0+sl*ds+yy, O.z, q2[0], q2[1], q2[2], Z[0], Z[1], Z[2], hx, .046, .088, .55+.4*hs(id, i, 10), .05, clamp(.55+yy, .5, 1), .006, 0, wh < .42 ? .3*hs(id, i, 11)+.3 : .85, 64, 0);
          else
            put(2, o.s, O.x, y0+sl*ds+yy, O.z, q2[0], q2[1], q2[2], q2[3], q2[4], q2[5], hx, hy, hz2, .55+.4*hs(id, i, 10), .05, clamp(.5+yy, .45, 1), .006, 0, wh < .42 ? .35*hs(id, i, 11)+.2 : .85, 64, 0)
          for (let e = -6;e <= 6;e++)
            for (let f = -3;f <= 3;f++) {
              const a1 = ds+cx*hx*e/6-sx*hz2*f/3, b1 = dt+sx*hx*e/6+cx*hz2*f/3, c = (Math.round(a1/q)+N)*M+Math.round(b1/q)+N;
              if (c >= 0 && c < M*M) Hm[c] = Math.max(Hm[c], yy+hy*.9+px*hx*e/6+pz*hz2*f/3)
            }
        }
        const pit = (ds,dt) => Hm[(Math.round(ds/q)+N)*M+Math.round(dt/q)+N] || 0;
        for (let i = 0;i < 60;i++) {
          const a = hs(id, i, 31)*6.283, r1 = (o.r-.05)*Math.sqrt(hs(id, i, 32)), ds = Math.cos(a)*r1, dt = Math.sin(a)*r1, z = .012+.040*hs(id, i, 33)**2;
          rock(o.s+ds, o.t+dt, y0+sl*ds+pit(ds, dt)*.92, z, id+i, .45)
        }
        for (let i = 0;i < 120;i++) {
          const a = hs(id, i, 41)*6.283, r1 = o.r*.9+.75*hs(id, i, 42)**2, ds = Math.cos(a)*r1, dt = Math.sin(a)*r1;
          if (o.t+dt < -hw(o.s, -1)+.05 || o.t+dt > hw(o.s, 1)-.05) continue;
          rock(o.s+ds, o.t+dt, y0+sl*ds-.002, .005+.012*hs(id, i, 43)**2, id+i+900, .5)
        }
      }
  }
  log('gaps')
  return{I,S,org,put,DR,loose,rock}
}
