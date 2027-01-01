// SMALL PLANTS on and beside the wall: grass in the joints, turf and golden fringe on the ruins, wormwood, wild chrysanthemums, ferns, moss, red creeper, banks of fallen leaves, shrubs, silver grass, brambles.
// plants_place.js decides in a worker where everything grows (it reads the bricks the wall has laid), plants_geo.js holds the models. All plants lie in one texture, 16 bytes each; every species is one draw
// per level of detail, its list of numbers is written anew when the camera has moved. With distance plants leave one by one (they shrink, nothing pops) and the rest get a little wider.
import * as T from 'three'
import {still} from './multi.js'
import {mat,U,SUN,V3} from './core.js'
import {image,layer} from './tex.js'
import {ticker} from './tick.js'
import * as K from './track.js'
import * as G from './plants_geo.js'
import {hw,CL,NAMES,PU} from './plants_place.js'
import {ask} from './pak.js'
export {hw}
const {clamp} = G, val = v => ({value:v}), A = n => new URL('../assets/'+n,import.meta.url).href
// L = distance at which the last ones are gone; len = up to here the full model, up to 3 len the middle one; s0, s1 = share that casts shadows near (8 m map) and farther out (38 m map)
// v = how much every blade is turned (rad), stretched, left out, and how far whole tufts lean; g = may turn green
const SP = {
  joint:{L:26,len:5,s0:.7,v:[2.2,.9,.45,.35],g:1},sod:{L:32,len:3.4,s0:.4,v:[6.28,.8,.35,0],g:1},
  clump:{L:58,len:4.0,s0:.5,s1:.55,v:[2.4,.9,.50,.55],g:1},
  tall:{L:98,len:4.6,s0:.55,s1:.6,v:[2.0,.7,.45,.42],g:.7},
  plume:{L:220,len:13,s0:1,s1:1,v:[1.4,.4,.25,.2],g:.35},
  weed:{L:75,len:11,s0:1,s1:.8,v:[6.28,.6,.3,.3],g:0},flower:{L:36,len:7,s0:1,v:[6.28,.5,.4,.2],g:0},
  fern:{L:55,len:10,s0:1,v:[.8,.5,.3,0],g:0},moss:{L:26,len:6,v:[0,0,0,0],g:0},
  leaf:{L:42,len:3.6,s0:.6,v:[0,0,0,0],g:0},ivy:{L:240,len:6,s0:1,s1:.5,v:[0,0,0,0],g:0},
  mat:{L:95,len:7,v:[0,0,0,0],g:0},twig:{L:28,len:6,v:[0,0,0,0],g:0},
  smoke:{L:330,len:20,s0:1,s1:1,v:[0,0,0,.12],g:0},thorn:{L:300,len:18,s0:1,s1:1,v:[0,0,0,.12],g:0},
  bramble:{L:85,len:13,s0:1,s1:1,v:[.8,.4,.2,0],g:0}
}
const GEO = {
  joint:G.joint,sod:G.sod,clump:G.clump,tall:G.tall,plume:G.plumes,weed:G.weed,flower:G.flowers,fern:G.fern,
  moss:G.moss,leaf:G.leaf,ivy:G.leaf,mat:G.pad,twig:G.twig,smoke:G.smoke,thorn:G.thorn,bramble:G.bramble
}
const FAR = new Set(['joint','sod','clump','tall','ivy','mat','leaf','smoke','thorn'])   // kinds with a third model
// ------------------------------------------------------------------ material
const VDECL = `in uint aId;in vec4 aS,aK,aT;uniform vec3 uCamW,uSunD,uB;uniform vec4 uWind,uRd,uRv,uVar;uniform vec2 uBC;uniform float uL,uLen,uSh,uGr,uIvy,uPx;uniform highp usampler2D tI;uniform highp sampler2D tK;out vec3 vK;out vec4 vL;
//GUST
vec3 qr(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec4 qd(uint u){int m=int(u>>30);float s=1.41421356/1023.;vec3 v=vec3(float(u&1023u),float((u>>10)&1023u),float((u>>20)&1023u))*s-.70710678;float w=sqrt(max(0.,1.-dot(v,v)));return m==0?vec4(w,v):m==1?vec4(v.x,w,v.yz):m==2?vec4(v.xy,w,v.z):vec4(v,w);}
const vec2 LC[26]=vec2[26](vec2(0,0),vec2(1,0),vec2(2,0),vec2(3,0),vec2(4,0),vec2(5,0),vec2(6,0),vec2(7,0),vec2(5,7),vec2(6,7),vec2(7,7),vec2(3,1),vec2(4,7),vec2(7,0),vec2(6,0),vec2(4,0), vec2(0,1),vec2(1,1),vec2(0,1),vec2(1,1),vec2(2,1),vec2(1,1),vec2(6,1),vec2(5,7),vec2(1,1),vec2(0,1));
`
const VERTP = `{
 int ii=int(uBC.x)+int(aId&0x7FFFFu),ic=int(uBC.y)+int(aId>>19u);uvec4 I4=texelFetch(tI,ivec2(ii&4095,ii>>12),0);
 vec3 o=texelFetch(tK,ivec2(ic&1023,ic>>10),0).xyz-uB+(vec3(float(I4.x&65535u),float(I4.x>>16),float(I4.y&65535u))-32768.)*${PU};float sc0=float(I4.y>>16)/16384.;vec4 q=qd(I4.z),iR=vec4(float(I4.w&255u),float((I4.w>>8)&255u),float((I4.w>>16)&255u),float(I4.w>>24))/255.;
 vec3 oc=(uMR*vec4(o,1.)).xyz,wo=oc+uCamW;float d=length(oc),x=d/uL,kd=aK.w,sc=sc0,thin=1.;
 // leaving with distance: first whole plants (iR.x), inside a plant the lesser parts (aK.x)
 float keep=1.-smoothstep(.16,1.,x),ik=smoothstep(iR.x-.02,iR.x+.10,keep*1.14),dl=d/uLen,g1=smoothstep(.45,.95,dl),g2=smoothstep(2.1,2.95,dl),pk=aK.x>.36?1.-smoothstep(0.,1.,(dl*(1.+.5*aK.x)-.45)*2.):aK.x>.13?1.-g2:1.;
 vec3 a=p,ex=aS.xyz;float ao=aS.w;vC=aT.rgb;vL=vec4(0.);
 if(kd>6.5){ // cushion of litter or grass: length, width, height, ragged outline; it leaves by thinning out, not by shrinking
  float bR=iR.z*1.6,an=aK.y*6.28319;int pb=int(iR.w*255.+.5);float hh=float((pb&127)-4)/119.*.5*sc,e=.80+.13*sin(an*2.+iR.y*41.)+.10*sin(an*3.+iR.y*73.)+.07*sin(an*5.+iR.y*17.);
  p=vec3(a.x*sc*e,a.y*hh,a.z*sc*bR*e);n=normalize(vec3(a.x*2.*hh/sc,1.,a.z*2.*hh/(sc*bR)));vU.y=pb>127?1.:0.;vL=vec4(p+vec3(iR.y*7.,0.,iR.x*5.),ik);p=qr(q,p);n=qr(q,n);}
 else if(kd>5.5){ // soft dark spot on the ground under a near leaf
  float h=iR.w*.25,k=uIvy>.5||h>.045?0.:1.;p=qr(q,vec3((a.x*.60+.5),0.,a.z*.56)*sc*k)-qr(q,vec3(0,1,0))*(h-.002)-vec3(uSunD.x,0.,uSunD.z)*min(h,.02)*1.5;n=qr(q,n);vL.w=k*ik*(1.-g1)*(1.-smoothstep(.015,.045,h));}
 else{
 if(kd>4.5){ // single leaf: curl, picture
  float c=(iR.y-.25)*1.1,u=a.x,w=a.z*2.,k2=(fract(iR.z*7.3)-.4)*.9,fl=0.;if(uIvy<.5){c*=1.5;k2*=1.5;}else{float g=gust(wo.xz),m=min(iR.w,.3);fl=(sin(uT*(5.+6.*iR.y)+iR.z*60.)*.10+sin(uT*2.3+iR.y*40.)*.06)*(.25+1.5*g)*m*2.4+g*m*.6;}
  a.y=c*w*w*.24*(1.-.4*u)+k2*(u-.45)*(u-.45)*.55+fl*u+.04*sin(u*9.+iR.y*20.)*w;n=normalize(vec3(-k2*(u-.45)*1.1-fl,1.,-c*w*.96*(1.-.4*u)));a.z*=.97-.18*abs(c);
  int ci=int(iR.z*26.);vec2 cl=LC[ci];if(ci>23){a.x=(a.x-.5)*1.;vL.w=1.;fl=0.;a.y*=.2;}vU=vec2(vU.x+cl.x*.125,vU.y-cl.y*.125);sc*=ik*(1.+.9*smoothstep(.12,.6,x));p=a;}
 else{
  // every blade turned, stretched or left out by its own number; whole tufts lean, some lie nearly flat
  if(uVar.x>0.||uVar.w>0.){float h=fract(aK.y*7.31+iR.y*13.71+iR.z*3.17),an=(h-.5)*uVar.x,cs=cos(an),sn=sin(an);mat2 R2=mat2(cs,sn,-sn,cs);a.xz=R2*a.xz;ex.xz=R2*ex.xz;n.xz=R2*n.xz;a*=1.+(fract(h*17.3)-.5)*uVar.y;if(fract(h*43.7)<uVar.z*fract(iR.z*5.3+iR.y))pk=0.;
   float lq=fract(iR.y*9.13);lq*=lq*uVar.w;vec2 ld=vec2(cos(iR.z*44.),sin(iR.z*44.))*lq;a.xz+=ld*a.y*(1.+.8*a.y);a.y*=1.-.55*lq;
   if(kd<1.5&&kd>.5&&uGr>0.){float gb=uGr*smoothstep(-.10,.10,iR.w*1.12-.10-fract(h*91.7));vC=mix(vC,mix(vec3(.075,.118,.026),vec3(.150,.185,.045),fract(h*29.))*(.6+1.2*vC.g),gb);}}
  // no blade is ever thinner than a pixel: it is drawn as wide as that and thinned out instead
  float wd=pk*uSh*(1.+(kd>.5&&kd<2.5?.45*g1+.9*g2:.35*g1+.3*g2));if(kd>.5&&kd<2.5){float hf=length(ex)*wd*sc*ik,mn=.5*uPx*d;if(hf<mn&&hf>1e-6){thin=max(.12,hf/mn);wd/=max(thin,.25);}}
  p=a+ex*wd;sc*=ik;}
 if(aT.w>0.){float cn=floor(aT.w);vU.x+=floor(fract(iR.z*13.7+(cn>1.5?0.:aK.y*7.))*min(cn+.999,cn+1.))*fract(aT.w);}
 vL.xyz=p*sc+iR.yzy*vec3(9.,5.,3.);p=qr(q,p*sc);n=qr(q,n);
 float bf=aK.z*sc;if(bf>.0005){vec2 wx=wo.xz+p.xz;float g=gust(wo.xz),ph=iR.y*50.+aK.y*23.;vec2 wdr=normalize(uWind.xy),sd=vec2(-wdr.y,wdr.x);
  float t1=uT*(3.1+2.*aK.y),lean=(.10+.62*g)*uWind.z,sh=(.05+.16*g)*uWind.z;vec2 m=wdr*(lean+sh*sin(t1+ph))+sd*(sh*.8*sin(t1*1.27+ph*1.7));m+=(vec2(sin(uT*11.+ph),sin(uT*12.7+ph*2.))*.045)*g*uWind.z;
  // the rider: pushed aside when he passes, still shaking behind him
  vec2 r=wo.xz-uRd.xz;float hv=exp(-abs(wo.y-uRd.y)*1.3);float rr=dot(r,r),bk=-dot(r,uRv.xy),lt=abs(dot(r,vec2(-uRv.y,uRv.x)));m+=normalize(r+vec2(.001))*exp(-rr*2.6)*uRd.w*1.5*hv;if(bk>0.){float ag=bk/max(uRv.z,1.),am=exp(-lt*lt*1.6)*exp(-ag*2.1)*sat(uRv.z*.09)*hv;m+=(vec2(-uRv.y,uRv.x)*sin(ag*15.+ph*.1)*.75+uRv.xy*.55*exp(-ag*3.))*am;}
  float l=length(m);m*=1./(1.+l*.55);p.xz+=m*bf;p.y-=dot(m,m)*bf*.55;n.xz+=m*.35*min(1.,bf*4.);}
 if(kd<4.5||uIvy<.5)vL.w=thin;
#ifndef DEPTH
 // nothing may brush over the lens: whatever comes within half a metre is bent aside
 {vec3 c=oc+p;float l=length(c);if(l<.55)p+=c/max(l,.02)*(.55-l)*.6;}
#endif
 }
 p+=o;vI=vec4(fract(iR.y*3.7+aK.y),iR.z,ao,kd);vK=vec3(iR.y,iR.w,iR.x);}`
