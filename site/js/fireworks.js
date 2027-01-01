// The feast in the sky. A director plans every shell a little ahead; picture (here), light on the ground (uBuD, uBuC in core.js) and sound (festival.js) follow the same plan.
// All motion is a formula of time in the vertex shader: a shell costs twelve numbers, nothing is sent per spark.
import * as T from 'three'
import {U,COMMON} from './core.js'
export const SHELLS = 22, RISE = 1.7
const PER = [250,170,100,64]                                                  // sparks of a shell for high, medium, low, tiny
const PEONY = 0, CHRYS = 1, WILLOW = 2, RING = 3, PALM = 4, CROSS = 5, CRACKLE = 6, LIFE = [2.1,2.9,4.6,2.2,3.1,2.3,2.8]
const GOLD = [1,.50,.13], C = [[1,.16,.10],[.18,.95,.34],[.24,.42,1],[1,.24,.62],[.72,.30,1],[1,.78,.42],[.25,.88,.95],GOLD]
const val = v => ({value:v})
const HEAD = COMMON+`uniform vec4 uShA[${SHELLS}],uShB[${SHELLS}],uShC[${SHELLS}];uniform int uN;uniform float uMir,uLake,uSoft;uniform vec2 uR;uniform sampler2D tV;\n`
const VERT = `out vec3 vP,vC;out vec3 vQ;
vec3 sph(float i,float n,float s){float y=1.-2.*(i+.5)/n,a=i*2.399963+s*6.28;float r=sqrt(max(0.,1.-y*y));return vec3(cos(a)*r,y,sin(a)*r);}
// place of a spark ag seconds after the burst: drag, then the fall
vec3 way(vec3 d,float R,float k,float g,float ag){float e=1.-exp(-k*ag);return d*R*e-vec3(0.,1.,0.)*g*(ag-e/k)/k+vec3(uWind.x,0.,uWind.y)*1.6*max(0.,ag-e/k);}
void main(){gl_Position=vec4(9.,9.,9.,1.);vP=vC=vQ=vec3(0.);int sh=gl_InstanceID/uN,id=gl_InstanceID-sh*uN;if(sh>=${SHELLS})return;vec4 A=uShA[sh],B=uShB[sh],D=uShC[sh];if(D.w<=0.)return;
 float ag=uT-A.w,ty=floor(B.w),sd=fract(B.w),R=D.w,i=float(id),life=ty<.5?2.1:ty<1.5?2.9:ty<2.5?4.6:ty<3.5?2.2:ty<4.5?3.1:ty<5.5?2.3:2.8;if(ag<-${RISE.toFixed(1)}||ag>7.)return;
 vec3 h,t,c;float w=.45,glow=0.;vec4 r=vec4(h21(vec2(i,sd*91.)),h21(vec2(i+7.3,sd*57.)),h21(vec2(i*1.7,sd*31.+3.)),h21(vec2(i*2.3,sd*77.+9.)));
 if(ag<0.){                                                                 // the rising rocket: a few overlapping sparks make its tail
  if(id>5)return;float u=1.+ag/${RISE.toFixed(1)},q=sat(u-i*.018),q2=sat(u-i*.018-.05);float H=R*3.4;h=A.xyz-vec3(3.*sin(q*9.+sd*20.),H*(1.-q)*(1.-q),0.);t=A.xyz-vec3(3.*sin(q2*9.+sd*20.),H*(1.-q2)*(1.-q2),0.);c=vec3(3.4,1.6,.5)*(1.-i*.15)*smoothstep(0.,.1,u)*(1.-.6*u);w=.5;}
 else if(id==1){if(ag>.55)return;h=t=A.xyz;glow=R*.62;c=(B.rgb*.6+.4)*1.5*exp(-ag*8.)*uSoft;}
 else if(id<7&&id>1){float s=i-4.;if(ag>6.5)return;h=t=A.xyz+way(normalize(vec3(sin(s*2.4+sd*9.),.3*s*.4,cos(s*2.4+sd*9.))),R*.42,1.6,.5,ag);glow=R*(.34+.10*ag);c=(B.rgb*.55*exp(-ag*1.7)+vec3(.030,.022,.020)*uSoft)*.12*smoothstep(0.,.35,ag)*smoothstep(6.5,2.5,ag);}
 else{
  float n=float(uN-7),k=1.75,g=4.2,sp=.90+.16*r.x,tl=.16,go=life*(.72+.36*r.y);i-=7.;vec3 d=sph(i,n,sd);c=B.rgb;
  if(ty<.5){if(r.z<.34){sp*=.5;c=D.rgb;}}
  else if(ty<1.5){k=1.5;tl=.42;g=5.;c=mix(B.rgb,D.rgb,smoothstep(.35,.60,ag/life));}
  else if(ty<2.5){k=1.25;tl=.85;g=8.6;sp*=.86;go=life*(.62+.42*r.y);c=mix(vec3(1.,.55,.17),vec3(1.,.36,.07),ag/life);}
  else if(ty<3.5){float a=i/n*18.8496;if(r.z<.62){vec3 x=normalize(vec3(cos(sd*40.),.45*sin(sd*31.),sin(sd*40.))),y=normalize(cross(x,vec3(.25,.6,1.)));d=x*cos(a)+y*sin(a);sp=1.02+.02*r.x;}else{sp*=.42;c=D.rgb;}}
  else if(ty<4.5){float b=floor(r.x*13.);d=normalize(sph(b,13.,sd)+vec3(0.,.35,0.)+(vec3(r.y,r.z,r.w)-.5)*.16);sp=.55+.55*r.w;tl=.50;g=6.;w=.6;c=mix(vec3(1.,.56,.18),B.rgb,step(.8,r.w));}
  else if(ty<5.5){float b=mod(i,24.);d=sph(b,24.,sd);sp=.9;tl=.20;}
  float a1=max(0.,ag-tl*smoothstep(0.,.5,ag));
  if(ag>go)return;
  h=way(d*sp,R,k,g,ag);t=way(d*sp,R,k,g,a1);
  if(ty>4.5&&ty<5.5&&ag>.75){float q=ag-.75,b=floor(i/24.);vec3 x=normalize(cross(d,vec3(.3,1.,.2))),y=cross(d,x);float a=b*1.5708+.7;vec3 e=(x*cos(a)+y*sin(a))*(.8+.2*r.x);h=way(d*sp,R,k,g,.75)+way(e+d*.25,R*.42,2.2,g,q);t=way(d*sp,R,k,g,.75)+way(e+d*.25,R*.42,2.2,g,max(0.,q-.18));c=D.rgb;}
  h+=A.xyz;t+=A.xyz;float u=ag/go,f=exp(-u*1.7)*smoothstep(1.,.72,u);
  c=mix(c,vec3(1.,.93,.80),exp(-ag*7.)*.75)*f*11.;
  if(ty>5.5){float tw=step(.72,h11(floor(uT*17.+r.x*40.)+i));c=mix(c,vec3(9.,7.6,5.)*tw*smoothstep(1.,.7,u),smoothstep(.40,.52,u));}
  else c*=mix(1.,.45+.9*h11(floor(uT*22.)+i*3.),smoothstep(.5,.9,u)*.7);}
 if(uMir>.5){h.y=2.*uLake-h.y;t.y=2.*uLake-t.y;h.xz+=2.5*sin(uT*2.1+i)*vec2(1.,.6);c*=.30;w*=2.2;}
 h-=uCamW;t-=uCamW;float dist=length(h);c*=exp(-dist*.00038);mat3 V=mat3(viewMatrix);vec3 hv=V*h,tv=V*t;if(hv.z>-2.||tv.z>-2.)return;
 vec4 a=projectionMatrix*vec4(hv,1.),b=projectionMatrix*vec4(tv,1.);float pxm=projectionMatrix[1][1]*uR.y*.5/-hv.z;vec2 px=2./uR;
 if(glow>0.){vQ=vec3(position.xy,1.);a.xy+=position.xy*vec2(projectionMatrix[0][0],projectionMatrix[1][1])*glow;gl_Position=a;vP=h;vC=c;return;}
 vec2 e=(a.xy/a.w-b.xy/b.w)/px;float l=length(e);e=l>.01?e/l:vec2(0.,1.);vec2 o=vec2(-e.y,e.x);float W=clamp(w*pxm,1.3,5.);bool hd=position.y>0.;vec4 q=hd?a:b;
 q.xy+=(o*position.x*W+e*(hd?W:-W*.4))*px*q.w;gl_Position=q;vP=hd?h:t;vC=c;vQ=vec3(position.x,position.y*.5+.5,0.);}`
