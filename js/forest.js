// THE FOREST: pines, maples, smoke trees, oaks, birches and thickets on the slopes beside the wall, trees that lean over its parapet, and the crooked ones that grow out of its paving.
// Close by: real models (wood + leaf pictures; within a few metres single leaves are added). From ~70 m: pictures of the same models, taken from 36 sides while loading, lit live.
// exports besides build(): gust(x,z,t) 0..1 and GUST (the same function in GLSL, needs uWind and uT) so that grass and sound move with the trees.
import * as T from 'three'
import {mat,U,SUN,V3} from './core.js'
import {image,load} from './tex.js'
import {ask,get,unpak} from './pak.js'
import {ticker} from './tick.js'
import {feet} from './forest_foot.js'
import {still} from './multi.js'
import {MOVED,onWall} from './route_check.js'
const A = 'assets/forest/', val = v => ({value:v}), TAU = Math.PI*2, MX = 24
// ---- wind: gust fronts that travel over the land
export const GUST = `float gust(vec2 w){vec2 d=normalize(uWind.xy);float u=dot(w,d),v=dot(w,vec2(-d.y,d.x)),a=sin((u-11.*uT)/34.+1.7*sin(v/61.+uT*.05)),b=sin((u-14.*uT)/15.+1.3*sin(v/37.+2.)+.7),c=sin((u*.9+v*.3-9.*uT)/7.3+2.1*sin(v/23.));return smoothstep(.34,.84,.5+.27*a+.14*b+.07*c);}
`
export function gust(x,z,t=U.uT.value) {
  const W = U.uWind.value, l = Math.hypot(W.x, W.y) || 1, dx = W.x/l, dz = W.y/l, u = x*dx+z*dz, v = -x*dz+z*dx, s = Math.sin,
    g = .5+.27*s((u-11*t)/34+1.7*s(v/61+t*.05))+.14*s((u-14*t)/15+1.3*s(v/37+2)+.7)+.07*s((u*.9+v*.3-9*t)/7.3+2.1*s(v/23)),
    k = Math.min(1, Math.max(0, (g-.34)/.50));
  return k*k*(3-2*k)
}
// ---- late October. Albedo (linear) of the leaves: three key colours per kind of tree; the tint 0..1 of a tree runs through them, and inside one crown the shaded lower leaves lag behind the sunny top
export const PAL = [
  [[.024,.033,.018],[.040,.045,.020],[.068,.062,.025]],       // pine: blue-green, dark green, dusty olive
  [[.118,.025,.013],[.195,.046,.014],[.255,.104,.020]],       // maple: crimson, scarlet, orange
  [[.088,.021,.015],[.142,.034,.015],[.186,.074,.021]],       // smoke tree: wine, dull red, rust
  [[.066,.036,.020],[.115,.059,.025],[.175,.108,.032]],       // oak: brown, russet, ochre
  [[.215,.130,.026],[.330,.215,.032],[.200,.190,.034]],       // birch: old gold, gold, greenish yellow
  [[.200,.150,.030],[.100,.098,.024],[.046,.066,.019]],       // elm: yellow, olive, green
  [[.13,.10,.07],[.13,.10,.07],[.13,.10,.07]],                // bare twigs
  [[.120,.062,.026],[.092,.066,.026],[.070,.068,.024]]
// thicket: rust, brown, olive
]
const AVG = [[.052,.056,.026],[.300,.073,.019],[.278,.056,.022],[.235,.124,.030],[.331,.202,.030],[.099,.122,.027],[.135,.092,.056],[.099,.122,.027]]   // mean colour of the leaf pictures
const NAZ = 12, EL = [-9,13.5,40], FR = 128, SS = 3
const TINT = `uniform vec3 uPal[${8*3}];vec3 tint(float t,int s){t=clamp(t,0.,1.)*2.;return t<1.?mix(uPal[s*3],uPal[s*3+1],t):mix(uPal[s*3+1],uPal[s*3+2],t-1.);}
const float T_IN=.24,T_OUT=-.10;      // shift of the tint: shaded leaves, sunny leaves
float stand(float lo,float h){return mix(.30,1.,smoothstep(lo-.62,lo+.10,h));}   // light from the sky between neighbours; lo = height of the neighbours
`
const VBASE = 'uniform vec3 uCamW,uSunD;uniform vec4 uWind,uRd;\n'+GUST+`
out vec4 vT,vS;uniform vec4 uM[${MX}];uniform vec4 uL;uniform float uWk,uPx;uniform vec4 uGn[${MX}];uniform float uGt[${MX}];flat out float vGt;
`+TINT
const VDECL = VBASE+`
in vec4 iA,iB,aPv,aW;out vec3 vF;uniform float uNr;uniform vec4 uR4;
// sway of the whole tree and of its limbs. h = height share, r = metres from the trunk, ph = phase of the limb. The swinging part never moves faster than a third of a pixel per frame, so the picture stays sharp
vec3 sway(vec3 q,float sc,float rn,float H,float ph,float g,float d){float h=max(0.,q.y)/(H*sc),r=length(q.xz),w=2.1/sqrt(max(.3,H*sc*.1)),tt=uT*w+rn*40.;vec2 e=normalize(uWind.xy);
 float A=H*sc*h*h*(.004+.026*g)*uWk,b=r*(.004+.012*g)*uWk,t2=uT*(3.1+2.*fract(ph*7.3))+ph*39.,k=min(1.,18.*uPx*d/(A*w*.7+b*4.+1e-4));b*=k;
 vec2 o=e*A*(1.+k*(.55*sin(tt)+.2*sin(tt*2.3+1.)))+vec2(-e.y,e.x)*A*.45*k*sin(tt*.83+2.);return vec3(o.x+e.x*b*sin(t2),-A*.12*h+b*.9*sin(t2*.77+ph*17.),o.y+e.y*b*sin(t2));}
`
// one tree, near and middle distance. iA = place + scale, iB = turn, tint, stand (4 bit sun, 4 bit sky), model. uL = thinning: distance where it starts, least share, on/off, kind of mesh (-1 single leaves, 1 near, 2 middle)
const VERTEX = `{int mi=int(iB.w*255.+.5);vec4 M=uM[mi];int sp=int(M.w+.5);float cy=cos(iB.x*6.2831853),sy=sin(iB.x*6.2831853),sc=iA.w;mat3 Ry=mat3(cy,0.,-sy,0.,1.,0.,sy,0.,cy);
 vGt=uGt[mi];p*=.001;vec3 pv=aPv.xyz*.001;float hs=h21(iA.xz*.731),d=distance(iA.xyz+vec3(0.,M.x*sc*.5,0.),uCamW),leaf=aC.z,rk=aPv.w/32767.,g=gust(iA.xz)*uWind.z;
 if(leaf>.5){float kp=uL.z>0.?clamp(pow(uL.x/max(d,.1),1.06),uL.y,1.):1.,s=inversesqrt(kp)*sat((kp*1.12-rk)/(.12*kp)),nr=sat((uNr-d)/(uNr*.4));s*=uGn[mi].w*pow(max(sc,1.),-.62);if(uL.w<0.)s=sat(nr*1.7-rk*.7);else if(uL.w==1.&&rk>.78)s*=1.-nr;p=pv+(p-pv)*s;
  vec3 q=p-pv;float l=length(q),f=uT*(5.+4.*fract(rk*91.7))+rk*371.+hs*50.,k=(uL.w<0.?2.6:1.)*(.010+.060*g*g+.02*g)*uWk*smoothstep(120.,30.,d);k*=min(1.,(uL.w<0.?30.:15.)*uPx*d/(k*l*7.+1e-5));p+=n*l*k*sin(f)+vec3(q.z,0.,-q.x)*k*.8*sin(f*.71+1.3);}
 vec3 q=Ry*(p*sc);float hh=q.y/(M.x*sc);q+=sway(q,sc,hs,M.x,aW.w,g,d);p=q+iA.xyz;n=Ry*n;
 vec2 sl=normalize(vec2(cy*uSunD.x-sy*uSunD.z,sy*uSunD.x+cy*uSunD.z));vec3 cf=vec3(aW.x,(aW.yz*255.-128.)/127.);
#ifdef BAKE
 vS=vec4(cf,0.);vT=vec4(1.,1.,1.,M.w);vF=vec3(d,hs,1.);
#else
 float e=smoothstep(.0,.42,aC.x),lo=mod(floor(iB.z*255.+.5),16.)/15.;vS=vec4(sat(cf.x+cf.y*sl.y+cf.z*sl.x),g,M.y*sc,rk);vT=vec4(tint(iB.y+mix(T_IN,T_OUT,e)+(aC.y-.5)*.30,sp)*uGn[mi].rgb,M.w);
 vF=vec3(uL.w==2.&&mi>=${'NFAR'}?min(d,uR4.z):d,hs,stand(lo,hh));
#endif
 }`
