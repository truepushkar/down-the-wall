// GREAT WALL core: camera-relative rendering, physical atmosphere, low sun, 3 shadow cascades + baked mountain shadow, volumetric mist with sun shafts, TAA, bloom, AgX.
// Units: metres. +x east, +y up, -z north.
import * as T from 'three'
import {SUNV} from './track.js'
export const V3 = (x=0,y=0,z=0) => new T.Vector3(x,y,z)
export const SUN = V3(...SUNV).normalize()
export const SX = new T.Vector3().crossVectors(V3(0, 1, 0), SUN).normalize(), SY = new T.Vector3().crossVectors(SUN, SX)
// The Diwali world is chosen before anything loads. Its shaders differ in text, those of the other world stay untouched
export const BOTH = typeof document != "undefined" && document.documentElement.dataset.world == "both"
export const NIGHT = BOTH || typeof document != 'undefined' && document.documentElement.dataset.world === 'diwali'
const val = v => ({value:v}), m4 = () => new T.Matrix4
export const U = {
  uPN:val(10),uT:val(0),uF:val(0),uAlt:val(400),uCamW:val(V3()),uSunD:val(SUN),uE:val(5.2),tTr:val(null),
  tMs:val(null),tEnv:val(null),uS0:val(null),uS1:val(null),uS2:val(null),uSM:val([m4(),m4(),m4()]),
  uSR:val(V3(.001, .001, .001)),uPP:val(m4()),uVPc:val(m4()),
  tN3:val(null),tFd:val(null),uFB:val(new T.Vector4(0,0,0,0)),uFog:val(new T.Vector4(.00011,115,95,.012)),
  uWind:val(new T.Vector4(.86,-.5,1,0)),uRd:val(new T.Vector4(0,-999,0,0)),uSB:val(V3()),uCS:val(.75),
  uFlP:val([new T.Vector4,new T.Vector4]),uFlC:val([V3(1, .6, .3),V3(1, .6, .3)])
}
// night only: moonlight, the light of the last firework (direction, colour) and the two rows of lamps beside the rider (5 points each, w = power)
if (NIGHT) Object.assign(U, {uMoon:val(V3(.105, .165, .29)),uBuD:val(V3(0, 1, 0)),uBuC:val(V3(0, 0, 0)),uLp:val(Array.from({length:10}, () => new T.Vector4))})
export const NOISE = `
#define sat(x) clamp(x,0.,1.)
#define PI 3.14159265
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb2(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float fb3(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.03+7.1;a*=.5;}return s;}
`
export const COMMON = `precision highp float;precision highp sampler2DShadow;precision highp sampler3D;
uniform vec3 uCamW,uSunD;uniform float uT,uF,uAlt,uE;uniform sampler2D tTr,tMs,tEnv;uniform sampler2DShadow uS0,uS1,uS2;uniform mat4 uSM[3];uniform vec3 uSR,uSB;uniform vec4 uFlP[2];uniform vec3 uFlC[2];uniform sampler3D tN3;uniform sampler2D tFd;uniform vec4 uFB,uFog,uWind,uRd;uniform float uCS;
`+(NIGHT ? 'uniform vec3 uMoon,uBuD,uBuC;uniform vec4 uLp[10];\n' : '')+NOISE+`
float ign(vec2 p){p+=5.588238*mod(uF,64.);return fract(52.9829189*fract(.06711056*p.x+.00583715*p.y));}
const float RG=6371.,RT=6471.;   // km
const vec3 bR=vec3(5.802,13.558,33.1)*1e-3,bO=vec3(.650,1.881,.085)*1e-3;const float bMs=1.7e-3,bMe=1.9e-3;
vec3 dens(float h){return vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.));}
vec3 ext(vec3 d){return bR*d.x+vec3(bMe)*d.y+bO*d.z;}
vec2 trUV(float h,float mu){float r=RG+max(h,.0),H=sqrt(RT*RT-RG*RG),rho=sqrt(max(0.,r*r-RG*RG)),D=max(0.,-r*mu+sqrt(max(0.,r*r*(mu*mu-1.)+RT*RT))),a=RT-r,b=rho+H;return vec2((D-a)/(b-a),rho/H);}
vec3 trans(float h,float mu){if(h>99.9)return vec3(1.);float r=RG+h,mh=-sqrt(max(0.,1.-(RG/r)*(RG/r)));return textureLod(tTr,trUV(h,mu),0.).rgb*smoothstep(mh-.006,mh+.004,mu);}
${NIGHT ? 'vec3 sunRaw(float yM){return trans(max(yM,0.)*.001,uSunD.y)*uE;}\nvec3 sunAt(float yM){return sunRaw(yM)*uMoon;}' : 'vec3 sunAt(float yM){return trans(max(yM,0.)*.001,uSunD.y)*uE;}'}
vec3 msAt(float h,float mu){return textureLod(tMs,vec2(mu*.5+.5,sat(h/100.)),0.).rgb;}
float phR(float m){return .0596831*(1.+m*m);}
float phM(float m){const float g=.78;float k=1.5*.0795775*(1.-g*g)/(2.+g*g);return k*(1.+m*m)/pow(1.+g*g-2.*g*m,1.5);}
// ray from height h (km) along dir: distance to ground (x, -1 = miss) and to the top of the atmosphere (y,z = enter, exit)
vec3 hits(float h,vec3 d){float b=(RG+h)*d.y,c=h*(2.*RG+h),D=b*b-c;float g=-1.;if(D>0.&&d.y<0.)g=c/(-b+sqrt(D));float ct=(h-100.)*(2.*RG+h+100.),E=b*b-ct;if(E<0.)return vec3(-1.);float s=sqrt(E);return vec3(g,max(0.,-b-s),-b+s);}
float htAt(float h,vec3 d,float t){float b=(RG+h)*d.y;float q=t*t+2.*t*b+h*(2.*RG+h);return q/(sqrt(RG*RG+q)+RG);}
void atmos(float h,vec3 d,float t0,float t1,int n,float j,out vec3 L,out vec3 Tr){L=vec3(0.);Tr=vec3(1.);float mu=dot(d,uSunD),pr=phR(mu),pm=phM(mu),p0=t0;
 for(int i=0;i<n;i++){float f=(float(i)+1.)/float(n);float p1=t0+(t1-t0)*f*f,dt=p1-p0,t=p0+dt*j;p0=p1;float hh=max(0.,htAt(h,d,t));vec3 up=normalize(vec3(d.x*t,RG+h+d.y*t,d.z*t));float ms=dot(up,uSunD);vec3 q=dens(hh),e=ext(q),s=bR*q.x*pr+vec3(bMs*q.y*pm);vec3 S=(s*trans(hh,ms)+(bR*q.x+bMs*q.y)*msAt(hh,ms))*uE*PI;vec3 k=exp(-e*dt);L+=Tr*(S-S*k)/max(e,vec3(1e-9));Tr*=k;}}
vec2 dirUV(vec3 d){return vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5);}
vec3 env(vec3 d,float r){return textureLod(tEnv,dirUV(d),r*6.).rgb${NIGHT ? '*uMoon' : ''};}
uniform float uPN;float pcf(sampler2DShadow s,vec3 q,float r,float a){float o=0.;int n=int(uPN);for(int i=0;i<n;i++){float f=(float(i)+a)/uPN,t=a*6.283+float(i)*2.3999;o+=textureLod(s,vec3(q.xy+r*sqrt(f)*vec2(cos(t),sin(t)),q.z),0.);}return o/uPN;}
// one tap, for the mist
float shad1(vec3 p){vec3 q=(uSM[1]*vec4(p,1.)).xyz;if(all(lessThan(abs(q-.5),vec3(.49))))return textureLod(uS1,q-vec3(0,0,uSB.y),0.);q=(uSM[2]*vec4(p,1.)).xyz;if(all(lessThan(abs(q-.5),vec3(.49))))return textureLod(uS2,q-vec3(0,0,uSB.z),0.);return 1.;}
// baked field map: x = height below which the mountains shade the point, y = top of the valley mist, z = its density 0..1, w = distance to the wall
vec4 field(vec2 w){vec2 u=(w-uFB.xy)*uFB.z;if(uFB.w<.5||any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))return vec4(-9e3,-9e3,0.,9e3);return textureLod(tFd,u,0.);}
float sunM(vec3 w){float h=field(w.xz).x;return smoothstep(-5.,9.,w.y-h);}
// drifting cloud shadows, kept away from the rider so the ride stays in the sun
float csh(vec3 w){if(distance(w.xz,uCamW.xz)<120.)return 1.;vec2 k=w.xz-uSunD.xz/uSunD.y*w.y;float n=textureLod(tN3,vec3(k*.00042+vec2(uT*.0011,0.),.37),0.).r*.7+textureLod(tN3,vec3(k*.0013+vec2(uT*.0016,.3),.71),0.).r*.3;float d=distance(w.xz,uCamW.xz);return 1.-uCS*smoothstep(.40,.56,n)*smoothstep(120.,520.,d);}
float shad(vec3 p,vec3 n,float a){vec3 w=p+uCamW;float o=sunM(w);if(o<=0.)return 0.;o*=csh(w);vec3 q;float e=.485-.05*a;
 q=(uSM[0]*vec4(p+n*uSR.x*1.6,1.)).xyz;if(all(lessThan(abs(q-.5),vec3(e,e,.49))))return o*pcf(uS0,q-vec3(0,0,uSB.x),.0013,a);
 q=(uSM[1]*vec4(p+n*uSR.y*1.6,1.)).xyz;if(all(lessThan(abs(q-.5),vec3(e,e,.49))))return o*pcf(uS1,q-vec3(0,0,uSB.y),.0009,a);
 q=(uSM[2]*vec4(p+n*uSR.z*1.6,1.)).xyz;if(all(lessThan(abs(q-.5),vec3(e,e,.49))))return o*pcf(uS2,q-vec3(0,0,uSB.z),.0009,a);return o;}
`
const LAMPS = ` o+=da*uBuC*(.3+.7*sat(dot(N,uBuD)))*ao+F0*uBuC*pow(sat(dot(N,normalize(uBuD+V))),24.)*so;
 // the rows of lamps are lines of light: the nearest point of each row counts
 for(int k=0;k<2;k++){float bd=1e6,bw=0.;vec3 bq=vec3(0.);for(int i=0;i<4;i++){vec4 A=uLp[k*5+i],B=uLp[k*5+i+1];if(A.w+B.w<=0.)continue;vec3 a=A.xyz-uCamW-P,b=B.xyz-A.xyz;float t=sat(-dot(a,b)/max(dot(b,b),1e-3));vec3 q=a+b*t;float d2=dot(q,q);if(d2<bd){bd=d2;bq=q;bw=mix(A.w,B.w,t);}}
  if(bw<=0.||bd>400.)continue;float d2=bd+.05;vec3 l=bq*inversesqrt(d2),h=normalize(l+V);float n=sat(dot(N,l)*.8+.2);vec3 c=vec3(1.,.47,.15)*bw*(.94+.06*sin(uT*5.+float(k)*2.))/(sqrt(d2)*(.6+.42*d2));o+=c*(da*n*mix(ao,1.,.4)+F0*n*min(3.,ggx(sat(dot(N,h)),nv,max(n,1e-3),max(.12,ro*ro))*PI));o+=tr*c*.5;}
`
export const LIT = `
// height-field bump: h = height in metres at this pixel
vec3 bump(vec3 N,vec3 P,float h){vec3 a=dFdx(P),b=dFdy(P);float x=dFdx(h),y=dFdy(h);vec3 r=cross(b,N),s=cross(N,a);float d=dot(a,r);vec3 g=sign(d)*(x*r+y*s);return normalize(abs(d)*N-g);}
vec3 tnorm(vec3 N,vec3 P,vec2 uv,vec3 t){vec3 a=dFdx(P),b=dFdy(P);vec2 c=dFdx(uv),d=dFdy(uv);vec3 p=cross(b,N),q=cross(N,a);vec3 X=p*c.x+q*d.x,Y=p*c.y+q*d.y;float m=inversesqrt(max(max(dot(X,X),dot(Y,Y)),1e-20));return normalize(X*m*t.x+Y*m*t.y+N*t.z);}
float ggx(float nh,float nv,float nl,float al){float a2=al*al,dd=nh*nh*(a2-1.)+1.,D=a2/(PI*dd*dd),k=al*.5;return D*.25/((nv*(1.-k)+k)*(nl*(1.-k)+k));}
vec3 shade(vec3 P,vec3 N,vec3 G,vec3 alb,float ro,float met,float ao,float cc,vec3 tr){
 vec3 V=normalize(-P),L=uSunD,H=normalize(L+V);float a=ign(gl_FragCoord.xy),nl=dot(N,L),nv=max(.03,dot(N,V)),nh=sat(dot(N,H));
 float s=smoothstep(-.03,.03,dot(G,L)+(dot(tr,tr)>0.?1.:0.));if(s>0.)s*=shad(P,G,a);vec3 sc=sunAt(uCamW.y+P.y)*s;ro=max(ro,.035);vec3 F0=mix(vec3(.04),alb,met),da=alb*(1.-met);float vh=pow(1.-sat(dot(H,V)),5.);vec3 F=F0+(1.-F0)*vh;
 vec3 o=da*sc*sat(nl)+min(ggx(nh,nv,max(nl,1e-3),ro*ro)*PI,60.)*F*sc*sat(nl)+tr*sc*(.22+.78*sat(-nl))*(.6+1.5*pow(sat(dot(-V,L)),4.));
 vec3 dif=env(N,.83);o+=da*dif*ao;o+=tr*env(-N,.83)*ao;
 vec3 R=reflect(-V,N);float so=sat(pow(nv+ao,exp2(-16.*ro-1.))-1.+ao);vec3 Fe=F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-nv,5.);o+=env(R,ro)*Fe*so;
 if(cc>0.){float f=.04+.96*pow(1.-nv,5.);o=o*(1.-f*cc)+cc*f*env(R,.05)*so+cc*sc*sat(nl)*min(ggx(nh,nv,max(nl,1e-3),.004)*PI*(.04+.96*vh),200.);}
 for(int i=0;i<2;i++){if(uFlP[i].w<=0.)continue;vec3 q=uFlP[i].xyz-uCamW-P;float d2=dot(q,q)+.01;vec3 l=q*inversesqrt(d2),h=normalize(l+V);vec3 c=uFlC[i]*uFlP[i].w/d2;float n=sat(dot(N,l)*.85+.15);o+=c*(da*n+F0*n*min(4.,ggx(sat(dot(N,h)),nv,max(n,1e-3),max(.08,ro*ro))*PI));}
${NIGHT ? LAMPS : ''} return o;}
`
const VERT = `precision highp float;
in vec4 aI;in vec3 aC;out vec3 vP,vN,vO,vC;out vec2 vU;out vec4 vI;uniform mat4 uMR;uniform float uT;
`+NOISE+`
#include <skinning_pars_vertex>
//DECL
void main(){vec3 p=position,n=normal;vU=uv;vC=vec3(1.);vI=vec4(.5);
#ifdef HASC
vC=aC;
#endif
#ifdef USE_INSTANCING
vI=aI;
#endif
//BODY
vO=p;
#ifdef USE_SKINNING
mat4 bm=skinWeight.x*getBoneMatrix(skinIndex.x)+skinWeight.y*getBoneMatrix(skinIndex.y)+skinWeight.z*getBoneMatrix(skinIndex.z)+skinWeight.w*getBoneMatrix(skinIndex.w);bm=bindMatrixInverse*bm*bindMatrix;p=(bm*vec4(p,1.)).xyz;n=mat3(bm)*n;
#endif
vec4 q=vec4(p,1.);
#ifdef USE_INSTANCING
q=instanceMatrix*q;n=mat3(instanceMatrix)*n;
#endif
vec4 w=uMR*q;vP=w.xyz;vN=mat3(uMR)*n;
#ifdef DEPTH
gl_Position=projectionMatrix*modelViewMatrix*q;
#else
vec3 v=mat3(viewMatrix)*vP;gl_Position=projectionMatrix*vec4(v,1.);
#endif
}`
// numbers shared by every material: sent once per program and picture pass (a small change in vendor/three.module.js, see licenses/README.md). Textures are not: other programs take their places. uFl*: the towers bring their own
for (const k in U)
  if (!/^t|^uS\d|^uFl/.test(k)) U[k].once = true
