// Makes one section of the endless wall, away from the page. A new worker for every section, because the modules below read the route once, when they load.
// in  {seed, n, hard, F: coarse heights (sections.js place), festival}
// out {plan, opt, box}                  -> the page answers with {H: the heights inside that box, W: distances to the old wall there}
// out {d: the wall (wall_pack.js), land: new heights, their thinned copies, distances}
import {half} from './terrain_thin.js'
const post = (o,t) => postMessage(o, t || [])
const NX = -2248, NZ = -2708, REACH = 110, PAD = 192
let S = null, go = null
const smooth = (a,b,x) => {
  x = Math.min(1, Math.max(0, (x-a)/(b-a)));
  return x*x*(3-2*x)
}, bumps = (x,z) => Math.sin(x*.13+2*Math.sin(z*.05))*.9+Math.sin(z*.19+1.7*Math.sin(x*.07))*.7+Math.sin((x+z)*.43)*.25
onmessage = async e => {
  const q = e.data;
  if (go) return go(q);
  const t0 = performance.now();
  // a first copy of track.js only looks for the section; the modules that lay the wall get the route found as their only one
  const {section} = await import('./sections.js'), K = await import('./track.js');
  K.setTerrain(() => -999);
  // If the placement search runs out of candidates, try another deterministic
  // sequence before reporting failure. Retrying the same seed would loop forever.
  for (let i=0;i<4 && !S;i++) S = section(q.seed+i*15485867, q.n, q.F, {hard:q.hard});
  if (!S) return post({err:'no section found'});
  const r = S.route, b = r.BOUNDS, al = (v,f) => f(v/128)*128;          // whole blocks of 128 m, so that the thinned copies fit
  const box = {x:al(b[0]-NX-PAD, Math.floor), z:al(b[1]-NZ-PAD, Math.floor)}, x1 = al(b[2]-NX+PAD, Math.ceil), z1 = al(b[3]-NZ+PAD, Math.ceil);
  box.i = Math.max(0, box.x/2);
  box.j = Math.max(0, box.z/2);
  box.w = Math.min(2048, x1/2)-box.i;
  box.h = Math.min(2048, z1/2)-box.j;
  const t1 = performance.now();
  K.useRoute(r);
  const rest = Promise.all([import('./wall_pack.js'),import('./terrain_rock.js'),import('./plants_place.js')]);
  go = async m => {
    const t2 = performance.now(), {w,h} = box, H = m.H, x0 = NX+box.i*2, z0 = NZ+box.j*2, best = new Float32Array(w*h).fill(1e9), where = new Float32Array(w*h), R = REACH/2;
    for (let s = 0;s < K.LEN;s += 2) {
      const p = K.at(s, 0), ci = Math.round((p.x-x0)/2), cj = Math.round((p.z-z0)/2);
      for (let j = Math.max(0, cj-R);j <= Math.min(h-1, cj+R);j++) for (let i = Math.max(0, ci-R);i <= Math.min(w-1, ci+R);i++) {
        const dx = x0+i*2-p.x, dz = z0+j*2-p.z, d = dx*dx+dz*dz, k = j*w+i;
        if (d < best[k]) {
          best[k] = d;
          where[k] = s
        }
      }
    }
    for (let k = 0;k < H.length;k++) {
      const d = Math.sqrt(best[k]);
      if (d > REACH) continue;
      const s = where[k], x = x0+k%w*2, z = z0+Math.floor(k/w)*2;
      let y = K.axisY(s)-5.6-.72*Math.max(0, d-4)+bumps(x, z)*smooth(5, 16, d);
      for (const g of K.GAPS) y -= 13*smooth(g.a-1, g.a+2.5, s)*(1-smooth(g.b-2.5, g.b+1, s));
      H[k] += (y-H[k])*(1-smooth(12, REACH, d))
    }
    // thinned copies for the far grids: cells of 4, 8, 16, 32 m; their outermost ring is left as it was
    const V = [];
    let d = H, a = w, c = h, cell = 4;
    for (let l = 0;l < 4;l++) {
      d = half(d, a, c, cell, true);
      a >>= 1;
      c >>= 1;
      cell *= 2;
      V.push({data:d,w:a,h:c})
    }
    // distance to the wall, cells of 8 m
    const dw = w>>2, dh = h>>2, W = m.W, P = [];
    for (let s = 0;s < K.LEN;s += 6) P.push(K.at(s, 0).x, K.at(s, 0).z);
    for (let j = 0;j < dh;j++) for (let i = 0;i < dw;i++) {
      const x = x0+8*i+4, z = z0+8*j+4;
      let v = 1e12;
      for (let k = 0;k < P.length;k += 2) v = Math.min(v, (P[k]-x)**2+(P[k+1]-z)**2);
      W[j*dw+i] = Math.min(W[j*dw+i], Math.sqrt(v))
    }
    const t3 = performance.now(), [{lay},{makeRelief},{place}] = await rest, relief = makeRelief(K.LAKE, []), ro = [0,0], cl = (v,a,b) => v < a ? a : v > b ? b : v, bil = (A,n,m,u,v) => {
      u = cl(u, 0, n-1.001);
      v = cl(v, 0, m-1.001);
      const i = u|0, j = v|0, f = u-i, g = v-j, k = j*n+i;
      return(A[k]*(1-f)+A[k+1]*f)*(1-g)+(A[k+n]*(1-f)+A[k+n+1]*f)*g
    }, hh = (x,z) => bil(H, w, h, (x-x0)/2, (z-z0)/2), height = (x,z) => {
      const n = hh(x, z), D = bil(W, dw, dh, (x-x0)/8-.5, (z-z0)/8-.5);
      return D > 329 ? n : n+relief(x, z, n, (hh(x+1, z)-hh(x-1, z))/2, (hh(x, z+1)-hh(x, z-1))/2, D, ro)[0]
    };
    const o = {}, ground = [-1,1].map(sd => {
      const a = new Float32Array(Math.ceil(K.LEN/2)+2);
      for (let i = 0;i < a.length;i++) {
        const s = Math.min(i*2, K.LEN-.1);
        let y = 1e9;
        for (const t of [2.45+.7,2.45+1.6]) {
          K.at(s, sd*t, o);
          y = Math.min(y, height(o.x, o.z))
        }
        a[i] = y
      }
      return a
    }), gaps = K.GAPS.map(g => {
      const A = {s0:g.a-3.2,t0:-15.2,ds:.8,n:Math.ceil((g.b-g.a+6.4)/.8)+1,m:39};
      A.h = new Float32Array(A.n*A.m);
      for (let i = 0;i < A.n;i++) for (let j = 0;j < A.m;j++) {
        K.at(A.s0+i*A.ds, A.t0+j*A.ds, o);
        A.h[i*A.m+j] = height(o.x, o.z)
      }
      return A
    });
    const {out,T} = lay({ground,gaps,festival:q.festival}), t4 = performance.now(), gn = Math.ceil(K.LEN)+1, gh = new Float32Array(gn*67);
    for (let i = 0;i < gn;i++) for (let j = 0;j < 67;j++) {
      K.at(Math.min(i, K.LEN-.01), j-33, o);
      gh[i*67+j] = height(o.x, o.z)
    }
    const wall = out.cats.flatMap((l,c) => l.map((a,i) => a && {c,o:out.org[i],p:a.p,q:a.q,b:a.b,n:a.n}).filter(Boolean)), pl = q.plants ? place({wall,ground:{h:gh,n:gn,m:67,t:33},trees:q.trees}) : null,
      ms = [t1-t0,t3-t2,t4-t3,performance.now()-t4].map(Math.round);
    if (pl) T.push(pl.buf.buffer);
    post({d:out,pl,land:{box,H,V,W,dw,dh},ms}, [...T,H.buffer,W.buffer,...V.map(v => v.data.buffer)])
  };
  post({course:S.course,plan:S.plan,opt:S.opt,box,seconds:S.seconds,hard:S.hard})
}