const DECL = `
#ifdef BAKE
uniform vec3 uView;
#define EYE uView
#else
#define EYE normalize(vP)
#endif
flat in float vGt;in vec4 vT,vS;in vec3 vF;uniform float uOne;uniform sampler2D tLc,tLn,tBc,tBn,tKc,tKn;uniform vec4 uL,uR4,uCal;uniform vec2 uDS;
// coverage of a leaf picture: crisp close by, true average coverage when it shrinks
float cut(float al,vec2 dx,vec2 dy){float l=.5*log2(max(max(dot(dx,dx),dot(dy,dy)),1e-14))+(uL.w<0.?10.:11.);return al-mix(.38,.27+.24*ign(gl_FragCoord.xy+17.),sat(l*.45-.1));}
bool faded(float d){float a=ign(gl_FragCoord.xy+3.);return a<smoothstep(uR4.z,uR4.w,d)||a>=smoothstep(uR4.x,uR4.y,d);}   // drawn between uR4.xy (in) and uR4.zw (out)
// leaves and twigs never come between your eye and the rider: they thin out in a tube round that line
bool tunnel(float thin){if(thin<.5||dot(vP,vP)>90.)return false;vec3 R=uRd.xyz+vec3(0.,1.15,0.)-uCamW;float k=clamp(dot(vP,R)/max(dot(R,R),.01),0.,1.);return ign(gl_FragCoord.xy+7.)>=smoothstep(1.15,2.7,length(vP-R*k));}
`
const CUT = `vec2 dx=dFdx(vU)*.72,dy=dFdy(vU)*.72;bool leaf=vC.z>.5;
#if defined(DEPTH)||defined(PRE)||defined(BAKE)
 #if defined(PRE)&&!defined(DEPTH)
 if(faded(vF.x))discard;
 if(tunnel(leaf?1.:step(-.055,vS.w*32.767)))discard;
 #endif
 if(leaf){float ed=1.;
 #ifndef DEPTH
  ed=abs(dot(normalize(cross(dFdx(vP),dFdy(vP))),EYE));
 #endif
  if(cut(textureGrad(tLc,vU,dx,dy).a,dx,dy)<0.||ed<(uL.w<0.?.02:.10+.16*ign(gl_FragCoord.xy+9.)))discard;}
#else
 if(uOne>.5){if(faded(vF.x))discard;if(tunnel(leaf?1.:step(-.055,vS.w*32.767)))discard;if(leaf&&(cut(textureGrad(tLc,vU,dx,dy).a,dx,dy)<0.||abs(dot(normalize(cross(dFdx(vP),dFdy(vP))),EYE))<(uL.w<0.?.02:.10+.16*ign(gl_FragCoord.xy+9.))))discard;}      // no depth-first pass on weak cards: the leaf is cut out here
#endif
`
// light that reaches leaves outside the two sharp shadow maps comes from the baked light inside the crown
// the same beyond the distance where whole trees (not cards) cast shadows, so that all levels of detail are lit alike
export const CROWN = `float sv=1.;{vec3 q=(uSM[1]*vec4(vP,1.)).xyz;float a=ign(gl_FragCoord.xy);if(any(greaterThan(abs(q-.5),vec3(.485-.05*a)))||ign(gl_FragCoord.xy+41.)<smoothstep(uDS.x*.62,uDS.x*.96,vF.x)){sv=1.-pow(1.-min(vS.x,.985),uDS.y);G=uSunD*(vS.z*.75+.6)/(uSR.z*1.6);}}`
// gust: the crown leans down-wind and shows the pale undersides of its leaves
const PALE = `vec3 PALE(vec3 c,float g,float k){float w=(g-.30)*k;return c*(1.+.95*w)+vec3(.034,.027,.013)*max(w,0.);}
vec3 LEAN(vec3 n,float g){vec2 e=normalize(uWind.xy);return normalize(n+vec3(e.x,.12,e.y)*(g-.3)*.42);}
`
// colour of light that has passed through a leaf (TRC); light that has gone through several leaves already: soft, reaches where the direct sun does not (SCAT)
const TRC = PALE+`vec3 SCAT(vec3 t,float sv,float R){vec3 w=vP+uCamW;return t*t/max(max(t.r,max(t.g,t.b)),1e-3)*sunAt(w.y)*sunM(w)*csh(w)*shad1(vP+uSunD*(R*.9+.5))*pow(max(sv,.004),.45)*uCal.w;}
vec3 TRC(vec3 c,float sp){float m=max(c.r,max(c.g,c.b));return c*(.50+.50*c/max(m,1e-4))*vec3(1.55,1.60,1.05)*(sp<.5?uCal.y:uCal.x)*vGt;}
`
const FRAG = CUT+`
#ifndef DEPTH
 if(leaf){vec4 t=textureGrad(tLc,vU,dx,dy),m=textureGrad(tLn,vU,dx,dy);vec3 V=normalize(-vP),Fc=normalize(cross(dFdx(vP),dFdy(vP)));
 #ifdef BAKE
 V=uView;
 #endif
 if(dot(Fc,V)<0.)Fc=-Fc;vec3 Nc=normalize(vN);
 bool pn=vT.w<.5;N=normalize(Fc*(pn?.30:.70)+Nc*(pn?.90:.62)+V*(pn?.25:.10));vec2 tx=(m.xy*2.-1.);N=tnorm(N,vP,vU,vec3(tx*1.25,1.));{float nv=dot(N,V);if(nv<.25)N=normalize(N+V*(.25-nv));}
 vec3 c=t.rgb*vT.rgb*(.80+.40*vC.y);alb=c;ro=.78;ao=vC.x*mix(.6,1.,m.a);float th=m.b;if(pn){float ti=smoothstep(.45,1.,m.a);alb=c=mix(c*vec3(.70,.55,.50),c*vec3(1.14,1.10,1.),ti);}tr=TRC(c,vT.w)*th;
 G=dot(Fc,uSunD)<0.?-Fc:Fc;
 #ifndef BAKE
 ao*=vF.z;float gk=vT.w<.5?.35:1.;alb=PALE(alb,vS.y,gk);tr*=1.+(vS.y-.3)*.80*gk;N=LEAN(N,vS.y);
 emi+=SCAT(tr,vS.x,vS.z);
 #endif
 }
 else{float D=vF.x,h=vC.y,rad=-vS.w*32.767;int sp=int(vT.w+.5);vec4 b=textureGrad(tBn,vU*1.25,dx*1.25,dy*1.25),k=textureGrad(tKn,vU,dx,dy);vec3 cb=textureGrad(tBc,vU*1.25,dx*1.25,dy*1.25).rgb,ck=textureGrad(tKc,vU,dx,dy).rgb;float bg=dot(cb,vec3(.33)),kg=dot(ck,vec3(.33)),big=n2(vU*vec2(2.3,.8)+vF.y*31.),fi=smoothstep(.02,.09,rad);vec3 tn=vec3((b.xy*2.-1.)*1.5,1.);
  if(sp==0){float up=smoothstep(.26,.56,h+.12*(big-.5));vec3 lo=mix(cb,vec3(bg)*vec3(1.12,1.,.88),.45)*.95,hi=vec3(.40,.165,.062)*(.45+3.1*bg);alb=mix(lo,hi,up);alb=mix(vec3(.150,.088,.050),alb,fi);ro=.86;}
  else if(sp==4){float l1=smoothstep(.68,.74,n2(vec2(vU.x*9.,vU.y*62.))*n2(vec2(vU.x*3.+4.,vU.y*7.))*1.75),kn=smoothstep(.70,.80,n2(vU*vec2(2.,1.9)+7.));vec3 w=mix(vec3(.52,.49,.44),vec3(.60,.54,.46),big)*(.86+.22*n2(vU*vec2(30.,200.)));w=mix(w,vec3(.045,.035,.03),max(l1*.85,kn));w=mix(w,cb*.6,smoothstep(.09,.0,h));alb=mix(vec3(.085,.055,.045),w,smoothstep(.014,.035,rad));tn.xy*=.25+.75*max(kn,smoothstep(.1,.0,h));ro=.62;}
  else if(sp==3||sp==6){alb=mix(cb,vec3(bg)*vec3(1.05,1.,.94),.62)*1.02;if(sp==6)alb=mix(alb,vec3(bg)*vec3(1.55,1.48,1.36),.6);alb=mix(vec3(.10,.078,.058),alb,fi);ro=.9;}
  else{tn=vec3((k.xy*2.-1.)*1.2,1.);alb=mix(ck,vec3(kg)*vec3(1.03,1.,.95),.55)*.62;alb=mix(vec3(.105,.075,.055),alb,fi);ro=.85;}
  float ms=smoothstep(.55,.85,n2(vU*vec2(5.,2.))*.6+n2(vU*17.)*.3+.3*smoothstep(.10,.0,h));alb=mix(alb,vec3(.075,.085,.028),ms*.45*fi);
  alb*=mix(.55,1.,sat(b.a*1.4-.35));N=tnorm(N,vP,vU,normalize(mix(vec3(0,0,1),tn,fi*smoothstep(90.,20.,D))));ao=vC.x*vF.z;}
 #ifndef BAKE
 CROWNX
 if(sv<1.){float st=min(1.,sv*(vT.w<.5?1.:uCal.z));emi+=(alb*(1.-sv)*env(N,.83)+tr*(1.-st)*env(-N,.83))*ao;alb*=sv;tr*=st;}
 #endif
#endif`.replace('CROWNX', CROWN)
// far trees: a card that shows the picture taken from the nearest of 36 directions. Trees come from a texture, the instance only carries its number
const IVERT = `{int ii=int(iI+.5);ivec2 ic=ivec2(ii&511,ii>>9);vec4 iA=texelFetch(tTA,ic,0),iB=texelFetch(tTB,ic,0);int mi=int(iB.w*255.+.5);vec4 M=uM[mi];int sp=int(M.w+.5);vec4 B=uBx[mi];vec3 ft=iA.xyz;float d0=distance(ft.xz,uCamW.xz),sc=iA.w*(uSunView>.5?mix(1.,1.27,smoothstep(190.,270.,d0)):inversesqrt(clamp(${'SHARE'}./d0,.35,1.))),hs=h21(iA.xz*.731);   // fewer trees far away, each a little larger
 #ifdef LAND
  if(d0>130.&&uSunView<.5)ft.y+=(hDrawn(ft.xz)-hC(ft.xz)-.15)*smoothstep(130.,190.,d0);   // distant ground is drawn with larger triangles: stand on those
 #endif
 vec3 ce=ft+vec3(0.,B.y*sc,0.),to=uSunView>.5?uSunD:uCamW-ce;float d=length(to);to/=d;float g=gust(iA.xz)*uWind.z;
 vec3 X=normalize(vec3(to.z,0.,-to.x)),Y=cross(to,X);float R=B.x*sc;vec3 o=(X*p.x+Y*p.y)*R;float hh=(p.y*.5+.5),tt=uT*1.3+hs*40.;vec2 wd=normalize(uWind.xy);o.xz+=wd*M.x*sc*hh*hh*uWk*((.004+.026*g)*(1.+.55*sin(tt)*min(1.,18.*uPx*d/.3))+g*1.4*uPx*d/(M.x*sc));
 float az=atan(to.x,to.z)-iB.x*6.2831853,el=asin(to.y)*57.29578;vK=vec3(az/6.2831853*${NAZ}.+${NAZ*4}.,el<${EL[1].toFixed(1)}?sat((el-(${EL[0].toFixed(1)}))/${(EL[1]-EL[0]).toFixed(1)}):1.+sat((el-${EL[1].toFixed(1)})/${(EL[2]-EL[1]).toFixed(1)}),float(mi));
 p=ce+o;if(uSunView<.5)p+=to*min(R*.55,d*.3);n=to;
 float cy=cos(iB.x*6.2831853),sy=sin(iB.x*6.2831853);vec2 sl=normalize(vec2(cy*uSunD.x-sy*uSunD.z,sy*uSunD.x+cy*uSunD.z));vGt=uGt[mi];vS=vec4(sl.y,sl.x,g,M.y*sc);vF=vec3(d,iB.x*6.2831853,hs);vec3 G1=uGn[mi].rgb;vT=vec4(tint(iB.y+T_IN,sp)*G1,M.w);vT1=vec4(tint(iB.y+T_OUT,sp)*G1,uGn[mi].w*pow(max(iA.w,1.),-.55));
 float zz=floor(iB.z*255.+.5),hi=floor(zz/16.);vH=vec3((position.y*B.x+B.y)/M.x,hi/15.,(zz-hi*16.)/15.);
 vQ=position.xy*.5+.5;vLo=clamp(log2(max(1e-3,${FR}.*uPx*d/(2.*R)))-.35,0.,4.4);}`.replace('SHARE', 'SHR')
