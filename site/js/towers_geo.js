// TOWERS, unpacking: this file is a worker. bricks are grown here from the short records in towers.bin
import{unpak}from'./pak.js'
const AXI = {x:[0,1],X:[0,-1],y:[1,1],Y:[1,-1],z:[2,1],Z:[2,-1]}
const BT = [0,1,2,0,2,3];
for (let i = 0;i < 4;i++) {
  const j = (i+1)%4;
  BT.push(i, j, 4+j, i, 4+j, 4+i)
}
const un16 = (b,o,h,n,k,f) => {
  const r = new Uint16Array(n*k);
  for (let c = 0, i = 0;c < k;c++) {
    let v = 0;
    for (let q = 0;q < n;q++,i++) {
      const z = b[o+i]|b[h+i]<<8;
      v = v+(z>>>1^-(z&1))&65535;
      r[q*k+c] = f == 1 ? v : Math.round(v*f)
    }
  }
  return r
}
const X5 = Float32Array.from({length:32}, (_,i) => Math.round(i*255/31)), X6 = Float32Array.from({length:64}, (_,i) => Math.round(i*255/63))
let hs = 1;
const rnd = () => {
  hs = Math.imul(hs^hs>>>15, 1|hs);
  hs = hs+Math.imul(hs^hs>>>7, 61|hs)^hs;
  return((hs^hs>>>14)>>>0)/4294967296
}
// unpack one level of one tower: {material: {pos Uint16*4, nor Int8*4, uv Float32*2, col Uint8*4 (wear, moss, sky, spare), lit Uint8*4 (bounced sun, lanterns, spare | brick: size of the face, far model), ix Uint32}}
// S: where each long stream begins, A: how far this file has been read [vertices, indices, bricks, faces of bricks]
function unpack(D,B,S,A,far) {
  const g = {}, sz = {}, K0 = m => m.split('@')[0];
  for (const m in D.m) {
    const e = sz[K0(m)] || (sz[K0(m)] = [0,0]);
    e[0] += D.m[m].n;
    e[1] += D.m[m].i
  }
  for (const b of D.b) {
    const e = sz[b.m] || (sz[b.m] = [0,0]);
    e[0] += b.n*b.f.length*8;
    e[1] += b.n*b.f.length*30
  }
  for (const m in sz) {
    const[n,i] = sz[m];
    g[m] = {p:new Uint16Array(n*4),n:new Int8Array(n*4),u:new Float32Array(n*2),c:new Uint8Array(n*4),l:new Uint8Array(n*4),i:new Uint32Array(i),a:0,b:0}
  }
  for (const m in D.m) {
    const d = D.m[m], G = g[K0(m)], n = d.n, V = A[0], p = un16(B, S.pl+V*3, S.ph+V*3, n, 3, D.f), t = un16(B, S.tl+V*2, S.th+V*2, n, 2, 1),
      N = S.no+V*3, I = d.i, F = S.i0+A[1], F1 = S.i1+A[1], F2 = S.i2+A[1], o = G.a, we = S.we+V, mo = S.mo+V, sk = S.sk+V, sp = S.sp+V, su = S.su+V,
      la = S.la+V;
    let n0 = 0, n1 = 0, n2 = 0;
    for (let j = 0;j < n;j++) {
      const v = o+j;
      for (let c = 0;c < 3;c++) G.p[v*4+c] = p[j*3+c];
      G.n[v*4] = n0 += B[N+j];
      G.n[v*4+1] = n1 += B[N+n+j];
      G.n[v*4+2] = n2 += B[N+2*n+j];
      G.c[v*4] = X5[B[we+j]];
      G.c[v*4+1] = X5[B[mo+j]];
      G.c[v*4+2] = X6[B[sk+j]];
      G.c[v*4+3] = G.l[v*4+2] = B[sp+j];
      G.l[v*4] = X6[B[su+j]];
      G.l[v*4+1] = X6[B[la+j]];
      G.l[v*4+3] = far ? 255 : 0;
      G.u[v*2] = d.u[0]+t[j*2]*d.u[2];
      G.u[v*2+1] = d.u[1]+t[j*2+1]*d.u[2]
    }
    let h = -1;
    for (let j = 0;j < I;j++) {
      const v = h+1-(B[F+j]|B[F1+j]<<8|B[F2+j]<<16);
      if (v > h) h = v;
      G.i[G.b+j] = v+o
    }
    G.a += n;
    G.b += I;
    A[0] += n;
    A[1] += I
  }
  const L = new Float64Array(3), N = new Float64Array(3), r = new Float64Array(9);
  hs = 77
  for (const b of D.b) {
    const G = g[b.m], n = b.n, nf = b.f.length, k0 = A[2], pc = un16(B, S.bl+k0*3, S.bh+k0*3, n, 3, D.f),
      Q = (c,j) => {
        const i = k0*4+c*n+j, z = B[S.ql+i]|B[S.qh+i]<<8;
        return(z>>>1^-(z&1))*32/32767
      },
      Hs = (c,j) => {
        const i = k0*3+c*n+j;
        return(B[S.hl+i]|B[S.hh+i]<<8)/2e3
      }, vb = S.bv+k0*2, wb = S.bw+k0*2, lb = S.bc+A[3],
      inc = new Set([...b.f].map(f => AXI[f][0]*2+(AXI[f][1] > 0 ? 1 : 0)))
    for (let j = 0;j < n;j++) {
      const cx = pc[j*3], cy = pc[j*3+1], cz = pc[j*3+2], x = Q(0, j), y = Q(1, j), z = Q(2, j), w = Q(3, j), H = [Hs(0, j),Hs(1, j),Hs(2, j)],
        sd = B[S.s0+k0+j]|B[S.s1+k0+j]<<8, bv = B[vb+j]/2500, sk = B[vb+n+j]/1e3, we = X5[B[wb+j]], mo = X5[B[wb+n+j]],
        tp = (B[S.bt+k0+j]-128)/100
      // rows = axes of the brick
      r[0] = 1-2*(y*y+z*z);
      r[3] = 2*(x*y-w*z);
      r[6] = 2*(x*z+w*y);
      r[1] = 2*(x*y+w*z);
      r[4] = 1-2*(x*x+z*z);
      r[7] = 2*(y*z-w*x);
      r[2] = 2*(x*z-w*y);
      r[5] = 2*(y*z+w*x);
      r[8] = 1-2*(x*x+y*y)
      for (let f = 0;f < nf;f++) {
        const[a,sg] = AXI[b.f[f]], b0 = a == 0 ? 1 : 0, c0 = a == 2 ? 1 : 2, ao = X6[B[lb+f*n+j]], su = X6[B[lb+(nf+f)*n+j]],
          la = X6[B[lb+(2*nf+f)*n+j]], fx = Math.min(255, Math.round(Math.sqrt(H[b0])*255)),
          fy = Math.min(255, Math.round(Math.sqrt(H[c0])*255)), o = G.a
        for (let e = 0;e < 8;e++) {
          const s1 = (e&3) == 0 || (e&3) == 3 ? -1 : 1, s2 = (e&3) < 2 ? -1 : 1, O = e > 3, i1 = inc.has(b0*2+(s1 > 0 ? 1 : 0)), i2 = inc.has(c0*2+(s2 > 0 ? 1 : 0));
          let dp;
          if (O) {
            dp = i1 != i2 || i1 ? .3*bv : sk;
            L[a] = sg*(H[a]-Math.min(dp, 2*H[a]));
            L[b0] = s1*(H[b0]-(i1 ? .3*bv : 0));
            L[c0] = s2*(H[c0]-(i2 ? .3*bv : 0));
            N[a] = sg*.55;
            N[b0] = s1*.75;
            N[c0] = s2*.75
          } else {
            L[a] = sg*H[a]+(rnd()-.5)*.004;
            L[b0] = s1*(H[b0]-bv*(.6+.8*rnd()));
            L[c0] = s2*(H[c0]-bv*(.6+.8*rnd()));
            N[a] = sg;
            N[b0] = s1*.1;
            N[c0] = s2*.1
          }
          const v = o+e, u1 = L[b0]/H[b0], u2 = L[c0]/H[c0];
          if (tp) {
            L[1] *= 1+tp*L[0]/H[0];
            if (a == 1) N[0] -= sg*tp*H[1]/H[0]
          }
          const X = L[0]*r[0]+L[1]*r[3]+L[2]*r[6], Y = L[0]*r[1]+L[1]*r[4]+L[2]*r[7], Z = L[0]*r[2]+L[1]*r[5]+L[2]*r[8];
          G.p[v*4] = cx+X/D.q;
          G.p[v*4+1] = cy+Y/D.q;
          G.p[v*4+2] = cz+Z/D.q
          const nl = 105/Math.hypot(N[0], N[1], N[2]);
          G.n[v*4] = (N[0]*r[0]+N[1]*r[3]+N[2]*r[6])*nl;
          G.n[v*4+1] = (N[0]*r[1]+N[1]*r[4]+N[2]*r[7])*nl;
          G.n[v*4+2] = (N[0]*r[2]+N[1]*r[5]+N[2]*r[8])*nl
          G.u[v*2] = sd+.5+.45*u1;
          G.u[v*2+1] = b.k+.5+.45*u2;
          const dk = O && !i1 && !i2 ? .72 : 1;
          G.c[v*4] = we;
          G.c[v*4+1] = mo;
          G.c[v*4+2] = ao*dk;
          G.l[v*4] = su*dk;
          G.l[v*4+1] = la*dk;
          G.l[v*4+2] = fx;
          G.l[v*4+3] = fy
        }
        // winding: make it look out along the face normal
        const nx = sg*r[a*3], ny = sg*r[a*3+1], nz = sg*r[a*3+2], P = (i,c) => G.p[(o+i)*4+c], ax = P(1, 0)-P(0, 0), ay = P(1, 1)-P(0, 1),
          az = P(1, 2)-P(0, 2), bx = P(2, 0)-P(0, 0), by = P(2, 1)-P(0, 1), bz = P(2, 2)-P(0, 2),
          fl = (ay*bz-az*by)*nx+(az*bx-ax*bz)*ny+(ax*by-ay*bx)*nz < 0
        for (let i = 0;i < 30;i += 3) {
          G.i[G.b++] = o+BT[i];
          G.i[G.b++] = o+BT[i+(fl ? 2 : 1)];
          G.i[G.b++] = o+BT[i+(fl ? 1 : 2)]
        }
        G.a += 8
      }
    }
    A[2] += n;
    A[3] += 3*nf*n
  }
  return g
}
self.onmessage = async e => {
  try{
    const b = await unpak(e.data), hl = new DataView(b.buffer,b.byteOffset).getUint32(0, true),
      J = JSON.parse(new TextDecoder().decode(b.slice(4, 4+hl))), S = J.S, A = [0,0,0,0];
    for (const k in S) S[k] += 4+hl;
    postMessage({J})
    for (const id in J.T)
      for (const l in J.T[id]) {
        const far = l == 1, g = unpack(J.T[id][l], b, S, A, far), X = [];
        let sh = null;
        for (const m in g) {
          const G = g[m];
          if (G.a < 65536) G.i = new Uint16Array(G.i);
          for (const k of['p','n','u','c','l','i']) X.push(G[k].buffer)
        }
        if (far) {
          let n = 0, k = 0;
          for (const m in g) {
            n += g[m].a;
            k += g[m].b
          }
          const p = new Uint16Array(n*4), ix = new Uint32Array(k);
          let a = 0, b = 0;
          for (const m in g) {
            p.set(g[m].p, a*4);
            for (let i = 0;i < g[m].b;i++) ix[b+i] = g[m].i[i]+a;
            a += g[m].a;
            b += g[m].b
          }
          sh = {p,ix};
          X.push(p.buffer, ix.buffer)
        }
        postMessage({id,l:+l,g,sh}, X)
      }
    postMessage({end:1})
  }catch(x){postMessage({err:String(x && x.stack || x)})}
}
