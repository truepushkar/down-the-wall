// lays the wall in the background: message in = {ground, gaps, AJ}, message out = typed arrays, transferred
import {generate} from './wall_gen.js'
import {timber} from './wall_wood.js'
import {arms,route} from './wall_far.js'
onmessage = async e => {
  const lamps = e.data.festival ? [] : null
  const t = performance.now(), {I,S,org,put,DR} = generate({...e.data,lamps}), wd = timber(put), out = {org,lamps,cats:[],shells:[],far:[],arms:[],wood:[],DR}, T = []
  const sph = (p,n) => {
    let a = [1e9,1e9,1e9], b = [-1e9,-1e9,-1e9];
    for (let i = 0;i < n;i++)
      for (let k = 0;k < 3;k++) {
        const v = p[i*3+k];
        if (v < a[k]) a[k] = v;
        if (v > b[k]) b[k] = v
      }
    const c = [(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
    let r = 0;
    for (let i = 0;i < n;i++)
      r = Math.max(r, (p[i*3]-c[0])**2+(p[i*3+1]-c[1])**2+(p[i*3+2]-c[2])**2);
    return[...c,Math.sqrt(r)]
  }
  I.forEach(l => out.cats.push(l.map(q => {
    if (!q) return null;
    const r = {n:q.n,p:q.p.out(),q:q.q.out(),b:q.b.out(),c:q.c.out(),d:q.d.out()};
    r.s = sph(r.p, r.n);
    r.s[3] += .7;
    T.push(r.p.buffer, r.q.buffer, r.b.buffer, r.c.buffer, r.d.buffer);
    return r
  })))
  const pack = L => s => {
    const r = {o:s.o,p:s.p.out(),k:s.k.out(),t:s.t.out(),c:s.c.out(),ix:{},sp:{}};
    for (const k in s.ix) {
      const a = r.ix[k] = new Uint32Array(s.ix[k]);
      T.push(a.buffer);
      const q = new Float32Array(a.length*3);
      for (let i = 0;i < a.length;i++) {
        q[i*3] = r.p[a[i]*3];
        q[i*3+1] = r.p[a[i]*3+1];
        q[i*3+2] = r.p[a[i]*3+2]
      }
      r.sp[k] = sph(q, a.length)
    }
    T.push(r.p.buffer, r.k.buffer, r.t.buffer, r.c.buffer);
    L.push(r)
  }
  S.forEach(pack(out.shells));
  wd.forEach(pack(out.wood));
  route(240).forEach(pack(out.far));
  arms(e.data.AP).forEach(pack(out.arms))
  out.ms = Math.round(performance.now()-t);
  postMessage(out, T)
}