const FRAG = `in vec3 vP,vC,vQ;layout(location=0) out vec4 o0;void main(){float z=texelFetch(tV,ivec2(gl_FragCoord.xy),0).b,d=length(vP);
 if(uMir>.5){if(z<=0.||vQ.z>.5)discard;float y=uCamW.y+vP.y/d*z;if(abs(y-uLake)>.45+z*.0012)discard;}else if(z>0.&&z<d)discard;
 float a;if(vQ.z>.5){float r=dot(vQ.xy,vQ.xy);if(r>1.)discard;a=(1.-r)*(1.-r);}else a=exp(-vQ.x*vQ.x*3.2)*(.10+.90*pow(vQ.y,2.6));
 o0=vec4(vC*a,0.);}`
const NF = 4, NP = 150
const FOUNT = `uniform vec4 uAnar[${NF}];out vec3 vP,vC;out vec3 vQ;
void main(){gl_Position=vec4(9.,9.,9.,1.);vP=vC=vQ=vec3(0.);int f=gl_InstanceID/${NP};float i=float(gl_InstanceID-f*${NP});vec4 F=uAnar[f];if(F.w<=0.)return;float r=h11(i+.7),s=h11(i*1.7+3.1),l=.75+.65*r,n=uT/l+s,ag=fract(n)*l,q=h21(vec2(floor(n),i));
 float a=q*6.283,sp=.35+.75*h11(q*91.+i);vec3 v=vec3(cos(a)*sp,4.4+2.4*h11(q*37.),sin(a)*sp)*mix(.8,1.,F.w);float b=max(0.,ag-.05);vec3 h=F.xyz+v*ag-vec3(0.,4.6*ag*ag,0.),t=F.xyz+v*b-vec3(0.,4.6*b*b,0.);h-=uCamW;t-=uCamW;mat3 V=mat3(viewMatrix);vec3 hv=V*h,tv=V*t;if(hv.z>-.4||tv.z>-.4)return;
 vec4 A=projectionMatrix*vec4(hv,1.),B=projectionMatrix*vec4(tv,1.);vec2 px=2./uR,e=(A.xy/A.w-B.xy/B.w)/px;float L=length(e);e=L>.01?e/L:vec2(0.,1.);vec2 o=vec2(-e.y,e.x);float W=clamp(.010*projectionMatrix[1][1]*uR.y*.5/-hv.z,.9,3.);bool hd=position.y>0.;vec4 g=hd?A:B;g.xy+=(o*position.x*W+e*(hd?W:-W))*px*g.w;gl_Position=g;vP=hd?h:t;
 vC=mix(vec3(9.,5.6,2.4),vec3(6.,1.7,.3),ag/l)*(1.-ag/l)*(.5+.5*step(.4,h11(floor(uT*30.)+i)))*F.w;vQ=vec3(position.x,position.y*.5+.5,0.);}`
