// WHERE EVERYTHING GROWS. Pure maths, no three.js: runs in the worker (plants_worker.js), and in node too.
// It reads the bricks the wall has really laid: grass stands in real joints, on real bare earth, on the real tops of broken parapets. Every 25 cm have their own random numbers, so a changed brick moves nothing else.
import * as K from './track.js'
export const clamp = (x,a=0,b=1) => Math.min(b, Math.max(a, x)), mix = (a,b,k) => a+(b-a)*k, sm = (a,b,x) => {
  x = clamp((x-a)/(b-a));
  return x*x*(3-2*x)
}
export const TH = .40, PU = .0012                                                     // thickness of the parapet; unit of the packed positions
// length of a chunk along the wall. The lists of what is drawn are made of whole chunks
export const CL = {joint:4,sod:4,clump:4,tall:8,plume:16,weed:8,flower:8,fern:8,moss:4,leaf:4,ivy:4,mat:4,twig:8,smoke:16,thorn:16,bramble:16}
export const NAMES = Object.keys(CL)
const hs = (a,b=0,c=0) => {
  let h = Math.imul(a|0, 374761393)^Math.imul(b|0, 668265263)^Math.imul(c|0, 2246822519);
  h = Math.imul(h^h>>>13, 1274126177);
  h = Math.imul(h^h>>>15, 2654435761);
  return((h^h>>>16)>>>0)/4294967296
}
const vn = (x,y,c=0) => {
    const i = Math.floor(x), j = Math.floor(y);
    let f = x-i, g = y-j;
    f = f*f*(3-2*f);
    g = g*g*(3-2*g);
    return mix(mix(hs(i, j, c), hs(i+1, j, c), f), mix(hs(i, j+1, c), hs(i+1, j+1, c), f), g)
  },
  fb = (x,y,c) => vn(x, y, c)*.5+vn(x*2.1+3, y*2.1, c+1)*.28+vn(x*4.3, y*4.3+5, c+2)*.22
let z0 = 1;
const R = () => {
    z0 = (z0+0x6D2B79F5)|0;
    let t = Math.imul(z0^z0>>>15, 1|z0);
    t = t+Math.imul(t^t>>>7, 61|t)^t;
    return((t^t>>>14)>>>0)/4294967296
  },
  seed = (a,b=0,c=0) => {
    z0 = Math.imul((a|0)+1, 0x9E3779B1)^Math.imul((b|0)+7, 0x85EBCA77)^Math.imul((c|0)+13, 0xC2B2AE3D);
    R();
    R()
  }