const IDECL = `flat in float vGt;in vec4 vT,vT1,vS;in vec2 vQ;in vec3 vK,vF,vH;in float vLo;uniform vec2 uDS;uniform sampler2D tI0,tI1,tI2;uniform vec4 uR4,uCal;uniform vec2 uAt;
`+TINT.split('\n').slice(1).join('\n')+`// one picture per tree; it changes to the next one in a narrow band, at another angle for every tree
vec2 fr(){float a=ign(gl_FragCoord.xy+29.),h=(vF.z-.5)*.5;float x=floor(vK.x),fx=smoothstep(.44+h,.56+h,vK.x-x),y=floor(vK.y),h2=fract(vF.z*7.31)*.5+.25,fy=smoothstep(h2-.07,h2+.07,vK.y-y);x=mod(x+step(a,fx),${NAZ}.);y=min(2.,y+step(fract(a*7.31+.37),fy));float m=floor(vK.z+.5),r=floor((m+.25)/uAt.x),c=m-r*uAt.x;vec2 q=clamp(vQ,.012,.988);return (vec2(c*${NAZ}.+x,r*3.+y)+q)/vec2(uAt.x*${NAZ}.,uAt.y*3.);}
`
// wood keeps its width when the picture shrinks, so trunks never vanish under the crowns
const ICUT = `vec2 uv=fr();vec4 t=textureLod(tI0,uv,vLo);
#ifdef DEPTH
const float lf=1.;
#else
vec4 a4=textureLod(tI1,uv,vLo);float ia=1./max(t.a,.02),lf=smoothstep(.0,.22,a4.w*ia);
#endif
#if defined(DEPTH)||defined(PRE)
 #if defined(PRE)&&!defined(DEPTH)
 if(ign(gl_FragCoord.xy+3.)>=smoothstep(uR4.x,uR4.y,vF.x))discard;
 #endif
 float al=t.a*mix(1.+1.2*vLo,1.+.13*vLo,lf)*vT1.w;if(al<mix(.40,.03+.94*ign(gl_FragCoord.xy+17.),sat(.30+.24*vLo)))discard;
#endif
`
const IFRAG = ICUT+`
#ifndef DEPTH
 {vec4 a=a4*ia,b=textureLod(tI2,uv,vLo)*ia;vec3 nl=a.xyz*2.-1.;float cy=cos(vF.y),sy=sin(vF.y);nl=vec3(cy*nl.x+sy*nl.z,nl.y,-sy*nl.x+cy*nl.z);N=normalize(nl);float gk=(vT.w<.5?.35:1.)*lf;N=LEAN(N,.3+(vS.z-.3)*lf);
 float e=smoothstep(.0,.36,b.x);vec3 c=t.rgb*ia*mix(vec3(1.),mix(vT.rgb,vT1.rgb,e),lf);ro=.75;ao=b.x*stand(vH.z,vH.x);tr=TRC(c,vT.w)*sat((a.w-.25)/.75)*lf*(1.+(vS.z-.3)*.80*gk);alb=PALE(c,vS.z,gk);
 // sun: light inside the crown (baked), and beyond the shadow maps the shade of the neighbours towards the sun
 vec3 q=(uSM[2]*vec4(vP,1.)).xyz;float k2=smoothstep(.41,.47,max(abs(q.x-.5),abs(q.y-.5))),cu=mix(1.,smoothstep(vH.y-.10,vH.y+.16,vH.x+(t.g*ia-.12)*.35),k2);
 vec3 cf=vec3(b.y,(b.zw*255.-128.)/127.);float s0=clamp(cf.x+cf.y*vS.x+cf.z*vS.y,.01,.985),sv=1.-pow(1.-s0,uDS.y);G=uSunD*(vS.w*.75+.6)/(uSR.z*1.6);emi+=SCAT(tr,s0,vS.w)*cu;if(vT.w<.5)alb*=mix(1.,min(1.,vGt),lf*smoothstep(-.3,.8,dot(normalize(vP),uSunD)));sv*=cu;float st=min(1.,sv*(vT.w<.5?1.:uCal.z));emi+=(alb*(1.-sv)*env(N,.83)+tr*(1.-st)*env(-N,.83))*ao;alb*=sv;tr*=st;}
#endif`
const pre = (m,cut) => {
  const f = m.fragmentShader, k = f.indexOf('layout(location=0) out vec4 oC;void main(){'),
    h = f.slice(0, k).replace('uniform vec3 uId;', ''),
    q = new T.ShaderMaterial({
      glslVersion:T.GLSL3,uniforms:m.uniforms,vertexShader:m.vertexShader,defines:{...m.defines,PRE:''},
      side:T.DoubleSide,colorWrite:false,
      fragmentShader:h+`layout(location=0) out vec4 oC;void main(){${cut}oC=vec4(0.);}`
    });
  q.userData = {core:1,pre:m};
  m.depthFunc = T.EqualDepth;
  m.depthWrite = false;
  return q
}
const SHR = 900                                                                  // from this distance on fewer trees are drawn
// meshes come from workers, a few trees each
const grow = async(n,got) => {
  const raw = (await get(A+'trees.bin')).buffer;
  return new Promise((ok,no) => {
    const nw = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4)>>1)), W = [];
    let left = n;
    const end = () => {
      for (const w of W) w.terminate()
    };
    for (let k = 0;k < nw;k++) {
      const list = [];
      for (let i = k;i < n;i += nw) list.push(i);
      const w = new Worker(new URL('./forest_geo.js',import.meta.url),{type:'module'});
      W.push(w);
      w.onmessage = e => {
        if (e.data.err) {
          end();
          no(new Error('forest: '+e.data.err));
          return
        }
        got(e.data.i, e.data.t);
        if (!--left) {
          end();
          ok()
        }
      };
      w.onerror = e => {
        end();
        no(new Error('forest worker '+e.message))
      };
      w.postMessage({base:new URL('../'+A,import.meta.url).href,list,raw})
    }
  })
}
export async function build({R,P,C,K,mods,Q}) {
  const dryHills = Q?.get("world") === "diwali"
  const tick = ticker(8), root = new T.Group, t0 = performance.now(), J = await fetch(A+'trees.json').then(r => r.json()),
    NM = J.length, MOD = [], NF = J.findIndex(m => /lean|walk/.test(m.name)), NFAR = NF < 0 ? NM : NF
  const geo = grow(NM, (i,t) => {MOD[i] = t}),
    [Oc,On,Lc,Ln,B,Kk,pl,LF,GN] = await Promise.all([
      image(A+'leaf1_c.webp'),image(A+'leaf1_n.webp', false),image(A+'leaf_c.webp'),image(A+'leaf_n.webp', false),
      load('bark_brown_02'),load('tree_bark_03'),ask('place', A+'place.bin'),
      unpak(A+'lift.bin').then(b => new Int8Array(b.buffer,b.byteOffset,b.length)).catch(() => null),
      fetch(A+'match.json').then(r => r.ok ? r.json() : {}).catch(() => ({})),geo
    ])
  for (const x of[Lc,Ln,Oc,On]) x.wrapS = x.wrapT = T.ClampToEdgeWrapping
  // flat numbers: three need not unpack them for every draw
  const F32 = a => val(new Float32Array(a.flat(2))),
    g4 = (k) => F32(Array.from({length:MX}, (_,i) => (GN[k]?.[J[i]?.name] || [1,1,1,1]).slice(0, 4))),
    uM = F32(Array.from({length:MX}, (_,i) => {
      const m = J[i];
      return m ? [m.H,m.R,m.base,m.sp] : [1,1,0,0]
    })),
    uPal = F32(PAL.map((q,s) => q.map(c => c.map((x,k) => x/AVG[s][k])))),
   uWk = val(1),
    uCal = val(new T.Vector4(1.85,.62,1.28,.26)), uPx = val(1/900), uNr = val(14), uDS = val(new T.Vector2(26,4.))
  const gt = k => val(Array.from({length:MX}, (_,i) => GN[k]?.[J[i]?.name]?.[4] ?? 1)), T0 = gt('near'), T1 = gt('mid'), TF = gt('far'),
    TL = gt('leaf'), G0 = g4('near'), G1 = g4('mid'), GF = g4('far'), GL = g4('leaf'), uOne = val(0),
    com = {uOne,uM,uPal,uWk,uCal,uPx,uNr,uDS,tLc:val(Lc),tLn:val(Ln),tBc:val(B.c),tBn:val(B.n),tKc:val(Kk.c),tKn:val(Kk.n)}
  const at0 = t => ({
      position:new T.BufferAttribute(t.p,4),normal:new T.BufferAttribute(t.n,4,true),
      uv:new T.BufferAttribute(t.uv,2),aC:new T.BufferAttribute(t.c,4,true),aPv:new T.BufferAttribute(t.pv,4),
      aW:new T.BufferAttribute(t.w,4,true)
    }),
    IX = a => new T.BufferAttribute(a,1)
  for (let i = 0;i < NM;i++) {
    const t = MOD[i];
    MOD[i] = {m:J[i],at:at0(t),i0:IX(t.i0),i1:IX(t.i1),s1:IX(t.s1),s2:IX(t.s2),near:t.near ? {at:at0(t.near),ix:IX(t.near.ix)} : null}
  }
  // ---- instance lists
  const sph = new T.Sphere(V3(),1e9),
    geom = (at,ix) => {
      const g = new T.InstancedBufferGeometry;
      for (const k in at) g.setAttribute(k, at[k]);
      g.setIndex(ix);
      g.instanceCount = 0;
      g.boundingSphere = sph;
      return g
    }
  const inst = (at,ix,cap) => {
    const g = geom(at, ix), a = new T.InstancedBufferAttribute(new Float32Array(cap*4),4), b = new T.InstancedBufferAttribute(new Uint8Array(cap*4),4,true);
    a.setUsage(T.DynamicDrawUsage);
    b.setUsage(T.DynamicDrawUsage);
    g.setAttribute('iA', a);
    g.setAttribute('iB', b);
    return{g,gs:[g],a:a.array,b:b.array,at:[a,b],n:0,cap,M:[]}
  }
  const twin = (l,at,ix) => {
    const g = geom(at, ix);
    g.setAttribute('iA', l.at[0]);
    g.setAttribute('iB', l.at[1]);
    l.gs.push(g);
    return g
  }
  const card = {
      position:new T.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3),
      normal:new T.BufferAttribute(new Float32Array([0,0,1,0,0,1,0,0,1,0,0,1]),3),
      uv:new T.BufferAttribute(new Float32Array(8),2)
    },
    cix = IX(new Uint16Array([0,1,2,0,2,3]))
  const nums = cap => {
    const g = geom(card, cix), a = new T.InstancedBufferAttribute(new Float32Array(cap),1);
    a.setUsage(T.DynamicDrawUsage);
    g.setAttribute('iI', a);
    return{g,gs:[g],i:a.array,at:[a],n:0,cap,M:[]}
  }
  const mesh = (l,m,ro,o={},g=l.g) => {
    const x = new T.Mesh(g,m);
    x.frustumCulled = false;
    x.matrixAutoUpdate = false;
    x.renderOrder = ro;
    x.visible = false;
    Object.assign(x.userData, o);
    if (o.casc) x.layers.set(SHL);
    l.M.push(x);
    root.add(x);
    return x
  }
  let two = true;          // weak cards: near trees without the depth-first pass, half the draws and corners
  const flush = l => {
    const v = l.n > 0;
    for (const g of l.gs) g.instanceCount = l.n;
    for (const x of l.M) x.visible = v && (two || l.i || !x.material.userData.pre);
    if (v)
      for (const a of l.at) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, l.n*a.itemSize);
        a.needsUpdate = true
      }
  }
  // ---- materials. The depth-first pass (pre) decides which leaves are seen, so each pixel is lit only once
  const SHL = 5;
  for (const s of P.sh) s.c.layers.enable(SHL)
  const L4 = (a,b,c,d) => val(new T.Vector4(a,b,c,d)), uL0 = L4(28, .7, 1, 1), uL1 = L4(28, .7, 1, 2), uLn = L4(7, .5, 0, -1),
    uR0 = L4(0, 0, 0, 0), uR1 = L4(0, 0, 0, 0), uR2 = L4(0, 0, 0, 0), uRn = L4(-2, -1, 8e3, 9e3), vx = VERTEX.replace('NFAR', NFAR),
    tree = (uR4,uL,uGn,uGt,x={}) => mat({color:true,side:T.DoubleSide,vdecl:VDECL,vert:vx,decl:DECL+TRC,frag:FRAG,uni:{...com,uL,uR4,uGn,uGt,...x}})
  const m0 = tree(uR0, uL0, G0, T0), m1 = tree(uR1, uL1, G1, T1), mn = tree(uRn, uLn, GL, TL, {tLc:val(Oc),tLn:val(On)}), p0 = pre(m0, CUT),
    p1 = pre(m1, CUT), pn = pre(mn, CUT), msA = tree(uR0, L4(40, .6, 1, 1), G0, T0), msB = tree(uR0, L4(9, .36, 1, 0), G0, T0),
    msC = tree(uR0, L4(5, .20, 1, 0), G0, T0)
  for (let i = 0;i < NM;i++) {
    const M = MOD[i];
    M.sp = i >= NFAR;
    M.l = [inst(M.at, M.i0, 160),inst(M.at, M.i1, 1400)];
    [[m0,p0],[m1,p1]].forEach(([m,p],k) => {
      mesh(M.l[k], p, 1, {noShadow:true});
      mesh(M.l[k], m, 2, {noShadow:true})
    })
    if (M.near) {
      M.nl = inst(M.near.at, M.near.ix, 40);
      mesh(M.nl, pn, 1, {noShadow:true});
      mesh(M.nl, mn, 2, {noShadow:true})
    }
    M.s = [inst(M.at, M.i0, 40),inst(M.at, M.s1, 80),inst(M.at, M.s2, 120)];
    mesh(M.s[0], msA, 0, {casc:1});
    mesh(M.s[1], msB, 0, {casc:1});
    mesh(M.s[2], msB, 0, {casc:2});
    if (M.sp) {
      M.s[3] = inst(M.at, M.s2, 24);
      mesh(M.s[3], msC, 0, {casc:4})
    }
  }
  // ---- pictures of every model from 12 sides at 3 heights, taken now by the graphics card with the very same shader
  const AX = 2, AY = Math.ceil(NFAR/AX), W = NAZ*FR, Hh = 3*FR,
    tgt = (w,h,mip,dep,srgb) => {
      const t = new T.WebGLRenderTarget(w,h,{
        type:T.UnsignedByteType,depthBuffer:!!dep,generateMipmaps:mip,
        minFilter:mip ? T.LinearMipmapLinearFilter : T.NearestFilter,magFilter:mip ? T.LinearFilter : T.NearestFilter
      });
      if (srgb) t.texture.colorSpace = T.SRGBColorSpace;
      return t
    }
  // one picture per pass: with several outputs at once Direct3D builds the shader a second time and everything stands still for 0.2 s
  const aT = [0,1,2].map(i => tgt(AX*W, AY*Hh, true, false, !i)), at = {textures:aT.map(t => t.texture)},
    bg = [tgt(W*SS, Hh*SS, false, true, true),tgt(W*SS, Hh*SS, false, true)],
    uBx = val(Array.from({length:MX}, (_,i) => {
      const m = J[i];
      return m ? new T.Vector4(Math.max(m.R*1.15, m.H*.53)*1.02,m.H*.5,0,0) : new T.Vector4(1,0,0,0)
    }))
  const bakeAtlas = async() => {
    const src = tree(uR0, L4(0, 1, 0, 1), val(Array.from({length:MX}, () => new T.Vector4(1,1,1,1))), val(Array(MX).fill(1))),
      f = src.fragmentShader, k = f.indexOf('uniform vec3 uId;'), i = f.indexOf('\noC=vec4(max('), uView = val(V3()),
      uVP = val(new T.Matrix4)
    const bm = new T.ShaderMaterial({
      glslVersion:T.GLSL3,uniforms:{...src.uniforms,uView,uVP,uW:val(0),uWk:val(0)},defines:{...src.defines,BAKE:''},
      side:T.DoubleSide,
      vertexShader:src.vertexShader.replace('vec3 v=mat3(viewMatrix)*vP;gl_Position=projectionMatrix*vec4(v,1.);', 'gl_Position=uVP*vec4(p,1.);').replace('void main(){', 'uniform mat4 uVP;void main(){'),
      fragmentShader:f.slice(0, k)+f.slice(k, i).replace('uniform vec3 uId;layout(location=0) out vec4 oC;', 'uniform int uW;layout(location=0) out vec4 o0;').replace('float th=m.b;', 'th_=.25+.75*m.b;float th=m.b;').replace('void main(){', 'float th_=0.;void main(){')+'\no0=uW==0?vec4(alb,1.):uW==1?vec4(normalize(N)*.5+.5,th_):vec4(sat(ao),vS.x,(vS.yz*127.+128.)/255.);}'
    })
    const dn = new T.ShaderMaterial({
      glslVersion:T.GLSL3,vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`precision highp float;uniform sampler2D a0,a1;uniform int uW;uniform ivec2 uO;layout(location=0) out vec4 o0;void main(){ivec2 p=(ivec2(gl_FragCoord.xy)-uO)*${SS};o0=vec4(0.);for(int j=0;j<${SS};j++)for(int i=0;i<${SS};i++){ivec2 q=p+ivec2(i,j);vec4 c=texelFetch(a0,q,0);o0+=uW==0?vec4(c.rgb*c.a,c.a):texelFetch(a1,q,0)*c.a;}o0*=1./${(SS*SS).toFixed(1)};}`,
      uniforms:{a0:val(bg[0].texture),a1:val(bg[1].texture),uW:val(0),uO:val(new T.Vector2)},depthTest:false,
      depthWrite:false,blending:T.NoBlending
    })
    const sc = new T.Scene, cam = new T.Camera, tri = new T.BufferGeometry;
    tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));
    const qd = new T.Mesh(tri,dn);
    qd.frustumCulled = false;
    const L = MOD.slice(0, NFAR).map((M,i) => {
      const l = inst(M.at, M.i0, 1);
      l.a.set([0,0,0,1]);
      l.b.set([0,128,0,i]);
      l.g.instanceCount = 1;
      const x = new T.Mesh(l.g,bm);
      x.frustumCulled = false;
      x.onBeforeRender = () => {bm.uniformsNeedUpdate = true};
      return x
    })
    const keep = R.getRenderTarget(), ac = R.autoClear;
    sc.add(L[0]);
    R.setRenderTarget(bg[0]);
    const c1 = R.compileAsync(L[0], cam, sc);
    R.setRenderTarget(aT[0]);
    const c2 = R.compileAsync(qd, cam, new T.Scene);
    R.setRenderTarget(keep);
    await Promise.all([c1,c2]);
    sc.remove(L[0])
    const Pm = new T.Matrix4, Vm = new T.Matrix4, q = new T.Scene;
    q.add(qd)
    // the shader's questions to the driver come first, while its queue is empty; then the pictures travel one at a time
    R.setRenderTarget(aT[0]);
    R.render(q, cam);
    R.setRenderTarget(keep);
    for (const u of Object.values(bm.uniforms))
      if (u.value?.isTexture && !u.value.isRenderTargetTexture) {
        R.initTexture(u.value);
        await new Promise(r => setTimeout(r, 4))
      }
    for (let i = 0;i < NFAR;i++) {
      const r = uBx.value[i].x, cy = uBx.value[i].y, ox = (i%AX)*W, oy = Math.floor(i/AX)*Hh;
      dn.uniforms.uO.value.set(ox, oy)
      for (let w = 0;w < 3;w++) {
        const k = R.getRenderTarget(), cc = R.getClearColor(new T.Color), ca = R.getClearAlpha(), big = bg[w && 1], to_ = aT[w];
        R.autoClear = false;
        bm.uniforms.uW.value = dn.uniforms.uW.value = w;
        big.viewport.set(0, 0, W*SS, Hh*SS);
        R.setRenderTarget(big);
        R.setClearColor(0, 0);
        R.clear();
        sc.add(L[i])
        for (let e = 0;e < 3;e++)
          for (let a = 0;a < NAZ;a++) {
            const az = a/NAZ*TAU, el = EL[e]*Math.PI/180, to = V3(Math.sin(az)*Math.cos(el), Math.sin(el), Math.cos(az)*Math.cos(el)),
              X = V3(to.z, 0, -to.x).normalize(), Y = to.clone().cross(X), c = V3(0, cy, 0);
            uView.value.copy(to);
            Vm.set(X.x, X.y, X.z, -X.dot(c), Y.x, Y.y, Y.z, -Y.dot(c), to.x, to.y, to.z, -to.dot(c), 0, 0, 0, 1);
            Pm.set(1/r, 0, 0, 0, 0, 1/r, 0, 0, 0, 0, -1/40, 0, 0, 0, 0, 1);
            uVP.value.multiplyMatrices(Pm, Vm);
            big.viewport.set(a*FR*SS, e*FR*SS, FR*SS, FR*SS);
            R.setRenderTarget(big);
            R.render(sc, cam)
          }
        sc.remove(L[i]);
        to_.viewport.set(ox, oy, W, Hh);
        to_.scissor.set(ox, oy, W, Hh);
        to_.scissorTest = true;
        to_.texture.generateMipmaps = i == NFAR-1;
        R.setRenderTarget(to_);
        R.render(q, cam);
        R.setRenderTarget(k);
        R.setClearColor(cc, ca);
        R.autoClear = ac;
        if (P.idle) await P.idle(); else {
          const y = tick();
          if (y) await y
        }
      }
    }
    R.setRenderTarget(keep);
    for (const t of bg) t.dispose();
    bm.dispose();
    dn.dispose()
  }
  await bakeAtlas()
  // ---- where the trees stand
  let N = 0, TA, TB, RAMP, CH = [];
  const TW = 512, tTA = val(null), tTB = val(null)
  const alloc = n => {
      N = n;
      RAMP = Float32Array.from({length:n}, (_,i) => i);
      const h = Math.max(1, Math.ceil(n/TW));
      TA = new Float32Array(TW*h*4);
      TB = new Uint8Array(TW*h*4)
    },
    commit = () => {
      const h = TA.length/4/TW;
      for (const[u,d,ty]of[[tTA,TA,T.FloatType],[tTB,TB,T.UnsignedByteType]]) {
        u.value?.dispose();
        const t = new T.DataTexture(d,TW,h,T.RGBAFormat,ty);
        t.needsUpdate = true;
        R.initTexture(t);
        u.value = t
      }
      last.q = ''
    }
  const LT = !!(mods?.terrain?.HD && mods.terrain.hdU),
    far = (s) => mat({
      side:T.DoubleSide,
      vdecl:VBASE+`in float iI;uniform highp sampler2D tTA;uniform sampler2D tTB;uniform vec4 uBx[${MX}];uniform float uSunView;\n${LT?mods.terrain.HD:''}\nout vec4 vT1;out vec3 vK,vF,vH;out vec2 vQ;out float vLo;`,
      vert:IVERT.replace('SHR', SHR),defs:LT ? {LAND:''} : {},decl:IDECL+TRC,frag:IFRAG,
      uni:{
        uM,uPal,uWk,uCal,uDS,uBx,uPx,uGn:GF,uGt:TF,uSunView:s,uL:uL0,uR4:uR2,tTA,tTB,uAt:val(new T.Vector2(AX,AY)),
        tI0:val(at.textures[0]),tI1:val(at.textures[1]),tI2:val(at.textures[2]),...(LT ? mods.terrain.hdU : {})
      }
    })
  const mi = far(val(0)), pi = pre(mi, ICUT), ms = far(val(1)), FAR = nums(180000), FN = nums(5000), SQ1 = nums(3000), SQ2 = nums(20000);
  for (const l of[FAR,FN]) {
    mesh(l, pi, 1, {noShadow:true});
    mesh(l, mi, 2, {noShadow:true})
  }
  mesh(SQ1, ms, 0, {casc:2});
  mesh(SQ2, ms, 0, {casc:4})
  const last = {p:V3(0, 1e9, 0),f:V3(),q:'',fov:0},
    api = {root,gust,GUST,J,U:{uL0,uL1,uLn,uWk,uCal,uR0,uR1,uR2,uNr,uDS,uPal,G0,G1,GF,GL,T0,T1,TF,TL},MOD,stat:{},NFAR}
  const CS = 64,
    cell = (a,b) => {
      let lo = [1e9,1e9,1e9], hi = [-1e9,-1e9,-1e9], sp = 0;
      for (let i = a;i < b;i++) {
        for (let j = 0;j < 3;j++) {
          const q = TA[i*4+j];
          if (q < lo[j]) lo[j] = q;
          if (q > hi[j]) hi[j] = q
        }
        if (TB[i*4+3] >= NFAR) sp = 1
      }
      CH.push({a,b,sp,x:(lo[0]+hi[0])/2,y:(lo[1]+hi[1])/2+4,z:(lo[2]+hi[2])/2,r:Math.hypot(hi[0]-lo[0], hi[1]-lo[1]+8, hi[2]-lo[2])/2+5,d:0,k:0})
    }
  // put a list of [model index|name, x, y, z, scale, turn 0..1, tint 0..1, stand byte] in place (replaces what was there): for tests
  api.set = L => {
    const G = new Map;
    for (const q of L) {
      const k = Math.floor(q[1]/CS)*4096+Math.floor(q[3]/CS);
      let c = G.get(k);
      if (!c) G.set(k, c = []);
      c.push(q)
    }
    alloc(L.length);
    let o = 0;
    CH = [];
    for (const c of G.values()) {
      const a = o;
      for (const q of c) {
        TA.set([q[1],q[2],q[3],q[4] ?? 1], o*4);
        TB.set([(q[5] ?? 0)*255,(q[6] ?? .5)*255,q[7] ?? 0,typeof q[0] == 'string' ? J.findIndex(j => j.name == q[0]) : q[0]], o*4);
        o++
      }
      cell(a, o)
    }
    commit()
  }
  // place.bin, 10 bytes a tree: x, z (16 bit), model, size, turn, tint, stand (4 bit shade towards the sun, 4 bit height of the neighbours), sunk by (4 cm); grouped by cells of 64 m, in random order inside a cell
  // lift.bin: how far the rock carries a tree above the smooth ground, 4 cm steps; -128: no rock there. Working the rocks out for 60 000 trees took half a second and more
  api.plant = async buf => {
    const GH = mods?.terrain?.height || K.terrain, PL = mods?.terrain?.plain,
      lf = !MOVED && PL && LF?.length == (buf.byteLength/10|0) && !Q?.has?.('lift') ? LF : null,
      wd = Q?.has?.('lift') && mods.terrain.wallD, LL = wd && (window.LIFT = new Int8Array(buf.byteLength/10|0)),
      n = buf.byteLength/10|0, v = new DataView(buf), ob = K.OBST.filter(o => o.kind == 'tree'),
      wk = J.map((m,i) => /^walk/.test(m.name) ? i : -1).filter(i => i >= 0);
    alloc(n+ob.length);
    CH = [];
    let cur = -1, a = 0
    for (let i = 0;i < n;i++) {
      const k = i*4, o = i*10, x = -2248+v.getUint16(o, true)*4096/65535, z = -2708+v.getUint16(o+2, true)*4096/65535;
      TA[k] = x;
      TA[k+2] = z;
      const y0 = lf && lf[i] > -128 ? PL(x, z)+lf[i]*.04 : Math.min(GH(x, z), GH(x+.35, z-.2), GH(x-.3, z+.3));
      if (LL) {
        const q = Math.round((y0-PL(x, z))*25);
        LL[i] = wd(x, z) > 329 || q > 127 || q < -127 ? -128 : q
      }
      TA[k+1] = y0-.06-v.getUint8(o+9)*.04;
      TB[k+3] = v.getUint8(o+4);
      TA[k+3] = MOVED && onWall(x, z) ? 1e-4 : v.getUint8(o+5)/140;
      // A lower, patchier canopy on the dry slopes. Track obstacles are added separately.
      if (dryHills) TA[k+3] *= i%4===0 ? .26 : .79
      TB[k] = v.getUint8(o+6);
      TB[k+1] = v.getUint8(o+7);
      TB[k+2] = v.getUint8(o+8);
      const c = Math.floor((z+2708)/64)*64+Math.floor((x+2248)/64);
      if (c != cur) {
        if (i > a) cell(a, i);
        a = i;
        cur = c
      }
      if ((i&1023) == 0) {
        const y = tick();
        if (y) await y
      }
    }
    if (n > a) cell(a, n)
    ob.forEach((o,q) => {
      const i = n+q, k = i*4, m = wk[q%wk.length];
      TA.set([o.x,o.y,o.z,o.r/.2], k);
      TB.set([WALK[q%5][0],WALK[q%5][1],0,m], k);
      cell(i, i+1)
    });
    commit()
  }
  // the ground has been changed inside box (endless.js): the trees there stand on it again, those in the way of the wall are gone. null = all back as planted. -> jobs, one per picture
  let was = [];
  api.patch = box => {
    const H = mods.terrain.height, near = (x,z) => onWall(x, z), J = [], back = was;
    was = [];
    const span = c => {
      let lo = 1e9, hi = -1e9;
      for (let i = c.a;i < c.b;i++) {
        lo = Math.min(lo, TA[i*4+1]);
        hi = Math.max(hi, TA[i*4+1])
      }
      c.y = (lo+hi)/2+4;
      c.r = Math.hypot(80, hi-lo+8)/2+12
    };
    J.push(() => {
      for (const [c,q] of back) {
        for (let i = c.a, k = 0;i < c.b;i++) {
          TA[i*4+1] = q[k++];
          TA[i*4+3] = q[k++]
        }
        span(c)
      }
      last.q = ''
    });
    if (box) {
      const x0 = -2248+box.i*2, z0 = -2708+box.j*2, L = [];
      let at = 0;
      J.push(() => {
        for (const c of CH) if (c.x > x0-40 && c.x < x0+box.w*2+40 && c.z > z0-40 && c.z < z0+box.h*2+40) L.push(c)
      }, () => {
        const c = L[at++];
        if (!c) {
          last.q = '';
          return
        }
        const q = new Float32Array((c.b-c.a)*2);
        for (let i = c.a, k = 0;i < c.b;i++) {
          const o = i*4, x = TA[o], z = TA[o+2];
          q[k++] = TA[o+1];
          q[k++] = TA[o+3];
          const d = mods.terrain.wallD(x, z);
          if (d > 150) continue;
          TA[o+1] = Math.min(H(x, z), H(x+.35, z-.2), H(x-.3, z+.3))-.12;
          if (d < 24 && near(x, z)) TA[o+3] = 1e-4
        }
        was.push([c,q]);
        span(c);
        return true
      })
    }
    // Far trees read their positions from a GPU texture, while near trees
    // use TA directly. Refresh both after restoring or reshaping the ground.
    J.push(() => {tTA.value.needsUpdate = true});
    return J
  }
  const WALK = [[40,110],[150,150],[215,90],[95,70],[180,170]]
  if (!Q?.has?.('show')) {
    await api.plant(pl || new ArrayBuffer(0));
    const wk = J.map((m,i) => /^walk/.test(m.name) ? i : -1).filter(i => i >= 0);
    root.add(await feet({K,trees:K.OBST.filter(o => o.kind == 'tree').map((o,q) => ({s:o.s,t:o.t,r:o.r,sp:J[wk[q%wk.length]].sp}))}))
  } else api.set(J.map((m,i) => [i,-600+i*14,300,300,1,.1,.5]))
  const add = (l,i) => {
      if (l.n >= l.cap) {
        full(l);
        return
      }
      const n = l.n++*4, k = i*4;
      for (let j = 0;j < 4;j++) {
        l.a[n+j] = TA[k+j];
        l.b[n+j] = TB[k+j]
      }
    },
    num = (l,i) => {
      if (l.n >= l.cap) {
        full(l);
        return
      }
      l.i[l.n++] = i
    }
  const said = new Set,
    full = l => {
      if (!said.has(l)) {
        said.add(l);
        console.error('forest: an instance list is full ('+l.cap+')')
      }
    },
    bulk = (l,a,b) => {
      const n = l.n;
      if (n+b-a > l.cap) {
        full(l);
        b = a+l.cap-n
      }
      l.i.set(RAMP.subarray(a, b), n);
      l.n = n+b-a
    }
  const F = V3(), X = V3(), Y = V3(), pl4 = [V3(),V3(),V3(),V3()], NB = 48, HB = new Int32Array(NB+1);
  let NEAR = [], OR = []
  // place in a shadow map: across the rays, sideways and upwards
  const slh = Math.hypot(SUN.x, SUN.z), ux = SUN.z/slh, uz = -SUN.x/slh,
    inBox = (x,y,z,o,h,w=h) => {
      const a = x-o.x, b = y-o.y, c = z-o.z, m = a*ux+c*uz;
      if (Math.abs(m) > w) return false;
      const k = a*SUN.x+b*SUN.y+c*SUN.z, p = a-k*SUN.x, r = b-k*SUN.y, s = c-k*SUN.z;
      return p*p+r*r+s*s-m*m < h*h
    },
    o0 = V3(), o1 = V3(), o2 = V3()
  const planes = mg => {
    const tv = Math.tan(Math.min(1.45, C.fov*Math.PI/360+mg)),
      th = Math.tan(Math.min(1.45, Math.atan(Math.tan(C.fov*Math.PI/360)*C.aspect)+mg)), sv = Math.hypot(1, tv),
      sh = Math.hypot(1, th);
    pl4[0].copy(F).multiplyScalar(th).addScaledVector(X, -1).divideScalar(sh);
    pl4[1].copy(F).multiplyScalar(th).add(X).divideScalar(sh);
    pl4[2].copy(F).multiplyScalar(tv).addScaledVector(Y, -1).divideScalar(sv);
    pl4[3].copy(F).multiplyScalar(tv).add(Y).divideScalar(sv)
  }
  const inside = (x,y,z,r) => {
      for (let i = 0;i < 4;i++) {
        const p = pl4[i];
        if (p.x*x+p.y*y+p.z*z < -r) return false
      }
      return true
    },
    ss = (a,b,x) => {
      x = Math.min(1, Math.max(0, (x-a)/(b-a)));
      return x*x*(3-2*x)
    }
  const LOD = {high:[30,60,12,23],medium:[24,50,9,17],low:[13,38,4,10],tiny:[8,29,0,6]}
  api.update = (t,dt,st) => {
    const q = st?.q || 'high', lv = LOD[q] || LOD.high, o = api.lod || [], D0 = o[0] ?? lv[0], D1 = o[1] ?? lv[1], DN = o[2] ?? lv[2], DS = o[3] ?? lv[3],
      b0 = q == 'tiny' ? 3 : 6, b1 = q == 'tiny' ? 6 : 12, keep = q == 'high' ? 1 : q == 'medium' ? .72 : q == 'low' ? .5 : .42, sk = api.skip || {}
    if (two != (api.two ?? (q != 'low' && q != 'tiny'))) {
      two = !two;
      uOne.value = two ? 0 : 1;
      for (const p of[p0,p1,pn]) {
        const m = p.userData.pre;
        m.depthFunc = two ? T.EqualDepth : T.LessEqualDepth;
        m.depthWrite = !two
      }
      for (const M of MOD) M.s[1].g.setIndex(two ? M.s1 : M.s2)
    }
    uR0.value.set(-2, -1, D0-b0, D0);
    uR1.value.set(D0-b0, D0, D1-b1, D1);
    uR2.value.set(D1-b1, D1, 0, 0);
    uNr.value = Math.max(.01, DN);
    uDS.value.x = DS;
    const k0 = q == 'high' ? 28 : q == 'medium' ? 20 : 14;
    uL0.value.x = uL1.value.x = k0;
    uL0.value.y = uL1.value.y = q == 'high' ? .7 : .55
    const cp = C.position;
    C.getWorldDirection(F);
    X.set(1, 0, 0).applyQuaternion(C.quaternion);
    Y.set(0, 1, 0).applyQuaternion(C.quaternion);
    uPx.value = 2*Math.tan(C.fov*Math.PI/360)/Math.max(1, P.h);
    const h0 = P.sh[0].h, h1 = P.sh[1].h, h2 = P.sh[2].h;
    o0.copy(cp).addScaledVector(F, h0*.74);
    o1.copy(cp).addScaledVector(F, h1*.74);
    o2.copy(cp).addScaledVector(F, h2*.74)
    // the far picture changes slowly: choose again only after 4 m or 3 degrees, with a margin at the edges of the view
    if (last.p.distanceToSquared(cp) > 16 || last.f.dot(F) < .9986 || last.q != q+D1+N || Math.abs(last.fov-C.fov) > 2) {
      last.p.copy(cp);
      last.f.copy(F);
      last.q = q+D1+N;
      last.fov = C.fov;
      planes(.10);
      FAR.n = SQ2.n = 0;
      NEAR = [];
      const nc = CH.length;
      if (OR.length != nc) OR = new Array(nc)
      // nearest first, so that hidden trees cost little
      HB.fill(0);
      for (const c of CH) {
        c.d = Math.hypot(c.x-cp.x, c.y-cp.y, c.z-cp.z);
        c.k = Math.min(NB-1, Math.sqrt(c.d)|0);
        HB[c.k+1]++
      }
      for (let i = 0;i < NB;i++) HB[i+1] += HB[i];
      for (const c of CH) OR[HB[c.k]++] = c
      for (let i = 0;i < nc;i++) {
        const c = OR[i], nr = c.d-c.r, dx = c.x-cp.x, dy = c.y-cp.y, dz = c.z-cp.z;
        if (nr < D1+5 || c.sp && nr < 700) NEAR.push(c);
        if (nr >= D1+5 && !sk.far && inside(dx, dy, dz, c.r))
          bulk(FAR, c.a, c.a+Math.ceil((c.b-c.a)*(keep+(1-keep)*ss(430, 240, c.d))*Math.max(.35, Math.min(1, SHR/c.d))))
        if (nr < 430 && !sk.sh2 && inBox(c.x, c.y, c.z, o2, h2+c.r*.8))
          bulk(SQ2, c.a, c.a+Math.ceil((c.b-c.a)*keep*(1-.38*ss(190, 270, c.d))))
      }
      flush(FAR);
      flush(SQ2)
    }
    planes(0);
    for (const M of MOD) {
      if (M.nl) M.nl.n = 0;
      for (const l of M.l) l.n = 0;
      for (const l of M.s) l.n = 0
    }
    FN.n = SQ1.n = 0
    for (const c of NEAR)
      for (let i = c.a;i < c.b;i++) {
        const k = i*4, m = TB[k+3], M = MOD[m], h = M.m.H*TA[k+3], cr = M.m.R*TA[k+3]*.95, r = Math.max(h*.55, cr*1.1), X0 = TA[k],
          Y0 = TA[k+1]+h*.5, Z0 = TA[k+2], dx = X0-cp.x, dy = Y0-cp.y, dz = Z0-cp.z, d = Math.sqrt(dx*dx+dy*dy+dz*dz), s = M.sp;
        if (!s && d > D1 && c.d-c.r >= D1+5) continue
        if (d < 120 && !sk.sh1) {
          if (d < 80 && !sk.sh0 && inBox(X0, Y0, Z0, o0, h0+h*.52, h0+cr)) add(d < DS*.5 ? M.s[0] : M.s[1], i);
          if (inBox(X0, Y0, Z0, o1, h1+h*.52, h1+cr)) {
            if (d < DS || s) add(M.s[2], i); else num(SQ1, i)
          }
        }
        if (s && d < 330 && !sk.sh2) add(M.s[3], i)
        if (!inside(dx, dy, dz, r)) continue;
        if (d < DN && M.nl && !sk.near) add(M.nl, i);
        if (d < D0 && !sk.near) add(M.l[0], i);
        if (d > D0-b0 && (d < D1 || s) && !sk.mid) add(M.l[1], i);
        if (d > D1-b1 && !s && !sk.far && c.d-c.r < D1+5) num(FN, i)
      }
    let a = 0, b = 0, z = 0, e = 0;
    for (const M of MOD) {
      if (M.nl) {
        flush(M.nl);
        z += M.nl.n
      }
      for (const l of M.l) flush(l);
      for (const l of M.s) {
        flush(l);
        e += l.n
      }
      a += M.l[0].n;
      b += M.l[1].n
    }
    flush(FN);
    flush(SQ1);
    const S = api.stat;
    S.leaf = z;
    S.near = a;
    S.mid = b;
    S.far = FAR.n+FN.n;
    S.sh0 = e;
    S.sh1 = SQ1.n;
    S.sh2 = SQ2.n
  }
  api.atlas = at;
  api.reset = () => {last.q = ''};
  still(root);
  console.log('forest', NM, 'models', N, 'trees', Math.round(performance.now()-t0)+'ms');
  return api
}