// material factory. `frag` runs with: vP (camera-relative metres), vO (object space), vU (uv), vC (vertex colour), vI (instance vec4), N, G
// and may write: alb, ro, met, ao, cc (clear coat), N, tr (translucency colour), emi (emitted light); `discard` is allowed (also runs for shadows)
export function mat({frag='',decl='',vdecl='',vert='',uni={},defs={},side=T.FrontSide,color=false}={}) {
  const D = {...defs};
  if (color) D.HASC = '';
  const u = {...U,...uni,uMR:val(m4()),uId:val(V3(1, 1, 1))}, vs = VERT.replace('//DECL', vdecl).replace('//BODY', vert)
  const io = 'in vec3 vP,vN,vO,vC;in vec2 vU;in vec4 vI;\n',
    body = `vec3 G=normalize(vN)*(gl_FrontFacing?1.:-1.),N=G,alb=vec3(.5),emi=vec3(0.),tr=vec3(0.);float ro=.5,met=0.,ao=1.,cc=0.;\n{${frag}\n}`
  const o = {glslVersion:T.GLSL3,uniforms:u,side}
  const m = new T.ShaderMaterial({
    ...o,vertexShader:vs,defines:D,
    fragmentShader:COMMON+LIT+io+decl+`uniform vec3 uId;layout(location=0) out vec4 oC;void main(){${body}\noC=vec4(max(vec3(1e-4),shade(vP,normalize(N),G,alb,ro,met,ao,cc,tr)+emi)*uId,min(length(vP),65000.));}`
  })
  const d = new T.ShaderMaterial({
    ...o,vertexShader:vs,defines:{...D,DEPTH:''},side:T.DoubleSide,
    fragmentShader:COMMON+LIT+io+decl+`layout(location=0) out vec4 oC;void main(){${/discard/.test(frag)?body:''}oC=vec4(1.);}`
  })
  m.userData = {core:1,depth:d};
  d.userData = {core:1};
  return m
}
const _v = V3()
function hook(r,s,c,g,m) {
  const u = m.uniforms;
  if (!u || !u.uMR) return;
  const e = u.uMR.value.copy(this.matrixWorld).elements, p = U.uCamW.value;
  e[12] -= p.x;
  e[13] -= p.y;
  e[14] -= p.z;
  let k = this.userData.mid;
  if (k === undefined) {
    k = 0;
    for (let o = this;o;o = o.parent) {
      const i = Pipe.mov.indexOf(o);
      if (i >= 0) {
        k = i+1;
        break
      }
    }
    this.userData.mid = k
  }
  u.uId.value.set(k&1 ? -1 : 1, k&2 ? -1 : 1, k&4 ? -1 : 1);
  m.uniformsNeedUpdate = true
}
// ------------------------------------------------------------------ pipeline
const FS = `out vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`
const tri = new T.BufferGeometry();
tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3))
const qs = new T.Scene(), qm = new T.Mesh(tri);
qm.frustumCulled = false;
qs.add(qm);
const qc = new T.Camera()
const FM = [];
export const fmat = (f,u={},out=1) => {
  const m = new T.ShaderMaterial({
    glslVersion:T.GLSL3,vertexShader:FS,
    fragmentShader:COMMON+'in vec2 vU;layout(location=0) out vec4 o0;'+(out > 1 ? 'layout(location=1) out vec4 o1;' : '')+(out > 2 ? 'layout(location=2) out vec4 o2;' : '')+'\n'+f,
    uniforms:{...U,...u},depthTest:false,depthWrite:false,blending:T.NoBlending
  });
  FM.push(m);
  return m
}
export class Pipe{
  static pv=m4()
  static mov=[]   // up to 7 moving things; their number travels in the signs of the colour, so every part writes one image only (two images force Direct3D to compile each shader a second time, one by one)
  // the sharpest of the three shadow maps in n x n points
  shadowSize(n) {
    const k = this.sh[0], d = k.t.depthTexture;
    if (k.n == n) return;
    k.n = n;
    k.t.setSize(n, n);
    d.image.width = d.image.height = n;
    d.needsUpdate = true;
    this.fresh = true
  }
  // tables drawn once, as soon as their shaders are ready (see boot in main.js)
  constructor(r,scene,cam,sky,nightSky="") {
    this.r = r;
    this.s = scene;
    this.c = cam;
    this.frame = 0;
    this.fresh = true;
    this.lite = 0;
    this.exp = .95;
    this.pvp = m4();
    this.early = []
    // three cascades around the camera: half size (m), map size, half depth (m), how often redrawn. A mesh casts into cascade i when bit i of userData.casc is set (default all); userData.noShadow = never
    this.sh = [[8,2048,170,1],[38,2048,220,2],[190,2048,520,4]].map(([h,n,d,ev],i) => {
      const t = new T.WebGLRenderTarget(n,n,{type:T.UnsignedByteType,format:T.RedFormat});
      t.depthTexture = new T.DepthTexture(n,n,T.UnsignedIntType);
      t.depthTexture.compareFunction = T.LessEqualCompare;
      t.depthTexture.minFilter = t.depthTexture.magFilter = T.LinearFilter;
      U['uS'+i].value = t.depthTexture;
      r.setRenderTarget(t);
      r.clear();
      return{t,h,n,d,ev,c:new T.OrthographicCamera(-1,1,1,-1,.1,2),m:m4()}
    })
    const f = {type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false},
      LT = (w,h,x) => new T.WebGLRenderTarget(w,h,{...f,minFilter:T.LinearFilter,magFilter:T.LinearFilter,...x})
    this.rTr = LT(512, 128, {type:T.FloatType});
    this.rMs = LT(48, 48, {type:T.FloatType});
    this.rEnv = LT(256, 128, {generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,wrapS:T.RepeatWrapping})
    this.lut(fmat(`void main(){float H=sqrt(RT*RT-RG*RG),rho=H*vU.y,r=sqrt(rho*rho+RG*RG),a=RT-r,b=rho+H,D=a+vU.x*(b-a),mu=D==0.?1.:clamp((H*H-rho*rho-D*D)/(2.*r*D),-1.,1.);vec3 s=vec3(0.);for(int i=0;i<200;i++){float t=D*(float(i)+.5)/200.;s+=ext(dens(sqrt(r*r+t*t+2.*r*mu*t)-RG))*D/200.;}o0=vec4(exp(-s),1.);}`), this.rTr);
    U.tTr.value = this.rTr.texture
    this.lut(fmat(`void main(){float ms=vU.x*2.-1.,h=vU.y*100.,r=RG+h;vec3 sd=vec3(sqrt(max(0.,1.-ms*ms)),ms,0.),L2=vec3(0.),F=vec3(0.);for(int i=0;i<64;i++){float a=float(i%8)+.5,b=float(i/8)+.5,ct=1.-2.*b/8.,st=sqrt(1.-ct*ct),ph=a/8.*6.28318;vec3 d=vec3(st*cos(ph),ct,st*sin(ph));vec3 hh=hits(h,d);float tm=hh.x>0.?hh.x:hh.z;vec3 Tr=vec3(1.);
 for(int k=0;k<24;k++){float dt=tm/24.,t=(float(k)+.5)*dt;vec3 p=vec3(0.,r,0.)+d*t;float q=length(p)-RG;vec3 n=dens(q),s=bR*n.x+vec3(bMs*n.y),e=ext(n),x=exp(-e*dt);L2+=Tr*(s-s*x)/max(e,vec3(1e-9))*trans(max(q,0.),dot(normalize(p),sd))/64./4./PI*4.*PI*.0795775;F+=Tr*(s-s*x)/max(e,vec3(1e-9))/64.;Tr*=x;}
 if(hh.x>0.){vec3 n=normalize(vec3(0.,r,0.)+d*tm);L2+=Tr*trans(0.,dot(n,sd))*max(0.,dot(n,sd))*.15/PI/64.;}}o0=vec4(L2/(1.-F),1.);}`), this.rMs);
    U.tMs.value = this.rMs.texture;
    U.tEnv.value = this.rEnv.texture
    this.O = val(new T.Vector2);
    const n = () => val(null);
    this.D = {tV:n(),uIV:val(m4()),uPR:val(m4()),uR:val(new T.Vector2),uP2:val(new T.Vector2),uK2:val(V3())}
    const dep = `uniform sampler2D tV;uniform mat4 uIV,uPR;uniform vec2 uR,uP2;uniform vec3 uK2;vec3 ray(vec2 u){return normalize((uIV*vec4(u*2.-1.,1.,1.)).xyz);}\n`;
    this.dep = dep
    // {env(), render(), comp uniforms}
    this.fx = new T.Scene();
    this.sky = sky(this, dep, fmat, n)
    this.res = fmat(dep+`uniform sampler2D tM;uniform mat4 uQ[8];void main(){vec4 c=texelFetch(tM,ivec2(gl_FragCoord.xy),0);if(c.a<=0.){o0=vec4(0.);o1=vec4(0.);return;}int k=int(c.r<0.)+2*int(c.g<0.)+4*int(c.b<0.);vec4 P=vec4(ray(vU)*c.a,1.),a=uPR*P,b=uQ[k]*P;o0=vec4(abs(c.rgb),1.);o1=vec4((a.xy/a.w-b.xy/b.w)*.5,c.a,1.);}`, {...this.D,tM:n(),uQ:val(Array.from({length:8}, () => m4()))}, 2)
    this.ao = fmat(dep+`void main(){float z=texture(tV,vU).b;if(z<=0.){o0=vec4(1.,0.,0.,1.);return;}vec2 px=1./uR;vec3 P=ray(vU)*z;
#define W(u) (ray(u)*texture(tV,u).b)
 vec3 a=W(vU+vec2(px.x,0))-P,b=P-W(vU-vec2(px.x,0)),c=W(vU+vec2(0,px.y))-P,e=P-W(vU-vec2(0,px.y));vec3 N=normalize(cross(dot(a,a)<dot(b,b)?a:b,dot(c,c)<dot(e,e)?c:e));float R=clamp(z*.05,.16,9.),pr=R/z*uR.y*.8,r0=ign(gl_FragCoord.xy),o=0.;
 for(int i=0;i<14;i++){float f=(float(i)+fract(r0*7.13+.5))/14.,t=r0*6.283+float(i)*2.3999;vec2 u=vU+vec2(cos(t),sin(t))*f*pr*px;float zz=texture(tV,u).b;if(zz<=0.)continue;vec3 q=ray(u)*zz-P;float l=length(q);o+=sat(dot(N,q/max(l,1e-5))-.09)*sat(1.3-l/R);}
 float cs=0.;{float len=clamp(z*.035,.10,1.6),th=len*.35;vec3 S=P+N*z*.0015;for(int i=0;i<9;i++){vec3 q=S+uSunD*len*(float(i)+r0)/9.;vec4 c4=uPR*vec4(q,1.);vec2 u=c4.xy/c4.w*.5+.5;if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))break;float zz=texture(tV,u).b;float dz=length(q)-zz;if(zz>0.&&dz>z*.0025&&dz<th){cs=1.-float(i)/9.;break;}}}
 o0=vec4(pow(sat(1.-1.9*o/14.),1.35),z,cs*step(0.,dot(N,uSunD)),1.);}`, this.D)
    // mist: half size, marched to 7 km; near part reads the shadow cascades (sun shafts), far part the baked mountain shadow
    this.vol = fmat(dep+`uniform float uVN;float hgp(float m,float g){return .0795775*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5);}
void main(){float z=texture(tV,vU).b;vec3 d=ray(vU);float M=z>0.?min(z,7000.):7000.,j=ign(gl_FragCoord.xy),mu=dot(d,uSunD),ph=hgp(mu,.80)*.55+hgp(mu,.35)*.35+.0796*.10;vec3 I=vec3(0.);float Tr=1.;
 vec3 amb=env(vec3(0.,1.,0.),1.)*.62+env(normalize(vec3(d.x,.12,d.z)),.8)*.38;float n0=1.2,lr=log(M/n0+1.),tp=0.;int N=int(uVN);
 // ten stretches of the ray, each gets steps by its weight: close by (sun shafts) and inside the lying mist many, in the clear air between few
 float wk[10],ws=0.;for(int k=0;k<10;k++){float ta=n0*(exp(lr*float(k)*.1)-1.),tb=n0*(exp(lr*float(k+1)*.1)-1.);vec3 a=uCamW+d*ta,b=uCamW+d*tb;vec4 F=field(mix(a,b,.6).xz);float q=ta<90.?1.:.3;if(F.z>.02&&min(a.y,b.y)<F.y+45.)q=max(q,ta<60.?1.2:3.2);wk[k]=q;ws+=q;}
 int kk=0;float ac=0.;
 for(int i=0;i<N;i++){float uu=(float(i)+1.)/float(N)*ws;for(int g=0;g<10;g++){if(kk<9&&uu>ac+wk[kk]){ac+=wk[kk];kk++;}else break;}float f1=min(1.,(float(kk)+(uu-ac)/wk[kk])*.1),t1=n0*(exp(lr*f1)-1.),dt=t1-tp,t=tp+dt*j;tp=t1;vec3 P=d*t,w=P+uCamW;vec4 F=field(w.xz);
  vec4 a=textureLod(tN3,w*vec3(.0021,.0034,.0021)+vec3(uT*.0022,0.,uT*.0013),0.),b=textureLod(tN3,w*vec3(.0092,.0140,.0092)+vec3(uT*.006,uT*.001,0.),0.);float n=a.r*.65+b.r*.35;
  float ds=uFog.x*exp(-max(0.,w.y-uFog.y)/uFog.z)*(.55+1.3*n);                                                      // even haze
  float top=F.y+(n-.42)*70.;ds+=uFog.w*F.z*smoothstep(top+4.,top-34.,w.y)*smoothstep(.18,.5,n+.12*sat((top-w.y)*.02));   // lumpy mist lying in the valleys
  ds+=uFog.x*5.*smoothstep(.40,.72,b.r)*exp(-t*.012)*a.g;                                                                // thin wisps close by: they carry the shafts
  if(ds<1e-7)continue;float s=smoothstep(-5.,9.,w.y-F.x)*csh(w);if(t<330.)s*=shad1(P);vec3 S=sunAt(w.y)*PI*ph*s*1.15+amb*(.55+.45*smoothstep(top-90.,top,w.y));float e=exp(-ds*dt);I+=Tr*S*(1.-e);Tr*=e;}
 o0=vec4(I,Tr);}`, {...this.D,uVN:val(34)})
    this.comp = fmat(dep+this.sky.glsl+nightSky+`uniform sampler2D tC,tA,tVo;uniform float uAO;void main(){vec4 c=texture(tC,vU);float z=texture(tV,vU).b;vec3 d=ray(vU);vec3 o;
 if(z<=0.){vec4 v=vec4(0.);for(int k=0;k<5;k++)v+=texture(tVo,vU+(k==0?vec2(0.):vec2(k<3?float(k)*4.-6.:0.,k>2?float(k)*4.-14.:0.))/uR);v/=5.;o=${BOTH ? "(uMoon.r<.5?nightSky(d):back(vU,d))*v.a+v.rgb" : nightSky ? "nightSky(d)*v.a+v.rgb" : "back(vU,d)*v.a+v.rgb"};o0=vec4(o,0.);return;}
 float a=0.,cs=0.,w=0.;vec4 v=vec4(0.);vec2 h=2./uR;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 u=vU+vec2(i,j)*h;vec4 q=texture(tA,u);if(q.g<=0.)continue;float k=1./(.015+abs(q.g-z)/z)*exp(-float(i*i+j*j)*.45);a+=q.r*k;cs+=q.b*k;v+=texture(tVo,u)*k;w+=k;}if(w>0.){a/=w;cs/=w;v/=w;}else{a=1.;v=texture(tVo,vU);}o=c.rgb;float lu=dot(o,vec3(.3,.6,.1));o*=mix(1.,mix(a,1.,sat(lu*.22)*.55)*(1.-.55*cs*smoothstep(.10,.9,lu)),uAO);
 o=${BOTH ? "(uMoon.r<.5?moonlit(o,d,z,v):aerial(o,d,z)*v.a+v.rgb)" : nightSky ? "moonlit(o,d,z,v)" : "aerial(o,d,z)*v.a+v.rgb"};o0=vec4(o,1.);}`, {...this.D,...this.sky.uni,tC:n(),tA:n(),tVo:n(),uAO:val(1)})
    this.taa = fmat(dep+`uniform sampler2D tC,tH,tHV,tSD;uniform float uB,uUp;uniform vec2 uO,uJ;uniform vec3 uDC;uniform mat4 uPVr;vec3 tm(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}vec3 it(vec3 c){return c/max(1e-3,1.-max(c.r,max(c.g,c.b)));}
 void main(){vec2 px=1./uR,po=1./uO,pc=vU;float conf=1.;vec4 c0;vec3 c;
 if(uUp>.5){vec2 q0=(vU-uJ)*uR,ic=floor(q0);pc=(ic+.5)*px;vec3 s=vec3(0.);float w=0.,wm=0.,k=mix(2.2,.9,sat(uUp-1.));for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 u=pc+vec2(i,j)*px,e=(u+uJ-vU)*uO;float g=exp(-k*dot(e,e));vec4 t=texture(tC,u);s+=tm(t.rgb)*g;w+=g;wm=max(wm,g);}
  c0=texture(tC,pc);c=w>1e-4?s/w:tm(c0.rgb);conf=mix(.22,1.,sat(wm*1.15));}
 else{c0=texture(tC,vU);c=tm(c0.rgb);}
 vec3 m0=tm(c0.rgb),m1=m0,m2=m0*m0;vec4 v=texture(tV,pc);float zm=v.b>0.?v.b:1e9;vec2 bo=vec2(0.);vec3 ms=m0,mq=m0*m0;float mw=1.,cal=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){if(i==0&&j==0)continue;vec2 o=vec2(i,j)*px;vec3 q=tm(texture(tC,pc+o).rgb);m1+=q;m2+=q*q;float e=texture(tV,pc+o).b;if(abs(e-v.b)<v.b*.06+.12){ms+=q;mq+=q*q;mw+=1.;}if(e>0.&&e<zm){zm=e;bo=o;}}
 m1/=9.;m2=sqrt(max(vec3(0.),m2/9.-m1*m1));vec2 vel;if(zm<1e8)vel=texture(tV,pc+bo).xy;else{vec3 P=ray(pc)*texture(tSD,pc).r*1000.+uDC;vec4 q=uPVr*vec4(P,1.);vel=q.w>0.?pc+uJ-(q.xy/q.w*.5+.5):vec2(9.);}
 vec2 pu=vU-vel,hp=pu*uO,ip=floor(hp-.5)+.5,f=hp-ip;vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,o12=w2/w12;vec2 a0=(ip-1.)*po,a3=(ip+2.)*po,a12=(ip+o12)*po;
 vec3 H=(texture(tH,vec2(a12.x,a0.y)).rgb*w12.x*w0.y+texture(tH,vec2(a0.x,a12.y)).rgb*w0.x*w12.y+texture(tH,a12).rgb*w12.x*w12.y+texture(tH,vec2(a3.x,a12.y)).rgb*w3.x*w12.y+texture(tH,vec2(a12.x,a3.y)).rgb*w12.x*w3.y);H/=(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y);
 float ob=c0.a,ho=texture(tH,pu).a;H=tm(max(H,0.));float g=zm<1e8?1.2:1.7;ms/=mw;mq=sqrt(max(vec3(0.),mq/mw-ms*ms));bool rim=v.b>0.&&zm<7.5&&v.b>zm*1.1+.2;if(rim)H=clamp(H,ms-mq*.9,ms+mq*.9);else H=clamp(H,m1-m2*g,m1+m2*g);float b=uB<.99?uB*conf:1.;if(ob<.5&&ho>.5)b=max(b,.5);{float hz=texture(tHV,pu).a;if(v.b>0.&&hz>0.&&hz<v.b*.9-.25&&uB<.99){if(hz<7.5){c=mix(c,ms,.8);cal=1.;}b=max(b,.55);}if(rim&&uB<.99){c=mix(c,ms,.5);b=max(b,.22);cal=1.;}}if(any(lessThan(pu,vec2(0.)))||any(greaterThan(pu,vec2(1.))))b=1.;o0=vec4(it(mix(H,c,b)),c0.a*(1.-.3*cal));o1=vec4(vel,zm<1e8?1.:0.,zm<1e8?zm:0.);}`, {...this.D,tHV:n(),uO:this.O,uJ:val(new T.Vector2),uUp:val(0),tC:n(),tH:n(),tSD:n(),uB:val(.1),uDC:val(V3()),uPVr:val(m4())}, 2)
    this.dn = fmat(`uniform sampler2D tC;uniform vec2 uP;uniform float uK;void main(){vec3 o=vec3(0.);float w=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec3 c=min(texture(tC,vU+vec2(i,j)*uP).rgb,vec3(60.));float k=(2.-abs(float(i)))*(2.-abs(float(j)));if(uK>0.)k/=1.+max(c.r,max(c.g,c.b));o+=c*k;w+=k;}o0=vec4(o/w,1.);}`, {tC:n(),uP:val(new T.Vector2),uK:val(0)})
    this.up = fmat(`uniform sampler2D tC,tL;uniform vec2 uP;void main(){vec3 o=vec3(0.);for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)o+=texture(tL,vU+vec2(i,j)*uP).rgb*(2.-abs(float(i)))*(2.-abs(float(j)))/16.;o0=vec4(mix(texture(tC,vU).rgb,o,.62),1.);}`, {tC:n(),tL:n(),uP:val(new T.Vector2)})
    this.fin = fmat(`uniform sampler2D tC,tB;uniform vec2 uR;uniform vec4 uG;uniform float uEx,uFade,uShp;
 vec3 agx(vec3 v){v=mat3(.842479,.0423283,.0423757,.0784336,.878469,.0784336,.0792237,.0791661,.879143)*v;v=clamp(log2(max(v,1e-6)),-12.47393,4.026069);v=(v+12.47393)/16.5;vec3 x2=v*v,x4=x2*x2;return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;}
 vec3 agxi(vec3 v){return mat3(1.19688,-.0528969,-.0529716,-.0980209,1.1519,-.0980435,-.0990297,-.0989612,1.15107)*v;}
 void main(){vec2 p=1./uR,q=vU-.5;float r=dot(q,q);vec3 c;c.r=texture(tC,vU+q*r*.0018).r;c.g=texture(tC,vU).g;c.b=texture(tC,vU-q*r*.0018).b;
 vec3 bl=(texture(tC,vU+vec2(p.x,0)).rgb+texture(tC,vU-vec2(p.x,0)).rgb+texture(tC,vU+vec2(0,p.y)).rgb+texture(tC,vU-vec2(0,p.y)).rgb)*.25;float fl=texture(tC,vU).a;c=max(c+clamp((c-bl)*uShp*(fl>.5&&fl<.9?.1:1.),-.14*c,.35*c+.02),0.);
 c=mix(c,texture(tB,vU).rgb,uG.x);c*=uEx*(1.-r*.62);c=agx(c);float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(uG.y))*uG.w;l=dot(c,vec3(.2126,.7152,.0722));c=max(vec3(0.),l+(c-l)*uG.z);c*=mix(vec3(.90,.985,1.075),vec3(1.045,1.,.945),smoothstep(.04,.62,l));c=agxi(c);
 float g=fract(sin(dot(gl_FragCoord.xy+uF*1.7,vec2(12.9898,78.233)))*43758.5453)-.5;c+=g*.014*(1.-l*.7);o0=vec4(sat(c)*uFade,1.);}`, {tC:n(),tB:n(),uR:this.O,uShp:val(.5),uEx:val(1),uFade:val(1),uG:val(new T.Vector4(.10,1.30,1.36,1.05))})
  }
  // w,h = size the scene is drawn at; ow,oh = size of the picture. A new w,h alone keeps the history, so the quality can change in the middle of a ride unseen
  size(w,h,ow=w,oh=h) {
    w |= 0;
    h |= 0;
    ow |= 0;
    oh |= 0;
    const lm = this.lite > 1 ? 3 : 2;
    const o = {type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false},
      R = (a,b,x) => new T.WebGLRenderTarget(Math.max(1, a|0),Math.max(1, b|0),{...o,...x})
    if (w != this.w || h != this.h || lm != this.lm) {
      this.w = w;
      this.h = h;
      this.lm = lm;
      for (const t of this.all || []) t.dispose()
      this.main = R(w, h, {depthBuffer:true});
      this.geo = R(w, h, {count:2});
      this.main.depthTexture = new T.DepthTexture(w,h,T.FloatType);
      this.geo.textures[1].minFilter = this.geo.textures[1].magFilter = T.NearestFilter
      this.rA = R(w/2, h/2);
      this.rV = R(w/lm, h/lm);
      this.rC = R(w, h);
      this.all = [this.main,this.geo,this.rA,this.rV,this.rC];
      this.D.uR.value.set(w, h);
      this.D.tV.value = this.geo.textures[1];
      this.sky.size(w, h, R)
    }
    if (ow != this.ow || oh != this.oh) {
      this.ow = ow;
      this.oh = oh;
      for (const t of this.allO || []) t.dispose();
      this.h0 = R(ow, oh, {count:2});
      this.h1 = R(ow, oh, {count:2});
      this.B = [];
      for (let i = 0, a = ow/2, b = oh/2;i < 6;i++,a /= 2,b /= 2) this.B.push([R(a, b),R(a, b)]);
      this.allO = [this.h0,this.h1,...this.B.flat()];
      this.O.value.set(ow, oh);
      this.fresh = true
    }
    const k = w/ow;
    this.taa.uniforms.uUp.value = k > .995 ? 0 : 1+Math.min(1, Math.max(0, (.9-k)/.4));
    this.fin.uniforms.uShp.value = .5+.45*Math.min(1, Math.max(0, (1-k)/.4))
  }
  lut(m,t) {this.early.push(() => this.pass(m, t))}
  // waits until the graphics card has done what it was given
  async idle() {
    const g = this.r.getContext(), f = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0);
    g.flush();
    for (let i = 0;i < 300 && g.clientWaitSync(f, 0, 0) == g.TIMEOUT_EXPIRED;i++) await new Promise(q => setTimeout(q, 4));
    g.deleteSync(f)
  }
  pass(m,t,u={}) {
    for (const k in u) m.uniforms[k].value = u[k];
    qm.material = m;
    this.r.setRenderTarget(t);
    this.r.render(qs, qc)
  }
  qmr(m,t,layer) {
    qm.material = m;
    this.r.setRenderTarget(t, layer);
    this.r.render(qs, qc)
  }
  shadows() {
    const cam = U.uCamW.value, f = this.c.getWorldDirection(V3());
    let L = null;
    const X = []
    this.sh.forEach((k,i) => {
      const c = k.c, h = k.h;
      U.uSR.value.setComponent(i, 2*h/k.n);
      U.uSB.value.setComponent(i, (.012+.6*h/k.n)/(2*k.d))
      if (this.fresh || this.relit || (this.frame+i)%(k.ev*(i && this.lite > 1 ? 2 : 1)) == 0) {
        if (!L) {
          L = [];
          const w = o => {
            if (!o.visible) return;
            if (o.isMesh && o.material.userData?.depth && !o.userData.noShadow) L.push([o,o.material]);
            else if (o.isMesh && o.layers.mask) {
              X.push(o);
              o.visible = false;
              for (const q of o.children) w(q);
              return
            }
            for (const q of o.children) w(q)
          };
          w(this.s);
          for (const[o,m]of L) o.material = m.userData.depth
        }
        c.left = c.bottom = -h;
        c.right = c.top = h;
        c.near = .1;
        c.far = 2*k.d;
        const p = cam.clone().addScaledVector(f, h*.74), t = 2*h/k.n,
          q = SX.clone().multiplyScalar(Math.round(p.dot(SX)/t)*t).addScaledVector(SY, Math.round(p.dot(SY)/t)*t).addScaledVector(SUN, p.dot(SUN)+k.d);
        c.position.copy(q);
        c.up.copy(SY);
        c.lookAt(q.clone().sub(SUN));
        c.updateMatrixWorld();
        c.updateProjectionMatrix()
        for (const[o]of L) o.visible = !!((o.userData.casc ?? 7)>>i&1);
        U.uSM.value[i].set(0, 0, 0, 9, 0, 0, 0, 9, 0, 0, 0, 9, 0, 0, 0, 1);
        this.r.setRenderTarget(k.t);
        this.r.clear();
        this.r.render(this.s, c)
        k.m.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse)
      }
    })
    if (L) {
      for (const[o,m]of L) {
        o.material = m;
        o.visible = true
      }
      for (const o of X) o.visible = true
    }
    this.sh.forEach((k,i) => U.uSM.value[i].copy(k.m).multiply(m4().makeTranslation(cam.x, cam.y, cam.z)))
  }
  // shaders are built by the browser in the background: post() for the picture itself, queue(root) for a part; each returns a promise and the parts still to be drawn once
  job(o,m,t,sc) {
    const r = this.r, keep = o.material, v = o.visible, a = r.getRenderTarget();
    o.material = m;
    o.visible = true;
    r.setRenderTarget(t);
    const p = r.compileAsync(o, this.c, sc || this.s);
    r.setRenderTarget(a);
    o.material = keep;
    o.visible = v;
    this.todo = (this.todo || 0)+1;
    return p.then(() => {this.done = (this.done || 0)+1})
  }
  post() {
    return Promise.all([...FM.map(m => this.job(new T.Mesh(tri,m), m, this.rC, qs)),...this.fx.children.map(o => this.job(o, o.material, this.rC, this.fx))])
  }
  queue(root,first=/^$/) {
    const M = this.seen || (this.seen = new Map), L = [];
    root.traverse(o => {
      if (!o.isMesh || !o.material?.isShaderMaterial) return;
      const k = o.material.uuid+(o.isInstancedMesh ? 'i' : '')+(o.isSkinnedMesh ? 's' : '');
      if (!M.has(k)) {
        M.set(k, o);
        L.push(o)
      }
    });
    L.sort((a,b) => first.test(b.name)-first.test(a.name));
    return Promise.all(L.flatMap(o => {
      const d = o.material.userData.depth;
      return[this.job(o, o.material, this.main),...(d ? [this.job(o, d, this.sh[0].t)] : [])]
    })).then(() => L)
  }
  // first draw of a part: textures and geometry go to the graphics card here, not in the middle of the game
  prime(o) {
    const r = this.r, m = o.material, v = o.visible, f = o.frustumCulled, k = this.sh[0];
    o.visible = true;
    o.frustumCulled = false;
    if (m.userData?.core) o.onBeforeRender = hook;
    o.updateWorldMatrix(true, false);
    r.setRenderTarget(this.main);
    r.render(o, this.c);
    if (m.userData?.depth) {
      o.material = m.userData.depth;
      r.setRenderTarget(k.t);
      r.render(o, k.c);
      o.material = m
    }
    o.visible = v;
    o.frustumCulled = f
  }
  // the same for every other mesh: its vertices are sent now, a few megabytes at a time, so nothing is left to load on the way down
  async warmFx() {
    const L = [];
    this.fx.traverse(o => {
      if (o.material) L.push(o)
    });
    await Promise.all(L.map(o => this.job(o, o.material, this.rC, this.fx)));
    const r = this.r;
    for (const o of L) {
      const v = o.visible, f = o.frustumCulled, n = o.count, q = o.geometry?.instanceCount;
      o.visible = true;
      o.frustumCulled = false;
      if (o.isInstancedMesh && !n) o.count = 1;
      if (q === 0) o.geometry.instanceCount = 1;
      r.setRenderTarget(this.rC);
      r.render(o, this.c);
      if (n !== undefined) o.count = n;
      if (q === 0) o.geometry.instanceCount = 0;
      o.visible = v;
      o.frustumCulled = f;
      await new Promise(q => setTimeout(q))
    }
  }
  async warm(root) {
    const L = [], seen = new Set;
    root.traverse(o => {
      if (o.isMesh && o.geometry && !seen.has(o.geometry)) {
        seen.add(o.geometry);
        L.push(o)
      }
    });
    let t = performance.now();
    for (const o of L) {
      try{this.prime(o)}catch(e){console.warn(o.name, e.message)}
      if (performance.now()-t > 12) {
        await new Promise(q => setTimeout(q));
        t = performance.now()
      }
    }
    return L.length
  }
  // the eye has been moved to another place that looks the same (from one gallery into the next): M = the way from there to here. What is known of the last picture moves along, nothing flickers
  carry(M) {
    const I = m4().copy(M).invert(), Q = m4().extractRotation(M).invert();
    this.pvr?.multiply(Q);
    Pipe.pv.multiply(I);
    this.cp?.applyMatrix4(M);
    for (const o of Pipe.mov) o.userData.pw?.premultiply(M);
    this.relit = true
  }
  render() {
    const r = this.r, c = this.c;
    this.frame++;
    U.uF.value = this.frame;
    c.updateMatrixWorld();
    c.updateProjectionMatrix();
    this.s.updateMatrixWorld();
    const cw = V3().setFromMatrixPosition(c.matrixWorld), dc = cw.clone().sub(this.cp || cw);
    U.uCamW.value.copy(cw);
    U.uAlt.value = cw.y
    this.shadows();
    const rot = m4().extractRotation(c.matrixWorldInverse), vpr = m4().multiplyMatrices(c.projectionMatrix, rot), pj = c.projectionMatrix.clone();
    if (this.fresh) {
      this.pvr = vpr.clone();
      Pipe.pv.copy(c.matrixWorldInverse);
      this.pp = pj.clone();
      dc.set(0, 0, 0)
    }
    {
      const a = m4().multiplyMatrices(this.pp, Pipe.pv), t = m4().makeTranslation(cw.x, cw.y, cw.z);
      this.res.uniforms.uQ.value.forEach((q,i) => {
        const o = Pipe.mov[i-1];
        q.copy(a);
        if (o) {
          const n = o.matrixWorld;
          q.multiply(this.fresh || !o.userData.pw ? n : o.userData.pw).multiply(m4().copy(n).invert())
        }
        q.multiply(t)
      })
    }
    const h = (i,b) => {
      let f = 1, s = 0;
      while (i > 0) {
        f /= b;
        s += f*(i%b);
        i = Math.floor(i/b)
      }
      return s
    }, n = this.frame%16+1, jx = (h(n, 2)-.5)*2/this.w, jy = (h(n, 3)-.5)*2/this.h;
    this.pj2 = [jx,jy];
    c.projectionMatrix.elements[8] += jx;
    c.projectionMatrix.elements[9] += jy;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    this.D.uIV.value.copy(m4().multiplyMatrices(c.projectionMatrix, rot)).invert();
    this.D.uPR.value.copy(vpr)
    this.s.traverseVisible(o => {
      if (o.isMesh && o.onBeforeRender !== hook && o.material.userData?.core) o.onBeforeRender = hook
    })
    this.sky.env(this);
    r.setRenderTarget(this.main);
    r.setClearColor(0, 0);
    r.clear();
    r.render(this.s, c);
    for (const o of Pipe.mov) (o.userData.pw || (o.userData.pw = m4())).copy(o.matrixWorld);
    this.pass(this.res, this.geo, {tM:this.main.texture})
    this.pass(this.ao, this.rA);
    this.pass(this.vol, this.rV);
    this.sky.render(this);
    this.pass(this.comp, this.rC, {tC:this.geo.textures[0],tA:this.rA.texture,tVo:this.rV.texture});
    if (this.fx && this.fx.children.length) {
      r.setRenderTarget(this.rC);
      r.render(this.fx, c)
    }
    this.taa.uniforms.uJ.value.set(jx/2, jy/2);
    this.pass(this.taa, this.h1, {tC:this.rC.texture,tH:this.h0.textures[0],tHV:this.h0.textures[1],tSD:this.sky.dist(),uB:this.fresh ? 1 : .1,uDC:dc,uPVr:this.pvr});
    [this.h0,this.h1] = [this.h1,this.h0]
    let s = this.h0;
    this.B.forEach(([d],i) => {
      this.dn.uniforms.uP.value.set(1/s.width, 1/s.height);
      this.pass(this.dn, d, {tC:s.textures?.[0] || s.texture,uK:i ? 0 : 1});
      s = d
    })
    for (let i = 4;i >= 0;i--) {
      this.up.uniforms.uP.value.set(1/s.width, 1/s.height);
      this.pass(this.up, this.B[i][1], {tC:this.B[i][0].texture,tL:s.texture});
      s = this.B[i][1]
    }
    this.pass(this.fin, null, {tC:this.h0.textures[0],tB:s.texture,uEx:this.exp})
    c.projectionMatrix.copy(pj);
    c.projectionMatrixInverse.copy(pj).invert();
    this.pp = pj;
    this.pvr = vpr;
    Pipe.pv.copy(c.matrixWorldInverse);
    this.cp = cw;
    this.relit = false;
    this.fresh = false
  }
}
