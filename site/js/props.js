// WHAT STANDS ON THE COURSE of Stunt Run and Endless: ramps, hoops, jars, barrels, lamps and things to pick up. Where they stand is decided in course.js.
// Ramps come from a worker, one lap ahead; everything else is a handful of instanced meshes that are only moved.
import * as T from 'three'
import {V3,mat,NIGHT,U} from './core.js'
import * as K from './track.js'
const TAU = Math.PI*2
// collects coloured parts into one geometry. uv.x = light it gives off, uv.y = roughness (+2 = turns round the upright axis)
class Kit{
  p = [];n = [];u = [];c = [];ix = []
  add(g,col,{glow=0,ro=.6,m,spin=0}={}) {
    if (m) g.applyMatrix4(m);
    const P = g.attributes.position, N = g.attributes.normal, o = this.p.length/3, c = new T.Color(col);
    for (let i = 0;i < P.count;i++) {
      this.p.push(P.getX(i), P.getY(i), P.getZ(i));
      this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      this.u.push(glow, ro+spin*2);
      this.c.push(c.r, c.g, c.b)
    }
    if (g.index) for (const i of g.index.array) this.ix.push(i+o); else for (let i = 0;i < P.count;i++) this.ix.push(i+o);
    return this
  }
  out() {
    const g = new T.BufferGeometry;
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2));
    g.setAttribute('aC', new T.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.ix);
    return g
  }
}
const M4 = (x,y,z,rx=0,ry=0,rz=0,s=1) => new T.Matrix4().compose(V3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), typeof s == 'number' ? V3(s, s, s) : V3(...s))
const RED = '#a3160f', GOLD = '#d99a2b', PAPER = '#ff5a22', FLAME = '#ffb04a', WOOD = '#6b4526', CLAY = '#a8552e'
const hoopR = 2.15
function hoop() {
  const k = new Kit;
  if (NIGHT) {
    // a garland of marigolds on a bamboo ring, clay lamps between the flowers
    k.add(new T.TorusGeometry(hoopR, .045, 6, 64), '#6d5326', {ro:.7});
    const n = 72;
    for (let i = 0;i < n;i++) {
      const a = i/n*TAU, r = .105+.03*Math.sin(i*2.4);
      k.add(new T.IcosahedronGeometry(r, 1), i%6 == 0 ? '#c8231b' : i%3 ? '#ff8a08' : '#ffc414', {ro:.85,glow:.3,m:M4(Math.cos(a)*hoopR, Math.sin(a)*hoopR, .03*Math.sin(i*5), i, i*2, 0, [1,1,.8])})
    }
    for (let i = 0;i < 12;i++) {
      const a = (i+.5)/12*TAU;
      k.add(new T.SphereGeometry(.07, 8, 6), FLAME, {glow:7,m:M4(Math.cos(a)*(hoopR-.2), Math.sin(a)*(hoopR-.2), 0, 0, 0, 0, [.8,1.3,.8])})
    }
  } else {
    // red lacquer with gilded bands, paper lanterns all round
    k.add(new T.TorusGeometry(hoopR, .085, 10, 72), RED, {ro:.3});
    for (let i = 0;i < 12;i++) {
      const a = i/12*TAU;
      k.add(new T.TorusGeometry(.1, .03, 6, 14), GOLD, {ro:.3,glow:.15,m:M4(Math.cos(a)*hoopR, Math.sin(a)*hoopR, 0, Math.PI/2, a, 0)});
      const b = (i+.5)/12*TAU, x = Math.cos(b)*(hoopR+.02), y = Math.sin(b)*hoopR-.26;
      k.add(new T.SphereGeometry(.15, 12, 8), PAPER, {glow:1.5,ro:.7,m:M4(x, y, 0, 0, 0, 0, [1,.85,1])});
      for (const e of[-1,1]) k.add(new T.CylinderGeometry(.06, .06, .035, 8), GOLD, {ro:.35,m:M4(x, y+e*.13, 0)});
      k.add(new T.CylinderGeometry(.012, .03, .16, 5), RED, {ro:.8,m:M4(x, y-.22, 0)})
    }
  }
  return k.out()
}
const pole = () => new Kit().add(new T.CylinderGeometry(.05, .065, 1, 8).translate(0, .5, 0), NIGHT ? '#7a6030' : RED, {ro:.45}).out()
function jars() {
  const k = new Kit, P = [[0,0],[.10,0],[.16,.04],[.215,.13],[.205,.22],[.13,.30],[.10,.33],[.135,.37],[.125,.375],[.08,.33],[0,.30]].map(p => new T.Vector2(...p));
  [[-.13,0,-.10],[.16,0,-.06],[-.02,0,.17],[.01,.34,0]].forEach(([x,y,z],i) => {
    k.add(new T.LatheGeometry(P, 16), i%2 ? '#b9643a' : CLAY, {ro:.75,m:M4(x, y, z, 0, i, 0, .92)});
    k.add(new T.TorusGeometry(.20, .014, 5, 20), NIGHT ? '#ffd24a' : '#e9dfc8', {ro:.6,glow:NIGHT ? .7 : 0,m:M4(x, y+.15, z, Math.PI/2)})
  });
  k.add(new T.SphereGeometry(.05, 8, 6), FLAME, {glow:NIGHT ? 7 : 2,m:M4(.01, .73, 0, 0, 0, 0, [.8,1.4,.8])});
  return k.out()
}
function barrel() {
  const k = new Kit, P = [], h = .75;
  for (let i = 0;i <= 10;i++) P.push(new T.Vector2(.29+.075*Math.sin(i/10*Math.PI), i/10*h));
  const g = new T.LatheGeometry(P, 20);
  k.add(g, WOOD, {ro:.7});
  for (const y of[.07,.24,.51,.68]) k.add(new T.TorusGeometry(.292+.075*Math.sin(y/h*Math.PI), .016, 5, 24), '#3a332c', {ro:.45,m:M4(0, y, 0, Math.PI/2)});
  // a painted band and a light on the lid: seen in time from far away
  k.add(new T.CylinderGeometry(.372, .372, .13, 24, 1, true), '#e02412', {ro:.5,glow:NIGHT ? 1.3 : .25,m:M4(0, h/2, 0)});
  k.add(new T.CylinderGeometry(.285, .285, .02, 20), '#54361e', {ro:.8,m:M4(0, h-.02, 0)});
  k.add(new T.SphereGeometry(.09, 10, 8), '#ff3414', {glow:NIGHT ? 6 : 2.5,m:M4(0, h+.07, 0)});
  return k.out()
}
const lamp = () => new Kit()
  .add(new T.CylinderGeometry(.022, .03, .62, 6).translate(0, .31, 0), WOOD, {ro:.7})
  .add(new T.SphereGeometry(.105, 12, 9), NIGHT ? FLAME : PAPER, {glow:NIGHT ? 6 : 1.8,m:M4(0, .70, 0, 0, 0, 0, [1,.95,1])})
  .add(new T.CylinderGeometry(.05, .05, .03, 8), GOLD, {ro:.35,m:M4(0, .81, 0)}).out()
