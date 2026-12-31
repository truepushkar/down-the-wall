// The feet of the trees that grow out of the walkway: surface roots that crawl along the joints, a patch of earth and litter, paving bricks pushed up and tilted.
// Everything beyond the trunk stays lower than 6 cm, so a wheel can roll over it; collisions are those of K.OBST.
import * as T from 'three'
import {mat} from './core.js'
import {load,GLSL} from './tex.js'
import {masonry} from './masonry.js'
const val = v => ({value:v}), cl = (x,a,b) => Math.min(b, Math.max(a, x))
export async function feet({K,trees}) {                          // trees: [{s,t,r,sp}]
  const G = new T.Group;
  if (!trees.length) return G
  const[M,bk,kk,lf,so] = await Promise.all([masonry(),load('bark_brown_02'),load('tree_bark_03'),load('forest_leaves_02'),load('forest_floor')])
  const mk = () => ({p:[],n:[],u:[],c:[],i:[]}), wood = mk(), earth = mk(), brick = mk(), o = {}
  const push = (A,p,n,u,c) => {
    A.p.push(...p);
    A.n.push(...n);
    A.u.push(...u);
    A.c.push(...c);
    return A.p.length/3-1
  }
  const geo = A => {
    const g = new T.BufferGeometry;
    g.setAttribute('position', new T.Float32BufferAttribute(A.p,3));
    g.setAttribute('normal', new T.Float32BufferAttribute(A.n,3));
    g.setAttribute('uv', new T.Float32BufferAttribute(A.u,2));
    g.setAttribute('aC', new T.Float32BufferAttribute(A.c,3));
    g.setIndex(A.i);
    return g
  }
  trees.forEach((q,ti) => {
    let sd = (7919*(ti+3))|0;
    const R = () => {
      sd = Math.imul(sd^sd>>>15, 2246822519)+0x9e3779b9|0;
      return((sd^sd>>>13)>>>0)/4294967296
    }
    // a = metres along the wall, b = across, h = above the paving
    const W = (a,b,h) => {
      K.at(q.s+a, q.t+b, o);
      return[o.x,K.axisY(q.s+a)+h,o.z]
    }, half = K.HALF?.(q.s, 1) ?? 2.2, A0 = R()*6.28, rg = []
    const n = 5+(R()*2|0)
    for (let k = 0;k < n;k++) {
      const ang = A0+k/n*6.283+(R()-.5)*.55, L = (.55+.65*R())*(Math.abs(Math.cos(ang))*.35+.75), r0 = q.r*(.30+.14*R()), N = 16, S = 9, P = [], w1 = R()*6.28, w2 = (R()-.5)*1.1;
      let x = Math.cos(ang)*q.r*.30, y = Math.sin(ang)*q.r*.30
      for (let i = 0;i <= N;i++) {
        const f = i/N, e = Math.pow(f, 1.0), dr = ang+w2*e+.42*Math.sin(w1+f*7.), d = L/N;
        if (i) {
          x += Math.cos(dr)*d;
          y += Math.sin(dr)*d
        }
        const rad = Math.hypot(x, y), r = r0*Math.pow(1-f, .75)+.007, up = Math.max(0, 1-(rad-q.r*.5)/(q.r*1.15))
        const top = rad < q.r*1.5 ? .05+.30*up*up : .055*(1-f*.55)+.012*Math.sin(w1*3+f*17)
        P.push([x,y,Math.min(top, .045+.42*up)-r*(.62+.25*(1-up)),r])
      }
      let u = 0, pv = -1;
      for (let i = 0;i <= N;i++) {
        const a = P[Math.max(0, i-1)], b = P[Math.min(N, i+1)], c = P[i];
        let tx = b[0]-a[0], ty = b[1]-a[1], tz = b[2]-a[2];
        const l = Math.hypot(tx, ty, tz) || 1;
        tx /= l;
        ty /= l;
        tz /= l;
        const h = Math.hypot(tx, ty) || 1, sx = -ty/h, sy = tx/h, ux = -tz*tx/h, uy = -tz*ty/h, uz = h;
        if (i) u += Math.hypot(c[0]-P[i-1][0], c[1]-P[i-1][1]);
        let f0 = 0
        for (let j = 0;j <= S;j++) {
          const g = j/S*6.283, cs = Math.cos(g), sn = Math.sin(g), lu = 1+.13*Math.sin(g*3+u*9+k)+.10*Math.sin(u*31+g*2), rr = c[3]*lu, nx = sx*cs+ux*sn, ny = sy*cs+uy*sn, nz = uz*sn;
          const pt = W(c[0]+nx*rr, c[1]+ny*rr, c[2]+nz*rr);
          o.h;
          const fx = o.fx, fz = o.fz, rx = o.rx, rz = o.rz;
          const id = push(wood, pt, [fx*nx+rx*ny,nz,fz*nx+rz*ny], [j/S*.32*(c[3]/r0*.6+.4),u*1.1], [q.sp == 1 ? 1 : 0,cl((c[2]+nz*rr)/.05, .0, 1),q.sp == 0 ? 1 : 0]);
          if (j == 0) f0 = id;
          if (i && j) {
            const d = id, e = id-1, a1 = pv+j, b1 = pv+j-1;
            wood.i.push(b1, e, a1, a1, e, d)
          }
        }
        pv = f0
      }
    }
    // earth: a shallow mound that disappears below the bricks
    {
      const Rn = 11, An = 34, ph = R()*6.28, Rm = .80+.25*R();
      let base = push(earth, W(0, 0, .07), [0,1,0], [0,0], [1,0,.5]);
      const row = [];
      for (let i = 1;i <= Rn;i++)
        for (let j = 0;j < An;j++) {
          const f = i/Rn, g = j/An*6.283, rr = f*Rm*(1+.22*Math.sin(g*2+ph)+.13*Math.sin(g*5+ph*2)+.06*Math.sin(g*9)),
            x = Math.cos(g)*rr*1.12, y = cl(Math.sin(g)*rr, -half-q.t+.12, half-q.t-.12),
            h = .062*Math.pow(1-f, 1.35)-.004-.012*f+.006*Math.sin(x*23+ph)*Math.sin(y*19);
          const p = W(x, y, h);
          row.push(push(earth, p, [0,1,0], [x+ti*3.1,y+ti*1.7], [1-f,0,cl(.45+.8*(rr-q.r)/.5, .4, 1)]))
        }
      for (let j = 0;j < An;j++) {
        earth.i.push(base, row[j], row[(j+1)%An]);
        for (let i = 1;i < Rn;i++) {
          const a = row[(i-1)*An+j], b = row[(i-1)*An+(j+1)%An], c = row[i*An+j], d = row[i*An+(j+1)%An];
          earth.i.push(a, c, b, b, c, d)
        }
      }
    }
    // bricks, pushed up on the side of the trunk
    const nb = 9+(R()*4|0);
    for (let k = 0;k < nb;k++) {
      const ang = A0+.3+k/nb*6.283+(R()-.5)*.35, rr = q.r+.30+.42*R(), x = Math.cos(ang)*rr, y = Math.sin(ang)*rr;
      if (Math.abs(q.t+y) > half-.3) continue;
      if (rg.some(e => (e[0]-x)**2+(e[1]-y)**2 < .082)) continue;
      rg.push([x,y]);
      const L = .185, B = .092, H = .038, yaw = (R() < .6 ? Math.PI/2 : 0)+(R()-.5)*.7, ti1 = (.10+.22*R()), ro = (R()-.5)*.16, ca = Math.cos(yaw),
        sa = Math.sin(yaw), rx = Math.cos(ang), ry = Math.sin(ang), lift = -.012+.012*R(), uo = R()*9, vo = R()*9, wear = .35+.5*R(),
        ch = [...Array(8)].map(() => .004+.014*R()*R())
      const tf = (a,b,c) => {
        const e = a*ca-b*sa, f = a*sa+b*ca;
        const d = e*rx+f*ry, g = -e*ry+f*rx;
        return W(x+e, y+f, lift+c-d*Math.tan(ti1)+g*Math.tan(ro))
      }
      // chamfered block: top face, sloping rim, sides
      const bv = .010,
        ring = (l,b,c) => [[-l,-b,c],[l,-b,c],[l,b,c],[-l,b,c]].map((e,j) => [e[0]-Math.sign(e[0])*ch[j],e[1]-Math.sign(e[1])*ch[j],e[2]]),
        t0 = ring(L-bv, B-bv, H), t1 = ring(L, B, H-bv), t2 = ring(L, B, -H);
      const fc = (a,b,c,d,uv,oc) => {
        const p = [a,b,c,d].map(e => tf(...e)), e1 = p[1].map((v,j) => v-p[0][j]), e2 = p[3].map((v,j) => v-p[0][j]);
        let N = [e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]];
        const l = Math.hypot(...N) || 1;
        N = N.map(v => -v/l);
        const i = brick.p.length/3;
        p.forEach((e,j) => push(brick, e, N, [uv[j][0]*.38+uo,uv[j][1]*.38+vo], [wear,.25,oc[j]]));
        brick.i.push(i, i+2, i+1, i, i+3, i+2)
      }
      const uv = e => [e[0],e[1]];
      fc(t0[0], t0[1], t0[2], t0[3], t0.map(uv), [1,1,1,1]);
      for (let j = 0;j < 4;j++) {
        const a = j, b = (j+1)%4;
        fc(t1[a], t1[b], t0[b], t0[a], [uv(t1[a]),uv(t1[b]),uv(t0[b]),uv(t0[a])], [.9,.9,1,1]);
        const lw = j%2 ? B : L;
        fc(t2[a], t2[b], t1[b], t1[a], [[-lw,1],[lw,1],[lw,1+2*H],[-lw,1+2*H]], [.25,.25,.9,.9])
      }
    }
  })
  // the frame (along, across, up) is left- or right-handed depending on the track: make every triangle face outwards
  for (const A of[wood,earth])
    for (let k = 0;k < A.i.length;k += 3) {
      const[a,b,c] = [A.i[k],A.i[k+1],A.i[k+2]], P = j => [A.p[j*3],A.p[j*3+1],A.p[j*3+2]], x = P(a), y = P(b), z = P(c),
        e = [y[0]-x[0],y[1]-x[1],y[2]-x[2]], f = [z[0]-x[0],z[1]-x[1],z[2]-x[2]],
        m = [e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];
      if (m[0]*A.n[a*3]+m[1]*A.n[a*3+1]+m[2]*A.n[a*3+2] < 0) {
        A.i[k+1] = c;
        A.i[k+2] = b
      }
    }
  const mw = mat({
    color:true,decl:GLSL+'uniform sampler2D tBc,tBn,tKc,tKn;',
    uni:{tBc:val(bk.c),tBn:val(bk.n),tKc:val(kk.c),tKn:val(kk.n)},
    frag:`vec3 ca=texture(tBc,vU*1.6).rgb,cb=texture(tKc,vU*1.6).rgb;vec4 na=texture(tBn,vU*1.6),nb=texture(tKn,vU*1.6);float g=dot(ca,vec3(.33)),h=dot(cb,vec3(.33));vec3 W=vP+uCamW;
 alb=mix(mix(ca,vec3(g)*vec3(1.12,1.,.88),.5)*.92,mix(cb,vec3(h)*vec3(1.03,1.,.95),.55)*.60,vC.x);vec3 t=mix(vec3((na.xy*2.-1.)*1.5,1.),vec3((nb.xy*2.-1.)*1.2,1.),vC.x);float w1=smoothstep(.45,.95,G.y)*(.4+.6*n2(W.xz*9.));alb=mix(alb,alb*1.5+.012,w1*.55);   // the top is rubbed by feet
 float d=smoothstep(.55,.0,vC.y);alb=mix(alb,vec3(.115,.085,.055)*(.6+.7*n2(W.xz*40.)),d*.8);alb=mix(alb,vec3(.070,.082,.026),smoothstep(.62,.80,n2(W.xz*6.+3.))*.5*(1.-d));N=tnorm(N,vP,vU*1.6,normalize(t));ro=.85;ao=mix(.35,1.,vC.y);`
  })
  const me = mat({
    color:true,decl:GLSL+'uniform sampler2D tLc,tLn,tSc,tSn;',
    uni:{tLc:val(lf.c),tLn:val(lf.n),tSc:val(so.c),tSn:val(so.n)},
    frag:`vec3 W=vP+uCamW;vec2 u=vU/1.1;vec3 a=texture(tLc,u).rgb,b=texture(tSc,u*1.3).rgb;vec4 na=texture(tLn,u),nb=texture(tSn,u*1.3);float q=n2(vU*5.)*.6+n2(vU*17.)*.4,l=smoothstep(.40,.62,q+(ht(na)-.5)*.4);
 float e=vC.x+(q-.5)*.55+(ht(nb)-.5)*.25;if(e<.16)discard;b=mix(b,vec3(.135,.102,.066)*(.6+.8*ht(nb)),.55);alb=mix(b,a*vec3(.95,.85,.75),l);alb*=mix(.7,1.,smoothstep(.16,.32,e));vec4 n=l>.5?na:nb;N=tnorm(N,vP,u,nx(n,1.4));ro=.92;ao=vC.z*mix(.5,1.,ht(n));tr=l*alb*.25;`
  })
  const add = (g,m,sh) => {
    const x = new T.Mesh(geo(g),m);
    x.matrixAutoUpdate = false;
    if (sh) x.userData.casc = 1; else x.userData.noShadow = true;
    G.add(x);
    return x
  }
  add(wood, mw, true);
  add(earth, me, false);
  add(brick, M.base(), true);
  G.name = 'feet';
  return G
}
