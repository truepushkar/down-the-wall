// baskets of persimmons left on the walkway. Ride into them and they burst: every fruit is a body in Jolt Physics and rolls down the steps beside you
import * as T from 'three'
import {mat,V3} from './core.js'
import {L} from './phys.js'
const rnd = s => () => {
  s = s+0x6D2B79F5|0;
  let t = Math.imul(s^s>>>15, 1|s);
  t = t+Math.imul(t^t>>>7, 61|t)^t;
  return((t^t>>>14)>>>0)/4294967296
}
const RF = .040
function fruit(n,m) { // squashed, four soft lobes, dimple on top with a dry calyx
  const P = [], C = [], I = [];
  for (let j = 0;j <= m;j++)
    for (let i = 0;i <= n;i++) {
      const a = i/n*2*Math.PI, b = j/m*Math.PI, s = Math.sin(b), c = Math.cos(b),
        r = RF*(1+.035*Math.cos(4*a)*s*s-.16*Math.exp(-Math.pow(b/.42, 2))-.07*Math.exp(-Math.pow((Math.PI-b)/.4, 2)));
      P.push(r*s*Math.cos(a), r*c*.80, r*s*Math.sin(a));
      C.push(0, b/Math.PI, 0)
    }
  for (let j = 0;j < m;j++)
    for (let i = 0;i < n;i++) {
      const a = j*(n+1)+i, b = a+n+1;
      I.push(a, a+1, b, b, a+1, b+1)
    }
  const k0 = P.length/3, M = 16;
  for (let i = 0;i <= M;i++) {
    const a = i/M*2*Math.PI, r = RF*(.34+.30*Math.pow(Math.abs(Math.cos(2*a)), .7)), y = RF*(.665+.05*Math.cos(4*a));
    P.push(r*Math.cos(a), y, r*Math.sin(a));
    C.push(1, 1, 0)
  }
  const c0 = P.length/3;
  P.push(0, RF*.70, 0);
  C.push(1, 0, 0);
  for (let i = 0;i < M;i++) I.push(c0, k0+i+1, k0+i);
  const c1 = P.length/3;
  for (let i = 0;i < 5;i++) {
    const a = i/5*2*Math.PI;
    P.push(.0035*Math.cos(a), RF*.69, .0035*Math.sin(a), .0028*Math.cos(a)+.003, RF*.69+.011, .0028*Math.sin(a));
    C.push(1, .4, 0, 1, .2, 0)
  }
  for (let i = 0;i < 5;i++) {
    const a = c1+i*2, b = c1+(i+1)%5*2;
    I.push(a, a+1, b, b, a+1, b+1)
  }
  const g = new T.BufferGeometry;
  g.setAttribute('position', new T.Float32BufferAttribute(P,3));
  g.setAttribute('aC', new T.Float32BufferAttribute(C,3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g
}
const BR = .225, BH = .27
function basket() {
  const p = [[.150,0],[.158,.012],[.178,.08],[.200,.16],[.218,.235],[.226,.258],[.228,.272],[.218,.278],[.208,.262],[.192,.16],[.170,.08],[.150,.022],[0,.020]].map(a => new T.Vector2(a[0],a[1]));
  const g = new T.LatheGeometry(p,56);
  const u = g.attributes.uv, q = g.attributes.position;
  for (let i = 0;i < u.count;i++) u.setXY(i, u.getX(i), q.getY(i));
  g.setAttribute('aC', new T.Float32BufferAttribute(new Float32Array(q.count*3),3));
  return g
}
export async function build({K,mods}) {
  const root = new T.Group;
  root.name = 'loose';
  root.matrixAutoUpdate = false
  const FM = mat({
    color:true,
    frag:`float f=vI.x;vec3 w=vO*90.;if(vC.x>.5){float e=n3(vO*220.+f*9.);alb=mix(vec3(.16,.13,.055),vec3(.075,.045,.022),clamp(vC.y*.9+e*.4-.3,0.,1.));ro=.9;tr=vec3(.02,.015,.0);}
    else{vec3 a=mix(vec3(.62,.155,.012),vec3(.56,.085,.010),f);float top=smoothstep(.30,.02,vC.y);alb=mix(a,vec3(.60,.27,.03),top*.55+.25*smoothstep(.35,.8,n3(vO*38.+f*31.))*(1.-f));float d=n3(vO*420.);alb*=.90+.14*d;float bloomy=smoothstep(.42,.75,n3(vO*55.+f*17.));alb=mix(alb,vec3(.55,.40,.30),bloomy*.10);ro=mix(.26,.46,bloomy);N=bump(N,vP,.0004*n3(vO*160.+f*7.));cc=.35;tr=vec3(.10,.018,.0);}`
  })
  const BM = mat({
    side:T.DoubleSide,color:true,
    frag:`float a=vU.x*56.,y=vU.y;vec3 c=vec3(.33,.215,.105);float rim=smoothstep(.236,.243,y);float row=y/.0125,ry=fract(row)-.5,id=floor(row);float k=cos(3.14159*(a+mod(id,2.)));float h=sqrt(max(0.,1.-4.*ry*ry))*(.55+.45*k);float wr=fract(a*1.5+y*90.)-.5;h=mix(h,sqrt(max(0.,1.-4.*wr*wr)),rim);float g=n3(vec3(a*6.,y*900.,vI.x*9.));alb=c*(.62+.5*g)*(.42+.58*h)*mix(1.,.85,rim);alb=mix(alb,vec3(.17,.12,.075),.35*n3(vO*14.+vI.x*5.));float fd=1.-smoothstep(1.,4.,length(vP)*.25);N=bump(N,vP,.0030*h*fd);ao=.45+.55*h;ro=.82;tr=vec3(.03,.018,.006);`
  })
  const gA = fruit(24, 14), gB = fruit(12, 7), gK = basket(), places = [], M = new T.Matrix4, Q = new T.Quaternion, E = new T.Euler, P = V3(), S = V3(1, 1, 1)
  const im = (g,m,n,r,casc) => {
    const o = new T.InstancedMesh(g.clone(),m,n), a = new Float32Array(n*4);
    for (let i = 0;i < n;i++) a.set([r(),r(),r(),r()], i*4);
    o.geometry.setAttribute('aI', new T.InstancedBufferAttribute(a,4));
    o.userData.casc = casc;
    o.matrixAutoUpdate = false;
    o.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(o);
    return o
  }
  K.OBST.forEach((q,k) => {
    if (q.kind != 'baskets') return;
    const r = rnd(k*977+5), o = K.at(q.s, q.t), y0 = K.axisY(q.s), up = [], B = [], F = [];
    const sl = Math.atan(K.slope(q.s)), lay = [[-.10,.20,0],[.20,-.13,0]];
    if (q.r > .38) lay.push([-.16,-.24,0])
    for (const[a,b]of lay) {
      const p = K.at(q.s+b, q.t+a), y = Math.max(K.deckY(q.s+b), K.deckY(q.s+b+.12), K.deckY(q.s+b-.12));
      B.push({p:V3(p.x, y, p.z),q:new T.Quaternion().setFromEuler(E.set(0, r()*6, 0)),s:.94+r()*.12})
      const put = (R,y,n,j) => {
        for (let i = 0;i < n;i++) {
          const t = i/n*6.283+j+r()*.2;
          F.push({p:V3(p.x+R*Math.cos(t), B.at(-1).p.y+y+r()*.006, p.z+R*Math.sin(t)),q:new T.Quaternion().setFromEuler(E.set(r()*1.6-.8, r()*6, r()*1.6-.8)),s:.9+r()*.2})
        }
      };
      put(.163, .232, 12, r());
      put(.090, .246, 7, r());
      put(0, .262, 1, 0);
      put(.118, .300, 8, r());
      put(.045, .312, 3, r());
      put(.02, .365, 1, r())
    }
    const n = F.length, g = {k,q,F,B,f:im(gA, FM, n, r, 1),l:im(gB, FM, n, r, 2),b:im(gK, BM, B.length, r, 3),live:0,t:0};
    for (const e of[g.f,g.l,g.b]) e.boundingSphere = new T.Sphere(V3(o.x, y0+.3, o.z),1.4);
    places.push(g);
    write(g)
  })
  function write(g) {
    g.F.forEach((a,i) => {
      S.setScalar(a.s);
      M.compose(a.p, a.q, S);
      g.f.setMatrixAt(i, M);
      g.l.setMatrixAt(i, M)
    });
    g.B.forEach((a,i) => {
      S.setScalar(a.s);
      M.compose(a.p, a.q, S);
      g.b.setMatrixAt(i, M)
    });
    g.f.instanceMatrix.needsUpdate = g.l.instanceMatrix.needsUpdate = g.b.instanceMatrix.needsUpdate = true
  }
  for (const g of places) {
    for (const a of[...g.F,...g.B]) {
      a.p0 = a.p.clone();
      a.q0 = a.q.clone()
    }
  }
  let push = null, busy = 0, W = null
  const drop = g => {
    for (const a of[...g.F,...g.B])
      if (a.b) {
        W.del(a.b);
        a.b = null
      }
    g.live = 0
  }
  const back = g => {
    drop(g);
    g.gone = 0;
    for (const a of[...g.F,...g.B]) {
      a.p.copy(a.p0);
      a.q.copy(a.q0)
    }
    write(g);
    for (const e of[g.f,g.l,g.b]) {
      e.boundingSphere.center.copy(K.at(g.q.s, g.q.t));
      e.boundingSphere.center.y = K.axisY(g.q.s)+.3;
      e.boundingSphere.radius = 1.4
    }
  }
  if (mods.crash) hook();
  function hook() {mods.crash.busy = () => busy}
  function smash(k,r) {
    W = mods.crash?.world;
    const g = places.find(g => g.k == k);
    if (g && !W) g.gone = 1;
    if (!g || !W || g.live) return;
    while (W.ensure(g.q.s, 1)) {}
    for (const o of places)
      if (o.live && o != g && Math.abs(o.q.s-g.q.s) > 60) drop(o)
    const v = Math.hypot(r.vx, r.vz) || 1, fx = r.vx/v, fz = r.vz/v, R = rnd(k+(performance.now()|0));
    g.live = 1;
    g.t = 0
    for (const a of g.F) {
      const dx = a.p.x-r.x, dz = a.p.z-r.z, side = (dx*-fz+dz*fx), e = .35+R()*.75;
      a.b = W.add({
        shape:W.sphere(RF*.92*a.s),p:[a.p.x,a.p.y+.02,a.p.z],q:a.q.toArray(),
        v:[fx*v*e-fz*(side*3+(R()-.5)*3.2),1.2+R()*3.4,fz*v*e+fx*(side*3+(R()-.5)*3.2)],
        w:[R()*20-10,R()*20-10,R()*20-10],mass:.2,fr:.55,re:.34,ld:.02,ad:.35,layer:L.LOOSE,fast:1
      })
    }
    for (const a of g.B) {
      const e = .45+R()*.4;
      a.b = W.add({
        shape:W.cyl(BH/2, BR*.86),p:[a.p.x,a.p.y+BH/2+.01,a.p.z],q:a.q.toArray(),
        v:[fx*v*e+(R()-.5)*3,2+R()*2.4,fz*v*e+(R()-.5)*3],w:[R()*10-5,R()*6-3,R()*10-5],mass:1.4,fr:.5,re:.25,
        layer:L.LOOSE,fast:1
      })
    }
  }
  const off = V3()
  return{
    root,event(n,f,d,r) {
      if (n == 'smash') smash(d, r);
      if (n == 'start')
        for (const g of places) back(g)
    },
    update(t,dt,st) {
      if (!mods.crash) return;
      if (!mods.crash.busy) hook();
      busy = 0;
      for (const g of places) {
        const dm = Math.abs(st.s-g.q.s);
        g.f.visible = g.live || dm < 14;
        g.l.visible = !g.f.visible && dm < 230;
        g.b.visible = dm < 230 || !!g.live;
        if (g.gone) g.f.visible = g.l.visible = g.b.visible = false;
        if (!g.live || !dt) continue;
        busy = 1;
        g.t += dt;
        let x = 0, y = 0, z = 0;
        for (const a of g.F) {
          if (!a.b) continue;
          W.read(a.b, a.p, a.q);
          const L0 = K.axisY(Math.min(K.LEN-1, Math.max(0, st.s)));
          if (a.p.y < L0-60) {
            W.del(a.b);
            a.b = null
          }
        }
        for (const a of g.B)
          if (a.b) {
            W.read(a.b, a.p, a.q);
            off.set(0, -BH/2, 0).applyQuaternion(a.q);
            a.p.add(off)
          }
        write(g);
        for (const a of g.F) {
          x += a.p.x;
          y += a.p.y;
          z += a.p.z
        }
        x /= g.F.length;
        y /= g.F.length;
        z /= g.F.length;
        let R = 0;
        for (const a of[...g.F,...g.B]) R = Math.max(R, Math.hypot(a.p.x-x, a.p.y-y, a.p.z-z));
        for (const e of[g.f,g.l,g.b]) {
          e.boundingSphere.center.set(x, y, z);
          e.boundingSphere.radius = R+.4
        }
        if (g.t > 14 || st.s-g.q.s > 110) drop(g)
      }
      // the bike pushes what lies in its way
      W = mods.crash.world;
      if (busy && W && st.r) {
        const r = st.r, J = W.J;
        if (!push)
          push = W.add({shape:W.capsule(.2, .5),p:[r.x,r.y+.35,r.z],q:[Math.SQRT1_2,0,0,Math.SQRT1_2],kin:1,layer:L.PUSH});
        Q.setFromEuler(E.set(Math.PI/2-r.pitch, -r.h, 0, 'YXZ'));
        push.MoveKinematic(W.vec(r.x, r.y+.36, r.z, W.p), W.quat([Q.x,Q.y,Q.z,Q.w]), Math.max(dt, 1/240))
      } else if (push && W) {
        W.del(push);
        push = null
      }
    }
  }
}
