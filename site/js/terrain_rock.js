// Small relief of the land: jointed granite blocks, ledges, stones in the litter, humps of soil. The same function runs on the graphics card (GLSL: relief()) and on the processor (makeRelief()),
// with whole-number hashes, so trees, plants and boulders stand on what is drawn. Input: place, height and slope of the 2 m map, distance to the wall. Output: x = metres to add, y = 1 rock .. 0 soil, z = number of the block 0..1.
// gaps: [x,z,cos,sin,half length] of the holes in the wall: only there may the relief come right up to the axis
export const reliefGLSL = (LAKE,gaps) => `
uvec2 pc(ivec2 p,uint s){uvec2 v=uvec2(p)+uvec2(s*7919u,s*104729u);v=v*1664525u+1013904223u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;return v;}
float r1(ivec2 p,uint s){return float(pc(p,s).x>>8u)/16777216.;}
vec4 r4(ivec2 p,uint s){uvec2 v=pc(p,s);return vec4(v&65535u,v>>16u)/65536.;}
float vn(vec2 p,uint s){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);ivec2 q=ivec2(i);return mix(mix(r1(q,s),r1(q+ivec2(1,0),s),f.x),mix(r1(q+ivec2(0,1),s),r1(q+ivec2(1,1),s),f.x),f.y);}
// nearest block of rock in space: random numbers of the block, the place inside it, distance to the joint (in blocks)
vec4 vor(vec3 p,uint s,float ji,out vec3 dl,out float e){vec3 b=floor(p);ivec3 q=ivec3(b);float a=99.,c=99.;vec4 o=vec4(0.);dl=vec3(0.);for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec4 r=r4(q.xz+ivec2(i,j),uint(q.y+k+4096)*13u+s);vec3 v=p-b-vec3(i,k,j)-.5-(r.xyz-.5)*ji;v*=v;float d=dot(v,v);if(d<a){c=a;a=d;o=r;dl=p-b-vec3(i,k,j)-.5-(r.xyz-.5)*ji;}else if(d<c)c=d;}e=sqrt(sqrt(c))-sqrt(sqrt(a));return o;}
// how far the rock stands above (+) or below (-) the soil
float rockLift(vec2 w,float sl){return mix(-2.5,1.35,smoothstep(.52,1.22,sl+(vn(w*.043,1u)-.5)*.95+(vn(w*.17,2u)-.5)*.34));}
float gapK(vec2 w){float k=0.;${gaps.map(g=>`{vec2 d=w-vec2(${g[0].toFixed(3)},${g[1].toFixed(3)});k=max(k,(1.-smoothstep(${(g[4]-2.6).toFixed(3)},${(g[4]-.9).toFixed(3)},abs(d.x*${g[3].toFixed(5)}-d.y*${g[2].toFixed(5)})))*(1.-smoothstep(9.,14.,abs(d.x*${g[2].toFixed(5)}+d.y*${g[3].toFixed(5)}))));}`).join('')}return k;}
vec3 relief(vec2 w,float h,vec2 g,float D,float tx){
 if(D>330.)return vec3(0.);float fd=smoothstep(4.05,6.0,D),gk=D<16.?gapK(w):0.;fd=max(fd,gk)*(1.-smoothstep(230.,330.,D));
 float sl=length(g),st=smoothstep(.45,1.05,sl),ms=min(sl,2.4+3.6*gk),nl=sqrt(1.+ms*ms),lk=1.-smoothstep(.7,2.3,abs(h-${LAKE.toFixed(4)}-.1));
 float so=(vn(w*.52,3u)-.5)*.40+(tx<.4?(vn(w*1.55,4u)-.5)*.13:0.),lift=rockLift(w,sl)+lk*.9,r=-9.,id=.5;
 if(lift>-2.2){
  vec3 W=vec3(w.x*.857+w.y*.515,h,w.y*.857-w.x*.515),dl;W.y+=W.x*.22-W.z*.13;                                // joints and beds run in one direction over the whole mountain, a little tilted
  vec3 wa=vec3(vn(w*.23,21u)+vn(vec2(W.x,h)*.21,26u),vn(w*.19,27u)*2.,vn(w*.23,22u)+vn(vec2(W.z,h)*.21,28u))-1.;float e;vec4 ra=vor((W+wa*1.5)/vec3(4.7,3.0,3.5),5u,.86,dl,e);id=ra.w;
  float d=(ra.x-.52)*1.75*nl*.62+dot(ra.yzw-.5,dl)*2.1-.40*nl*(1.-smoothstep(0.,.075,e));                     // big blocks: own depth, own tilt, open joints
  float q=(W.y+wa.y*1.3+vn(w*.06,29u)*7.)/5.3,i=floor(q),f=q-i,rl=r1(ivec2(int(i),7),30u);d+=5.3*(smoothstep(.55,.90,f)-f)*st*rl*rl*.75*smoothstep(.25,.65,vn(w*.075+i*3.7,31u));    // here and there a long ledge
  vec4 rb=vor((W+wa*.6+ra.xyz*9.)/vec3(1.55,1.0,1.25),7u,.88,dl,e);float wb=smoothstep(.30,.62,vn(vec2(w.x+h*.6,w.y-h*.5)*.13,25u));d+=((rb.x-.5)*.62*nl*.62+dot(rb.yzw-.5,dl)*.55-.13*nl*(1.-smoothstep(0.,.10,e)))*wb;      // broken into smaller ones, or left as a clean slab
  if(tx<.4){vec4 rc=vor((W+ra.zxy*5.)/vec3(.60,.42,.50),9u,.88,dl,e);d+=((rc.x-.5)*.17+dot(rc.yzw-.5,dl)*.15-.04*(1.-smoothstep(0.,.14,e)))*wb*(.35+.65*rb.w);}
  r=d+lift;r=mix(r,min(r,.2),gk);}
 // loose stones in the litter, dense at the water's edge
 {vec2 p=w/1.55,b=floor(p);float pr=mix(mix(.04,.26,smoothstep(.45,.95,sl)),.80,lk);for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec4 rs=r4(ivec2(b)+ivec2(i,j),12u);if(rs.x>pr)continue;vec4 rt=r4(ivec2(b)+ivec2(i,j),13u);float R=mix(.12,.50,rs.y*rs.y),a=rt.z*6.283;vec2 d=(p-b-vec2(i,j)-.5-(rt.xy-.5)*.7)*1.55;d=vec2(d.x*cos(a)+d.y*sin(a),(d.y*cos(a)-d.x*sin(a))*(1.+.7*rs.z));float l=length(d)/R;if(l<1.){float y=so+R*(min(.80*sqrt(1.-l*l),.45+.25*rs.w)-.16)+dot(rs.zw-.5,d)*.5;if(y>r){r=y;id=rs.w;}}}}
 return vec3(max(r,so)*fd,max(smoothstep(-.035,.035,r-so),smoothstep(1.55,2.2,sl)),id);}
`
const im = Math.imul, mix = (a,b,k) => a+(b-a)*k, ss = (a,b,x) => {
  x = (x-a)/(b-a);
  x = x < 0 ? 0 : x > 1 ? 1 : x;
  return x*x*(3-2*x)
}, fl = Math.floor
let hx = 0, hy = 0
const pc = (x,y,s) => {
  x = x+im(s, 7919)|0;
  y = y+im(s, 104729)|0;
  x = im(x, 1664525)+1013904223|0;
  y = im(y, 1664525)+1013904223|0;
  x = x+im(y, 1664525)|0;
  y = y+im(x, 1664525)|0;
  x ^= x>>>16;
  y ^= y>>>16;
  x = x+im(y, 1664525)|0;
  y = y+im(x, 1664525)|0;
  hx = (x^x>>>16)>>>0;
  hy = (y^y>>>16)>>>0
}
const r1 = (x,y,s) => {
  pc(x, y, s);
  return(hx>>>8)/16777216
}, K16 = 1/65536
export const vn = (x,y,s) => {
  const i = fl(x), j = fl(y);
  let f = x-i, g = y-j;
  f = f*f*(3-2*f);
  g = g*g*(3-2*g);
  return mix(mix(r1(i, j, s), r1(i+1, j, s), f), mix(r1(i, j+1, s), r1(i+1, j+1, s), f), g)
}
let vx = 0, vy = 0, vz = 0, ve = 0, o0 = 0, o1 = 0, o2 = 0, o3 = 0
const vor = (x,y,z,s,ji) => {
  const b = fl(x), h = fl(y), d = fl(z), X = x-b-.5, Y = y-h-.5, Z = z-d-.5;
  let a = 99, c = 99;
  for (let k = -1;k <= 1;k++)
    for (let j = -1;j <= 1;j++)
      for (let i = -1;i <= 1;i++) {
        pc(b+i, d+j, (h+k+4096)*13+s);
        const p0 = (hx&65535)*K16, p1 = (hy&65535)*K16, p2 = (hx>>>16)*K16, u = X-i-(p0-.5)*ji, v = Y-k-(p1-.5)*ji, w = Z-j-(p2-.5)*ji, p = u*u, q = v*v, r = w*w, e = p*p+q*q+r*r;
        if (e < a) {
          c = a;
          a = e;
          vx = u;
          vy = v;
          vz = w;
          o0 = p0;
          o1 = p1;
          o2 = p2;
          o3 = (hy>>>16)*K16
        } else if (e < c) c = e
      }
  ve = Math.sqrt(Math.sqrt(c))-Math.sqrt(Math.sqrt(a))
}
export const rockLift = (x,z,sl) => mix(-2.5, 1.35, ss(.52, 1.22, sl+(vn(x*.043, z*.043, 1)-.5)*.95+(vn(x*.17, z*.17, 2)-.5)*.34))
// relief(x,z,h,gx,gz,D,out): out[0] metres to add, out[1] rock
export const makeRelief = (LAKE,gaps) => (x,z,h,gx,gz,D,o) => {
  if (D > 330) {
    o[0] = o[1] = 0;
    return o
  }
  let fd = ss(4.05, 6, D), gk = 0;
  if (D < 16)
    for (const g of gaps) {
      const a = x-g[0], b = z-g[1];
      gk = Math.max(gk, (1-ss(g[4]-2.6, g[4]-.9, Math.abs(a*g[3]-b*g[2])))*(1-ss(9, 14, Math.abs(a*g[2]+b*g[3]))))
    }
  fd = Math.max(fd, gk)*(1-ss(230, 330, D))
  const sl = Math.hypot(gx, gz), st = ss(.45, 1.05, sl), ms = Math.min(sl, 2.4+3.6*gk), nl = Math.sqrt(1+ms*ms),
    lk = 1-ss(.7, 2.3, Math.abs(h-LAKE-.1)), so = (vn(x*.52, z*.52, 3)-.5)*.40+(vn(x*1.55, z*1.55, 4)-.5)*.13,
    lift = rockLift(x, z, sl)+lk*.9;
  let r = -9
  if (lift > -2.2) {
    const X = x*.857+z*.515, Z = z*.857-x*.515, Y = h+X*.22-Z*.13, wx = vn(x*.23, z*.23, 21)+vn(X*.21, h*.21, 26)-1,
      wy = vn(x*.19, z*.19, 27)*2-1, wz = vn(x*.23, z*.23, 22)+vn(Z*.21, h*.21, 28)-1
    vor((X+wx*1.5)/4.7, (Y+wy*1.5)/3, (Z+wz*1.5)/3.5, 5, .86);
    const a0 = o0, a1 = o1, a2 = o2;
    let d = (o0-.52)*1.75*nl*.62+((o1-.5)*vx+(o2-.5)*vy+(o3-.5)*vz)*2.1-.40*nl*(1-ss(0, .075, ve))
    const q = (Y+wy*1.3+vn(x*.06, z*.06, 29)*7)/5.3, i = fl(q), f = q-i, rl = r1(i, 7, 30);
    d += 5.3*(ss(.55, .90, f)-f)*st*rl*rl*.75*ss(.25, .65, vn(x*.075+i*3.7, z*.075+i*3.7, 31))
    vor((X+wx*.6+a0*9)/1.55, Y+wy*.6+a1*9, (Z+wz*.6+a2*9)/1.25, 7, .88);
    const wb = ss(.30, .62, vn((x+h*.6)*.13, (z-h*.5)*.13, 25)), b3 = o3;
    d += ((o0-.5)*.62*nl*.62+((o1-.5)*vx+(o2-.5)*vy+(o3-.5)*vz)*.55-.13*nl*(1-ss(0, .10, ve)))*wb
    if (wb > 0) {
      vor((X+a2*5)/.60, (Y+a0*5)/.42, (Z+a1*5)/.50, 9, .88);
      d += ((o0-.5)*.17+((o1-.5)*vx+(o2-.5)*vy+(o3-.5)*vz)*.15-.04*(1-ss(0, .14, ve)))*wb*(.35+.65*b3)
    }
    r = d+lift;
    r = mix(r, Math.min(r, .2), gk)
  }
  {
    const p = x/1.55, s = z/1.55, b = fl(p), c = fl(s), pr = mix(mix(.04, .26, ss(.45, .95, sl)), .80, lk);
    for (let j = -1;j <= 1;j++)
      for (let i = -1;i <= 1;i++) {
        pc(b+i, c+j, 12);
        if ((hx&65535)*K16 > pr) continue;
        const s1 = (hy&65535)*K16, s2 = (hx>>>16)*K16, s3 = (hy>>>16)*K16;
        pc(b+i, c+j, 13);
        const t0 = (hx&65535)*K16, t1 = (hy&65535)*K16, a = (hx>>>16)*K16*6.283, R = mix(.12, .50, s1*s1), u = (p-b-i-.5-(t0-.5)*.7)*1.55,
          v = (s-c-j-.5-(t1-.5)*.7)*1.55, co = Math.cos(a), si = Math.sin(a), dx = u*co+v*si, dy = (v*co-u*si)*(1+.7*s2),
          l = Math.hypot(dx, dy)/R;
        if (l < 1) {
          const y = so+R*(Math.min(.80*Math.sqrt(1-l*l), .45+.25*s3)-.16)+((s2-.5)*dx+(s3-.5)*dy)*.5;
          if (y > r) r = y
        }
      }
  }
  o[0] = Math.max(r, so)*fd;
  o[1] = Math.max(ss(-.035, .035, r-so), ss(1.55, 2.2, sl));
  return o
}
