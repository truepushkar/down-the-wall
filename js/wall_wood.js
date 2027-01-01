// Timber on the wall: kicker ramps, plank walks over the gaps with their marker poles, hand carts. Merged meshes; kinds: 'w' old wood, 'o' rope, 'c' red cloth.
import * as K from './track.js'
import {Shell,hs,vn2,hw,TH} from './wall_gen.js'
const mix = (a,b,k) => a+(b-a)*k, clamp = (x,a,b) => Math.min(b, Math.max(a, x)),
  add = (a,b,k=1) => [a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k], sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]],
  len = a => Math.hypot(...a), nrm = a => {
    const l = len(a) || 1;
    return[a[0]/l,a[1]/l,a[2]/l]
  },
  crs = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
let ID = 1
// sweep a board (rounded rectangle) or a log (n sides) along points P[] with an up vector
function sweep(S,k,P,up,o={}) {
  const id = ID++, n = P.length, hy = o.hy, hz = o.hz, u0 = hs(id, 1)*37, v0 = hs(id, 2)*19, w0 = o.w ?? .35+.5*hs(id, 3), ms = o.m ?? .15, sh = [], bd = (id*37%240+.5)/255;
  let l = 0
  if (o.r) {
    const N = o.n || 10;
    for (let i = 0;i <= N;i++) {
      const a = i/N*Math.PI*2;
      sh.push([Math.cos(a),Math.sin(a),Math.cos(a),Math.sin(a),i/N*o.r*6.28])
    }
  }
  else {
    const e = Math.min(o.e ?? .006, hy*.6, hz*.6), y = hy-e, z = hz-e, c = .7071;
    let v = 0;
    const F = (ay,az,by,bz,ny,nz) => {
      const d = Math.hypot(ay-by, az-bz);
      sh.push([ay,az,ny,nz,v], [by,bz,ny,nz,v+d]);
      v += d
    };
    F(hy, -z, hy, z, 1, 0);
    F(hy, z, y, hz, c, c);
    F(y, hz, -y, hz, 0, 1);
    F(-y, hz, -hy, z, -c, c);
    F(-hy, z, -hy, -z, -1, 0);
    F(-hy, -z, -y, -hz, -c, -c);
    F(-y, -hz, y, -hz, 0, -1);
    F(y, -hz, hy, -z, c, -c)
  }
  const R = [];
  for (let i = 0;i < n;i++) {
    const X = nrm(sub(P[Math.min(n-1, i+1)], P[Math.max(0, i-1)])), Z = nrm(crs(X, up)), Y = crs(Z, X);
    if (i) l += len(sub(P[i], P[i-1]));
    const row = [], end = (i == 0 || i == n-1) && !o.r ? .93 : 1, t = o.tp ? mix(1, o.tp, i/(n-1)) : 1;
    for (let j = 0;j < sh.length;j++) {
      const[a,b,na,nb,v] = sh[j];
      let ry, rz;
      if (o.r) {
        const q = o.r*t*(1+(vn2(l*2.1, j%(sh.length-1)*.8, id)-.5)*(o.rough ?? .20)+(vn2(l*6.3, j%(sh.length-1)*1.9, id+5)-.5)*(o.rough ?? .20)*.5);
        ry = a*q;
        rz = b*q
      } else {
        const f = 1+(vn2(l*3.3+(j>>1)*7, id*.37, id)-.5)*.07*end;
        ry = a*end*(1+(vn2(l*2.7, j*.31, id+3)-.5)*.05);
        rz = b*f
      }
      const p = add(add(P[i], Y, ry), Z, rz), N = add([Y[0]*na,Y[1]*na,Y[2]*na], Z, nb);
      row.push(S.v(p[0], p[1], p[2], N[0], N[1], N[2], u0+l*(o.us || 1), v0+v, w0+(vn2(l, j*.2, id)-.5)*.3, ms, (o.oc ?? 1)*(N[1] < -.3 ? .62 : 1), bd))
    }
    R.push(row)
    if (i == 0 || i == n-1) {
      const s = i ? 1 : -1,
        c = S.v(P[i][0]+X[0]*s*.002, P[i][1]+X[1]*s*.002, P[i][2]+X[2]*s*.002, X[0]*s, X[1]*s, X[2]*s, 4, 4.03, 1, ms, .8, 1),
        q = row.map((_,j) => {
          const a = S.p.a, b = row[j]*3;
          return S.v(a[b]+S.o[0], a[b+1]+S.o[1], a[b+2]+S.o[2], X[0]*s, X[1]*s, X[2]*s, 4+sh[j][0]*(o.r || 1), 4.03+sh[j][1]*(o.r || 1), 1, ms, .8, 1)
        });
      for (let j = 0;j < q.length-1;j++) i ? S.L(k).push(c, q[j], q[j+1]) : S.L(k).push(c, q[j+1], q[j])
    }
  }
  const st = o.r ? 1 : 2;
  for (let i = 0;i < n-1;i++)
    for (let j = 0;j < sh.length-1;j += st) S.q(k, R[i][j], R[i][j+1], R[i+1][j+1], R[i+1][j])
}
const line = (a,b,n) => Array.from({length:n+1}, (_,i) => [mix(a[0], b[0], i/n),mix(a[1], b[1], i/n),mix(a[2], b[2], i/n)])
const log = (S,a,b,r,o={}) => {
  const n = Math.max(2, Math.ceil(len(sub(b, a))/.5)), P = line(a, b, n), bend = o.bend ?? .02;
  for (let i = 1;i < n;i++) {P[i] = add(P[i], [(hs(ID, i, 1)-.5)*bend*2,(hs(ID, i, 2)-.5)*bend,(hs(ID, i, 3)-.5)*bend*2])}
  const d = nrm(sub(b, a));
  sweep(S, 'w', P, Math.abs(d[1]) > .9 ? [1,0,0] : [0,1,0], {r,...o})
}
const rope = (S,P,r=.013) => {
  const d = nrm(sub(P[1], P[0]));
  sweep(S, 'o', P, Math.abs(d[1]) > .8 ? [1,0,.2] : [0,1,.05], {r,n:7,rough:.10})
}
// turns of rope around an axis
const lash = (S,c,ax,R,turns=4,r=.012) => {
  const X = nrm(ax), A = nrm(crs(X, Math.abs(X[1]) > .8 ? [1,0,0] : [0,1,0])), B = crs(X, A), P = [], n = turns*9, j = hs(ID, 7)*6;
  for (let i = 0;i <= n;i++) {
    const a = i/9*Math.PI*2+j, q = R*(1.02+.05*hs(ID, i));
    P.push(add(add(add(c, A, Math.cos(a)*q), B, Math.sin(a)*q), X, (i/n-.5)*turns*r*2.05))
  }
  sweep(S, 'o', P, X, {r,n:6,rough:.12})
}
const nail = (S,p,N,r=.0065) => {
  const A = nrm(crs(N, [.3,.2,1])), B = crs(N, A), c = S.v(p[0]+N[0]*.003, p[1]+N[1]*.003, p[2]+N[2]*.003, ...N, 0, 0, 1, 0, 0), q = [];
  for (let i = 0;i <= 6;i++) {
    const a = i/6*6.283, s = add(add(p, A, Math.cos(a)*r), B, Math.sin(a)*r);
    q.push(S.v(s[0]+N[0]*.0008, s[1]+N[1]*.0008, s[2]+N[2]*.0008, ...nrm(add(N, sub(s, p), 40)), 0, 0, 1, 0, .1))
  }
  for (let i = 0;i < 6;i++) S.L('w').push(c, q[i], q[i+1])
}
const onWall = (x,z,y) => {
  const q = K.locate(x, z);
  if (!q) return y-7;
  const h = hw(q.s, Math.sign(q.t) || 1);
  return Math.abs(q.t) < h+.4 ? K.axisY(q.s)-.01 : K.axisY(q.s)-6
}
export function ramp(R) {
  const c = Math.cos(R.h), q = Math.sin(R.h), F = [q,0,-c], Rt = [c,0,q],
    Yp = u => R.y0+R.g*R.l*u+(R.shape ? K.rampUp(R, clamp(u, 0, 1)) : R.rise*Math.pow(Math.max(0, u), R.curve)),
    dY = u => R.shape || R.curve < .5 ? (Yp(Math.min(1, u+.01))-Yp(Math.max(.001, u-.01)))/(Math.min(1, u+.01)-Math.max(.001, u-.01))/R.l : (R.g*R.l+R.rise*R.curve*Math.pow(Math.max(1e-4, u), R.curve-1))/R.l,
    m = [R.x+F[0]*R.l/2,R.y0+R.rise*.4,R.z+F[2]*R.l/2], S = new Shell(m),
    P = (u,t,y) => [R.x+F[0]*R.l*u+Rt[0]*t,y,R.z+F[2]*R.l*u+Rt[2]*t], W = R.w/2, T0 = .045
  // boards across, following the curve
  let s = .0, i = 0;
  while (s < R.l-.05) {
    const w = .14+.13*hs(i, R.l*10|0, 1), gap = .006+.016*hs(i, 3), e = Math.min(R.l, s+w), u = (s+e)/2/R.l, sl = dY(u),
      n = nrm([-F[0]*sl,1,-F[2]*sl]), y = Yp(u), a = (hs(i, 4)-.6)*.24, b = (hs(i, 5)-.4)*.24, sk = (hs(i, 6)-.5)*.012;
    const dn = T0/2+.001+.002*hs(i, 8), A = add(P(u+sk/R.l, -W+a, y), n, -dn), B = add(P(u-sk/R.l, W+b, y), n, -dn-.004*hs(i, 11));
    const L = line(A, B, 6);
    for (let j = 1;j < 6;j++) L[j][1] += (vn2(j*.6, i*.9, 4)-.5)*.007;
    if (!(hs(i, 9) < .035 && i > 3 && s < R.l-1.2)) {
      sweep(S, 'w', L, n, {hy:T0/2,hz:Math.max(.03, (e-s-gap)/2),w:hs(i, 7) < .2 ? 0 : .3+.7*hs(i, 12),m:.35*hs(i, 13)});
      for (const t of[-W+.13,W-.13,-W/3+.02,W/3-.02])
        for (const d of[-1,1])
          nail(S, add(P(u+d*w*.27/R.l, t+(hs(i, d+5)-.5)*.02, Yp(u+d*w*.27/R.l)), n, -.0012), n)
    }
    s = e;
    i++
  }
  // stringers under them
  for (const t of[-W+.13,-W/3+.02,W/3-.02,W-.13]) {
    const L = [];
    for (let j = 0;j <= 16;j++) {
      const u = mix(.06, .995, j/16), n = nrm([-F[0]*dY(u),1,-F[2]*dY(u)]);
      L.push(add(P(u, t, Yp(u)), n, -T0-.075))
    }
    sweep(S, 'w', L, [0,1,0], {hy:.075,hz:.045,w:.55,oc:.8})
  }
  // trestles
  const n = Math.max(2, Math.round(R.l/1.55));
  for (let j = 1;j <= n;j++) {
    const u = Math.min(.965, j/n-.02), top = Yp(u)-T0-.15, g = Math.max(onWall(P(u, -W, 0)[0], P(u, -W, 0)[2], top), -1e9);
    const gy = t => {
      const p = P(u, t, 0);
      return onWall(p[0], p[2], top)
    };
    if (top-gy(0) < .22) continue;
    const cb = top-.07;
    log(S, P(u, -W-.22, cb), P(u, W+.22, cb+(hs(j, 1)-.5)*.02), .075, {w:.6});
    for (const sd of[-1,1]) {
      const t0 = sd*(W-.05), t1 = sd*(W+.18), b = P(u+(hs(j, sd+2)-.5)*.02, t1, gy(t1)-.03), a = P(u+.075/R.l, t0, top+.05);
      log(S, b, a, .07, {w:.7,bend:.03});
      lash(S, add(P(u+.04/R.l, t0, cb), [0,0,0]), Rt, .115, 5);
      lash(S, add(a, sub(b, a), .12/len(sub(b, a))), sub(b, a), .082, 3)
    }
    if (top-gy(0) > .75) {
      const y0 = gy(-W)+.16, y1 = top-.22;
      log(S, P(u-.08/R.l, -W-.12, y0), P(u-.08/R.l, W-.02, y1), .045, {w:.5});
      log(S, P(u-.16/R.l, W+.12, gy(W)+.16), P(u-.16/R.l, -W+.02, y1), .045, {w:.6});
      lash(S, P(u-.10/R.l, 0, (y0+y1)/2), Rt, .075, 4, .010)
    }
    if (j < n && top-gy(0) > .5)
      for (const sd of[-1,1]) {
        const u2 = (j+1)/n-.02;
        log(S, P(u, sd*(W+.17), gy(sd*W)+.25), P(Math.min(.95, u2), sd*(W+.02), Yp(u2)-.35), .04, {w:.45})
      }
  }
  return S
}
function bridge(B,bi) {
  const D = [B.x1-B.x0,0,B.z1-B.z0], L = len(D), F = nrm(D), Rt = [-F[2],0,F[0]], Y = u => mix(B.y0, B.y1, u), sl = (B.y1-B.y0)/L,
    N = nrm([-F[0]*sl,1,-F[2]*sl]), m = [(B.x0+B.x1)/2,(B.y0+B.y1)/2,(B.z0+B.z1)/2], S = new Shell(m),
    P = (u,t,h) => add([B.x0+D[0]*u+Rt[0]*t,Y(u),B.z0+D[2]*u+Rt[2]*t], N, h), W = B.w/2
  let s = 0, i = 0;
  while (s < L-.04) {
    const w = .15+.08*hs(i, bi, 1), e = Math.min(L, s+w), u = (s+e)/2/L, gap = .008+.022*hs(i, bi, 2), a = (hs(i, bi, 3)-.5)*.12,
      b = (hs(i, bi, 4)-.5)*.12, q = line(P(u, -W+a, -.021-.004*hs(i, bi, 5)), P(u, W+b, -.021-.004*hs(i, bi, 6)), 4);
    for (let j = 1;j < 4;j++) q[j][1] -= .006*hs(i, j, 7);
    sweep(S, 'w', q, N, {hy:.02,hz:(e-s-gap)/2,w:.3+.6*hs(i, bi, 8)});
    for (const t of[-W+.14,W-.14]) nail(S, P(u, t+(hs(i, bi, 9)-.5)*.03, -.0005), N);
    s = e;
    i++
  }
  for (const t of[-W+.14,W-.14]) {
    const n = Math.ceil(L/6.5);
    for (let j = 0;j < n;j++) {
      const a = Math.max(-.01, j/n-.035), b = Math.min(1.01, (j+1)/n+.035);
      log(S, P(a, t+(j&1 ? .05 : -.04), -.125), P(b, t+(j&1 ? .05 : -.04), -.125), .085, {w:.55,bend:.02,tp:.88})
    }
    for (let j = 1;j < n;j++)
      for (const d of[-.022,.022]) lash(S, P(j/n+d, t, -.125), F, .145, 4, .012)
  }
  // posts and a slack rope on the outer side
  const n = Math.max(3, Math.round(L/2.3)), tops = [];
  for (let j = 0;j <= n;j++) {
    const u = clamp(j/n, .02, .98), lean = (hs(j, bi, 11)-.5)*.10, a = P(u, W+.05, -.30), b = P(u+lean*.3/L, W+.07+lean, .92+.10*hs(j, bi, 12));
    log(S, a, b, .036, {w:.5,bend:.012,n:8});
    lash(S, P(u, W+.02, -.12), Rt, .10, 3, .010);
    const c = add(b, [0,-.07,0]);
    lash(S, c, [0,1,0], .042, 3, .010);
    tops.push(c)
  }
  for (let j = 0;j < n;j++) {
    for (const[h,sg]of[[0,.10],[-.42,.07]]) {
      const q = [];
      for (let k = 0;k <= 9;k++) {
        const t = k/9, p = add(add(tops[j], sub(tops[j+1], tops[j]), t), [0,h-4*sg*t*(1-t),0]);
        q.push(add(p, Rt, .04))
      }
      rope(S, q, h ? .010 : .014)
    }
  }
  return S
}
function wheel(S,c,ax,r) {
  const X = nrm(ax), A = nrm(crs(X, Math.abs(X[1]) > .8 ? [1,0,0] : [0,1,0])), B = nrm(crs(X, A)), at = (a,q,w=0) => add(add(add(c, A, Math.sin(a)*q), B, Math.cos(a)*q), X, w);
  for (let i = 0;i < 8;i++) {
    const L = [];
    for (let j = 0;j <= 5;j++) L.push(at((i+j/5*.985)/8*6.2832, r-.030));
    sweep(S, 'w', L, X, {hy:.021,hz:.030,w:.35+.4*hs(i, 3)})
  }
  for (let i = 0;i < 12;i++) {
    const a = (i+.15*hs(i, 5))/12*6.2832;
    sweep(S, 'w', line(at(a, .035), at(a, r-.045), 2), X, {hy:.009,hz:.015,w:.5})
  }
  log(S, add(c, X, -.062), add(c, X, .062), .050, {w:.6,bend:0,n:12});
  {
    const L = [];
    for (let j = 0;j <= 24;j++) L.push(at(j/24*6.2832, r));
    sweep(S, 'w', L, X, {hy:.022,hz:.0045,w:.1,m:0,e:.002,oc:0})
  }
  for (const w of[-.058,.058]) {
    const L = [];
    for (let j = 0;j <= 12;j++) L.push(at(j/12*6.2832, .051, w));
    sweep(S, 'w', L, X, {hy:.008,hz:.003,w:0,m:0,e:.001,oc:0})
  }
}
// strip of red cloth tied to a pole: l long, h high, blowing with the wind (wall_mat.js moves it)
function cloth(S,p,l,h,ph) {
  const w = nrm([.86,0,-.5]), n = [-w[2],0,w[0]];
  let pr = null;
  for (let i = 0;i <= 9;i++) {
    const row = [];
    for (let j = 0;j <= 2;j++) {
      const a = i/9, q = add(p, w, a*l);
      row.push(S.v(q[0], q[1]+(.5-j/2)*h*(1-.25*a), q[2], ...n, a, j/2, ph, 0, 1))
    }
    if (pr)
      for (let j = 0;j < 2;j++) S.q('c', pr[j], pr[j+1], row[j+1], row[j]);
    pr = row
  }
}
// a hand cart tipped up on its tail: two spoked wheels, a tray of slats facing the walkway, the shafts in the air, bricks stacked in front. Everything stays inside the radius of the obstacle
function cart(o,put) {
  const p = K.at(o.s, o.t), F = [p.fx,0,p.fz], sg = Math.sign(o.t), Rt = [p.rx*sg,0,p.rz*sg], sl = K.slope(o.s), y = K.axisY(o.s),
    S = new Shell([p.x,y+.5,p.z]), k = o.r/.45, P = (a,b,h) => [p.x+F[0]*a*k+Rt[0]*b*k,y+sl*a*k+h,p.z+F[2]*a*k+Rt[2]*b*k],
    r = .29, fi = 1.27, cu = Math.cos(fi), su = Math.sin(fi)
  const b0 = .10, Q = (a,u,n) => P(a, b0+cu*u-su*n, r+su*u+cu*n);
  ID = 900+(o.s|0)*50;
  const ax = nrm(sub(P(1, 0, 0), P(0, 0, 0)))
  for (const s of[-1,1]) wheel(S, P(s*.355, b0, r), ax, r);
  log(S, P(-.41, b0, r), P(.41, b0, r), .022, {w:.4,bend:0,n:8})
  for (const s of[-1,1]) {
    log(S, Q(s*.225, -.29, .055), Q(s*.205, 1.32, .055), .026, {w:.55,bend:.018,n:9,tp:.74});
    sweep(S, 'w', line(Q(s*.268, -.29, .13), Q(s*.268, .44, .13), 4), nrm(sub(Q(0, 0, 1), Q(0, 0, 0))), {hy:.045,hz:.010,w:.6})
  }
  for (const u of[-.22,.10,.40])
    sweep(S, 'w', line(Q(-.29, u, .092), Q(.29, u, .092), 3), nrm(sub(Q(0, 0, 1), Q(0, 0, 0))), {hy:.014,hz:.024,w:.4})
  for (let i = 0;i < 6;i++) {
    const a = mix(-.222, .222, i/5);
    if (i == 4 && (o.s|0)%2) continue;
    sweep(S, 'w', line(Q(a+rn(i, 1)*.008, -.30-.02*hs(i, o.s|0, 2), .116), Q(a+rn(i, 3)*.012, .44+.03*hs(i, o.s|0, 4), .116), 4), nrm(sub(Q(0, 0, 1), Q(0, 0, 0))), {hy:.009,hz:.034+.006*hs(i, 5),w:.15+.8*hs(i, o.s|0, 6)})
  }
  log(S, Q(-.23, 1.02, .06), Q(.23, 1.04, .06), .017, {w:.5,n:8});
  for (const s of[-1,1]) {
    lash(S, Q(s*.214, 1.03, .058), nrm(sub(Q(0, 1, 0), Q(0, 0, 0))), .034, 4, .007);
    lash(S, Q(s*.226, .10, .07), nrm(sub(Q(0, 1, 0), Q(0, 0, 0))), .044, 3, .007);
    lash(S, Q(s*.224, -.02, .03), nrm(sub(Q(0, 1, 0), Q(0, 0, 0))), .046, 3, .008)
  }
  {
    const L = [];
    for (let i = 0;i <= 12;i++) {
      const t = i/12;
      L.push(Q(mix(-.21, .21, t), 1.0-.42*4*t*(1-t)*(.7+.3*t), .03-.02*Math.sin(t*3.14)))
    }
    rope(S, L, .007)
  }
  cloth(S, Q(.207, 1.27, .05), .34, .075, hs(o.s|0, 9))
  if (put) {
    const c = (a,b,h) => P(a, b, h),
      bk = (a,b,h,ya,l,dm,i) => {
        const q = c(a, b, h), X = [F[0]*Math.cos(ya)+Rt[0]*Math.sin(ya),sl*Math.cos(ya),F[2]*Math.cos(ya)+Rt[2]*Math.sin(ya)];
        put(2, o.s, q[0], q[1], q[2], ...nrm(X), -X[1]*X[0], 1, -X[1]*X[2], l, .0455, .089, .35+.5*hs(i, o.s|0, 7), .08, mix(.6, 1, h/.4), .005, 0, dm, 64, 0)
      }
    let i = 0;
    for (let h = 0;h < 4;h++)
      for (let j = 0;j < (h&1 ? 4 : 2);j++) {
        i++;
        const jx = rn(i, o.s|0)*.014, jy = rn(i, 5)*.05;
        if (h == 3 && j) continue;
        if (h&1)
          bk(-.165+j*.105+jx+(h == 3 ? .1 : 0), -.285, .0455+h*.0925, 1.5708+jy, .155, .3*hs(i, 8), i);
        else
          for (const e of[0,1])
            bk((j-.5)*.215*1.8*.98+jx, -.375+e*.185, .0455+h*.0925, jy, .186, .35*hs(i, e, 8), i+40*e)
      }
    for (let j = 0;j < 3;j++)
      bk(-.17+j*.17+rn(j, 7)*.03, -.12+rn(j, 8)*.02, .0455, 1.5708+rn(j, 9)*.12, .08+.04*hs(j, 6), .35+.5*hs(j, 3), 60+j);
    bk(.33, -.17, .0455, 1.1, .10, .8, 71);
    bk(-.10, -.30, .0455+3*.0925, .3, .10, .7, 72)
  }
  return S
}
const rn = (a,b) => hs(a, b, 31)-.5
// the bank of planks on the outside of a bend: boards across it, a rail along its foot and posts behind its upper edge
function bank(B,bi) {
  const m = (B.a+B.b)/2, c = K.at(m), S = new Shell([c.x,K.axisY(m),c.z]), o = {}, sd = B.sd, P = (s,t,h=0) => (K.at(s, sd*t, o),[o.x,K.axisY(s)+K.berm(s, sd*t)+h,o.z]);
  let s = B.a+1.2, i = 0;
  while (s < B.b-1.2) {
    const w = .20+.10*hs(i, bi, 1), a = s+w/2, L = [], u = .62+.03*hs(i, bi, 2), e = 2.36+.05*hs(i, bi, 3);
    if (K.berm(a, sd*2.3) > .1) {
      for (let k = 0;k <= 5;k++) L.push(P(a, mix(u, e, k/5), .012+.004*hs(i, k, 4)));
      const q = K.at(a, 0, {});
      sweep(S, 'w', L, nrm([-q.rx*sd*.5,1,-q.rz*sd*.5]), {hy:.02,hz:(w-.012)/2,w:.3+.6*hs(i, bi, 8),m:.25*hs(i, bi, 9)})
    }
    s += w;
    i++
  }
  for (let a = B.a+4;a < B.b-4;a += 2.4) {
    const h = K.berm(a, sd*2.3);
    if (h < .3) continue;
    log(S, P(a, 2.34, -h-.02), P(a, 2.36, .03), .05, {w:.6,n:7})
  }
  return S
}
// tall poles with red cloth at the four corners of a gap: they tell the rider from afar that the wall is missing there
function markers(g,gi) {
  const c = K.at((g.a+g.b)/2, 0), S = new Shell([c.x,K.axisY(g.a-1),c.z]);
  for (const f of[0,1])
    for (const sd of[-1,1]) {
      const s = f ? g.b+1.95 : g.a-1.95, o = K.at(s, sd*(hw(s, sd)+TH*.45)), y = K.axisY(s), i = gi*8+f*2+(sd > 0 ? 1 : 0), lx = rn(i, 1)*.22, lz = rn(i, 2)*.22, h = 2.05+.35*hs(i, 3);
      ID = 2000+i*20;
      const a = [o.x,y-.25,o.z], b = [o.x+lx,y+h,o.z+lz];
      log(S, a, b, .036, {w:.5,bend:.03,n:9,tp:.7});
      const at = q => add(a, sub(b, a), q);
      lash(S, at(.985), sub(b, a), .030, 4, .008);
      cloth(S, at(.955), 1.05, .30, hs(i, 5));
      cloth(S, at(.84), .62, .15, hs(i, 6)+.31);
      if (hs(i, 7) < .6) cloth(S, at(.60), .32, .09, hs(i, 8)+.6)
    }
  return S
}
export function timber(put) {
  return[...K.RAMPS.map(ramp),...K.BRIDGES.map(bridge),...K.GAPS.map(markers),...K.BERMS.map(bank),...K.OBST.filter(o => o.kind == 'cart').map(o => cart(o, put))]
}
