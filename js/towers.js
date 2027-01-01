// WATCHTOWERS, start, finish. Geometry is built and lit offline and unpacked by the worker towers_geo.js; everything that moves lives in towers_life.js
import * as T from 'three'
import {U,mat,V3} from './core.js'
import {masonry} from './masonry.js'
import {ticker} from './tick.js'
import {get} from './pak.js'
import {materials} from './towers_mat.js'
import {life} from './towers_life.js'
import {batch,still} from './multi.js'
const NEAR = 115, BAND = 8                                                    // metres from the eye: detailed model inside, light model outside, over 2*BAND metres they dissolve into each other pixel by pixel
const geom = (G,s) => {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(G.p,4));
  g.setAttribute('normal', new T.BufferAttribute(G.n,4,true));
  g.setAttribute('uv', new T.BufferAttribute(G.u,2));
  g.setAttribute('aC', new T.BufferAttribute(G.c,4,true));
  g.setAttribute('aL', new T.BufferAttribute(G.l,4,true));
  g.setIndex(new T.BufferAttribute(G.i,1));
  g.boundingSphere = s;
  g.boundingBox = null;
  return g
}
export async function build(ctx) {
  const{P,K,mods,R} = ctx, root = new T.Group;
  root.name = 'towers';
  root.matrixAutoUpdate = false
  // what the worker sends: first the tables J, then one level of one tower after the other, in the end an empty message
  const tick = ticker(), wk = new Worker(new URL('./towers_geo.js',import.meta.url),{type:'module'}), inb = [];
  let wake = null;
  wk.onmessage = e => {
    inb.push(e.data);
    wake?.()
  };
  wk.onerror = e => {
    inb.push({err:e.message || 'worker'});
    wake?.()
  }
  const file = (f,o) => get(new URL('../assets/towers/'+f+'.bin',import.meta.url), o).then(s => wk.postMessage(s.buffer, [s.buffer])).catch(e => {
      inb.push({err:e.message});
      wake?.()
    }),
    next = async() => {
      while (!inb.length) await new Promise(q => {wake = q});
      const m = inb.shift();
      if (m.err) throw new Error('towers: '+m.err);
      return m
    };
  file('towers');
  const[M,{J}] = await Promise.all([masonry(),next()])
  const X = await materials(ctx, M, J), MT = m => X[m] || M[m](), shadowM = mat({side:T.DoubleSide});
  shadowM.visible = false
  // the gates of the made sections (endless.js) are two copies of one tower, set up wherever they are needed
  const DUP = 'T2', TWIN = {1:[],s:null}, PAIR = [];
  const TW = {},
    add = (id,x,y,z,h) => {
      const D = J.T[id];
      if (!D) return;
      const f = new T.Group;
      f.name = id;
      f.matrixAutoUpdate = false;
      f.matrix.makeRotationY(-h).setPosition(x, y, z);
      root.add(f);
      TW[id] = {id,root:f,D,x,y,z,h,lod:[],hi:J.H[id][1],lo:J.H[id][0]};
      return TW[id]
    }
  for (const w of K.TOWERS) {
    const a = K.at(w.s0), b = K.at(w.s1), h = Math.atan2(b.x-a.x, -(b.z-a.z));
    const t = add(w.id, (a.x+b.x)/2, K.axisY(w.sm), (a.z+b.z)/2, h);
    if (t) t.w = w
  }
  if (J.T.YD) {
    const y = K.zone('yard'), o = K.at((y.a+y.b)/2);
    add('YD', o.x, K.axisY(y.a+1), o.z, o.h)
  }
  // FL: the light models of all towers by material, joined below
  const v = V3(), FL = {};
  let tris = [0,0]
  const put = ({id,l,g,sh},D) => {
    const t = TW[id], G = new T.Group;
    G.matrixAutoUpdate = false;
    const m4 = new T.Matrix4().makeScale(D.q, D.q, D.q).setPosition(D.o[0], D.o[1], D.o[2]), hi = D.hi.map((q,i) => (q-D.o[i])/D.q),
      sp = new T.Sphere(V3(hi[0]/2, hi[1]/2, hi[2]/2),Math.hypot(...hi)/2)
    for (const m in g) {
      const G1 = g[m];
      tris[l] += G1.b/3;
      if (id == DUP && l) TWIN[1].push([geom(G1, sp),MT(m),m4]);
      if (l && m != 'leaf') {
        const c = sp.center.clone().applyMatrix4(m4).applyMatrix4(t.root.matrix);
        (FL[m] || (FL[m] = [])).push({G:G1,M:new T.Matrix4().multiplyMatrices(t.root.matrix, m4),p:{get visible() {return G.visible},x:c.x,y:c.y,z:c.z,r:sp.radius*D.q,R:[0,G1.b]}});
        continue
      }
      const me = new T.Mesh(geom(G1, sp),MT(m));
      me.name = id+l+m;
      me.matrixAutoUpdate = false;
      me.matrix.copy(m4);
      me.userData.noShadow = true;
      G.add(me)
    }
    if (l == 1) {
      const{p,ix} = sh, n = p.length/4;
      const q = new T.BufferGeometry;
      q.setAttribute('position', new T.BufferAttribute(p,4));
      q.setAttribute('normal', new T.BufferAttribute(new Int8Array(n*4),4,true));
      q.setIndex(new T.BufferAttribute(ix,1));
      q.boundingSphere = sp;
      const me = new T.Mesh(q,shadowM);
      me.name = id+'shadow';
      me.matrixAutoUpdate = false;
      me.matrix.copy(m4);
      me.userData.casc = 7;
      t.root.add(me);
      if (id == DUP) TWIN.s = [q,shadowM,m4]
    }
    G.visible = l == 1;
    t.root.add(G);
    if (l == 1 || !window.READY) t.lod[l] = G;
    return G
  }
  for (let m;!(m = await next()).end;) {
    if (TW[m.id]) put(m, J.T[m.id][m.l]);
    await tick()
  }
  {
    const o = Object.values(TW)[0], O = [o.x,o.y,o.z], a = new T.Vector3;
    for (const m in FL) {
      const L = FL[m];
      let n = 0, k = 0;
      for (const q of L) {
        n += q.G.a;
        k += q.G.b
      }
      const p = new Float32Array(n*3), N = new Int16Array(n*4), u = new Float32Array(n*2), c = new Uint8Array(n*4), l = new Uint8Array(n*4), ix = new Uint32Array(k);
      n = k = 0
      for (const q of L) {
        const G = q.G;
        for (let i = 0;i < G.a;i++) {
          a.set(G.p[i*4], G.p[i*4+1], G.p[i*4+2]).applyMatrix4(q.M);
          p[(n+i)*3] = a.x-O[0];
          p[(n+i)*3+1] = a.y-O[1];
          p[(n+i)*3+2] = a.z-O[2];
          a.set(G.n[i*4], G.n[i*4+1], G.n[i*4+2]).transformDirection(q.M).multiplyScalar(32767);
          N[(n+i)*4] = a.x;
          N[(n+i)*4+1] = a.y;
          N[(n+i)*4+2] = a.z
        }
        u.set(G.u, n*2);
        c.set(G.c, n*4);
        l.set(G.l, n*4);
        for (let i = 0;i < G.b;i++) ix[k+i] = G.i[i]+n;
        q.p.R[0] = k;
        n += G.a;
        k += G.b;
        await tick()
      }
      const e = (d,w) => new T.BufferAttribute(d,w,true),
        b = batch({position:new T.BufferAttribute(p,3),normal:e(N, 4),uv:new T.BufferAttribute(u,2),aC:e(c, 4),aL:e(l, 4)}, new T.BufferAttribute(ix,1), MT(m), 'far'+m, 0, O);
      b.pieces.push(...L.map(q => q.p));
      root.add(b)
    }
  }
  still(root);
  root.updateMatrixWorld(true);
  console.log('towers: triangles near', tris[0]|0, 'far', tris[1]|0)
  // the near models of the other towers come while the menu is open: a slice of 1.5 MB to the graphics card with every picture. Until then the far model stands in for them
  const late = async() => {
    const gl = R.getContext(), fr = () => new Promise(q => requestAnimationFrame(q)),
      up = async(b,a) => {
        const t = b ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER, u = new Uint8Array(a.array.buffer), h = gl.createBuffer(),
          bd = () => {
            const a = b && gl.getParameter(gl.VERTEX_ARRAY_BINDING);
            if (b) gl.bindVertexArray(null);
            gl.bindBuffer(t, h);
            return() => {
              if (b) gl.bindVertexArray(a)
            }
          };
        let un = bd();
        gl.bufferData(t, u.length, gl.STATIC_DRAW);
        un();
        for (let o = 0;o < u.length;o += 15e5) {
          const n = Math.min(15e5, u.length-o);
          if ((sent += n) > 15e5) {
            await fr();
            sent = n
          }
          un = bd();
          gl.bufferSubData(t, o, u, o, n);
          un()
        }
        const k = {Uint16Array:gl.UNSIGNED_SHORT,Int8Array:gl.BYTE,Uint8Array:gl.UNSIGNED_BYTE,Float32Array:gl.FLOAT,Uint32Array:gl.UNSIGNED_INT}[a.array.constructor.name];
        return new T.GLBufferAttribute(h,k,a.itemSize,a.array.BYTES_PER_ELEMENT,a.count,a.normalized)
      };
    let sent = 0
    for (const id in J.H)
      if (!J.T[id][0])
        for (let q = 0;;q++)
          try{
            file(id, {priority:'low'});
            const{J:J2} = await next();
            for (let m;!(m = await next()).end;) {
              const t = TW[m.id];
              if (!t) continue;
              const G = put(m, J2.T[m.id][0]);
              G.updateMatrixWorld(true);
              for (const o of G.children) {
                const g = o.geometry;
                for (const k in g.attributes) g.attributes[k] = await up(0, g.attributes[k]);
                g.index = await up(1, g.index);
                await fr();
                const ud = o.material.userData, dp = ud.depth;
                ud.depth = null;
                P.prime(o);
                ud.depth = dp
              }
              t.lod[0] = G
            }
            break
          }catch(e){
            console.warn(e.message);
            if (q > 2) break;
            await new Promise(q => setTimeout(q, 4e3))
          }
    wk.terminate()
  };
  let more = null, miss = 0
  const L = await life({...ctx,root,TW,J,X,M,tick}), collide = L.collide
  const inv = new Map;
  for (const id in TW) inv.set(id, TW[id].root.matrixWorld.clone().invert())
  const twin = (L,casc) => {
    const g = new T.Group;
    g.matrixAutoUpdate = false;
    for (const [a,b,c] of L) {
      const q = new T.Mesh(a,b);
      q.matrixAutoUpdate = false;
      q.matrix.copy(c);
      if (casc) q.userData.casc = casc; else q.userData.noShadow = true;
      g.add(q)
    }
    return g
  }
  const stand = L => {
    if (L && !PAIR.length)
      for (let i = 0;i < 2;i++) {
        const g = new T.Group;
        g.matrixAutoUpdate = false;
        g.add(twin(TWIN[1]), twin([TWIN.s], 7));
        ctx.S.add(g);
        PAIR.push({g,c:V3()})
      }
    PAIR.forEach((p,i) => {
      p.g.visible = !!L;
      if (!L) return;
      const q = L[i];
      p.c.set(q.x, q.y, q.z);
      p.g.matrix.makeRotationY(-q.h).setPosition(q.x, q.y, q.z);
      p.g.updateMatrixWorld(true)
    })
  }, pairs = c => {
    const n = TW[DUP].lod[0];
    for (const p of PAIR) {
      if (!p.g.visible) continue;
      if (n && !p.n) {
        p.n = twin(n.children.map(o => [o.geometry,o.material,o.matrix]));
        p.g.add(p.n);
        p.g.updateMatrixWorld(true)
      }
      const d = Math.hypot(c.x-p.c.x, c.z-p.c.z)-9;
      if (p.n) p.n.visible = d < X.uNr.value.z+BAND;
      p.g.children[0].visible = !p.n || d > X.uNr.value.z-BAND-26
    }
  }
  return{
    root,TW,collide,stand,get late() {return more},
    update(t,dt,st) {
      const c = st.cam, NR = NEAR*(st.q == 'low' ? .5 : st.q == 'tiny' ? .3 : 1), uf = X.uNr.value;
      if (!more && window.READY) more = late();
      uf.z = NR;
      uf.w = BAND;
      const ms = miss;
      if (ms || uf.y == 9) uf.y = ms ? 9 : 0;
      miss = 0;
      for (const id in TW) {
        const w = TW[id];
        v.copy(c).applyMatrix4(inv.get(id));
        const dx = Math.max(w.lo[0]-v.x, 0, v.x-w.hi[0]), dy = Math.max(-6-v.y, 0, v.y-w.hi[1]), dz = Math.max(w.lo[2]-v.z, 0, v.z-w.hi[2]), d = Math.hypot(dx, dy, dz);
        w.d = d;
        const fx = Math.max(v.x-w.lo[0], w.hi[0]-v.x), fz = Math.max(v.z-w.lo[2], w.hi[2]-v.z), n = d < NR+BAND,
          f = Math.hypot(fx, fz, Math.max(8, Math.abs(w.hi[1]-v.y))) > NR-BAND;
        if (n && !w.lod[0]) miss = 1;
        if (ms) {
          w.lod[1].visible = !w.lod[0] || d > NR;
          if (w.lod[0]) w.lod[0].visible = d <= NR
        } else if (w.lod[0] && w.lod[1]) {
          w.lod[0].visible = n && !(uf.x == 2);
          w.lod[1].visible = f && !(uf.x == 1)
        }
        w.lx = v.x;
        w.ly = v.y;
        w.lz = v.z
      }
      pairs(c);
      if (root.visible) L.update(t, dt, st)
    }
  }
}