const FDECL = `uniform sampler2D tA,tB;uniform highp sampler2DArray tMc,tMn;uniform float uIvy;in vec3 vK;in vec4 vL;`
const FRAG = `
 float kd=vI.w,D=length(vP),r1=vI.x,r2=vI.y,dz=ign(gl_FragCoord.xy);bool cd=kd<.5||kd>3.5&&kd<5.5;vec4 t=vec4(0.),m=vec4(0.);
 if(kd>6.5){
#ifdef DEPTH
  discard;
#else
  vec3 uv=vec3(vL.xz*(vU.y>.5?1.11:1.),vU.y);m=texture(tMn,uv);vec3 c=texture(tMc,uv).rgb;float h=m.b,al=h*1.05+(1.-vU.x)*2.3-.92+.5*(n2(vL.xz*5.)-.5);al=sat(al*4.)*sat(vL.w*1.3-.15);if(al<dz*.98+.01)discard;
  vec2 xy=(m.rg*2.-1.)*vec2(1.,-1.);N=tnorm(N,vP,uv.xy,normalize(vec3(xy*1.1,1.)));ao=mix(.35,1.,h);alb=c*mix(.86,1.12,vK.x);if(vU.y>.5)alb*=mix(vec3(.95,1.02,.90),vec3(1.10,1.,.88),fract(vK.x*7.));ro=.88;tr=alb*.22*h;
#endif
 }else if(kd>5.5){
#ifndef DEPTH
  float q=dot(vU,vU),al=(1.-q)*(1.-q)*.62*vL.w;if(q>1.||al<dz)discard;alb=vec3(.016,.012,.009);ro=1.;ao=.3;
#else
  discard;
#endif
 }else{
 if(cd){t=texture(tA,vU,-.6);m=texture(tB,vU);float al=t.a;bool bl=kd>4.5&&uIvy>.5&&vL.w>.5;
  if(bl){vec2 q=fract(vU*8.)*2.-1.;al=.4+3.*(.62+.50*(n2(q*3.1+vK.xz*90.)-.5)+.45*(n2(q*8.3+vK.xz*50.)-.5)-length(q));}
#ifdef DEPTH
 if(al<.40)discard;
#else
 float fw=max(fwidth(al),.05);al=sat((al-.40)/fw+.5);if(al<dz*.98+.01)discard;
 if(bl){alb=vec3(.0065,.0034,.0030)*(.5+n2(vL.xy*60.+vK.x*90.));ro=1.;ao=.22;t.a=-1.;}
#endif
 }
#ifndef DEPTH
 else if(vL.w<.99&&vL.w<dz)discard;
 if(t.a>=0.){
 vec3 V=normalize(-vP),n0=normalize(vN);bool fz=dot(n0,V)<0.;if(cd||kd<1.5){G=fz?-n0:n0;}else G=n0;N=G;
 ao=vI.z;
 if(cd){vec3 c=t.rgb;float th=m.b;bool one=kd>4.5,iv=uIvy>.5;
  if(kd>3.5&&!one)N=normalize(n0+G*.35);
  if(D<14.){vec2 xy=(m.rg*2.-1.)*(one?(iv?.42:.34):.55)*smoothstep(14.,7.,D);N=tnorm(N,vP,vU,normalize(vec3(xy,1.)));}
  float hu=fract(r1*5.13+vK.x);
  if(one&&iv){ // creeper: deep wine, some almost purple, a few still green or bronze; dark near the wall
   float L=max(c.r,c.g),k=clamp(L*2.6,.25,1.5),cs=fract(vK.x*23.7+r2*3.);float gn=smoothstep(.55,1.05,c.g/max(c.r,.01));vec3 w=mix((cs<.28?vec3(.040,.0070,.014):cs<.88?mix(vec3(.074,.0060,.0070),vec3(.112,.0092,.0068),hu):vec3(.125,.028,.009))*k,vec3(.075,.085,.022)*k,gn*.8);c=mix(w,w*vec3(1.05,.9,.8),hu);float lf=smoothstep(.10,.62,vK.y);c*=mix(.50,1.08,lf);ao*=mix(.38,1.,lf);
   if(fz)c=mix(c,vec3(dot(c,vec3(.4)))*vec3(1.35,.9,.75),.35);alb=c;ro=.84;tr=c*vec3(1.75,1.2,.8)*th*ao;}
  else{c*=vC;c*=one?mix(vec3(.66,.60,.55),vec3(1.12,1.05,.98),hu):mix(vec3(.80,.78,.80),vec3(1.16,1.18,1.05),hu);
   if(one){if(fz)c=mix(c,vec3(dot(c,vec3(.36)))*vec3(1.25,1.0,.74),.35);c*=mix(vec3(1.),vec3(.60,.55,.48),.6*smoothstep(.35,.9,vK.z));float dr=smoothstep(.15,.85,fract(vK.x*17.3));alb=mix(c,vec3(dot(c,vec3(.45,.45,.1)))*vec3(1.05,.70,.40),dr*.6)*.82;ro=.86;tr=mix(c*vec3(1.5,1.3,.8)*th,alb*.5,dr*.7)*.32;ao*=mix(.72,1.,smoothstep(0.,.05,vK.y));}
   else{alb=c;ro=.88;tr=c*vec3(1.5,1.28,.80)*th*mix(.45,1.,ao);if(kd>3.5){float bk=smoothstep(-.1,.5,dot(G,uSunD));alb*=mix(.80,1.,bk);}}}
  N=normalize(N+V*max(0.,.25-dot(N,V)));
 }else if(kd<1.5){float x=vU.x,y=vU.y;vec3 c=vC*mix(vec3(.80,.86,.80),vec3(1.22,1.12,1.02),fract(vK.x*9.1+r1*.4));
  float vn=1.-.22*smoothstep(8.,2.,D)*(.5+.5*cos(x*17.))*step(abs(x),.93);c*=vn*(.86+.28*n2(vec2(r1*90.,y*14.)));c=mix(c,c*vec3(.62,.70,.55),smoothstep(.35,.0,y)*.6);c=mix(c,c*vec3(1.12,.86,.62),smoothstep(.72,1.,y)*.6);
  alb=c;ro=.66;tr=c*vec3(1.35,1.22,.80)*(.55+.45*smoothstep(0.,.5,y))*mix(.5,1.,ao);N=normalize(N+V*max(0.,.2-dot(N,V)));
 }else if(kd<2.5){float g=n2(vec2(vU.x*7.,vU.y*31.)+r1*37.),g2=n2(vec2(vU.x*2.,vU.y*9.)+r2*19.);alb=vC*(.50+.65*g+.35*g2);if(D<4.)N=bump(N,vP,g*.0006*smoothstep(4.,1.,D));ro=.9;tr=alb*.25;}
 else{vec3 w=vL.xyz;float a=n3(w*240.),b=n3(w*70.+3.),e=n3(w*13.);float f=smoothstep(12.,3.,D);alb=mix(vec3(.030,.044,.010),vec3(.115,.140,.030),mix(.5,a,f)*.6+b*.4);alb=mix(alb,vec3(.17,.125,.030),smoothstep(.55,.85,e)*.55);ro=.95;N=bump(N,vP,(a*.0016+b*.004)*f);tr=alb*.35;ao*=mix(1.,.5+.5*a,f);}
 }
#endif
 }
`
// stems of the creeper
const SFRAG = `float g=n2(vec2(vU.x*9.,vU.y*46.)),h=n2(vec2(vU.x*4.,vU.y*11.)+7.),D=length(vP);alb=mix(vec3(.050,.034,.026),vec3(.165,.120,.090),g*.55+h*.45);alb=mix(alb,vec3(.10,.050,.030),step(.6,h)*.4);if(D<6.)N=bump(N,vP,(g*.0016+h*.001)*smoothstep(6.,1.5,D));ro=.92;ao=vI.z;`
export async function build({R,P,Q,mods={},ride}) {
  const t0 = performance.now(), tick = ticker(), root = new T.Group;
  root.name = 'plants';
  root.matrixAutoUpdate = false;
  G.setSun(SUN.x, SUN.z)
  let GUST = null;
  try{GUST = (await import('./forest.js')).GUST}catch(e){}
  if (typeof GUST != 'string' || !/float gust\(vec2/.test(GUST))
    GUST = `float gust(vec2 w){vec2 d=normalize(uWind.xy);float u=dot(w,d),v=dot(w,vec2(-d.y,d.x)),a=sin((u-11.*uT)/34.+1.7*sin(v/61.+uT*.05)),b=sin((u-14.*uT)/15.+1.3*sin(v/37.+2.)+.7),c=sin((u*.9+v*.3-9.*uT)/7.3+2.1*sin(v/23.));return smoothstep(.34,.84,.5+.27*a+.14*b+.07*c);}\n`
  const pics = Promise.all([image('assets/plants/leaf_c.webp', true),image('assets/plants/leaf_n.webp', false)])
  const H0 = mods.terrain?.height || K.terrain, O = {}, gT = 33, gn = Math.ceil(K.LEN)+1, gm = 2*gT+1, gh = new Float32Array(gn*gm);
  for (let i = 0;i < gn;i++) {
    await tick();
    for (let j = 0;j < gm;j++) {
      K.at(Math.min(i, K.LEN-.01), j-gT, O);
      gh[i*gm+j] = H0(O.x, O.z)
    }
  }
  // the game builds its parts side by side: grass needs the finished wall
  const L = Q?.get?.('m');
  if (ride && (!L || /(^|,)wall/.test(L)))
    for (let i = 0;i < 400 && !mods.wall;i++) await new Promise(r => setTimeout(r, 50))
  const t1 = performance.now(), wall = [], H = mods.terrain?.height || K.terrain
  if (mods.wall?.root)
    for (const m of mods.wall.root.children) {
      const k = /^wall_([012])$/.exec(m.name), g = m.geometry?.attributes;
      if (!k || !g?.iA || !g.iQ || !g.iB) continue;
      const n = g.iA.count;
      wall.push({c:+k[1],o:m.position.toArray(),p:g.iA.array,q:g.iQ.array,b:g.iB.array,n})
    }
  const trees = await ask('place', A('forest/place.bin')).catch(() => null),
    wk = new Worker(new URL('./plants_worker.js',import.meta.url),{type:'module'}),
    d = await new Promise((ok,no) => {
      wk.onmessage = e => ok(e.data);
      wk.onerror = e => no(new Error('plants worker '+e.message));
      wk.postMessage({wall:wall.length ? wall : null,ground:{h:gh,n:gn,m:gm,t:gT},trees,mats:[A('lo/plants/mat_c.webp'),A('lo/plants/mat_n.webp')]})
    });
  wk.terminate()
  console.log('plants placed in', d.ms+'ms on', d.bricks, 'bricks,', d.pavers, 'pavers:', d.log);
  await tick()
  let now = null;                  // the plants of a made section (endless.js), if one is in use
  const topY = (s,sd) => {
    const a = (now || d).tops[sd < 0 ? 0 : 1];
    return a[clamp(Math.floor(s/.1+.5), 0, a.length-1)]
  }
  // ================================================================ textures
  const[tA,tB] = await pics;
  for (const t of[tA,tB]) t.wrapS = t.wrapT = T.ClampToEdgeWrapping
  const dat = (a,w,f,ty,x) => {
      const t = new T.DataTexture(a,w,a.length/4/w,f,ty);
      if (x) t.internalFormat = x;
      t.minFilter = t.magFilter = T.NearestFilter;
      t.generateMipmaps = false;
      t.unpackAlignment = 4;
      t.needsUpdate = true;
      return t
    },
    pad = (a,w,C) => {
      const n = Math.ceil(a.length/4/w)*w*4;
      if (n == a.length) return a;
      const b = new C(n);
      b.set(a);
      return b
    }
  const bufT = d => dat(pad(d.buf, 4096, Uint32Array), 4096, T.RGBAIntegerFormat, T.UnsignedIntType, 'RGBA32UI'), ckT = d => dat(pad(d.ck, 1024, Float32Array), 1024, T.RGBAFormat, T.FloatType),
    tI = bufT(d), tK = ckT(d)
  const[tMc,tMn] = d.tex.map((a,i) => {
    const t = new T.DataArrayTexture(a,1024,1024,2);
    t.format = T.RGBAFormat;
    t.type = T.UnsignedByteType;
    t.colorSpace = i ? T.NoColorSpace : T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t
  })
  for (const t of[tI,tK,tMc,tMn]) {
    R?.initTexture?.(t);
    await tick()
  }
  layer('plants/mat_c', tMc, 0);
  layer('plants/mat_n', tMn, 0)
  // ================================================================ one draw per species and level of detail
  const uRv = val(new T.Vector4(0,-1,0,0)), uB = val(V3()), uPx = val(.001),
    M = mat({
      side:T.DoubleSide,vdecl:VDECL.replace('//GUST', GUST),vert:VERTP,decl:FDECL,frag:FRAG,
      uni:{
        tA:val(tA),tB:val(tB),tI:val(tI),tK:val(tK),tMc:val(tMc),tMn:val(tMn),uRv,uB,uPx,uL:val(50),uLen:val(12),
        uSh:val(1),uGr:val(0),uIvy:val(0),uVar:val(new T.Vector4),uBC:val(new T.Vector2)
      }
    })
  const MS = [],
    clone = u => {
      const cl = x => new T.ShaderMaterial({glslVersion:x.glslVersion,side:x.side,defines:x.defines,vertexShader:x.vertexShader,fragmentShader:x.fragmentShader,uniforms:u}),
        m = cl(M);
      m.userData = {core:1,depth:cl(M.userData.depth)};
      return m
    }
  // shadows are cast by twins of the light models, on a layer only the shadow cameras see
  if (P?.sh)
    for (const k of P.sh) k.c.layers.enable(1)
  const S = [], meshes = []
  // the longest list each draw will ever need: a walk along the wall
  const keep = x => {
    if (x <= .16) return 1;
    const t = (x-.16)/.84;
    return 1-t*t*(3-2*t)
  }, share = (n,x) => Math.min(n, Math.ceil(n*(keep(x)*1.14+.03)))
  for (const n of NAMES) {
    const sp = SP[n], q = d.SP[n];
    if (!q.n) continue;
    const g = GEO[n](1), far = FAR.has(n), C = q.ck, nc = C.length/8, lenF = far ? 3*sp.len : 1e9, cap = [0,0,0,0,0]
    for (let s = 0;s < K.LEN;s += 6) {
      if ((s&63) < 6) await tick();
      K.at(s, 0, O);
      const y = K.axisY(s)+1.7;
      let a = 0, b = 0, c = 0, e = 0, f = 0;
      for (let i = 0;i < nc;i++) {
        const k = i*8, D = Math.max(0, Math.hypot(C[k]-O.x, C[k+1]-y, C[k+2]-O.z)-C[k+3]);
        if (D > sp.L) continue;
        const m = share(C[k+5], D/sp.L);
        if (D < sp.len+1) a += m;
        if (D > sp.len-1.5 && D < lenF+1) b += m;
        if (D > lenF-1.5) c += m;
        if (D < 20) e += m;
        if (D < 74) f += m
      }
      cap[0] = Math.max(cap[0], a);
      cap[1] = Math.max(cap[1], b);
      cap[2] = Math.max(cap[2], c);
      cap[3] = Math.max(cap[3], e);
      cap[4] = Math.max(cap[4], f)
    }
    const it = {n,sp,C,nc,lenF,big:Math.max(g[0].r, .05),L:[null,null,null,null,null],id:new Float64Array(nc)}
    const list = (lod,w,ln,casc) => {
      const u = {
          ...M.uniforms,uMR:val(new T.Matrix4),uId:val(V3(1, 1, 1)),uL:val(sp.L),uLen:val(ln),uSh:val(w),uGr:val(sp.g),
          uIvy:val(n == 'ivy' ? 1 : 0),uVar:val(new T.Vector4(...sp.v)),uBC:val(new T.Vector2(q.base,q.c0))
        },
        m = clone(u);
      MS.push([m,sp,ln < 1e3]);
      const at = new T.InstancedBufferAttribute(new Uint32Array(Math.ceil(Math.max(64, cap[casc ? casc == 1 ? 3 : 4 : lod]*1.05))),1);
      at.setUsage(T.DynamicDrawUsage);
      const e = new T.InstancedBufferGeometry;
      e.setIndex(g[lod].ix);
      for (const k in g[lod].at) e.setAttribute(k, g[lod].at[k]);
      e.setAttribute('aId', at);
      e.instanceCount = 0;
      const me = new T.Mesh(e,m);
      me.frustumCulled = false;
      me.matrixAutoUpdate = false;
      me.name = 'plants_'+n;
      me.layers.set(casc ? 1 : 0);
      if (casc) me.userData.casc = casc; else me.userData.noShadow = true;
      me.renderOrder = n == 'mat' ? 2 : n == 'leaf' || n == 'ivy' ? 1 : 0;
      root.add(me);
      meshes.push(me);
      return{me,g:e,a:at.array,at,n:0,tris:g[lod].tris}
    }
    it.L[0] = list(0, 1, sp.len, 0);
    it.L[1] = list(1, 1, sp.len, 0);
    if (far) it.L[2] = list(2, 1, sp.len, 0);
    if (sp.s0) it.L[3] = list(1, n == 'ivy' || n == 'leaf' ? 1 : 1.7, 1e4, 1);
    if (sp.s1)
      it.L[4] = list(far && n != 'ivy' ? 2 : 1, n == 'ivy' ? 1 : far ? 2.6 : 1.7, 1e4, 2);
    S.push(it);
    await tick()
  }
  // stems
  const sm = mat({frag:SFRAG,vdecl:'in vec4 aN;',vert:'n=aN.xyz;vI=vec4(.5,.5,aN.w,0.);'}), HOME = [];
  let ST = HOME;
  const stem = (v,ST) => {
    const g = new T.BufferGeometry;
    g.setAttribute('position', new T.BufferAttribute(v.p,3));
    g.setAttribute('aN', new T.BufferAttribute(v.n,4,true));
    g.setAttribute('uv', new T.BufferAttribute(v.t,2));
    g.setIndex(new T.BufferAttribute(v.i,1));
    g.boundingSphere = new T.Sphere(V3(),v.r);
    const m = new T.Mesh(g,sm);
    m.name = 'plants_stem';
    m.position.set(...v.o);
    m.updateMatrix();
    m.matrixAutoUpdate = false;
    m.userData.casc = 1;
    m.visible = false;
    root.add(m);
    ST.push({m,v})
  }
  for (const v of d.vines) {
    stem(v, HOME);
    await tick()
  }
  // ================================================================ every frame
  const last = V3(0, -1e4, 0), pr = V3(0, -999, 0), f0 = V3(0, 0, -1), fw = V3(), rt = V3(), up = V3(), qa = new T.Quaternion;
  let lq = '', vs = 0, lf = 0
  const cam = P?.c, stat = {}
  function fill(c) {
    const k = api.k, e = cam ? cam.projectionMatrix.elements : null, ty = e ? 1/e[5] : .7, tx = e ? 1/e[0] : 1.2, M1 = .12;
    rt.set(1, 0, 0).applyQuaternion(qa);
    up.set(0, 1, 0).applyQuaternion(qa)
    // side planes of the view, opened by a margin so that a turning head sees no edge
    const ax = Math.atan(tx)+M1, ay = Math.atan(ty)+M1, sx = Math.sin(ax), cx = Math.cos(ax), sy = Math.sin(ay), cy = Math.cos(ay),
      x0 = c.x+fw.x*5.9, y0 = c.y+fw.y*5.9, z0 = c.z+fw.z*5.9, x1 = c.x+fw.x*28, y1 = c.y+fw.y*28, z1 = c.z+fw.z*28
    for (let j = 0;j < S.length;j++) {
      const it = S[j], C = it.C, sp = it.sp, Lm = sp.L*k, len = sp.len*k, lF = it.lenF*k, id = it.id, A3 = api.sh > 0 && it.L[3], A4 = api.sh > 1 && it.L[4];
      let m = 0, n3 = 0, n4 = 0
      for (let i = 0;i < it.nc;i++) {
        const b = i*8, dx = C[b]-c.x, dy = C[b+1]-c.y, dz = C[b+2]-c.z, D = Math.sqrt(dx*dx+dy*dy+dz*dz), r = C[b+3];
        if (D-r > Lm) continue;
        const R1 = r+C[b+6]*it.big+.6, cnt = C[b+5]
        if (A3 && D < 22+r) {
          const u = C[b]-x0, v = C[b+1]-y0, w = C[b+2]-z0;
          if (u*u+v*v+w*w < (11.4+r)*(11.4+r)) {
            const q = Math.min(A3.a.length-n3, Math.ceil(share(cnt, Math.max(0, D-r)/Lm)*sp.s0)), h = i*524288, o = C[b+4];
            for (let z = 0;z < q;z++) A3.a[n3++] = h+o+z
          }
        }
        if (A4) {
          const u = C[b]-x1, v = C[b+1]-y1, w = C[b+2]-z1;
          if (u*u+v*v+w*w < (44+r)*(44+r)) {
            const q = Math.min(A4.a.length-n4, Math.ceil(share(cnt, Math.max(0, D-r)/Lm)*sp.s1)), h = i*524288, o = C[b+4];
            for (let z = 0;z < q;z++) A4.a[n4++] = h+o+z
          }
        }
        const z = dx*fw.x+dy*fw.y+dz*fw.z;
        if (z < -R1) continue;
        const x = Math.abs(dx*rt.x+dy*rt.y+dz*rt.z);
        if (x*cx-z*sx > R1) continue;
        const y = Math.abs(dx*up.x+dy*up.y+dz*up.z);
        if (y*cy-z*sy > R1) continue
        id[m++] = Math.floor(Math.max(0, D-r)*64)*8192+i
      }
      // nearest first
      id.subarray(0, m).sort();
      const A0 = it.L[0], A1 = it.L[1], A2 = it.L[2];
      A0.n = A1.n = 0;
      if (A2) A2.n = 0
      for (let i = 0;i < m;i++) {
        const v = id[i], ci = v%8192, D = (v-ci)/524288, b = ci*8, l = D < len ? A0 : D < lF || !A2 ? A1 : A2, a = l.a, h = ci*524288+C[b+4], q = Math.min(a.length-l.n, share(C[b+5], D/Lm));
        let n = l.n;
        for (let z = 0;z < q;z++) a[n++] = h+z;
        l.n = n
      }
      if (it.L[3]) it.L[3].n = n3;
      if (it.L[4]) it.L[4].n = n4;
      for (let i = 0;i < 5;i++) {
        const l = it.L[i];
        if (!l) continue;
        l.g.instanceCount = l.n;
        l.me.visible = l.n > 0;
        if (l.n) {
          l.at.clearUpdateRanges();
          l.at.addUpdateRange(0, l.n);
          l.at.needsUpdate = true
        }
      }
    }
    for (let i = 0;i < ST.length;i++) {
      const s = ST[i];
      s.m.visible = Math.hypot(s.v.o[0]-c.x, s.v.o[1]-c.y, s.v.o[2]-c.z)-s.v.r < 48*k
    }
    // the meshes' origin walks along with the camera in steps of 16 m: small numbers, steady plants
    const bx = Math.round(c.x/16)*16, by = Math.round(c.y/16)*16, bz = Math.round(c.z/16)*16;
    if (uB.value.x != bx || uB.value.y != by || uB.value.z != bz) {
      uB.value.set(bx, by, bz);
      for (const m of meshes) {
        m.position.copy(uB.value);
        m.updateMatrix();
        m.updateMatrixWorld(true)
      }
    }
  }
  function update(t,dt,st) {
    const q = st.q || 'high', c = st.cam;
    if (q !== lq) {
      lq = q;
      api.sh = q == 'tiny' ? 0 : 2;
      const k = api.k = q == 'high' ? 1 : q == 'medium' ? .75 : q == 'low' ? .46 : .34;
      for (const[m,sp,ln]of MS) {
        m.uniforms.uL.value = sp.L*k;
        if (ln) m.uniforms.uLen.value = sp.len*k
      }
      last.y = -1e5
    }
    if (cam) {
      qa.copy(cam.quaternion);
      fw.set(0, 0, -1).applyQuaternion(qa);
      const e = cam.projectionMatrix.elements[5];
      uPx.value = 2/(e*(P.h || 1080));
      if (Math.abs(e-lf) > .02*e) {
        lf = e;
        last.y = -1e5
      }
    }
    if (last.distanceToSquared(c) > .16 || f0.dot(fw) < .9992) {
      last.copy(c);
      f0.copy(fw);
      fill(c)
    }
    const r = st.r, w = uRv.value;
    if (r) {w.set(Math.sin(r.h), -Math.cos(r.h), r.v, r.air ? 1 : 0)} else if (dt > 0) {
      const dx = st.rider.x-pr.x, dz = st.rider.z-pr.z, l = Math.hypot(dx, dz);
      if (l > 1e-4 && l < 5) {
        vs += (l/dt-vs)*.2;
        w.set(dx/l, dz/l, vs, 0)
      }
      pr.copy(st.rider)
    }
  }
  for (const n of NAMES) stat[n] = d.SP[n].n
  // what is drawn at the moment: [draws, triangles for the eye, triangles for the shadows]
  const drawn = () => {
    let a = 0, b = 0, c = 0;
    const o = {};
    for (const it of S) {
      let q = 0;
      it.L.forEach((l,i) => {
        if (!l || !l.n) return;
        a++;
        if (i < 3) {
          b += l.n*l.tris;
          q += l.n*l.tris
        } else c += l.n*l.tris
      });
      o[it.n] = [Math.round(q/1000),...it.L.map(l => l ? l.n : 0)]
    }
    return{draws:a,tris:b,shadow:c,o}
  }
  // plants of a made section. set(q) -> what use() takes; use(null) = those of the wall that came with the game
  const first = {tI,tK,ST:HOME,tops:d.tops,S:S.map(q => ({C:q.C,nc:q.nc,id:q.id,base:d.SP[q.n].base,c0:d.SP[q.n].c0}))};
  const set = q => {
    const o = {tI:bufT(q),tK:ckT(q),ST:[],tops:q.tops,S:S.map(k => {
      const a = q.SP[k.n], nc = a.ck.length/8;
      return{C:a.ck,nc,id:new Float64Array(nc),base:a.base,c0:a.c0}
    })}, J = [() => {R.initTexture(o.tI)},() => {R.initTexture(o.tK)},() => {
      const v = q.vines.pop();
      if (v) stem(v, o.ST);
      return q.vines.length > 0
    }];
    o.jobs = J;
    o.dispose = () => {
      o.tI.dispose();
      o.tK.dispose();
      for (const s of o.ST) {
        s.m.geometry.dispose();
        s.m.removeFromParent()
      }
    };
    return o
  }, use = o => {
    for (const s of ST) s.m.visible = false;
    now = o;
    const q = o || first;
    M.uniforms.tI.value = q.tI;
    M.uniforms.tK.value = q.tK;
    ST = q.ST;
    for (const s of ST) s.m.updateMatrixWorld(true);
    S.forEach((k,i) => {
      const a = q.S[i];
      k.C = a.C;
      k.nc = a.nc;
      k.id = a.id;
      for (const l of k.L) if (l) l.me.material.uniforms.uBC.value.set(a.base, a.c0)
    });
    last.y = -1e5
  };
  const api = {root,set,use,trees:d.trees,update,hw,topY,stat,total:d.total,k:1,mat:M,S,drawn};
  still(root);
  console.log('plants', d.total, 'lost '+d.lost, ((d.buf.byteLength)/1e6).toFixed(1)+'MB', meshes.length, 'draws at most,', ST.length, 'stem meshes; waited', Math.round(t1-t0)+'ms, built in', Math.round(performance.now()-t1)+'ms', JSON.stringify(stat));
  return api
}