function chevron() {
  const s = new T.Shape([[-1,-.42],[0,.18],[1,-.42],[1,-.12],[0,.48],[-1,-.12]].map(p => new T.Vector2(...p)));
  return new Kit().add(new T.ShapeGeometry(s), '#ffe9b8', {glow:NIGHT ? .9 : .3,ro:.8,m:M4(0, 0, 0, -Math.PI/2)}).out()
}
function clock() {
  const k = new Kit, o = {spin:1,ro:.3};
  k.add(new T.TorusGeometry(.40, .055, 8, 40), '#ffc23a', {...o,glow:NIGHT ? 2.6 : 1.3});
  k.add(new T.CircleGeometry(.36, 32), '#fff3d6', {...o,glow:.7,m:M4(0, 0, .015)});
  k.add(new T.CircleGeometry(.36, 32), '#fff3d6', {...o,glow:.7,m:M4(0, 0, -.015, 0, Math.PI, 0)});
  for (const e of[-1,1]) {
    k.add(new T.BoxGeometry(.045, .27, .02), '#7a1410', {...o,m:M4(0, .11, .03*e)});
    k.add(new T.BoxGeometry(.20, .045, .02), '#7a1410', {...o,m:M4(.08*e, 0, .03*e)})
  }
  k.add(new T.CylinderGeometry(.05, .05, .09, 8), '#ffc23a', {...o,glow:1.3,m:M4(0, .49, 0)});
  return k.out()
}
function bolt() {
  const s = new T.Shape([[.10,.52],[-.27,-.06],[-.03,-.06],[-.12,-.52],[.28,.10],[.04,.10]].map(p => new T.Vector2(...p)));
  return new Kit().add(new T.ExtrudeGeometry(s, {depth:.11,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:2}).translate(0, 0, -.055), '#25d6c4', {spin:1,ro:.3,glow:NIGHT ? 3 : 1.5}).out()
}
export async function build({mods,ride,S}) {
  const root = new T.Group;
  root.name = 'course';
  const prop = mat({
    color:true,
    vert:`if(uv.y>=2.){float a=uT*2.2+instanceMatrix[3].x;mat2 r=mat2(cos(a),-sin(a),sin(a),cos(a));p.xz=r*p.xz;n.xz=r*n.xz;p.y+=.09*sin(uT*2.6+instanceMatrix[3].z);}`,
    frag:`float g=n2(vO.xy*31.+vO.z*17.);alb=vC*(.86+.28*g);ro=clamp(mod(vU.y,2.)+(g-.5)*.12,.1,1.);emi=vC*vU.x*(.94+.06*sin(uT*6.+vO.x*9.+vO.y*7.));`
  })
  const q = new T.Quaternion, m = new T.Matrix4, E = new T.Euler(0,0,0,'YXZ'), O = V3(), Z = V3()
  const inst = (g,n,casc) => {
    g.setAttribute('aI', new T.InstancedBufferAttribute(new Float32Array(n*4).fill(.5),4));
    const o = new T.InstancedMesh(g,prop,n);
    o.frustumCulled = false;
    if (casc) o.userData.casc = casc; else o.userData.noShadow = true;
    o.matrixAutoUpdate = false;
    o.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(o);
    o.n = 0;
    o.put = (x,y,z,h=0,pitch=0,sx=1,sy=sx,sz=sx,roll=0) => {
      if (o.n >= n) return -1;
      o.setMatrixAt(o.n, m.compose(O.set(x, y, z), q.setFromEuler(E.set(pitch, -h, roll)), Z.set(sx, sy, sz)));
      o.instanceMatrix.needsUpdate = true;
      return o.n++
    };
    o.size = (i,s) => {
      o.getMatrixAt(i, m);
      m.decompose(O, q, Z);
      o.setMatrixAt(i, m.compose(O, q, Z.setScalar(Math.max(1e-4, s))));
      o.instanceMatrix.needsUpdate = true
    };
    o.reset = () => {
      o.n = 0;
      o.count = 0
    };
    return o
  }
  const I = {hoop:inst(hoop(), 20, 3),pole:inst(pole(), 40, 3),pots:inst(jars(), 10, 3),block:inst(barrel(), 18, 3),lamp:inst(lamp(), 100, 3),chev:inst(chevron(), 180, 0),clock:inst(clock(), 10, 1),boost:inst(bolt(), 10, 1)}
  // broken jars
  const NS = 48, shard = inst(new Kit().add(new T.TetrahedronGeometry(.07), CLAY, {ro:.8}).out(), NS, 1), SH = Array.from({length:NS}, () => ({p:V3(),v:V3(),w:V3(),e:new T.Euler,t:9,y:0}));
  let sn = 0, live = 0
  // ---- ramps
  const wood = mods.wall?.wood, have = new Map, ask = new Set, W = new Worker(new URL('./props_worker.js', import.meta.url),{type:'module'}), rampG = new T.Group;
  root.add(rampG);
  let wake = [], cur = null
  W.onmessage = ({data:d}) => {
    if (!d) {
      wake.splice(0).forEach(f => f());
      return
    }
    ask.delete(d.key);
    const g = new T.Group, A = {position:new T.BufferAttribute(d.p,3),normal:new T.BufferAttribute(d.k,4,true),uv:new T.BufferAttribute(d.t,2),aC:new T.BufferAttribute(d.c,4,true),aT:new T.BufferAttribute(d.at,1,true)};
    for (const k in d.ix) {
      const G = new T.BufferGeometry;
      for (const n in A) G.setAttribute(n, A[n]);
      G.setIndex(new T.BufferAttribute(d.ix[k],1));
      G.computeBoundingSphere();
      const o = new T.Mesh(G,wood[k]);
      if (k == 'w') o.userData.casc = 7; else o.userData.noShadow = true;
      g.add(o)
    }
    g.position.set(...d.o);
    g.visible = false;
    rampG.add(g);
    g.updateMatrixWorld(true);
    have.set(d.key, g);
    if (cur) for (const q of cur.ramps) if (q.key == d.key) g.on = 1
  }
  W.onerror = e => {
    console.warn('ramps', e.message);
    wake.splice(0).forEach(f => f())
  }
  // asks for the ramps of a layout ahead of time
  const prepare = c => {
    const L = wood ? c.ramps.map(q => q.key).filter(k => !have.has(k) && !ask.has(k)) : [];
    if (!L.length && !ask.size) return Promise.resolve();
    L.forEach(k => ask.add(k));
    return new Promise(f => {
      wake.push(f);
      W.postMessage(L)
    })
  }
  const items = new Map
  function show(c) {
    cur = c;
    for (const k in I) I[k].reset();
    items.clear();
    for (const g of have.values()) g.on = 0;
    if (c) {
      const keep = new Set(c.ramps.map(q => q.key));
      for (const[k,g]of have) {
        g.on = keep.has(k) ? 1 : 0;
        // more than three laps of ramps are not kept
        if (!g.on && have.size > 56) {
          for (const o of g.children) o.geometry.dispose();
          rampG.remove(g);
          have.delete(k)
        }
      }
      for (const q of c.ramps) {
        const f = Math.sin(q.h), e = -Math.cos(q.h), rx = Math.cos(q.h), rz = Math.sin(q.h), Y = u => q.y0+q.g*q.l*u+q.rise*Math.pow(u, q.curve), at = (u,t) => [q.x+f*q.l*u+rx*t,Y(u),q.z+e*q.l*u+rz*t];
        for (const sd of[-1,1]) {
          const a = at(.97, sd*(q.w/2+.06));
          I.lamp.put(a[0], a[1]-.05, a[2]);
          // tall ones at the start of the ramp: seen past the rider from far away
          const b = K.at(q.s+.2, q.t*.5+sd*Math.min(1.95, q.w/2+.65));
          I.lamp.put(b.x, K.axisY(q.s)-.03, b.z, 0, 0, 1.5, 2.6, 1.5)
        }
        // arrows on the paving lead to it
        for (const d of[2,4.6,7.2,9.8]) {
          const p = K.at(q.s-d, q.t*Math.max(0, 1-d/14)), y = K.wheelY(q.s-d);
          I.chev.put(p.x, Math.max(y, K.wheelY(q.s-d-.4)-.1, K.wheelY(q.s-d+.4))+.045, p.z, p.h, Math.atan(K.slope(q.s-d)), .72, 1, 1.05)
        }
        for (const u of[.3,.52,.74]) {
          const a = at(u, 0), sl = (Y(u+.03)-Y(u-.03))/(.06*q.l);
          I.chev.put(a[0], a[1]+.035, a[2], q.h, Math.atan(sl), Math.min(.62, q.w*.36), 1, .8)
        }
      }
      for (const o of c.obst) items.set(o, [I[o.kind],I[o.kind].put(o.x, o.y, o.z, o.s*7%6)]);
      for (const o of c.items) {
        items.set(o, [I[o.kind],I[o.kind].put(o.x, o.y, o.z, o.h)]);
        if (o.kind == 'hoop')
          for (const sd of[-1,1]) {
            const p = K.at(o.s, sd*2.3), y = K.axisY(o.s), hx = o.x+Math.cos(o.h)*sd*hoopR, hz = o.z+Math.sin(o.h)*sd*hoopR, dx = hx-p.x, dz = hz-p.z, dy = o.y-y+.1, l = Math.hypot(dx, dy, dz);
            // leans a little towards the ring
            const a = Math.atan2(Math.hypot(dx, dz), dy), b = Math.atan2(dx, -dz);
            I.pole.put(p.x, y-.1, p.z, b, -a, 1, l, 1)
          }
      }
    }
    for (const k in I) I[k].count = I[k].n;
    root.visible = !!c
  }
  const gone = []
  const take = o => {
    const a = items.get(o);
    if (a && a[1] >= 0) gone.push({a,t:0})
  }
  return{
    root,prepare,show,take,
    get course() {return cur},
    event(n,f,d,r) {
      if (n != 'smash' || !ride.obs[d]?.extra) return;
      const o = ride.obs[d], a = items.get(o);
      if (a) a[0].size(a[1], 0);
      for (let i = 0;i < 22;i++) {
        const s = SH[sn++%NS], v = Math.random, an = v()*TAU;
        s.p.set(o.x+(v()-.5)*.4, o.y+.1+v()*.6, o.z+(v()-.5)*.4);
        s.v.set(r.vx*(.3+v()*.6)+Math.cos(an)*2.2*v(), 1.5+v()*3.2, r.vz*(.3+v()*.6)+Math.sin(an)*2.2*v());
        s.w.set(v()*18-9, v()*18-9, v()*18-9);
        s.t = 0;
        s.y = o.y+.03;
        s.k = .6+v()*.9
      }
      live = 1
    },
    // things come back when the rider starts again at the top
    refresh() {if (cur) show(cur)},
    update(t,dt,st) {
      if (!root.visible) return;
      const p = st.cam;
      for (const g of have.values()) g.visible = !!g.on && Math.hypot(g.position.x-p.x, g.position.z-p.z) < (st.q == 'tiny' ? 170 : 300);
      for (let i = gone.length-1;i >= 0;i--) {
        const g = gone[i];
        g.t += dt*4.5;
        const k = g.t < .35 ? 1+g.t*1.1 : Math.max(0, 1.385*(1-(g.t-.35)/.65));
        g.a[0].size(g.a[1], k);
        if (g.t >= 1) gone.splice(i, 1)
      }
      if (live && dt) {
        live = 0;
        shard.count = NS;
        for (let i = 0;i < NS;i++) {
          const s = SH[i];
          s.t += dt;
          const on = s.t < 2.2;
          if (on) {
            live = 1;
            s.v.y -= 9.81*dt;
            s.p.addScaledVector(s.v, dt);
            if (s.p.y < s.y) {
              const L = K.locate(s.p.x, s.p.z, st.s, {});
              if (L && Math.abs(L.t) < 2.6 && L.s < K.LEN-1) {
                const y = K.axisY(L.s)+.03;
                if (s.p.y < y) {
                  s.p.y = y;
                  s.v.multiplyScalar(.45);
                  s.v.y = Math.abs(s.v.y)*.6;
                  s.w.multiplyScalar(.5)
                }
              }
            }
            s.e.x += s.w.x*dt;
            s.e.y += s.w.y*dt
          }
          shard.setMatrixAt(i, m.compose(s.p, q.setFromEuler(s.e), Z.setScalar(on ? s.k*Math.min(1, (2.2-s.t)*3) : 1e-4)))
        }
        shard.instanceMatrix.needsUpdate = true;
        if (!live) shard.count = 0
      }
    }
  }
}
