import{maps}from'./pak.js'
import{MOVED,raise,distances}from'./route_check.js'
{
  const f = self.fetch.bind(self);
  self.fetch = async(...a) => {
    for (let k = 0;;k++)
      try{return await f(...a)}catch(e){
        if (k > 2) throw e;
        await new Promise(q => setTimeout(q, 300<<k))
      }
  }
}
// unpacks the height maps away from the page's own thread: packed maps (pak.js) -> metres, plus coarser copies that keep the crests.
// half the size. A plain average cuts 5-20 m off a sharp ridge, and the trees that stand on it hang in the air: where the land is convex the highest neighbour wins.
// al: sample j of the result lies exactly on sample 2j (grid vertices), otherwise between 2j and 2j+1
const half = (d,n,cell,al) => {
  const h = n>>1, T = new Float32Array(h*n), X = new Float32Array(h*n), B = new Float32Array(h*h), M = new Float32Array(h*h)
  if (al) {
    for (let y = 0;y < n;y++) {
      const o = y*n, q = y*h;
      for (let x = 0;x < h;x++) {
        const c = d[o+2*x], a = d[o+(x ? 2*x-1 : 0)], b = d[o+2*x+1];
        T[q+x] = .5*c+.25*(a+b);
        const m = a > b ? a : b;
        X[q+x] = m > c ? c+.2*(m-c) : c
      }
    }
    for (let y = 0;y < h;y++) {
      const c = 2*y*h, a = (y ? 2*y-1 : 0)*h, b = (2*y+1)*h, q = y*h;
      for (let x = 0;x < h;x++) {
        B[q+x] = .5*T[c+x]+.25*(T[a+x]+T[b+x]);
        const u = X[a+x], v = X[b+x], w = X[c+x];
        const m = u > v ? u : v;
        M[q+x] = m > w ? w+.2*(m-w) : w
      }
    }
  }
  else {
    for (let y = 0;y < n;y++) {
      const o = y*n, q = y*h;
      for (let x = 0;x < h;x++) {
        const a = d[o+2*x], b = d[o+2*x+1];
        T[q+x] = .375*(a+b)+.125*(d[o+(x ? 2*x-1 : 0)]+d[o+Math.min(n-1, 2*x+2)]);
        X[q+x] = a > b ? a : b
      }
    }
    for (let y = 0;y < h;y++) {
      const a = 2*y*h, b = a+h, c = (y ? 2*y-1 : 0)*h, e = Math.min(n-1, 2*y+2)*h, q = y*h;
      for (let x = 0;x < h;x++) {
        B[q+x] = .375*(T[a+x]+T[b+x])+.125*(T[c+x]+T[e+x]);
        const u = X[a+x], v = X[b+x];
        M[q+x] = u > v ? u : v
      }
    }
  }
  const o = new Float32Array(h*h), k = 1/(.10*cell);
  for (let y = 0;y < h;y++) {
    const u = y ? -h : 0, v = y < h-1 ? h : 0;
    for (let x = 0;x < h;x++) {
      const q = y*h+x, b = B[q], l = x ? q-1 : q, r = x < h-1 ? q+1 : q;
      let c = (b-Math.min(.5*(B[l]+B[r]), .5*(B[q+u]+B[q+v]), .5*(B[(x ? u-1 : u)+q]+B[(x < h-1 ? v+1 : v)+q]), .5*(B[(x < h-1 ? u+1 : u)+q]+B[(x ? v-1 : v)+q])))*k;
      c = c < 0 ? 0 : c > 1 ? 1 : c;
      o[q] = b+(M[q]-b)*c
    }
  }
  return o
}
const chain = (d,n,cell,al) => {
  const L = [];
  while (n > 1) {
    d = half(d, n, cell*2, al);
    n >>= 1;
    cell *= 2;
    L.push({data:d,width:n,height:n})
  }
  return L
}
const f32 = new Float32Array(1), i32 = new Int32Array(f32.buffer),
  hf = v => {
    f32[0] = v;
    const x = i32[0], s = x>>>16&0x8000;
    let e = (x>>>23&255)-112, m = x&0x7fffff;
    if (e <= 0) return e < -9 ? s : s|((m|0x800000)>>(14-e));
    return s|Math.min(0x7bff, (e<<10)+(m+0x1000>>13))
  }
const metres = async(u,n,a,b) => {
  const[q] = await maps(u), H = new Float32Array(q.length);
  for (let i = 0;i < H.length;i++) H[i] = q[i]*a+b;
  return H
}
const jobs = {
  near:async u => {
    const H = await metres(u, 2048, .03, -100);
    if (MOVED) raise(H);
    return{L:[{data:H,width:2048,height:2048}],V:chain(H, 2048, 2, true)}
  },
  mid:async u => {
    const H = await metres(u, 1024, .15, -200);
    return{L:[{data:H,width:1024,height:1024},...chain(H, 1024, 12)]}
  },
  far:async u => {
    const H = await metres(u, 1024, .15, -200);
    return{L:[{data:H,width:1024,height:1024},...chain(H, 1024, 24)]}
  },
  field:async u => {
    const[r,g,d,w] = await maps(u);
    if (MOVED) distances(w);
    const o = new Uint16Array(1024*1024*4), dist = new Float32Array(w.length);
    for (let i = 0;i < w.length;i++) dist[i] = w[i]*.25
    const bl = (m,n,x,y,s) => {
      let u = (x+.5)/s-.5, v = (y+.5)/s-.5;
      u = u < 0 ? 0 : u > n-1.001 ? n-1.001 : u;
      v = v < 0 ? 0 : v > n-1.001 ? n-1.001 : v;
      const i = u|0, j = v|0, f = u-i, h = v-j, k = j*n+i;
      return(m[k]*(1-f)+m[k+1]*f)*(1-h)+(m[k+n]*(1-f)+m[k+n+1]*f)*h
    }
    for (let y = 0, k = 0;y < 1024;y++)
      for (let x = 0;x < 1024;x++,k += 4) {
        o[k] = hf(r[y*1024+x]*.5-200);
        o[k+1] = hf(bl(g, 256, x, y, 4)*.5-200);
        o[k+2] = hf(bl(d, 256, x, y, 4)/255);
        o[k+3] = hf(bl(w, 512, x, y, 2)*.25)
      }
    return{L:[{data:o,width:1024,height:1024}],dist}
  }
}
onmessage = async e => {
  const{id,kind,url} = e.data;
  try{
    const o = await jobs[kind](url);
    postMessage({id,o}, [...o.L,...(o.V || [])].map(l => l.data.buffer).concat(o.dist ? [o.dist.buffer] : []))
  }catch(x){postMessage({id,err:String(x && x.stack || x)})}
}
