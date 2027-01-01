// THE LAND: 24 km of mountains, the reservoir, and the look of the forest from afar.
// One instanced patch of 20x20 cells, chosen by a quadtree (CDLOD: cell 25 cm at the rider .. 256 m on the horizon; every vertex slides onto the coarser grid before the switch, so nothing pops or cracks).
// Heights: near map 2 m, middle map 12 m, far map 24 m + small relief (terrain_rock.js: blocks, ledges, stones), drawn into two windows that follow the camera.
// Exports of build(): root, update, height(x,z), normal(x,z,out), drawn(x,z,d) = height as drawn for an eye d metres away, canopy(x,z,out)->{r,g,b,density,autumn}, lake{level,isWater(x,z)}, tex (textures),
// GLSL (canopy snippet), HD (GLSL: float hDrawn(vec2 w) = height of the drawn ground in a vertex shader) with hdU (its uniforms)
import * as T from 'three'
import {mat,fmat,U,V3,SUN,NIGHT} from './core.js'
import {GLSL,layer as later} from './tex.js'
import {ticker} from './tick.js'
import {get} from './pak.js'
import {reliefGLSL,makeRelief} from './terrain_rock.js'
import {stones} from './terrain_stones.js'
import {still} from './multi.js'
const val = v => ({value:v}), clamp = (x,a,b) => x < a ? a : x > b ? b : x, smooth = (a,b,x) => {
  x = clamp((x-a)/(b-a), 0, 1);
  return x*x*(3-2*x)
}
const NX = -2248, NZ = -2708, NN = 2048, ND = 2, MX = -6488, MZ = -6948, MD = 12, FX = -12488, FZ = -12948, FN = 1024, FD = 24, BL = 160, BM = 300           // near, middle, far map, width of the seams where they melt together
const TILE = 192                                                                          // metres covered by the tileable crown texture
const W0 = 256, W1 = 1024, DN = 1024                                                            // the two windows of the small relief: metres, pixels
const RL = [26,68,156,340,800,1750,3500,7000,14000,28000,1e9]                             // how far (m) the cells of 25 cm, 50 cm, 1 m ... are used
const HGL = `uniform highp sampler2D tH;uniform highp sampler2DArray tMF;          // tMF: 0 middle map, 1 far map, 2 near map thinned out for the far grids (level l = cell 4*2^l m, samples on the vertices, crests kept)
const vec2 NO=vec2(${NX}.,${NZ}.),MO=vec2(${MX}.,${MZ}.),FO=vec2(${FX}.,${FZ}.);
float edgeK(vec2 w){vec2 a=min(w-NO,NO+4094.-w);return clamp(min(a.x,a.y)/${BL}.,0.,1.);}
float midK(vec2 w){vec2 a=min(w-MO,MO+12276.-w);return clamp(min(a.x,a.y)/${BM}.,0.,1.);}
float hM(vec2 w,float l){float k=midK(w),f=k<1.?textureLod(tMF,vec3((w-FO)/24576.+.5/1024.,1.),max(0.,l-1.)).r:0.,n=k>0.?textureLod(tMF,vec3((w-MO)/12288.+.5/1024.,0.),l).r:0.;return mix(f,n,k);}
float hN(vec2 w){return textureLod(tH,(w-NO)/4096.+.5/2048.,0.).r;}
float hT(vec2 w){float k=edgeK(w);return k<=0.?hM(w,0.):k>=1.?hN(w):mix(hM(w,0.),hN(w),k);}
vec4 crw(float t){return vec4(t*(-.5+t*(1.-.5*t)),1.+t*t*(-2.5+1.5*t),t*(.5+t*(2.-1.5*t)),t*t*(-.5+.5*t));}
#define X4(j) vec4(texelFetch(tH,i+ivec2(0,j),0).r,texelFetch(tH,i+ivec2(1,j),0).r,texelFetch(tH,i+ivec2(2,j),0).r,texelFetch(tH,i+ivec2(3,j),0).r)
float hC(vec2 w){vec2 q=(w-NO)*.5,f=fract(q);ivec2 i=clamp(ivec2(floor(q))-1,ivec2(0),ivec2(2044));vec4 a=crw(f.x),b=crw(f.y);return dot(b,vec4(dot(a,X4(0)),dot(a,X4(1)),dot(a,X4(2)),dot(a,X4(3))));}
`
// height and slope of the 2 m map at one place, from the same 16 samples (terrain.js base() does the same)
const BASE = `void base(vec2 w,out float h,out vec2 g){vec2 q=(w-NO)*.5,f=fract(q);ivec2 i=clamp(ivec2(floor(q))-1,ivec2(0),ivec2(2044));vec4 a=crw(f.x),b=crw(f.y),A=X4(0),B=X4(1),C=X4(2),E=X4(3);h=dot(b,vec4(dot(a,A),dot(a,B),dot(a,C),dot(a,E)));
 vec2 x=mix(B.zw-B.xy,C.zw-C.xy,f.y),y=mix(C.yz-A.yz,E.yz-B.yz,f.y);g=vec2(mix(x.x,x.y,f.x),mix(y.x,y.y,f.x))*.25;}
`
const DET = `uniform highp sampler2DArray tD0;uniform vec4 uDc;
float detH(vec2 w,float c){vec2 q=abs(w-uDc.xy),r=abs(w-uDc.zw);float k1=1.-smoothstep(400.,440.,max(r.x,r.y));if(k1<=0.)return 0.;float k0=1.-smoothstep(90.,108.,max(q.x,q.y)),l=log2(c),o=0.;if(k0<1.)o=textureLod(tD0,vec3((w-uDc.zw)/${W1}.+.5,1.),max(0.,l)).r*k1;if(k0>0.)o=mix(o,textureLod(tD0,vec3((w-uDc.xy)/${W0}.+.5,0.),max(0.,l+2.)).r,k0);return o;}
`
const VERTH = `uniform float uRL[${RL.length}];          // RL, shorter on weak cards
// height of a vertex of the grid with cell c (level k: c = .25 * 2^k)
float hV(vec2 w,int k){float c=.25*exp2(float(k)),e=edgeK(w),n=0.,f=0.;if(e<1.)f=hM(w,max(0.,float(k)-5.585));if(e>0.)n=k<4?hC(w)+detH(w,c):texelFetch(tMF,ivec3((w-NO)/c+.25,2),k-4).r;return mix(f,n,e);}
`
const LANDV = `uniform sampler2DArray tCan;
// beyond the planted trees the far grids carry the wood themselves: every vertex is lifted by a tree top, so a wooded ridge is never a drawn line
float tops(vec2 w,int k){if(k<5)return 0.;float f=1.-edgeK(w);if(f<=0.)return 0.;uvec2 v=uvec2(ivec2((w-NO)*.25+.5)+65536);v=v*1664525u+1013904223u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;v.x+=v.y*1664525u;v^=v>>16u;float a=textureLod(tCan,vec3((w-FO)/24576.,1.),0.).a;return f*11.*float(v.x&65535u)/65536.*smoothstep(.35,.75,a);}
vec3 land(vec2 o,vec2 g,int k){float c=.25*exp2(float(k));vec2 w=o+g*c;float d=distance(w,uCamW.xz),m=smoothstep(.80,.98,d/uRL[k]),y=0.;vec2 w1=w-fract(g*.5)*2.*c;if(m<1.)y=(hV(w,k)+tops(w,k))*(1.-m);if(m>0.)y+=(hV(w1,k+1)+tops(w1,k+1))*m;w=mix(w,w1,m);return vec3(w.x,y,w.y);}
`
// the drawn ground anywhere: the triangle of the grid that lies there
const HD = HGL+DET+VERTH+`float hDrawn(vec2 w){float d=distance(w,uCamW.xz);int k=0;while(k<10&&d>uRL[k])k++;float c=.25*exp2(float(k)),m=smoothstep(.80,.98,d/uRL[k]),y=0.;for(int i=0;i<2;i++){float q=c*float(1+i),s=i==0?1.-m:m;if(s<=0.)continue;vec2 u=(w-NO)/q,b=floor(u),f=u-b,o=NO+b*q;float A=hV(o,k+i),B=hV(o+vec2(q,0),k+i),C=hV(o+vec2(0,q),k+i),E=hV(o+q,k+i);y+=s*(mod(b.x+b.y,2.)>.5?(f.x+f.y<1.?A+(B-A)*f.x+(C-A)*f.y:E+(C-E)*(1.-f.x)+(B-E)*(1.-f.y)):(f.x>f.y?A+(B-A)*f.x+(E-B)*f.y:A+(E-C)*f.x+(C-A)*f.y));}return y;}
`
// colour of the woods seen from above. rgb linear albedo, a = density of the trees 0..1. Forest module: use the same call, or read assets/terrain/canopy.webp / canopy(x,z)
export const CANOPY = `uniform sampler2D tCn,tCf;
vec4 canopyMap(vec2 w){vec2 u=(w-vec2(${NX}.,${NZ}.))/4096.;vec2 e=min(u,1.-u);float k=clamp(min(e.x,e.y)/.04,0.,1.);vec4 f=texture(tCf,(w-vec2(${FX}.,${FZ}.))/24576.),n=texture(tCn,u);f=mix(f,n,k);f.a=clamp((f.a-.25)/.75,0.,1.);return f;}
`
// inside this module the three colour maps share one array: 0 woods near, 1 woods far, 2 the trees that the forest module has really planted (colour and cover)
const CANA = `uniform sampler2DArray tCan;
vec4 canopyMap(vec2 w){vec2 u=(w-NO)/4096.;vec2 e=min(u,1.-u);float k=clamp(min(e.x,e.y)/.04,0.,1.);vec4 f=k<1.?textureLod(tCan,vec3((w-FO)/24576.,1.),0.):vec4(0.);if(k>0.)f=mix(f,texture(tCan,vec3(u,0.)),k);f.rgb*=vec3(1.45,1.05,1.25);return f;}          // gain: measured against the planted trees
vec4 coverMap(vec2 w,float l){return textureLod(tCan,vec3((w-NO)/4096.,2.),l);}
`
// ground scans live in two texture arrays: 0 leaf litter, 1 moss with twigs, 2 pale cliff, 3 outcrops seen from above
const SCANS = 4          // assets/terrain/g0..g3_{c,n}.webp: leaves_forest_ground, forest_leaves_02, marble_cliff_05, aerial_rocks_02 (own smaller copies)
const ARR = `uniform mediump sampler2DArray tGA,tGB;uniform float uLq;          // uLq: 0 full picture, 1 low, 2 tiny: the costly parts are left out where a small picture does not show them
// repeat-free: three turned copies on a triangle grid, the highest wins
void S3(float l,vec2 uv,vec2 dx,vec2 dy,out vec3 A,out vec4 B){if(uLq>1.5){A=textureGrad(tGA,vec3(uv,l),dx,dy).rgb;B=textureGrad(tGB,vec3(uv,l),dx,dy);return;}vec2 q=mat2(1.,0.,.57735,1.1547)*uv*1.25,b=floor(q);vec3 f=vec3(fract(q),0.);f.z=1.-f.x-f.y;vec3 w;vec2 v1,v2,v3;if(f.z>0.){w=f.zyx;v1=b;v2=b+vec2(0,1);v3=b+vec2(1,0);}else{w=vec3(-f.z,1.-f.y,1.-f.x);v1=b+vec2(1,1);v2=b+vec2(1,0);v3=b+vec2(0,1);}
 A=vec3(0.);B=vec4(0.);float W=0.;w*=w*w;for(int i=0;i<3;i++){float k=i==0?w.x:i==1?w.y:w.z;if(k<.004)continue;vec2 v=i==0?v1:i==1?v2:v3,r=h22(v+3.1);float a=r.x*6.283,s=sin(a),c=cos(a);mat2 R=mat2(c,s,-s,c);vec3 u=vec3(R*uv+r*7.,l);vec4 n=textureGrad(tGB,u,R*dx,R*dy);k*=.12+n.a*n.a;n.xy=(transpose(R)*(n.xy*2.-1.))*.5+.5;A+=textureGrad(tGA,u,R*dx,R*dy).rgb*k;B+=n*k;W+=k;}A/=W;B/=W;}
// scan l laid on the rock from the side it faces; sc = metres per tile, b = plane weights, o = place and mirror (w) of this block in the scan: no two blocks show the same piece
void TR(float l,float sc,vec3 W,vec3 X,vec3 Y,vec3 b,vec4 o,out vec3 A,out vec4 B,out vec3 dN){A=vec3(0.);B=vec4(0.);dN=vec3(0.);vec3 f=vec3(o.w,1.,o.w);X*=f/sc;Y*=f/sc;W=W*f/sc+o.xyz;
 if(b.x>.03){vec4 e=textureGrad(tGB,vec3(W.zy,l),X.zy,Y.zy);A+=textureGrad(tGA,vec3(W.zy,l),X.zy,Y.zy).rgb*b.x;B+=e*b.x;dN+=vec3(0.,e.y*2.-1.,e.x*2.-1.)*b.x;}
 if(b.z>.03){vec4 e=textureGrad(tGB,vec3(W.xy+.37,l),X.xy,Y.xy);A+=textureGrad(tGA,vec3(W.xy+.37,l),X.xy,Y.xy).rgb*b.z;B+=e*b.z;dN+=vec3(e.x*2.-1.,e.y*2.-1.,0.)*b.z;}
 if(b.y>.03){vec4 e=textureGrad(tGB,vec3(W.xz+.71,l),X.xz,Y.xz);A+=textureGrad(tGA,vec3(W.xz+.71,l),X.xz,Y.xz).rgb*b.y;B+=e*b.y;dN+=vec3(e.x*2.-1.,0.,1.-e.y*2.)*b.y;}float s=b.x*step(.03,b.x)+b.y*step(.03,b.y)+b.z*step(.03,b.z);A/=s;B/=s;dN*=f/s;}
vec3 planes(vec3 n,float p){vec3 b=pow(abs(n),vec3(p));return b/(b.x+b.y+b.z);}
// pale granite. W = place, M = normal of the face, o = block, D = distance, far = 0..1 look for the distance
void granite(vec3 W,vec3 X,vec3 Y,vec3 M,vec4 o,vec4 rb,float D,out vec3 c,out vec4 n,out vec3 dN){vec3 b=pow(abs(M),vec3(mix(14.,7.,smoothstep(60.,300.,D))))*smoothstep(.14,.46,abs(normalize(cross(X,Y)+1e-9)))+1e-6,c1,d1;b/=b.x+b.y+b.z;vec4 e;float f1=uLq>1.5?0.:smoothstep(70.,22.,D),f3=uLq>1.5?0.:smoothstep(60.,300.,D);
 float mxr=smoothstep(.40,.62,textureLod(tN3,vec3(W.x*.013,W.y*.007,W.z*.013),0.).r+(rb.x-.5)*.22);                 // two kinds of face: smooth slabs and broken blocks
 vec3 o2=o.xyz;if(mxr<.99){TR(2.,3.6,W,X,Y,b,o,c,n,dN);dN*=1.15-.5*smoothstep(400.,1500.,D);}else{c=vec3(0.);n=vec4(0.);dN=vec3(0.);}
 if(mxr>.01){TR(3.,6.1,W,X,Y,b,vec4(o2.yzx,o.w),c1,e,d1);float g=dot(c1,vec3(.33));c1=mix(c1,vec3(g)*vec3(1.05,1.,.9),.55)*1.5;float k=mxr>=.99?1.:smoothstep(.35,.65,mxr+(e.a-n.a)*.6);c=mix(c,c1,k);n=mix(n,e,k);dN=mix(dN,d1*1.5,k);}
 if(f1>.01){TR(2.,.93,W.zyx,X.zyx,Y.zyx,b.zyx,vec4(o2.zxy,o.w),c1,e,d1);c*=mix(vec3(1.),c1*3.2,.6*f1);dN+=d1.zyx*.8*f1;n.a=mix(n.a,.5*(n.a+e.a),f1);}
 if(f3>.01){TR(3.,57.,W,X,Y,b,vec4(0.,0.,0.,1.),c1,e,d1);float g=dot(c1,vec3(.33));c*=mix(1.,g*4.6,.6*f3);dN+=d1*1.3*f3;n.a=mix(n.a,e.a,.6*f3);}
 float g=dot(c,vec3(.33));c=mix(c,vec3(g)*vec3(1.09,1.,.86),.6)*1.05*(.84+.32*rb.y);float st=textureLod(tN3,vec3(W.x*.021,W.z*.021,W.y*.0045),0.).r,s2=textureLod(tN3,vec3(W.x*.0047,W.y*.0011,W.z*.0047),0.).r;c*=(.34+1.12*st)*(.60+.85*s2);c=mix(c,c*vec3(1.13,.87,.60),smoothstep(.45,.7,s2+(rb.z-.5)*.25)*.6);   // water stains run down the face
 float jo=textureLod(tN3,vec3(W.x*.11+W.y*.012,W.y*.017,W.z*.11),0.).g;c*=mix(mix(.50,1.08,smoothstep(.22,.5,jo)),.85,smoothstep(200.,600.,D));
 float li=smoothstep(.55,.72,st*.5+jo*.5);c=mix(c,vec3(.10,.115,.05)*(.6+g*2.),li*(.5*b.y+.22));}
`
// light on bare ground: the sky seen from the slope, less blue where it looks at the ground, and warm light thrown back by the sunny slopes opposite
const AMB = `vec3 skyl(vec3 n,vec3 al,float su){vec3 e=env(n,.58);float l=dot(e,vec3(.3,.6,.1));e=mix(e,vec3(l)*vec3(1.03,1.,.95),.42-.22*sat(n.y));return e+sunAt(uCamW.y)*(uSunD.y*(.5-.5*n.y)*.62+.050)*al*su${NIGHT ? '+uBuC*(.3+.7*sat(dot(n,uBuD)))' : ''};}
`
const nrm = near => `vec2 um=(w-MO)/12288.+.5/1024.,uf=(w-FO)/24576.+.5/1024.;float ek=edgeK(w),mk=midK(w);vec4 nf=vec4(0.);if(mk>0.)nf=textureGrad(tNf,vec3(um,0.),dx/12288.,dy/12288.);if(mk<1.)nf=mix(textureGrad(tNf,vec3(uf,1.),dx/24576.,dy/24576.),nf,mk);
vec3 a0=vec3(nf.x,0.,nf.y);a0.y=sqrt(max(.02,1.-dot(a0,a0)));float cvS=nf.a,cvL=nf.a;       // openness: .5 flat, more on crests, less in gullies; S = 20 m, L = 300 m
`+(near ? `vec4 nn=textureGrad(tNn,(w-NO)/4096.+.5/2048.,dx/4096.,dy/4096.);vec3 a1=vec3(nn.x*2.-1.,0.,nn.y*2.-1.);a1.y=sqrt(max(.02,1.-dot(a1,a1)));vec3 M=normalize(mix(a0,a1,ek));cvS=mix(nf.a,nn.z,ek);` : `vec3 M=a0;`)+`
float lit=mix(smoothstep(-12.,26.,W.y-nf.z),1.,ek);            // mountain shadow beyond the baked field
`
const FRAG = `
vec2 w=vU;vec3 W=vP+uCamW;float D=length(vP);vec3 V=-vP/D;vec2 dx=dFdx(w),dy=dFdy(w);vec3 dWx=dFdx(vP),dWy=dFdy(vP);
`+nrm(1)+`
vec4 cn=canopyMap(w);float tg=sqrt(max(0.,1.-M.y*M.y))/M.y,wd=ek>0.?field(w).w:9e3;       // tangent of the slope, distance to the wall
float q0=mix(textureLod(tN3,vec3(w*.0061,.21),0.).g,.45,smoothstep(1400.,5000.,D)),q1=mix(textureLod(tN3,vec3(w*.041+.3,.57),0.).r,.42,smoothstep(250.,900.,D)),q2=mix(textureLod(tN3,vec3(w*.21+.3,.83),0.).r,.42,smoothstep(50.,200.,D));   // noise dies out before it would flicker
float rkF=smoothstep(1.22,1.62,tg+(q0-.45)*.8+(q1-.42)*.4+(.5-cn.a)*.25);     // bare granite, seen from afar
// ---- small relief near the rider
vec4 dt=vec4(0.),dm=vec4(0.,1.,.5,0.);float kd;{vec2 a=abs(w-uDc.xy),b=abs(w-uDc.zw);float k0=1.-smoothstep(92.,109.,max(a.x,a.y));kd=(1.-smoothstep(380.,430.,max(b.x,b.y)))*(1.-smoothstep(245.,325.,wd))*ek;
 if(kd>0.){vec3 u=vec3((w-uDc.zw)/${W1}.+.5,1.);if(k0<1.){dt=textureGrad(tD0,u,dx/${W1}.,dy/${W1}.);dm=textureGrad(tCa,u+vec3(0.,0.,2.),dx/${W1}.,dy/${W1}.);}if(k0>0.){u=vec3((w-uDc.xy)/${W0}.+.5,0.);dt=mix(dt,textureGrad(tD0,u,dx/${W0}.,dy/${W0}.),k0);dm=mix(dm,textureGrad(tCa,u+vec3(0.,0.,2.),dx/${W0}.,dy/${W0}.),k0);}}}
vec3 M1=normalize(vec3(M.x/M.y-dt.y*kd,1.,M.z/M.y-dt.z*kd));float rkS=mix(rkF,dm.x,kd),ao1=mix(1.,dm.y,kd),cx=(dm.z-.5)*2.*kd;
float cv=uFo*ek>0.?coverMap(w,2.).a:0.,tr_=smoothstep(.36,.60,cv)*uFo*ek;                     // here real trees stand
float far=smoothstep(80.,240.,D+(q1-.5)*70.),cw=min(1.,cn.a*1.22)*(1.-rkF)*far*(1.-tr_*smoothstep(1100.,420.,D));
if(tr_>0.){vec4 cc=coverMap(w,1.);cn.rgb=mix(cn.rgb,cc.rgb,smoothstep(.05,.3,cc.a)*uFo*ek);}       // where the forest stands, its own colours
vec3 gA=vec3(0.),gN=M1;float gR=.9,gO=1.;
if(cw<.995){
 vec3 A=vec3(0.),c;vec4 B=vec4(.5,.5,.9,.6),n;float hm=.5,rk=rkS,wet0=(1.-smoothstep(LAKE+.05,LAKE+.75,W.y+(q2-.42)*.9))*ek,shr=(1.-smoothstep(LAKE+.7,LAKE+1.6,W.y+(q1-.42)*2.))*ek;
 // ---- soil: leaf litter, moss with twigs, earth, gravel at the water
 if(rk<.995){vec3 c2;vec4 n2_;float gw=smoothstep(.36,.54,q0*.55+q1*.45+(M.y-.8)*.25-(cvS-.5)*.3);A=vec3(0.);
  if(gw<.99)S3(0.,w/2.1,dx/2.1,dy/2.1,A,B);
  if(gw>.01){S3(1.,w/2.9,dx/2.9,dy/2.9,c2,n2_);c2*=vec3(.80,.72,.60);gw=smoothstep(.2,.8,gw+(ht(n2_)-ht(B))*.55);A=mix(A,c2,gw);B=mix(B,n2_,gw);}
  if(shr>.01){S3(3.,w/1.9,dx/1.9,dy/1.9,c2,n2_);float g=dot(c2,vec3(.33));c2=mix(c2,vec3(g)*vec3(1.08,1.,.86),.6)*1.05;float k=smoothstep(.35,.65,shr+(ht(n2_)-ht(B))*.5);A=mix(A,c2,k);B=mix(B,n2_,k);}
  hm=ht(B);vec3 soil=vec3(.115,.082,.050)*(.7+.6*q0);A=mix(A,soil*(.45+1.1*hm),smoothstep(.55,.75,q2*.6+q1*.4+(tg-.6)*.25)*.5*(1.-shr));
  A*=mix(vec3(.70,.74,.68),vec3(1.20,1.05,.82),q1);gA=A*mix(.55,1.,hm);gR=clamp(B.b+.06,.6,1.);
  vec3 t=nx(B,1.6*smoothstep(300.,20.,D));gN=normalize(vec3(M1.x/M1.y+t.x,1.,M1.z/M1.y-t.y));gO=mix(.45,1.,hm);
  gA*=mix(1.,.42,smoothstep(.02,.40,rk)*kd);gO*=mix(1.,.6,smoothstep(.02,.4,rk)*kd);}                               // dark line where the litter meets the stone
 // ---- granite: every block takes its own piece of the scan
 if(rk>.004){vec4 o=vec4(0.,0.,0.,1.),rb=vec4(.5);float kb=smoothstep(420.,300.,D);if(kd>.01&&kb>ign(gl_FragCoord.xy+11.)){vec2 q=abs(w-uDc.xy);bool c0=max(q.x,q.y)<100.;ivec2 i=clamp(ivec2(((c0?(w-uDc.xy)/256.:(w-uDc.zw)/1024.)+.5)*1024.),ivec2(0),ivec2(1023));float a=texelFetch(tCa,ivec3(i,c0?2:3),0).a;rb=fract(a*vec4(17.31,41.73,93.17,7.77)+.13);o=vec4(rb.xyz*vec3(7.3,3.1,5.7),rb.w<.5?1.:-1.);}
  float jn=1.,fk=smoothstep(.8,1.9,length(M1.xz)/M1.y)*smoothstep(170.,100.,D)*kd;
  if(fk>.01&&uLq<1.5){vec3 Q=vec3(W.x*.857+W.z*.515,W.y,W.z*.857-W.x*.515),dl,d2;Q.y+=Q.x*.22-Q.z*.13;vec3 wa=vec3(vn(w*.23,21u)+vn(vec2(Q.x,W.y)*.21,26u),vn(w*.19,27u)*2.,vn(w*.23,22u)+vn(vec2(Q.z,W.y)*.21,28u))-1.;float e,e2;vec4 ra=vor((Q+wa*1.5)/vec3(4.7,3.,3.5),5u,.86,dl,e),rc=vor((Q+wa*.6+ra.xyz*9.)/vec3(1.55,1.,1.25),7u,.88,d2,e2);float wb=smoothstep(.24,.54,vn(vec2(w.x+W.y*.6,w.y-W.y*.5)*.13,25u));
   vec3 t=(ra.yzw-.5)*1.7+(rc.yzw-.5)*1.15*wb+dl/(length(dl)+.01)*(1.-smoothstep(0.,.13,e))*.7+d2/(length(d2)+.01)*(1.-smoothstep(0.,.16,e2))*.45*wb;M1=normalize(M1+vec3(t.x*.857-t.z*.515,t.y*.8,t.x*.515+t.z*.857)*fk);jn=mix(1.,mix(.35,1.,smoothstep(.01,.075,e))*mix(1.,mix(.5,1.,smoothstep(.01,.09,e2)),wb)*(.8+.4*ra.x),fk);o.xyz=mix(o.xyz,rc.xyz*vec3(7.3,3.1,5.7)*step(.3,wb)+ra.xyz*3.,step(.5,fk));}   // a steep face has too few samples in the relief map: its blocks and joints are worked out here, in space
  vec3 dN;granite(W,dWx,dWy,M1,o,rb,D,c,n,dN);float h2=ht(n);vec3 rN=normalize(M1+dN);
  c*=(1.+cx*.45)*jn;                                                                                                       // worn edges are paler, joints darker
  float lg=smoothstep(.72,.90,M1.y+(q2-.42)*.5-cx*.5+(.5-h2)*.25)*.92;vec3 lc=mix(A,mix(vec3(.085,.075,.030),cn.rgb,.5)*(.5+.6*h2),max(step(.995,rk),smoothstep(60.,160.,D)));c=mix(c,lc,lg);rN=normalize(mix(rN,gN,lg*.6));     // litter, moss and grass gather on the ledges
  float r2=smoothstep(.40,.60,rk+(h2-hm)*.34*(1.-abs(rk*2.-1.)));r2=mix(smoothstep(.2,.8,rk+(h2-hm)*.4*(1.-abs(rk*2.-1.))),r2,kd);
  gA=mix(gA,c*mix(.5,1.,h2),r2);gN=normalize(mix(gN,rN,r2));gR=mix(gR,clamp(n.b+.1,.55,1.),r2);gO=mix(gO,mix(.5,1.,h2),r2);}
 // dark wet belt at the water
 gA*=mix(1.,.36,wet0);gR=mix(gR,.20,wet0);
 float aL=mix(.50,1.,smoothstep(.18,.50,cvL))*mix(.70,1.,smoothstep(.22,.50,cvS));gO*=aL*mix(.38,1.,ao1);gA*=mix(.8,1.,ao1);
 // under real trees: shade and fallen leaves of their colour
 float un=0.;if(tr_>0.){vec4 cc=coverMap(w,0.);un=tr_*smoothstep(.1,.6,cc.a)*smoothstep(150.,300.,D);gA=mix(gA,cc.rgb*.55,un*.6);gO*=1.-.45*un;}
 // own light for the ground: litter and rough rock have no sheen against the sun, the standard formula gives them one
 float a=ign(gl_FragCoord.xy),sh=shad(vP,M1,a)*lit*smoothstep(-.05,.06,dot(M1,uSunD))*(1.-.8*un),nl=dot(gN,uSunD),nv=max(.05,dot(gN,V));vec3 sc=sunAt(W.y)*sh,H=normalize(uSunD+V);
 vec3 o=gA*(sc*sat(nl)*mix(1.,gO,.35)+skyl(gN,vec3(.16,.115,.07),lit*csh(W)*mix(.35,1.,gO))*gO*mix(1.,gO,.5));float sp=mix(.45,1.,wet0);o+=sc*sat(nl)*min(ggx(sat(dot(gN,H)),nv,max(nl,.02),gR*gR)*PI,mix(8.,40.,wet0))*(.04+.4*pow(1.-sat(dot(H,V)),5.))*gO*gO*sp;o+=env(reflect(-V,gN),max(gR,.4-.25*wet0))*(.03+(.25+.5*wet0)*pow(1.-nv,5.)*(1.-gR))*gO;emi+=o*(1.-cw);}
alb=vec3(0.);ao=0.;ro=1.;N=vec3(0.,1.,0.);G=-uSunD;
// ---- the forest from afar: round crowns with their own shade
if(cw>.004){float cav=smoothstep(.15,.6,cvS);vec2 u=w/${TILE}.;float lo=max(0.,log2(D*${(1024/TILE/1300).toFixed(6)})),hh=0.;
 // walk the view ray through the crowns: trees stand upright and hide one another
 float pk=uLq>1.5?0.:smoothstep(2000.,1300.,D);if(pk>0.){vec3 d=-V;float k=dot(d,M)/M.y;k=min(k,-.02);float s0=max(10.5/k,-30.);float j=.5,pv=s0,ph=1.,s=s0,ns=floor(mix(14.,5.,smoothstep(200.,1100.,D))*(1.-.25*uLq));for(float i=0.;i<=ns;i++){s=s0*(1.-(i+j)/ns);if(s>0.)s=0.;vec2 q=(w+d.xz*s)/${TILE}.;vec4 e=textureLod(tCa,vec3(q,1.),lo);float hc=e.w*11.*step(fract(e.x*5.7+e.y*3.3),cn.a*1.05),g=s*k-hc;if(g<0.){float f=ph/(ph-g);s=mix(pv,s,f);break;}pv=s;ph=g;}
  u+=d.xz*s/${TILE}.*pk;}
 vec4 c0=textureLod(tCa,vec3(u,0.),lo),i0=textureLod(tCa,vec3(u,1.),lo);hh=i0.w;float ex=mix(1.,smoothstep(.04,.14,hh)*step(fract(i0.x*5.7+i0.y*3.3),cn.a*1.05),pk);
 vec3 cN=vec3(c0.x*2.-1.,0.,c0.y*2.-1.);cN.y=sqrt(max(.05,1.-dot(cN,cN)));cN=normalize(cN+M*mix(.55,.18,pk));
 float gs=-dot(M.xz,normalize(uSunD.xz))/M.y;float se=uSunD.y/length(uSunD.xz);
 float sl=smoothstep(-.20,.22,se-gs-c0.z*1.6+.10+max(0.,cvS-.55)*.9)*lit*sunM(W)*csh(W);
 float con=i0.z,v1=i0.x,v2=i0.y;vec3 c=cn.rgb;float au=sat((c.r-c.g*.9)*14.);
 vec3 gr=vec3(.026,.036,.014),go=vec3(.21,.125,.018),re=vec3(.17,.035,.012);
 vec3 t=mix(c,gr,con*.75);t=mix(t,mix(go,re,smoothstep(.4,.8,v2))*(.6+.6*v1),smoothstep(.62,.9,v1+au*.35)*(1.-con)*.8*au);t*=.62+.76*v2;
 vec3 sc=sunAt(W.y)*sl;float nl=dot(cN,uSunD);
 t=mix(vec3(.050,.040,.020),t,ex);vec3 o=t*sc*sat(nl*.8+.2)+t*vec3(1.6,1.2,.45)*sc*pow(sat(dot(-V,uSunD)),4.)*.9*hh*hh+t*mix(env(cN,.5),env(M,.45),.35)*mix(.35,1.,c0.w)*mix(.5,1.,cav)*mix(.40,1.,smoothstep(.15,.52,cvL))*mix(vec3(.80,.94,1.10),vec3(1.12,1.,.86),smoothstep(.30,.66,cvL));
 emi+=o*cw;}
`
// ---- the reservoir. What it mirrors: first the last picture (wall, trees, rocks as they were drawn), then the height map in the colours of the land
const LAKEF = `
vec2 w=vP.xz+uCamW.xz;vec3 W=vP+uCamW;float D=length(vP);float hb=D<230.?mix(hT(w),hC(w),edgeK(w))+detH(w,max(.25,D*.0012)):hT(w),dp=LAKE-hb;if(dp<-.02)discard;vec3 V=-vP/D;
// ripples: two drifting scales of a baked wave map, calm lanes between
float calm=smoothstep(.36,.62,textureLod(tN3,vec3(w*.0011+uT*.0004,.13),0.).r*.6+textureLod(tN3,vec3(w*.0043-uT*.0007,.77),0.).r*.4);
vec2 wd=uWind.xy;vec2 s=vec2(0.);float a1=smoothstep(900.,60.,D),a2=smoothstep(260.,20.,D),a3=smoothstep(45.,6.,D);
s+=(texture(tWv,w/23.+wd*uT*.021).xy*2.-1.)*.55;s+=(texture(tWv,w.yx/9.1-wd.yx*uT*.034).xy*2.-1.)*.6*a1;s+=(texture(tWv,w/2.7+wd*uT*.09).xy*2.-1.)*.5*a2;s+=(texture(tWv,w.yx/.83-wd*uT*.17).xy*2.-1.)*.35*a3;
float amp=mix(.010,.058,calm)*smoothstep(0.,1.2,dp+.12);s*=amp;
vec3 n=normalize(vec3(-s.x,1.,-s.y));float nv=max(.02,dot(n,V));vec3 R=reflect(-V,n);R.y=abs(R.y)+.004;R=normalize(R);
vec3 sky=env(R,.10+.36*R.y*R.y),rc=sky;float rv=1.,j=ign(gl_FragCoord.xy),hit=0.,t=1.+D*.006,pt=0.;
// 1. the last picture
vec3 o1=W-uPCp,sr=sky;float t0=t,te=0.;
if(uSSR>.5){float g=pow(4200./t,1./26.);bool on=true;t*=mix(.8,1.25,j);int nS=uLq>1.5?13:26;if(uLq>1.5)g*=g;for(int i=0;i<nS;i++){vec3 q=o1+R*t;vec4 c=uPVr*vec4(q,1.);vec2 u=c.xy/c.w*.5+.5;if(c.w<=0.||any(lessThan(u,vec2(.002)))||any(greaterThan(u,vec2(.998)))){on=false;break;}
  float l=length(q),z=textureLod(tPD,u,0.).b;if(z>0.&&z<l&&z>l-(t-pt)*1.4-1.2-.01*l){float a=pt,b=t;for(int k=0;k<5;k++){float m=(a+b)*.5;vec3 e=o1+R*m;vec4 d=uPVr*vec4(e,1.);float y=textureLod(tPD,d.xy/d.w*.5+.5,0.).b;if(y>0.&&y<length(e))b=m;else a=m;}
   q=o1+R*b;c=uPVr*vec4(q,1.);u=c.xy/c.w*.5+.5;l=length(q);z=textureLod(tPD,u,0.).b;if(z>0.&&abs(z-l)<.6+(b-a)*3.+.012*l){vec2 e=min(u,1.-u);hit=smoothstep(0.,.05,min(e.x,e.y))*smoothstep(4200.,2600.,b);sr=min(textureLod(tPC,u,0.).rgb,vec3(30.));rv=1.-hit;te=b;break;}}
  pt=t;te=t;t*=g;}}
// 2. the height map: steps as long as the free air under the ray allows
if(hit<.98){t=max(2.+D*.01,te*.8);pt=te*.6;float ts=t;int nH=uLq>1.5?18:34;float kH=uLq>1.5?1.9:1.;for(int i=0;i<nH;i++){vec3 q=W+R*t;if(q.y>1000.||t>13000.)break;float cn=q.y<900.?canopyMap(q.xz).a:0.,h=hT(q.xz)+7.*cn*smoothstep(20.,70.,t);float f=q.y-h;if(f<0.){float a=pt,b=t;for(int k=0;k<6;k++){float m=(a+b)*.5;vec3 p=W+R*m;if(p.y<hT(p.xz)+7.*cn*smoothstep(20.,70.,m))b=m;else a=m;}t=b;q=W+R*t;vec3 l=lakeLand(q,R,t);float tt=t+D*.3;vec3 hz=env(normalize(vec3(R.x,.05,R.z)),.7);l=mix(l,hz,1.-exp(-tt*.00011));rc=l;rv=0.;break;}pt=t;t+=max(2.+t*.085*kH,f*.62*kH);}}
rc=mix(rc,sr,hit);
float F=.02+.98*pow(1.-nv,5.);F=mix(F,F*.9,.3);
// body of the water: green-grey, the gravel of the bed shows through at the edge
float su=sunM(W)*csh(W);vec3 am=env(vec3(0.,1.,0.),1.),ls=am+sunAt(W.y)*su*.23;vec3 bed=vec3(.05,.043,.030);if(D<400.&&dp<3.){vec3 rf=refract(-V,vec3(0.,1.,0.),.75);vec2 b=w+rf.xz/max(.3,-rf.y)*dp+s*dp*1.5;vec3 c=texture(tGA,vec3(b/2.3,1.),1.2).rgb*.7+texture(tGA,vec3(b.yx/5.7,3.),2.).rgb*.5;c=mix(c,vec3(dot(c,vec3(.33)))*vec3(1.05,1.,.78),.55);bed=mix(c*.55,bed,smoothstep(150.,400.,D));}
vec3 wc=mix(vec3(.010,.019,.018),vec3(.034,.042,.030),exp(-max(dp,0.)*.35)),body=wc*(am+sunAt(W.y)*su*.18);vec3 bt=exp(-vec3(1.15,.66,.84)*max(dp,0.)*2.);body=mix(body,bed*ls,bt);
vec3 o=mix(body,rc,F);
// sun glitter
{vec3 H=normalize(uSunD+V);float nh=sat(dot(n,H)),rg=mix(.055,.11,calm)+.05*smoothstep(80.,1500.,D),al=rg*rg;vec3 gl=sunAt(W.y)*su*rv*min(ggx(nh,nv,uSunD.y,al)*PI,900.)*(.02+.98*pow(1.-sat(dot(H,V)),5.))*uSunD.y;${NIGHT ? 'gl/=1.+.55*gl;' : ''}o+=gl;}
// the film at the very edge: wet stones, and a thin line of foam that breathes
float edge=smoothstep(-.015,.05,dp);emi=mix(bed*.55*ls,o,edge);emi+=vec3(.16)*ls*smoothstep(.09,.02,abs(dp-.05-.03*sin(uT*.9+w.x*.7+w.y*.9)))*smoothstep(.55,.75,texture(tWv,w/1.3+uT*.03).x)*smoothstep(120.,30.,D);alb=vec3(0.);ao=0.;ro=1.;N=vec3(0.,1.,0.);G=-uSunD;
`
const LAKEL = `uniform sampler2D tWv,tPC,tPD;uniform sampler2DArray tNf;uniform mediump sampler2DArray tGA;uniform mat4 uPVr;uniform vec3 uPCp;uniform float uSSR,uLq;
// the land in the mirror, the same recipe as the land itself, without its small print
vec3 lakeLand(vec3 W,vec3 d,float t){vec2 w=W.xz,dx=vec2(t*.0016,0.),dy=vec2(0.,t*.0016);`+nrm(0)+`
 vec4 cn=canopyMap(w);float tg=sqrt(max(0.,1.-M.y*M.y))/M.y,q0=textureLod(tN3,vec3(w*.0061,.21),0.).g,q1=textureLod(tN3,vec3(w*.041+.3,.57),0.).r;float rk=smoothstep(1.22,1.62,tg+(q0-.45)*.8+(q1-.42)*.4+(.5-cn.a)*.25);
 float st=textureLod(tN3,vec3(W.x*.021,W.z*.021,W.y*.0045),0.).r,s2=textureLod(tN3,vec3(W.x*.0047,W.y*.0011,W.z*.0047),0.).r;vec3 g=vec3(.225,.207,.180)*(.34+1.12*st)*(.60+.85*s2)*.85,so=vec3(.050,.040,.024);
 vec3 al=mix(mix(so,cn.rgb*(.55+.9*q1),min(1.,cn.a*1.2)),g,rk);float aL=mix(.42,1.,smoothstep(.18,.50,cvL))*mix(.62,1.,smoothstep(.22,.50,cvS))*mix(.62,.85,rk);
 return al*(sunAt(W.y)*sunM(W)*lit*sat(dot(M,uSunD)*mix(.8,1.,rk)+.08*(1.-rk))*csh(W)+env(M,.83)*aL*.85);}
`
// height maps are unpacked in two workers
const unpack = (() => {
  let W = null, n = 0;
  const P = {};
  return kind => new Promise((ok,no) => {
    if (!W)
      W = [0,1].map(() => {
        const w = new Worker(new URL('./terrain_worker.js',import.meta.url),{type:'module'});
        w.onmessage = e => {
          const p = P[e.data.id];
          e.data.err ? p[1](new Error('terrain: '+e.data.err)) : p[0](e.data.o);
          if (!--n) {
            for (const w of W) w.terminate();
            W = null
          }
        };
        w.onerror = e => no(new Error('terrain worker '+e.message));
        return w
      });
    P[kind] = [ok,no];
    n++;
    const w = W[kind == 'near' ? 0 : 1];
    get(new URL('../assets/terrain/'+kind+'.pak',import.meta.url)).then(s => w.postMessage({id:kind,kind,url:s.buffer}, [s.buffer]), no)
  })
})()
const img = async(u,wr=T.RepeatWrapping,srgb=true) => {
  const g = async p => createImageBitmap(await(await fetch(new URL('../assets/'+p,import.meta.url))).blob(), {premultiplyAlpha:'none',colorSpaceConversion:'none'}),
    b = await g('lo/'+u).catch(() => g(u)), t = new T.Texture(b);
  t.flipY = false;
  t.premultiplyAlpha = false;
  t.wrapS = t.wrapT = wr;
  t.generateMipmaps = false;
  t.minFilter = T.LinearFilter;
  t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
  t.needsUpdate = true;
  return t
}
const dbg = new URLSearchParams(location.search).get('dbg'), DBG = dbg ? `alb=vec3(0.);ao=0.;G=-uSunD;emi=vec3(${dbg});` : ''   // ?dbg=rk shows a number of the shader as a colour
export async function build({R,P,C,K,mods}) {
  const root = new T.Group, LAKE = K.LAKE, LK = LAKE.toFixed(4), lk_ = s => s.replaceAll('LAKE', LK), t00 = performance.now(),
    FO_ = !/^0/.test(new URLSearchParams(location.search).get('wood') || '1')
  const tick = ticker(8),
    [ln,lm,lf,ld,cN,cF,cV,...SC] = await Promise.all([
      unpack('near'),unpack('mid'),unpack('far'),unpack('field'),img('terrain/canopy.webp'),
      img('terrain/canopy_far.webp'),img('forest/cover.webp').catch(() => null),
      ...Array.from({length:SCANS}, (_,i) => Promise.all([img(`terrain/g${i}_c.webp`),img(`terrain/g${i}_n.webp`, undefined, false)]).then(([c,n]) => ({c,n})))
    ])
  const HN = ln.L[0].data, HM = lm.L[0].data, HF = lf.L[0].data, WD = ld.dist
  // big maps travel to the graphics card in strips, a breath between them
  const gl = R.getContext(),
    dt = async(S,f,ty,x) => {
      const ar = Array.isArray(S[0]), LL = ar ? S : [S], L = LL[0], w = L[0].width, t = ar ? new T.DataArrayTexture(null,w,w,LL.length) : new T.DataTexture(L[0].data,w,w);
      t.format = f;
      t.type = ty;
      t.magFilter = T.LinearFilter;
      t.minFilter = L.length > 1 ? T.LinearMipmapNearestFilter : T.LinearFilter;
      if (L.length > 1) t.mipmaps = L;
      t.generateMipmaps = false;
      Object.assign(t, x);
      t.source.dataReady = false;
      t.needsUpdate = true;
      R.initTexture(t);
      const g = R.properties.get(t).__webglTexture, B = ar ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, F = f == T.RedFormat ? gl.RED : gl.RGBA,
        Y = ty == T.FloatType ? gl.FLOAT : gl.HALF_FLOAT, c = f == T.RedFormat ? 1 : 4
      for (let k = 0;k < LL.length;k++)
        for (let l = 0;l < L.length;l++) {
          const{data:d,width:n} = LL[k][l], h = Math.max(1, Math.min(n, Math.floor(3e6/(n*c*(ty == T.FloatType ? 4 : 2)))));
          for (let y = 0;y < n;y += h) {
            const m = Math.min(h, n-y);
            R.state.bindTexture(B, g);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
            if (ar) gl.texSubImage3D(B, l, 0, y, k, n, m, 1, F, Y, d, y*n*c); else gl.texSubImage2D(B, l, 0, y, n, m, F, Y, d, y*n*c);
            R.state.unbindTexture();
            if (n > 255) await tick()
          }
        }
      t.source.dataReady = true;
      return t
    }
  const MR = {wrapS:T.MirroredRepeatWrapping,wrapT:T.MirroredRepeatWrapping}
  const tH = await dt(ln.L, T.RedFormat, T.FloatType), tMF = await dt([lm.L,lf.L,ln.V], T.RedFormat, T.FloatType, MR)
  U.tFd.value = await dt(ld.L, T.RGBAFormat, T.HalfFloatType);
  U.uFB.value.set(NX, NZ, 1/4096, 1);
  await tick()
  // ---- the same surface on the processor
  const c0 = t => t*(-.5+t*(1-.5*t)), c1 = t => 1+t*t*(-2.5+1.5*t), c2 = t => t*(.5+t*(2-1.5*t)), c3 = t => t*t*(-.5+.5*t)
  const bil = (A,n,u,v) => {
    const i = u|0, j = v|0, f = u-i, g = v-j, o = j*n+i;
    return(A[o]*(1-f)+A[o+1]*f)*(1-g)+(A[o+n]*(1-f)+A[o+n+1]*f)*g
  }
  const mir = (u,n) => {
    const p = 2*n;
    u = ((u+.5)%p+p)%p;
    return clamp((u < n ? u : p-u)-.5, 0, n-1.001)
  }
  const farH = (x,z) => {
    const k = clamp(Math.min(x-MX, MX+12276-x, z-MZ, MZ+12276-z)/BM, 0, 1), n = k > 0 ? bil(HM, 1024, clamp((x-MX)/MD, 0, 1022.999), clamp((z-MZ)/MD, 0, 1022.999)) : 0;
    return k >= 1 ? n : n*k+bil(HF, FN, mir((x-FX)/FD, FN), mir((z-FZ)/FD, FN))*(1-k)
  }
  // 2 m map: height and slope from the same 16 samples as BASE
  let gx = 0, gz = 0;
  const nearH = (x,z) => {
    const u = clamp((x-NX)/ND, 1, NN-2.001), v = clamp((z-NZ)/ND, 1, NN-2.001), i = u|0, j = v|0, f = u-i, g = v-j, a = c0(f), b = c1(f), c = c2(f),
      d = c3(f), o = (j-1)*NN+i-1, p = o+NN, q = p+NN, r = q+NN, H = HN
    const x0 = H[p+2]-H[p], x1 = H[p+3]-H[p+1], y0 = H[q+2]-H[q], y1 = H[q+3]-H[q+1];
    gx = ((x0*(1-g)+y0*g)*(1-f)+(x1*(1-g)+y1*g)*f)*.25;
    const z0 = H[q+1]-H[o+1], z1 = H[q+2]-H[o+2], w0 = H[r+1]-H[p+1], w1 = H[r+2]-H[p+2];
    gz = ((z0*(1-g)+w0*g)*(1-f)+(z1*(1-g)+w1*g)*f)*.25
    return(H[o]*a+H[o+1]*b+H[o+2]*c+H[o+3]*d)*c0(g)+(H[p]*a+H[p+1]*b+H[p+2]*c+H[p+3]*d)*c1(g)+(H[q]*a+H[q+1]*b+H[q+2]*c+H[q+3]*d)*c2(g)+(H[r]*a+H[r+1]*b+H[r+2]*c+H[r+3]*d)*c3(g)
  }
  const edge = (x,z) => clamp(Math.min(x-NX, NX+4094-x, z-NZ, NZ+4094-z)/BL, 0, 1),
    wallD = (x,z) => x < NX+8 || z < NZ+8 || x > NX+4080 || z > NZ+4080 ? 9e3 : bil(WD, 512, (x-NX)/8-.5, (z-NZ)/8-.5)
  const GP = K.GAPS.map(g => {
      const o = K.at((g.a+g.b)/2, 0);
      return[o.x,o.z,Math.cos(o.h),Math.sin(o.h),(g.b-g.a)/2]
    }),
    relief = makeRelief(LAKE, GP), ro = [0,0],
    plain = (x,z) => {
      const k = edge(x, z);
      if (k <= 0) return farH(x, z);
      const n = nearH(x, z);
      return k >= 1 ? n : n*k+farH(x, z)*(1-k)
    }
  const height = (x,z) => {
      const k = edge(x, z);
      if (k <= 0) return farH(x, z);
      const n = nearH(x, z);
      if (k < 1) return n*k+farH(x, z)*(1-k);
      const D = wallD(x, z);
      return D > 329 ? n : n+relief(x, z, n, gx, gz, D, ro)[0]
    },
    rock = (x,z) => {
      if (edge(x, z) < 1) return 0;
      const D = wallD(x, z), n = nearH(x, z);
      return relief(x, z, n, gx, gz, Math.min(D, 300), ro)[1]
    }
  const normal = (x,z,o=V3(),e=1) => o.set(plain(x-e, z)-plain(x+e, z), 2*e, plain(x, z-e)-plain(x, z+e)).normalize()
  K.setTerrain(height)
  // height as the mesh shows it to an eye d metres away (far grids keep the crests and cut the gullies)
  const vtx = (i,j,k) => {
    const c = .25*2**k, x = NX+i*c, z = NZ+j*c, e = edge(x, z), L = ln.V[k-4];
    if (e <= 0 || !L) return farH(x, z);
    const n = L.data[clamp(j, 0, L.height-1)*L.width+clamp(i, 0, L.width-1)];
    return e >= 1 ? n : n*e+farH(x, z)*(1-e)
  }
  const drawn = (x,z,d) => {
    let k = 0;
    while (k < 10 && d > RL[k]) k++;
    if (k < 4) return height(x, z);
    const c = .25*2**k, u = (x-NX)/c, v = (z-NZ)/c, i = Math.floor(u), j = Math.floor(v), f = u-i, g = v-j;
    return(vtx(i, j, k)*(1-f)+vtx(i+1, j, k)*f)*(1-g)+(vtx(i, j+1, k)*(1-f)+vtx(i+1, j+1, k)*f)*g
  }
  // ---- canopy on the processor
  const px = (t) => {
      const b = t.image, c = new OffscreenCanvas(b.width,b.height), g = c.getContext('2d', {willReadFrequently:true});
      g.drawImage(b, 0, 0);
      return{d:g.getImageData(0, 0, b.width, b.height).data,n:b.width}
    },
    lin = v => {
      v /= 255;
      return v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4
    };
  let CP = null
  const canopy = (x,z,o={}) => {
    CP || (CP = px(cN));
    const i = clamp((x-NX)/4096*CP.n|0, 0, CP.n-1), j = clamp((z-NZ)/4096*CP.n|0, 0, CP.n-1), k = (j*CP.n+i)*4, d = CP.d;
    o.r = lin(d[k]);
    o.g = lin(d[k+1]);
    o.b = lin(d[k+2]);
    o.density = clamp((d[k+3]/255-.25)/.75, 0, 1);
    o.autumn = clamp((o.r-o.g*.8)*12, 0, 1);
    return o
  }
  // ---- baked on the graphics card at start: normals, far mountain shadow, crowns, waves
  const RT = (n,ty,fm,x={}) => {
    const t = new T.WebGLRenderTarget(n,n,{type:ty,format:fm,depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,...x});
    for (const q of t.textures) q.anisotropy = 8;
    return t
  }
  const RA = (n,l,ty,x={},cs=T.NoColorSpace) => {
    const t = new T.WebGLArrayRenderTarget(n,n,l,{type:ty,format:T.RGBAFormat,depthBuffer:false,generateMipmaps:false,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,...x});
    t.texture.anisotropy = 8;
    t.texture.colorSpace = cs;
    return t
  }
  const uH = {tH:val(tH),tMF:val(tMF)}, rNn = RT(NN, T.UnsignedInt2101010Type, T.RGBAFormat), rNf = RA(FN, 2, T.HalfFloatType, MR),
    REP = {wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping}
  // every bake shader is compiled by the driver in the background, then run, with a breath in between
  const jobs = [], bake = (m,f) => jobs.push([m,f]), pass = (m,t) => bake(m, () => P.pass(m, t)), layer = (m,t,l,f) => bake(m, () => {
    f?.();
    P.qmr(m, t, l)
  })
  pass(fmat(HGL+`float H(ivec2 i){return texelFetch(tH,clamp(i,ivec2(0),ivec2(2047)),0).r;}void main(){ivec2 i=ivec2(gl_FragCoord.xy);vec3 n=normalize(vec3(H(i-ivec2(1,0))-H(i+ivec2(1,0)),4.,H(i-ivec2(0,1))-H(i+ivec2(0,1))));float c=H(i),o=0.;for(int k=0;k<24;k++){float a=float(k)*2.3999,r=1.6*sqrt(float(k)+.6)*(1.+float(k)*.08);vec2 d=vec2(cos(a),sin(a))*r;o+=clamp((H(i+ivec2(round(d)))-c)/(r*2.)-.05,-1.,1.);}o0=vec4(n.xz*.5+.5,sat(.62-o/24.*1.3),1.);}`, uH), rNn)
  const nfM = fmat(HGL+`uniform vec4 uG;float h_(vec2 w){return hM(w,0.);}void main(){vec2 w=uG.xy+floor(gl_FragCoord.xy)*uG.z;vec2 e=vec2(uG.z,0.);float h=h_(w);vec3 n=normalize(vec3(h_(w-e.xy)-h_(w+e.xy),2.*uG.z,h_(w-e.yx)-h_(w+e.yx)));float m=-1e3,t=26.,ts=uSunD.y/length(uSunD.xz);vec2 d=normalize(uSunD.xz);for(int i=0;i<90;i++){m=max(m,hM(w+d*t,0.)-t*ts-14.*exp(-t/120.));t+=12.+t*.045;}
   float o=0.;for(int k=0;k<30;k++){float a=float(k)*2.3999,r=22.+15.*float(k);o+=clamp((hM(w+vec2(cos(a),sin(a))*r,0.)-h)/r-.03,-.8,1.1);}o0=vec4(n.xz,m,sat(.60-o/30.*1.25));}`, {...uH,uG:val(new T.Vector4)})
  layer(nfM, rNf, 0, () => {nfM.uniforms.uG.value.set(MX, MZ, MD, 0)});
  layer(nfM, rNf, 1, () => {
    nfM.uniforms.uG.value.set(FX, FZ, FD, 0);
    rNf.texture.generateMipmaps = true
  })
  // crowns: height field of a mixed wood, wrapping every TILE metres
  const R0 = () => new T.WebGLRenderTarget(1024,1024,{type:T.HalfFloatType,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false,...REP}),
    rc0 = [R0(),R0()], rc1 = RA(1024, 4, T.UnsignedByteType, REP)
  const crA = fmat(`uniform float uL;uniform int uN;float vn(vec2 p,float n){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(mod(i,n)),h21(mod(i+vec2(1,0),n)),f.x),mix(h21(mod(i+vec2(0,1),n)),h21(mod(i+vec2(1,1),n)),f.x),f.y);}
void main(){const float n=32.;vec2 p=vU*n,b=floor(p);float H=0.;vec4 I=vec4(.5,.5,0.,0.);for(int q=0;q<uN;q++){vec2 c=b+vec2(q%5-2,q/5-2),k=mod(c,n);vec2 r=h22(k+.7),s=h22(k+31.3);float co=step(.60,h21(k+5.1+floor(k/6.)*0.)*.55+vn(k*.25+.01,8.)*.62);float rad=mix(mix(.52,.98,s.x*s.x),mix(.36,.58,s.x),co);vec2 d=p-c-.5-(r-.5)*.9;float an=atan(d.y,d.x),l=length(d)/rad;
 float lo=vn(p*2.,n*2.)*.5+vn(p*5.,n*5.)*.5;l+=(lo-.5)*.85;if(l>1.)continue;float top=mix(4.5,8.5,s.y)*mix(1.,1.25,co);float h=co>.5?top*(1.-l*.72):top*(.42+.58*sqrt(max(0.,1.-l*l)));h+=(vn(p*9.,n*9.)-.5)*1.7+(vn(p*18.,n*18.)-.5)*1.0;if(h>H){H=h;I=vec4(r.x,s.x*.5+r.y*.5,co,h/11.);}}
 o0=uL>.5?I:vec4(H,0.,0.,1.);}`, {uN:val(25),uL:val(0)});
  // one image at a time: two at once make Direct3D compile the shader again. Loop lengths come as uniforms: not unrolled by the driver, so the first use does not stall the page
  for (const l of[0,1]) bake(crA, () => {
    crA.uniforms.uL.value = l;
    P.pass(crA, rc0[l])
  })
  const crM = fmat(`uniform sampler2D tA,tB;uniform float uL;uniform int uN,uM;float H(vec2 u){return textureLod(tA,fract(u),0.).r;}void main(){if(uL>.5){o0=textureLod(tB,vU,0.);return;}vec2 e=vec2(1./1024.,0.);float m=${TILE}./1024.,h=H(vU);vec3 n=normalize(vec3(H(vU-e.xy)-H(vU+e.xy),2.*m*1.1,H(vU-e.yx)-H(vU+e.yx)));vec2 d=normalize(uSunD.xz)/${TILE}.;float hz=0.,o=0.;for(int i=1;i<uN;i++){float t=.25*float(i)+.012*float(i*i);hz=max(hz,(H(vU+d*t)-h)/(t+.3));}for(int k=0;k<uM;k++){float a=float(k)*2.3999,r=.9*sqrt(float(k)+.6);o+=clamp((H(vU+vec2(cos(a),sin(a))*r/${TILE}.)-h)/r,-.2,1.2);}o0=vec4(n.xz*.5+.5,sat(hz/1.6),sat(1.-o/20.*1.15));}`, {tA:val(rc0[0].texture),tB:val(rc0[1].texture),uL:val(0),uN:val(40),uM:val(20)});
  layer(crM, rc1, 1, () => {crM.uniforms.uL.value = 1});
  layer(crM, rc1, 0, () => {
    crM.uniforms.uL.value = 0;
    rc1.texture.generateMipmaps = true
  })
  const rW = RT(512, T.UnsignedByteType, T.RGBAFormat, REP)
  pass(fmat(`void main(){vec2 g=vec2(0.);float t=0.;for(int i=0;i<46;i++){vec2 r=h22(vec2(float(i),3.7)),q=h22(vec2(float(i)*1.7,9.1));float k=2.+floor(r.x*r.x*26.),a=(r.y-.5)*3.4+.4;vec2 f=round(vec2(cos(a),sin(a))*k);if(f==vec2(0.))f=vec2(1.,0.);float l=length(f),A=pow(l,-1.15);float p=dot(f,vU)*6.2831853+q.x*6.283;float c=cos(p),s=sin(p);g+=f*A*(c-.35*sin(2.*p));t+=l*l*A*A;}g/=sqrt(t)*1.0;o0=vec4(sat(g*.5*.6+.5),0.,1.);}`), rW)
  // ---- the two windows of small relief. A: metres to add, rock, height. B: slope, sun (the light is fixed, so its shadows are walked once), openness, worn edges
  const rA = new T.WebGLRenderTarget(DN,DN,{type:T.FloatType,format:T.RGBAFormat,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false}),
    rD0 = RA(DN, 2, T.HalfFloatType), uDc = val(new T.Vector4(1e6,1e6,1e6,1e6)), uW = val(new T.Vector4)
  const dA = fmat(HGL+BASE+reliefGLSL(LAKE, GP)+`uniform vec4 uW;void main(){vec2 w=uW.xy+(gl_FragCoord.xy-.5-512.)*uW.z;float h;vec2 g;base(w,h,g);vec3 r=edgeK(w)<1.?vec3(0.):relief(w,h,g,field(w).w,uW.z);o0=vec4(r.xy,h+r.x,r.z);}`, {...uH,uW})
  const dB = c => fmat(`uniform sampler2D tA;uniform vec4 uW;uniform int uN;vec4 A(ivec2 i){return texelFetch(tA,clamp(i,ivec2(0),ivec2(1023)),0);}void main(){ivec2 i=ivec2(gl_FragCoord.xy);vec4 c=A(i);float s=uW.z;
`+(c ? `float o=0.,l=0.;for(int k=0;k<uN;k++){float a=float(k)*2.3999,r=(k<8?.32:.20)*float(k)+1.;vec2 d=vec2(cos(a),sin(a))*r;float h=A(i+ivec2(round(d))).x-c.x;o+=clamp(h/(length(round(d))*s+.05),-.1,1.4);if(k<8)l+=c.x-A(i+ivec2(round(d))).x;}o0=vec4(c.y,sat(1.-o/float(uN)*1.7),sat(.5+l/8./(.55*s+.10)*.5),c.w);}`
  :`vec2 g=vec2(A(i+ivec2(1,0)).x-A(i-ivec2(1,0)).x,A(i+ivec2(0,1)).x-A(i-ivec2(0,1)).x)/(2.*s);float ts=uSunD.y/length(uSunD.xz),v=1.,t=s*1.2,hh=c.z+.04;vec2 d=normalize(uSunD.xz)/s;for(int k=0;k<uN;k++){float q=A(i+ivec2(round(d*t))).z;v=min(v,(hh+t*ts-q)/(.05+t*.035)+.5);t+=s*.8+t*.13;}o0=vec4(c.x,g,sat(v));}`), {tA:val(rA.texture),uW,uN:val(c ? 18 : 26)}),
    dB0 = dB(0), dB1 = dB(1)
  bake(dA, () => {});
  bake(dB0, () => {});
  bake(dB1, () => {})
  const win = (l,x,z,h) => {
    const s = l ? W1/DN : W0/DN;
    uW.value.set(x, z, s, 0);
    if (h != 2) P.pass(dA, rA);
    if (h == 1) return;
    rD0.texture.generateMipmaps = true;
    P.qmr(dB0, rD0, l);
    P.qmr(dB1, rc1, 2+l);
    if (l) {
      uDc.value.z = x;
      uDc.value.w = z
    } else {
      uDc.value.x = x;
      uDc.value.y = z
    }
  }
  // the scans and the colour maps, copied into arrays (one texture unit each)
  const ga = RA(1024, SCANS, T.UnsignedByteType, REP, T.SRGBColorSpace), gb = RA(1024, SCANS, T.UnsignedByteType, REP),
    gc = RA(1024, 3, T.UnsignedByteType, MR, T.SRGBColorSpace),
    cp = fmat('uniform sampler2D tA;void main(){o0=texture(tA,vU);}', {tA:val(null)})
  bake(cp, () => {})
  {
    const sc = new T.Scene, g = new T.PlaneGeometry(2,2).deleteAttribute('normal');
    for (const m of new Set(jobs.map(j => j[0]))) sc.add(new T.Mesh(g,m));
    R.setRenderTarget(rNf);
    const w = R.compileAsync(sc, C);
    R.setRenderTarget(null);
    await w;
    for (const[,f]of jobs) {
      f();
      await tick()
    }
  }
  const CPY = [
      ...SC.flatMap((s,i) => [[s.c,ga,i,`terrain/g${i}_c`],[s.n,gb,i,`terrain/g${i}_n`]]),[cN,gc,0,'terrain/canopy'],
      [cF,gc,1],...(cV ? [[cV,gc,2,'forest/cover']] : [])
    ],
    last = new Map;
  CPY.forEach((c,i) => last.set(c[1], i))
  for (let i = 0;i < CPY.length;i++) {
    const[t,a,l,id] = CPY[i];
    await tick();
    if (id) later(id, a.texture, l);
    a.texture.generateMipmaps = last.get(a) == i;
    cp.uniforms.tA.value = t;
    P.qmr(cp, a, l);
    t.dispose()
  }
  R.setRenderTarget(null);
  for (const t of rc0) t.dispose()
  // ---- mesh
  const Q = 20, pos = [], ix = [];
  for (let j = 0;j <= Q;j++)
    for (let i = 0;i <= Q;i++) pos.push(i, 0, j);
  for (let j = 0;j < Q;j++)
    for (let i = 0;i < Q;i++) {
      const a = j*(Q+1)+i, b = a+Q+1;
      if ((i+j)&1) ix.push(a, b, a+1, a+1, b, b+1); else ix.push(a, b, b+1, a, b+1, a+1)
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(pos.map((v,i) => i%3 == 1 ? 1 : 0),3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));
  geo.setIndex(ix)
  const MAXI = 1400, LEV = 11, aI = new T.InstancedBufferAttribute(new Float32Array(MAXI*4),4);
  aI.setUsage(T.DynamicDrawUsage);
  geo.setAttribute('aI', aI)
  const RR = RL.slice(), uRL = val(Float32Array.from(RL)), uLq = val(0), uFo = val(0), hdU = {...uH,tD0:val(rD0.texture),uDc,uRL},
    uni = {...hdU,tNn:val(rNn.texture),tNf:val(rNf.texture),tCan:val(gc.texture),tCa:val(rc1.texture),tGA:val(ga.texture),tGB:val(gb.texture),uFo,uLq}
  const LANDD = HGL+DET+GLSL+ARR+CANA+AMB+reliefGLSL(LAKE, GP)+'uniform sampler2D tNn;uniform highp sampler2DArray tNf;uniform mediump sampler2DArray tCa;uniform float uFo;\n'
  const land = mat({
    vdecl:HGL+DET+'uniform vec3 uCamW;'+VERTH+LANDV,
    vert:`{p=land(vI.xy,position.xz,int(vI.w+.5));vU=p.xz;n=vec3(0.,1.,0.);}`,uni,decl:LANDD,frag:lk_(FRAG)+DBG
  })
  const IM = (g,m,n) => {
    const o = new T.InstancedMesh(g,m,n), id = new T.Matrix4;
    for (let i = 0;i < n;i++) o.setMatrixAt(i, id);
    o.frustumCulled = false;
    o.matrixAutoUpdate = false;
    o.count = 1;
    o.userData.noShadow = true;
    return o
  }
  const me = IM(geo, land, MAXI);
  me.name = 'terrain';
  root.add(me)
  // the water: one big sheet, cut out by the height map itself
  const uL = {uPVr:val(new T.Matrix4),uPCp:val(V3()),uSSR:val(0),tPC:val(null),tPD:val(null)}
  const wg = new T.PlaneGeometry(1,1,48,48).rotateX(-Math.PI/2);
  const wm = mat({
    vert:`p.xz*=vec2(11000.,14600.);`,
    uni:{...hdU,...uL,uLq,tCan:uni.tCan,tNf:uni.tNf,tGA:uni.tGA,tWv:val(rW.texture)},decl:lk_(HGL+DET+CANA+LAKEL),
    frag:lk_(LAKEF)
  });
  wm.polygonOffset = true;
  wm.polygonOffsetFactor = -1;
  wm.polygonOffsetUnits = -6
  // after the wall and the trees, which stand in front
  const lk = new T.Mesh(wg,wm);
  lk.position.set(-4500, LAKE, -7300);
  lk.updateMatrix();
  lk.matrixAutoUpdate = false;
  lk.frustumCulled = false;
  lk.userData.noShadow = true;
  lk.name = 'lake';
  root.add(lk);
  me.renderOrder = 20;
  lk.renderOrder = 21
  const st_ = await stones({root,K,height,rock,wallD,plain,uni,decl:HGL+GLSL+ARR+AMB+'float ek_=0.;\n',LAKE,LK,tick})
  // ---- which patches: quadtree from 256 m cells down, laid on the grid of the near map
  const BB = new Map,
    bb = (l,i,j) => {
      const k = l*67108864+(i+4096)*8192+(j+4096);
      let b = BB.get(k);
      if (b) return b;
      const s = Q*.5*(1<<l), x = NX+i*s, z = NZ+j*s;
      let a = 1e9, c = -1e9;
      const n = l < 4 ? 4 : l < 6 ? 8 : 12;
      for (let q = 0;q <= n;q++)
        for (let p = 0;p <= n;p++) {
          const h = plain(x+s*p/n, z+s*q/n);
          if (h < a) a = h;
          if (h > c) c = h
        }
      const m = Math.min(60, (c-a)*.12+s*.04)+3.2;
      b = [a-m,c+m];
      if (BB.size > 60000) BB.clear();
      BB.set(k, b);
      return b
    }
  const pl = Array.from({length:6}, () => new Float64Array(4)), pm = new T.Matrix4, arr = aI.array;
  let cnt = 0, cx, cy, cz
  const tmp = new Float32Array(MAXI*4), bk = new Uint8Array(MAXI), bn = new Uint16Array(65)     // nearest patches are drawn first: what a ridge hides is not shaded
  const vis = (x,z,s,a,b) => {
    for (let i = 0;i < 5;i++) {
      const p = pl[i];
      if (p[0]*(p[0] > 0 ? x+s : x)+p[1]*(p[1] > 0 ? b : a)+p[2]*(p[2] > 0 ? z+s : z)+p[3] < 0) return false
    }
    return true
  }
  const dist = (x,z,s) => {
    const a = Math.max(x-cx, 0, cx-x-s), b = Math.max(z-cz, 0, cz-z-s);
    return Math.sqrt(a*a+b*b)
  }
  const put = (l,i,j,q) => {
    const c = .25*(1<<l), h = Q*c, x = NX+i*2*h+(q&1)*h, z = NZ+j*2*h+(q>>1)*h;
    const b = l > 0 ? bb(l-1, i*2+(q&1), j*2+(q>>1)) : bb(0, i, j);
    if (!vis(x, z, h, b[0], b[1]) || cnt >= MAXI) return;
    const o = cnt*4, k = Math.min(63, Math.log2(1+dist(x, z, h)/8)*5|0);
    tmp[o] = x;
    tmp[o+1] = z;
    tmp[o+2] = c;
    tmp[o+3] = l;
    bk[cnt++] = k;
    bn[k]++
  }
  const sel = (l,i,j) => {
    const s = Q*.5*(1<<l), x = NX+i*s, z = NZ+j*s;
    if (l < LEV-1 && dist(x, z, s) > RR[l]) return false;
    const b = bb(l, i, j);
    if (!vis(x, z, s, b[0], b[1])) return true;
    for (let q = 0;q < 4;q++)
      if (l == 0 || !sel(l-1, i*2+(q&1), j*2+(q>>1))) put(l, i, j, q);
    return true
  }
  // on the ride: heights in one frame, what is made from them in the next
  let nw = 0, pd = null, lq = '';
  const wins = (x,z,all) => {
    if (pd) {
      win(...pd, 2);
      pd = null;
      nw++;
      if (!all) return
    }
    const a = Math.round(x/16)*16, b = Math.round(z/16)*16, c = Math.round(x/64)*64, d = Math.round(z/64)*64, u = uDc.value;
    if (a != u.x || b != u.y) {
      if (!all) {
        pd = [0,a,b];
        win(0, a, b, 1);
        return
      }
      win(0, a, b);
      nw++
    }
    if (c != u.z || d != u.w) {
      if (!all) {
        pd = [1,c,d];
        win(1, c, d, 1);
        return
      }
      win(1, c, d);
      nw++
    }
  }
  const JM = new T.Matrix4,
    update = (t,dt,st) => {
      if (st && st.q !== lq) {
        lq = st.q;
        uLq.value = lq == 'tiny' ? 2 : lq == 'low' ? 1 : 0;
        for (let i = 0;i < 10;i++) uRL.value[i] = RR[i] = RL[i]*(lq == 'tiny' ? .5 : lq == 'low' ? .6 : 1)
      }
      C.updateMatrixWorld();
      pm.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse);
      const e = pm.elements;
      for (let i = 0;i < 3;i++)
        for (let k = 0;k < 2;k++) {
          const p = pl[i*2+k], s = k ? -1 : 1;
          for (let q = 0;q < 4;q++) p[q] = e[q*4+3]+s*e[q*4+i]
        }
      cx = C.position.x;
      cz = C.position.z;
      cnt = 0;
      const far_ = Math.abs(cx-uDc.value.x) > 40 || Math.abs(cz-uDc.value.y) > 40;
      if (cx > NX+200 && cz > NZ+200 && cx < NX+3896 && cz < NZ+3896) wins(cx, cz, far_)
      const l = LEV-1, s = Q*.5*(1<<l), r = 1;
      const i0 = Math.round((cx-NX)/s-.5), j0 = Math.round((cz-NZ)/s-.5);
      for (let j = j0-r;j <= j0+r;j++)
        for (let i = i0-r;i <= i0+r;i++) sel(l, i, j);
      let q = 0;
      for (let k = 0;k < 64;k++) {
        const n = bn[k];
        bn[k] = q;
        q += n
      }
      for (let i = 0;i < cnt;i++) {
        const o = bn[bk[i]]++*4, f = i*4;
        arr[o] = tmp[f];
        arr[o+1] = tmp[f+1];
        arr[o+2] = tmp[f+2];
        arr[o+3] = tmp[f+3]
      }
      bn.fill(0);
      me.count = Math.max(1, cnt);
      aI.clearUpdateRanges();
      aI.addUpdateRange(0, cnt*4);
      aI.needsUpdate = true
      uFo.value = FO_ && cV && mods?.forest ? 1 : 0;
      uL.tPC.value = P.h0.textures[0];
      uL.tPD.value = P.geo.textures[1];
      uL.uSSR.value = P.fresh || !P.pvr || !P.cp ? 0 : 1;
      if (P.pvr) {
        uL.uPVr.value.copy(P.pvr);
        if (P.pj2)
          uL.uPVr.value.premultiply(JM.set(1, 0, 0, -P.pj2[0], 0, 1, 0, -P.pj2[1], 0, 0, 1, 0, 0, 0, 0, 1))
      }
      if (P.cp) uL.uPCp.value.copy(P.cp);
      st_.update(C, pl, uLq.value)
    }
  still(root);
  // ---- a made section brings its own ground: patch(land) gives a list of small jobs, one per picture; null puts the old ground back. Meant for the moment when the rider is inside a gallery
  const nrmP = jobs[0][0];
  let old = null;
  const copy = (A,n,b,B,w) => {
    for (let j = 0;j < b.h;j++) A.set(B.subarray(j*w, j*w+b.w), (b.j+j)*n+b.i)
  }, take = (A,n,b) => {
    const B = new Float32Array(b.w*b.h);
    for (let j = 0;j < b.h;j++) B.set(A.subarray((b.j+j)*n+b.i, (b.j+j)*n+b.i+b.w), j*b.w);
    return B
  }, send = (t,l,b,B,layer) => {
    const ar = layer !== undefined, K_ = ar ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
    R.state.bindTexture(K_, R.properties.get(t).__webglTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (ar) gl.texSubImage3D(K_, l, b.i, b.j, layer, b.w, b.h, 1, gl.RED, gl.FLOAT, B); else gl.texSubImage2D(K_, l, b.i, b.j, b.w, b.h, B instanceof Uint16Array ? gl.RGBA : gl.RED, B instanceof Uint16Array ? gl.HALF_FLOAT : gl.FLOAT, B);
    R.state.unbindTexture()
  }, at_ = (b,l) => ({i:b.i>>l,j:b.j>>l,w:b.w>>l,h:b.h>>l}), heights = (b,H) => {
    copy(HN, NN, b, H, b.w);
    send(tH, 0, b, H)
  }, thin = (b,V) => V.forEach((v,l) => {
    const q = at_(b, l+1), L = ln.V[l];
    copy(L.data, L.width, q, v, q.w);
    send(tMF, l, q, v, 2)
  }), F16 = ld.L[0].data, f32 = new Float32Array(1), i32 = new Int32Array(f32.buffer), hf = v => {
    f32[0] = v;
    const x = i32[0], e = (x>>>23&255)-112;
    return e <= 0 ? 0 : Math.min(0x7bff, (e<<10)+((x&0x7fffff)+0x1000>>13))
  }, dists = (b,W) => {
    const q = at_(b, 2), f = at_(b, 1);
    copy(WD, 512, q, W, q.w);
    const o = new Uint16Array(f.w*f.h*4);
    for (let y = 0, k = 0;y < f.h;y++)
      for (let x = 0;x < f.w;x++,k += 4) {
        const p = ((f.j+y)*1024+f.i+x)*4;
        o[k] = F16[p];
        o[k+1] = F16[p+1];
        o[k+2] = F16[p+2];
        o[k+3] = hf(bil(WD, 512, clamp((f.i+x+.5)/2-.5, 0, 510.99), clamp((f.j+y+.5)/2-.5, 0, 510.99)))
      }
    send(U.tFd.value, 0, f, o)
  }
  // what the worker has to know of a place before it builds there: always the ground that came with the game
  const base = b => {
    const H = take(HN, NN, b), W = take(WD, 512, at_(b, 2));
    if (old) {
      const o = old.box, lay = (A,l,B) => {
        const p = at_(b, l), q = at_(o, l);
        for (let j = Math.max(p.j, q.j);j < Math.min(p.j+p.h, q.j+q.h);j++)
          for (let i = Math.max(p.i, q.i);i < Math.min(p.i+p.w, q.i+q.w);i++) A[(j-p.j)*p.w+i-p.i] = B[(j-q.j)*q.w+i-q.i]
      };
      lay(H, 0, old.H);
      lay(W, 2, old.W)
    }
    return{H,W}
  }
  const patch = land => {
    const J = [], o = old;
    if (o) J.push(() => heights(o.box, o.H), () => {
      thin(o.box, o.V);
      dists(o.box, o.W)
    });
    if (land) J.push(() => {
      const b = land.box;
      old = {box:b,H:take(HN, NN, b),W:take(WD, 512, at_(b, 2)),V:land.V.map((v,l) => take(ln.V[l].data, ln.V[l].width, at_(b, l+1)))};
      heights(b, land.H)
    }, () => thin(land.box, land.V.map(v => v.data)), () => dists(land.box, land.W)); else J.push(() => {old = null});
    J.push(() => {
      BB.clear();
      P.pass(nrmP, rNn);
      pd = null;
      const u = uDc.value;
      u.set(1e6, 1e6, 1e6, 1e6)
    });
    return J
  }
  return{
    root,update,height,normal,plain,rock,wallD,drawn,canopy,base,patch,
    lake:{level:LAKE,isWater:(x,z) => plain(x, z) < LAKE,mesh:lk},GLSL:CANOPY,HD,hdU,win:rA,
    tex:{near:tH,maps:tMF,normal:rNn.texture,canopy:cN,canopyFar:cF},
    stats:() => ({patches:me.count,windows:nw,...st_.stats()})
  }
}
