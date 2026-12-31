// The rest of the Great Wall: long arms over the ridges with a tower on every summit, and the ridden wall itself as seen from more than 300 m.
// One merged mesh each, brick scan in metres. The farther an arm is from the route, the coarser and slightly bolder it is drawn, so that it stays readable and does not flicker.
import * as K from './track.js'
import {Shell,hs,hw} from './wall_gen.js'
const clamp = (x,a,b) => Math.min(b, Math.max(a, x)), sm = (a,b,x) => {
  x = clamp((x-a)/(b-a), 0, 1);
  return x*x*(3-2*x)
}, mix = (a,b,k) => a+(b-a)*k, U = 1
// box with free sides: centre line frame f={x,z,tx,tz}, along [a0,a1], across [b0,b1], y0..y1, taper of the top
function box(S,k,f,a0,a1,b0,b1,y0,y1,m,o={}) {
  const tp = o.tp || 0,
    P = (a,b,y,t=0) => {
      const ca = (a0+a1)/2, cb = (b0+b1)/2;
      a = ca+(a-ca)*(1-t);
      b = cb+(b-cb)*(1-t);
      return[f.x+f.tx*a-f.tz*b,y,f.z+f.tz*a+f.tx*b]
    },
    nx = -f.tz, nz = f.tx
  const q = (A,B,C,D,ua,ub,n) => S.quadN(k, [A,B,C,D], [[ua*U,y0*U],[ub*U,y0*U],[ub*U,y1*U],[ua*U,y1*U]], m, 0, ...n)
  q(P(a0, b0, y0), P(a1, b0, y0), P(a1, b0, y1, tp), P(a0, b0, y1, tp), a0, a1, [-nx,.01,-nz]);
  q(P(a0, b1, y0), P(a1, b1, y0), P(a1, b1, y1, tp), P(a0, b1, y1, tp), a0, a1, [nx,.01,nz])
  q(P(a0, b0, y0), P(a0, b1, y0), P(a0, b1, y1, tp), P(a0, b0, y1, tp), b0, b1, [-f.tx,.01,-f.tz]);
  q(P(a1, b0, y0), P(a1, b1, y0), P(a1, b1, y1, tp), P(a1, b0, y1, tp), b0, b1, [f.tx,.01,f.tz])
  if (!o.open)
    S.quadN(k, [P(a0, b0, y1, tp),P(a1, b0, y1, tp),P(a1, b1, y1, tp),P(a0, b1, y1, tp)], [[a0*U,b0*U],[a1*U,b0*U],[a1*U,b1*U],[a0*U,b1*U]], o.top || m, 0, 0, 1, 0)
}
// a hole in a wall: black at any light (its normal looks down)
function hole(S,k,c,ux,uz,nx,nz,w,h) {
  const P = (a,y) => [c[0]+ux*a+nx*.04,c[1]+y,c[2]+uz*a+nz*.04],
    L = [[-w/2,0],[w/2,0],[w/2,h*.66],[w*.32,h*.92],[0,h],[-w*.32,h*.92],[-w/2,h*.66]],
    v = L.map(([a,y]) => {
      const p = P(a, y);
      return S.v(p[0], p[1], p[2], 0, -1, 0, 0, 0, 1, 0, 0)
    });
  const A = P(0, 0), B = P(1, 0), C = P(0, 1), x = (B[1]-A[1])*(C[2]-A[2])-(B[2]-A[2])*(C[1]-A[1]), z = (B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]), f = x*nx+z*nz > 0;
  for (let i = 1;i < L.length-1;i++)
    f ? S.L(k).push(v[0], v[i], v[i+1]) : S.L(k).push(v[0], v[i+1], v[i])
}
export function tower(S,k,f,yd,yg,q,id,ky=q) {
  const L = 4.9*q, W = (4.7+.5*hs(id, 1))*q, top = yd+(4.6+1.3*hs(id, 2))*ky, m = [.25+.4*hs(id, 3),.15,.92], dk = [.9,.2,.6], ruin = hs(id, 4) < .22
  box(S, k, f, -L*1.05, L*1.05, -W*1.05, W*1.05, yg, yd-1, [.4,.4,.8]);
  box(S, k, f, -L, L, -W, W, yd-1, top, m, {tp:.03});
  if (ruin) {
    for (let i = 0;i < 5;i++) {
      const a = mix(-L, L, hs(id, i, 5)), b = hs(id, i, 6) < .5 ? -W : W;
      box(S, k, f, clamp(a-1.4*q, -L, L), clamp(a+1.4*q, -L, L), b > 0 ? W-.6*q : -W, b > 0 ? W : -W+.6*q, top, top+(.4+1.2*hs(id, i, 7))*ky, m)
    }
  }
  else {
    box(S, k, f, -L-.18*q, L+.18*q, -W-.18*q, W+.18*q, top-.1*q, top+.22*ky, [.2,0,1]);
    const h0 = top+.22*ky, n = 4, ph = 1.5*ky, t = .45*q;
    for (const s of[-1,1])
      for (let i = 0;i < n;i++) {
        const a0 = mix(-L, L, (i+.12)/n), a1 = mix(-L, L, (i+.88)/n), b0 = mix(-W, W, (i+.12)/n), b1 = mix(-W, W, (i+.88)/n);
        box(S, k, f, a0, a1, s > 0 ? W-t : -W, s > 0 ? W : -W+t, h0, h0+ph, m);
        box(S, k, f, s > 0 ? L-t : -L, s > 0 ? L : -L+t, b0, b1, h0, h0+ph, m)
      }
    for (const s of[-1,1]) {
      box(S, k, f, -L, L, s > 0 ? W-t : -W, s > 0 ? W : -W+t, h0, h0+.75*ky, m);
      box(S, k, f, s > 0 ? L-t : -L, s > 0 ? L : -L+t, -W, W, h0, h0+.75*ky, m)
    }
    if (hs(id, 8) < .5) {
      const a = L*.52, b = W*.46, y = h0, h = 2.5*ky, r = 1.7*ky;
      box(S, k, f, -a, a, -b, b, y, y+h, [.5,.1,.8], {open:1});
      const P = (u,v,w) => [f.x+f.tx*u-f.tz*v,w,f.z+f.tz*u+f.tx*v], e = 1.28;
      for (const s of[-1,1])
        S.quadN(k, [P(-a*e, s*b*e*1.1, y+h-.25*ky),P(a*e, s*b*e*1.1, y+h-.25*ky),P(a*.9, 0, y+h+r),P(-a*.9, 0, y+h+r)], [[0,0],[1,0],[1,1],[0,1]], [1,.1,.35], 0, -f.tz*s, .7, f.tx*s);
      for (const s of[-1,1])
        S.quadN(k, [P(s*a*e, -b*e*1.1, y+h-.25*ky),P(s*a*e, b*e*1.1, y+h-.25*ky),P(s*a*.9, 0, y+h+r),P(s*a*.9, 0, y+h+r)], [[0,0],[1,0],[1,1],[0,1]], [1,.1,.35], 0, f.tx*s, .7, f.tz*s)
    }
  }
  const wy = yd+1.5*ky, ww = 1.0*q, wh = 1.75*ky;
  for (const s of[-1,1]) {
    for (const a of[-.56,0,.56])
      hole(S, k, [f.x+f.tx*L*a-f.tz*W*s*.997,wy,f.z+f.tz*L*a+f.tx*W*s*.997], f.tx, f.tz, -f.tz*s, f.tx*s, ww, wh);
    for (const b of[-.52,.52])
      hole(S, k, [f.x+f.tx*L*s*.997-f.tz*W*b,wy+.6*ky,f.z+f.tz*L*s*.997+f.tx*W*b], -f.tz, f.tx, f.tx*s, f.tz*s, ww, wh)
  }
}
// a stretch of wall through samples {x,z,y (walkway), g (ground), tx,tz, l (metres along), hl,hr (half widths), q (thickness), kq (height of the battlement), pl,pr (parapets on)}
export function strip(S,k,A,o={}) {
  let pr = null;
  for (let i = 0;i < A.length;i++) {
    const a = A[i], nx = -a.tz, nz = a.tx, l = a.l*U, c = .78*a.kq, L = [];
    const P = (b,y,n0,n1,n2,m0,m1,m2,v) => S.v(a.x+nx*b, y, a.z+nz*b, nx*n0, n1, nz*n0, l, v*U, m0, m1, m2)
    const bot = Math.min(a.g-3*a.q, a.y-3)-(a.d ? 34*sm(300, 2200, a.d) : 0), d = a.y-bot, HR = a.hr*a.q, HL = a.hl*a.q, t = .42*a.q,
      cr = a.pr === 0 ? .02 : c, cl = a.pl === 0 ? .02 : c, w = (o.w ?? .25)+.35*hs(i>>1, o.id || 0, 3)
    // right face, top, inside, walkway, inside, top, left face; every strip owns its two rims
    L.push([P(HR+t+.075*d, bot, 1, .07, 0, w, .6, .6, bot),P(HR+t, a.y+cr, 1, .07, 0, w, .05, .95, a.y+cr)], [P(HR+t, a.y+cr, 0, 1, 0, .4, .1, 1, 0),P(HR, a.y+cr, 0, 1, 0, .4, .1, 1, .4)], [P(HR, a.y+cr, -1, 0, 0, w, .1, .9, cr),P(HR, a.y, -1, 0, 0, w, .2, .6, 0)], [P(HR, a.y, 0, 1, 0, .3, .2, .62, HR),P(-HL, a.y, 0, 1, 0, .3, .2, .62, -HL)], [P(-HL, a.y, 1, 0, 0, w, .2, .6, 0),P(-HL, a.y+cl, 1, 0, 0, w, .1, .9, cl)], [P(-HL, a.y+cl, 0, 1, 0, .4, .1, 1, .4),P(-HL-t, a.y+cl, 0, 1, 0, .4, .1, 1, 0)], [P(-HL-t, a.y+cl, -1, .07, 0, w, .05, .95, a.y+cl),P(-HL-t-.075*d, bot, -1, .07, 0, w, .6, .6, bot)])
    if (pr && !a.cut)
      for (let j = 0;j < 7;j++) S.q(k, pr[j][0], L[j][0], L[j][1], pr[j][1]);
    pr = L
  }
}
const lerpS = (A,l,i0=0) => {
  let i = i0;
  while (i < A.length-2 && A[i+1].l <= l) i++;
  const a = A[i], b = A[i+1], t = clamp((l-a.l)/Math.max(1e-6, b.l-a.l), 0, 1), r = {i};
  for (const k of['x','z','y','tx','tz','hl','hr','q','kq']) r[k] = mix(a[k], b[k], t);
  return r
}
function merlons(S,k,A,sides,o={}) {
  let l = A[0].l+.3, i = 0;
  const E = A[A.length-1].l;
  while (l < E-.5) {
    const f = lerpS(A, l, i);
    i = f.i;
    const per = o.per ? o.per(f) : 2.6*f.kq, op = o.op || .36, L = per*(1-op);
    if (l+L > E) break;
    const c = lerpS(A, l+per*.5, i);
    if (!A[c.i+1].cut)
      for (const s of sides) {
        const H = (s > 0 ? c.hr : c.hl)*c.q, t = .42*c.q, y = c.y+.70*c.kq;
        box(S, k, c, -L/2, L/2, s > 0 ? H : -H-t, s > 0 ? H+t : -H, y, y+.74*c.kq, [.2+.5*hs(l*3|0, s),.05,1], {tp:.0})
      }
    l += per
  }
}
// size grows a little with the distance from the route, so that the line stays readable: q thickness, kq battlement
const size = d => [1+.25*sm(450, 2200, d),1+.5*sm(350, 2600, d)]
// The land is drawn coarser with distance, and a ridge loses 5-20 m of its height that way. drawn() = height of the ground as terrain.js shows it to an eye d metres away (its grid: cell c = 2^n, slides to the next one between .77 and .98 of 110 c)
export const drawn = (H,x,z,d) => {
  const c = Math.max(1, 2**Math.ceil(Math.log2(d/110)));
  if (c < 2) return H(x, z);
  const m = sm(.77, .98, d/(110*c)), l = Math.log2(c)-1+m,
    w = Math.min(x+2248, 1846-x, z+2708, 1386-z) > 80 ? 2*2**l : 24*2**Math.max(0, l-3), g = c*(1+m), i = Math.floor(x/g),
    j = Math.floor(z/g), u = x/g-i, v = z/g-j, n = w < 9 ? 2 : w < 20 ? 3 : 4
  const h = (a,b) => {
    const X = (i+a)*g, Z = (j+b)*g;
    let s = 0;
    for (let p = 0;p < n;p++)
      for (let q = 0;q < n;q++) s += H(X+((p+.5)/n-.5)*w, Z+((q+.5)/n-.5)*w);
    return s/n/n
  };
  return(h(0, 0)*(1-u)+h(1, 0)*u)*(1-v)+(h(0, 1)*(1-u)+h(1, 1)*u)*v
}
const SEE = 600          // an arm is looked at from its nearest point of the route (d) up to some way on; d + SEE is taken as the usual distance
// Where the arms stand, taken from the real ground H(x,z) when the game starts: y = walkway 5-7 m over the ridge, g = lowest ground at the feet, tw = [index, lowest ground under the tower]. Used by wall.js
export function plan(J,H,dr) {
  const DR = dr ? (h,x,z,d) => dr(x, z, d) : drawn;
  return J.map(A => {
    const N = A.p.length, x = A.p.map(p => p[0]), z = A.p.map(p => p[1]), D = [], lo = [], up = [], gl = [], tg = [], fr = [], gn = []
    for (let i = 0;i < N;i++) {
      const a = Math.max(0, i-1), b = Math.min(N-1, i+1), l = Math.hypot(x[b]-x[a], z[b]-z[a]) || 1, tx = (x[b]-x[a])/l, tz = (z[b]-z[a])/l,
        d = K.nearest(x[i], z[i]).d, e = 2.95*size(d)[0]+.45,
        F = q => [0,1,-1].map(b => A.stub ? H(x[i]-tz*e*b, z[i]+tx*e*b) : DR(H, x[i]-tz*e*b, z[i]+tx*e*b, q)), n = F(d), f = F(d+SEE),
        g = Math.min(...f), m = Math.max(...f);
      D.push(d);
      fr.push([tx,tz]);
      gl.push(g);
      tg.push(mix(g, m, .6)+4.3);
      gn.push(Math.max(...n));
      lo.push(Math.max(K.LAKE+2.6, Math.min(Math.max(...n)+1.5, g+9.6), Math.min(m+1.3, g+8.6)));
      up.push(Math.max(g+8.2, lo[i]))
    }
    let y = tg.slice();
    for (let n = 0;n < 260;n++) {
      const o = y.slice();
      for (let i = 0;i < N;i++) {
        const a = o[Math.max(0, i-1)], b = o[Math.min(N-1, i+1)];
        y[i] = clamp(o[i]+.48*((a+b)/2-o[i])+.035*(tg[i]-o[i]), lo[i], up[i])
      }
      if (A.stub) {
        y[0] = K.Y0;
        y[1] = Math.min(y[1], K.Y0-.4)
      }
    }
    // cliffs: the wall climbs them on a higher ramp
    if (!A.stub)
      for (let n = 0;n < 40;n++)
        for (let i = 1;i < N;i++) {
          const e = y[i]-y[i-1], m = .92*Math.hypot(x[i]-x[i-1], z[i]-z[i-1]);
          if (Math.abs(e) > m) {
            const v = (Math.abs(e)-m)*.5, h = e > 0 ? i : i-1, o = e > 0 ? i-1 : i;
            y[h] = Math.max(lo[h]-.7, y[h]-v);
            y[o] = Math.min(gl[o]+9.8, y[o]+v)
          }
        }
    const tw = A.t.map(i => {
      const q = size(D[i])[0], [tx,tz] = fr[i], L = [];
      for (const a of[-1,0,1])
        for (const b of[-1,0,1])
          L.push(DR(H, x[i]+tx*a*5.2*q-tz*b*5.3*q, z[i]+tz*a*5.2*q+tx*b*5.3*q, D[i]+SEE));
      return[i,Math.min(...L),Math.max(...L)]
    })
    return{n:A.n,stub:A.stub,x,z,y,g:gl,gn,d:D,t:tw,fr}
  })
}
// ragged end of a wall that was torn off: every course breaks at its own place
function raggedEnd(S,k,f,top,bot,id) {
  const W = 2.95;
  for (let j = 0;j < 7;j++)
    for (let y = top-.1, c = 0;y > bot;c++) {
      const h = .42+.42*(hs(id+j, c, 1)*2|0), t = top-y, e = .15+1.5*hs(id+j, c>>1, 2)*sm(-.5, 3, t)+.12*t+.35*hs(id+j, c, 3), b = mix(-W, W, j/7);
      box(S, k, f, -.6, e, b-.02, b+W*2/7+.02, y-h, y, [.55,.15,.8], {tp:0});
      y -= h
    }
}
export function arms(L) {
  return L.map((A,ai) => {
    const N = A.x.length, {x,z} = A, B = [];
    let l = 0
    for (let i = 0;i < N;i++) {
      if (i) l += Math.hypot(x[i]-x[i-1], z[i]-z[i-1]);
      const d = A.d[i], [q,kq] = size(d);
      B.push({x:x[i],z:z[i],y:A.y[i],g:A.g[i],tx:A.fr[i][0],tz:A.fr[i][1],l,d:A.stub ? 0 : d,hl:A.stub ? K.half(.1, -1) : 2.45,hr:A.stub ? K.half(.1, 1) : 2.45,q,kq})
    }
    if (A.stub) {
      const S = new Shell([x[0],B[0].y,z[0]]);
      strip(S, 'a', B, {id:3,w:.35});
      merlons(S, 'a', B.slice(1, -2), [-1,1], {op:.33});
      const f = B[N-1];
      raggedEnd(S, 'a', f, f.y, f.g-1.5, 77);
      return[S]
    }
    // pieces of ~1.6 km, so that what is behind the camera costs nothing; battlements only where they are bigger than a pixel or two
    const n = Math.max(1, Math.round(l/1600)), R = [];
    for (let p = 0;p < n;p++) {
      const i0 = Math.round((N-1)*p/n), i1 = Math.round((N-1)*(p+1)/n), m = i0+i1>>1, S = new Shell([x[m],A.g[m],z[m]]), C = B.slice(i0, i1+1);
      strip(S, 'a', C, {id:ai+5,w:.12});
      for (const e of[0,1])
        if (e ? p == n-1 : !p) {
          const f = B[e ? N-1 : 0], b = f.g-3-34*sm(300, 2200, f.d), H = 2.87*f.q, P = (o,y) => [f.x-f.tz*o,y,f.z+f.tx*o];
          S.quadN('a', [P(-H, b),P(H, b),P(H, f.y),P(-H, f.y)], [[-H,b],[H,b],[H,f.y],[-H,f.y]], [.4,.3,.7], 0, f.tx*(e ? 1 : -1), 0, f.tz*(e ? 1 : -1))
        }
      let a = 0;
      while (a < C.length-1) {
        if (C[a].d > 3000) {
          a++;
          continue
        }
        let b = a;
        while (b < C.length-1 && C[b+1].d <= 3000) b++;
        if (b > a) merlons(S, 'a', C.slice(a, b+1), [-1,1], {op:.38});
        a = b+1
      }
      for (const[i,g]of A.t) {
        if (i < i0 || i >= i1 && !(p == n-1 && i == i1)) continue;
        const f = B[i];
        tower(S, 'a', f, Math.max(f.y, A.t.find(t => t[0] == i)[2]+1.2), g-2.2-34*sm(300, 2200, f.d), f.q, ai*100+i, f.kq)
      }
      R.push(S)
    }
    return R
  }).flat()
}
// the ridden wall from afar, in pieces of `len` metres
export function route(len,ground) {
  const R = [];
  for (let s0 = 0;s0 < K.LEN;s0 += len) {
    const p = K.at(Math.min(s0+len/2, K.LEN-1)), S = new Shell([p.x,K.axisY(Math.min(s0+len/2, K.LEN-1)),p.z]);
    let A = [];
    const flush = () => {
      if (A.length > 1) {
        strip(S, 'a', A, {id:9});
        merlons(S, 'a', A, [-1], {per:() => 2.6,op:.33})
      }
      A = []
    };
    let s = s0;
    const e = Math.min(K.LEN-.5, s0+len);
    const add = s => {
      const z = K.zoneAt(s);
      if (z.kind == 'T' || z.kind == 'g') {
        flush();
        return
      }
      const o = K.at(s, 0, {}), r = K.ruin(s), pl = K.parapet(s, -1), pr = K.parapet(s, 1), y = K.axisY(s);
      A.push({x:o.x,z:o.z,y,g:Math.max(y-K.WALLH, -1e9),tx:o.fx,tz:o.fz,l:s,hl:hw(s, -1),hr:hw(s, 1),q:1,kq:1-.4*r,pl,pr})
    }
    for (const z of K.ZONES) {
      const a = Math.max(s0, z.a), b = Math.min(e, z.b);
      if (b-a < .05) continue;
      const n = Math.ceil((b-a)/4);
      for (let i = 0;i <= n;i++) {
        const q = clamp(a+(b-a)*i/n, z.a+.02, z.b-.02);
        if (!A.length || q-A[A.length-1].l > .3) add(q)
      }
    }
    flush();
    R.push(S)
  }
  return R
}
