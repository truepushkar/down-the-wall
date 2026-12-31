// Shapes of the hill fort: everything that does not move is merged into one buffer per building and level of detail.
// Attributes: uv = (kind of surface, free number), aC = (occlusion 0..1, warm lamp light baked on it, random 0..1). The kinds are read by fort_mat.js
import * as T from 'three'
export const RED = 0, BUFF = 1, WOOD = 2, GOLD = 3, JALI = 4, FIRE = 5, FLOWER = 6, CLOTH = 7, RANGOLI = 8, MARBLE = 9
const TAU = Math.PI*2, UP = new T.Vector3(0,1,0)
let seed = 7
export const rnd = () => {
  seed = (seed*16807)%2147483647;
  return seed/2147483647
}
export const box = new T.BoxGeometry(), pillar = new T.CylinderGeometry(.5,.5,1,12), bulb = new T.OctahedronGeometry(.5,1), blossom = new T.IcosahedronGeometry(.5,0)
const cache = new Map(), once = (k,f) => cache.get(k) || (cache.set(k, f()), cache.get(k))
// profile [[radius, y], ...] turned round the y axis; ribs > 0 = fluted like an amla fruit
export const lathe = (P,n=20,ribs=0,deep=.07) => {
  const g = new T.LatheGeometry(P.map(p => new T.Vector2(p[0],p[1])),n);
  if (ribs) {
    const p = g.attributes.position;
    for (let i = 0;i < p.count;i++) {
      const x = p.getX(i), z = p.getZ(i), k = 1-deep*(1-Math.abs(Math.sin(Math.atan2(z, x)*ribs/2)));
      p.setX(i, x*k);
      p.setZ(i, z*k)
    }
    g.computeVertexNormals()
  }
  return g
}
const DOME = [[.50,0],[.545,.10],[.55,.20],[.52,.33],[.45,.46],[.33,.58],[.19,.67],[.07,.73],[0,.76]]
const dome = n => once('dome'+n, () => lathe(DOME, n > 12 ? 40 : 10, n > 12 ? 20 : 0))
const finial = once('fin', () => lathe([[.42,0],[.5,.06],[.2,.12],[.12,.2],[.3,.3],[.3,.38],[.1,.46],[.07,.56],[.17,.64],[.14,.72],[.03,.8],[0,1]], 8))
// a slender column with foot, belly and capital, height 1
const column = once('col', () => lathe([[.62,0],[.62,.07],[.42,.09],[.36,.16],[.46,.26],[.40,.50],[.32,.74],[.30,.82],[.46,.86],[.40,.89],[.66,.96],[.66,1]], 8))
// pointed petal, the battlement of Rajasthan. Width 1, height 1, depth 1
const petal = once('petal', () => {
  const s = new T.Shape();
  s.moveTo(-.46, 0);
  s.lineTo(-.46, .42);
  s.bezierCurveTo(-.46, .72, -.14, .74, 0, 1);
  s.bezierCurveTo(.14, .74, .46, .72, .46, .42);
  s.lineTo(.46, 0);
  const g = new T.ExtrudeGeometry(s, {depth:1,bevelEnabled:false,curveSegments:4});
  g.translate(0, 0, -.5);
  return g
})
// a wall plate with an arch cut out: w,h outer size, r,y0 arch (never narrower than the free passage), n = cusps
export const archway = (w,h,r,y0,depth,n=0,cut=.12) => {
  const s = new T.Shape(), e = .0;
  s.moveTo(-w, e);
  s.lineTo(-w, h);
  s.lineTo(w, h);
  s.lineTo(w, e);
  s.lineTo(r, e);
  s.lineTo(r, y0);
  const N = n ? n*7 : 20;
  for (let i = 1;i <= N;i++) {
    const a = i/N*Math.PI, q = n ? r+cut*Math.abs(Math.sin(a*n)) : r;
    s.lineTo(Math.cos(a)*q, y0+Math.sin(a)*q*(n ? 1.04 : 1))
  }
  s.lineTo(-r, e);
  const g = new T.ExtrudeGeometry(s, {depth,bevelEnabled:false,curveSegments:1});
  g.translate(0, 0, -depth/2);
  return g
}
export class Kit{
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.u = [];
    this.i = [];
    this.warm = () => 0;
    this.occ = () => 1;
    this.m = new T.Matrix4;
    this.ox = this.oy = this.oz = this.ry = 0
  }
  // everything added inside f stands at x,y,z turned by a
  at(x,y,z,a,f) {
    const o = [this.ox,this.oy,this.oz,this.ry], c = Math.cos(this.ry), s = Math.sin(this.ry);
    this.ox += c*x+s*z;
    this.oz += c*z-s*x;
    this.oy += y;
    this.ry += a;
    f();
    [this.ox,this.oy,this.oz,this.ry] = o
  }
  add(g,kind,x,y,z,a=1,b=1,c=1,o={}) {
    const P = g.attributes.position, N = g.attributes.normal, k0 = this.p.length/3, q = new T.Quaternion, v = new T.Vector3, n = new T.Vector3, r = o.rnd ?? rnd();
    if (o.rx || o.ry || o.rz) q.setFromEuler(new T.Euler(o.rx || 0,o.ry || 0,o.rz || 0,'YXZ'));
    const cs = Math.cos(this.ry), sn = Math.sin(this.ry);
    for (let i = 0;i < P.count;i++) {
      v.fromBufferAttribute(P, i);
      v.x *= a;
      v.y *= b;
      v.z *= c;
      v.applyQuaternion(q);
      v.x += x;
      v.y += y;
      v.z += z;
      if (o.bend) o.bend(v);
      n.fromBufferAttribute(N, i);
      n.set(n.x/a, n.y/b, n.z/c).normalize().applyQuaternion(q);
      const X = cs*v.x+sn*v.z+this.ox, Y = v.y+this.oy, Z = cs*v.z-sn*v.x+this.oz, nx = cs*n.x+sn*n.z, nz = cs*n.z-sn*n.x;
      this.p.push(X, Y, Z);
      this.n.push(nx, n.y, nz);
      this.u.push(kind, o.v ?? 0);
      this.c.push((o.occ ?? 1)*this.occ(X, Y, Z, nx, n.y, nz), o.warm ?? this.warm(X, Y, Z, nx, n.y, nz), r)
    }
    if (g.index) for (const i of g.index.array) this.i.push(k0+i);
    else for (let i = 0;i < P.count;i++) this.i.push(k0+i);
    return this
  }
  box(kind,x,y,z,a,b,c,o) {return this.add(box, kind, x, y, z, a, b, c, o)}
  geo() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n,3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.u,2));
    g.setAttribute('aC', new T.Float32BufferAttribute(this.c,3));
    g.setIndex(this.i);
    return g
  }
  // ---- pieces with a name
  // a sloping stone eave on a round building
  eave(x,y,z,r,o=.5,n=20,kind=RED) {return this.add(once(['ev',r,o,n].join(), () => lathe([[r*.8,.03],[r+o,-.24],[r+o,-.31],[r*.8,-.16]], n)), kind, x, y, z)}
  dome(x,y,z,r,near=1,kind=BUFF) {
    this.add(dome(near ? 24 : 8), kind, x, y, z, 2*r, 2*r, 2*r);
    if (near) {
      this.add(pillar, GOLD, x, y+.01*r, z, 2.16*r, .10*r, 2.16*r);
      this.add(finial, GOLD, x, y+1.44*r, z, .42*r, .85*r, .42*r)
    } else this.add(pillar, GOLD, x, y+1.8*r, z, .12*r, .8*r, .12*r)
  }
  // open pavilion with a dome
  chhatri(x,y,z,r,near=1,n=8) {
    this.add(pillar, BUFF, x, y+.10, z, 2.3*r, .2, 2.3*r);
    if (near) {
      this.add(pillar, RED, x, y+.24, z, 2.12*r, .1, 2.12*r);
      for (let j = 0;j < n;j++) {
        const a = (j+.5)*TAU/n, X = x+.84*r*Math.cos(a), Z = z+.84*r*Math.sin(a);
        this.add(column, BUFF, X, y+.28, Z, .19*r, 1.35*r, .19*r);
        // small cusped arch between two columns
        const b = (j+1)*TAU/n, w = .84*r*Math.sin(TAU/n/2);
        this.add(once('ca', () => archway(1, .62, .84, .02, .10, 5, .05)), BUFF, x+.84*r*Math.cos(TAU/n/2)*Math.cos(b), y+.28+1.35*r-.60*w*1.5, z+.84*r*Math.cos(TAU/n/2)*Math.sin(b), w, w*1.5, .7*r, {ry:Math.PI/2-b})
      }
      this.add(pillar, BUFF, x, y+.31+1.35*r, z, 1.98*r, .12, 1.98*r)
    } else this.add(pillar, BUFF, x, y+.95*r, z, 1.1*r, 1.5*r, 1.1*r, {warm:.9});
    this.add(bulb, FIRE, x, y+1.0*r, z, .22, .34, .22, {v:.5});
    this.eave(x, y+.62+1.35*r, z, r, .42*r, near ? 24 : 8);
    this.dome(x, y+.52+1.35*r, z, .84*r, near)
  }
  // petals along a line in x
  crest(x0,x1,y,z,h=.85,ry=0,w=.6) {
    const n = Math.max(1, Math.round(Math.hypot(x1-x0)/(w*1.04)));
    for (let i = 0;i < n;i++) {
      const x = x0+(x1-x0)*(i+.5)/n;
      this.at(0, 0, 0, ry, () => this.add(petal, BUFF, x, y, z, w, h, .24))
    }
  }
  // round flanking tower from y0 up to y1
  bastion(x,z,r,y0,y1,near=1) {
    const H = y1-y0, n = near ? 32 : 12;
    this.add(lathe([[r*1.22,0],[r*1.05,H*.42],[r,H*.62],[r,H]], n), RED, x, y0, z);
    for (const k of [.62,.80]) this.add(lathe([[r*.98,0],[r+.10,.05],[r+.13,.14],[r+.10,.23],[r*.98,.28]], n), BUFF, x, y0+H*k, z);
    this.add(lathe([[r*.96,0],[r+.34,.36],[r+.34,.62],[0,.62]], n), BUFF, x, y1-.12, z);
    const m = Math.round(TAU*(r+.2)/.68);
    if (near)
      for (let j = 0;j < m;j++) {
        const a = j*TAU/m;
        this.add(petal, BUFF, x+(r+.2)*Math.cos(a), y1+.48, z+(r+.2)*Math.sin(a), .6, .85, .22, {ry:Math.PI/2-a});
        if (j%2 == 0) this.add(petal, RED, x+(r+.17)*Math.cos(a), y1-.12, z+(r+.17)*Math.sin(a), .2, -.42, .3, {ry:Math.PI/2-a})
      }
    else this.add(lathe([[r+.3,0],[r+.3,.7],[r+.1,.7]], n), BUFF, x, y1+.48, z);
    // slit windows with a small hood
    if (near)
      for (let j = 0;j < 8;j++) {
        const a = (j+.5)*TAU/8, c = Math.cos(a), s = Math.sin(a), y = y0+H*.71;
        this.add(petal, JALI, x+(r+.01)*c, y-.35, z+(r+.01)*s, .42, .95, .06, {ry:Math.PI/2-a});
        this.box(BUFF, x+(r+.12)*c, y+.68, z+(r+.12)*s, .72, .08, .4, {ry:Math.PI/2-a,rx:.35})
      }
  }
  // projecting balcony on a wall that looks along +z of the current frame
  jharokha(x,y,z,r,near=1) {
    const n = 8;
    if (!near) {
      this.add(lathe([[0,-.9*r],[r,0],[r,2.1*r],[0,2.1*r]], 8), BUFF, x, y, z);
      this.box(JALI, x, y+1.25*r, z+r*.95, r*1.1, r*1.1, .1);
      this.dome(x, y+2.15*r, z, r*.95, 0);
      return
    }
    // lotus bracket below
    this.add(once('br', () => lathe([[0,-1.15],[.14,-1.08],[.22,-.9],[.40,-.78],[.44,-.62],[.66,-.46],[.72,-.30],[.96,-.16],[1.06,-.06],[1.06,.04],[0,.04]], 16)), BUFF, x, y, z, r, r, r);
    this.add(once('bp', () => lathe([[.94,0],[.94,.52],[1.0,.54],[1.0,.60],[.9,.60]], 8)), RED, x, y, z, r, r, r, {ry:TAU/16});
    this.add(once('bj', () => lathe([[.80,.58],[.80,1.55]], 8)), JALI, x, y, z, r, r, r, {ry:TAU/16});
    for (let j = 0;j < n;j++) {
      const a = (j+.5)*TAU/n, c = Math.cos(a), s = Math.sin(a);
      if (s < -.2) continue;
      this.add(column, BUFF, x+.93*r*c, y+.58*r, z+.93*r*s, .17*r, 1.06*r, .17*r)
    }
    this.add(once('bt', () => lathe([[.80,1.52],[.98,1.56],[.98,1.70],[.6,1.70]], 8)), BUFF, x, y, z, r, r, r, {ry:TAU/16});
    this.eave(x, y+1.92*r, z, r*.95, .42*r, 16);
    this.dome(x, y+1.80*r, z, .86*r)
  }
  // a curved Bengal roof over a wall that looks along +z
  bangla(x,y,z,w,rise=.9,out=.8,near=1) {
    const n = near ? 14 : 6, V = [], I = [];
    for (let i = 0;i <= n;i++) {
      const u = i/n*2-1, h = rise*(1-u*u)-.18*Math.abs(u);
      V.push(u*w, h, 0, u*w*1.04, h-.42*out, out, u*w*1.04, h-.42*out-.13, out, u*w, h-.16, 0);
      if (i) for (let k = 0;k < 3;k++) {
        const a = (i-1)*4+k, b = i*4+k;
        I.push(a, a+1, b+1, a, b+1, b)
      }
    }
    let g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(V,3));
    g.setIndex(I);
    g = g.toNonIndexed();
    g.computeVertexNormals();
    this.add(g, RED, x, y, z);
    if (near) for (const u of [-.55,0,.55]) this.add(finial, GOLD, x+u*w, y+rise*(1-u*u)-.04, z+.1, .16, .52, .16)
  }
  // hanging chain between two points: f(x,y,z,i) is called for every link
  chain(a,b,sag,step,f) {
    const L = Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2])+sag, n = Math.max(2, Math.round(L/step));
    for (let i = 0;i <= n;i++) {
      const t = i/n;
      f(a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t-sag*4*t*(1-t), a[2]+(b[2]-a[2])*t, i)
    }
  }
  garland(a,b,sag) {
    this.chain(a, b, sag, .115, (x,y,z,i) => this.add(blossom, FLOWER, x, y, z, .15, .13, .15, {v:i%9 < 5 ? 0 : i%9 < 8 ? .5 : 1,ry:i,warm:.75}))
  }
  lights(a,b,sag,step=.42,size=.075) {
    this.chain(a, b, sag, step, (x,y,z,i) => this.add(bulb, FIRE, x, y, z, size, size*1.25, size, {v:.62+(i%2)*.1}))
  }
}
// [height, half width, storeys of balconies, kind of crown]. The passage 3.0 x 3.7 m is the same in all of them
const PLAN = [
  {h:9.6,w:5,crown:'three',b:1},{h:11.2,w:5.2,crown:'hall',b:1},{h:7.8,w:5,crown:'ruin',b:0},
  {h:10.6,w:5.2,crown:'bangla',b:1},{h:9.2,w:5,crown:'pavilion',b:1},{h:14.5,w:7,crown:'palace',b:2}
]
export function gate(index,depth,near) {
  seed = 7+index*131;
  const k = new Kit, {h,w,crown,b} = PLAN[index], H = depth/2, R = index == 5 ? 2.5 : 1.95, bx = w+.45;
  // lamps stand at the foot of the wall and on the cornice: light fades upwards from both
  const top = 4.95
  k.warm = (x,y,z,nx,ny,nz) => {
    const inside = Math.abs(x) < 1.75 && y < 4.3 && Math.abs(z) < H-.05;
    if (inside) return .50+.35*Math.cos(z*2.1)**2;
    const wash = q => Math.exp(-Math.max(0, q)*.24);
    let v = .72*wash(y+.4)+(y > top ? .62*wash(y-top) : 0)+(y > h ? .42*wash(y-h) : 0);
    if (y < -.6) v = .4*Math.exp((y+.6)*.25);
    return v*(.72+.28*Math.max(0, Math.abs(nz)))*(ny < -.5 ? 1.25 : ny > .6 ? .55 : 1)
  }
  k.occ = (x,y,z) => y < -6 ? .5 : 1
  // body, vault and floor
  k.add(archway(w, h, 1.5, 2.53, depth), RED, 0, 0, 0);
  k.box(RED, 0, -7.012, 0, w*2, 14, depth);
  for (const x of [-bx,bx]) for (const z of [-H+.9,H-.9]) k.bastion(x, z, R, -14, h-1.6-(crown == 'ruin' && x > 0 && z < 0 ? 2.2 : 0), near);
  for (const f of [0,Math.PI]) k.at(0, 0, 0, f, () => {
    // portal: three receding frames, the inner one cusped
    k.add(archway(2.5, 4.75, 1.52, 2.5, .34, 9, .15), BUFF, 0, 0, H+.17);
    if (near) {
      k.add(archway(2.05, 4.42, 1.72, 2.5, .2, 9, .12), RED, 0, 0, H+.40);
      for (const s of [-1,1]) {
        k.add(column, BUFF, s*2.28, 0, H+.48, .34, 4.3, .34);
        k.box(RED, s*2.28, .16, H+.46, .56, .34, .5);
        // lotus roundels in the corners of the arch
        k.add(once('lot', () => lathe([[0,.09],[.12,.10],[.16,.05],[.30,.07],[.34,.02],[.42,.04],[.44,0]], 16, 8, .16)), GOLD, s*1.72, 4.14, H+.50, .5, .8, .5, {rx:Math.PI/2});
        // sunk panels with a carved vase of flowers (drawn by the material)
        k.box(BUFF, s*3.05, 1.5, H+.06, .78, 2.2, .14, {v:1})
      }
    }
    k.box(BUFF, 0, 4.86, H+.22, 5.3, .2, .62);
    k.bangla(0, 5.35, H+.1, 2.75, .72, 1.0, near);
    // the upper storey: a row of cusped windows between bands
    const y1 = 6.2, n = index == 5 ? 7 : 5, st = (w-R*.7)*2/n;
    if (h > 8.4)
      for (let i = 0;i < n;i++) {
        const x = (i-(n-1)/2)*st;
        if (b && Math.abs(i-(n-1)/2) == (n-1)/2) continue;
        k.add(archway(st*.44, 1.75, st*.29, .95, .16, near ? 5 : 0, .06), BUFF, x, y1, H+.09);
        k.box(JALI, x, y1+.78, H+.03, st*.66, 1.5, .04);
        if (near) {
          k.box(BUFF, x, y1-.07, H+.2, st*.9, .13, .42);
          k.box(RED, x, y1+1.86, H+.24, st*.95, .07, .5, {rx:.35})
        }
      }
    if (b)
      for (const s of [-1,1]) {
        k.jharokha(s*(w-R-.35), y1-.1, H+.1, .92, near);
        if (b > 1) k.jharokha(s*(w-R-.35), y1+4.1, H+.1, .92, near)
      }
    if (b > 1) for (const x of [-2.2,0,2.2]) {
      k.add(archway(.95, 2.5, .66, 1.3, .2, near ? 7 : 0, .07), BUFF, x, y1+3.7, H+.1);
      k.box(JALI, x, y1+4.8, H+.03, 1.5, 2.1, .04)
    }
    for (const y of h > 11 ? [5.0,8.65,h-.5] : h > 8.4 ? [5.0,h-.5] : [h-.5]) {
      k.box(BUFF, 0, y, H+.06, w*2-.2, .16, .22);
      if (near) k.box(RED, 0, y+.17, H+.1, w*2-.2, .1, .34)
    }
    // top edge
    k.box(BUFF, 0, h+.02, H-.06, w*2+.1, .2, .7);
    if (near) {
      k.crest(-w+R*.6, w-R*.6, h+.12, H+.1, .85);
      // light chains, flowers, cloth
      for (const y of [h-.62,4.98]) for (let i = 0;i < 4;i++) {
        const q = (w-R*.55)*2/4, x = -w+R*.55+i*q;
        k.lights([x,y,H+.62], [x+q,y,H+.62], .34, .3)
      }
      k.lights([-w+.8,h-.7,H+.3], [-w+.8,5.1,H+.3], 0, .34);
      k.lights([w-.8,h-.7,H+.3], [w-.8,5.1,H+.3], 0, .34);
      // over the arch, outside the free height
      k.garland([-2.2,4.72,H+.62], [0,4.72,H+.62], .42);
      k.garland([0,4.72,H+.62], [2.2,4.72,H+.62], .42);
      for (const x of [-2.2,2.2]) k.garland([x,4.72,H+.70], [x,2.6,H+.70], 0);
      for (const x of [-1.1,1.1]) k.garland([x,4.5,H+.62], [x,4.2,H+.62], 0);
      for (const s of [-1,1]) k.add(once('flag', () => {
        const g = new T.PlaneGeometry(1,1,3,10);
        g.translate(0, -.5, 0);
        return g
      }), CLOTH, s*3.08, 4.7, H+.5, .62, 1.9, 1, {v:s > 0 ? 0 : 1})
    } else {
      k.box(BUFF, 0, h+.45, H+.1, w*2-R, .62, .22);
      for (const y of [h-.62,4.9]) k.lights([-w+1,y,H+.6], [w-1,y,H+.6], .1, 1.05, .15)
    }
  })
  // long sides
  for (const s of [-1,1]) k.at(0, 0, 0, s*Math.PI/2, () => {
    const L = depth-R*2-1.2, n = Math.max(2, Math.round(L/2.6));
    for (let i = 0;i < n;i++) {
      const x = (i+.5-n/2)*L/n;
      k.add(archway(.95, 2.3, .66, 1.25, .18, near ? 7 : 0, .07), BUFF, x, 5.6, w+.09);
      k.box(JALI, x, 6.6, w+.03, 1.5, 2, .04);
      if (near) k.box(RED, x, 8.02, w+.3, 1.95, .08, .62, {rx:.35})
    }
    k.box(BUFF, 0, h+.02, w-.06, depth, .2, .7);
    if (near) {
      k.crest(-H+.6, H-.6, h+.12, w+.05, .85);
      k.lights([-H+R+.6,h-.5,w+.35], [H-R-.6,h-.5,w+.35], .3, .38)
    } else k.box(BUFF, 0, h+.45, w+.05, depth-1, .62, .22)
  })
  // crown
  const y = h+.12
  for (const x of [-bx,bx]) for (const z of [-H+.9,H-.9])
    if (crown != 'ruin' || z > 0) k.chhatri(x, h-1.1, z, index == 5 ? 1.75 : 1.32, near);
  if (crown == 'three') for (const [x,r] of [[-2.6,.95],[0,1.45],[2.6,.95]]) k.chhatri(x, y, 0, r, near);
  if (crown == 'hall' || crown == 'palace') {
    const a = crown == 'palace' ? 4.2 : 3.2, d = H-2.2, q = crown == 'palace' ? 3.4 : 2.5;
    k.box(BUFF, 0, y+q/2, 0, a*2, q, d*2);
    for (const f of [0,1,2,3]) k.at(0, 0, 0, f*Math.PI/2, () => {
      const len = f%2 ? d : a, out = f%2 ? a : d, n = Math.round(len/1.0);
      for (let i = 0;i < n;i++) {
        const x = (i+.5-n/2)*2*len/n;
        k.add(archway(len/n*.96, q*.86, len/n*.68, q*.42, .2, near ? 7 : 0, .06), RED, x, y, out+.1);
        k.box(JALI, x, y+q*.4, out+.03, len/n*1.5, q*.75, .04)
      }
      k.bangla(0, y+q-.05, out, len*1.02, .5, .75, near)
    });
    k.dome(0, y+q+.35, 0, a*.62, near);
    for (const sx of [-1,1]) for (const sz of [-1,1]) k.chhatri(sx*(a-.9), y+q, sz*(d-.9), .8, near)
  }
  if (crown == 'bangla') {
    k.box(BUFF, 0, y+1.1, 0, 6, 2.2, depth-5);
    for (const f of [0,Math.PI]) k.at(0, 0, 0, f, () => {
      for (const x of [-1.9,0,1.9]) {
        k.add(archway(.94, 2.1, .66, 1.05, .2, near ? 7 : 0, .07), RED, x, y, H-2.4);
        k.box(JALI, x, y+1, H-2.46, 1.5, 1.8, .04)
      }
      k.bangla(0, y+2.25, H-2.5, 3.2, 1.0, .9, near)
    });
    for (const x of [-2,0,2]) k.dome(x, y+2.3, 0, x ? .8 : 1.15, near)
  }
  if (crown == 'pavilion') {
    k.chhatri(0, y, 0, 2.6, near, 12);
    for (const z of [-H+2.6,H-2.6]) for (const x of [-2.7,2.7]) k.chhatri(x, y, z, .8, near)
  }
  if (crown == 'ruin') for (let i = 0;i < 26;i++) k.box(i%3 ? RED : BUFF, 1+rnd()*3.6, y+rnd()*.5, -H+1+rnd()*4, .4+rnd()*.7, .3+rnd()*.5, .4+rnd()*.6, {ry:rnd()*3,rz:rnd()*.6-.3})
  if (near) {
    // inside the passage: ribs, lamp niches, rangoli and the open doors. Nothing reaches further than 6 cm into the free width
    const n = Math.round(depth/2.7);
    for (let j = 0;j < n;j++) {
      const z = (j+.5-n/2)*depth/n;
      for (const s of [-1,1]) {
        k.add(petal, JALI, s*1.497, 1.35, z, .56, 1.1, .02, {ry:Math.PI/2});
        k.add(archway(.46, 1.45, .29, .72, .05, 5, .035), BUFF, s*1.485, 1.2, z, 1, 1, 1, {ry:Math.PI/2});
        k.add(bulb, FIRE, s*1.46, 1.46, z, .05, .15, .05, {v:.9})
      }
      if (j) k.add(once('rib', () => {
        const g = new T.TorusGeometry(1.5,.05,6,24,Math.PI);
        return g
      }), BUFF, 0, 2.53, (j-n/2)*depth/n, 1, 1, 2.4)
    }
    for (const z of [H-3,-H+3]) k.add(once('disc', () => new T.CircleGeometry(1,40).rotateX(-Math.PI/2)), RANGOLI, 0, .014, z, 1.3, 1, 1.3, {warm:.8,v:z});
    for (const s of [-1,1]) {
      k.box(WOOD, s*1.475, 1.3, H-1.05, .05, 2.6, 1.5, {warm:.5});
      for (let a = 0;a < 4;a++) for (let c = 0;c < 6;c++) k.add(bulb, GOLD, s*1.452, .3+c*.42, H-1.62+a*.38, .05, .07, .07, {warm:.6})
    }
  }
  return k.geo()
}
