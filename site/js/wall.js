// THE WALL ITSELF. Every brick near the camera is a real, chipped, slightly crooked brick (instances laid by wall_gen.js in a worker); behind them lies a shell of mortar and grit.
// Farther away the same shell is drawn as brickwork by the shader (wall_mat.js), brick for brick the same wall.
import * as T from 'three'
import {V3} from './core.js'
import {wallMats} from './wall_mat.js'
import {brickMesh as brick} from './wall_brick.js'
import {ticker} from './tick.js'
import {plan} from './wall_far.js'
import * as K from './track.js'
import{MOVED}from'./route_check.js'
import {batch,still} from './multi.js'
const CL = 12, GL = 4
const brickMesh = (...a) => {
  const m = brick(...a), at = {};
  for (const k in m.at)
    at[k] = new T.BufferAttribute(new Float32Array(m.at[k][0]),m.at[k][1]);
  return{at,ix:new T.BufferAttribute(new Uint16Array(m.ix),1),tris:m.tris}
}
const sphere = s => new T.Sphere(V3(s[0], s[1], s[2]),s[3])
// The wall is laid in a worker while the rest of the game is still coming down the line. What it has to know of the ground stands in wall/pre.json. After a change of the route or the ground it is not used, the wall then waits for the terrain (route_check.js)
const hand = () => new Worker(new URL('./wall_worker.js',import.meta.url),{type:'module'}),
  lay = (q,w=hand()) => new Promise((ok,no) => {
    w.onmessage = e => {
      w.terminate();
      ok(e.data)
    };
    w.onerror = e => {
      w.terminate();
      no(new Error('wall worker '+e.message))
    };
    w.postMessage({...q,festival:document.documentElement.dataset.world === "diwali"})
  })
