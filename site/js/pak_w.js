// a worker of pak.js: opens the packed tree places and the packed models and hands back the plain file
import{unpak}from'./pak.js'
// trees: 10 bytes each. Inside a cell they come sorted; mixed again here, because the far ones are left out from the end of a cell
function place(b) {
  const c0 = b.subarray(0, 4096), cn = i => b[4096+i]|b[8192+i]<<8;
  let n = 0, a = 0, nn = 0;
  for (let i = 0;i < 4096;i++) {
    n += cn(i);
    if (!c0[i]) nn += cn(i)
  }
  const o = new Uint8Array(n*10), d = new DataView(o.buffer), s = k => b.subarray(12288+k*n, 12288+k*n+n),
    [lo,z0,z1,m,sz,ti,l0,l1,dn] = [0,1,2,3,4,5,6,7,8].map(s), rt = b.subarray(12288+9*n);
  let sd = 20261
  const R = () => {
    sd = Math.imul(sd^sd>>>15, 2246822519)+0x9e3779b9|0;
    return((sd^sd>>>13)>>>0)/4294967296
  }
  for (let k = 0;k < 3;k++)
    for (let c = 0;c < 4096;c++)
      if (c0[c] == k) {
        const N = cn(c), G = k ? k*4 : 1, S = 1024/G, P = new Uint16Array(N);
        let q = 0;
        for (let i = 0;i < N;i++) {
          const j = i*R()+R()|0;
          P[i] = P[j];
          P[j] = i
        }
        for (let i = 0;i < N;i++) {
          const j = a+i, p = (a+P[i])*10;
          q += z0[j]|z1[j]<<8;
          const st = q/S|0;
          d.setUint16(p, (c&63)*1024+st*128+lo[j]*G+(G>>1), true);
          d.setUint16(p+2, (c>>6)*1024+q%S*G+(G>>1), true);
          o[p+4] = m[j];
          o[p+5] = k ? sz[j]*6 : sz[j];
          o[p+6] = k ? R()*256 : rt[j];
          o[p+7] = k ? ti[j]*17 : ti[j];
          o[p+8] = l0[j]|l1[j]<<4;
          o[p+9] = dn[j]
        }
        a += N
      }
  return o.buffer
}
function glb(b) {
  const v = new DataView(b.buffer,b.byteOffset), n = v.getUint32(0, true), hl = v.getUint32(4, true),
    t = (o,l) => JSON.parse(new TextDecoder().decode(b.slice(o, o+l))), J = t(8, n), H = t(8+n, hl), S0 = 8+n+hl, O = 28+n,
    r = new ArrayBuffer(O+H.n), r8 = new Uint8Array(r), dv = new DataView(r), A = {}, zero = new Uint8Array(1<<17);
  dv.setUint32(12, n, true);
  r8.set(b.subarray(8, 8+n), 20)
  const st = (k,m) => {
      const o = H.s[k];
      if (o < 0) return zero;
      const a = A[k] || 0;
      A[k] = a+m;
      return b.subarray(S0+o+a, S0+o+a+m)
    },
    view = i => {
      const a = J.accessors[i], w = J.bufferViews[a.bufferView], c = {5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array}[a.componentType];
      return new c(r,O+w.byteOffset,w.byteLength/c.BYTES_PER_ELEMENT)
    }
  for (const me of J.meshes)
    for (const p of me.primitives) {
      const I = view(p.indices), nt = I.length/3, nv = J.accessors[p.attributes.POSITION].count, x = new Uint16Array(nv+1),
        y = new Uint16Array(nv+1), L = [0,1,2].map(k => [st('i'+k+'l', nt),st('i'+k+'h', nt)]);
      let h = -1
      for (let i = 0, q = 0;i < nt;i++)
        for (let k = 0;k < 3;k++,q++) {
          const w = h+1-(L[k][0][i]|L[k][1][i]<<8);
          I[q] = w;
          if (w > h) {
            h = w;
            x[w+1] = k ? I[q-1]+1 : w;
            y[w+1] = k > 1 ? I[q-2]+1 : x[w+1]
          }
        }
      for (const k in p.attributes) {
        const a = view(p.attributes[k]), m = a.length/nv, s = H.q[k] || 1, T = new Int32Array(nv+1);
        for (let c = 0;c < m;c++) {
          const l = st(k+c+'l', nv), h = st(k+c+'h', nv);
          for (let j = 0, q = c;j < nv;j++,q += m) {
            const z = l[j]|h[j]<<8;
            a[q] = (T[j+1] = (T[x[j+1]]+T[y[j+1]]>>1)+(z>>>1^-(z&1)))*s
          }
        }
      }
    }
  let o = S0+H.e;
  for (const i of H.r) {
    const w = J.bufferViews[i];
    r8.set(b.subarray(o, o+w.byteLength), O+w.byteOffset);
    o += w.byteLength
  }
  return r
}
self.onmessage = async e => {
  const{i,k,u} = e.data;
  try{
    const b = (k == 'glb' ? glb : place)(await unpak(u));
    postMessage({i,b}, [b])
  }catch(x){postMessage({i,err:String(x && x.stack || x)})}
}
