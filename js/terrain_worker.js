import{maps}from'./pak.js'
import{MOVED,raise,distances}from'./route_check.js'
import{half}from'./terrain_thin.js'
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
const chain = (d,n,cell,al) => {
  const L = [];
  while (n > 1) {
    d = half(d, n, n, cell*2, al);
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