const live = o => o && typeof o == 'object' ? o.$ ? new Float32Array(o.$) : (Object.keys(o).forEach(k => o[k] = live(o[k])),o) : o
let PRE = null;
export const early = () => {
  if (PRE) return PRE;
  if (MOVED) return PRE = Promise.resolve(null);
  const w = hand();
  return PRE = fetch(new URL('../assets/wall/pre.json',import.meta.url)).then(r => r.ok ? r.json() : null).then(q => {
    if (q) return lay(live(q), w);
    w.terminate()
  }).catch(() => null)
}
export async function build({mods={},Q}) {
  const root = new T.Group, tk = ticker();
  root.name = 'wall'
  const AJ = await(await fetch(new URL('../assets/wall/arms.json',import.meta.url))).json(),
    H = mods.terrain && mods.terrain.height,
    ask = async() => {
      let ground = null;
      if (H) {
        const o = {};
        ground = [-1,1].map(sd => {
          const a = new Float32Array(Math.ceil(K.LEN/2)+2);
          for (let i = 0;i < a.length;i++) {
            const s = Math.min(i*2, K.LEN-.1);
            let y = 1e9;
            for (const t of[K.half(s, sd)+.7,K.half(s, sd)+1.6]) {
              K.at(s, sd*t, o);
              y = Math.min(y, H(o.x, o.z))
            }
            a[i] = y
          }
          return a
        })
      }
      const gaps = H ? K.GAPS.map(g => {
        const A = {s0:g.a-3.2,t0:-15.2,ds:.8,n:Math.ceil((g.b-g.a+6.4)/.8)+1,m:39}, o = {};
        A.h = new Float32Array(A.n*A.m);
        for (let i = 0;i < A.n;i++)
          for (let j = 0;j < A.m;j++) {
            K.at(A.s0+i*A.ds, A.t0+j*A.ds, o);
            A.h[i*A.m+j] = H(o.x, o.z)
          }
        return A
      }) : null
      return{ground,gaps,AP:plan(AJ, H || ((x,z) => K.terrain(x, z)), mods.terrain?.drawn)}
    }
  const job = H && !Q?.has?.('wallpre') ? early().then(async d => d || lay(await ask())) : ask().then(q => {
    if (Q?.has?.('wallpre')) window.WALLPRE = structuredClone(q);
    return lay(q)
  })
  const[M,d] = await Promise.all([wallMats(),job]);
  console.log('wall laid in', d.ms+'ms')
  {
    const a = new Float32Array(256*2*4);
    d.DR.forEach((l,j) => {
      for (const c in l) {
        const q = l[c];
        if (q && c < 256) a.set([q[0],q[1],q[2],1], (j*256+ +c)*4)
      }
    });
    const t = new T.DataTexture(a,256,2,T.RGBAFormat,T.FloatType);
    t.needsUpdate = true;
    M.face.uniforms.tDr.value = t;
    M.face.userData.depth.uniforms.tDr.value = t
  }
  const hi = brickMesh(3, 2), lo = brickMesh(1, 1, true), HI = [hi,hi,brickMesh(6, 2, false, true)], LO = [lo,lo,brickMesh(1, 1, true, true)]
  const NCH = d.org.length, ch = [], gr = [],
    mesh = (g,m,o,casc,name) => {
      const q = new T.Mesh(g,m);
      q.position.set(...o);
      q.updateMatrix();
      q.matrixAutoUpdate = false;
      q.name = name;
      q.visible = false;
      if (casc) q.userData.casc = casc; else q.userData.noShadow = true;
      root.add(q);
      return q
    }
  // single bricks, 12 m to a piece: walkway | laid in the walls | seen from all sides
  for (let c = 0;c < NCH;c++) {
    const k = {c:V3(...d.org[c]),in:[]};
    ch.push(k)
    for (let i = 0;i < 3;i++) {
      const r = d.cats[i][c];
      if (!r) {
        k.in.push(null);
        continue
      }
      const A = {
        iA:new T.InstancedBufferAttribute(r.p,3),iQ:new T.InstancedBufferAttribute(r.q,4,true),
        iB:new T.InstancedBufferAttribute(r.b,4,true),aC:new T.InstancedBufferAttribute(r.c,4,true),
        iD:new T.InstancedBufferAttribute(r.d,4,true)
      }
      const G = [HI[i],LO[i]].map(b => {
        const g = new T.InstancedBufferGeometry;
        for (const n in b.at) g.setAttribute(n, b.at[n]);
        for (const n in A) g.setAttribute(n, A[n]);
        g.setIndex(b.ix);
        g.instanceCount = r.n;
        g.boundingSphere = sphere(r.s);
        return g
      });
      const q = mesh(G[1], M.laid, d.org[c], i ? 1 : 0, 'wall_'+i);
      q.userData.G = G;
      k.in.push(q)
    }
    await tk()
  }
  // shells: all of them in one set of buffers, one draw per material (multi.js). A piece = the keys of one shell that are shown together
  const ALL = [...d.shells,...d.wood,...d.far,...d.arms], O0 = d.org[NCH>>1], KO = k => 'bsprgdwoca'.indexOf(k[0]);
  let nv = 0, ni = 0;
  for (const s of ALL) {
    nv += s.p.length/3;
    for (const k in s.ix) ni += s.ix[k].length
  }
  const vp = new Float32Array(nv*3), vk = new Int8Array(nv*4), vt = new Float32Array(nv*2), vc = new Uint8Array(nv*4), va = new Uint8Array(nv), ia = new Uint32Array(ni);
  nv = ni = 0
  for (const s of ALL) {
    const n = s.p.length/3, x = s.o[0]-O0[0], y = s.o[1]-O0[1], z = s.o[2]-O0[2];
    for (let i = 0, q = nv*3;i < n*3;i += 3) {
      vp[q++] = s.p[i]+x;
      vp[q++] = s.p[i+1]+y;
      vp[q++] = s.p[i+2]+z
    }
    vk.set(s.k, nv*4);
    vt.set(s.t, nv*2);
    vc.set(s.c, nv*4);
    for (let i = 0;i < n;i++) va[nv+i] = s.c[i*4+3];
    s.at = {};
    for (const k of Object.keys(s.ix).sort((a,b) => KO(a)-KO(b) || a.slice(1)-b.slice(1))) {
      const a = s.ix[k];
      s.at[k] = [ni,a.length];
      for (let i = 0;i < a.length;i++) ia[ni++] = a[i]+nv
    }
    nv += n;
    await tk()
  }
  const BA = {
      position:new T.BufferAttribute(vp,3),normal:new T.BufferAttribute(vk,4,true),uv:new T.BufferAttribute(vt,2),
      aC:new T.BufferAttribute(vc,4,true),aT:new T.BufferAttribute(va,1,true)
    },
    BI = new T.BufferAttribute(ia,1), BT = [],
    bt = (m,casc,name) => {
      const q = batch(BA, BI, m, name, casc, O0);
      root.add(q);
      BT.push(q);
      return q
    }
  const FC = bt(M.face, 6, 'wall_face'), FF = bt(M.face, 4, 'wall_far'), FT = bt(M.foot, 6, 'wall_foot'), CR = bt(M.core, 7, 'wall_core'),
    DK = bt(M.deck, 0, 'wall_deck'), BD = bt(M.joint, 7, 'wall_bed')
  const piece = (s,keys,b) => {
    const L = keys.filter(k => s.at[k]);
    if (!L.length) return null;
    const B = new T.Box3, R = [], S = new T.Sphere;
    for (const k of L) {
      const[i,n] = s.at[k], q = s.sp[k], e = R.length;
      if (e && R[e-2]+R[e-1] == i) R[e-1] += n; else R.push(i, n);
      B.union(new T.Box3().setFromCenterAndSize(V3(q[0], q[1], q[2]), V3(2, 2, 2).multiplyScalar(q[3])))
    }
    if (L.length == 1) S.copy(sphere(s.sp[L[0]])); else B.getBoundingSphere(S);
    const p = {visible:false,x:S.center.x+s.o[0],y:S.center.y+s.o[1],z:S.center.z+s.o[2],r:S.radius,R};
    b.pieces.push(p);
    return p
  }
  for (let g = 0;g < d.shells.length;g++) {
    const s = d.shells[g], C = [0,1,2,3].map(i => g*GL+i).filter(i => i < NCH)
    // face: the outer skin; fp, deck: the whole 48 m from afar; per 12 m: bed = mortar behind the single bricks, fpar and fdeck = the same piece without them
    const o = {
      c:V3(...s.o),ch:C,face:piece(s, ['b','s'], FC),fp:piece(s, ['b','s',...C.map(c => 'p'+c)], FC),
      foot:piece(s, ['g'], FT),rub:piece(s, ['r'], CR),deck:piece(s, C.map(c => 'd'+c), DK),far:false
    };
    gr.push(o)
    for (const c of C)
      ch[c].bed = piece(s, ['d'+c,'p'+c], BD),ch[c].fpar = piece(s, ['p'+c], FC),ch[c].fdeck = piece(s, ['d'+c], DK)
  }
  const WM = {w:bt(M.wood, 7, 'wall_w'),o:bt(M.rope, 3, 'wall_o'),c:bt(M.cloth, 3, 'wall_c')}, WOOD = [];
  for (const s of d.wood)
    for (const k in WM) {
      const m = piece(s, [k], WM[k]);
      if (m) WOOD.push({m,c:V3(...s.o),r:k == 'o' ? 90 : 420})
    }
  const FAR = d.far.map((s,i) => ({m:piece(s, ['a'], FF),g:gr.slice(i*5, i*5+5)}));
  for (const s of d.arms) piece(s, ['a'], FF).visible = true
  let tick6 = 0, N0 = 11, N1 = 48;
  const N2 = 330, dist = (k,p) => Math.hypot(k.c.x-p.x, k.c.y-p.y, k.c.z-p.z), show = (m,v) => {
    if (m && m.visible !== v) m.visible = v
  }
  function update(t,dt,st) {
    const p = st.cam, ql = st.q == 'tiny' ? .36 : st.q == 'low' ? .5 : st.q == 'medium' ? .8 : 1;
    N0 = st.q == 'tiny' ? 0 : 11*ql;
    N1 = 48*ql;
    for (const w of WOOD) show(w.m, dist(w, p) < w.r);
    for (const f of FAR) {
      let v = true;
      for (const o of f.g)
        if (dist(o, p) < N2) v = false;
      show(f.m, v);
      for (const o of f.g) o.far = v
    }
    if (!(tick6++%12))
      for (const b of BT) b.near(p)
    for (let g = 0;g < gr.length;g++) {
      const o = gr[g];
      let near = false;
      if (!o.far)
        for (const c of o.ch)
          if (dist(ch[c], p) < N1) near = true
      show(o.face, near);
      show(o.fp, !near && !o.far);
      show(o.foot, !o.far);
      show(o.rub, !o.far);
      show(o.deck, !near && !o.far)
      for (const c of o.ch) {
        const k = ch[c], D = near ? dist(k, p) : 1e9, v = D < N1;
        show(k.bed, v);
        show(k.fpar, near && !v);
        show(k.fdeck, near && !v);
        for (let i = 0;i < 3;i++) {
          const q = k.in[i];
          if (!q) continue;
          show(q, v);
          if (v) {
            const l = D < (i > 1 && ql < .6 ? 9 : N0) ? 0 : 1, G = q.userData.G[l];
            if (q.geometry !== G) {
              q.geometry = G;
              if (i) q.userData.casc = l ? 0 : 1
            }
          }
        }
      }
    }
  }
  for (const k of ch)
    for (const q of k.in)
      if (q && q.userData.casc) q.userData.casc = 0
  update(0, 0, {cam:V3(...d.org[0])})
  still(root);
  return{root,update,wood:{w:M.wood,o:M.rope,c:M.cloth},lamps:d.lamps,arms:AJ.map(a => a.p),stats:{tris:[hi.tris,lo.tris,HI[2].tris,LO[2].tris]}}
}
