// THE RIDER: a skinned man (assets/rider/rider.glb) on the bike of bike.js, posed every frame from the ride state.
// const m=await build(ctx): {root, pose(r,dt), bones, bike, update(t,dt,st), ragdollInfo(), applyRagdoll(M,bikeM), endRagdoll(), demo(name)}
// Everything is solved in the space of `root` (origin on the ground between the tyres, -z forward). Hands and feet follow the handles of the bike, two-bone IK does the arms and legs,
// all inputs run through critically damped springs with exact time steps, so the motion does not depend on the frame rate.
import * as T from 'three'
import {mat,Pipe,NIGHT} from './core.js'
import {image} from './tex.js'
import {ask} from './pak.js'
const {PI,sin,cos,abs,min,max,exp,sqrt,atan2,acos,hypot,round,floor} = Math, RAD = PI/180, cl = (x,a,b) => x < a ? a : x > b ? b : x,
  mix = (a,b,k) => a+(b-a)*k, ss = (a,b,x) => {
    x = cl((x-a)/(b-a), 0, 1);
    return x*x*(3-2*x)
  },
  V = (x=0,y=0,z=0) => new T.Vector3(x,y,z), Qn = () => new T.Quaternion, M4 = () => new T.Matrix4,
  wrap = a => {
    a = (a+PI)%(2*PI);
    return(a < 0 ? a+2*PI : a)-PI
  }
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), ONE = V(1, 1, 1), SD = ['L','R'], sg = {L:-1,R:1}
const itp = (x,A,B) => {
  if (x <= A[0]) return B[0];
  for (let i = 1;i < A.length;i++)
    if (x <= A[i]) return mix(B[i-1], B[i], (x-A[i-1])/(A[i]-A[i-1]));
  return B[B.length-1]
}
// spring with an exact step: w = speed (rad/s), z = damping (1 = no overshoot)
class Sp{
  constructor(x=0) {
    this.x = x;
    this.v = 0
  }
  to(t,w,dt,z=1) {
    const e = this.x-t;
    if (z >= 1) {
      const a = (this.v+w*e)*dt, k = exp(-w*dt);
      this.v = (this.v-w*a)*k;
      return this.x = t+(e+a)*k
    }
    const d = w*sqrt(1-z*z), k = exp(-z*w*dt), c = cos(d*dt), s = sin(d*dt), b = (this.v+z*w*e)/d;
    this.x = t+k*(e*c+b*s);
    this.v = k*(this.v*c-(z*w*b+d*e)*s);
    return this.x
  }
  set(x) {
    this.x = x;
    this.v = 0;
    return x
  }
}
async function glb(u) {
  const b = await ask('glb', u), d = new DataView(b), n = d.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b,20,n))), o = 28+n;
  return{
    j,
    raw(i) {
      const a = j.accessors[i], v = j.bufferViews[a.bufferView],
        c = {5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5126:Float32Array}[a.componentType];
      return new c(b,o+v.byteOffset,v.byteLength/c.BYTES_PER_ELEMENT)
    }
  }
}
// stand-in bike, only if bike.js is missing
function tubeBike() {
  const g = new T.Group, m = mat({frag:'alb=vec3(.35,.03,.02);ro=.4;'}), k = mat({frag:'alb=vec3(.03);ro=.8;'}),
    tb = (a,b,r=.018,q=m) => {
      const d = V(b[0]-a[0], b[1]-a[1], b[2]-a[2]), o = new T.Mesh(new T.CylinderGeometry(r,r,d.length(),10),q);
      o.position.set((a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2);
      o.quaternion.setFromUnitVectors(Y, d.normalize());
      g.add(o)
    }
  for (const z of[-.62,.62]) {
    const w = new T.Mesh(new T.TorusGeometry(.345,.028,10,40).rotateY(PI/2),k);
    w.position.set(0, .37, z);
    g.add(w)
  }
  tb([0,.345,.18], [0,.76,.30]);
  tb([0,.345,.18], [0,.8,-.21]);
  tb([0,.76,.25], [0,.86,-.24]);
  tb([0,.37,-.62], [0,.98,-.30]);
  tb([0,.37,.62], [0,.345,.18]);
  tb([-.36,1.02,-.34], [.36,1.02,-.34], .015, k);
  tb([0,.79,.24], [0,.8,.48], .04, k)
  const H = () => {
    const o = new T.Object3D;
    o.matrixAutoUpdate = false;
    g.add(o);
    return o
  }, G = [H(),H()], P = [H(),H()], S = H(), B = H();
  return{
    root:g,grips:G,pedals:P,saddle:S,body:B,
    pose(r) {
      const a = r.crank || 0;
      SD.forEach((s,i) => {
        G[i].matrix.makeTranslation(sg[s]*.36, 1.02, -.34);
        P[i].matrix.makeTranslation(sg[s]*.165, .345+sg[s]*-.17*sin(a), .18-sg[s]*.17*cos(a))
      });
      S.matrix.makeTranslation(0, .8, .36)
    }
  }
}
const VD = n => `in vec3 aT1,aT2,aN1,aN2;in vec4 aK;uniform float uFx[${n}];uniform vec4 uFl;uniform float uFt;out vec3 vK;`
// fold shapes (bind pose -> deep crouch / stretched), then cloth shaking in the wind
const VS = `{ivec4 j=ivec4(skinIndex+.5);float f=dot(skinWeight,vec4(uFx[j.x],uFx[j.y],uFx[j.z],uFx[j.w])),a=max(f,0.),b=max(-f,0.);vec3 q=p;p+=(aT1*a+aT2*b)*.125;n=normalize(n+2.*(aN1*a+aN2*b));
float k=aK.x;if(k>.004){float t=uFt,s=q.z*9.+abs(q.x)*4.-q.y*5.,h=q.x*13.+q.y*7.;float w=sin(s-t*17.+1.3*sin(h+t*5.1))*.55+sin(s*2.3+h*.7-t*31.)*.30+sin(s*4.6-h*1.4-t*53.+2.*sin(h*.6))*.15;p+=n*(k*(uFl.x*.0105*w+uFl.y*.012*(.6+.4*sin(h*.5+t*3.))));float g=cos(s-t*17.+1.3*sin(h+t*5.1))*.55*9.+cos(s*2.3+h*.7-t*31.)*.3*20.;n=normalize(n-vec3(.35*sign(q.x),-.45,.8)*g*.0105*uFl.x*k*.8);}
vK=vec3(aK.x,aK.y,f);}`
const FD = `in vec3 vK;uniform sampler2D tRc,tRn,tRm,tRf;`
const FR = `vec4 c=texture(tRc,vU),m=texture(tRm,vU);vec3 n=texture(tRn,vU).xyz;alb=c.rgb;ro=n.z;vec3 t=vec3(n.xy*2.-1.,0.);t.xy-=.004;t.z=sqrt(max(.05,1.-dot(t.xy,t.xy)));
float D=length(vP),nv=sat(dot(G,normalize(-vP))),cl=smoothstep(.12,.30,m.g);vec2 w=vU*3.2,fw=fwidth(w);float px=max(fw.x,fw.y);
if(cl>0.){t.xy=mix(t.xy,texture(tRf,vU).xy*2.-1.004,clamp(vK.z,0.,1.));t.z=sqrt(max(.05,1.-dot(t.xy,t.xy)));float ny=smoothstep(.45,.58,m.g)*(1.-smoothstep(.78,.90,m.g)),dn=smoothstep(.80,.92,m.g),kn=1.-max(ny,dn);
 float f1=1.-smoothstep(.0007,.0022,px),f2=1.-smoothstep(.0004,.0011,px);vec2 g=abs(fract(w/.0062)-.5);float rs=max(smoothstep(.40,.47,g.x),smoothstep(.40,.47,g.y));                        // rip-stop
 vec2 r=(fract(w/.0062)-.5);t.xy+=ny*f1*.11*vec2(sign(r.x)*smoothstep(.38,.47,g.x),sign(r.y)*smoothstep(.38,.47,g.y));alb*=1.-ny*f1*.025*rs;
 float d=dn*f2,k=kn*f2;vec2 u=w*2.*PI/.0021;t.xy+=d*.12*vec2(cos(u.x+u.y),cos(u.x+u.y)*.6)+k*.26*vec2(cos(u.x)*sin(u.y),sin(u.x)*cos(u.y));alb*=1.-(d*.4+k)*.10*(.5-.5*sin(u.x+u.y*(.5+.5*dn)));
 float e=pow(1.-nv,3.);alb*=1.+cl*e*mix(.50,.16,dn);tr=alb*cl*(ny*.16+.03);}
N=tnorm(N,vP,vU,normalize(t));ao=m.r*(1.-.75*vK.y);cc=smoothstep(.25,.45,m.b)*(1.-smoothstep(.55,.75,m.b));met=smoothstep(.70,.92,m.b);if(!gl_FrontFacing){ao*=.5;tr*=.3;alb=vec3(.060,.056,.052);ro=.9;cc=0.;met=0.;}`
export async function build({K,P,Q,R,festive=NIGHT}={}) {
  // Diwali: painted clothes of his own, a turban and garlands (safa.js)
  const SA = festive ? await import('./safa.js') : null, g = await glb('assets/rider/rider.glb'),
    [tc,tn,tm,tf] = await Promise.all([
      image(festive ? 'assets/rider/rider_c_diwali.webp' : 'assets/rider/rider_c.webp', true),image('assets/rider/rider_n.webp', false),
      image('assets/rider/rider_m.webp', false),image('assets/rider/rider_f.webp', false)
    ])
  let bk;
  try{bk = await(await import('./bike.js')).build({K,R})}catch(e){
    console.warn('bike', e.message);
    bk = tubeBike()
  }
  SA?.bones(g.j.extras);
  const E = g.j.extras, BN = E.bones, NB = BN.length, ix = Object.fromEntries(BN.map((b,i) => [b,i])),
    PR = g.j.meshes[0].primitives[0], at = PR.attributes, root = new T.Group;
  root.name = 'rider';
  root.add(bk.root);
  bk.root.matrixAutoUpdate = false
  // ---------------------------------------------------------------- mesh
  const G = new T.BufferGeometry, p0 = g.raw(at.POSITION), nv = p0.length/4, p = new Float32Array(nv*3), k = E.scale/32767;
  for (let i = 0;i < nv;i++) {
    p[i*3] = p0[i*4]*k;
    p[i*3+1] = p0[i*4+1]*k;
    p[i*3+2] = p0[i*4+2]*k
  }
  const u = g.raw(at.TEXCOORD_0).slice();
  for (let i = 1;i < u.length;i += 2) u[i] = 65535-u[i];
  const A = (n,a,s,z) => G.setAttribute(n, new T.BufferAttribute(a,s,z));
  A('position', p, 3);
  A('normal', g.raw(at.NORMAL), 4, true);
  A('uv', u, 2, true);
  A('skinIndex', g.raw(at.JOINTS_0), 4);
  A('skinWeight', g.raw(at.WEIGHTS_0), 4, true);
  A('aT1', g.raw(at._TUCK), 4, true);
  A('aT2', g.raw(at._TALL), 4, true);
  A('aN1', g.raw(at._NTUCK), 4, true);
  A('aN2', g.raw(at._NTALL), 4, true);
  A('aK', g.raw(at._MASK), 4, true);
  G.setIndex(new T.BufferAttribute(g.raw(PR.indices),1));
  SA?.dress(G, ix);
  G.boundingSphere = new T.Sphere(V(0, 1.1, 0),1.6)
  const fx = new Float32Array(NB),
    U = {uFx:{value:fx},uFl:{value:new T.Vector4},uFt:{value:0},tRc:{value:tc},tRn:{value:tn},tRm:{value:tm},tRf:{value:tf}},
    mesh = new T.SkinnedMesh(G,mat({
      vdecl:VD(NB)+(SA ? SA.VDECL : ''),vert:VS+(SA ? SA.VBODY : ''),decl:FD+(SA ? SA.FDECL : ''),frag:FR+(SA ? SA.FRAG : ''),uni:U,side:T.DoubleSide
    }));
  mesh.name = 'riderBody';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.userData.casc = 7;
  root.add(mesh);
  mesh.userData.mid = 0
  // ---------------------------------------------------------------- skeleton: all bones lie directly under root, their matrices are written whole
  const qM = a => Qn().setFromRotationMatrix(M4().makeBasis(V(a[0], a[1], a[2]), V(a[3], a[4], a[5]), V(a[6], a[7], a[8]))),
    bO = E.bindO.map(a => V(...a)), bQ = E.bindF.map(qM), J = {}, R0 = {}, O = BN.map((_,i) => bO[i].clone()),
    F = BN.map((_,i) => bQ[i].clone()), W = {};
  for (const b in E.J) {
    J[b] = V(...E.J[b]);
    R0[b] = qM(E.R0[b])
  }
  const bones = BN.map((b,i) => {
      const o = new T.Bone;
      o.name = b;
      o.matrixAutoUpdate = false;
      o.matrix.compose(O[i], F[i], ONE);
      root.add(o);
      return o
    }),
    inv = BN.map((_,i) => M4().compose(bO[i], bQ[i], ONE).invert()), sk = new T.Skeleton(bones,inv);
  mesh.bindMode = 'detached';
  mesh.bind(sk, M4());
  sk.computeBoneTexture();
  const BM = sk.boneMatrices, tm4 = M4()
  // ---------------------------------------------------------------- motion vectors. The picture is smoothed over time, so every pixel must know where it was one picture ago. The renderer has 7 rigid movers: root, bike and five of mine.
  // The man is drawn in 14 parts; each picture the five free movers take the motions that fit all parts best, the others join the nearest one (hands mostly the bike). Slot of root = wheels of the bike, slot of bike.root = its sprung frame.
  const HEM = BN.filter(b => b.startsWith('hem')), LR = a => SD.flatMap(s => a.map(b => b+s)),
    PART = [
      ['hips',...HEM],['chest','spine1','spine2','clavicleL','clavicleR','pack','strapL','strapR','strapP'],
      ['head','neck',...(SA ? SA.TAILS : [])],
      ...SD.flatMap(s => [['upperArm'+s,'upperArmTwist'+s],['foreArm'+s,'foreArmTwist'+s],['thigh'+s,'thighTwist'+s],['shin'+s]]),
      LR(['hand','index1','index2','fing1','fing2','thumb']),['footL'],['footR']
    ],
    NP = PART.length
  // points that stand for a part: [bone, x, y, z]
  const EXT = [
      [['hips',.1,-.1,-.1],['hips',-.1,-.1,.1]],[['chest',0,.2,.2],['chest',.12,-.15,.1],['chest',-.12,-.15,.1]],
      [['head',0,.25,0],['head',.1,0,.1],['head',-.1,0,.1]],
      ...SD.flatMap(s => [
        [['upperArm'+s,0,0,0],['upperArm'+s,0,.29,0]],[['foreArm'+s,0,.02,0],['foreArm'+s,0,.25,0]],
        [['thigh'+s,0,0,0],['thigh'+s,0,.43,0]],[['shin'+s,0,.02,0],['shin'+s,0,.40,0]]
      ]),
      [['handL',0,0,0],['handR',0,0,0],['handL',0,.09,0],['handR',0,.09,0]],[['footL',0,0,0],['footL',0,.12,0]],
      [['footR',0,0,0],['footR',0,.12,0]]
    ],
    UB = [...new Set(EXT.flat().map(e => e[0]))].map(b => ix[b]), pB = PART.map(a => UB.indexOf(ix[a[0]])),
    PT = EXT.map(L => L.map(e => ({b:UB.indexOf(ix[e[0]]),v:V(e[1], e[2], e[3]),c:V(),p:V()})))
  const mv = Array.from({length:5}, (_,i) => {
      const o = new T.Object3D;
      o.name = 'mover'+i;
      o.matrixAutoUpdate = false;
      o.userData.pw = M4();
      root.add(o);
      return o
    }),
    parts = [], cW = UB.map(M4), pW = UB.map(M4), dW = Array.from({length:NP+2}, M4), bW = [M4(),M4()], fW = [M4(),M4()],
    asg = new Int8Array(NP), NC = NP+2, DM = new Float64Array(NP*NC), SL = new Int8Array(5),
    WG = PART.map((_,i) => i < 2 ? 2 : i == 2 ? 1.6 : 1), wR = M4(), pc = V();
  let lastF = -1, fresh = 1
  {
    const PO = new Int8Array(NB);
    PART.forEach((a,i) => a.forEach(b => PO[ix[b]] = i));
    const ind = G.index.array, J_ = G.attributes.skinIndex.array, W_ = G.attributes.skinWeight.array, L = PART.map(() => []), sc = new Float32Array(NP);
    for (let t = 0;t < ind.length;t += 3) {
      sc.fill(0);
      for (let k = 0;k < 3;k++)
        for (let c = 0;c < 4;c++) sc[PO[J_[ind[t+k]*4+c]]] += W_[ind[t+k]*4+c];
      let b = 0;
      for (let i = 1;i < NP;i++)
        if (sc[i] > sc[b]) b = i;
      L[b].push(ind[t], ind[t+1], ind[t+2])
    }
    const own = !!P?.sh;
    for (let i = 0;i < NP;i++) {
      const g_ = new T.BufferGeometry;
      for (const n in G.attributes) g_.setAttribute(n, G.attributes[n]);
      g_.setIndex(new T.BufferAttribute(new Uint16Array(L[i]),1));
      g_.boundingSphere = G.boundingSphere;
      const m = new T.SkinnedMesh(g_,mesh.material);
      m.name = 'rider_'+PART[i][0];
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.userData.casc = 7;
      m.userData.noShadow = own;
      m.userData.mid = 0;
      m.bindMode = 'detached';
      m.bind(sk, M4());
      root.add(m);
      parts.push(m)
    }
    // shadows: the whole man in one draw; he lives on layer 5, which only the shadow cameras see
    if (own) {
      for (const k of P.sh) k.c.layers.enable(5);
      mesh.layers.set(5)
    } else {mesh.visible = false}
  }
  function movers() {
    const f = P ? P.frame : lastF+1;
    root.updateMatrix();
    root.matrixWorldNeedsUpdate = true;
    wR.copy(root.matrix);
    if (root.parent) wR.premultiply(root.parent.matrixWorld);
    const nu = UB.length
    if (f !== lastF) {
      lastF = f;
      for (let i = 0;i < nu;i++) {
        const t = pW[i];
        pW[i] = cW[i];
        cW[i] = t
      }
      bW.reverse();
      fW.reverse()
    }
    for (let i = 0;i < nu;i++) cW[i].multiplyMatrices(wR, bones[UB[i]].matrix);
    bW[0].multiplyMatrices(wR, bk.root.matrix);
    fW[0].multiplyMatrices(bW[0], bk.body.matrix);
    if (fresh) {
      fresh = 0;
      for (let i = 0;i < nu;i++) pW[i].copy(cW[i]);
      bW[1].copy(bW[0]);
      fW[1].copy(fW[0])
    }
    const M = Pipe?.mov;
    if (!M || !M.includes(root)) {
      for (const m of parts) m.userData.mid = 0;
      return
    }
    for (let i = 0;i < NP;i++) dW[i].copy(cW[pB[i]]).invert().premultiply(pW[pB[i]]);
    dW[NP].copy(bW[0]).invert().premultiply(bW[1]);
    dW[NP+1].copy(fW[0]).invert().premultiply(fW[1]);
    for (const L of PT)
      for (const q of L) {
        q.c.copy(q.v).applyMatrix4(cW[q.b]);
        q.p.copy(q.v).applyMatrix4(pW[q.b])
      }
    const rt = M.indexOf(root)+1, bi = M.indexOf(bk.root)+1, has = mv.map(o => M.indexOf(o)+1);
    (root.userData.pw ||= M4()).multiplyMatrices(dW[NP], wR);
    if (bi) {
      (bk.root.userData.pw ||= M4()).multiplyMatrices(dW[NP+1], bW[0]);
      if (!st.wh) {
        st.wh = 1;
        for (const w of bk.wheels || []) w.traverse(o => {
          if (o.isMesh) o.userData.mid = rt
        })
      }
    }
    for (let i = 0;i < NP;i++)
      for (let j = 0;j < NC;j++) {
        let e = 0;
        if (j != i)
          for (const q of PT[i])
            e = max(e, pc.copy(q.c).applyMatrix4(dW[j]).distanceToSquared(q.p));
        DM[i*NC+j] = e*WG[i]
      }
    const cost = () => {
      let c = 0;
      for (let i = 0;i < NP;i++) {
        let e = min(DM[i*NC+NP], bi ? DM[i*NC+NP+1] : 9);
        for (let k = 0;k < 5;k++)
          if (SL[k] >= 0) e = min(e, DM[i*NC+SL[k]]);
        c += e
      }
      return c
    };
    SL.fill(-1);
    let c0 = cost();
    if (has[4] && c0 > 1e-9)
      for (let n = 0;n < 2;n++)
        for (let k = 0;k < 5;k++) {
          const o = SL[k];
          let b = o;
          for (let j = 0;j < NP;j++) {
            SL[k] = j;
            const c = cost();
            if (c < c0-1e-12) {
              c0 = c;
              b = j
            }
          }
          SL[k] = b
        }
    for (let i = 0;i < NP;i++) {
      let e = DM[i*NC+NP];
      asg[i] = rt;
      if (bi && DM[i*NC+NP+1] <= e) {
        e = DM[i*NC+NP+1];
        asg[i] = bi
      }
      for (let k = 0;k < 5;k++)
        if (SL[k] >= 0 && DM[i*NC+SL[k]] < e) {
          e = DM[i*NC+SL[k]];
          asg[i] = has[k]
        }
      parts[i].userData.mid = asg[i]
    }
    for (let k = 0;k < 5;k++)
      if (SL[k] >= 0) {
        const b = pB[SL[k]];
        mv[k].matrix.copy(bones[UB[b]].matrix);
        mv[k].matrixWorldNeedsUpdate = true;
        mv[k].userData.pw.copy(pW[b])
      }
  }
  // root space: no jitter far from the origin
  const loose = SA?.tail(ix, O, F, bO, bQ), push = () => {
    loose?.(root);
    for (let i = 0;i < NB;i++) {
      const m = bones[i].matrix.compose(O[i], F[i], ONE);
      bones[i].matrixWorldNeedsUpdate = true;
      tm4.multiplyMatrices(m, inv[i]).toArray(BM, i*16)
    }
    sk.boneTexture.needsUpdate = true;
    movers()
  };
  sk.update = () => {}
  const[LA,LF,LT,LS] = E.len, CH = ['hips','spine1','spine2','chest','neck','head'], HC0 = V(0, .945, 0), dH = J.hips.clone().sub(HC0), dJ = {};
  for (let i = 1;i < 6;i++) dJ[CH[i]] = J[CH[i]].clone().sub(J[CH[i-1]])
  const S = {};
  for (const s of SD)
    S[s] = {
      cl:J['clavicle'+s].clone().sub(J.chest),a0:J['upperArm'+s].clone().sub(J['clavicle'+s]),
      th:J['thigh'+s].clone().sub(J.hips),hand:V(),hq:Qn(),foot:V(),fq:Qn(),ep:V(),kp:V(),sh:V(),hp:V(),el:V(),
      kn:V()
    }
  const rel = (a,b) => ({q:bQ[ix[a]].clone().invert().multiply(bQ[ix[b]]),o:bO[ix[b]].clone().sub(bO[ix[a]]).applyQuaternion(bQ[ix[a]].clone().invert())}),
    fg = {};
  for (const s of SD) {
    for (const f of['index1','fing1','thumb']) fg[f+s] = rel('hand'+s, f+s);
    fg['index2'+s] = rel('index1'+s, 'index2'+s);
    fg['fing2'+s] = rel('fing1'+s, 'fing2'+s)
  }
  const rPack = rel('chest', 'pack'), rHem = rel('hips', 'hem0'), rTail = rel('pack', 'strapP')
  // hand against the grip and foot against the pedal, as modelled
  bk.pose({sf:.25,sr:.25,wf:0,wr:0,crank:PI,steer:0,brake:0}, 0);
  const q1 = Qn(), q2 = Qn(), q3 = Qn(), q4 = Qn(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), v6 = V(), m1 = M4(), m2 = M4(), onG = {};
  SD.forEach((s,i) => {
    const M = bk.grips[i].matrix;
    M.decompose(v1, q1, v2);
    const e = V(...E.grip[s]), ax = V(...E.gax[s]), b = V(sg[s], 0, 0).applyQuaternion(q1), d = Qn().setFromUnitVectors(ax, b),
      h = bO[ix['hand'+s]].clone().sub(e).applyQuaternion(d), hq = d.multiply(bQ[ix['hand'+s]]);
    q1.invert();
    onG[s] = {o:h.applyQuaternion(q1),q:q1.clone().multiply(hq)}
  })
  // ---------------------------------------------------------------- frames
  const fr = (q,y,x) => {
    v1.copy(y).normalize();
    v2.copy(x).addScaledVector(v1, -v1.dot(x)).normalize();
    v3.crossVectors(v2, v1);
    return q.setFromRotationMatrix(m1.makeBasis(v2, v1, v3))
  }
  const tw = (a,b) => {
      const w = a.w*b.w+a.x*b.x+a.y*b.y+a.z*b.z, y = a.w*b.y-a.y*b.w-(a.z*b.x-a.x*b.z);
      return wrap(2*atan2(y, w))
    },
    ry = (q,a) => q.set(0, sin(a/2), 0, cos(a/2)), rx = (q,a) => q.set(sin(a/2), 0, 0, cos(a/2)), qa = Qn(), qb = Qn(), qc = Qn(), qd = Qn(),
    e1 = V(), e2 = V(), e3 = V(), h1 = V()
  // pitch forward, roll to the right, yaw to the left (degrees)
  const eul = (o,p,r,y) => {
    ry(o, y*RAD);
    qa.set(0, 0, -sin(r*RAD/2), cos(r*RAD/2));
    o.multiply(qa);
    return o.multiply(rx(qa, -p*RAD))
  }
  const ik = (o,a,b,l1,l2,pole) => {
    e1.subVectors(b, a);
    const L = min(e1.length(), l1+l2-1e-3);
    e1.normalize();
    const x = (l1*l1-l2*l2+L*L)/(2*L), r = sqrt(max(0, l1*l1-x*x));
    e2.copy(pole).addScaledVector(e1, -pole.dot(e1)).normalize();
    return o.copy(a).addScaledVector(e1, x).addScaledVector(e2, r)
  }
  const sp = [[0,0,0],[0,0,0],[0,0,0]], pel = [0,0,0], hip = V(), qH = Qn(), Wq = {};
  for (const b of CH) Wq[b] = Qn();
  const spine = () => {
    eul(qH, pel[0], pel[1], pel[2]);
    Wq.hips.copy(qH);
    O[0].copy(dH).applyQuaternion(qH).add(hip);
    for (let i = 1;i < 4;i++) {
      O[i].copy(dJ[CH[i]]).applyQuaternion(Wq[CH[i-1]]).add(O[i-1]);
      Wq[CH[i]].copy(Wq[CH[i-1]]).multiply(eul(qb, sp[i-1][0], sp[i-1][1], sp[i-1][2]))
    }
    for (const s of SD) {
      const o = S[s];
      o.hp.copy(o.th).applyQuaternion(qH).add(O[0]);
      shoulder(s)
    }
  }
  const shoulder = s => {
    const o = S[s], C = Wq.chest, m = sg[s];
    v4.copy(o.cl).applyQuaternion(C).add(O[3]);
    v5.copy(o.a0).applyQuaternion(C).add(v4);
    v6.subVectors(o.hand, v5).applyQuaternion(qc.copy(C).invert());
    const k0 = itp(v6.y, [-.5,-.2,.3], [0,4,24])*RAD, k1 = itp(-v6.z, [-.2,.1,.45], [-8,3,20])*RAD;
    qc.copy(C);
    qa.set(0, 0, sin(m*k0/2), cos(m*k0/2));
    qc.multiply(qa).multiply(ry(qa, m*k1));
    o.sh.copy(o.a0).applyQuaternion(qc).add(v4);
    O[ix['clavicle'+s]].copy(v4);
    F[ix['clavicle'+s]].copy(qc).multiply(R0['clavicle'+s]);
    (o.cq || (o.cq = Qn())).copy(qc)
  }
  const swing = (q,dir) => {
    h1.copy(Y).applyQuaternion(q);
    qd.setFromUnitVectors(h1, dir);
    return q.premultiply(qd)
  }
  const limbs = () => {
    for (const s of SD) {
      const o = S[s], i = n => ix[n+s];
      ik(o.el, o.sh, o.hand, LA, LF, o.ep);
      const uu = v4.subVectors(o.el, o.sh).normalize(), ff = v5.subVectors(o.hand, o.el).normalize(), h = v6.crossVectors(uu, ff);
      let A = F[i('upperArmTwist')];
      fr(A, uu, h);
      const U_ = F[i('upperArm')].copy(o.cq).multiply(R0['upperArm'+s]);
      swing(U_, uu);
      U_.multiply(ry(qa, tw(U_, A)*.35));
      O[i('upperArm')].copy(o.sh);
      O[i('upperArmTwist')].copy(o.sh).addScaledVector(uu, LA*.45);
      O[i('foreArm')].copy(o.el);
      const B = fr(F[i('foreArm')], ff, h);
      F[i('hand')].copy(o.hq);
      O[i('hand')].copy(o.hand)
      qb.copy(o.hq).multiply(qa.copy(R0['hand'+s]).invert()).multiply(R0['foreArm'+s]);
      swing(qb, ff);
      O[i('foreArmTwist')].copy(o.el).addScaledVector(ff, LF*.5);
      F[i('foreArmTwist')].copy(B).multiply(ry(qa, tw(B, qb)*.6));
      o.ea = acos(cl(-uu.dot(ff), -1, 1))/RAD
      ik(o.kn, o.hp, o.foot, LT, LS, o.kp);
      const t = v4.subVectors(o.kn, o.hp).normalize(), l = v5.subVectors(o.foot, o.kn).normalize(), n = v6.crossVectors(t, l);
      A = F[i('thighTwist')];
      fr(A, t, n);
      const Th = F[i('thigh')].copy(Wq.hips).multiply(R0['thigh'+s]);
      swing(Th, t);
      Th.multiply(ry(qa, tw(Th, A)*.35));
      O[i('thigh')].copy(o.hp);
      O[i('thighTwist')].copy(o.hp).addScaledVector(t, LT*.45);
      O[i('shin')].copy(o.kn);
      fr(F[i('shin')], l, n);
      O[i('foot')].copy(o.foot);
      F[i('foot')].copy(o.fq);
      o.ka = acos(cl(-t.dot(l), -1, 1))/RAD
    }
  }
  const child = (b,a,R,ang=0) => {
    const i = ix[b], j = ix[a];
    O[i].copy(R.o).applyQuaternion(F[j]).add(O[j]);
    F[i].copy(F[j]).multiply(R.q);
    if (ang) F[i].multiply(rx(qa, ang))
  }
  // ---------------------------------------------------------------- the elastic waistband lies on the hips in every pose: a few points of the band and of the trousers under it are followed on the cpu, each of the eight hem bones turns until they touch
  const HB = (() => {
    const a = G.attributes, P_ = a.position.array, J_ = a.skinIndex.array, W_ = a.skinWeight.array, T1 = a.aT1.array, T2 = a.aT2.array,
      K_ = a.aK.array, c = bO[ix.hem0], iv = bQ[0].clone().multiply(R0.hips.clone().invert()).invert(),
      L = HEM.map(() => [[],[]]), isH = BN.map(b => b.startsWith('hem')), isL = BN.map(b => /^(hips|thigh)/.test(b)), v = V();
    for (let i = 0;i < nv;i++) {
      let h = 0, l = 0, bk = -1, bw = 0;
      for (let q = 0;q < 4;q++) {
        const w = W_[i*4+q]/255, b = J_[i*4+q];
        if (isH[b]) {
          h += w;
          if (w > bw) {
            bw = w;
            bk = b
          }
        }
        if (isL[b]) l += w
      }
      if (K_[i*4+1] > 60) continue;
      v.set(P_[i*3], P_[i*3+1], P_[i*3+2]).sub(c).applyQuaternion(iv);
      const r = hypot(v.x, v.z);
      if (h > .86) {
        const k = HEM.indexOf(BN[bk]), e = abs(wrap(atan2(v.x, v.z)-k*PI/4));
        if (e < .30) L[k][0].push([i,-v.y,r])
      } else if (h < .02 && l > .96)
        for (let k = 0;k < 8;k++) {
          const e = abs(wrap(atan2(v.x, v.z)-k*PI/4));
          if (e < .42) L[k][1].push([i,-v.y,r])
        }
    }
    return L.map(([b,t],k) => {
      b.sort((x,y) => y[1]-x[1]);
      const B_ = b.slice(0, max(3, b.length*.4|0)), y0 = B_.reduce((s,q) => s+q[1], 0)/B_.length,
        st = (L,n) => L.filter((_,i) => i%max(1, floor(L.length/n)) == 0).slice(0, n),
        pt = q => {
          const i = q[0];
          return{
            p:V(P_[i*3], P_[i*3+1], P_[i*3+2]),a:V(T1[i*4], T1[i*4+1], T1[i*4+2]).multiplyScalar(.125/127),
            b:V(T2[i*4], T2[i*4+1], T2[i*4+2]).multiplyScalar(.125/127),j:[0,1,2,3].map(n => J_[i*4+n]),
            w:[0,1,2,3].map(n => W_[i*4+n]/255)
          }
        };
      return{a:k*PI/4,lev:max(.10, y0),band:st(B_, 4).map(pt),body:st(t.filter(q => abs(q[1]-y0) < .045 && q[2] > .04), 9).map(pt)}
    })
  })()
  const sw_ = V(),
    sk1 = (q,o,hem) => {
      let f = 0;
      for (let c = 0;c < 4;c++) f += q.w[c]*fx[q.j[c]];
      v5.copy(q.p);
      if (f > 0) v5.addScaledVector(q.a, f); else v5.addScaledVector(q.b, -f);
      o.set(0, 0, 0);
      for (let c = 0;c < 4;c++) {
        const w = q.w[c];
        if (!w) continue;
        let j = q.j[c];
        if (hem && BN[j].startsWith('hem')) j = 0;
        sw_.copy(v5).sub(bO[j]).applyQuaternion(qa.copy(bQ[j]).invert()).applyQuaternion(F[j]).add(O[j]);
        o.addScaledVector(sw_, w)
      }
      return o
    }
  const hug = new Float64Array(8);
  function waist() {
    v6.copy(rHem.o).applyQuaternion(F[0]).add(O[0]);
    qc.copy(Wq.hips).invert();
    HB.forEach((h,k) => {
      const x = sin(h.a), y = cos(h.a);
      let rb = 0, rt = -9, ra = 0;
      for (const q of h.band) {
        sk1(q, e1, 1).sub(v6).applyQuaternion(qc);
        rb += (e1.x*x+e1.z*y)/h.band.length
      }
      for (const q of h.body) {
        sk1(q, e1).sub(v6).applyQuaternion(qc);
        const g = e1.x*x+e1.z*y;
        rt = max(rt, g);
        ra += g/h.body.length
      }
      hug[k] = h.body.length ? cl((mix(ra, rt, .72)+.001-rb)/h.lev, -.34, .30) : 0
    })
  }
  // ---------------------------------------------------------------- the ride state, softened
  const Z0 = {};
  for (const n of[
    'lean','crouch','pop','air','ped','brk','rough','pit','v','look','lift','str','whip','nohand','superman',
    'flip','steer','drop','body','land','side','fwd','hz','tremL','tremR','pkP','pkR','hem','lp','lq','lc','puf'
  ]) Z0[n] = new Sp;
  for (const n of['table','cancan','fxA','fxB','tL1','tL2','tR1','tR2','tP1','tP2']) Z0[n] = new Sp
  const br = {sf:.25,sr:.25,wf:0,wr:0,crank:PI,steer:0,brake:0},
    st = {ph:0,t:0,cr:PI,pc:undefined,cv:0,lt:9,wd:1,vy:0,init:0,fatigue:.2,yf:0,dy:0,dp:0}, qBk = Qn(), oBk = V(),
    mBk = M4(), PIV = V(0, .96, -.28)
  const rest = {
    x:0,y:0,z:0,h:0,pitch:0,lean:0,v:0,vx:0,vy:0,vz:0,s:0,t:0,air:0,airT:0,hgt:0,landV:0,landT:9,sf:.25,sr:.25,
    wf:0,wr:0,crank:0,pedal:0,steer:0,crouch:0,pop:0,brake:0,skid:0,rough:0,trick:0,trickId:'whip',look:0,bump:0,
    crash:0,crashT:0,mode:'demo'
  }
  let rag = 0, dc = 0
  function pose(r=rest,dt=1/60) {
    if (rag) return;
    dt = cl(dt, 0, .1);
    const n = dt > .02 ? Math.ceil(dt/.0167) : 1;
    dc = st.pc === undefined ? 0 : wrap((r.crank || 0)-st.pc)/n;
    st.pc = r.crank || 0;
    for (let i = 0;i < n;i++) drive(r, dt/n);
    solve(r, dt)
  }
  // inputs -> springs
  function drive(r,dt) {
    const z = Z0, air = r.air ? 1 : 0, v = r.v || 0;
    st.t += dt;
    if (!st.init) {
      st.init = 1;
      st.lt = r.landT ?? 9;
      for (const[k,x]of[['lean',r.lean],['v',v],['pit',r.pitch],['air',air]]) z[k].set(x || 0)
    }
    z.lean.to(cl(r.lean || 0, -1.1, 1.1), 15, dt);
    z.steer.to(r.steer || 0, 18, dt);
    z.crouch.to(r.crouch || 0, 16, dt);
    z.pop.to(r.pop || 0, 20, dt, .8);
    z.ped.to(air ? 0 : r.pedal || 0, 9, dt);
    z.brk.to(air ? 0 : r.brake || 0, 12, dt);
    z.rough.to(air ? 0 : r.rough || 0, 10, dt);
    z.pit.to(cl(r.pitch || 0, -1, .8), 10, dt);
    z.v.to(v, 6, dt);
    z.look.to(cl(wrap(r.look || 0), -1.6, 1.6), 7, dt)
    z.air.to(air*ss(.02, .22, r.airT || 0), 13, dt);
    const tg = air && r.vy < 0 ? (r.hgt || 0)/max(1, -r.vy) : 9;
    z.str.to(air ? ss(.42, .16, tg)*ss(.25, .6, r.airT || 0) : 0, 14, dt);
    z.lift.to(air ? min(.165*ss(.10, .40, r.airT || 0)*(1-ss(.40, .10, tg)*(r.vy < 0 ? 1 : 0)), .45*max(0, r.hgt || 0)) : 0, air ? 12 : 30, dt)
    const id = r.trickId, tk = (r.trick || 0)*(air ? r.vy < 0 ? ss(.16, .50, tg) : 1 : 0);          // back on the bike before the ground comes, however fast he falls
    if (z.whip.x < .06) {
      const l = r.lean || 0;
      if (abs(l) > .03) st.wd = l > 0 ? 1 : -1
    }
    for (const n of['whip','nohand','superman','table','cancan','flip']) {
      const g = n == 'flip' && r.tuck ? r.tuck*(1-tk*.6) : id == n || n == 'nohand' && ['barspin','cliff'].includes(id) || n == 'cancan' && id == 'nacnac' ? tk : 0;
      z[n].to(g, g < z[n].x-.02 ? (n == 'superman' ? 11 : 14) : n == 'superman' ? 8.5 : n == 'nohand' ? 9.5 : 12, dt)
    }
    // the bike hammers over the stones, the man does not: his hips follow a slow copy (lp) of the height of the frame, arms and legs take the rest. dy, dp = how far the drawn bike is off the smooth line of the ride
    const on = !air && r.y !== undefined && root.position.y && abs(root.position.y-r.y) < .45, q = root.quaternion;
    st.dy = on ? root.position.y-r.y : 0;
    st.dp = on ? cl(Math.asin(cl(2*(q.w*q.x-q.y*q.z), -1, 1))-(r.pitch || 0), -.4, .4) : 0;
    st.yf = st.dy-((r.sf-.25)*.17+(r.sr-.25)*.165)/2;
    z.lp.to(st.yf, 6.5, dt, .8);
    z.lc.to(st.dy-st.yf, 6.5, dt, .8);
    z.lq.to(st.dp, 6.5, dt, .8)
    if ((r.landT ?? 9) < st.lt-1e-4 && !air && (r.landV || 0) > .4) {
      const k = min(r.landV, 15);
      z.body.v += k*.36;
      z.fwd.v += k*2.2;
      z.pkP.v += k*.22;
      z.hem.v += k*.05;
      z.puf.v += k*.8
    }
    st.lt = r.landT ?? 9
    z.body.to(0, 8.6, dt, .52);
    z.fwd.to(0, 10, dt, .6);
    if (r.bump > .05) {z.side.v += (r.bump)*dt*3*sin(st.t*31)}
    z.side.to(0, 9, dt, .45)
    // cranks: turn with the drive, otherwise roll on to level, left foot in front
    if ((r.pedal || 0) > .05 && !air) {
      st.cr += max(0, dc);
      st.cv = dt ? max(0, dc/dt) : 0
    } else {
      let t = round((st.cr-PI)/(2*PI))*2*PI+PI;
      if (t < st.cr-.35) t += 2*PI;
      const e = st.cr-t, w = 8.5, a = (st.cv+w*e)*dt, k = exp(-w*dt);
      st.cv = cl((st.cv-w*a)*k, -7, 9);
      st.cr = t+(e+a)*k
    }
    st.fatigue += (((r.pedal || 0)*.8+.2*(r.rough || 0)+.15)-st.fatigue)*(1-exp(-dt*.35));
    st.ph += dt*(1.35+1.9*st.fatigue);
    const vy = air ? r.vy || 0 : 0, ay = dt ? (vy-st.vy)/dt : 0;
    st.vy = vy;
    z.hem.to(air ? cl(.055-vy*.008, .03, .125) : .028+.022*ss(6, 22, v), 11, dt, .5);
    z.puf.to(air ? cl(.35-vy*.11, 0, 1.3) : .10+.35*ss(6, 24, v), 9, dt, .45);
    z.pkP.to(-.02*air+(z.rough.x*.035*sin(st.t*47)), 17, dt, .32);
    z.pkR.to(-(z.lean.v || 0)*.035, 14, dt, .35)
  }
  function solve(r,dt) {
    const id = r.trickId, tk = r.air ? r.trick || 0 : 0;
    const z = Z0, t = st.t, ln = z.lean.x, al = abs(ln), cr = z.crouch.x, pop = z.pop.x, air = cl(z.air.x, 0, 1),
      ped = ss(.25, .8, z.ped.x)*(1-air), bk_ = z.brk.x, ro = z.rough.x, pit = -z.pit.x,
      wh = cl(z.whip.x, 0, 1.05)*(.965+.05*sin(t*2.6)+.02*sin(t*4.3)), nh = cl(z.nohand.x, 0, 1.05),
      su = cl(z.superman.x, 0, 1.05), fl = cl(z.flip.x, 0, 1.05), tb = cl(z.table.x, 0, 1.05), cc = cl(z.cancan.x, 0, 1.05), str = z.str.x, v = z.v.x, fast = ss(10, 22, v)*(1-ped)*(1-air),
      stp = ss(.20, .46, pit)*(1-air)*(1-ped), bb = bk_*(1-ped)*(1-air)
    // ---- bike inside root
    const ck = st.cr, sw = ped*cos(ck), rock = -ped*mix(.170, .070, ss(3, 12, v))*cos(ck);
    br.bars = r.bars;
    br.tail = r.tail;
    br.sf = r.sf;
    br.sr = r.sr;
    br.wf = r.wf;
    br.wr = r.wr;
    br.crank = ck;
    br.steer = z.steer.x*(1-wh)+wh*st.wd*.50;
    br.brake = bk_;
    bk.pose(br, dt)
    const wy = wh*st.wd*.68+tb*st.wd*.42, wr = wh*st.wd*.30+tb*st.wd*1.02;
    eul(qBk, -6*su+3*air*(1-str)*0, wr/RAD+rock/RAD, wy/RAD);
    oBk.copy(PIV).applyQuaternion(qBk).negate().add(PIV).multiplyScalar(Math.max(wh, tb));
    if (!wh && !tb) oBk.set(0, 0, 0);
    oBk.y += z.lift.x*(1+.25*fl)+.02*su;
    oBk.x -= wh*st.wd*.03;
    oBk.y -= .05*wh;
    oBk.x -= tb*st.wd*.12;
    oBk.y += tb*.10;
    mBk.compose(oBk, qBk, ONE);
    bk.root.matrix.copy(mBk);
    bk.root.matrixWorldNeedsUpdate = true
    // ---- hands and feet from the handles of the bike
    const c = cos(ck)          // -1 = left foot in front
    SD.forEach((s,i) => {
      const o = S[s], m = sg[s];
      m2.multiplyMatrices(mBk, bk.grips[i].matrix).decompose(v1, q1, v2);
      o.hq.copy(q1).multiply(onG[s].q);
      o.hand.copy(onG[s].o).applyQuaternion(q1).add(v1)
      if (nh > .001) {
        const k = ss(0, 1, nh);
        e1.set(m*.93, .34, -.12).normalize();
        e2.set(m*.1, .25, -1);
        fr(q2, e1, m2.identity() && e3.set(0, -.25, -1).multiplyScalar(-m));
        o.hq.slerp(q2, k)
      }
      // toes up when he pushes against the slope
      m2.multiplyMatrices(mBk, bk.pedals[i].matrix).decompose(v1, q1, v2);
      const fz = sg[s]*-c, down = sin(ck)*m, pt = (-7*(1-ped)+ped*(7+15*down)-(8*stp+11*bb)*(1-ped)+3*fz*(1-ped))*RAD;
      q2.copy(q1).multiply(ry(qa, -m*9*RAD)).multiply(rx(qb, -pt));
      v3.set(0, .1165, .112).applyQuaternion(q2);
      o.fq.copy(q2).multiply(rx(qb, -PI/2));
      o.foot.copy(v1).add(v3)
      if (id == 'heel') o.foot.lerp(v3.set(m*.055,1.22,-.55),tk);
      if (id == 'cliff') o.foot.lerp(v3.set(m*.18,.96,-.42),tk);
      if (r.tail) o.foot.lerp(v3.set(m*.44,.94,.27),min(1,abs(sin(r.tail*.5))*4));
      // can-can: one leg over the frame to the other side
      if (cc > .001 && m == (st.wd > 0 ? 1 : -1)) {
        const k = ss(0, 1, cc);
        v3.set(-m*.50, .98+.03*sin(t*2.6)+oBk.y, id == 'nacnac' ? .85 : -.06);
        o.foot.lerp(v3, k);
        o.foot.y += sin(PI*cl(k, 0, 1))*.30;
        eul(q2, -18, -m*30, 0).multiply(rx(qb, -PI/2));
        o.fq.slerp(q2, k)
      }
      if (su > .001) {
        const k = ss(0, 1, su);
        v3.set(m*.15, 1.20+.03*sin(t*2.3+i*2)+oBk.y, 1.50);
        o.foot.lerp(v3, k);
        o.foot.y += sin(PI*cl(k, 0, 1))*.16;
        o.foot.x += m*sin(PI*cl(k, 0, 1))*.05;
        eul(q2, 68, 0, -m*4).multiply(rx(qb, -PI/2));
        o.fq.slerp(q2, k)
      }
    })
    // ---- body
    const br_ = sin(st.ph*2), tr = ro*(1-air), j1 = sin(t*61)*.6+sin(t*83+1)*.4, j2 = sin(t*71+2)*.6+sin(t*97)*.4, bd = z.body.x,
      sq = .24*Math.tanh(bd/.24), dn = .150*cr+max(-.07, sq)+.020*tr+.04*air*(1-str)*(1-su)+.10*fl,
      up = .085*pop*(1-cr)+.075*str*(1-su)+.012*z.air.x
    // sag: height of the hips over a frame that jumps under them
    const KH = .88, sink = z.lc.x, sag = KH*(z.lp.x-st.yf)-(st.dy-st.yf)+sink, dq = KH*(st.dp-z.lq.x),
      sA = tr*(.6*sin(t*10.7)+.4*sin(t*7.1+1)), sB = tr*(.6*sin(t*8.9+2)+.4*sin(t*12.3)), fs = fast*(1-.7*stp);
    // the frame sinks into its springs, the rear wheel does not: stay clear of the tyre
    hip.set(-ln*.125+.045*sw+z.side.x*.02+.024*sA, 1.128-dn+up+ped*(.012+.009*cos(2*ck))-.045*al+.010*sB-.030*fs-.045*bb*(1-.5*stp), .385+.26*dn+.115*bb*(1-.45*stp)+.03*fs-.205*ped-.04*pop+.012*sB);
    const kS = stp*(1-.35*cr);
    hip.y = mix(hip.y, min(hip.y, .915-.25*dn+.4*up+.02*cl(1.2*(r.sr-.4), 0, 1)), kS);
    hip.z = mix(hip.z, .705+.075*bb, kS);
    {
      const e = .895+.02*kS-(hip.y-sink), w = ss(.42, .56, hip.z);
      hip.y += -sink+w*(e > .03 ? e : e < -.03 ? 0 : (e+.03)*(e+.03)/.12)
    }

    pel[0] = mix(34+58*dn-46*up-3*ped+z.fwd.x*.5+13*fs+5*bb, 55+20*dn, kS);
    pel[1] = -ln*21+sw*-5.5+1.5*sA;
    pel[2] = -ln*7-4*c*(1-ped)+4*sw;
    const cy = -ln*9-z.steer.x*16;
    sp[0][0] = 6+br_*.5+10*sq;
    sp[1][0] = 7+br_*.7+8*sq;
    sp[2][0] = 6-br_*.5+z.fwd.x*.4;
    for (let i = 0;i < 3;i++) {
      sp[i][1] = -ln*4.6+sw*1.3-.8*sA;
      sp[i][2] = cy/3+4*c*(1-ped)/3-3.4*sw
    }
    // back to where the slow copy of the bike is: turn about the point between the tyres, then up or down
    {
      const a = -dq, y = hip.y, h = hip.z;
      hip.y = y*cos(a)-h*sin(a);
      hip.z = y*sin(a)+h*cos(a);
      pel[0] += dq/RAD;
      hip.y += sag
    }
    // tricks
    if (wh > .001) {
      hip.x += wh*st.wd*.17;
      hip.z -= wh*.06;
      hip.y += .10*wh;
      pel[2] += wh*st.wd*24;
      pel[1] += wh*st.wd*10;
      for (let i = 0;i < 3;i++) {
        sp[i][2] -= wh*st.wd*7;
        sp[i][1] -= wh*st.wd*3
      }
    }
    if (tb > .001) {
      hip.x += tb*st.wd*.10;
      hip.y += .07*tb;
      pel[2] += tb*st.wd*20;
      for (let i = 0;i < 3;i++) sp[i][2] -= tb*st.wd*8
    }
    if (cc > .001) {
      hip.y += .10*cc;
      pel[1] += cc*st.wd*16;
      pel[2] -= cc*st.wd*8
    }
    if (nh > .001) {
      const k = ss(0, 1, nh);
      hip.y = mix(hip.y, .99+oBk.y, k);
      hip.z = mix(hip.z, .33, k);
      pel[0] = mix(pel[0], 14, k);
      for (let i = 0;i < 3;i++) sp[i][0] = mix(sp[i][0], [4,2,-1][i], k)
    }
    if (su > .001) {
      const k = ss(0, 1, su);
      hip.y = mix(hip.y, 1.20+oBk.y, k)+.03*sin(PI*cl(k, 0, 1));
      hip.z = mix(hip.z, .62, k);
      pel[0] = mix(pel[0], 82, k);
      for (let i = 0;i < 3;i++) sp[i][0] = mix(sp[i][0], [2,-2,-6][i], k)
    }
    // keep hands on the grips and feet on the pedals: move the hips until every limb can reach, softly
    const armX = .541, armN = .300, legX = .824, legN = .440, soft = (e,w) => e > w ? e : e < -w ? 0 : (e+w)*(e+w)/(4*w);
    m2.multiplyMatrices(mBk, bk.saddle.matrix);
    const sy = m2.elements[13], lo = sy+.140+.035*air, wS = (1-ss(.06, .22, abs(hip.x-m2.elements[12])))*(1-ss(.50, .62, hip.z));
    for (let it = 0;it < 5;it++) {
      spine();
      let ax = 0, ay = 0, az = 0;
      for (const s of SD) {
        const o = S[s];
        if (1-nh > .02) {
          e1.subVectors(o.hand, o.sh);
          let d = e1.length(), e = (soft(d-armX, .02)-soft(armN-d, .02))*(1-ss(.0, .8, nh));
          e1.multiplyScalar(e/d*.62);
          ax += e1.x;
          ay += e1.y;
          az += e1.z;
          sp[1][0] += cl(e*70, -5, 8)*(1-su)
        }
        e1.subVectors(o.foot, o.hp);
        let d = e1.length(), e = soft(d-(legX+.02*su), .02)-soft(legN-d, .03);
        e1.multiplyScalar(e/d*.75);
        ax += e1.x;
        ay += e1.y;
        az += e1.z
      }
      hip.x += ax;
      hip.y += ay;
      hip.z += az;
      const e = soft(lo-hip.y, .02)*wS;
      hip.y += e*.9;
      if (abs(ax)+abs(ay)+abs(az)+e < 2e-4) break
    }
    spine();
    if (nh > .001) {
      const k = ss(0, 1, nh), a = sin(PI*cl(k, 0, 1));
      for (const s of SD) {
        const o = S[s], m = sg[s];
        for (let i = 0;i < 2;i++) {
          v3.set(m*.93, .20+.05*sin(t*3.1+m)+.03*m*sin(t*1.9), .24+.03*sin(t*2.7+m)).normalize().multiplyScalar(.5545).add(o.sh);
          v3.y += .0;
          if (!i) o.h0 = (o.h0 || V()).copy(o.hand);
          o.hand.copy(o.h0).lerp(v3, k);
          o.hand.x += m*a*.05;
          o.hand.y += a*.06;
          shoulder(s)
        }
      }
    }
    // ---- head: looks into the corner and a little where the camera looks, holds the horizon
    const L = z.look.x, gaze = 8-pit*24-9*stp+2*fast-6*su+2.2*ped*cos(2*ck)+dq/RAD, hy = cl(-ln*26-z.steer.x*22-L/RAD*.38, -62, 62), hr = -ln*(43+2*(1-air))+rock*-20;
    eul(q4, gaze+10*fl+tr*.8*j1+z.fwd.x*.35, hr, hy);
    q3.copy(Wq.chest).invert().multiply(q4);
    if (q3.w < 0) q3.set(-q3.x, -q3.y, -q3.z, -q3.w);
    let a = 2*acos(cl(q3.w, -1, 1))/RAD;
    const lim = 62+14*stp;
    if (a > lim*.7) {
      const e = (a-lim*.7)/(lim*.6), b = lim*.7+lim*.3*Math.tanh(e*2);
      q3.slerp(q2.identity(), 1-b/a)
    }
    q1.identity().slerp(q3, .48)
    O[4].copy(dJ.neck).applyQuaternion(Wq.chest).add(O[3]);
    Wq.neck.copy(Wq.chest).multiply(q1);
    O[5].copy(dJ.head).applyQuaternion(Wq.neck).add(O[4]);
    Wq.head.copy(Wq.chest).multiply(q3);
    for (let i = 0;i < 6;i++) F[i].copy(Wq[CH[i]]).multiply(R0[CH[i]])
    // ---- which way elbows and knees point
    for (const s of SD) {
      const o = S[s], m = sg[s], ins = cl(ln*m, 0, 1), ou = cl(-ln*m, 0, 1);
      o.ep.set(m*(.86+.25*cr-.50*fs-.2*stp)+tr*.12*sin(t*(m > 0 ? 11.3 : 9.7)+m), .30+.12*cr-.95*ou-.25*ins-.38*fs-.1*stp-(wh*st.wd*m < 0 ? .85*wh : 0), .15);
      if (nh > .001) {
        const k = ss(.05, .85, nh);
        v3.set(m*.05, .35, 1);
        o.ep.lerp(v3, k)
      }
      const k = (s == 'L' ? c : -c);
      o.kp.set(m*(.33+.85*ins*(1-ped)+.16*cr+.10*sq*4+.10*ped+.10*z.air.x-.10*fs)+tr*.10*sin(t*(m > 0 ? 9.1 : 10.4)+2*m), .18, -1);
      if (wh > .001) o.kp.x += wh*(st.wd*.42+m*.42);
      if (tb > .001) o.kp.x += tb*(st.wd*.35+m*.35);
      if (cc > .001 && m == (st.wd > 0 ? 1 : -1)) {
        v3.set(-m*.25, .85, -.75);
        o.kp.lerp(v3, ss(.1, .9, cc))
      }
      if (nh > .001) o.kp.x -= m*nh*.16;
      if (su > .001) {
        v3.set(m*.35, -.9, -.35);
        o.kp.lerp(v3, ss(.1, .9, su))
      }
    }
    limbs()
    // ---- fingers: fist, one finger on the lever; opens for no-hands
    for (const s of SD) {
      const m = s, o = ss(.0, .45, nh);
      child('index1'+m, 'hand'+m, fg['index1'+m], -.14*bk_*(1-o)+o*.35);
      child('index2'+m, 'index1'+m, fg['index2'+m], -.30*bk_*(1-o)+o*.10);
      child('fing1'+m, 'hand'+m, fg['fing1'+m], o*.95);
      child('fing2'+m, 'fing1'+m, fg['fing2'+m], o*1.15);
      child('thumb'+m, 'hand'+m, fg['thumb'+m], o*.35)
    }
    // fold shapes
    const kf = o => cl((112-o.ka)/(o.ka > 112 ? 25 : 30), -1.1, 1.2), ef = o => cl((129-o.ea)/(o.ea > 129 ? 27 : 52), -1.1, 1.2),
      tt = cl((pel[0]-34)/(pel[0] > 34 ? 16 : 11), -1.1, 1.25)*(1-su), kL = kf(S.L)*(1-su*.4), kR = kf(S.R)*(1-su*.4);
    fx.fill(tt);
    fx[ix.hips] = (tt+(kL+kR)*.5)*.5;
    for (const s of SD) {
      const e = ef(S[s]), k = s == 'L' ? kL : kR;
      fx[ix['clavicle'+s]] = (tt+e)*.5;
      for (const b of['upperArm','upperArmTwist','foreArm','foreArmTwist','hand']) fx[ix[b+s]] = e;
      for (const b of['thigh','thighTwist','shin','foot']) fx[ix[b+s]] = k
    }
    // ---- loose things: hem, pack, hanging straps
    waist();
    const hm = cl(z.hem.x, .02, .15), wn = ss(4, 18, v);
    HEM.forEach((b,k) => {
      const a = k*PI/4, i = ix[b];
      child(b, 'hips', rHem);
      const th = (.5*(hug[k]+.5*(hug[(k+1)%8]+hug[(k+7)%8]))+hm-.02+wn*(.010*sin(t*(8.3+k*.9)+k*2.1)+.007*sin(t*(14.1+k*1.3)+k*k)))/2, q = sin(th);
      qa.set(-cos(a)*q, 0, sin(a)*q, cos(th));
      F[i].copy(Wq.hips).multiply(qa).multiply(R0.hips)
    })
    child('pack', 'chest', rPack);
    {
      const i = ix.pack;
      qb.copy(Wq.chest);
      rx(qa, -cl(z.pkP.x, -.10, .10));
      qb.multiply(qa);
      qa.set(0, 0, sin(cl(z.pkR.x, -.08, .08)/2), 1);
      qa.normalize();
      F[i].copy(qb.multiply(qa)).multiply(R0.chest)
    }
    // straps: pendulums in the wind
    const wind = v*v*.018, g = air ? 2.2 : 9.8;
    for (const[s,A,B,l]of[['L','tL1','tL2',.15],['R','tR1','tR2',.15],['P','tP1','tP2',.085]]) {
      const w = sqrt(9.8/l), a = ix['strap'+s], f = wind*(s == 'P' ? .55 : .8),
        z1 = Z0[A].to(atan2(f+z.brk.x*-1.5*0, g+2)+.10*sin(t*13+l*40)*ss(3, 15, v), w, dt, .22),
        x1 = Z0[B].to(.06*sin(t*7.7+l*9)*ss(2, 12, v)-z.lean.v*.03, w, dt, .22)
      if (s == 'P') {
        child('strapP', 'pack', rTail);
        h1.set(0, -1, .25+z1*.4).applyQuaternion(Wq.chest);
        e1.set(x1, -cos(z1), sin(z1));
        e1.lerp(h1, .55).normalize();
        fr(F[a], e1.negate(), X)
      }
      else {
        const q = E.attach['strap'+s], f1 = max(0, tt), f2 = max(0, -tt);
        v4.set(0, 0, 0);
        for (let i = 0;i < 4;i++) {
          const j = q.j[i];
          v5.set(q.p[0]+q.d1[0]*f1+q.d2[0]*f2, q.p[1]+q.d1[1]*f1+q.d2[1]*f2, q.p[2]+q.d1[2]*f1+q.d2[2]*f2).sub(bO[j]).applyQuaternion(qa.copy(bQ[j]).invert()).applyQuaternion(F[j]).add(O[j]);
          v4.addScaledVector(v5, q.w[i])
        }
        O[a].copy(v4);
        e1.set(x1-z.lean.x*.0, -cos(z1), sin(z1)).normalize();
        fr(F[a], e1.negate(), X)
      }
    }
    U.uFl.value.set(ss(2, 24, v)*(1+.5*air)+.04, cl(z.puf.x, 0, 1.5), 0, 0);
    U.uFt.value = t%600;
    push()
  }
  // ---------------------------------------------------------------- physics doll: bodies from the current pose, and back
  const DOLL = [
      ['pelvis','hips',-1,.115,.055,13],['belly','spine2',0,.110,.05,12],['chest','chest',1,.125,.075,17],
      ['helmet','head',2,.135,.0,5.5],
      ...['L','R'].flatMap((s,k) => [['upperArm'+s,'upperArm'+s,2,.050,LA/2-.035,2.4],['foreArm'+s,'foreArm'+s,4+k*3,.042,LF/2-.015,1.5],['hand'+s,'hand'+s,5+k*3,.045,.028,.6]]),
      ...['L','R'].flatMap((s,k) => [['thigh'+s,'thigh'+s,0,.075,LT/2-.055,8],['shin'+s,'shin'+s,10+k*3,.055,LS/2-.045,3.8],['foot'+s,'foot'+s,11+k*3,.048,.075,1.2]])
    ],
    doll = [], qW = Qn(), mR = M4(), mI = M4()
  const off = {hips:V(0, -.02, 0),spine2:V(0, .05, 0),chest:V(0, .10, .0),head:HCo()};
  function HCo() {return V(...E.HC).sub(J.head)}
  function ragdollInfo() {
    root.updateMatrixWorld(true);
    mR.copy(root.matrixWorld);
    qW.setFromRotationMatrix(m1.extractRotation(mR));
    doll.length = 0;
    const bodies = DOLL.map(([name,b,parent,rr,hl,mass],n) => {
      const i = ix[b], q = F[i].clone(), c = V(), limb = /Arm|thigh|shin/.test(b);
      if (limb) {
        const len = /upper/.test(b) ? LA : /fore/.test(b) ? LF : /thigh/.test(b) ? LT : LS;
        c.set(0, len/2, 0)
      } else if (/hand/.test(b)) c.set(0, .055, 0);
      else if (/foot/.test(b)) c.set(0, .055, -.055);
      else if (off[b]) c.copy(off[b]).applyQuaternion(Qn().copy(R0[b]).invert());
      // trunk capsules lie across
      const p = c.clone().applyQuaternion(q).add(O[i]);
      const wide = /pelvis|belly|chest/.test(name), qs = q.clone();
      if (wide) qs.multiply(Qn().setFromAxisAngle(Z, PI/2));
      doll.push({b:i,name,p:p.clone(),q:qs.clone(),mi:M4().compose(p, qs, ONE).invert()});
      const o = {name,bone:b,parent,r:rr,hl,mass,pos:p.clone().applyMatrix4(mR),quat:qW.clone().multiply(qs),joint:O[i].clone().applyMatrix4(mR)}
      // 0 = as he is now; straight .. fully bent
      const dir = (v,q0=q) => v.clone().applyQuaternion(q0).applyQuaternion(qW).normalize(), yb = V(0, 1, 0);
      if (/foreArm|shin/.test(b)) {
        const s = b.slice(-1), cur = (/Arm/.test(b) ? S[s].ea : S[s].ka)*RAD, ax = dir(X, F[i]);
        const fold = PI-cur;
        o.hinge = {axis:ax,normal:dir(yb, F[i]),lo:-fold+.05,hi:max(.05, 2.45-fold)}
      }
      else if (parent >= 0) {
        const a = dir(yb), nn = dir(X);
        o.c1 = a.clone();
        o.c2 = a;
        o.n = nn;
        const cfg = name == 'helmet' ? [[.65,.75],.8] : /upper/.test(name) ? [[1.25,1.05],.9] : /thigh/.test(name) ? [[.95,.60],.45] : /hand/.test(name) ? [[.75,.45],.4] : /foot/.test(name) ? [[.55,.35],.25] : [[.35,.30],.3];
        o.cone = cfg[0];
        o.twist = cfg[1];
        if (/upperArm/.test(name)) {
          o.c1 = dir(V(sg[name.slice(-1)]*.75, -.35, -.45).normalize(), Wq.chest);
          const d = acos(cl(o.c1.dot(o.c2), -1, 1));
          if (d > 1.2) o.c1.lerp(o.c2, 1-1.1/d).normalize()
        } else if (/thigh/.test(name)) {
          o.c1 = dir(V(sg[name.slice(-1)]*.12, -.75, -.60).normalize(), Wq.hips);
          const d = acos(cl(o.c1.dot(o.c2), -1, 1));
          if (d > .85) o.c1.lerp(o.c2, 1-.8/d).normalize()
        }
      }
      o.fric = /pelvis|belly|chest|helmet/.test(name) ? 14 : /foot|hand/.test(name) ? 2 : 6;
      return o
    });
    return{bodies,ignore:[[2,0],[3,1],[4,1],[7,1],[10,13],[4,3],[7,3]],bike:bk.root}
  }
  const wO = V(), wQ = Qn()
  // M: world matrix of every body of ragdollInfo(), in the same order; bikeM: world matrix of the bike
  function applyRagdoll(M,bikeM) {
    if (!M || !doll.length) return;
    rag = 1;
    mI.copy(root.matrixWorld).invert();
    const get = n => {
      const d = doll[n];
      m1.multiplyMatrices(mI, M[n]).decompose(d.p, d.q, v1);
      return d
    }, K_ = M.length;
    for (let n = 0;n < K_;n++) get(n)
    // joints of the drawing skeleton: directions from the bodies, lengths from the man, so nothing stretches
    const lq = (n,b) => {
      const d = doll[n];
      wQ.copy(d.q);
      if (n < 3) wQ.multiply(qb.setFromAxisAngle(Z, -PI/2));
      return wQ
    };
    O[0].copy(off.hips).negate().applyQuaternion(qa.copy(lq(0)).multiply(qb.copy(R0.hips).invert())).add(doll[0].p);
    F[0].copy(lq(0));
    Wq.hips.copy(F[0]).multiply(qb.copy(R0.hips).invert());
    Wq.chest.copy(lq(2)).multiply(qb.copy(R0.chest).invert());
    Wq.spine2.copy(lq(1)).multiply(qb.copy(R0.spine2).invert());
    Wq.spine1.copy(Wq.hips).slerp(Wq.spine2, .5);
    Wq.head.copy(doll[3].q).multiply(qb.copy(R0.head).invert());
    Wq.neck.copy(Wq.chest).slerp(Wq.head, .5);
    for (let i = 1;i < 6;i++) {
      O[i].copy(dJ[CH[i]]).applyQuaternion(Wq[CH[i-1]]).add(O[i-1]);
      F[i].copy(Wq[CH[i]]).multiply(R0[CH[i]])
    }
    SD.forEach((s,k) => {
      const o = S[s], a = 4+k*3, l = 10+k*3;
      const yy = (n,L,out,from) => out.set(0, 1, 0).applyQuaternion(doll[n].q).multiplyScalar(L).add(from);
      o.hand.copy(doll[a+2].p);
      shoulder(s);
      yy(a, LA, o.el, o.sh);
      yy(a+1, LF, o.hand, o.el);
      o.hq.copy(doll[a+2].q);
      o.hp.copy(o.th).applyQuaternion(Wq.hips).add(O[0]);
      yy(l, LT, o.kn, o.hp);
      yy(l+1, LS, o.foot, o.kn);
      o.fq.copy(doll[l+2].q);
      o.ep.set(0, 0, 1).applyQuaternion(doll[a].q);
      o.kp.copy(o.kn).sub(o.hp).lerp(v6.copy(o.kn).sub(o.foot), .5);
      o.ep.copy(o.el).sub(o.sh).lerp(v6.copy(o.el).sub(o.hand), .5);
      if (o.kp.lengthSq() < 1e-5) o.kp.set(0, 0, -1);
      if (o.ep.lengthSq() < 1e-5) o.ep.set(sg[s], 0, .3)
    })
    limbs();
    for (const s of SD) {
      for (const[a,b]of[['index1','hand'],['fing1','hand'],['thumb','hand']]) child(a+s, b+s, fg[a+s], .35);
      child('index2'+s, 'index1'+s, fg['index2'+s], .4);
      child('fing2'+s, 'fing1'+s, fg['fing2'+s], .6)
    }
    for (const b of HEM) {
      child(b, 'hips', rHem);
      F[ix[b]].copy(F[0])
    }
    waist();
    HEM.forEach((b,k) => {
      const a = k*PI/4, q = sin(hug[k]/2);
      qa.set(-cos(a)*q, 0, sin(a)*q, cos(hug[k]/2));
      F[ix[b]].copy(Wq.hips).multiply(qa).multiply(R0.hips)
    });
    child('pack', 'chest', rPack);
    child('strapP', 'pack', rTail);
    for (const s of SD) {
      const i = ix['strap'+s];
      O[i].copy(bO[i]).sub(bO[3]).applyQuaternion(qa.copy(bQ[3]).invert()).applyQuaternion(F[3]).add(O[3]);
      h1.set(0, 1, 0).applyQuaternion(qa.setFromRotationMatrix(m1.extractRotation(mI)));
      fr(F[i], h1, X)
    }
    fx.fill(.2);
    for (const s of SD) {
      const e = cl((129-S[s].ea)/45, -1, 1.1), k = cl((112-S[s].ka)/28, -1, 1.1);
      for (const b of['upperArm','upperArmTwist','foreArm','foreArmTwist','hand']) fx[ix[b+s]] = e;
      for (const b of['thigh','thighTwist','shin','foot']) fx[ix[b+s]] = k
    }
    U.uFl.value.set(.35, .15, 0, 0);
    if (bikeM) {
      bk.root.matrix.multiplyMatrices(mI, bikeM);
      bk.root.matrixWorldNeedsUpdate = true
    }
    push()
  }
  function endRagdoll() {
    rag = 0;
    st.init = 0;
    for (const k in Z0) Z0[k].set(0);
    st.pc = undefined;
    st.cr = PI;
    st.cv = 0
  }
  // ---------------------------------------------------------------- sample states for the viewer and the tests
  const demo = (name,t) => {
    const r = {...rest,v:12,wf:t*12/.37,wr:t*12/.37};
    const q = DEMO[name];
    if (q) q(r, t);
    return r
  }
  const PM = {air:'jump',corner:'cornerR',whip:'whipR'}, qp = Q?.get?.('pose');
  let dm = PM[qp] || (DEMO[qp] ? qp : 'coast'), dt0 = 0;
  const api = {
    resetMotion(){fresh = 1},
    root,mesh,bones,bike:bk,pose,ragdollInfo,applyRagdoll,endRagdoll,demo,moving:[...mv,bk.root],parts,S,O,F,ix,
    state:Z0,st,info:{triangles:G.index.count/3,bones:NB},setDemo(n) {
      dm = n;
      dt0 = 0
    },
    update(t,dt,s) {
      if (s && !s.r) {
        if (!root.position.lengthSq() && !s.at0) {
          if (Q?.get?.('s') && K?.at) {
            const sv = +Q.get('s'), q = K.at(sv, 0);
            root.position.set(q.x, K.axisY(sv), q.z);
            root.rotation.set(Math.atan(K.slope(sv)), -q.h, 0, 'YXZ')
          } else root.position.set(0, 400, 0);
          if (Pipe?.mov && !Pipe.mov.includes(root)) Pipe.mov.push(root, ...api.moving)
        }
        dt0 += dt;
        pose(demo(dm, dt0), dt)
      }
    }
  }
  pose(rest, 0);
  return api
}
const jmp = (r,t,T0=1.2,vy=5,id,tk) => {
  const u = t%2.6, f = .35;
  if (u < f) {
    r.crouch = ss(0, f*.8, u);
    r.landT = 9;
    return
  }
  const a = u-f;
  if (a < T0) {
    r.air = 1;
    r.airT = a;
    r.vy = vy-9.81*a;
    r.hgt = max(0, vy*a-4.905*a*a+(vy*T0-4.905*T0*T0 < 0 ? -(vy*T0-4.905*T0*T0)*(a/T0) : 0));
    r.pop = exp(-4.2*a);
    r.pitch = atan2(r.vy, 12)*.6;
    r.sf = r.sr = 0;
    if (id) {
      r.trickId = id;
      const e = T0-.55;
      r.trick = a < .12 ? 0 : a < e ? 1-exp(-7*(a-.12)) : (1-exp(-7*(e-.12)))*exp(-10*(a-e))
    }
  } else {
    r.landT = a-T0;
    r.landV = 6.5;
    const k = a-T0;
    r.sf = r.sr = .25+1.1*exp(-7*k)*sin(13*k)
  }
}
export const DEMO = {
  coast(r) {},idle(r) {
    r.v = 0;
    r.wf = r.wr = 0
  },pedal(r,t) {
    r.v = 7;
    r.pedal = ss(0, .5, t);
    r.crank = 9*t
  },fast(r) {r.v = 24},
  stairs(r,t) {
    r.v = 10;
    r.pitch = -.42;
    r.rough = 1;
    r.sf = .35+.22*sin(t*42);
    r.sr = .33+.22*sin(t*42-1.7)
  },
  steep(r,t) {
    r.v = 6;
    r.pitch = -.75;
    r.rough = 1;
    r.brake = .6;
    r.sf = .45+.12*sin(t*30);
    r.sr = .2+.12*sin(t*30-1.7)
  },
  brake(r) {
    r.v = 8;
    r.brake = 1;
    r.sf = .5;
    r.sr = .12
  },cornerR(r,t) {
    r.lean = .8*ss(0, .5, t);
    r.steer = .12*ss(0, .5, t)
  },
  cornerL(r,t) {
    r.lean = -.8*ss(0, .5, t);
    r.steer = -.12*ss(0, .5, t)
  },
  slalom(r,t) {
    r.lean = .75*sin(t*2.6);
    r.steer = .13*sin(t*2.6)
  },crouch(r) {r.crouch = 1},
  jump(r,t) {jmp(r, t)},whipR(r,t) {
    jmp(r, t, 1.5, 7, 'whip');
    r.lean = .25*r.air
  },
  whipL(r,t) {
    jmp(r, t, 1.5, 7, 'whip');
    r.lean = -.25*r.air
  },nohand(r,t) {jmp(r, t, 1.7, 8, 'nohand')},
  superman(r,t) {jmp(r, t, 1.8, 8.5, 'superman')},flip(r,t) {jmp(r, t, 1.6, 8, 'flip')},
  land(r,t) {
    const k = t%1.6;
    r.landT = k;
    r.landV = k < 1.5 ? 9 : 0;
    r.sf = r.sr = cl(.25+1.5*exp(-7*k)*sin(13*k), 0, 1)
  },
  look(r,t) {r.look = 1.2*sin(t*1.6)}
}
