// FOREST GEOMETRY: unpacks assets/forest/trees.bin into meshes. Pure arithmetic, runs in workers (this file starts itself as one), no three.js.
// One vertex buffer per tree, several index lists into it:
//   i0 = full wood + sprigs (.30 m pictures, each turned its own way) on the outer half + spray pictures inside   (up to ~38 m)
//   i1 = thin wood + three quarters of the sprays (.60 m pictures)                                                 (38-75 m)
//   s1, s2 = thin wood + 40 % / 22 % of the sprays, for shadows
// and a second mesh `near` with single leaves, pine shoots and twigs that is added within a few metres of the rider.
import{unpak}from'./pak.js'
const AW = 2048, AH = 2560                                                      // leaf_c/n.webp: 4x4 sprays of 512 px, below them 16 sprigs of 256 px
const SPRIG = [[0,1,2,3],[4,5,6],[7,8],[9,10],[11,12],[13,14],[15],[13,14]]  // by species class
const ONE = [[0,1,2],[4,5,6],[7,8],[9,10,11],[12,13],[14,15],[],[14,15]]      // cells of leaf1_c/n.webp
// trees.bin holds one long stream per kind of number; this puts the records of 22 bytes (sprays) and 20 bytes (wood) and the indices back together, as tree() reads them
export function unzip(b,J) {
  let N = 0, M = 0, I = 0;
  for (const m of J) {
    N += m.nc;
    M += m.nv0+m.nv1;
    I += (m.ni0+m.ni1)/3
  }
  const last = J[J.length-1], R = new ArrayBuffer(last.o+last.nc*22+(last.nv0+last.nv1)*20+(last.ni0+last.ni1)*2),
    d = new DataView(R), u = new Uint8Array(R), C = k => k*N, V = k => 20*N+k*M, X = k => 20*N+20*M+k*I;
  let c = 0, v = 0, t = 0
  const z2 = (o,h,i) => {
    const z = b[o+i]|b[h+i]<<8;
    return z>>>1^-(z&1)
  }, QC = [3,3,3,3,3,3,1,1,4,0,4,3,3,1], AT = [0,2,4,10,12], BY = [6,7,8,14,9,15,16,17,18,19]
  for (const m of J) {
    const nc = m.nc, nw = m.nv0+m.nv1, ex = /^(lean|walk)/.test(m.name), QW = ex ? [1,1,1,1,1,1,1,1,1,1] : [3,3,3,1,4,4,4,3,3,1];
    let o = m.o
    for (let i = 0;i < nc;i++,c++,o += 22) {
      for (let k = 0;k < 3;k++) d.setInt16(o+k*2, z2(C(k*2), C(k*2+1), c)*4, true);
      for (let k = 0;k < 14;k++) {
        const a = b[C(6+k)+c], q = QC[k];
        u[o+6+k] = q ? a*q : (a>>1<<3)+2|a&1
      }
    }
    const D = [0,0,0,0,0], E = new Uint8Array(10);
    for (let i = 0;i < nw;i++,v++,o += 20) {
      for (let k = 0;k < 5;k++)
        d.setInt16(o+AT[k], (D[k] += z2(V(k*2), V(k*2+1), v))*(k < 3 && !ex ? 2 : 1), true);
      for (let k = 0;k < 10;k++) {
        const a = b[V(10+k)+v];
        u[o+BY[k]] = (k == 4 || k == 9 ? a : E[k] += a)*QW[k]
      }
    }
    for (const n of[m.ni0,m.ni1]) {
      let a = 0;
      for (let i = 0;i < n;i += 3,t++,o += 6) {
        const f = k => {
          const z = b[X(k)+t];
          return z>>>1^-(z&1)
        };
        a += f(0);
        d.setUint16(o, a, true);
        d.setUint16(o+2, a+f(1), true);
        d.setUint16(o+4, a+f(2), true)
      }
    }
  }
  return R
}
export function tree(m,buf,LY) {
  const dv = new DataView(buf), nc = m.nc, sp = m.sp, pine = sp == 0, O = m.o, g16 = (i,j) => dv.getInt16(O+i*22+j, true),
    g8 = (i,j) => dv.getInt8(O+i*22+j)/127, u8 = (i,j) => dv.getUint8(O+i*22+j)
  let sd = (1234567+m.o*7)|0;
  const R = () => {
    sd = Math.imul(sd^sd>>>15, 2246822519)+0x9e3779b9|0;
    return((sd^sd>>>13)>>>0)/4294967296
  }
  const ord = new Uint16Array(nc), ao = new Uint8Array(nc), out = new Uint8Array(nc);
  let live = 0;
  for (let i = 0;i < nc;i++) {
    ao[i] = u8(i, 14);
    ord[i] = i;
    if (u8(i, 13) != 15) live++
  }
  ord.sort((a,b) => ao[b]-ao[a]);
  const nO = sp == 6 ? 0 : Math.round(live*(pine ? .66 : .62));
  {
    let k = 0;
    for (let i = 0;i < nc && k < nO;i++)
      if (u8(ord[i], 13) != 15) {
        out[ord[i]] = 1;
        k++
      }
  }
  const KS = 4, nw = m.nv0+m.nv1, NV = nc*4+nw+nO*KS*4, p = new Int16Array(NV*4), n = new Int8Array(NV*4), uv = new Float32Array(NV*2),
    c = new Uint8Array(NV*4), pv = new Int16Array(NV*4), w = new Uint8Array(NV*4), ch = (m.base+(m.H-m.base)*.35)*1000
  // crown normal: outwards from the middle of the crown
  const nrm = (A,v,x,y,z) => {
    y = (y-ch)*.9;
    const l = 127/(Math.hypot(x, y, z) || 1);
    A[v*4] = x*l;
    A[v*4+1] = y*l;
    A[v*4+2] = z*l
  }
  for (let i = 0;i < nc;i++) {
    const bx = g16(i, 0), by = g16(i, 2), bz = g16(i, 4), dx = g8(i, 6), dy = g8(i, 7), dz = g8(i, 8), nx = g8(i, 9), ny = g8(i, 10), nz = g8(i, 11),
      L = u8(i, 12)*5, cl = u8(i, 13), rn = u8(i, 15), sx = ny*dz-nz*dy, sy = nz*dx-nx*dz, sz = nx*dy-ny*dx, u0 = (cl&3)/4,
      v0 = 1-(cl>>2)*512/AH, rk = i/nc*32767|0, f = rn&1 ? -1 : 1
    for (let j = 0;j < 4;j++) {
      const a = j>>1, b = (j&1)*2-1, q = i*4+j, h = (a ? -.10 : .05)*L+(j == 0 || j == 3 ? .05 : -.05)*L;
      p[q*4] = bx+dx*L*a+sx*L*.5*b+nx*h;
      p[q*4+1] = by+dy*L*a+sy*L*.5*b+ny*h;
      p[q*4+2] = bz+dz*L*a+sz*L*.5*b+nz*h;
      nrm(n, q, bx+dx*L*.5, by+dy*L*.5, bz+dz*L*.5);
      uv[q*2] = u0+(.002+.996*a)/4;
      uv[q*2+1] = v0-(.5+f*b*.498)*512/AH;
      c[q*4] = ao[i];
      c[q*4+1] = rn;
      c[q*4+2] = 255;
      pv[q*4] = bx;
      pv[q*4+1] = by;
      pv[q*4+2] = bz;
      pv[q*4+3] = rk;
      for (let k = 0;k < 4;k++) w[q*4+k] = u8(i, 16+k)
    }
  }
  let o = O+nc*22;
  for (let i = 0, q = nc*4;i < nw;i++,q++,o += 20) {
    for (let k = 0;k < 3;k++) {
      pv[q*4+k] = p[q*4+k] = dv.getInt16(o+k*2, true);
      n[q*4+k] = dv.getInt8(o+6+k)
    }
    c[q*4] = dv.getUint8(o+9);
    uv[q*2] = dv.getInt16(o+10, true)/1000;
    uv[q*2+1] = dv.getInt16(o+12, true)/1000;
    c[q*4+1] = dv.getUint8(o+14);
    for (let k = 0;k < 4;k++) w[q*4+k] = dv.getUint8(o+15+k);
    pv[q*4+3] = -dv.getUint8(o+19)
  }
  const w0 = new Uint16Array(buf,o,m.ni0), w1 = new Uint16Array(buf,o+m.ni0*2,m.ni1), n1 = Math.ceil(nc*(pine ? .90 : .76)),
    n2 = Math.ceil(nc*.40), n3 = Math.ceil(nc*.22), i0 = new Uint16Array(m.ni0+(nc-nO)*6+nO*KS*6),
    i1 = new Uint16Array(m.ni1+n1*6);
  let a0 = 0, a1 = 0
  for (;a0 < m.ni0;a0++) i0[a0] = w0[a0]+nc*4;
  for (;a1 < m.ni1;a1++) i1[a1] = w1[a1]+nc*4+m.nv0
  const qd = (I,k,v) => {
    I[k] = v;
    I[k+1] = v+1;
    I[k+2] = v+3;
    I[k+3] = v;
    I[k+4] = v+3;
    I[k+5] = v+2;
    return k+6
  }
  for (let i = 0;i < nc;i++)
    if (!out[i]) a0 = qd(i0, a0, i*4);
  for (let i = 0;i < n1;i++) a1 = qd(i1, a1, i*4)
  // ---- sprigs, single leaves
  const KN = sp == 6 ? 0 : pine ? 5 : 10, TW = pine ? 1 : 3, per = pine ? KN*3+TW : KN+TW, QN = Math.min(16380, nO*per),
    N = {
      p:new Int16Array(QN*16),n:new Int8Array(QN*16),uv:new Float32Array(QN*8),c:new Uint8Array(QN*16),
      pv:new Int16Array(QN*16),w:new Uint8Array(QN*16),ix:new Uint16Array(QN*6)
    };
  let q = nc*4+nw, nq = 0
  const X = new Float64Array(3), E = new Float64Array(3), D = new Float64Array(3), B = new Float64Array(3), F = new Float64Array(12);
  let S, bx, by, bz, dx, dy, dz, nx, ny, nz, sx, sy, sz, L
  const at = (x,y,z,o) => {
      const h = z*S+.05*L-.15*L*Math.max(0, x)/600;
      o[0] = bx+(dx*x+sx*y)*S+nx*h;
      o[1] = by+(dy*x+sy*y)*S+ny*h;
      o[2] = bz+(dz*x+sz*y)*S+nz*h
    },
    rot = (x,y,z,o) => {
      o[0] = dx*x+sx*y+nx*z;
      o[1] = dy*x+sy*y+ny*z;
      o[2] = dz*x+sz*y+nz*z
    }
  const unit = o => {
      const l = 1/(Math.hypot(o[0], o[1], o[2]) || 1);
      o[0] *= l;
      o[1] *= l;
      o[2] *= l
    },
    cross = (a,b,o) => {
      const x = a[1]*b[2]-a[2]*b[1], y = a[2]*b[0]-a[0]*b[2], z = a[0]*b[1]-a[1]*b[0];
      o[0] = x;
      o[1] = y;
      o[2] = z
    }
  const orth = (d,u) => {
    const k = d[0]*u[0]+d[1]*u[1]+d[2]*u[2];
    u[0] -= d[0]*k;
    u[1] -= d[1]*k;
    u[2] -= d[2]*k;
    unit(u)
  }
  // four corners F (mm), uv rectangle or rhombus -> one quad of mesh A
  const put = (A,v,i,al,rk,rn,px,py,pz) => {
    for (let j = 0;j < 4;j++) {
      const g = v+j;
      for (let r = 0;r < 3;r++) A.p[g*4+r] = F[j*3+r];
      nrm(A.n, g, px+D[0]*60, py+D[1]*60, pz+D[2]*60);
      A.c[g*4] = al;
      A.c[g*4+1] = rn;
      A.c[g*4+2] = 255;
      A.pv[g*4] = px;
      A.pv[g*4+1] = py;
      A.pv[g*4+2] = pz;
      A.pv[g*4+3] = rk;
      for (let r = 0;r < 4;r++) A.w[g*4+r] = u8(i, 16+r)
    }
  }
  const M = {p,n,uv,c,pv,w}, cs = SPRIG[sp], c1 = ONE[sp]
  for (let i = 0;i < nc;i++) {
    if (!out[i]) continue
    bx = g16(i, 0);
    by = g16(i, 2);
    bz = g16(i, 4);
    dx = g8(i, 6);
    dy = g8(i, 7);
    dz = g8(i, 8);
    nx = g8(i, 9);
    ny = g8(i, 10);
    nz = g8(i, 11);
    L = u8(i, 12)*5;
    S = L/600;
    const ys = u8(i, 15)&1 ? 1 : -1;
    sx = (ny*dz-nz*dy)*ys;
    sy = (nz*dx-nx*dz)*ys;
    sz = (nx*dy-ny*dx)*ys
    const Y = LY[u8(i, 13)], NL = Y.L.length, NT = Y.T.length, st = R()*NT|0, a_ = ao[i]
    for (let j = 0;j < KS;j++) {
      let z = 300*S*(1.12+.25*R());
      const t = Y.T[(j == 0 ? 0 : st+j*2)%NT];
      if (pine) {
        const l = Y.L[(st+j*3)%NL];
        at(l[0]-l[3]*.05, l[1]-l[4]*.05, l[2], B);
        rot(l[3]/1000, l[4]/1000, l[5]/1000+.25, D);
        z *= 1.06
      } else {
        at(t[3], t[4], t[5], B);
        rot(t[6]-t[3]+(R()-.5)*60, t[7]-t[4]+(R()-.5)*60, t[8]-t[5]+(R()-.5)*70, D)
      }
      unit(D);
      X[0] = nx+(R()-.5)*1.5;
      X[1] = ny+(R()-.5)*1.1;
      X[2] = nz+(R()-.5)*1.5;
      orth(D, X);
      cross(X, D, E);
      const cl = cs[R()*cs.length|0], u0 = (cl&7)/8, v0 = 1-(2048+(cl>>3)*256)/AH, f = R() < .5 ? -1 : 1, dr = .10*z, al = Math.min(255, a_*(.78+.5*R())), rk = R()*32767|0
      for (let k = 0;k < 4;k++) {
        const a = k>>1, b = (k&1)*2-1, h = (a ? -dr : 0)+(k == 0 || k == 3 ? .07 : -.07)*z;
        for (let r = 0;r < 3;r++) F[k*3+r] = B[r]+D[r]*z*a+E[r]*z*.5*b+X[r]*h;
        uv[(q+k)*2] = u0+(.004+.992*a)/8;
        uv[(q+k)*2+1] = v0-(.5+f*b*.496)*256/AH
      }
      put(M, q, i, al, rk, R()*255, B[0], B[1], B[2]);
      a0 = qd(i0, a0, q);
      q += 4
    }
    if (nq+per > QN) continue
    // single leaves: rhombus folded along the midrib, tip hanging; pine: a shoot from two sides and from the front
    for (let j = 0;j < KN;j++) {
      const l = Y.L[(j+st)%NL];
      rot(l[3]/1000, l[4]/1000, l[5]/1000+(R()-.5)*.6, D);
      unit(D);
      rot(l[6]/1000+(R()-.5)*.6, l[7]/1000+(R()-.5)*.5, l[8]/1000, X);
      orth(D, X);
      cross(X, D, E);
      at(l[0]+(R()-.5)*60, l[1]+(R()-.5)*60, l[2], B);
      const cl = c1[R()*c1.length|0], u0 = (cl&3)/4, v0 = 1-(cl>>2)/4, al = Math.min(255, a_*(.85+.4*R())), rk = R()*32767|0, rn = R()*255
      if (pine) {
        const z = 240*S*(.98+.2*R()), h = z*.5;
        for (let s = 0;s < 3;s++) {
          const v = nq*4, ce = s == 2 ? 2 : cl&1, cu = (ce&3)/4;
          for (let k = 0;k < 4;k++) {
            const a = k>>1, b = (k&1)*2-1;
            for (let r = 0;r < 3;r++)
              F[k*3+r] = s < 2 ? B[r]+D[r]*z*a+(s ? X[r] : E[r])*h*b : B[r]+D[r]*z*.46+E[r]*h*b+X[r]*h*(a*2-1);
            N.uv[(v+k)*2] = cu+(.004+.992*a)/4;
            N.uv[(v+k)*2+1] = 1-(.5+b*.496)/4
          }
          put(N, v, i, al, rk, rn, B[0], B[1], B[2]);
          qd(N.ix, nq*6, v);
          nq++
        }
      }
      else if (sp > 3) {
        const z = l[9]*S*2.45*(1.+.25*R()), v = nq*4, dr = .10*z;
        for (let k = 0;k < 4;k++) {
          const a = k>>1, b = (k&1)*2-1;
          for (let r = 0;r < 3;r++)
            F[k*3+r] = B[r]+D[r]*z*(a-.2)+E[r]*z*.5*b+X[r]*((a ? -dr : 0)+(k == 0 || k == 3 ? .09 : -.09)*z);
          N.uv[(v+k)*2] = u0+(.004+.992*a)/4;
          N.uv[(v+k)*2+1] = v0-(.5+b*.496)/4
        }
        put(N, v, i, al, rk, rn, B[0], B[1], B[2]);
        qd(N.ix, nq*6, v);
        nq++
      }
      else {
        const z = l[9]*S*1.95*(1.+.25*R())*(sp == 1 ? 1.12 : 1.), v = nq*4, h = z*.5, fo = (.16+.26*R())*h, dr = (.10+.28*R())*h;
        for (let r = 0;r < 3;r++) {
          const m_ = B[r]+D[r]*h*.55;
          F[r] = m_-D[r]*h;
          F[3+r] = m_-E[r]*h+X[r]*fo;
          F[6+r] = m_+E[r]*h+X[r]*fo;
          F[9+r] = m_+D[r]*h-X[r]*dr
        }
        N.uv.set([u0+.001,v0-.125,u0+.125,v0-.001,u0+.125,v0-.249,u0+.249,v0-.125], v*2);
        put(N, v, i, al, rk, rn, B[0], B[1], B[2]);
        const e = nq*6;
        N.ix[e] = v;
        N.ix[e+1] = v+1;
        N.ix[e+2] = v+3;
        N.ix[e+3] = v;
        N.ix[e+4] = v+3;
        N.ix[e+5] = v+2;
        nq++
      }
    }
    // twigs: thin strips along the drawn ones, so leaves hang on something
    for (let j = 0;j < TW;j++) {
      const t = Y.T[j == 0 ? 0 : (st+j)%NT], s = j == 0 && pine ? 0 : 3;
      at(t[0], t[1], t[2], B);
      at(t[6], t[7], t[8], X);
      for (let r = 0;r < 3;r++) D[r] = X[r]-B[r];
      const l = Math.hypot(D[0], D[1], D[2])*1.02;
      unit(D);
      E[0] = nx;
      E[1] = ny;
      E[2] = nz;
      cross(E, D, E);
      unit(E);
      const v = nq*4, h = Math.max(2.2, (t[9]+t[10])*.6)*S*1.3;
      for (let k = 0;k < 4;k++) {
        const a = k>>1, b = (k&1)*2-1;
        for (let r = 0;r < 3;r++) F[k*3+r] = B[r]+D[r]*l*a+E[r]*h*b*(1-.5*a);
        N.uv[(v+k)*2] = (3+.01+.98*a)/4;
        N.uv[(v+k)*2+1] = 1-(.5+b*.085)/4
      }
      put(N, v, i, a_, 0, 128, B[0], B[1], B[2]);
      for (let k = 0;k < 4;k++) N.c[(v+k)*4+3] = 255;
      qd(N.ix, nq*6, v);
      nq++
    }
  }
  const near = nq ? {
    p:N.p.slice(0, nq*16),n:N.n.slice(0, nq*16),uv:N.uv.slice(0, nq*8),c:N.c.slice(0, nq*16),pv:N.pv.slice(0, nq*16),
    w:N.w.slice(0, nq*16),ix:N.ix.slice(0, nq*6)
  } : null
  return{p,n,uv,c,pv,w,i0:i0.slice(0, a0),i1,s1:i1.slice(0, m.ni1+n2*6),s2:i1.slice(0, m.ni1+n3*6),near}
}
if (typeof window === 'undefined' && typeof self !== 'undefined' && self.postMessage)
  self.onmessage = async e => {
    const{base,list} = e.data;
    try{
      const[J,LY,raw] = await Promise.all([fetch(base+'trees.json').then(r => r.json()),fetch(base+'leaf_l.json').then(r => r.json()),unpak(e.data.raw)]),
        buf = unzip(raw, J);
      for (const i of list) {
        const t = tree(J[i], buf, LY), b = [];
        for (const k in t)
          if (t[k] && t[k].buffer) b.push(t[k].buffer); else if (t[k])
            for (const q in t[k]) b.push(t[k][q].buffer);
        self.postMessage({i,t}, b)
      }
    }catch(x){self.postMessage({err:String(x && x.stack || x)})}
  }