// ------------------------------------------------------------------ edges of the walkway, smoothed the way the wall builder does it
const HS = .1, NH = Math.ceil(K.LEN/HS)+2, T = K.TOWERS, RUNS = T.map((w,i) => ({a:w.s1,b:i < T.length-1 ? T[i+1].s0 : K.LEN-.45})), runOf = new Int8Array(NH).fill(-1);
RUNS.forEach((r,k) => {
  for (let i = Math.ceil(r.a/HS);i*HS <= r.b;i++) runOf[i] = k
})
const HT = [-1,1].map(sd => {
  const a = new Float32Array(NH), k = new Float32Array(NH);
  for (let i = 0;i < NH;i++) k[i] = K.half(Math.min(i*HS, K.LEN-.01), sd);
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
const outAt = (s,d,sd) => {
  d = Math.max(0, d);
  return Math.max(TH+.035+.075*d+(fb(s*.11+sd*9, d*.22, 81)-.5)*.10*sm(0, 1.5, d), d < .30 ? TH+.13*sm(.0, .06, d) : 0)
}
const inGap = (s,e=.3) => {
    for (const g of K.GAPS)
      if (s > g.a-e && s < g.b+e) return true;
    return false
  },
  inTower = (s,e=.4) => {
    for (const w of T)
      if (s > w.s0-e && s < w.s1+e) return true;
    return false
  }
const onPlank = (x,z,m=.15) => {
  for (const q of K.RAMPS) {
    const dx = x-q.x, dz = z-q.z, f = dx*Math.sin(q.h)-dz*Math.cos(q.h), l = dx*Math.cos(q.h)+dz*Math.sin(q.h);
    if (f > -m && f < q.l+m && Math.abs(l) < q.w/2+m) return true
  }
  for (const q of K.BRIDGES) {
    const dx = q.x1-q.x0, dz = q.z1-q.z0, n = dx*dx+dz*dz, f = ((x-q.x0)*dx+(z-q.z0)*dz)/n;
    if (f > -.03 && f < 1.03 && Math.abs((x-q.x0)*dz-(z-q.z0)*dx)/Math.sqrt(n) < q.w/2+m) return true
  }
  return false
}
const OB = K.OBST.filter(o => o.kind != 'tree'), onThing = (s,t,m=0) => {
  for (const o of OB)
    if (Math.hypot(s-o.s, t-o.t) < o.r+m) return true;
  return false
}
// ------------------------------------------------------------------ what the wall has laid
export const TS = .05, NT = Math.ceil(K.LEN/TS)+2
// IN.wall = [{c:kind 0 pavers | 1 laid | 2 seen from all sides, o, p, q, b, n}], as wall.js hands them to the graphics card
function survey(W) {
  const top = [0,1].map(() => new Float32Array(NT*3).fill(-9)), PV = {s:[],t:[],a:[],b:[]}, row = [], O = {}, L = {};
  let n = 0
  const pav = (s,t,a,b) => {
    const i = PV.s.length;
    PV.s.push(s);
    PV.t.push(t);
    PV.a.push(a);
    PV.b.push(b);
    for (let k = Math.floor((s-a)/.2);k <= Math.floor((s+a)/.2);k++) (row[k] || (row[k] = [])).push(i)
  }
  if (W)
    for (const w of W) {
      const sg = K.nearest(w.o[0], w.o[2]).s;
      let hint = sg;
      for (let i = 0;i < w.n;i++) {
        const x = w.o[0]+w.p[i*3], y = w.o[1]+w.p[i*3+1], z = w.o[2]+w.p[i*3+2];
        if (!K.locate(x, z, hint, L)) {
          hint = sg;
          continue
        }
        const s = L.s, t = L.t, sd = t < 0 ? 0 : 1, ay = K.axisY(s), h = hw(s, t), a = Math.abs(t)-h;
        hint = s;
        if (y < ay-.35 || a > TH+.12) continue
        let qx = w.q[i*4]/32767, qy = w.q[i*4+1]/32767, qz = w.q[i*4+2]/32767, qw = w.q[i*4+3]/32767;
        const hx = w.b[i*4]/32767, hy = w.b[i*4+1]/32767, hz = w.b[i*4+2]/32767
        const X = [1-2*(qy*qy+qz*qz),2*(qx*qy+qz*qw),2*(qx*qz-qy*qw)], Y = [2*(qx*qy-qz*qw),1-2*(qx*qx+qz*qz),2*(qy*qz+qx*qw)],
          Z = [2*(qx*qz+qy*qw),2*(qy*qz-qx*qw),1-2*(qx*qx+qy*qy)], hd = K.head(s), fx = Math.sin(hd), fz = -Math.cos(hd), rx = -fz,
          rz = fx, e = (u,v) => Math.abs(X[0]*u+X[2]*v)*hx+Math.abs(Y[0]*u+Y[2]*v)*hy+Math.abs(Z[0]*u+Z[2]*v)*hz
        const up = Math.abs(X[1])*hx+Math.abs(Y[1])*hy+Math.abs(Z[1])*hz, ty = y+up-ay;
        n++
        if (a < -.02 && Math.abs(Y[1]) > .88 && (w.c == 0 || w.c == 2 && Math.min(hx, hz) > .055)) {
          const dk = K.deckY(s);
          if (dk > -900 && Math.abs(y+Math.abs(Y[1])*hy-(K.zoneAt(s).kind == 's' ? dk : ay)) < .07)
            pav(s, t, Math.abs(X[0]*fx+X[2]*fz)*hx+Math.abs(Z[0]*fx+Z[2]*fz)*hz, Math.abs(X[0]*rx+X[2]*rz)*hx+Math.abs(Z[0]*rx+Z[2]*rz)*hz)
        }
        if (w.c && a > -.08) {
          const es = e(fx, fz)*.86, et = e(rx, rz)*.8, A = top[sd];
          for (let k = Math.max(0, Math.ceil((s-es)/TS));k*TS <= s+es && k < NT;k++) {
            const v = y+up-K.axisY(k*TS);
            for (let j = 0;j < 3;j++) {
              const c = .066+j*.133;
              if (Math.abs(c-a) <= et+.03 && v > A[k*3+j]) A[k*3+j] = v
            }
          }
        }
      }
    }
  // no wall in this picture: paving and tops from the plan alone
  if (!n) {
    for (let k = 0;k < NT;k++) {
      const s = Math.min(k*TS, K.LEN-.1);
      for (let e = 0;e < 2;e++) {
        const sd = e ? 1 : -1;
        let p = K.parapet(s, sd);
        if (p > 5) p = -9; else if (p > 1 && sd < 0) {
          const f = ((s+K.OPEN/2)%K.MERLON);
          p = f < K.OPEN ? .78 : 1.45
        }
        for (let j = 0;j < 3;j++) top[e][k*3+j] = p || .03
      }
    }
    for (let s = 0, i = 0;s < K.LEN;s += .196,i++)
      if (!inTower(s, 0) && !inGap(s, 0))
        for (let t = -2.5+(i&1)*.19;t < 2.5;t += .385)
          if (Math.abs(t) < hw(s, t) && vn(s*.45, t*.55+9, 5)*.6+vn(s*1.6, t*1.7+30, 6)*.4 < 1-.45*K.ruin(s)) pav(s+.098, t, .094, .189)
  }
  const S = Float32Array.from(PV.s), P = Float32Array.from(PV.t), A = Float32Array.from(PV.a), B = Float32Array.from(PV.b), r = {d:0,i:0}
  // distance to the nearest paver (negative = on top of it, metres to its edge) and which one it is
  const near = (s,t) => {
    let d = 9, b = -1;
    const k = Math.floor(s/.2);
    for (let j = k-1;j <= k+1;j++) {
      const l = row[j];
      if (l)
        for (const i of l) {
          const q = Math.max(Math.abs(s-S[i])-A[i], Math.abs(t-P[i])-B[i]);
          if (q < d) {
            d = q;
            b = i
          }
        }
    }
    r.d = d;
    r.i = b;
    return r
  }
  // the joint next to a point: moves it to the edge of its paver. dir 0 = joint across the wall, 1 = along it
  const J = {s:0,t:0,dir:0,bare:0};
  const joint = (s,t) => {
    const q = near(s, t);
    J.s = s;
    J.t = t;
    J.dir = 0;
    J.bare = q.d > .03 ? 1 : 0;
    if (q.d > .004 || q.i < 0) return J;
    const i = q.i, ds = s-S[i], dt = t-P[i], a = A[i]-Math.abs(ds), b = B[i]-Math.abs(dt);
    if (a < b) {J.s = S[i]+(ds < 0 ? -1 : 1)*(A[i]+.004)} else {
      J.t = P[i]+(dt < 0 ? -1 : 1)*(B[i]+.004);
      J.dir = 1
    }
    return J
  }
  return{n,top,near,joint,pavers:S.length}
}
// ------------------------------------------------------------------ store of instances, one per kind: x,y,z, size, quaternion, importance, three free numbers, chunk
class Store{
  constructor() {
    this.a = new Float32Array(4096*12);
    this.k = new Int32Array(4096);
    this.n = 0
  }
  put(k,x,y,z,s,qx,qy,qz,qw,r1,r2,r3,r4) {
    if (this.n >= this.k.length) {
      const b = new Float32Array(this.a.length*2);
      b.set(this.a);
      this.a = b;
      const c = new Int32Array(this.k.length*2);
      c.set(this.k);
      this.k = c
    }
    const i = this.n++*12, a = this.a;
    this.k[this.n-1] = k;
    a[i] = x;
    a[i+1] = y;
    a[i+2] = z;
    a[i+3] = s;
    a[i+4] = qx;
    a[i+5] = qy;
    a[i+6] = qz;
    a[i+7] = qw;
    a[i+8] = r1;
    a[i+9] = r2;
    a[i+10] = r3;
    a[i+11] = r4
  }
}
// cells of the picture of single leaves: numbers in the table LC of plants.js. Mostly brown and curled, few red ones
const LEAFW = [0,0,1,1,2,2,2,2,3,3,3,4,5,6,6,7,7,7,8,9,9,10,10,10,11,11,12,12,12,2,7]
export function place(IN,log=() => {}) {
  const ST = {};
  for (const n of NAMES) ST[n] = new Store;
  const O = {}, SV = survey(IN.wall), {top,near,joint} = SV, LAKE = K.LAKE;
  log('survey')
  // height of the masonry above the axis on side sd, d metres outwards from the inner face
  const TT = (s,sd,j) => top[sd < 0 ? 0 : 1][clamp(Math.round(s/TS), 0, NT-1)*3+j],
    topAt = (s,sd,d) => TT(s, sd, clamp(Math.floor(d/.1334), 0, 2)),
    topM = (s,sd) => {
      const a = TT(s, sd, 0), b = TT(s, sd, 1), c = TT(s, sd, 2);
      return Math.max(Math.min(a, b), Math.min(Math.max(a, b), c))
    }
  // smooth top for whatever hangs over it: middle value of 25 cm
  const TOPS = [-1,1].map(sd => {
      const a = new Float32Array(NH);
      for (let i = 0;i < NH;i++) {
        const v = [-2,-1,0,1,2].map(k => topM(i*HS+k*.05, sd)).sort((p,q) => p-q);
        a[i] = v[2]
      }
      return a
    }),
    topY = (s,sd) => TOPS[sd < 0 ? 0 : 1][clamp(Math.floor(s/HS+.5), 0, NH-1)]
  const broken = (s,sd) => {
    const r = K.ruin(s);
    return r > .05 && !(r < .35 && topY(s, sd) > (sd < 0 ? 1.36 : .80))
  }
  // ---- ground beside the wall, from the strip of heights sent along: 1 m steps
  const GR = IN.ground,
    gy = (s,t) => {
      const x = clamp(s, 0, GR.n-1.001), y = clamp(t+GR.t, 0, GR.m-1.001), i = x|0, j = y|0, f = x-i, g = y-j, h = GR.h, k = i*GR.m+j;
      return mix(mix(h[k], h[k+1], g), mix(h[k+GR.m], h[k+GR.m+1], g), f)
    }
  // ---- how to stand
  const q4 = [0,0,0,1],
    quat = (nx,ny,nz,yaw) => {
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      let w = 1+ny, x = nz, z = -nx, m = 1/Math.hypot(x, z, w);
      x *= m;
      z *= m;
      w *= m;
      const s = Math.sin(yaw/2), c = Math.cos(yaw/2);
      q4[0] = x*c-z*s;
      q4[1] = w*s;
      q4[2] = z*c+x*s;
      q4[3] = w*c;
      return q4
    }
  const ck = (n,s,band) => Math.floor(s/CL[n])*3+band
  const put = (n,s,x,y,z,sc,nx,ny,nz,yaw,r1,r2=R(),r3=R(),r4=R(),band=0) => {
    const q = quat(nx, ny, nz, yaw);
    ST[n].put(ck(n, s, band), x, y, z, sc, q[0], q[1], q[2], q[3], r1, r2, r3, r4)
  }
  // a leaf with its long axis along (ax,ay,az) and its face along n
  const leafAt = (sp,s,x,y,z,sc,ax,ay,az,nx,ny,nz,r1,cell,r4) => {
    let l = 1/(Math.hypot(nx, ny, nz) || 1);
    nx *= l;
    ny *= l;
    nz *= l;
    l = ax*nx+ay*ny+az*nz;
    ax -= l*nx;
    ay -= l*ny;
    az -= l*nz;
    l = 1/(Math.hypot(ax, ay, az) || 1);
    ax *= l;
    ay *= l;
    az *= l;
    const cx = ay*nz-az*ny, cy = az*nx-ax*nz, cz = ax*ny-ay*nx, t = ax+ny+cz;
    let X, Y, Z, W
    if (t > 0) {
      const r = Math.sqrt(1+t)*2;
      W = r/4;
      X = (nz-cy)/r;
      Y = (cx-az)/r;
      Z = (ay-nx)/r
    } else if (ax > ny && ax > cz) {
      const r = Math.sqrt(1+ax-ny-cz)*2;
      W = (nz-cy)/r;
      X = r/4;
      Y = (nx+ay)/r;
      Z = (cx+az)/r
    } else if (ny > cz) {
      const r = Math.sqrt(1+ny-ax-cz)*2;
      W = (cx-az)/r;
      X = (nx+ay)/r;
      Y = r/4;
      Z = (cy+nz)/r
    } else {
      const r = Math.sqrt(1+cz-ax-ny)*2;
      W = (ay-nx)/r;
      X = (cx+az)/r;
      Y = (cy+nz)/r;
      Z = r/4
    }
    ST[sp].put(ck(sp, s, 0), x, y, z, sc, X, Y, Z, W, r1, R(), (cell+.12+.76*R())/26, r4)
  }
  const surfY = s => {
    const y = K.deckY(s);
    return y < -900 ? null : K.zoneAt(s).kind == 's' ? y : K.axisY(s)
  }
  // stand at (s,t) on the walkway: fills O with place and tilt; false over a gap or a plank
  const on = (s,t,m=0) => {
    const y = surfY(s);
    if (y === null || inTower(s, .05)) return false;
    K.at(s, t, O);
    const g = K.zoneAt(s).kind == 's' ? 0 : K.slope(s);
    O.nx = -O.fx*g;
    O.nz = -O.fz*g;
    O.y = y;
    return m < 0 || !onPlank(O.x, O.z, m)
  }
  const lane = s => .32*Math.sin(s*.11)+.25*(vn(s*.05, 3, 7)-.5)
  // green or dry: 0 straw .. 1 green; goes in patches of a few metres and follows shade and shelter
  const gre = (s,t,w=0) => clamp(vn(s*.33+7, t*.38+20, 61)*.62+vn(s*.9, t*1.1, 62)*.38+w+(R()-.5)*.3)
  // a low cushion of litter (ly 0) or matted grass (ly 1): half length a along the wall, half width b, height h, metres
  const pad = (s,x,y,z,a,b,h,nx,nz,yaw,ly,r1,band=0) => put('mat', s, x, y, z, a, nx, 1, nz, yaw, r1, R(), clamp(b/a/1.6), (ly*128+4+clamp(h/a/.5)*119)/255, band)
  const leafC = () => LEAFW[R()*LEAFW.length|0], leafSize = () => .046+.056*Math.pow(R(), 1.3)
  const lay = (s,t,h,tilt,sc,r1,y=null) => {
    if (!on(s, t, .02)) return;
    const a = R()*6.283, b = R()*6.283, k = Math.sqrt(R())*tilt;
    leafAt('leaf', s, O.x, (y ?? O.y)+h, O.z, sc, Math.cos(a), 0, Math.sin(a), O.nx+Math.cos(b)*k, 1, O.nz+Math.sin(b)*k, r1, leafC(), clamp(h*4))
  }
  const YARD = K.zone('yard')?.a ?? 1e9, yaw_ = () => R()*6.283
  // where the wind has gathered leaves: long bays along the parapets with clear gaps between; more on the lee side (right) and in the shelter of merlons
  const drift = (s,sd) => sm(.47, .66, vn(s*.15, sd*3+20, 31)*.60+vn(s*.52, sd*3+40, 32)*.40+(sd > 0 ? .035 : 0))
  // ================================================================ the walkway, 25 cm at a time
  const DC = .25, N0 = Math.floor((T[0].s1+.3)/DC), N1 = Math.floor((K.LEN-.6)/DC)
  for (let c = N0;c < N1;c++) {
    const s0 = c*DC;
    if (inTower(s0, .3) || inGap(s0+.12, .1)) continue;
    const r = K.ruin(s0), st = K.zoneAt(s0).kind == 's', yard = s0 > YARD, H = [hw(s0, -1),hw(s0, 1)], lc = lane(s0), wild = sm(.25, .85, r),
      lw = mix(1.45, .60, sm(.15, .75, r)), S = () => s0+R()*DC, V = (s0+.13)*.16
    for (const e of[0,1]) {
      const sd = e ? 1 : -1, h = H[e], lush = vn(V, sd*7+5, 33)*.6+vn(s0*.55, sd*7, 34)*.4, sh = sd < 0 ? .16 : -.05
      // --- foot of the parapet: grass in the crack between wall and paving, and along the kerb stones
      seed(c, e, 1);
      let n = (2.6+12*sm(.38, .74, lush)+6*r)*DC;
      for (let i = 0;i < n;i++) {
        if (i+1 > n && R() > n-i) break;
        const s = S(), k = R();
        let t = sd*(h-.012-.03*R());
        if (k < .34) {
          const j = joint(s, sd*(h-.30+.05*(R()-.5)));
          t = j.t
        }
        if (!on(s, t)) continue;
        put('joint', s, O.x, O.y-.007, O.z, (.8+1.0*Math.pow(R(), 1.5))*(1+.3*r), O.nx*.5-sd*O.rx*.18, 1, O.nz*.5-sd*O.rz*.18, -O.h+1.571+(R()-.5)*.5, R(), R(), R(), gre(s, t, sh+.1))
      }
      seed(c, e, 2);
      if (R() < (.20+1.5*sm(.55, .80, lush)+.5*r)*DC && !yard) {
        const s = S(), t = sd*(h-.04-.05*R());
        if (on(s, t, .3) && !onThing(s, t, .2)) {
          put('clump', s, O.x, O.y-.012, O.z, .42+.50*R(), O.nx*.4-sd*O.rx*.34, 1, O.nz*.4-sd*O.rz*.34, yaw_(), R(), R(), R(), gre(s, t, sh));
          pad(s, O.x, O.y-.004, O.z, .13+.10*R(), .07+.04*R(), .022, O.nx, O.nz, -O.h+1.571, 1, R())
        }
      }
      seed(c, e, 3);
      if (R() < (.7+3.4*sm(.45, .78, lush)*(e ? .8 : 1.3)+1.2*r)*DC) {
        const s = S(), t = sd*(h-.02-.08*R()*R());
        if (on(s, t))
          put('moss', s, O.x, O.y-.010, O.z, .022+.050*R()*R(), O.nx, 1, O.nz, yaw_(), R())
      }
      seed(c, e, 4);
      if (R() < (.10+.55*sm(.70, .9, lush)+.25*r)*DC) {
        const s = S(), t = sd*(h-.02-.03*R());
        if (on(s, t, .2))
          put('flower', s, O.x, O.y-.008, O.z, .65+.55*R(), O.nx*.4-sd*O.rx*.35, 1, O.nz*.4-sd*O.rz*.35, yaw_(), R())
      }
      seed(c, e, 5);
      if (R() < (.06+.34*sm(.55, .85, lush)*(e ? .3 : 1)+.12*r)*DC && !yard) {
        const s = S(), t = sd*(h-.02);
        if (on(s, t, .3))
          put('fern', s, O.x, O.y-.01, O.z, .55+.55*R(), -sd*O.rx*.40, 1, -sd*O.rz*.40, Math.atan2(sd*O.rz, -sd*O.rx)+(R()-.5)*.6, R())
      }
      // --- fallen leaves: a bank against the foot of the parapet, hollow behind where it leans on the wall, loose leaves on its back and around it
      const par = K.parapet(s0, sd), d = drift(s0, sd)*(yard ? .7 : 1)*(par > .15 ? 1 : .45*r)
      if (d > .04 && !st) {
        seed(c, e, 6);
        const wd = (.13+.40*d*(.7+.6*vn(s0*.8, e, 63)))*(e ? 1.1 : .95), hh = .022+.085*d*(.6+.7*vn(s0*1.1, e+4, 64)), s = s0+DC*(.3+.4*R()), t = sd*(h-.02);
        if (on(s, t, .1))
          pad(s, O.x, O.y-.012, O.z, .24+.16*R(), wd, hh, O.nx, O.nz, -O.h+1.571+(R()-.5)*.10, 0, R()*.5)
        n = 110*wd*DC;
        for (let i = 0;i < n;i++) {
          const u = Math.sqrt(R())*R(), x = u*wd*1.5, s = S(), y = Math.max(0, hh*(1-(x/wd)**2))*.86;
          lay(s, sd*(h-.03-x), y+.004+.012*R(), x < wd ? .34+.55*R() : .22, leafSize(), R()*(x < wd ? .8 : 1))
        }
        n = 7*d*DC;
        for (let i = 0;i < n;i++)
          if (R() < n-i)
            lay(S(), sd*(h-.05-wd-R()*R()*.9), .004+.005*R(), .2, leafSize(), .2+.8*R())
      }
      if (R() < .8*d*DC) {
        const s = S(), t = sd*(h-.08-.25*R());
        if (on(s, t))
          put('twig', s, O.x, O.y+.012+.03*d, O.z, .10+.20*R(), O.nx+(R()-.5)*.22, 1, O.nz+(R()-.5)*.22, yaw_(), R())
      }
      // --- the wild parts: from the trodden line to the edge an unbroken fringe, low at the path, knee-high at the edge
      if (wild > .02) {
        const W = h-lw, cov = sm(.30, .52, vn(s0*.23, sd*9+13, 65)*.55+vn(s0*.8, sd*5, 66)*.45+.12*wild)*wild, ar = Math.max(0, W+(sd*lc < 0 ? .15 : -.05))*DC
        const at = (k,m) => {
          const s = S(), u = Math.pow(R(), k);
          const t = sd*(h-.02-u*(W+.25));
          const off = Math.abs(t-lc);
          if (off < lw-.12 || onThing(s, t, m)) return null;
          if (!on(s, t, .12+m)) return null;
          O.s = s;
          O.t = t;
          O.e = clamp(1-(h-sd*t)/Math.max(.4, W));
          O.b = near(s, t).d > .035 ? 1 : 0;
          return O
        }
        if (!st) {
          seed(c, e, 10);
          n = ar*11*cov;
          for (let i = 0;i < n;i++) {
            if (i+1 > n && R() > n-i) break;
            const p = at(.8, .1);
            if (!p) continue;
            if (!p.b && R() > sm(.78, 1., p.e)*.6) continue;
            const a = .16+.26*R();
            pad(p.s, O.x, O.y-.014, O.z, a, a*(.40+.4*R()), (p.b ? .016+.05*p.e : .020)*(.7+.6*R()), O.nx, O.nz, yaw_(), R() < .90 ? 1 : 0, R()*.6)
          }
        }
        seed(c, e, 11);
        n = ar*(st ? 4 : 17)*cov;
        for (let i = 0;i < n;i++) {
          if (i+1 > n && R() > n-i) break;
          const p = at(1.05, 0);
          if (!p) continue;
          put('clump', p.s, O.x, O.y-.012, O.z,(.40+.45*R()+.42*p.e), O.nx*.4+(R()-.5)*.25-sd*O.rx*.12*p.e, 1, O.nz*.4+(R()-.5)*.25-sd*O.rz*.12*p.e, yaw_(), R(), R(), R(), gre(p.s, p.t))
        }
        seed(c, e, 12);
        n = ar*(st ? 2 : 6.5)*cov;
        for (let i = 0;i < n;i++) {
          if (i+1 > n && R() > n-i) break;
          const p = at(2.1, .1);
          if (!p || p.e < .30) continue;
          put('tall', p.s, O.x, O.y-.025, O.z, .48+.48*R()*(.5+.5*p.e), O.nx*.3+(R()-.5)*.2, 1, O.nz*.3+(R()-.5)*.2, yaw_(), R(), R(), R(), gre(p.s, p.t, -.12))
        }
        seed(c, e, 13);
        n = ar*(st ? 3 : 14)*cov;
        for (let i = 0;i < n;i++) {
          if (i+1 > n && R() > n-i) break;
          const p = at(.75, 0);
          if (!p) continue;
          const j = st ? joint(p.s, p.t) : null;
          if (j && !on(j.s, j.t)) continue;
          put(st ? 'joint' : 'sod', p.s, O.x, O.y-.006, O.z, .75+.7*R(), O.nx, 1, O.nz, yaw_(), R(), R(), R(), gre(p.s, p.t, .12))
        }
        seed(c, e, 14);
        n = ar*2.6*cov;
        for (let i = 0;i < n;i++) {
          if (i+1 > n && R() > n-i) break;
          const p = at(1.4, .1);
          if (!p) continue;
          const q = R(), y = yaw_();
          if (q < .34)
            put('flower', p.s, O.x, O.y-.01, O.z, .7+.6*R(), O.nx, 1, O.nz, y, R());
          else if (q < .62 && p.e > .3)
            put('weed', p.s, O.x, O.y-.02, O.z, .5+.55*R(), O.nx*.3, 1, O.nz*.3, y, R());
          else if (q < .72 && p.e > .5) put('fern', p.s, O.x, O.y-.01, O.z, .7+.5*R(), O.nx, 1, O.nz, y, R());
          else if (q < .80 && p.e > .62)
            put('bramble', p.s, O.x, O.y-.02, O.z, .45+.35*R(), O.nx, 1, O.nz, y, R());
          else if (q > .93 && p.e > .72 && par < .5)
            put(R() < .6 ? 'smoke' : 'thorn', p.s, O.x, O.y-.05, O.z, .42+.30*R(), O.nx+sd*O.rx*.35, 1, O.nz+sd*O.rz*.35, y, R()*.7);
          else
            put('moss', p.s, O.x, O.y-.012, O.z, .04+.06*R(), O.nx, 1, O.nz, y, R())
        }
        // leaves caught in the grass
        seed(c, e, 15);
        n = ar*16*cov;
        for (let i = 0;i < n;i++) {
          const p = at(.9, 0);
          if (p) lay(p.s, p.t, .012+.05*R()*p.e, .8, leafSize(), .1+.9*R())
        }
      }
      // --- broken tops: grass, wormwood and shrubs with their roots in the rubble
      if (r > .05) {
        const p = vn(s0*.21, sd*9+3, 37)*.65+vn(s0*.9, sd*9, 38)*.35, m = sm(.34, .66, p)*(.35+.65*r);
        seed(c, e, 20);
        n = (2+12*m)*DC*(.4+.6*r);
        const spot = (a,b) => {
          const s = S(), d = a+(b-a)*R();
          if (!broken(s, sd) || inGap(s, .5)) return null;
          const y = Math.min(topAt(s, sd, d), topAt(s-.05, sd, d), topAt(s+.05, sd, d));
          if (y < -.5 || y > 1.7) return null;
          K.at(s, sd*(hw(s, sd)+d), O);
          if (onPlank(O.x, O.z, .4)) return null;
          O.y = K.axisY(s)+y-.012;
          O.s = s;
          O.d = d;
          return O
        }
        for (let i = 0;i < n;i++) {
          if (i+1 > n && R() > n-i) break;
          const o = spot(.03, .36);
          if (!o) continue;
          const q = R(), L = sd*(o.d-.16)*1.6, ax = O.rx*L, az = O.rz*L, y = O.y;
          if (i == 0 || R() < .4)
            pad(o.s, O.x, y-.008, O.z, .11+.12*R(), .09+.07*R(), .03+.02*R(), 0, 0, yaw_(), R() < .8 ? 1 : 0, R()*.6)
          if (q < .50)
            put('clump', o.s, O.x, y, O.z, .55+.65*R(), ax, 1, az, yaw_(), R(), R(), R(), gre(o.s, sd*3, -.1));
          else if (q < .74)
            put('tall', o.s, O.x, y-.02, O.z, .50+.50*R(), ax*.5, 1, az*.5, yaw_(), R(), R(), R(), gre(o.s, sd*3, -.2));
          else if (q < .84)
            put('weed', o.s, O.x, y, O.z, .7+.6*R(), ax*.4, 1, az*.4, yaw_(), R());
          else if (q < .89)
            put('bramble', o.s, O.x, y-.02, O.z, .5+.5*R(), ax*2, 1, az*2, yaw_(), R());
          else if (q < .95)
            put('flower', o.s, O.x, y, O.z, .9+.6*R(), ax*.4, 1, az*.4, yaw_(), R());
          else put('moss', o.s, O.x, y, O.z, .05+.07*R(), 0, 1, 0, yaw_(), R())
        }
        seed(c, e, 21);
        if (R() < (.12+.5*sm(.5, .78, p))*DC*r) {
          const o = spot(.14, .30);
          if (o && topY(o.s, sd) < .7 && !inGap(o.s, 1.5) && !onPlank(O.x, O.z, 1.1)) {
            const q = R();
            put(q < .45 ? 'smoke' : q < .75 ? 'thorn' : 'plume', o.s, O.x, O.y-.07, O.z, q < .75 ? .50+.55*R() : .60+.3*R(), O.rx*sd*.5, 1, O.rz*sd*.5, yaw_(), R()*.6)
          }
        }
      }
    }
    // --- the open paving: single tufts and moss in real joints, off the riding line
    seed(c, 0, 30);
    {
      const n = (yard ? 9 : 2.2+5*r)*DC*(H[0]+H[1])*.5;
      for (let i = 0;i < n;i++) {
        if (i+1 > n && R() > n-i) break;
        const s = S(), t = mix(-H[0]+.1, H[1]-.1, R()), off = Math.abs(t-lc), k = sm(lw*.62, lw+.35, off)*(.14+.86*sm(.48, .74, vn(s*.6, t*.8, 35)))+.04*r;
        if (R() > k) continue;
        const j = joint(s, t);
        if (!on(j.s, j.t)) continue;
        if (R() < .22)
          put('moss', j.s, O.x, O.y-.012, O.z, .016+.022*R(), O.nx, 1, O.nz, yaw_(), R());
        else
          put('joint', j.s, O.x, O.y-.009, O.z, (.55+.75*R())*(1+.5*j.bare), O.nx*.5, 1, O.nz*.5, -O.h+(j.dir ? 1.571 : 0)+(R()-.5)*.3, .1+.9*R(), R(), R(), gre(j.s, j.t))
      }
    }
    // bare earth where paving is missing: low turf at both sides of the path
    if (r > .08 && !st) {
      seed(c, 0, 31);
      const n = 22*DC*(H[0]+H[1]);
      for (let i = 0;i < n;i++) {
        const s = S(), t = mix(-H[0], H[1], R()), off = Math.abs(t-lc);
        if (near(s, t).d < .04) continue;
        const k = sm(lw-.18, lw+.40, off)*(.35+.65*sm(.35, .6, vn(s*.5, t*.7+50, 36)));
        if (R() > k*.55 || !on(s, t, .05) || onThing(s, t)) continue;
        const q = R();
        if (q < .62)
          put('sod', s, O.x, O.y-.010, O.z, .65+.7*R(), O.nx, 1, O.nz, yaw_(), R(), R(), R(), gre(s, t, .1));
        else if (q < .80)
          pad(s, O.x, O.y-.014, O.z, .10+.18*R(), .09+.10*R(), .02+.02*R(), O.nx, O.nz, yaw_(), 1, R()*.7);
        else if (q < .93)
          put('clump', s, O.x, O.y-.012, O.z, .35+.45*R(), O.nx*.4, 1, O.nz*.4, yaw_(), R(), R(), R(), gre(s, t));
        else
          put('moss', s, O.x, O.y-.014, O.z, .03+.05*R(), O.nx, 1, O.nz, yaw_(), R())
      }
    }
    // --- loose leaves on the open floor, few on the riding line; they gather in eddies
    seed(c, 0, 32);
    {
      const ed = sm(.40, .75, vn(s0*.10, 9, 39)*.6+vn(s0*.4, 3, 40)*.4), n = (1.3+4.5*ed+2.5*r)*DC*(H[0]+H[1])*(yard ? .8 : 1);
      for (let i = 0;i < n;i++) {
        if (i+1 > n && R() > n-i) break;
        const s = S(), t = mix(-H[0]+.05, H[1]-.05, R()), off = Math.abs(t-lc);
        if (R() < .72*sm(1.0, .3, off)) continue;
        lay(s, t, .004+.005*R(), .20, leafSize(), .05+.95*R())
      }
    }
  }
  log('deck')
  // ---- steps: leaves lie in the corner behind every tread, grass in its crack, banks in the angle of parapet and tread
  K.STEPS.forEach((q,i) => {
    if (inTower(q.a, .1) || q.b-q.a < .06) return;
    const r = K.ruin(q.a), H = [hw(q.a, -1),hw(q.a, 1)], w = q.b-q.a;
    for (const e of[0,1]) {
      seed(i, e, 40);
      const sd = e ? 1 : -1, h = H[e], d = drift(q.a, sd)*(K.parapet(q.a, sd) > .15 ? 1 : .4);
      if (d > .08) {
        const wd = .16+.42*d*(.6+.8*R()), hh = .03+.07*d, s = q.a+.012;
        if (on(s, sd*(h-.02), .1)) {
          O.y = q.y;
          pad(s, O.x, q.y-.012, O.z, wd, Math.min(w*.72, .30), hh, 0, 0, -O.h, 0, R()*.5)
        }
        const n = 70*wd*Math.min(w, .4)*1.3;
        for (let k = 0;k < n;k++) {
          const u = R()*R()*wd*1.5, x = .02+R()*(w-.06), y = hh*Math.max(0, 1-(u/wd)**2-(x/Math.min(w*.72, .3))**2)*.86;
          lay(q.a+x, sd*(h-.03-u), y+.004+.01*R(), .3+.5*R(), leafSize(), R()*.9, q.y)
        }
      }
      const n = (1+3.2*r)*(1+d);
      for (let k = 0;k < n;k++) {
        const t = sd*(h-Math.pow(R(), 1.7)*1.3), x = .02+Math.pow(R(), 1.6)*(w-.06);
        lay(q.a+x, t, .004+.008*R(), .3, leafSize(), .1+.9*R(), q.y)
      }
      if (R() < .16+.4*r) {
        const t = sd*(h-.04-1.1*R()*R());
        if (on(q.a+.006, t))
          put('joint', q.a+.006, O.x, q.y-.005, O.z, .7+.9*R(), O.fx*.3, 1, O.fz*.3, -O.h+1.571, R(), R(), R(), gre(q.a, t))
      }
    }
  })
  log('steps')
  // ================================================================ the creeper. Path coordinate q on one side of the wall: 0 = foot of the inner face, up to the top, across it, down the outer face
  const VP = {},
    surf = (s,sd,q,lift) => {
      const tp = topY(s, sd), w = TH+.08, H0 = hw(s, sd);
      K.at(s, 0, O);
      const rx = O.rx*sd, rz = O.rz*sd;
      let off, h, nx, ny, nz, ux, uy, uz;
      if (q < tp) {
        off = -(lift+.036*sm(tp-.22, tp-.12, q));
        h = q;
        nx = -rx;
        ny = 0;
        nz = -rz;
        ux = 0;
        uy = 1;
        uz = 0
      } else if (q < tp+w) {
        off = -.036+(q-tp);
        h = tp+lift*.7;
        const e = (q-tp)/w;
        nx = rx*(e-.5)*.9;
        ny = 1;
        nz = rz*(e-.5)*.9;
        ux = rx;
        uy = 0;
        uz = rz
      } else {
        const d = q-tp-w;
        h = tp-d;
        off = (h > -.05 ? TH+.036*sm(.22, .12, d) : outAt(s, -h, sd))+lift;
        nx = rx;
        ny = .07;
        nz = rz;
        ux = 0;
        uy = -1;
        uz = 0
      }
      VP.x = O.x+rx*(H0+off);
      VP.y = K.axisY(s)+h;
      VP.z = O.z+rz*(H0+off);
      VP.nx = nx;
      VP.ny = ny;
      VP.nz = nz;
      VP.ux = ux;
      VP.uy = uy;
      VP.uz = uz;
      VP.fx = O.fx;
      VP.fz = O.fz;
      VP.tp = tp;
      VP.t = H0+off;
      return VP
    }
  const VN = [], ground = (s,sd,p) => gy(s, sd*p.t)
  // leaves overlap like shingles: stand off the wall on their stalks, tip down and outwards by 20-50 degrees
  const ivyLeaf = (s,sd,q,size,lf,old,r1) => {
    const p = surf(s, sd, q, lf), flat = Math.abs(p.ny) > .5, sg = R() < .5 ? -1 : 1, a = .35+.55*R(), ca = Math.cos(a), sa = Math.sin(a), tw = sg*(.15+.65*R()*R());
    let ax, ay, az, nx, ny, nz
    if (flat) {
      const b = R()*6.283;
      ax = Math.cos(b);
      ay = -.15;
      az = Math.sin(b);
      nx = p.nx*.5+(R()-.5)*.6;
      ny = 1;
      nz = p.nz*.5+(R()-.5)*.6
    } else {
      ax = p.nx*sa+p.fx*tw;
      ay = -ca;
      az = p.nz*sa+p.fz*tw;
      nx = p.nx*ca+p.fx*tw*.4+(R()-.5)*.3;
      ny = sa+.12;
      nz = p.nz*ca+p.fz*tw*.4+(R()-.5)*.3
    }
    const c = R();
    leafAt('ivy', s, p.x, p.y+(flat ? .01 : .02), p.z, size, ax, ay, az, nx, ny, nz, r1, 16+(c < .86-.35*old ? c*7|0 : c < .95-.2*old ? 6 : 7), clamp(lf*8, .05, 1));
    return p
  }
  const blob = (s,sd,q,sc,r1) => {
    const p = surf(s, sd, q, .016), flat = Math.abs(p.ny) > .5;
    leafAt('ivy', s, p.x, p.y, p.z, sc, flat ? p.ux : p.fx, 0, flat ? p.uz : p.fz, p.nx, p.ny, p.nz, r1, 24, 0)
  }
  // one shoot: a stem as one unbroken line of points, leaves to both sides, thin and small-leaved at its end. o: s,sd,q start; dir +1/-1; an = angle from straight on; len; r = thickness at the root; big = leaf size
  const shoot = (sd,s,q,dir,an,len,rad,big,dep,bare=0) => {
    const st = .045*Math.max(1, big), n = Math.max(3, Math.round(len/st)), P = [];
    let a = an, w = 0;
    for (let i = 0;i <= n;i++) {
      const u = i/n;
      if (inTower(s, .15) || inGap(s, .3) || q < -.01) break;
      const tp = topY(s, sd);
      if (tp < .12 && q < tp+TH) break;
      const p = surf(s, sd, q, .010+rad*.6);
      if (q > p.tp+TH+.5 && p.y < ground(s, sd, p)+.02) break;
      if (i%3 == 0 || i == n)
        P.push([p.x,p.y,p.z,p.nx,p.ny,p.nz,Math.max(.0011, rad*(1-.80*u)),s])
      if (u > bare) {
        const k = u > .8 ? 1 : 1+(R() < .45 ? 1 : 0);
        for (let j = 0;j < k;j++)
          ivyLeaf(s+(R()-.5)*.05, sd, q+(R()-.5)*.05, big*(.045+.055*R())*(u > .72 ? mix(1, .38, (u-.72)/.28) : 1), .018+.05*R()*(1-.5*u), u > .8 ? 1 : 0, R())
      }
      if (dep > 0 && i > 1 && i < n*.86 && R() < st*(1.5+.9*dep)) {
        const g = R() < .5 ? -1 : 1;
        shoot(sd, s, q, dir, a+g*(.55+.65*R()), len*(1-u)*(.35+.45*R())+.12, rad*.55*(1-.5*u), big*.95, dep-1, 0)
      }
      w += (R()-.5)*.5;
      w *= .8;
      a += w*.35-(a-an*.4)*.03;
      q += Math.cos(a)*st*dir;
      s += Math.sin(a)*st
    }
    if (P.length > 1) VN.push(P)
  }
  // the dense body of a plant: a ragged sheet with holes, big leaves in the middle, dark behind them
  const body = (s0,sd,o) => {
    const{c0,dir,h,w,step,big,over} = o, id = (s0*13|0)+sd*77, Q = (s,d) => (over ? Math.max(0, topY(s, sd)) : 0)+c0+dir*d,
      M = (a,e) => {
        const s = s0+a, W = w*(.35+.65*sm(0, h*.55, e))*(.75+.5*vn(e*2.1, id, 70)), n = vn(s*1.3+id, e*1.2, 71)*.5+vn(s*3.7+id, e*3.1, 72)*.5;
        return 1.0-(a/W)**2-(e/h)**2*.95+(n-.5)*2.1
      }
    for (let a = -w;a < w;a += step)
      for (let d = 0;d < h;d += step) {
        const s = s0+a+(R()-.5)*step, e = d+(R()-.5)*step, m = M(s-s0, e);
        if (m < .08 || R() > m*1.9 || inTower(s, .12) || inGap(s, .3)) continue;
        const q = Q(s, e);
        if (q < .03 || topY(s, sd) < .2) continue;
        const p = surf(s, sd, q, .03);
        if (q > p.tp+TH+.6 && p.y < ground(s, sd, p)+.10) continue;
        const k = sm(0, .7, m);
        ivyLeaf(s, sd, q, big*mix(.040, .066+.062*R(), k), .018+.085*R()*k, 1-k, R()*(k > .6 ? .75 : 1))
      }
    const b = step > .08 ? .30 : .17;
    for (let a = -w;a < w;a += b)
      for (let d = 0;d < h;d += b) {
        const s = s0+a+(R()-.5)*b*.6, e = d+(R()-.5)*b*.6, m = M(s-s0, e);
        if (m < .66 || inTower(s, .2) || inGap(s, .3)) continue;
        const q = Q(s, e);
        if (q < .05 || topY(s, sd) < .2) continue;
        const p = surf(s, sd, q, .02);
        if (q > p.tp+TH+.6 && p.y < ground(s, sd, p)+.12) continue;
        const jm = Math.abs(topY(s+.12, sd)-topY(s-.12, sd))+Math.abs(topY(s, sd)-q) < .16;
        if (!jm) blob(s, sd, q, b*(1.30+.45*R()), R()*.7)
      }
  }
  {
    const Z = n => K.zone(n), L = [], reg = (a,b,n,k) => {
      for (let i = 0;i < n;i++)
        L.push([mix(a, b, (i+.15+.7*hs(i, a|0, 5))/n),hs(i, a|0, 6) < .60 ? -1 : 1,k*(.7+.6*hs(i, a|0, 7))])
    }
    if (YARD > 1e8) {
      for (let s = 62;s < K.LEN-62;s += 60) reg(s, Math.min(s+60, K.LEN-60), 5, .8+.3*hs(s|0, 3, 5))
    } else {
    reg(110, 195, 6, 1);
    reg(216, 350, 8, 1);
    reg(600, 730, 5, .8);
    reg(840, 952, 8, 1);
    reg(976, 1140, 11, 1.1);
    reg(1220, 1415, 12, 1);
    reg(1440, 1590, 8, 1);
    reg(1606, 1716, 6, .9);
    reg(1745, 1788, 4, 1.2);
    L.push([42,-1,.8], [103,1,.9], [1722,-1,1.2])
    }
    // on the inner faces: rooted in the crack at the foot, or grown over the top from outside
    for (const[s,sd,k]of L) {
      seed(s*10, sd, 50);
      if (topY(s, sd) < .5 || inTower(s, .6)) continue;
      const z = R();
      if (z < .42) {
        const h = (.8+.9*R())*k, w = (.40+.6*R())*k;
        for (let i = 0;i < 2+k;i++)
          shoot(sd, s+(R()-.5)*.06, .01, 1, (R()-.5)*1.3, h*(1.05+.5*R()), .0075+.004*R(), 1, 2, .10);
        body(s, sd, {c0:.12,dir:1,h,w,step:.056,big:1})
      }
      else {
        const w = (.5+1.2*R())*k, h = (z < .86 ? .62+.55*R()*k : 1.0+.5*R());
        body(s, sd, {c0:TH+.10,dir:-1,over:1,h:h+TH*.5,w,step:.056,big:1});
        for (let i = 0;i < 3+w*5;i++) {
          const a = (R()-.5)*1.7*w, t = topY(s+a, sd);
          if (t < .4) continue;
          shoot(sd, s+a, t+TH+.05, -1, (R()-.5)*.7, TH+h*(.6+.75*R()), .005+.003*R(), .95, 1, .12)
        }
        // the trunk comes up the outer face from the ground
        const t = topY(s, sd), p = surf(s, sd, t+TH+.1, .02), dn = clamp(p.y-ground(s, sd, p), .5, 8);
        for (let i = 0;i < 2;i++)
          shoot(sd, s+(R()-.5)*.3, t+TH+.08+dn-.15, -1, (R()-.5)*.25, dn+.2, .016+.006*R(), 1.25, 1, .45)
      }
    }
    // outer faces: large sheets seen from the bends and from the other arm of the wall
    for (let s = 60, i = 0;s < (YARD > 1e8 ? K.LEN-60 : 1780);i++) {
      seed(i, 3, 51);
      s += 11+17*R();
      const sd = R() < .5 ? -1 : 1;
      if (inTower(s, 2.5) || inGap(s, 3.2) || topY(s, sd) < -1) continue;
      const up = R() < .45, t = Math.max(0, topY(s, sd));
      const p = surf(s, sd, t+TH+.1, .02), dn = clamp(p.y-ground(s, sd, p), 1.5, 7.5);
      if (up) {
        const h = 2.4+2.4*R(), w = 1+1.7*R();
        body(s, sd, {c0:TH+.08+dn-.25,dir:-1,over:1,h,w,step:.125,big:1.75});
        for (let j = 0;j < 4;j++)
          shoot(sd, s+(R()-.5)*.4, t+TH+.08+dn-.12, -1, (R()-.5)*1.1, h*(1.1+.5*R()), .015+.008*R(), 1.6, 1, .12)
      }
      else {
        const h = 1.6+2.7*R(), w = .9+1.6*R();
        body(s, sd, {c0:TH*.5,dir:1,over:1,h,w,step:.125,big:1.75});
        for (let j = 0;j < 3+w*2;j++)
          shoot(sd, s+(R()-.5)*1.7*w, t+TH*.6, 1, (R()-.5)*.6, h*(.8+.6*R()), .007, 1.4, 1, .1)
      }
    }
  }
  log('creeper')
  // ================================================================ ground beside the wall, out to 32 m. Trees shade it: little grows under them
  {
    const TR = IN.trees,
      tree = (x,z) => {
        if (!TR) return 0;
        const i = (x+2248)/4, j = (z+2708)/4, a = i|0, b = j|0;
        let v = 0;
        for (let p = -1;p <= 1;p++)
          for (let q = -1;q <= 1;q++) {
            const u = a+p, w = b+q;
            if (u >= 0 && w >= 0 && u < 1024 && w < 1024) v += TR[w*1024+u]*(p || q ? .5 : 1)
          }
        return clamp(v*.45)
      }
    const LO = {},
      clear = (s,x,z,m) => {
        const l = K.locate(x, z, -1, LO);
        if (!l) return true;
        const a = Math.abs(l.t);
        for (const w of T)
          if (l.s > w.s0-3-m && l.s < w.s1+3+m && a < 8+m) return false;
        return a > hw(l.s, l.t < 0 ? -1 : 1)+TH+.45+m*.5
      }
    const N = {x:0,y:1,z:0},
      gn = (s,t) => {
        const a = gy(s+.8, t)-gy(s-.8, t), b = gy(s, t+.8)-gy(s, t-.8), k = 1/Math.max(.35, 1-t*K.curv(clamp(s, 0, K.LEN-1)));
        N.x = -(O.fx*a*k+O.rx*b)/1.6;
        N.z = -(O.fz*a*k+O.rz*b)/1.6;
        N.y = 1;
        return N
      }
    // seen from the walkway only where the parapet is low or the wall bends: the ruins and the gaps get the full growth
    const GC = 1;
    for (let c = 2;c < Math.floor(K.LEN/GC)-1;c++) {
      const s0 = c*GC;
      let vis = .34;
      for (const d of[-14,0,14]) vis = Math.max(vis, sm(.2, .6, K.ruin(clamp(s0+d, 0, K.LEN-1))));
      if (inGap(s0, 16)) vis = 1;
      for (const e of[0,1]) {
        const sd = e ? 1 : -1, H0 = hw(s0, sd)+TH+.55
        const one = (id,dn,rg,pw,f) => {
          seed(c, e, id);
          const n = dn*GC*(f.v ? mix(vis, 1, f.v) : vis);
          for (let i = 0;i < n;i++) {
            if (i+1 > n && R() > n-i) break;
            const d = H0+(f.d0 || 0)+Math.pow(R(), pw)*rg, s = s0+R()*GC, t = sd*d;
            K.at(s, t, O);
            const x = O.x, z = O.z, y = gy(s, t);
            if (y < LAKE+.35) continue;
            const pt = vn(x*(f.fq || .09), z*(f.fq || .09), f.sd || 50);
            if (R() > sm(f.lo ?? .35, f.hi ?? .6, pt)*(1-tree(x, z)*(f.tr ?? .6))) continue;
            if (!clear(s, x, z, f.m || 0)) continue;
            const q = gn(s, t);
            if (1/Math.hypot(q.x, 1, q.z) < (f.sl || .60)) continue;
            f.put(s, x, y, z, q, sd < 0 ? 1 : 2, pt)
          }
        }
        const u = .35, std = (n,a,b,sink=.04) => (s,x,y,z,q,bd,pt) => put(n, s, x, y-sink, z, a+b*R(), q.x*u, 1, q.z*u, yaw_(), R(), R(), R(), clamp(pt*.9+(R()-.5)*.4), bd)
        one(60, 3.2, 24, 1.05, {
          fq:.12,sd:54,lo:.32,hi:.52,v:.15,tr:.45,
          put:(s,x,y,z,q,bd,pt) => {
            const a = .55+.75*R();
            pad(s, x, y-.03, z, a, a*(.55+.45*R()), .05+.09*R(), q.x, q.z, yaw_(), pt > .42 || R() < .7 ? 1 : 0, R(), bd)
          }
        })
        one(61, 13, 17, 1.15, {fq:.12,sd:54,lo:.30,hi:.56,tr:.4,put:std('tall', .75, .65)});
        one(62, 19, 15, 1.15, {fq:.17,sd:55,lo:.26,hi:.55,tr:.4,put:std('clump', .85, .85)})
        one(63, 1.5, 24, 1.05, {fq:.08,sd:53,lo:.42,hi:.60,m:.3,v:.4,put:std('plume', .75, .45, .05)});
        one(64, 1.4, 17, 1.1, {fq:.12,sd:56,lo:.42,hi:.65,put:std('weed', .9, .8)});
        one(65, .30, 10, 1.1, {fq:.1,sd:57,lo:.4,hi:.62,put:std('bramble', .9, .8, .06)});
        one(66, .6, 9, 1.1, {fq:.15,sd:58,lo:.45,hi:.70,tr:-.3,put:std('fern', 1, .8)})
        // shrubs stand in groups
        const grp = (n,a,b,k) => (s,x,y,z,q,bd) => {
          const m = 1+(R()*k|0);
          for (let i = 0;i < m;i++) {
            const g = i ? .7+1.5*R() : 0, w = R()*6.283, ds = Math.cos(w)*g, dt = Math.sin(w)*g, s1 = clamp(s+ds, 1, K.LEN-1), l = K.locate(x, z, s, LO), t1 = (l ? l.t : (bd == 1 ? -1 : 1)*8)+dt;
            let X = x+O.fx*ds+O.rx*dt, Z = z+O.fz*ds+O.rz*dt;
            if (!clear(s1, X, Z, .5)) continue;
            put(n, s, X, (l ? gy(s1, t1) : y)-.10, Z, (a+b*R())*(i ? .75 : 1), q.x*.3, 1, q.z*.3, yaw_(), R(), R(), R(), R(), bd)
          }
        }
        one(67, .15, 24, 1.0, {fq:.055,sd:51,lo:.42,hi:.62,m:.6,v:.6,put:grp('smoke', .8, 1.0, 4)});
        one(68, .13, 24, 1.0, {fq:.06,sd:52,lo:.44,hi:.64,m:.5,v:.6,put:grp('thorn', .8, .9, 4)})
      }
    }
  }
  log('ground')
  // ================================================================ packing: 16 bytes each. xyz relative to the middle of the chunk, size, quaternion, four small numbers
  let tot = 0, nc = 0;
  const SP = {};
  for (const n of NAMES) tot += ST[n].n;
  const buf = new Uint32Array(Math.ceil(tot/4096)*4096*4), CK = [];
  let at = 0, lost = 0
  for (const n of NAMES) {
    const S = ST[n], A = S.a, by = new Map;
    for (let i = 0;i < S.n;i++) {
      const k = S.k[i];
      let l = by.get(k);
      if (!l) by.set(k, l = []);
      l.push(i)
    }
    const base = at, c0 = nc, L = [];
    for (const k of[...by.keys()].sort((a,b) => a-b)) {
      const l = by.get(k).sort((a,b) => A[a*12+8]-A[b*12+8]);
      let lo = [1e9,1e9,1e9], hi = [-1e9,-1e9,-1e9];
      for (const i of l)
        for (let j = 0;j < 3;j++) {
          const v = A[i*12+j];
          if (v < lo[j]) lo[j] = v;
          if (v > hi[j]) hi[j] = v
        }
      const o = [0,1,2].map(j => (lo[j]+hi[j])/2);
      let rad = 0, big = 0, st = at
      l.forEach((i,m) => {
        const b = i*12, x = A[b]-o[0], y = A[b+1]-o[1], z = A[b+2]-o[2], e = at*4;
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > PU*32700) {
          lost++;
          return
        }
        rad = Math.max(rad, Math.hypot(x, y, z));
        big = Math.max(big, A[b+3]);
        const q = v => Math.round(v/PU)+32768;
        buf[e] = (q(x)|q(y)<<16)>>>0;
        buf[e+1] = (q(z)|Math.min(65535, Math.round(A[b+3]*16384))<<16)>>>0
        let mi = 0;
        for (let j = 1;j < 4;j++)
          if (Math.abs(A[b+4+j]) > Math.abs(A[b+4+mi])) mi = j;
        const sg = A[b+4+mi] < 0 ? -1 : 1;
        let w = mi<<30>>>0, sh = 0;
        for (let j = 0;j < 4;j++)
          if (j != mi) {
            w = (w|clamp(Math.round((A[b+4+j]*sg/.70710678*.5+.5)*1023), 0, 1023)<<sh)>>>0;
            sh += 10
          }
        buf[e+2] = w;
        const u = v => Math.round(clamp(v)*255);
        buf[e+3] = (Math.round((m+.5)/l.length*255)|u(A[b+9])<<8|u(A[b+10])<<16|u(A[b+11])<<24)>>>0;
        at++
      })
      if (at > st) {
        L.push(o[0], o[1], o[2], rad, st-base, at-st, big, 0);
        CK.push(o[0], o[1], o[2], 1);
        nc++
      }
    }
    SP[n] = {base,c0,n:at-base,ck:Float32Array.from(L)}
  }
  log('pack');
  const vines = tubes(VN);
  log('stems')
  return{buf,ck:Float32Array.from(CK),SP,total:at,lost,vines,tops:TOPS,pavers:SV.pavers,bricks:SV.n}
}

// ------------------------------------------------------------------ stems of the creeper as unbroken tubes, one mesh per 24 m of wall. uv = [round, metres along], n.w = shade
function tubes(VN) {
  const by = new Map;
  for (const p of VN) {
    const k = Math.floor(p[0][7]/24);
    let l = by.get(k);
    if (!l) by.set(k, l = []);
    l.push(p)
  }
  const out = []
  for (const L of by.values()) {
    const o = [L[0][0][0],L[0][0][1],L[0][0][2]], P = [], N = [], T_ = [], I = [];
    let c = 0, rad = 0
    for (const p of L) {
      const sd = p[0][6] > .0062 ? 5 : 3, n = p.length;
      let len = 0, prev = -1;
      for (let i = 0;i < n;i++) {
        const q = p[i], a = p[Math.max(0, i-1)], b = p[Math.min(n-1, i+1)];
        let tx = b[0]-a[0], ty = b[1]-a[1], tz = b[2]-a[2], l = 1/(Math.hypot(tx, ty, tz) || 1);
        tx *= l;
        ty *= l;
        tz *= l;
        let nx = q[3], ny = q[4], nz = q[5];
        l = nx*tx+ny*ty+nz*tz;
        nx -= l*tx;
        ny -= l*ty;
        nz -= l*tz;
        l = 1/(Math.hypot(nx, ny, nz) || 1);
        nx *= l;
        ny *= l;
        nz *= l;
        const bx = ty*nz-tz*ny, by_ = tz*nx-tx*nz, bz = tx*ny-ty*nx;
        if (i) len += Math.hypot(q[0]-a[0], q[1]-a[1], q[2]-a[2]);
        const kn = q[6]*(1+.28*Math.sin(len*31+q[7]*3)*(sd > 3 ? 1 : .4))
        for (let j = 0;j <= sd;j++) {
          const f = j/sd*6.28319, x = Math.cos(f), y = Math.sin(f), dx = nx*x+bx*y, dy = ny*x+by_*y, dz = nz*x+bz*y, X = q[0]+dx*kn-o[0], Y = q[1]+dy*kn-o[1], Z = q[2]+dz*kn-o[2];
          P.push(X, Y, Z);
          N.push(dx*127, dy*127, dz*127, (.45+.55*(x*.5+.5))*127);
          T_.push(j/sd, len);
          rad = Math.max(rad, X*X+Y*Y+Z*Z)
        }
        if (prev >= 0)
          for (let j = 0;j < sd;j++) I.push(prev+j, prev+j+1, c+j+1, prev+j, c+j+1, c+j);
        prev = c;
        c += sd+1
      }
    }
    out.push({o,r:Math.sqrt(rad),p:Float32Array.from(P),n:Int8Array.from(N),t:Float32Array.from(T_),i:c < 65536 ? Uint16Array.from(I) : Uint32Array.from(I)})
  }
  return out
}
