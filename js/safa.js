// DIWALI NIGHTS: what the rider wears on top of the painted clothes (assets/rider/rider_c_diwali.*): a safa (Rajasthani turban) wound round the helmet, with a pleated crest,
// a gold brooch and a long loose end that flies behind him, marigold garlands, and a string of small lights on the bag.
// Everything is added to the one skinned body of rider.js, so it bends, throws shadows and falls with him. aK.z = kind of thing, aK.w = its shade.
import * as T from 'three'
import {U} from './core.js'
const {PI,sin,cos,abs,max,min,hypot,exp,floor} = Math, TAU = 2*PI, V = (x=0,y=0,z=0) => new T.Vector3(x,y,z)
const TURBAN = 51, TAIL = 102, FLOWER = 153, GOLD = 204, BULB = 255
const N = 7, LEN = .098, ROOT = [.035,1.752,.085]                       // bones of the loose end, metres each, where it leaves the turban (bind pose)
export const TAILS = Array.from({length:N}, (_,i) => 'safa'+i)
export const VDECL = 'out vec2 vA;', VBODY = 'vA=aK.zw;', FDECL = 'in vec2 vA;'
export const FRAG = `
if(vA.x>.1){float id=vA.x*5.,w=vA.y;N=G;met=0.;cc=0.;ao=1.;ro=.72;tr=vec3(0.);vec3 rani=vec3(.50,.012,.095),saf=vec3(.86,.20,.012),yel=vec3(.93,.52,.05),gold=vec3(.90,.56,.17);
 if(id<2.5){float tl=step(1.5,id),x=tl>.5?vU.y*11.+abs(vU.x-.5)*5.:vU.x*30.+vU.y*3.,s=fract(x),fw=fwidth(x)+.02,b=floor(mod(x,3.));                   // leheriya: slanting waves of colour
  vec3 c=b<.5?rani:b<1.5?saf:yel;float l=smoothstep(.40+fw,.40,abs(s-.5));alb=mix(vec3(.95,.84,.62),c,l);
  float bd=tl>.5?max(smoothstep(.40,.42,abs(vU.x-.5)),smoothstep(.90,.91,vU.y)):0.;float z=smoothstep(.25,.35,abs(fract(vU.y*46.)-.5));alb=mix(alb,mix(gold,rani*.6,z*.55),bd);met=bd*.55*(1.-z);ro=mix(.62,.38,bd);
  float pl=tl>.5?sin(vU.x*50.):sin(vU.y*44.+sin(vU.x*19.)*1.5);N=bump(N,vP,pl*(tl>.5?.0010:.0009));alb*=.86+.14*pl;ao=tl>.5?1.:w;tr=alb*(tl>.5?.42:.06);
  float e=pow(1.-sat(dot(G,normalize(-vP))),3.);alb*=1.+.35*e;}
 else if(id<3.5){float p=.5+.5*sin(vU.x*50.+sin(vU.y*31.)*2.),q=.5+.5*sin(vU.y*44.);alb=mix(vec3(.80,.13,.004),vec3(.96,.46,.02),w);alb*=mix(.42,1.12,p*.6+q*.4);ro=.85;tr=alb*.22;ao=.55+.45*q;}
 else if(id<4.5){if(w>.9){alb=vec3(.42,.004,.03);ro=.12;cc=1.;}else if(w>.6){alb=vec3(.02,.24,.20);ro=.5;tr=alb*.4;}else{alb=gold;met=1.;ro=.27;N=bump(N,vP,.0006*sin(vU.x*60.)*sin(vU.y*40.));}}
 else{float k=.55+.45*sin(uT*(1.6+w*2.)+w*40.);alb=vec3(.9,.6,.3);emi=vec3(1.,.50,.14)*(2.2+5.*k);}}
`
// the loose end hangs on extra bones behind those of the file
export function bones(E) {
  TAILS.forEach((n,i) => {
    E.bones.push(n);
    E.bindO.push([ROOT[0],ROOT[1],ROOT[2]+i*LEN]);
    E.bindF.push([1,0,0,0,1,0,0,0,1])
  })
}
export function dress(G,ix) {
  const p0 = G.attributes.position.array, J0 = G.attributes.skinIndex.array, W0 = G.attributes.skinWeight.array, n0 = p0.length/3
  const P = [], UV = [], K = [], J = [], W = [], I = [], hd = ix.head
  const vert = (x,y,z,u,v,kind,shade,b,b2=0,k2=0) => {
    P.push(x, y, z);
    UV.push(u, v);
    K.push(0, 0, kind, floor(shade*255));
    J.push(b, b2, 0, 0);
    W.push(1-k2, k2, 0, 0);
    return P.length/3-1
  }
  // a net of a x b cells; f(i,j) makes a point
  const net = (a,b,f) => {
    const s = P.length/3;
    for (let i = 0;i <= a;i++)
      for (let j = 0;j <= b;j++) f(i/a, j/b);
    for (let i = 0;i < a;i++)
      for (let j = 0;j < b;j++) {
        const q = s+i*(b+1)+j;
        I.push(q, q+1, q+b+2, q, q+b+2, q+b+1)
      }
  }
  let sd = 7;
  const rnd = () => (sd = sd*16807%2147483647)/2147483647
  // ---------------------------------------------------------------- turban: rolls of cloth laid over each other, each one tilted its own way
  const CZ = -.080
  for (const [y,a,c,r,h,tz,tx] of [
    [1.757,.128,.150,.019,.021,.042,.006],[1.783,.136,.157,.023,.022,.034,-.013],[1.809,.134,.153,.025,.023,.026,.014],
    [1.836,.121,.138,.026,.024,.016,-.012],[1.860,.098,.111,.027,.024,.008,.010],[1.879,.066,.074,.028,.022,.0,-.006],[1.890,.030,.034,.030,.018,0,0]
  ])
    net(56, 10, (u,v) => {
      const t = u*TAU, q = v*TAU, f = 1+.07*sin(t*3+y*90)+.035*sin(t*7+y*40), R = r*f*cos(q);
      vert(sin(t)*(a+R), y-tz*cos(t)+tx*sin(t)+h*f*sin(q), CZ+cos(t)*(c+R), u, v, TURBAN, .42+.58*max(0, .5+.5*(cos(q)*.8+sin(q)*.45)), hd)
    })
  // crest: a stiff fan of pleats on the crown
  for (const s of [0,1])
    net(36, 5, (u,v) => {
      const a = (u-.5)*2.1, z = (abs((u*12)%1-.5)-.25)*.034*(.25+v), r = .012+(.125-.02*s)*v*(1-.12*abs(a));
      vert(.045+sin(a+.22)*r+.01*s, 1.888+cos(a+.22)*r, -.050+z-.035*v+.014*s, v, u*.8, s ? TAIL : TAIL, 1, hd)
    })
  // loose end
  net(4*N, 8, (u,v) => {
    const b = u*N-.5, i = max(0, min(N-1, floor(b))), k = i < N-1 ? max(0, min(1, b-i)) : 0, w = .032+.040*Math.sqrt(u), x = (v-.5)*2;
    vert(ROOT[0]+x*w, ROOT[1]+.007*cos(x*9)*(1-.4*u), ROOT[2]-.03+u*N*LEN, v, u, TAIL, 1, ix[TAILS[i]], ix[TAILS[min(N-1, i+1)]], k)
  })
  for (let i = K.length/4-(4*N+1)*9;i < K.length/4;i++) K[i*4] = floor(150*UV[i*2+1])
  // ---------------------------------------------------------------- small things
  const ball = (x,y,z,r,kind,shade,b,a=8,c=5,ruff=0) => net(a, c, (u,v) => {
    const t = u*TAU, q = v*PI, k = r*(1+ruff*sin(t*4+q*5));
    vert(x+sin(q)*cos(t)*k, y+cos(q)*k*(kind === FLOWER ? .86 : 1), z+sin(q)*sin(t)*k, u, v, kind, shade, b)
  })
  const flower = (p,r,b) => ball(p.x, p.y, p.z, r*(.9+.25*rnd()), FLOWER, rnd() < .4 ? .85+.15*rnd() : .1+.3*rnd(), b, 12, 6, .13)
  // brooch with a ruby and a small plume, over the forehead
  {
    const y = 1.822, z = CZ-.182;
    ball(0, y, z, .017, GOLD, .2, hd, 12, 6);
    ball(0, y+.001, z-.010, .010, GOLD, 1, hd, 10, 6);
    for (let i = 0;i < 8;i++) ball(sin(i*TAU/8)*.021, y+cos(i*TAU/8)*.021, z-.001, .0045, GOLD, .2, hd, 6, 4);
    net(6, 3, (u,v) => {const w = .016*sin(PI*min(1, u*.9+.08));vert((v-.5)*2*w+.012*u*u, y+.018+.085*u, z+.012+.03*u*u+.004*abs(v-.5), v, u, GOLD, .7, hd)})
  }
  // the surface of the body (or of the bag) from c along d
  const bag = [], coat = [];
  for (let i = 0;i < n0;i++) {
    let b = 0;
    for (let k = 1;k < 4;k++)
      if (W0[i*4+k] > W0[i*4+b]) b = k;
    b = J0[i*4+b];
    if (b === ix.pack) bag.push(i);
    if (b === ix.chest || b === ix.neck || b === ix.clavicleL || b === ix.clavicleR) coat.push(i)
  }
  const out = (L,c,d,wide=.022) => {
    let s = 0;
    for (const i of L) {
      const x = p0[i*3]-c.x, y = p0[i*3+1]-c.y, z = p0[i*3+2]-c.z, t = x*d.x+y*d.y+z*d.z;
      if (t > s && hypot(x-d.x*t, y-d.y*t, z-d.z*t) < wide) s = t
    }
    return s
  }
  // along a curve of directions: equal steps, a flower at each
  const garland = (L,c,dir,n,step,lift,put) => {
    let q = null, left = 0;
    for (let i = 0;i <= n;i++) {
      const d = dir(i/n).normalize(), s = out(L, c, d);
      if (!s) continue;
      const p = c.clone().addScaledVector(d, s+lift);
      if (!q || (left += p.distanceTo(q)) >= step) {
        left = 0;
        put(p, d)
      }
      q = p
    }
  }
  const pc = V(.012, 1.555, .29), nb = V(0, .42, .91).normalize(), up = V(0, .91, -.42).normalize();
  // two swags of marigolds over the back of the bag, lights between them
  for (const [a,b] of [[.62,.62],[-.10,.55]])
    garland(bag, pc, t => {
      const x = (t-.5)*2;
      return nb.clone().addScaledVector(V(1), x*1.05).addScaledVector(up, a-b*(1-x*x))
    }, 160, .0215, .004, p => flower(p, .0135, ix.pack));
  garland(bag, pc, t => {
    const x = (t-.5)*2;
    return nb.clone().addScaledVector(V(1), x*1.0).addScaledVector(up, .28-.55*(1-x*x)+.06*sin(t*40))
  }, 160, .036, .003, p => ball(p.x, p.y, p.z, .0052, BULB, rnd(), ix.pack, 6, 4));
  // garland round the neck, long in front
  garland(coat, V(0, 1.47, .035), t => {
    const a = t*TAU, f = .5-.5*cos(a);
    return V(sin(a)*(.92-.25*f), .80-1.05*f*f, cos(a)*.75)
  }, 260, .0225, .006, p => flower(p, .0145, ix.chest));
  // ---------------------------------------------------------------- join
  const n1 = P.length/3, g = new T.BufferGeometry;
  g.setAttribute('position', new T.Float32BufferAttribute(P,3));
  g.setIndex(I);
  g.computeVertexNormals();
  const nr = g.attributes.normal.array, add = (name,f) => {
    const a = G.attributes[name], c = a.array, k = a.itemSize, r = new c.constructor((n0+n1)*k);
    r.set(c);
    for (let i = 0;i < n1;i++) f(r, (n0+i)*k, i);
    G.setAttribute(name, new T.BufferAttribute(r,k,a.normalized))
  }
  const full = a => a instanceof Float32Array ? 1 : 2**(a.BYTES_PER_ELEMENT*8-(/^U/.test(a.constructor.name) ? 0 : 1))-1
  add('position', (r,o,i) => {for (let k = 0;k < 3;k++) r[o+k] = P[i*3+k]});
  add('normal', (r,o,i) => {const s = full(r);for (let k = 0;k < 3;k++) r[o+k] = Math.round(nr[i*3+k]*s)});
  add('uv', (r,o,i) => {const s = full(r);for (let k = 0;k < 2;k++) r[o+k] = Math.round(max(0, min(1, UV[i*2+k]))*s)});
  add('skinIndex', (r,o,i) => {for (let k = 0;k < 4;k++) r[o+k] = J[i*4+k]});
  add('skinWeight', (r,o,i) => {const s = full(r), b = Math.round(W[i*4+1]*s);r[o] = s-b;r[o+1] = b});
  add('aK', (r,o,i) => {for (let k = 0;k < 4;k++) r[o+k] = K[i*4+k]});
  for (const n of ['aT1','aT2','aN1','aN2']) add(n, () => {});
  const i0 = G.index.array, ii = new Uint16Array(i0.length+I.length);
  ii.set(i0);
  for (let i = 0;i < I.length;i++) ii[i0.length+i] = I[i]+n0;
  G.setIndex(new T.BufferAttribute(ii,1))
}
// The loose end: a chain of points in the world, dragged by still air, so it trails on the straights, swings out in spins and drops when he stands
export function tail(ix,O,F,bO,bQ) {
  const p = Array.from({length:N+1}, () => V()), v = p.map(() => V()), M = new T.Matrix4, Mi = new T.Matrix4, a = V(), b = V(), c = V(), d = V(), x = V(),
    y = V(), z = V(), q = new T.Quaternion, hd = ix.head, pk = ix.pack, first = ix[TAILS[0]], B = new T.Matrix4,
    at = (o,i,bx,by,bz) => o.set(bx, by, bz).sub(bO[i]).applyQuaternion(q.copy(bQ[i]).invert()).applyQuaternion(F[i]).add(O[i])
  let last = -1
  return root => {
    root.updateMatrix();
    M.copy(root.matrix);
    if (root.parent) M.premultiply(root.parent.matrixWorld);
    Mi.copy(M).invert();
    const now = U.uT.value, dt = now-last;
    at(a, hd, ...ROOT).applyMatrix4(M);                                       // where it is tied
    at(b, hd, ROOT[0], ROOT[1]+.01, ROOT[2]+.1).applyMatrix4(M).sub(a);        // the way it leaves the knot
    if (last < 0 || dt < 0 || dt > .4 || a.distanceTo(p[0]) > 4) {
      for (let i = 0;i <= N;i++) {
        p[i].copy(a).addScaledVector(b, i*LEN/.1);
        v[i].set(0, 0, 0)
      }
    } else if (dt > 0) {
      const n = min(12, Math.ceil(dt*120)), h = dt/n, s = d.copy(a).sub(p[0]).multiplyScalar(1/n), sp = min(18, s.length()/h), k = exp(-7*h);
      at(c, pk, .01, 1.545, .30).applyMatrix4(M);
      at(x, hd, 0, 1.71, -.07).applyMatrix4(M);
      for (let e = 0;e < n;e++) {
        const t = now-dt+h*(e+1);
        p[0].add(s);
        for (let i = 1;i <= N;i++) {
          const w = (.6+sp*.75)*i/N, g = v[i];
          g.y -= 9.8*h;
          g.multiplyScalar(k);
          g.x += w*h*9*sin(t*11-i*1.15);
          g.y += w*h*8*sin(t*14.3-i*1.4+1);
          g.z += w*h*9*sin(t*12.1-i*1.2+2.4);
          y.copy(p[i]);
          p[i].addScaledVector(g, h);
          if (i === 1) p[1].lerp(z.copy(p[0]).addScaledVector(b, LEN/.1), min(1, 14*h));
          for (const [o,r] of [[c,.185],[x,.150]]) {
            z.copy(p[i]).sub(o);
            const l = z.length();
            if (l < r) p[i].addScaledVector(z, (r-l)/max(l, .01))
          }
          z.copy(p[i]).sub(p[i-1]);
          p[i].copy(p[i-1]).addScaledVector(z, LEN/max(z.length(), 1e-4));
          g.copy(p[i]).sub(y).divideScalar(h);
          if (g.lengthSq() > 2500) g.setLength(50)
        }
      }
      p[0].copy(a)
    }
    last = now;
    b.set(1, 0, 0).applyQuaternion(q.copy(bQ[hd]).invert()).applyQuaternion(F[hd]);
    for (let i = 0;i < N;i++) {
      const j = first+i;
      O[j].copy(p[i]).applyMatrix4(Mi);
      z.copy(p[i+1]).applyMatrix4(Mi).sub(O[j]).normalize();
      x.copy(b).addScaledVector(z, -b.dot(z));
      if (x.lengthSq() < .02) x.set(-z.y, z.x, 0);
      x.normalize();
      y.crossVectors(z, x);
      F[j].setFromRotationMatrix(B.makeBasis(x, y, z));
      b.copy(x)
    }
  }
}
