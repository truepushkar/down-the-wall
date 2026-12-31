// loose boulders: at the feet of the cliffs, on the edges of the gaps, down the gullies and in the shallows. Four shapes cut from a ball by random planes, half sunk.
import * as T from 'three'
import {mat} from './core.js'
import {vn} from './terrain_rock.js'
const rnd = s => () => {
  s = s+0x6D2B79F5|0;
  let t = Math.imul(s^s>>>15, 1|s);
  t = t+Math.imul(t^t>>>7, 61|t)^t;
  return((t^t>>>14)>>>0)/4294967296
}
const shape = (seed,det) => {
  const r = rnd(seed), g = new T.IcosahedronGeometry(1,det), P = [], P3 = g.attributes.position, key = new Map, ix = [], pos = [], n = 9+(r()*6|0);
  for (let i = 0;i < n;i++) {
    const y = 1-2*(i+.5)/n, a = i*2.39996+r()*.9, q = Math.sqrt(1-y*y);
    P.push([q*Math.cos(a),y+(r()-.5)*.3,q*Math.sin(a),.50+.34*r()])
  }
  for (const p of P) {
    const l = Math.hypot(p[0], p[1], p[2]);
    p[0] /= l;
    p[1] /= l;
    p[2] /= l
  }
  const ex = [1+.35*r(),.62+.22*r(),.8+.25*r()];
  for (let i = 0;i < P3.count;i++) {
    let x = P3.getX(i), y = P3.getY(i), z = P3.getZ(i);
    const k = (x*4096|0)+','+(y*4096|0)+','+(z*4096|0);
    let v = key.get(k);
    if (v === undefined) {
      v = pos.length/3;
      key.set(k, v);
      for (let t = 0;t < 2;t++)
        for (const p of P) {
          const d = x*p[0]+y*p[1]+z*p[2]-p[3];
          if (d > 0) {
            x -= p[0]*d;
            y -= p[1]*d;
            z -= p[2]*d
          }
        }
      const w = 1+.05*(vn(x*3+seed, z*3+y*2, 41)-.5)+.035*(vn(x*8+y*5, z*8+seed, 42)-.5);
      pos.push(x*w*ex[0]*1.25, y*w*ex[1]*1.25, z*w*ex[2]*1.25)
    }
    ix.push(v)
  }
  const o = new T.BufferGeometry;
  o.setAttribute('position', new T.Float32BufferAttribute(pos,3));
  o.setIndex(ix);
  o.computeVertexNormals();
  o.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));
  return o
}
export async function stones({root,K,height,plain,rock,wallD,uni,decl,LAKE,LK,tick}) {
  const M = new T.Matrix4, q = new T.Quaternion, qn = new T.Quaternion, E = new T.Euler, p = new T.Vector3, s = new T.Vector3,
    up = new T.Vector3(0,1,0), nv = new T.Vector3, L = [], r = rnd(77);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let a = 0;a < K.LEN;a += 20) {
    const o = K.at(a, 0);
    x0 = Math.min(x0, o.x);
    x1 = Math.max(x1, o.x);
    z0 = Math.min(z0, o.z);
    z1 = Math.max(z1, o.z)
  }
  const G = 6.5, W = 185, gaps = (K.GAPS || []).map(g => K.at((g.a+g.b)/2, 0)), end = K.at(K.LEN-1, 0), yard = K.at(1750, 0);
  let c = 0
  for (let z = z0-W;z < z1+W;z += G) {
    await tick();
    for (let x = x0-W;x < x1+W;x += G) {
      const a = r(), b = r(), e = r(), f = r(), k = r(), X = x+a*G, Z = z+b*G, D = wallD(X, Z);
      if (D > W || D < 5.6) continue;
      const h = plain(X, Z);
      if (h < LAKE-1.5) continue;
      const hx = plain(X+5, Z)-plain(X-5, Z), hz = plain(X, Z+5)-plain(X, Z-5), sl = Math.hypot(hx, hz)/10,
        av = (plain(X+7, Z)+plain(X-7, Z)+plain(X, Z+7)+plain(X, Z-7))/4-h, sh = Math.abs(h-LAKE) < 1.1 ? 1 : 0;
      let gp = 0;
      for (const g of gaps) {
        const d = Math.hypot(X-g.x, Z-g.z);
        gp = Math.max(gp, Math.max(0, 1-d/45))
      }
      if (Math.hypot(X-end.x, Z-end.z) < 34 || Math.hypot(X-yard.x, Z-yard.z) < 30) continue
      const pr = .012+.20*Math.max(0, Math.min(1, av*.45-.15))+.12*(sl > .95 ? 1 : 0)+.50*sh+.40*gp*Math.max(0, Math.min(1, .5+av*.4))+(vn(X*.03, Z*.03, 43) > .66 ? .10 : 0);
      if (e > pr) continue
      let R = .32+(sl > .8 || av > .8 || gp > .2 ? 2.1 : 1.15)*f*f*f*f+.35*f;
      if (sh) R *= .8;
      if (D < 6+R*1.5) continue;
      const y = height(X, Z)-R*(.12+.30*k);
      nv.set(-hx/10*.7, 1, -hz/10*.7).normalize();
      qn.setFromUnitVectors(up, nv);
      E.set((b*9%1-.5)*.7, a*40%6.283, (a*7%1-.5)*.7);
      q.setFromEuler(E).premultiply(qn);
      p.set(X, y, Z);
      s.set(R*(.85+.4*k), R*(.8+.4*(b*13%1)), R);
      M.compose(p, q, s);
      L.push({m:M.clone().elements.slice(),x:X,y,z:Z,R,k:c++%4,i:[a,b,e*7%1,f]})
    }
  }
  // two levels of detail for each shape
  const frag = `vec3 W=vP+uCamW,dWx=dFdx(vP),dWy=dFdy(vP),V=normalize(-vP);float D=length(vP);vec3 M=normalize(vN),c,dN;vec4 n,rb=vI;granite(W,dWx,dWy,M,vec4(vI.xyz*vec3(7.3,3.1,5.7),vI.z<.5?1.:-1.),rb,D,c,n,dN);
 float g0=W.y-hT(W.xz),h2=ht(n),q2=textureLod(tN3,vec3(W.xz*.31+W.y*.2,.83),0.).r;float ct=smoothstep(-.05,.30,g0+(h2-.5)*.12);
 float lg=smoothstep(.60,.86,M.y+(q2-.42)*.7+(vI.w-.5)*.2+(.5-h2)*.2)*.85;vec3 mo=mix(vec3(.050,.060,.018),vec3(.110,.082,.040),smoothstep(.3,.6,q2+(vI.x-.5)*.5))*(.5+.8*h2);c=mix(c,mo,lg);c=mix(vec3(.075,.052,.030)*(.4+.8*h2),c,mix(.35,1.,ct));
 float wt=1.-smoothstep(${LK}+.05,${LK}+.60,W.y+(q2-.42)*.6);N=normalize(M+dN*(1.-.6*lg));alb=c*mix(.5,1.,h2)*mix(1.,.36,wt);ro=mix(clamp(n.b+.1,.6,1.),.2,wt);ao=mix(.5,1.,h2)*mix(.35,1.,ct)*(.6+.4*sat(M.y*.5+.6));`
  // the four shapes have the same triangles: one draw holds them all, aK says whose corners an instance takes
  const m = mat({
    uni:{tH:uni.tH,tMF:uni.tMF,tGA:uni.tGA,tGB:uni.tGB,uLq:uni.uLq},decl,frag,
    vdecl:'in vec3 p1,p2,p3,n1,n2_,n3_;in float aK;',
    vert:'if(aK>2.5){p=p3;n=n3_;}else if(aK>1.5){p=p2;n=n2_;}else if(aK>.5){p=p1;n=n1;}'
  });
  const B = []
  const N = L.length;
  for (let l = 0;l < 2;l++) {
    const g = shape(11, l ? 2 : 6), cap = Math.max(1, l ? Math.min(1600, N) : 360);
    for (let k = 1;k < 4;k++) {
      const q = shape(11+k*7, l ? 2 : 6);
      g.setAttribute('p'+k, q.attributes.position);
      g.setAttribute(k < 2 ? 'n1' : 'n'+k+'_', q.attributes.normal);
      await tick()
    }
    g.setAttribute('aK', new T.InstancedBufferAttribute(new Float32Array(cap),1));
    g.setAttribute('aI', new T.InstancedBufferAttribute(new Float32Array(cap*4),4));
    const o = new T.InstancedMesh(g,m,cap);
    o.instanceMatrix.setUsage(T.DynamicDrawUsage);
    o.frustumCulled = false;
    o.matrixAutoUpdate = false;
    o.count = 0;
    o.visible = false;
    o.userData.casc = l ? 6 : 7;
    o.name = 'boulders'+(l ? 'b' : 'a');
    root.add(o);
    B.push(o);
    await tick()
  }
  let px = 1e9, pz = 0, py = 0, n = 0
  const update = (C,pl,lq=0) => {
    const c = C.position, d = Math.hypot(c.x-px, c.y-py, c.z-pz);
    if (d < 5) return;
    px = c.x;
    py = c.y;
    pz = c.z;
    n = 0;
    for (const b of B) b.count = 0;
    for (let i = 0;i < N;i++) {
      const o = L[i], dx = o.x-px, dz = o.z-pz, dy = o.y-py, r = Math.sqrt(dx*dx+dz*dz+dy*dy)+.1;
      if (r > 240 || o.R/r < .0035*(1+lq)) continue;
      const b = B[o.R/r > .035 ? 0 : 1], t = b.count;
      if (t >= b.instanceMatrix.count) continue;
      b.instanceMatrix.array.set(o.m, t*16);
      b.geometry.attributes.aI.array.set(o.i, t*4);
      b.geometry.attributes.aK.array[t] = o.k;
      b.count++;
      n++
    }
    for (const b of B) {
      b.visible = b.count > 0;
      if (b.count) {
        b.instanceMatrix.needsUpdate = true;
        b.geometry.attributes.aI.needsUpdate = b.geometry.attributes.aK.needsUpdate = true
      }
    }
  }
  return{update,list:L,stats:() => ({boulders:N,shown:n})}
}
