// What the wall is made of. One atlas of scanned brick, paver and granite faces serves the single bricks near the camera and, laid out by the same numbers in the shader,
// the faces farther away: both show the very same bricks, so nothing jumps when one replaces the other. Colours are real albedos: brick about .20, granite .28, lime .33.
import {mat as plain,NIGHT,BOTH} from './core.js'
import {image,GLSL as TEX} from './tex.js'
// The Rajasthan fort: the same masonry cut from red and honey-coloured sandstone, with little moss and lime
const SAND = [
  ['vec3(.202,.186,.155)','vec3(.350,.182,.098)'],['vec3(.199,.184,.153)','vec3(.346,.180,.097)'],
  ['vec3(.214,.199,.169)','vec3(.345,.215,.130)'],['vec3(.210,.196,.167)','vec3(.340,.212,.128)'],
  ['vec3(.290,.264,.218)','vec3(.460,.290,.165)'],
  ['vec3(.305,.288,.248)','vec3(.400,.265,.165)'],['vec3(.205,.184,.148)','vec3(.265,.160,.095)'],
  ['vec3(.33,.31,.265)','vec3(.42,.28,.17)'],['vec3(.42,.40,.35)','vec3(.44,.30,.19)'],
  ['mo=ms*smoothstep','mo=.12*ms*smoothstep'],['vec3(.92,1.,1.11)','vec3(.96,.93,.90)'],['vec3(1.07,1.,.89)','vec3(1.07,1.06,1.02)']
]
const sand = s => SAND.reduce((a,[x,y]) => a.replaceAll(x, BOTH && x.startsWith('vec3') ? 'mix('+y+','+x+',step(.5,uMoon.r))' : y), s || '')
const mat = NIGHT ? o => plain({...o,frag:sand(o.frag),decl:sand(o.decl),vdecl:(BOTH?'uniform vec3 uMoon;\n':'')+sand(o.vdecl)}) : plain
const val = v => ({value:v})
export const CH = .105, BL = .39
// hs() is the same whole-number noise as in wall_gen.js
const COM = TEX+`uniform sampler2D tK,tKn,tG,tGn;
float hs(int a,int b,int c){uint h=uint(a)*374761393u^uint(b)*668265263u^uint(c)*2246822519u;h=(h^(h>>13))*1274126177u;h=(h^(h>>15))*2654435761u;return float(h^(h>>16))/4294967296.;}
vec4 cell(float k,float r){float i;if(k<.5){i=floor(r*55.99);return vec4(mod(i,4.)*.25,1.-(floor(i/4.)+1.)*.03125,.25,.03125);}if(k<1.5){i=floor(r*19.99);return vec4(mod(i,4.)*.25,.5625-(floor(i/4.)+1.)*.0625,.25,.0625);}i=floor(r*7.99);return vec4(mod(i,2.)*.5,.25-(floor(i/2.)+1.)*.0625,.5,.0625);}
vec3 rnd3(float s){return vec3(h11(s+.7),h11(s+17.3),h11(s+41.9));}
vec3 btone(float k,vec3 r){vec3 b=k<.5?vec3(.202,.186,.155):k<1.5?vec3(.214,.199,.169):vec3(.290,.264,.218);float o=fract(r.z*7.31),v=(k<1.5?.78+.44*r.x:.88+.24*r.x)*(k>1.5?1.:o<.08?.62:o>.95?1.26:1.);return b*v*mix(vec3(.92,1.,1.11),vec3(1.07,1.,.89),r.y);}
`
const FR = `float tn(vec3 p){return smoothstep(.22,.78,textureLod(tN3,p,0.).r);}
// weather on any old brick or stone: slow drift of tone, black crust, moss, dust
vec3 weather(vec3 c,vec3 W,float wr,float ms,float D,out float mo){float a=tn(W*.031),b=tn(W*vec3(.23,.11,.23)+.3),e=n2(vec2(W.x+W.z*.7,W.y*1.3-W.z)*5.3);c*=mix(vec3(.84,.88,.93),vec3(1.15,1.07,.97),a);
 float cr=smoothstep(.50,.92,wr*.60+b*.42+e*.16);c=mix(c,c*vec3(.44,.42,.39),cr*.72);mo=ms*smoothstep(.34,.74,b*.45+e*.35+a*.2);c=mix(c,vec3(.072,.086,.026)*(.6+.8*e),sat(mo*1.25)*.82);return c;}
`
export async function wallMats() {
  const[k,kn,g,gn] = await Promise.all([
    image('assets/wall/bricks_c.webp', true),image('assets/wall/bricks_n.webp', false),
    image('assets/wall/grit_c.webp', true),image('assets/wall/grit_n.webp', false)
  ]);
  for (const t of[k,kn]) t.anisotropy = 8
  const uni = {tK:val(k),tKn:val(kn),tG:val(g),tGn:val(gn),tDr:val(null)}, O = {}
  // ---------------------------------------------------------------- single bricks. iA centre, iQ turn, iB half sizes + seed, iD: x = kind (0 brick, 1 paver, 2 granite) + 64 sides visible + 128 rock, y = corner radius, z = taper of the top (granite: worn dip of the front edge), w = damage
  const VD = `in vec3 iA,aO;in vec4 iB,iQ,iD;in float iF;out vec3 vT;vec3 qr(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}\n`+COM.replace(/uniform sampler2D tK.*\n/, '').replace(/void hexT[\s\S]*?B=N\[0\].*\n/, '').replace(/^vec3 nx.*$/m, '').replace(/^float ht.*$/m, '')
  const VB = `{vec3 hs2=iB.xyz*2.;float sd=floor(iB.w*4095.+.5),fl=floor(iD.x*255.+.5),kd=mod(fl,4.);bool sv=mod(floor(fl/64.),2.)>.5,rk=fl>127.5;float rr=min(iD.y*.1,min(hs2.x,min(hs2.y,hs2.z))*.95),dm=iD.w,tp=kd>1.5?0.:iD.z;
 vec3 co=position*(hs2-rr);p=co+aO*rr;vec3 r3=rnd3(sd);float eg=1.-max(abs(aO.x),max(abs(aO.y),abs(aO.z)));
 vec2 u0=iF<.5?p.xz/hs2.xz:iF<1.5?p.yz/hs2.yz:p.xy/hs2.xy,ff=iF<.5?hs2.xz:iF<1.5?hs2.yz:hs2.xy;
 float tk=(p.y/hs2.y)*.5+.5;p.z*=1.-tp*tk;if(tp>0.){n.y+=tp*hs2.z*.5/hs2.y*abs(n.z);n=normalize(n);}
 if(rk){float a=n3(position*1.1+aO*.5+sd*3.1),b=n3(position*2.6+aO+sd*1.7);vec3 d=p;p*=.62+.62*a;p-=d*.35*b;n=normalize(n+(vec3(n3(p*21.+sd),n3(p*21.+sd+9.),n3(p*21.+sd+19.))-.5)*1.1);}
 else{float c1=n3(co*vec3(17.,11.,17.)+sd*.713),c2=n3(co*47.+sd*.291);p-=aO*eg*(smoothstep(.45,.85,c1)*(.006+dm*(kd>.5&&kd<1.5?.026:.05))+c2*.004+rr*.6*c1)*step(.001,rr);p-=n*step(position.y,1.5)*(c2-.5)*.0020;
  if(kd>1.5&&iD.z>0.){float q=position.x*.5+r3.x-.5,z=smoothstep(.35,-1.,position.z),w=iD.z*.045*z*z*(1.-.75*q*q*4./(1.+q*q*4.))*(.45+.9*c1);if(position.y>0.)p.y-=w;n=normalize(n-vec3(0.,0.,iD.z*.40*z)*step(.5,n.y));}
  if(dm>.5){vec3 sg=sign(r3-.5);vec3 m=normalize(vec3(sg.x*(.35+r3.y),.25+.5*r3.x,sg.z*(.35+r3.z)));float k=dot(p,m)-dot(sg*vec3(1.,0.,1.)*hs2+vec3(0.,hs2.y,0.),m)+(dm-.42)*.17;k+=(c1-.5)*.03;if(k>0.){p-=m*k;n=normalize(mix(n,m,.75));}}}
 vec4 w=cell(kd,h11(sd+5.1));vec2 M=kd<.5?vec2(.385,.095):kd<1.5?vec2(.385,.19):vec2(.8,.2);if(iF>1.5&&tp>0.)ff.y=length(vec2(hs2.y,hs2.z*tp*.5));bool sw=ff.y>ff.x*1.02;vec2 e=sw?ff.yx:ff;if(sw)u0=u0.yx;
 // a face about as big as the scanned one takes all of it, with its worn rim; a smaller one takes a corner of it, a bigger one stretches it a little
 vec2 q=e/M;float st=max(1.,max(q.x,q.y));q/=st;vec2 sz=vec2(q.x>.74?1.:q.x,q.y>.74?1.:q.y),r=h22(vec2(sd*.13+iF*3.7,floor(h11(sd+5.1)*56.))),mi=step(.5,fract(r*7.31))*2.-1.;
 vU=w.xy+w.zw*(.012+.976*((1.-sz)*step(.5,r)+sz*(u0*mi*.5+.5)));if(!sv&&iF>.5)vC.z*=.70;p=qr(normalize(iQ),p)+iA;n=qr(normalize(iQ),n);vI=vec4(r3,kd+(rk?4.:0.));vT=btone(rk?(r3.y<.3?0.:2.):kd,r3)*(rk?.72:1.);}
`
  O.laid = mat({
    color:true,uni,vdecl:VD,vert:VB,decl:COM+FR+'in vec3 vT;',
    frag:`vec3 W=vP+uCamW;float D=length(vP),wr=vC.x,ms=vC.y,oc=vC.z;bool rk=vI.w>3.5;float kd=mod(vI.w+.01,4.);vec4 n=texture(tKn,vU);float h=ht(n),mo;vec3 c=texture(tK,vU).rgb*3.333;
 c=mix(vec3(1.),c,mix(1.,.55,smoothstep(20.,60.,D)))*vT;bool up=kd>.5&&G.y>.6;c=weather(c,W,up?wr*.55:wr,ms,D,mo);ro=clamp(n.b+.04+.10*(vI.y-.5),.35,1.);float e=n2(W.xz*23.),nk=kd<.5?.55+.40*vI.x*vI.x:1.05;
 if(up&&!rk){float pol=smoothstep(.55,.05,wr)*smoothstep(.42,.68,h);c*=1.-.17*pol;ro-=pol*(.20+.14*vI.z);nk=1.05-.3*pol;                                                                    // the lane polished by five hundred years of feet
  float so=smoothstep(.62,.40,h+(e-.5)*.22)*.55+smoothstep(.60,.95,wr+.30*(n2(W.xz*2.1)-.4)+.25*(e-.5)+.35*(.55-h));c=mix(c,vec3(.185,.148,.104)*(.72+.5*e),sat(so)*.72);ro=mix(ro,.93,sat(so)*.7);}   // blown earth lies in the hollows and along the rims
 else{float lm=smoothstep(.66,.80,n2(vec2(dot(W.xz,vec2(.8,.6))*2.1,W.y*3.3)+vI.xy*3.))*(1.-ms);c=mix(c,vec3(.33,.31,.265)*(.75+.5*h),lm*.38);}
 alb=c*mix(.40,1.,oc);ao=oc*mix(.62,1.,smoothstep(.25,.58,h));N=tnorm(N,vP,vU*vec2(1.,2.),nx(n,nk*mix(1.,.30,smoothstep(7.,42.,D))));`
  })
  // ---------------------------------------------------------------- the same bricks drawn on a flat face: vU = metres along the wall, height in the world. aT > .5 = right side of the wall
  const WORK = `struct Bw{vec3 c;vec4 n;float j;vec2 g;float lost;};
Bw work(vec2 q,float mortar){Bw o;vec2 S=vec2(${BL},${CH}),fw=max(abs(dFdx(q)),abs(dFdy(q)))+1e-5;int K=int(floor(q.y/S.y));float off=float(K&1)*.5*S.x+(hs(K,9,3)-.5)*.05,x=(q.x-off)/S.x;int I=int(floor(x));vec2 f=vec2(fract(x),fract(q.y/S.y));
 float sd=floor(hs(I,K,5)*4095.+.5),wn=h11(sd+5.1);vec3 r3=rnd3(sd);float fy=smoothstep(.35,1.3,fw.y/S.y),far=max(smoothstep(.35,1.3,fw.x/S.x),fy);o.c=mix(btone(0.,r3),vec3(.199,.184,.153)*(1.+.42*(1.-fy)*(hs(K,3,7)-.5)),far);
 vec2 r=h22(vec2(sd*.13,floor(wn*56.))),mi=step(.5,fract(r*7.31))*2.-1.;vec4 w=cell(0.,wn);vec2 t=w.xy+w.zw*(.012+.976*((f*2.-1.)*mi*.5+.5)),k=w.zw*mi/S;vec2 dx=dFdx(q)*k,dy=dFdy(q)*k;o.n=vec4(.5,.5,.8,.72);
 if(far<.99){o.c*=mix(textureGrad(tK,t,dx,dy).rgb*3.333,vec3(1.),far);o.n=mix(textureGrad(tKn,t,dx,dy),o.n,far);o.n.xy=(o.n.xy-.5)*mi+.5;}
 vec2 m=min(f,1.-f)*S,a=max(vec2(.0016),fw*.7),j=smoothstep(vec2(.0052)-a,vec2(.0052)+a,m+(ht(o.n)-.6)*.007);j=mix(j,vec2(.972,.90),smoothstep(vec2(.5),vec2(1.6),fw/S.y));o.j=j.x*j.y;o.g=m;
 o.lost=smoothstep(.60,.72,n2(q*vec2(1.7,2.3)+7.)*.7+n2(q*9.1)*.3);vec3 lime=mix(vec3(.305,.288,.248),vec3(.205,.184,.148),n2(q*vec2(.8,1.9)))*(.84+.32*n2(q*61.));o.c=mix(mix(lime,vec3(.075,.062,.046),o.lost*.8)*mortar,o.c,o.j);return o;}
`
  O.face = mat({
    color:true,uni,vdecl:'in float aT;out float vT;',vert:'vT=aT;',
    decl:COM+FR+WORK+'uniform sampler2D tDr;in float vT;',
    frag:`vec3 W=vP+uCamW;float D=length(vP),wr=vC.x,ms=vC.y,oc=vC.z,mo;Bw b=work(vU,1.);float ff=smoothstep(22.,80.,D);b.c*=1.+ff*(.42*(n2(vU*vec2(.42,1.9)+3.)-.5)+.16*(h11(floor(vU.y/.42)+7.)-.5)*(1.-smoothstep(.5,1.6,fwidth(vU.y)/.42)));b.c*=mix(1.,.72+.28*b.j,ff);vec3 c=weather(b.c,W,wr,ms,D,mo);float lr=0.;
 if(D<700.&&G.y<.4){float si=step(.5,vT),cx=floor(vU.x/9.);vec4 d=texelFetch(tDr,ivec2(int(clamp(cx,0.,255.)),int(si)),0);                                     // lime and dirt washed down from the drains and from open joints
  if(d.a>0.){float x=vU.x-d.x,y=d.y-vU.y,L=d.z;if(y>0.&&y<L&&abs(x)<.9){float wd=.055+.10*sqrt(y)+.04*n2(vec2(y*2.1,cx)),st=n2(vec2(x*31.+cx*7.,y*.55))*.55+n2(vec2(x*88.,y*1.7+cx))*.45,ed=smoothstep(wd*1.25,wd*.35,abs(x+.06*(n2(vec2(y*1.3,cx+3.))-.5)));lr=ed*smoothstep(.30,.62,st+.35*exp(-y*2.))*smoothstep(L,L*.35,y)*smoothstep(0.,.05,y);}}
  float s2=smoothstep(.70,.86,n2(vec2(vU.x*2.3+si*50.,floor(vU.y*.31))))*smoothstep(.45,.75,n2(vec2(vU.x*27.,vU.y*.7)));lr=max(lr*.85,s2*.28*smoothstep(.2,.9,fract(vU.y*.31)))*(1.-.45*ff);c=mix(c,c*vec3(.52,.49,.45),lr*(.50-.34*ff)*(1.-b.j*.2));c=mix(c,vec3(.42,.40,.35)*(.8+.3*n2(vU*vec2(60.,4.))),smoothstep(.45,.95,lr)*(.62-.40*ff));}
 alb=c*mix(.42,1.,oc);float nf=smoothstep(60.,10.,D);ro=mix(.94,clamp(b.n.b+.05,.55,1.),b.j);ao=oc*mix(mix(.62,.55,ff),1.,b.j)*mix(.72,1.,smoothstep(.25,.58,ht(b.n)));N=tnorm(N,vP,vU,nx(b.n,.95*nf));nf*=smoothstep(.06,.34,abs(dot(G,vP))/D);if(D<45.&&nf>0.)N=bump(N,vP,(b.j*(.006+.010*b.lost)+ht(b.n)*.002)*nf);`
  })
  // ---------------------------------------------------------------- inside the galleries (wall_gallery.js): the same bricks by the light of a row of lamps. vU.x = metres from the middle, vU.y = metres round the vault; aT > .5: the floor, vU.y across
  O.vault = mat({
    color:true,uni,vdecl:'in float aT;out float vT;',vert:'vT=aT;',decl:COM+FR+WORK+'in float vT;',
    frag:`float D=length(vP),mo,fl=step(.5,vT);vec2 q=fl>.5?vec2(vU.y+9.,vU.x*.52+40.):vU;Bw b=work(q,1.);vec3 P=vec3(vU.x,0.,0.),M;if(fl>.5){P.yz=vec2(0.,vU.y);M=vec3(0.,1.,0.);}else if(vU.y<2.2){P.yz=vec2(vU.y,-1.5);M=vec3(0.,0.,1.);}
 else if(vU.y<6.9124){float a=(vU.y-2.2)/1.5;P.yz=vec2(2.2+sin(a)*1.5,-cos(a)*1.5);M=vec3(0.,-sin(a),cos(a));}else{P.yz=vec2(9.1124-vU.y,1.5);M=vec3(0.,0.,-1.);}
 float so=n2(vU*vec2(.35,.5)+3.);vec3 c=b.c*mix(1.,.72,smoothstep(.45,.8,so));if(fl>.5)c=mix(c*.9,vec3(.185,.148,.104),.45*n2(vU*3.1));else c*=mix(vec3(1.),vec3(.45,.42,.40),smoothstep(3.1,4.5,vU.y)*smoothstep(6.,4.6,vU.y)*.7);   // soot over the lamps
 float l=0.,k0=floor(P.x/5.8+.5);for(int i=-1;i<=1;i++){float k=k0+float(i);if(abs(k)>4.)continue;vec3 d=vec3(k*5.8,3.16,0.)-P;float r2=dot(d,d);l+=max(0.,dot(M,d)/sqrt(r2)*.8+.2)/(r2+.18)*(1.+.06*sin(uT*7.+k*9.)*sin(uT*11.3+k*5.));}
 alb=c*.16;emi=c*vec3(7.6,3.7,1.25)*l*mix(.55,1.,b.j);ro=.95;ao=.3;`
  })
  O.lamp = mat({color:true,uni,vdecl:'in float aT;out float vT;',vert:'vT=aT;',decl:COM+'in float vT;',frag:`alb=vec3(.20,.12,.05)*(1.-vT);ro=.5;emi=vT*vec3(16.,7.4,2.2)*(.9+.1*sin(uT*8.+vP.x));`})
  // ---------------------------------------------------------------- granite courses of the foot
  O.foot = mat({
    color:true,uni,vdecl:'in float aT;out float vT;',vert:'vT=aT;',decl:COM+FR+'in float vT;',
    frag:`vec3 W=vP+uCamW;float D=length(vP),wr=vC.x,ms=vC.y,oc=vC.z,mo;vec2 S=vec2(.92,.42),q=vU,fw=max(abs(dFdx(q)),abs(dFdy(q)))+1e-5;int K=int(floor(q.y/S.y+.001));float x=q.x/S.x+hs(K,4,1);int I=int(floor(x));vec2 f=vec2(fract(x),fract(q.y/S.y));
 float sd=floor(hs(I,K,8)*4095.+.5);vec3 r3=rnd3(sd);vec4 w=cell(2.,h11(sd+5.1));vec2 k=w.zw/S,m=min(f,1.-f)*S,a=max(vec2(.003),fw*.7),j=smoothstep(vec2(.008)-a,vec2(.008)+a,m);j=mix(j,vec2(.98,.96),smoothstep(vec2(.4),vec2(1.4),fw/S.y));float jj=j.x*j.y;vec4 n=textureGrad(tKn,w.xy+w.zw*(.01+.98*f),dFdx(q)*k,dFdy(q)*k);
 vec3 c=textureGrad(tK,w.xy+w.zw*(.01+.98*f),dFdx(q)*k,dFdy(q)*k).rgb*3.333*btone(2.,r3);c=weather(c,W,wr,ms,D,mo);c=mix(mix(vec3(.22,.20,.165),vec3(.07,.06,.045),n2(q*3.)),c,jj);alb=c*mix(.42,1.,oc);ro=clamp(n.b+.06,.5,1.);ao=oc*mix(.7,1.,jj);N=tnorm(N,vP,vU,nx(n,.9*smoothstep(60.,10.,D)));`
  })
  // ---------------------------------------------------------------- the walkway from afar: only the tone of its rows
  O.deck = mat({
    color:true,uni,decl:COM+FR,
    frag:`vec3 W=vP+uCamW;float D=length(vP),wr=vC.x,ms=vC.y,oc=vC.z,mo;vec2 S=vec2(.385,.196),fw=max(abs(dFdx(vU)),abs(dFdy(vU)))+1e-5;int K=int(floor(vU.y/S.y));float x=vU.x/S.x+float(K&1)*.5+hs(K,1,1)*.16;vec3 r3=rnd3(floor(hs(int(floor(x)),K,6)*4095.));float far=max(smoothstep(.4,1.4,fw.x/S.x),smoothstep(.4,1.4,fw.y/S.y));
 vec3 c=mix(btone(1.,r3),vec3(.210,.196,.167),far)*.86;c=weather(c,W,wr*.55,ms,D,mo);float pol=smoothstep(.55,.05,wr);c*=1.-.12*pol;c=mix(c,vec3(.185,.148,.104),smoothstep(.60,.95,wr+.30*(n2(W.xz*2.1)-.4))*.72);alb=c*mix(.40,1.,oc);ro=.84-pol*.18;ao=oc;`
  })
  // ---------------------------------------------------------------- mortar (0) to bare earth (1) between and under the bricks. aT = type * .498 + .502 on the right side
  O.joint = mat({
    color:true,uni,vdecl:'in float aT;out float vT;',vert:'vT=aT;',decl:COM+FR+'in float vT;',
    frag:`vec3 W=vP+uCamW;float D=length(vP),ty=sat((vT-step(.5,vT)*.50196)*2.008);vec3 gn=G;bool up=abs(gn.y)>.5;vec2 q=ty>.15?(up?W.xz:vec2(dot(W.xz,normalize(vec2(-gn.z,gn.x)+1e-5)),W.y)):vU;vec3 A;vec4 B;hexT(tG,tGn,q*.62,A,B);float a=n2(q*1.3),b=n2(q*5.7),h=ht(B),fi=n2(q*71.);
 float gA=dot(A,vec3(.33));vec3 earth=mix(mix(A,vec3(gA)*vec3(1.12,1.,.86),.55)*2.4,vec3(.190,.155,.112)*(.65+6.*gA),.40+.35*a);earth=mix(earth,vec3(.070,.085,.026)*(.6+.9*b),vC.y*smoothstep(.35,.7,a*.5+b*.5)*.85);
 float lo=smoothstep(.60,.72,n2(q*vec2(1.7,2.3)+7.)*.7+n2(q*9.1)*.3);vec3 lime=mix(vec3(.305,.288,.248),vec3(.205,.184,.148),n2(q*vec2(.8,1.9)))*(.80+.30*fi+.5*gA);lime=mix(lime,vec3(.075,.062,.046),lo*.8*step(ty,.15));lime=mix(lime,vec3(.075,.085,.03),vC.y*.5);
 float ih=0.;if(ty<.15&&abs(gn.y)<.4&&D<70.){                                                    // where the facing has fallen the mortar keeps the print of every brick: beds stand proud, a broken half still sticks here and there
  float w=.004*(n2(vU*31.)-.5),fw=length(fwidth(vU))+1e-4,v=vU.y/.105,r=floor(v),bd=abs(fract(v+.5)-.5)*.105+w,x=vU.x/.39+.5*mod(r,2.)+.24*h11(r+3.),hd=abs(fract(x+.5)-.5)*.39+w;vec2 id=vec2(floor(x),r);float br=smoothstep(.25,.45,n2(vU*vec2(9.,14.)+4.)),e0=.0065,e1=.0125+fw;
  float bed=max(smoothstep(e1,e0,bd),smoothstep(e1,e0,hd))*mix(.35,1.,br),k=h21(id+17.),st=step(.80,k)*smoothstep(.0,.05,min(bd,hd)-.006)*smoothstep(.42,.50,n2(vU*vec2(8.,17.)+k*40.)+.25*(k-.9)),f=smoothstep(70.,30.,D);
  vec3 pr=lime*mix(.50,.74,h21(id+5.))*mix(vec3(1.),vec3(.93,.99,1.04),h21(id+9.));lime=mix(lime,mix(pr,lime*1.04,bed),f);lime=mix(lime,btone(0.,rnd3(floor(k*4095.)))*(.75+.5*fi),st*f);ih=(bed*.0075+st*(.011+.006*n2(vU*60.)))*smoothstep(34.,12.,D);}
 vec3 pj=mix(vec3(.215,.192,.150),vec3(.118,.098,.070),smoothstep(.35,.7,a*.6+b*.4))*(.62+.35*fi+1.9*gA);pj=mix(pj,vec3(.066,.080,.024)*(.6+.9*b),vC.y*smoothstep(.3,.6,a*.5+b*.5)*.9);                                    // joints of the paving: old lime, trodden grit, dust
 alb=(ty<.15?lime:mix(pj,earth,smoothstep(.55,.95,ty)))*mix(.42,1.,vC.z);ro=.93;ao=vC.z*mix(.6,1.,h);N=tnorm(N,vP,q*.62,nx(B,mix(.35,1.1,ty)*smoothstep(40.,6.,D)+.05));if(D<34.)N=bump(N,vP,ih+(fi*.0012-lo*.004*step(ty,.15))*smoothstep(9.,3.,D));`
  })
  // ---------------------------------------------------------------- the inside of the wall where it is torn: vU = across, -depth. Lime and rubble, below it rammed earth in layers
  O.core = mat({
    color:true,uni,vdecl:'in float aT;out float vT;',vert:'vT=aT;',
    decl:COM+FR+`in float vT;
// one layer of stones: x = height of the stone over the mortar, yzw = id
vec4 stones(vec2 q,float s,float pr){vec2 u=q/s,i=floor(u),f=u-i;float a=9.,b=9.;vec2 id=vec2(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=h22(i+g+3.7)*.86+.07;vec2 d=g+c-f;float an=h21(i+g+9.1)*3.1,l=length(mat2(cos(an),sin(an),-sin(an),cos(an))*d*vec2(1.,1.5));if(l<a){b=a;a=l;id=i+g;}else b=min(b,l);}float e=(b-a),on=step(h21(id+1.7),pr);return vec4(smoothstep(.04,.42,e)*on,h22(id+5.),h21(id+11.));}
`,
    frag:`vec3 W=vP+uCamW;float D=length(vP),oc=vC.z,ms=vC.y,d=-vU.y;vec2 q=vU+vec2(n2(vU*7.)-.5,n2(vU*7.+9.)-.5)*.05;vec3 A;vec4 B;hexT(tG,tGn,vU*.62,A,B);float gA=dot(A,vec3(.33)),n0=n2(vU*2.3),n1=n2(vU*13.),fi=n2(vU*67.),ea=smoothstep(2.3,3.3,d+n0*1.1);
 vec4 s1=stones(q,.27,mix(.86,.30,ea)),s2=stones(q+4.,.115,mix(.80,.30,ea));vec3 r1=vec3(s1.yzw),r2=vec3(s2.yzw);vec3 c1=btone(r1.z<.30?0.:2.,r1)*mix(.60,.95,r1.x)*(r1.z<.30?vec3(1.12,.95,.80):vec3(1.)),c2=btone(r2.z<.45?0.:2.,r2)*mix(.6,1.,r2.x);
 vec3 lime=mix(vec3(.30,.268,.205),vec3(.185,.155,.112),n0)*(.62+.3*fi+1.8*gA),er=mix(vec3(.205,.158,.102),vec3(.150,.112,.074),n0)*(.60+.25*fi+2.4*gA);float ly=d/.125+.35*n2(vec2(vU.x*1.1,floor(d/.125))),lf=abs(fract(ly)-.5)*2.,band=smoothstep(.80,.98,lf);er*=1.-.30*band*smoothstep(.35,.65,n2(vec2(vU.x*.9,d*3.)));er=mix(er,vec3(.30,.26,.19),(1.-ea*.0)*.35*smoothstep(.55,.8,h11(floor(ly))));
 vec3 c=mix(lime,er,ea);float k2=smoothstep(.12,.3,s2.x)*.9,k1=smoothstep(.10,.25,s1.x);c=mix(c,c2*(.8+.4*n1),k2);c=mix(c,c1*(.78+.4*n1),k1);float hh=max(s1.x*.055*k1,s2.x*.028*k2)+n1*.012+fi*.0022-band*.010*ea;c*=mix(.42,1.,smoothstep(-.01,.03,hh));c=mix(c,vec3(.07,.085,.026),ms*smoothstep(.4,.7,n0)*.7);
 float mo;c=weather(c,W,.35,0.,D,mo);alb=c*mix(.32,1.,oc);ro=.94;ao=oc*mix(.5,1.,smoothstep(-.005,.035,hh));N=tnorm(N,vP,vU*.62,nx(B,.7*smoothstep(40.,6.,D)));N=bump(N,vP,hh*smoothstep(70.,14.,D));`
  })
  // ---------------------------------------------------------------- weathered timber: vU.x along the grain (m), vU.y across, vC.x silver-grey weathering, aT = number of the board (0..1), > .995 = end grain; vC.z near 0 = iron nail
  O.wood = mat({
    color:true,uni,vdecl:'in float aT;out float vT;',vert:'vT=aT;',
    decl:COM+'in float vT;float oct(float v,float f){return mix(.5,v,smoothstep(.75,.25,f));}',
    frag:`float wr=vC.x,oc=vC.z,D=length(vP),na=step(oc,.02),fy=fwidth(vU.y),fx=fwidth(vU.x);vec3 r=rnd3(floor(vT*250.)*3.+1.);
 if(vT>.995){float ra=length(vU-floor(vU/8.)*8.-4.);float ri=n2(vec2(ra*230.,3.)),sp=smoothstep(.70,.78,n2(vec2(atan(vU.y,vU.x)*9.,1.)));alb=mix(vec3(.17,.145,.115),vec3(.31,.285,.24),ri)*(1.-.7*sp)*mix(.35,1.,oc);ro=.92;ao=oc;N=bump(N,vP,(ri*.0012-sp*.004)*smoothstep(8.,2.,D));}
 else{vec2 u=vU+vec2(r.x*37.,r.y*11.),k0=vec2(u.x*1.5,u.y*7.),ki=floor(k0),kf=fract(k0)-.5-.5*(vec2(h21(ki+3.1),h21(ki+8.7))-.5);float kr=length(kf*vec2(.65,.143)*vec2(1.,1.5))*(h21(ki)<.18?1.:9.),kn=smoothstep(.017,.009,kr);
  float y=u.y+.013*exp(-kr*26.)*sign(kf.y)+.006*n2(vec2(u.x*1.3,u.y*9.)),x=u.x;float g=oct(n2(vec2(x*1.1,y*52.)),fy*52.),g2=n2(vec2(x*.6+3.,y*13.)),g3=oct(n2(vec2(x*2.6,y*170.)),fy*170.),g4=oct(n2(vec2(x*7.,y*520.)),fy*520.);
  float cl=n2(vec2(x*.55+r.z*9.,y*21.)),ch=n2(vec2(x*5.,y*70.)),cr=smoothstep(.72,.735+fy*14.,cl+(ch-.5)*.05)*smoothstep(.50,.70,n2(vec2(x*.8+5.,y*3.)))*smoothstep(.04,.008,fy);
  float q=smoothstep(.22,.78,g*.42+g3*.36+g4*.22);vec3 fresh=mix(vec3(.170,.112,.064),vec3(.385,.278,.172),q),old=mix(vec3(.120,.110,.096),vec3(.335,.312,.276),q);float we=clamp(wr*.9+(g2-.5)*.7+(r.x-.5)*.5,0.,1.);vec3 c=mix(fresh,old,we);c*=.86*(.66+.62*r.y)*(.84+.32*n2(u*vec2(.9,4.)));c*=mix(vec3(1.),mix(vec3(1.08,.98,.86),vec3(.94,1.,1.05),r.z),.8);
  c=mix(c,vec3(.075,.050,.030),kn*.75+smoothstep(.030,.016,kr)*.25);c=mix(c,vec3(.026,.020,.015),cr*.92);c=mix(c,vec3(.10,.115,.040)*(.7+.6*g),vC.y*smoothstep(.45,.75,g2*.6+cl*.4)*.7);
  alb=mix(c*mix(.38,1.,oc),vec3(.085,.043,.024),na);ro=mix(.80+.14*g3,.6,na);ao=mix(oc*(1.-cr*.6),1.,na);N=bump(N,vP,((g-.5)*.0011+g2*.0012+(g3-.5)*.0007+(g4-.5)*.0002-cr*.005-kn*.001)*(1.-na)*smoothstep(30.,8.,D));}`
  })
  O.rope = mat({
    color:true,
    frag:`float D=length(vP),a=vU.x*3.14159/.030+vU.y*3.14159/.013,fw=fwidth(a),tw=mix(abs(sin(a)),.64,smoothstep(.8,2.,fw)),f=mix(n2(vec2(vU.x*160.,a*1.3)),.5,smoothstep(.8,2.,fw));alb=mix(vec3(.10,.075,.045),mix(vec3(.33,.265,.17),vec3(.25,.225,.19),n2(vU*9.)),smoothstep(.0,.5,tw))*(.75+.5*f)*mix(.4,1.,vC.z);ro=.95;ao=vC.z*mix(.5,1.,tw);N=bump(N,vP,(tw*.0035+f*.0007)*smoothstep(9.,2.,D));`
  })
  // strips of red cloth tied to the poles: vU.x = 0 at the pole .. 1 free end, vC.x phase
  O.cloth = mat({
    color:true,side:2,
    vert:`{float a=uv.x,ph=aC.x*6.283,w=5.6*a-uT*(6.+uWind.z)+ph;vec3 wd=normalize(vec3(uWind.x,0.,uWind.y)),sd=vec3(-wd.z,0.,wd.x);p+=(sd*(.12*sin(w)+.06*sin(w*2.1+1.3))+vec3(0.,-.10*a*(.8+.5*sin(uT*1.1+ph))+.05*sin(w*.8),0.))*a;n=normalize(sd+wd*(.55*cos(w)));}`,
    vdecl:'uniform vec4 uWind;',decl:'',
    frag:`float a=n2(vU*vec2(4.,3.)),b=n2(vU*vec2(90.,400.)),fr=n2(vec2(vU.y*60.,2.))*.12;if(vU.x>.94-fr)discard;vec3 c=mix(vec3(.33,.024,.015),vec3(.42,.075,.045),a*.5+.25*vU.x)*(.8+.35*b);alb=c;tr=c*vec3(1.1,.7,.45)*.45;ro=.85;ao=1.;`
  })
  return O
}
