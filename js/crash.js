// falls: the rider lets go of the bike and tumbles as a chain of bodies in Jolt Physics; the bike tumbles on its own. Fruit baskets on the wall burst and roll away
import * as T from 'three'
import {World,L,loadJolt} from './phys.js'
const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z), cl = (x,a,b) => Math.min(b, Math.max(a, x))
export async function build({K,mods,ride,event}) {
  let W = null, rag = null, sim = null, failed = 0;
  const p = V(), q = new T.Quaternion, m = new T.Matrix4, one = V(1, 1, 1), tmp = V(), tq = new T.Quaternion
  // the engine (3 MB) comes after the menu has opened
  const gap = () => new Promise(q => requestAnimationFrame(() => setTimeout(q)));   // the engine starts in pieces, each in a frame of its own
  const ready = (async() => {
    while (!window.READY) await new Promise(q => setTimeout(q, 250));
    const J = await loadJolt();
    await gap();
    return J
  })().then(async J => {
    W = new World(J);
    await gap();
    api.world = W;
    for (const f of api.wait) {
      f(W);
      await gap()
    }
  }).catch(e => {
    failed = 1;
    console.warn('jolt', e.message)
  })
  // rider bodies -> list {name,parent,pos,quat,r,hl,mass,joint,...}; see rider.js ragdollInfo()
  // fell before the engine was here (or it never came): man and bike tip over together and slide on
  function start(r,force,why) {
    if (!W) {
      const o = mods.rider?.root;
      if (o && !rag)
        sim = {o,q:o.quaternion.clone(),f:V(Math.sin(r.h), 0, -Math.cos(r.h)),k:r.lean < 0 ? -1 : 1,t:0};
      return
    }
    if (rag || !mods.rider?.ragdollInfo) return;
    if (why == 'tower') {
      const e = K.at(r.s, 0), o = mods.rider.root;
      o.position.x -= e.fx;
      o.position.z -= e.fz;
      o.updateMatrixWorld(true)
    }
    const I = mods.rider.ragdollInfo(), root = mods.rider.root;
    root.updateMatrixWorld(true);
    while (W.ensure(r.s, 1)) {}
    const v = V(r.vx, r.vy, r.vz), sp = v.length(), side = V(Math.cos(r.h), 0, Math.sin(r.h)), fwd = V(Math.sin(r.h), 0, -Math.cos(r.h));
    const front = !/fall|edge/.test(why)
    const spin = side.clone().multiplyScalar(-(front ? cl(sp*.42, 1.5, 6.5) : 1.2)).addScaledVector(fwd, (Math.random()-.5)*2.4),
      c = V(r.x, r.y+1, r.z),
      vel = (x,y,z,k) => {
        tmp.set(x, y, z).sub(c).cross(spin).negate();
        return[v.x*k+tmp.x,v.y*k+tmp.y+(front ? 1.4 : .3),v.z*k+tmp.z]
      }
    const N = I.bodies.length, pairs = I.bodies.map((b,i) => [i,b.parent]).filter(a => a[1] >= 0);
    for (const x of I.ignore || []) pairs.push(x);
    const f = W.filter(N+1, pairs), B = []
    const id = 1;
    for (let i = 0;i < N;i++) {
      const b = I.bodies[i], P = b.pos,
        o = W.add({
          shape:b.box ? W.box(...b.box) : b.hl > .004 ? W.capsule(b.r, b.hl) : W.sphere(b.r),p:[P.x,P.y,P.z],
          q:[b.quat.x,b.quat.y,b.quat.z,b.quat.w],v:vel(P.x, P.y, P.z, front ? .92 : 1),w:[spin.x,spin.y,spin.z],mass:b.mass,
          fr:.62,re:.10,ad:.5,ld:.03,fast:1,group:[f,id,i]
        });
      B.push(o)
    }
    const joints = [];
    for (let i = 0;i < N;i++) {
      const b = I.bodies[i];
      if (b.parent < 0) continue;
      const a = B[b.parent], c = B[i], j = b.joint;
      joints.push(b.hinge ? W.hinge(a, c, [j.x,j.y,j.z], b.hinge.axis.toArray(), b.hinge.normal.toArray(), b.hinge.lo, b.hinge.hi, b.fric ?? 3) : W.ball(a, c, [j.x,j.y,j.z], b.c1.toArray(), b.c2.toArray(), b.n.toArray(), b.cone, b.twist ?? .6, b.fric ?? 3))
    }
    // the bike as one stiff body: two wheels, frame, bar
    let bike = null;
    if (I.bike) {
      const R = I.bike, qx = [0,0,Math.SQRT1_2,Math.SQRT1_2],
        sh = W.compound([
          {shape:W.cyl(.03, .36),p:[0,.37,-.62],q:qx},{shape:W.cyl(.03, .36),p:[0,.37,.62],q:qx},
          {shape:W.box(.035, .24, .42),p:[0,.60,.02]},{shape:W.capsule(.025, .35),p:[0,1.0,-.34],q:qx},
          {shape:W.box(.05, .04, .12),p:[0,.8,.36]}
        ]);
      R.matrixWorld.decompose(p, q, one);
      bike = W.add({
        shape:sh,p:p.toArray(),q:q.toArray(),v:vel(p.x, p.y+.5, p.z, front ? .55 : .96),
        w:[spin.x*.5,spin.y+(Math.random()-.5)*2,spin.z],mass:15,fr:.5,re:.22,ad:.4,fast:1,group:[f,id,N]
      })
    }
    rag = {I,B,joints,bike,f,t:0,M:I.bodies.map(() => new T.Matrix4),bm:new T.Matrix4};
    api.active = 1
  }
  function stop() {
    sim = null;
    if (!rag) return;
    for (const j of rag.joints) W.unjoin(j);
    for (const b of rag.B) W.del(b);
    if (rag.bike) W.del(rag.bike);
    rag = null;
    lv.clear();
    api.active = 0;
    mods.rider.endRagdoll?.()
  }
  // every blow of a tumbling body is told to the sound: the jump of its speed that gravity does not explain
  const lv = new Map;
  function blows(dt) {
    if (!rag) return;
    const B = [...rag.B.map(b => [b,'body']),...(rag.bike ? [[rag.bike,'bike']] : [])];
    const best = {};
    for (const[b,w]of B) {
      const v = W.vel(b), o = lv.get(b);
      if (o) {
        const j = Math.hypot(v[0]-o[0], v[1]-o[1]+9.81*dt, v[2]-o[2]);
        if (j > 1.8 && (!best[w] || j > best[w][0])) best[w] = [j,Math.hypot(v[0], v[2])]
      }
      lv.set(b, v)
    }
    for (const w in best) event?.('contact', best[w][0], {what:w,v:best[w][1]})
  }
  const api = {
    root:null,wait:[],world:null,active:0,ready,start,stop,event() {},
    update(t,dt,st) {
      if (sim && dt && st.mode != 'pause') {
        const r = st.r, a = 1-Math.exp(-6*(sim.t += dt));
        sim.o.quaternion.setFromAxisAngle(sim.f, 1.38*a*sim.k).multiply(sim.q);
        sim.o.position.set(r.x, r.y+.16*a, r.z);
        sim.o.updateMatrixWorld(true)
      }
      if (!W || st.mode == 'pause' || !dt) return;
      const r = st.r;
      if (st.mode == 'play' || st.mode == 'menu') W.ensure(r.s)
      if (rag || api.busy?.()) {W.step(Math.min(dt, 1/30))}
      if (rag) {
        rag.t += dt;
        blows(Math.min(dt, 1/30));
        for (let i = 0;i < rag.B.length;i++) {
          W.read(rag.B[i], p, q);
          rag.M[i].compose(p, q, one)
        }
        if (rag.bike) {
          W.read(rag.bike, p, q);
          rag.bm.compose(p, q, one)
        }
        mods.rider.applyRagdoll(rag.M, rag.bm)
        W.read(rag.B[0], p, q);
        r.x = p.x;
        r.y = p.y-.75;
        r.z = p.z;
        api.speed = 0
      }
    }
  }
  return api
}