export function fireworks({P,K,C:cam},H) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const v4 = n => val(Array.from({length:n}, () => new T.Vector4)), uni = {uShA:v4(SHELLS),uShB:v4(SHELLS),uShC:v4(SHELLS),uN:val(PER[0]),uLake:val(K.LAKE),uSoft:val(calm ? .3 : 1),uR:P.D.uR,tV:P.D.tV,uAnar:v4(NF)}
  const make = (vs,mir,n,name) => {
    const g = new T.InstancedBufferGeometry;
    g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));
    g.setIndex([0,1,2,0,2,3]);
    g.instanceCount = n;
    g.boundingSphere = new T.Sphere(new T.Vector3,1e6);
    const m = new T.Mesh(g,new T.ShaderMaterial({
      glslVersion:T.GLSL3,uniforms:{...U,...uni,uMir:val(mir)},vertexShader:HEAD.replace(/^/, '')+vs,fragmentShader:HEAD+FRAG,side:T.DoubleSide,
      transparent:true,depthTest:false,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor
    }));
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.name = name;
    P.fx.add(m);
    return m
  }
  const sky = make(VERT, 0, SHELLS*PER[0], 'shells'), lake = make(VERT, 1, SHELLS*PER[0], 'shells_lake'), fount = make(FOUNT, 0, NF*NP, 'fountains')
  let seed = 4711, last = -1e9, next = 0, left = 0, slot = 0, salvo = 0, final = 0, spots = [], flash = -9;
  const R = () => (seed = seed*16807%2147483647)/2147483647, pick = a => a[R()*a.length|0],
    shells = Array.from({length:SHELLS}, () => null), sounds = [], log = []
  // one shell for the burst at time t
  function plan(t,st) {
    const menu = st.mode == 'menu', c = cam.position, s = Math.min(K.LEN-1, st.s+(menu ? 0 : 45)), dip = menu ? 0 : Math.max(-.22, K.slope(s)*.32), h = menu ? -cam.rotation.y : K.head(s)+(final && slot%2 ? 2.75 : 0);
    let best = null;
    for (let i = 0;i < 9;i++) {
      const a = h+(R()+R()-1)*(final ? .62 : .95), d = 430+620*R(), x = c.x+Math.sin(a)*d, z = c.z-Math.cos(a)*d, r = d*(.13+.085*R()),
        g = H(x, z), y = Math.max(c.y+d*(.055+.13*R()+dip), (Number.isFinite(g) ? g : 0)+r*1.25), up = (y-c.y)/d, near = shells.some(q => q && q.t > t-2 && Math.abs(q.a-a) < .22 && Math.abs(q.up-up) < .12), e = Math.max(0, up-.20-dip)*6+(near ? .5 : 0)+R()*.1;
      if (!best || e < best.e) best = {a,d,x,y,z,r,up,e,t}
    }
    const k = R(), ty = final ? pick([WILLOW,CHRYS,PEONY,PALM,WILLOW]) : k < .26 ? PEONY : k < .46 ? CHRYS : k < .62 ? WILLOW : k < .73 ? RING : k < .84 ? PALM : k < .92 ? CROSS : CRACKLE, c1 = pick(C), c2 = pick(C);
    Object.assign(best, {ty,c1:ty == WILLOW ? GOLD : c1,c2});
    const i = slot++%SHELLS;
    shells[i] = best;
    uni.uShA.value[i].set(best.x, best.y, best.z, t);
    uni.uShB.value[i].set(...best.c1, ty+.02+.96*R());
    uni.uShC.value[i].set(...best.c2, best.r);
    const far = Math.hypot(best.d, best.y-c.y);
    sounds.push({t:t-RISE*.9,kind:'rise',far}, {t:t+Math.min(1.9, far/560),kind:ty == CRACKLE ? 'crackle' : 'boom',far,big:best.r/110});
    if (sounds.length > 60) sounds.splice(0, 20);
    log.push(t);
    if (log.length > 200) log.shift()
  }
  return {
    sounds,log,shells,
    visible(on) {
      sky.visible = on;
      lake.visible = fount.visible = false;
      if (!on) sounds.length = 0
    },
    // number of shells that follow each other quickly
    salvo(n) {salvo = Math.max(salvo, calm ? 2 : n)},
    fountains(anchors) {
      spots.length = 0;
      for (const w of K.TOWERS)
        for (const sd of [-1,1]) {
          const a = anchors.filter(q => q[1] == sd && Math.abs(q[0]-(w.s0-6)) < 9).sort((a,b) => Math.abs(a[0]-w.s0+6)-Math.abs(b[0]-w.s0+6))[0];
          if (a) spots.push({s:a[0],x:a[2],y:a[3]+.05,z:a[4]})
        }
    },
    event(n) {
      if (n == 'start') {
        final = 0;
        this.salvo(7)
      }
    },
    update(t,dt,st) {
      if (Math.abs(t-last) > 2) {                                             // the clock was set: begin afresh
        sounds.length = 0;
        for (const q of uni.uShC.value) q.w = 0;
        shells.fill(null);
        next = t+RISE+.3;
        left = 4
      }
      last = t;
      if (st.mode == 'menu') final = 0;
      // the finale rises while the rider enters the last gate and opens behind it
      if (!final && st.mode == 'play' && st.s > K.FINISH-32) {
        final = 1;
        this.salvo(22)
      }
      if (K.ROUTE === K.HOME) for (const [a,n] of [[K.LEAP?.s0-30,6],[K.zone('lakeSweep').a,8],[K.zone('finalStraight').a,10]]) if (st.s > a && st.s-Math.max(.1, st.r.v)*dt*1.5 <= a && st.mode == 'play') this.salvo(n);
      // never two moments of burst closer than half a second: less than three flashes a second
      while (dt > 0 && next < t+RISE) {
        plan(next, st);
        // partners burst in the same moment: a fuller sky, not one flash more
        if (!calm && R() < (salvo > 0 ? .7 : .45)) plan(next+.02, st);
        if (final && !calm) plan(next+.03, st);
        if (salvo > 0) {
          salvo--;
          next += .5+.12*R()
        } else if (left > 0) {
          left--;
          next += .6+.35*R()
        } else {
          left = calm ? 0 : 2+R()*4|0;
          next += calm ? 3.2 : 1+.8*R()
        }
      }
      // light of the bursts on the land
      const D = U.uBuD.value.set(0, 0, 0), L = U.uBuC.value.set(0, 0, 0), c = cam.position;
      for (const q of shells) {
        if (!q || t < q.t || t > q.t+3) continue;
        const a = t-q.t, k = Math.min(1, a*14)*(Math.exp(-a*2.6)+.10*Math.exp(-a*.8))*Math.min(1.5, (560/q.d)**1.3)*q.r/85*(calm ? .18 : .62), dx = q.x-c.x, dy = q.y-c.y, dz = q.z-c.z, e = k/Math.hypot(dx, dy, dz);
        L.x += k*(q.c1[0]*.75+.25);
        L.y += k*(q.c1[1]*.75+.25);
        L.z += k*(q.c1[2]*.75+.25);
        D.x += dx*e;
        D.y += dy*e;
        D.z += dz*e
      }
      const sum = L.x+L.y+L.z;                                              // many at once do not turn night into day
      if (sum > 0) L.multiplyScalar(1/(1+sum*.42));
      if (D.lengthSq() < 1e-9) D.set(0, 1, 0); else D.normalize();
      const n = PER[Math.min(3, P.lite)];
      uni.uN.value = n;
      sky.geometry.instanceCount = SHELLS*n;
      lake.geometry.instanceCount = SHELLS*n;
      lake.visible = P.lite < 3;
      const near = spots.filter(q => Math.abs(q.s-st.s) < 120).sort((a,b) => Math.abs(a.s-st.s)-Math.abs(b.s-st.s)).slice(0, NF);
      fount.visible = near.length > 0;
      uni.uAnar.value.forEach((f,i) => {
        const q = near[i];
        if (q) f.set(q.x, q.y, q.z, .75+.25*Math.sin(t*1.3+q.s)); else f.w = 0
      })
    }
  }
}
