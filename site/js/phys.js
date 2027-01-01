// Jolt Physics world: the stones around the rider as solid triangles, and everything that can tumble over them
import * as K from './track.js'
const mix = (a,b,k) => a+(b-a)*k, cl = (x,a,b) => Math.min(b, Math.max(a, x))
export const L = {STATIC:0,BODY:1,LOOSE:2,PUSH:3}
export async function loadJolt(url) {
  const m = await import('../vendor/jolt/jolt-physics.wasm.js');
  return m.default(url ? {locateFile:() => url} : {})
}
const CH = 20
export class World{
  constructor(J) {
    this.J = J;
    const s = new J.JoltSettings;
    const pf = new J.ObjectLayerPairFilterTable(4);
    pf.EnableCollision(0, 1);
    pf.EnableCollision(0, 2);
    pf.EnableCollision(1, 1);
    pf.EnableCollision(1, 2);
    pf.EnableCollision(2, 2);
    pf.EnableCollision(2, 3);
    const b0 = new J.BroadPhaseLayer(0), b1 = new J.BroadPhaseLayer(1), bi = new J.BroadPhaseLayerInterfaceTable(4,2);
    bi.MapObjectToBroadPhaseLayer(0, b0);
    for (const l of[1,2,3]) bi.MapObjectToBroadPhaseLayer(l, b1)
    s.mObjectLayerPairFilter = pf;
    s.mBroadPhaseLayerInterface = bi;
    s.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(bi,2,pf,4);
    s.mMaxBodies = 1024;
    s.mMaxBodyPairs = 4096;
    s.mMaxContactConstraints = 2048;
    this.jolt = new J.JoltInterface(s);
    J.destroy(s);
    this.sys = this.jolt.GetPhysicsSystem();
    this.bi = this.sys.GetBodyInterface();
    this.chunks = new Map;
    this.v = new J.Vec3(0,0,0);
    this.w = new J.Vec3(0,0,0);
    this.p = new J.RVec3(0,0,0);
    this.q = new J.Quat(0,0,0,1);
    this.gf = []
    this.sys.SetGravity(this.vec(0, -9.81, 0))
  }
  vec(x,y,z,o=this.v) {
    o.Set(x, y, z);
    return o
  }
  // ---- solid ground of one 20 m piece; a generator, so that it is made a little at a time while the ride goes on
  *tris(i) {
    const T = [], Q = (a,b,c,d) => T.push(a, b, c, a, c, d), a = i*CH, b = Math.min(K.LEN-.05, a+CH);
    const pr = [];
    let s = a
    while (s < b) {
      const y = K.deckY(s+.01);
      let e = s;
      while (e < b && e-s < 1 && Math.abs(K.deckY(e+.01)-y) < .02 && !(y < -900 && e-s > .4)) e += .05;
      e = Math.min(b, Math.max(e, s+.05));
      pr.push([s,e,y,K.deckY(e-.01)]);
      s = e;
      yield
    }
    const P = (s,t,y) => {
      const p = K.at(s, t);
      return[p.x,y,p.z]
    }
    let prev = null;
    for (const[s,e,y,z]of pr) {
      if (y < -900) {
        prev = null;
        continue
      }
      const h0 = K.half(s, -1), h1 = K.half(s, 1), g0 = K.half(e, -1), g1 = K.half(e, 1);
      const A = P(s, -h0-.6, y), B = P(s, h1+.6, y), C = P(e, g1+.6, z), D = P(e, -g0-.6, z);
      Q(A, B, C, D);
      if (prev && Math.abs(prev-y) > .01) Q(P(s, -h0-.6, prev), P(s, h1+.6, prev), B, A);
      else if (!prev) Q(P(s, -h0-.6, y-8), P(s, h1+.6, y-8), B, A);
      prev = z;
      yield
    }
    for (const sd of[-1,1])
      for (let s = a;s < b;s += 1) {
        yield;
        const e = Math.min(b, s+1), h = K.half(s, sd), g = K.half(e, sd), p = K.parapet(s+.3, sd), y = K.axisY(s), z = K.axisY(e);
        if (K.deckY(s) < -900 || K.deckY(e) < -900) continue;
        const top = y+p, to2 = z+p;
        if (p > .12) {
          Q(P(s, sd*h, y-.3), P(e, sd*g, z-.3), P(e, sd*g, to2), P(s, sd*h, top));
          Q(P(s, sd*h, top), P(e, sd*g, to2), P(e, sd*(g+.55), to2), P(s, sd*(h+.55), top))
        }
        Q(P(s, sd*(h+.6), top), P(e, sd*(g+.6), to2), P(e, sd*(g+1.1), z-9), P(s, sd*(h+1.1), y-9))
      }
    const O = [3.2,5,7.5,11,16,23,32];
    for (const sd of[-1,1])
      for (let s = a;s < b;s += 2.5)
        for (let k = 0;k < O.length-1;k++) {
          yield;
          const e = Math.min(b, s+2.5), f = (s,o) => {
            const p = K.at(s, sd*o);
            return[p.x,K.terrain(p.x, p.z),p.z]
          };
          const q = [f(s, O[k]),f(e, O[k]),f(e, O[k+1]),f(s, O[k+1])];
          if (q.every(v => v[1] > -900)) Q(...q)
        }
    for (const q of this.course?.ramps || K.RAMPS)
      if (q.s >= a && q.s < b) {
        const f = (f,l) => [q.x+Math.sin(q.h)*f+Math.cos(q.h)*l,q.y0+q.g*f+K.rampUp(q, Math.min(1, f/q.l)),q.z-Math.cos(q.h)*f+Math.sin(q.h)*l], w = q.w/2;
        for (let u = 0;u < q.l-.01;u += .7) {
          const v = Math.min(q.l, u+.7);
          Q(f(u, -w), f(u, w), f(v, w), f(v, -w))
        }
      }
    // tower fronts beside the door, and the ground right under the wall, so nobody falls through between masonry and slope
    for (const w of K.TOWERS)
      if (w.s0 >= a && w.s0 < b)
        for (const sd of[-1,1]) {
          const y = K.axisY(w.s0), A = P(w.s0, sd*w.half, y-.5), B = P(w.s0, sd*5, y-.5), C = P(w.s0, sd*5, y+8), D = P(w.s0, sd*w.half, y+8);
          Q(A, B, C, D);
          Q(D, C, B, A)
        }
    {
      const g0 = (s,t) => {
        const p = K.at(s, t);
        return[p.x,K.terrain(p.x, p.z),p.z]
      };
      for (let s = a;s < b;s += 1.25) {
        yield;
        const gap = K.GAPS.some(g => s+1.25 > g.a && s < g.b);
        for (const t of gap ? [-3.2,-1.6,0,1.6] : [-3.2,1.6]) {
          const e = Math.min(b, s+1.25), A = g0(s, t), B = g0(e, t), C = g0(e, t+1.6), D = g0(s, t+1.6);
          if ([A,B,C,D].some(v => v[1] < -900)) continue;
          Q(A, B, C, D);
          Q(D, C, B, A)
        }
      }
    }
    return T
  }
  *chunk(i) {
    const J = this.J, T = yield*this.tris(i), n = T.length/3, l = new J.TriangleList;
    const ids = [];
    let ss;
    try {
      l.resize(n);
      for (let k = 0;k < n;k++) {
        if (k%48 == 47) yield;
        const t = l.at(k);
        for (let j = 0;j < 3;j++) {
          const v = t.get_mV(j), q = T[k*3+j];
          v.x = q[0];
          v.y = q[1];
          v.z = q[2]
        }
      }
      yield
      ss = new J.MeshShapeSettings(l);
      const r = ss.Create();
      if (r.IsValid()) ids.push(this.stat(r.Get(), 0, 0, 0));
    } finally {
      if (ss) J.destroy(ss);
      J.destroy(l)
    }
    const a = i*CH;
    for (const q of this.course?.obst || K.OBST)
      if (q.s >= a && q.s < a+CH && q.kind != 'baskets' && q.kind != 'pots') {
        const h = q.h/2;
        ids.push(this.stat(q.kind == 'rubble' ? new J.SphereShape(q.r*1.05) : new J.CylinderShape(h,q.r,.02), q.x, q.y+(q.kind == 'rubble' ? -.12 : h), q.z))
      }
    for (const q of K.BRIDGES)
      if (Math.floor(K.locate(q.x0, q.z0).s/CH) == i) {
        const dx = q.x1-q.x0, dy = q.y1-q.y0, dz = q.z1-q.z0, d = Math.hypot(dx, dy, dz), h = Math.atan2(-dx, -dz), e = Math.asin(dy/d);
        const c = Math.cos(h/2), s = Math.sin(h/2), C = Math.cos(e/2), S = Math.sin(e/2);
        ids.push(this.stat(new J.BoxShape(new J.Vec3(q.w/2,.05,d/2),.01), (q.x0+q.x1)/2, (q.y0+q.y1)/2-.05, (q.z0+q.z1)/2, [c*S,s*C,-s*S,c*C]))
      }
    return ids
  }
  stat(shape,x,y,z,q=[0,0,0,1]) {
    const J = this.J, s = new J.BodyCreationSettings(shape,this.vec(x, y, z, this.p),this.quat(q),J.EMotionType_Static,L.STATIC);
    s.mFriction = .75;
    s.mRestitution = .08;
    s.mEnhancedInternalEdgeRemoval = true;
    const b = this.bi.CreateBody(s);
    J.destroy(s);
    this.bi.AddBody(b.GetID(), J.EActivation_DontActivate);
    return b
  }
  quat(q) {
    this.q.Set(q[0], q[1], q[2], q[3]);
    return this.q
  }
  // other ramps and barrels: the pieces are laid again
  setCourse(ramps,obst) {
    this.course = {ramps,obst};
    this.job?.return();  // release a partially built native collision mesh
    this.job = null;
    for (const ids of this.chunks.values())
      for (const b of ids) {
        this.bi.RemoveBody(b.GetID());
        this.bi.DestroyBody(b.GetID())
      }
    this.chunks.clear()
  }
  // keeps solid pieces around s: about a millisecond of work per call, or everything at once with `all`
  ensure(s,all) {
    const c = Math.floor(s/CH), N = Math.ceil(K.LEN/CH);
    for (const[i,ids]of this.chunks)
      if (i < c-2 || i > c+5) {
        for (const b of ids) {
          this.bi.RemoveBody(b.GetID());
          this.bi.DestroyBody(b.GetID())
        }
        this.chunks.delete(i)
      }
    for (const t = performance.now();;) {
      if (!this.job) {
        const d = [0,1,2,-1,3].find(d => c+d >= 0 && c+d < N && !this.chunks.has(c+d));
        if (d === undefined) return 0;
        this.at = c+d;
        this.job = this.chunk(c+d)
      }
      let r;
      do r = this.job.next();while(!r.done && (all || performance.now()-t < 1));
      if (!r.done) return 1;
      this.chunks.set(this.at, r.value);
      this.job = null;
      if (!all) return 1
    }
  }
  // ---- things. o:{shape,p:[x,y,z],q:[x,y,z,w],v,w,mass,fr,re,layer,group:[filter,id,sub],fast,ld,ad}
  add(o) {
    const J = this.J,
      s = new J.BodyCreationSettings(o.shape,this.vec(...o.p, this.p),this.quat(o.q || [0,0,0,1]),o.kin ? J.EMotionType_Kinematic : J.EMotionType_Dynamic,o.layer ?? L.BODY);
    if (o.mass) {
      s.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia;
      s.mMassPropertiesOverride.mMass = o.mass
    }
    s.mFriction = o.fr ?? .6;
    s.mRestitution = o.re ?? .12;
    s.mLinearDamping = o.ld ?? .05;
    s.mAngularDamping = o.ad ?? .25;
    if (o.fast) s.mMotionQuality = J.EMotionQuality_LinearCast;
    if (o.group) {
      const g = new J.CollisionGroup(o.group[0],o.group[1],o.group[2]);
      s.mCollisionGroup = g;
      J.destroy(g)
    }
    const b = this.bi.CreateBody(s);
    J.destroy(s);
    this.bi.AddBody(b.GetID(), J.EActivation_Activate);
    if (o.v) b.SetLinearVelocity(this.vec(...o.v));
    if (o.w) b.SetAngularVelocity(this.vec(...o.w));
    return b
  }
  del(b) {
    this.bi.RemoveBody(b.GetID());
    this.bi.DestroyBody(b.GetID())
  }
  capsule(r,h) {return new this.J.CapsuleShape(Math.max(.005, h),r)}
  sphere(r) {return new this.J.SphereShape(r)}
  cyl(h,r) {return new this.J.CylinderShape(h,r,Math.min(.02, h*.4))}
  box(x,y,z) {
    const J = this.J, v = new J.Vec3(x,y,z), b = new J.BoxShape(v,Math.min(.01, x*.4, y*.4, z*.4));
    J.destroy(v);
    return b
  }
  // parts:[{shape settings kind, p, q}] -> one rigid body
  compound(parts) {
    const J = this.J, s = new J.StaticCompoundShapeSettings;
    for (const a of parts) {
      const v = new J.Vec3(...a.p), q = new J.Quat(...(a.q || [0,0,0,1]));
      s.AddShapeShape(v, q, a.shape, 0);
      J.destroy(v);
      J.destroy(q)
    }
    const r = s.Create().Get();
    return r
  }
  filter(n,pairs) {
    const f = new this.J.GroupFilterTable(n);
    for (const[a,b]of pairs) f.DisableCollision(a, b);
    return f
  }
  // joints in world space at the moment of the fall. ball: cone around `c1` (direction fixed to the parent) for the direction `c2` of the child
  ball(a,b,p,c1,c2,n,cone,twist,fric) {
    const J = this.J, s = new J.SwingTwistConstraintSettings;
    s.mSpace = J.EConstraintSpace_WorldSpace;
    s.mPosition1 = s.mPosition2 = this.vec(...p, this.p);
    const per = (c) => {
      const d = n[0]*c[0]+n[1]*c[1]+n[2]*c[2], v = [n[0]-c[0]*d,n[1]-c[1]*d,n[2]-c[2]*d], l = Math.hypot(...v) || 1;
      return v.map(x => x/l)
    };
    s.mTwistAxis1 = this.vec(...c1);
    s.mTwistAxis2 = this.vec(...c2);
    s.mPlaneAxis1 = this.vec(...per(c1));
    s.mPlaneAxis2 = this.vec(...per(c2));
    s.mNormalHalfConeAngle = cone[0];
    s.mPlaneHalfConeAngle = cone[1] ?? cone[0];
    s.mTwistMinAngle = -twist;
    s.mTwistMaxAngle = twist;
    s.mMaxFrictionTorque = fric;
    return this.join(s, a, b)
  }
  hinge(a,b,p,ax,n,lo,hi,fric) {
    const J = this.J, s = new J.HingeConstraintSettings;
    s.mSpace = J.EConstraintSpace_WorldSpace;
    s.mPoint1 = s.mPoint2 = this.vec(...p, this.p);
    s.mHingeAxis1 = s.mHingeAxis2 = this.vec(...ax);
    s.mNormalAxis1 = s.mNormalAxis2 = this.vec(...n);
    s.mLimitsMin = lo;
    s.mLimitsMax = hi;
    s.mMaxFrictionTorque = fric;
    return this.join(s, a, b)
  }
  join(s,a,b) {
    const c = s.Create(a, b);
    this.J.destroy(s);
    this.sys.AddConstraint(c);
    return c
  }
  unjoin(c) {this.sys.RemoveConstraint(c)}
  step(dt) {this.jolt.Step(dt, dt > .012 ? 2 : 1)}
  // reads a body into o.p (Vector3-like) and o.q (Quaternion-like)
  vel(b) {
    const v = b.GetLinearVelocity();
    return[v.GetX(),v.GetY(),v.GetZ()]
  }
  read(b,p,q) {
    const a = b.GetPosition(), c = b.GetRotation();
    p.set(a.GetX(), a.GetY(), a.GetZ());
    q.set(c.GetX(), c.GetY(), c.GetZ(), c.GetW())
  }
}
