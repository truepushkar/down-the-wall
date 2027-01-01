// places the plants in the background and unpacks the two ground pictures. in: {wall, ground, trees, mats: [colour, normal]: addresses}, out: see place() in plants_place.js
import {place} from './plants_place.js'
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
// the small copy, stretched; tex.js writes the full rows over it later
const pic = async u => createImageBitmap(await(await fetch(u)).blob(), {premultiplyAlpha:'none',colorSpaceConversion:'none'}),
  pixels = async u => {
    const b = await pic(u).catch(() => pic(u.replace('/lo/', '/'))), w = 1024, h = b.height*w/b.width, c = new OffscreenCanvas(w,h),
      g = c.getContext('2d', {willReadFrequently:true});
    g.imageSmoothingQuality = 'high';
    g.drawImage(b, 0, 0, w, h);
    return new Uint8Array(g.getImageData(0, 0, w, h).data.buffer)
  }
onmessage = async e => {
  const d = e.data, t = performance.now(), L = [], tex = Promise.all(d.mats.map(pixels));
  let trees = null
  // the forest's trees as a coarse map: x, z as 16 bits over 4096 m, 10 bytes each. Anything unexpected = no map
  try{
    const b = d.trees;
    if (b.byteLength%10 == 0 && b.byteLength > 1e5) {
      const v = new DataView(b);
      trees = new Uint8Array(1024*1024);
      for (let o = 0;o < b.byteLength;o += 10) {
        const i = v.getUint16(o, true)>>6, j = v.getUint16(o+2, true)>>6;
        if (trees[j*1024+i] < 255) trees[j*1024+i]++
      }
    }
  }catch(x){}
  let l = performance.now();
  const o = place({...d,trees}, n => {
    const q = performance.now();
    L.push(n+' '+Math.round(q-l));
    l = q
  });
  o.tex = await tex;
  o.trees = trees;
  o.log = L.join(', ')+(trees ? '' : ', no trees');
  o.ms = Math.round(performance.now()-t)
  postMessage(o, [
    o.buf.buffer,o.ck.buffer,...o.tex.map(x => x.buffer),...o.tops.map(x => x.buffer),
    ...o.vines.flatMap(v => [v.p.buffer,v.n.buffer,v.t.buffer,v.i.buffer]),
    ...Object.values(o.SP).map(x => x.ck.buffer)
  ])
}
