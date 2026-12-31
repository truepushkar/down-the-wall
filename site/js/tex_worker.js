// fetches and unpacks one full picture away from the page and cuts it into strips the graphics card can swallow in a millisecond.
// in: {i, u address without ending, flip, max width (0 = as it is)}  out: {i,w,h,full,S:[strips from row 0 up]} or {i,err}. AVIF first, the webp of the same name where a browser cannot read it
const O = {premultiplyAlpha:'none',colorSpaceConversion:'none'};
let avif = 1
const get = async u => {
  for (let k = 0;;k++)
    try{
      const r = await fetch(u);
      if (r.status > 399 && r.status < 500) return null;
      if (!r.ok) throw 0;
      return await r.arrayBuffer()
    }catch(e){
      if (k > 1) return null;
      await new Promise(q => setTimeout(q, 500<<k))
    }
}
const one = async({i,u,flip,max}) => {
  const o = flip ? {...O,imageOrientation:'flipY'} : O;
  let b = null
  for (const x of avif ? ['avif','webp'] : ['webp']) {
    const d = await get(u+'.'+x);
    if (d)
      try{
        b = await createImageBitmap(new Blob([d],{type:'image/'+x}), o);
        break
      }catch(e){
        if (x == 'avif') avif = 0
      }
  }
  if (!b) return postMessage({i,err:1});
  let full = 1
  if (max && b.width > max) {
    const c = await createImageBitmap(b, {...O,resizeWidth:max,resizeHeight:Math.round(b.height*max/b.width),resizeQuality:'medium'});
    b.close();
    b = c;
    full = 0
  }
  const w = b.width, h = b.height, n = Math.max(16, 2**Math.floor(Math.log2(131072/w))), S = [];
  for (let y = 0;y < h;y += n) S.push(await createImageBitmap(b, 0, y, w, Math.min(n, h-y), O));
  b.close();
  postMessage({i,w,h,n,full,S}, S)
}
let q = Promise.resolve();
onmessage = e => {q = q.then(() => one(e.data)).catch(() => postMessage({i:e.data.i,err:1}))}
