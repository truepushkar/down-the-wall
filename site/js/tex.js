// scanned surfaces: load(id) -> {c:albedo (sRGB), n: rg normal, b roughness, a height .25..1}. Cached, repeat, mipmaps, anisotropy.
import * as T from 'three'
const L = new T.ImageBitmapLoader().setOptions({imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'}), M = new Map()
// The page opens with a small copy of every picture (assets/lo: a quarter of the size, averaged exactly like the mips). sharpen() brings the full ones afterwards
const REG = [], LO = u => u.replace('assets/', 'assets/lo/'), ID = u => u.replace(/^assets\/|\.webp$/g, '')
const one = (u,srgb) => {
  if (M.has(u)) return M.get(u);
  let full = 0;
  const p = L.loadAsync(LO(u)).catch(() => {
    full = 1;
    return L.loadAsync(u)
  }).then(b => {
    const t = new T.Texture(b);
    t.flipY = false;
    t.premultiplyAlpha = false;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.anisotropy = 8;
    t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
    t.needsUpdate = true;
    REG.push({id:ID(u),t,flip:1,full});
    return t
  });
  M.set(u, p);
  return p
}
export const load = async id => {
  const[c,n] = await Promise.all([one(`assets/tex/${id}_c.webp`, 1),one(`assets/tex/${id}_n.webp`, 0)]);
  return{c,n}
}
export const image = (u,srgb=true) => one(u, srgb)
// a layer of an array texture that was filled from the small copy of picture id ('terrain/g0_c'): the full rows are written over it. Pictures taller than the array go on in the next layer
export const layer = (id,t,z) => REG.push({id,t,z})
// what is closest to the eye comes first
const ORDER = [
  'wall/bricks','wall/grit','rider/rider_c','rider/rider_n','rider/bike','rider/rider','plants/mat',
  'plants/leaf','forest/leaf1','tex/bark','tex/tree_bark','terrain/g0','terrain/g1','terrain/g','forest/',
  'tex/forest','terrain/','tex/floor','tex/castle_brick','tex/medieval','towers/'
]
// sharpen({R}) after the menu is open: one full picture after another is fetched and unpacked in a worker, sent to the graphics card in strips (budget = milliseconds of a frame), gets its mips in a frame of its own and takes the place of the small one.
// max = greatest width (weak card: 1024), order = beginnings of names. Resolves when all is done; a picture that does not arrive stays small. Can be called again with a greater max. .stop() ends it early
export function sharpen({R,order=ORDER,budget=2,max=0,onProgress}={}) {
  const gl = R.getContext(), st = R.state, G2 = gl.TEXTURE_2D, GA = gl.TEXTURE_2D_ARRAY,
    rank = r => {
      const i = order.findIndex(p => r.id.startsWith(p));
      return i < 0 ? order.length : i
    },
    A = REG.filter(r => !r.full && !(r.got && max && r.got >= max)).map((r,i) => [rank(r),i,r]).sort((a,b) => a[0]-b[0] || a[1]-b[1]).map(a => a[2]),
    n = A.length
  let stop = 0;
  const run = new Promise(ok => {
    if (!n) return ok(0);
    let W, sent = 0, fly = 0, done = 0, bad = 0, j = null, gs = 0;
    const Q = [], end = () => {
      stop = 1;
      W?.terminate();
      for (const x of[j,...Q]) x?.S?.forEach(b => b.close());
      if (j?.x) gl.deleteTexture(j.x);
      ok(bad)
    }
    try{W = new Worker(new URL('./tex_worker.js',import.meta.url),{type:'module'})}catch(e){return ok(n)}
    W.onerror = () => {
      bad = n-done;
      end()
    }
    const ask = () => {
        while (sent < n && fly < 3) {
          const r = A[sent];
          W.postMessage({i:sent++,u:new URL('../assets/'+r.id,import.meta.url).href,flip:r.flip,max:r.z === undefined ? max : 0});
          fly++
        }
      },
      next = () => {
        j = null;
        fly--;
        done++;
        try{onProgress?.(done, n)}catch(e){}
        ask()
      }
    const open = () => {
      st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      st.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      st.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    }
    // an array gets its mips once, after its last layer
    const mips = (r,P) => {
      if (!P.__webglTexture || A.some((q,i) => i > j.i && q.t == r.t)) return;
      st.bindTexture(GA, P.__webglTexture);
      gl.generateMipmap(GA);
      st.unbindTexture()
    }
    // one small piece of work; true = enough for this frame
    const work = () => {
      const r = A[j.i], t = r.t, P = R.properties.get(t);
      if (j.err) {
        bad++;
        if (r.z !== undefined) mips(r, P);
        next();
        return
      }
      if (r.z !== undefined) {
        if (!P.__webglTexture) {
          R.initTexture(t);
          return true
        }
        if (j.k < j.S.length) {
          const b = j.S[j.k], y = j.k*j.n, H = t.image.height;
          open();
          st.bindTexture(GA, P.__webglTexture);
          gl.texSubImage3D(GA, 0, 0, y%H, r.z+Math.floor(y/H), b.width, b.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, b);
          st.unbindTexture();
          b.close();
          j.k++;
          return
        }
        if (!gs) {
          gs = 1;
          return true
        }
        gs = 0;
        r.full = 1;
        mips(r, P);
        next();
        return true
      }
      if (!j.x) {
        if (!P.__webglTexture) R.initTexture(t);
        const x = j.x = gl.createTexture(),
          w = v => v == T.RepeatWrapping ? gl.REPEAT : v == T.MirroredRepeatWrapping ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE,
          p = (a,b) => gl.texParameteri(G2, a, b), e = gl.getExtension('EXT_texture_filter_anisotropic');
        st.bindTexture(G2, x);
        gl.texStorage2D(G2, Math.floor(Math.log2(Math.max(j.w, j.h)))+1, t.colorSpace == T.SRGBColorSpace ? gl.SRGB8_ALPHA8 : gl.RGBA8, j.w, j.h);
        p(gl.TEXTURE_WRAP_S, w(t.wrapS));
        p(gl.TEXTURE_WRAP_T, w(t.wrapT));
        p(gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        p(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        if (e)
          gl.texParameterf(G2, e.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(t.anisotropy, R.capabilities.getMaxAnisotropy()));
        st.unbindTexture();
        return true
      }
      if (j.k < j.S.length) {
        const b = j.S[j.k];
        open();
        st.bindTexture(G2, j.x);
        gl.texSubImage2D(G2, 0, 0, j.k*j.n, gl.RGBA, gl.UNSIGNED_BYTE, b);
        st.unbindTexture();
        b.close();
        j.k++;
        return
      }
      if (!gs) {
        gs = 1;
        return true
      }
      gs = 0
      st.bindTexture(G2, j.x);
      gl.generateMipmap(G2);
      st.unbindTexture();
      const old = P.__webglTexture;
      P.__webglTexture = j.x;
      gl.deleteTexture(old);
      r.got = j.w;
      r.full = j.full;
      next();
      return true
    }
    const go = () => {
      if (stop || gl.isContextLost()) return end();
      const t0 = performance.now();
      try{
        for (;;) {
          if (!j) {
            j = Q.shift();
            if (!j) break;
            j.k = 0
          }
          if (work() || performance.now()-t0 > budget) break
        }
      }catch(e){
        console.warn('sharpen', e.message);
        bad = n-done;
        return end()
      }
      if (done == n) return end();
      requestAnimationFrame(go)
    }
    W.onmessage = e => Q.push(e.data);
    ask();
    requestAnimationFrame(go)
  });
  run.stop = () => {stop = 1};
  return run
}
export const GLSL = `
vec3 nx(vec4 n,float k){vec3 t=vec3((n.xy*2.-1.)*k,0.);t.z=sqrt(max(.04,1.-dot(t.xy,t.xy)));return t;}      // unpack a scan normal, k = strength
float ht(vec4 n){return (n.a-.25)/.75;}
// repeat-free tiling for natural ground (not for bricks): three rotated copies blended by height
void hexT(sampler2D c,sampler2D n,vec2 uv,out vec3 A,out vec4 B){vec2 dx=dFdx(uv),dy=dFdy(uv);mat2 S=mat2(1.,0.,.57735,1.1547);vec2 q=S*uv*1.4,b=floor(q);vec3 f=vec3(fract(q),0.);f.z=1.-f.x-f.y;vec3 w;vec2 v1,v2,v3;if(f.z>0.){w=vec3(f.z,f.y,f.x);v1=b;v2=b+vec2(0,1);v3=b+vec2(1,0);}else{w=vec3(-f.z,1.-f.y,1.-f.x);v1=b+vec2(1,1);v2=b+vec2(1,0);v3=b+vec2(0,1);}
 vec4 N[3];vec3 C[3];vec2 V[3];V[0]=v1;V[1]=v2;V[2]=v3;vec3 h;for(int i=0;i<3;i++){vec2 r=h22(V[i]+3.1);float a=r.x*6.283,s=sin(a),k=cos(a);mat2 R=mat2(k,s,-s,k);vec2 u=R*uv+r*7.;N[i]=textureGrad(n,u,R*dx,R*dy);C[i]=textureGrad(c,u,R*dx,R*dy).rgb;vec2 t=N[i].xy*2.-1.;N[i].xy=(transpose(R)*t)*.5+.5;h[i]=N[i].a;}
 w=pow(max(w,0.),vec3(3.))*(.15+h);w/=w.x+w.y+w.z;A=C[0]*w.x+C[1]*w.y+C[2]*w.z;B=N[0]*w.x+N[1]*w.y+N[2]*w.z;}
`
