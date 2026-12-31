// materials that masonry.js does not have: cylindrical clay tiles, painted timber (atlas), carved stone, bronze, gilding, embers, bark, leaves and grass, cloth, lantern paper
import * as T from 'three'
import {mat} from './core.js'
import {load,image,GLSL} from './tex.js'
const val = v => ({value:v})
// The brick, granite, paving, lime and rubble are drawn with the same atlas and the same whole-number noise as the wall (wall_mat.js), so tower and wall are one building; every real brick of the near model is the brick the shader draws in the far one.
const HASH = `float hs(int a,int b,int c){uint h=uint(a)*374761393u^uint(b)*668265263u^uint(c)*2246822519u;h=(h^(h>>13))*1274126177u;h=(h^(h>>15))*2654435761u;return float(h^(h>>16))/4294967296.;}
vec4 cell(float k,float r){float i;if(k<.5){i=floor(r*55.99);return vec4(mod(i,4.)*.25,1.-(floor(i/4.)+1.)*.03125,.25,.03125);}if(k<1.5){i=floor(r*19.99);return vec4(mod(i,4.)*.25,.5625-(floor(i/4.)+1.)*.0625,.25,.0625);}i=floor(r*7.99);return vec4(mod(i,2.)*.5,.25-(floor(i/2.)+1.)*.0625,.5,.0625);}
vec3 rnd3(float s){return vec3(h11(s+.7),h11(s+17.3),h11(s+41.9));}
vec3 btone(float k,vec3 r){vec3 b=k<.5?vec3(.202,.186,.155):k<1.5?vec3(.214,.199,.169):vec3(.290,.264,.218);float o=fract(r.z*7.31),v=(k<1.5?.78+.44*r.x:.88+.24*r.x)*(k>1.5?1.:o<.08?.62:o>.95?1.26:1.);return b*v*mix(vec3(.92,1.,1.11),vec3(1.07,1.,.89),r.y);}
`
// the baked light: vC.z sky, vL.x sun after its first bounce, vL.y lanterns and fires (square roots). lod() dissolves the near and the far model into each other
const BAKE = `in vec4 vL;uniform vec4 uNr;uniform float uGl;
void lod(){float a=vL.w>.5&&uNr.y<.5?1.:0.,D=length(vP);if(uNr.x>.5||uNr.y>.5)return;if(D<uNr.z-uNr.w||D>uNr.z+uNr.w){if((D>uNr.z)==(a<.5))discard;return;}float t=uNr.z+uNr.w*(ign(gl_FragCoord.xy)*2.-1.);if((D>t)==(a<.5))discard;}
float sky0(vec3 G){return sat(vC.z*vC.z/(G.y>0.?mix(.5,1.,G.y):mix(.5,.25,-G.y)));}
float occ(vec3 G){return sat(sky0(G)*1.5+vL.x*vL.x*2.4+vL.y*vL.y*2.);}
vec3 baked(vec3 a,vec3 G,inout float ao){float sk=vC.z*vC.z,o=sky0(G),i=1.-smoothstep(.06,.5,o),dt=ao;vec3 W=vP+uCamW,am=env(vec3(0.,1.,0.),1.)*.5+env(normalize(vec3(-uSunD.x,.25,-uSunD.z)),1.)*.5;float fl=1.+.05*sin(uT*7.3+W.x*.3)*sin(uT*4.1+W.z*.3);ao=o*dt*(1.-i);
 float deep=1.-smoothstep(.03,.35,o),ey=1.+3.*deep,sn=vL.x*vL.x*.6,la=vL.y*vL.y*4.;sk=mix(sk,pow(sk+.0024,.70),deep);sn=mix(sn,pow(sn+.0001,.86),deep);la/=1.+.55*la;return a*dt*(am*sk*i*ey+sunAt(W.y)*vec3(1.06,.97,.82)*sn*(.4+.6*ey)+vec3(1.,.46,.165)*LAMP*uGl*la*fl);}
`
const WEAR = `float tn(vec3 p){return smoothstep(.22,.78,textureLod(tN3,p,0.).r);}
vec3 weather(vec3 c,vec3 W,float wr,float ms,out float mo){float a=tn(W*.031),b=tn(W*vec3(.23,.11,.23)+.3),e=n2(vec2(W.x+W.z*.7,W.y*1.3-W.z)*5.3);c*=mix(vec3(.84,.88,.93),vec3(1.15,1.07,.97),a);
 float cr=smoothstep(.50,.92,wr*.60+b*.42+e*.16);c=mix(c,c*vec3(.44,.42,.39),cr*.72);mo=ms*smoothstep(.34,.74,b*.45+e*.35+a*.2);c=mix(c,vec3(.072,.086,.026)*(.6+.8*e),sat(mo*1.25)*.82);return c;}
uniform sampler2D tK,tKn,tG,tGn,tSt;uniform vec4 uFa[32];uniform float uFy[32];
// water marks of the facade number floor(u.x/64): pale lime, dark algae, drift of tone
vec3 marks(vec2 u){int f=int(floor(u.x/64.));if(f<1)return vec3(0.,0.,.5);vec4 r=uFa[f];return texture(tSt,r.xy+vec2(u.x-64.*float(f),u.y-uFy[f])*r.zw).rgb;}
struct Bw{vec3 c;vec4 n;float j;float lost;float er;float far;};
// bricks (kd 0: courses .105, stretchers .39) or paving (kd 1: rows .196, bricks .385) laid on a plane, q in metres
Bw lay(vec2 q,float kd){Bw o;bool pv=kd>.5;vec2 S=pv?vec2(.385,.196):vec2(.39,.105),fw=max(abs(dFdx(q)),abs(dFdy(q)))+1e-5;int K=int(floor(q.y/S.y+(pv?0.:.0005)));float x=pv?q.x/S.x+float(K&1)*.5+hs(K,1,1)*.16:(q.x-(float(K&1)*.5*S.x+(hs(K,9,3)-.5)*.05))/S.x;int I=int(floor(x));vec2 f=vec2(fract(x),fract(q.y/S.y));
 float sd=floor(hs(I,K,pv?6:5)*4095.+.5),wn=h11(sd+5.1);vec3 r3=rnd3(sd);float far=max(smoothstep(.35,1.3,fw.x/S.x),smoothstep(.35,1.3,fw.y/S.y));o.far=far;o.c=mix(btone(kd,r3),pv?vec3(.210,.196,.167):vec3(.199,.184,.153),far);
 vec2 r=h22(vec2(sd*.13,floor(wn*56.))),mi=step(.5,fract(r*7.31))*2.-1.;vec4 w=cell(kd,wn);vec2 t=w.xy+w.zw*(.012+.976*((f*2.-1.)*mi*.5+.5)),k=w.zw*mi/S;vec2 dx=dFdx(q)*k,dy=dFdy(q)*k;o.n=vec4(.5,.5,.8,.72);
 if(far<.99){o.c*=mix(textureGrad(tK,t,dx,dy).rgb*3.333,vec3(1.),far);o.n=mix(textureGrad(tKn,t,dx,dy),o.n,far);o.n.xy=(o.n.xy-.5)*mi+.5;}
 vec2 m=min(f,1.-f)*S,a=max(vec2(.0016),fw*.7),j=smoothstep(vec2(.0052)-a,vec2(.0052)+a,m+(ht(o.n)-.6)*.007);j=mix(j,vec2(.972,.90),smoothstep(vec2(.5),vec2(1.6),fw/S.y));o.j=j.x*j.y;
 float e0=hs(I,K,11);o.er=pv?0.:(e0<.035?1.:e0<.08?.5:0.)*(1.-far)*smoothstep(.004,.020,min(m.x,m.y)+.010*n2(q*47.));                                                    // one brick in fifteen is weathered or gone
 o.lost=smoothstep(.60,.72,n2(q*vec2(1.7,2.3)+7.)*.7+n2(q*9.1)*.3);vec3 lime=pv?mix(vec3(.170,.148,.112),vec3(.098,.080,.056),n2(q*2.1))*(.75+.5*n2(q*61.)):mix(mix(vec3(.305,.288,.248),vec3(.205,.184,.148),n2(q*vec2(.8,1.9)))*(.84+.32*n2(q*61.)),vec3(.105,.092,.072),o.lost*.7);
 o.c*=mix(1.,.62+.42*n2(q*31.),o.er);o.c=mix(lime,o.c,o.j);return o;}
vec4 stones(vec2 q,float s,float pr){vec2 u=q/s,i=floor(u),f=u-i;float a=9.,b=9.;vec2 id=vec2(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=h22(i+g+3.7)*.86+.07;vec2 d=g+c-f;float an=h21(i+g+9.1)*3.1,l=length(mat2(cos(an),sin(an),-sin(an),cos(an))*d*vec2(1.,1.5));if(l<a){b=a;a=l;id=i+g;}else b=min(b,l);}float e=(b-a),on=step(h21(id+1.7),pr);return vec4(smoothstep(.04,.42,e)*on,h22(id+5.),h21(id+8.));}
`
export async function materials(ctx,M,J) {
  const[pl,bk,art,k_,kn,gr,gn,st] = await Promise.all([
    load('worn_mossy_plasterwall'),load('bark_brown_02'),image('assets/towers/art.webp'),
    image('assets/wall/bricks_c.webp', true),image('assets/wall/bricks_n.webp', false),
    image('assets/wall/grit_c.webp', true),image('assets/wall/grit_n.webp', false),
    image('assets/towers/stain.webp', false)
  ]);
  art.anisotropy = 8
  const uNr = val(new T.Vector4(0,0,115,8)), uGl = val(1), fa = [], fy = [];
  for (let i = 0;i < 32;i++) {
    const f = J.fa?.[i];
    fa.push(...(f ? f.slice(0, 4) : [0,0,0,0]));
    fy.push(f ? f[4] : 0)
  }
  // these walls carry their lantern light in the bake, so the two live lights of the frame are switched off for them (they light the rider, the wall and the plants)
  const off = {uNr,uGl,uFlP:val([new T.Vector4,new T.Vector4])},
    ST = {tK:val(k_),tKn:val(kn),tG:val(gr),tGn:val(gn),tSt:val(st),uFa:val(new Float32Array(fa)),uFy:val(new Float32Array(fy)),...off}
  const H = GLSL+`uniform sampler2D tA,tB,tAr;
vec2 flatUV(vec3 w,vec3 g){vec3 a=abs(g);return a.y>a.x&&a.y>a.z?w.xz:a.x>a.z?w.zy:w.xy;}`,
    uni = {tA:val(pl.c),tB:val(pl.n),tAr:val(art)}, S = `vec3 W=vP+uCamW;float D=length(vP),oc=vC.z;\n`
  const FU = `vec2 flatUV(vec3 w,vec3 g){vec3 a=abs(g);return a.y>max(a.x,a.z)*.9?w.xz:a.x>a.z?w.zy:w.xy;}`, X = {uNr}
  // one maker for everything that stands still: baked light, no live lights, dissolve between the models
  const fix = (o,all={}) => {
    const f = o.frag.replace('oc=vC.z', 'oc=occ(G)').replace(/ao=oc\*/g, 'ao=').replace(/ao=oc;/g, 'ao=1.;');
    return mat({
      color:true,...o,uni:{...(o.uni || {}),...off,...all},decl:HASH+(o.decl || '')+BAKE.replace('LAMP', '5.2'),
      vdecl:'in vec4 aL;out vec4 vL;'+(o.vdecl || ''),vert:'vL=aL;'+(o.vert || ''),
      frag:'lod();'+f+'\nemi+=baked(alb*(1.-.5*met),G,ao);'
    })
  }
  const ston = o => fix({...o,decl:GLSL+WEAR+(o.decl || '')}, ST), A0 = `vec3 W=vP+uCamW;float D=length(vP),wr=vC.x,ms=vC.y,oc=vC.z,mo;`
  // ---- brickwork drawn on a flat face: vU = metres along (64 * facade number added), height
  X.brick = ston({
    frag:A0+`Bw b=lay(vU,0.);vec3 s=marks(vU);float ff=smoothstep(22.,80.,D);b.c*=1.+ff*(.42*(n2(vU*vec2(.42,1.9)+3.)-.5)+.16*(h11(floor(vU.y/.42)+7.)-.5)*(1.-smoothstep(.5,1.6,fwidth(vU.y)/.42)));vec3 c=weather(b.c,W,wr,ms,mo);
 c*=mix(.84,1.16,s.b);float al=s.g*(.75+.5*n2(vU*vec2(23.,5.)));c=mix(c,c*vec3(.47,.47,.40),sat(al)*.72);c=mix(c,vec3(.33,.315,.27)*(.8+.4*n2(vU*vec2(60.,9.))),sat(s.r*1.3)*(.34-.12*b.j)*(1.-b.er));
 alb=c*mix(.50,1.,oc);float nf=smoothstep(60.,10.,D);ro=mix(.94,clamp(b.n.b+.05,.55,1.),b.j);ao=mix(mix(.62,.9,smoothstep(20.,90.,D)),1.,b.j)*mix(.72,1.,smoothstep(.25,.58,ht(b.n)))*(1.-.45*b.er);N=tnorm(N,vP,vU,nx(b.n,.46*nf));nf*=smoothstep(.06,.34,abs(dot(G,vP))/D);if(D<45.&&nf>0.)N=bump(N,vP,(b.j*(.0045+.007*b.lost)+ht(b.n)*.0014-b.er*(.006+.004*n2(vU*13.)))*nf);`
  })
  // ---- granite courses of the foot
  X.base = ston({
    frag:A0+`vec2 S=vec2(.92,.42),q=vU,fw=max(abs(dFdx(q)),abs(dFdy(q)))+1e-5;int K=int(floor(q.y/S.y+.001));float x=q.x/S.x+hs(K,4,1);int I=int(floor(x));vec2 f=vec2(fract(x),fract(q.y/S.y));vec3 s=marks(vU);
 float sd=floor(hs(I,K,8)*4095.+.5);vec3 r3=rnd3(sd);vec4 w=cell(2.,h11(sd+5.1));vec2 k=w.zw/S,m=min(f,1.-f)*S,a=max(vec2(.003),fw*.7),j=smoothstep(vec2(.008)-a,vec2(.008)+a,m);j=mix(j,vec2(.98,.96),smoothstep(vec2(.4),vec2(1.4),fw/S.y));float jj=j.x*j.y;vec4 n=textureGrad(tKn,w.xy+w.zw*(.01+.98*f),dFdx(q)*k,dFdy(q)*k);
 vec3 c=textureGrad(tK,w.xy+w.zw*(.01+.98*f),dFdx(q)*k,dFdy(q)*k).rgb*3.333*btone(2.,r3);c=weather(c,W,wr,ms,mo);c=mix(mix(vec3(.22,.20,.165),vec3(.07,.06,.045),n2(q*3.)),c,jj);c=mix(c,c*vec3(.47,.47,.40),sat(s.g)*.7);c=mix(c,vec3(.36,.345,.30),s.r*.22);alb=c*mix(.50,1.,oc);ro=clamp(n.b+.06,.5,1.);ao=mix(.7,1.,jj);N=tnorm(N,vP,vU,nx(n,.9*smoothstep(60.,10.,D)));if(D<30.)N=bump(N,vP,jj*.010*smoothstep(30.,10.,D));`
  })
  // ---- paving: vU = across the walkway, along it
  X.pave = ston({
    frag:A0+`Bw b=lay(vU,1.);float h=ht(b.n),e=n2(W.xz*23.);vec3 c=weather(b.c,W,wr*.55,ms,mo);float pol=smoothstep(.55,.05,wr)*smoothstep(.42,.68,h);c*=1.-.17*pol;float so=smoothstep(.62,.40,h+(e-.5)*.22)*.55*(1.-b.far)+smoothstep(.60,.95,wr+.30*(n2(W.xz*2.1)-.4)+.25*(e-.5)+.35*(.55-h));c=mix(c,vec3(.185,.148,.104)*(.72+.5*e),sat(so)*.72);
 alb=c*mix(.50,1.,oc);ro=mix(clamp(b.n.b+.04-pol*.24,.35,1.),.93,sat(so)*.7);ao=mix(.6,1.,b.j)*mix(.62,1.,smoothstep(.25,.58,h));float nf=smoothstep(42.,7.,D);N=tnorm(N,vP,vU,nx(b.n,mix(.3,1.05,nf)));if(D<30.)N=bump(N,vP,b.j*.007*nf);`
  })
  // ---- mortar (vL.z 0) to trodden grit (1) between and under real bricks
  X.lime = ston({
    frag:A0+`float ty=vL.z;vec2 q=abs(G.y)>.5?W.xz:vec2(dot(W.xz,normalize(vec2(-G.z,G.x)+1e-5)),W.y);vec3 A;vec4 B;hexT(tG,tGn,q*.62,A,B);float a=n2(q*1.3),b=n2(q*5.7),h=ht(B),fi=n2(q*71.),gA=dot(A,vec3(.33));float lo=smoothstep(.60,.72,n2(q*vec2(1.7,2.3)+7.)*.7+n2(q*9.1)*.3);
 vec3 lime=mix(vec3(.305,.288,.248),vec3(.205,.184,.148),n2(q*vec2(.8,1.9)))*(.80+.30*fi+.5*gA);lime=mix(lime,vec3(.075,.062,.046),lo*.8);lime=mix(lime,vec3(.075,.085,.03),ms*.4);vec3 pj=mix(vec3(.215,.192,.150),vec3(.118,.098,.070),smoothstep(.35,.7,a*.6+b*.4))*(.62+.35*fi+1.9*gA);pj=mix(pj,vec3(.066,.080,.024)*(.6+.9*b),ms*smoothstep(.3,.6,a*.5+b*.5)*.9);
 alb=mix(lime,pj,step(.5,ty))*mix(.50,1.,oc);ro=.93;ao=mix(.6,1.,h);N=tnorm(N,vP,q*.62,nx(B,mix(.35,1.1,ty)*smoothstep(40.,6.,D)+.05));if(D<9.)N=bump(N,vP,(fi*.0012-lo*.004*(1.-ty))*smoothstep(9.,3.,D));`
  })
  // ---- the core of a broken wall: stones and brickbats in lime, earth where it lies flat (vC.y)
  X.rubble = ston({
    decl:FU,
    frag:A0+`vec2 tu=flatUV(W+vec3(n2(W.xz*3.)-.5,0.,n2(W.zy*3.)-.5)*.10,G);vec2 q=tu+vec2(n2(tu*7.)-.5,n2(tu*7.+9.)-.5)*.05;vec3 A;vec4 B;hexT(tG,tGn,tu*.62,A,B);float gA=dot(A,vec3(.33)),n0=n2(tu*2.3),n1=n2(tu*13.),fi=n2(tu*67.),ea=smoothstep(.30,.62,ms+(n0-.5)*.35);
 vec4 s1=stones(q,.23,mix(.88,.26,ea)),s2=stones(q+4.,.105,mix(.82,.34,ea));vec3 r1=vec3(s1.yzw),r2=vec3(s2.yzw);vec3 c1=btone(r1.z<.45?0.:2.,r1)*mix(.62,.95,r1.x),c2=btone(r2.z<.6?0.:2.,r2)*mix(.6,1.,r2.x);
 vec3 lime=mix(vec3(.27,.245,.195),vec3(.165,.140,.105),n0)*(.62+.3*fi+1.8*gA),er=mix(vec3(.165,.132,.090),vec3(.110,.088,.058),n0)*(.60+.25*fi+2.4*gA);er=mix(er,vec3(.085,.092,.036)*(.7+.6*fi),smoothstep(.45,.75,n2(tu*1.1+5.))*.6);
 vec3 c=mix(lime,er,ea);float k2=smoothstep(.12,.3,s2.x)*.9,k1=smoothstep(.10,.25,s1.x);c=mix(c,c2*(.8+.4*n1),k2);c=mix(c,c1*(.78+.4*n1),k1);float hh=max(s1.x*.048*k1,s2.x*.026*k2)+n1*.012+fi*.0022;c*=mix(.42,1.,smoothstep(-.01,.03,hh));c=weather(c,W,.35,0.,mo);alb=c*mix(.45,1.,oc);ro=.94;ao=mix(.5,1.,smoothstep(-.005,.035,hh));N=tnorm(N,vP,tu*.62,nx(B,.7*smoothstep(40.,6.,D)));N=bump(N,vP,hh*smoothstep(70.,14.,D));`
  })
  X.dark = fix({frag:`alb=vec3(.012,.011,.010);ro=1.;ao=.3;`})
  // ---- single bricks: uv = seed + kind of stone and the place on the face (packed by towers.js), aL.zw = size of the face
  X.brk = mat({
    color:true,uni:{...ST},vdecl:HASH+'in vec4 aL;out vec4 vL;out vec3 vT;',
    vert:`{float sd=floor(uv.x),kd=floor(uv.y);vec2 u0=(uv-vec2(sd,kd)-.5)/.45,ff=aL.zw*aL.zw*2.;vec3 r3=rnd3(sd);vec4 w=cell(kd,h11(sd+5.1));vec2 M=kd<.5?vec2(.385,.095):kd<1.5?vec2(.385,.19):vec2(.8,.2);bool sw=ff.y>ff.x*1.02;vec2 e=sw?ff.yx:ff;if(sw)u0=u0.yx;
 vec2 q=e/M;float st=max(1.,max(q.x,q.y));q/=st;vec2 sz=vec2(q.x>.74?1.:q.x,q.y>.74?1.:q.y),r=h22(vec2(sd*.13,floor(h11(sd+5.1)*56.))),mi=step(.5,fract(r*7.31))*2.-1.;vU=w.xy+w.zw*(.012+.976*((1.-sz)*step(.5,r)+sz*(u0*mi*.5+.5)));vI=vec4(r3,kd);vT=btone(kd,r3);vL=vec4(aL.xy,0.,0.);}`,
    decl:GLSL+HASH+BAKE.replace('LAMP', '5.2')+WEAR+'in vec3 vT;',
    frag:'lod();'+A0.replace('oc=vC.z', 'oc=occ(G)')+`float kd=vI.w;vec4 n=texture(tKn,vU);float h=ht(n);vec3 c=texture(tK,vU).rgb*3.333;c=mix(vec3(1.),c,mix(1.,.55,smoothstep(20.,60.,D)))*vT;bool up=kd>.5&&G.y>.6;c=weather(c,W,up?wr*.55:wr,ms,mo);ro=clamp(n.b+.04+.10*(vI.y-.5),.35,1.);float e=n2(W.xz*23.),nk=kd<.5?.32+.26*vI.x*vI.x:kd<1.5?1.05:.75;
 if(up){float pol=smoothstep(.55,.05,wr)*smoothstep(.42,.68,h);c*=1.-.17*pol;ro-=pol*(.20+.14*vI.z);nk=1.05-.3*pol;float so=smoothstep(.62,.40,h+(e-.5)*.22)*.55+smoothstep(.60,.95,wr+.30*(n2(W.xz*2.1)-.4)+.25*(e-.5)+.35*(.55-h));c=mix(c,vec3(.185,.148,.104)*(.72+.5*e),sat(so)*.72);ro=mix(ro,.93,sat(so)*.7);}
 else{float lm=smoothstep(.66,.80,n2(vec2(dot(W.xz,vec2(.8,.6))*2.1,W.y*3.3)+vI.xy*3.))*(1.-ms);c=mix(c,vec3(.33,.31,.265)*(.75+.5*h),lm*.38);}
 alb=c*mix(.50,1.,oc);ao=mix(.62,1.,smoothstep(.25,.58,h));N=tnorm(N,vP,vU*vec2(1.,2.),nx(n,nk*mix(1.,.30,smoothstep(7.,42.,D))));emi+=baked(alb,G,ao);`
  })
  // ---- timber, bare and lacquered (vU.x along the grain)
  const W0 = `float g=n2(vec2(vU.x*1.6,vU.y*46.)),g2=n2(vec2(vU.x*.7+3.,vU.y*13.)),kn=smoothstep(.86,.97,n2(vU*vec2(2.1,5.)));float cr=smoothstep(.62,.80,n2(vec2(vU.x*.9,vU.y*31.+7.)))*smoothstep(.35,.7,g2);float hh=g*.0012+g2*.0015-cr*.004,wr=vC.x;`
  X.wood = fix({
    frag:S+W0+`vec3 c=mix(vec3(.17,.125,.080),vec3(.33,.275,.205),g*.6+g2*.4);c=mix(c,vec3(.27,.26,.24)*(.7+.5*g),.45*(1.-wr*.6));c=mix(c,vec3(.05,.035,.022),max(cr*.85,kn*.6));alb=c*mix(.5,1.,oc);ro=.78+.15*g;ao=1.-cr*.5;N=bump(N,vP,hh*smoothstep(26.,6.,D));`
  })
  X.red = fix({
    frag:S+W0+`float pe=smoothstep(.56,.66,n2(vU*vec2(3.,9.))*.55+g2*.25+wr*.32);vec3 w=mix(vec3(.17,.125,.08),vec3(.30,.25,.19),g);vec3 r=vec3(.34,.030,.018)*(.75+.45*n2(vU*2.));alb=mix(r,w,pe)*(1.-cr*.7)*mix(.5,1.,oc);ro=mix(.42+.2*g2,.85,pe);ao=1.;N=bump(N,vP,(hh+(1.-pe)*.0011)*smoothstep(26.,6.,D));`
  })
  // ---- grey clay tiles. vU.x = metres up the slope; vU.y: 0.. round cover tiles, 100.. channels, 200.. ridges and ornaments, 350.. light model (the shader draws the rows)
  X.tile = fix({
    decl:H,uni,
    frag:S+`float k=floor(vU.y),f=fract(vU.y),px=fwidth(vU.x),h=0.,id,j=0.,dk=0.,ch=0.;vec4 sn=texture(tB,flatUV(W,G)*.9);vec3 sc=texture(tA,flatUV(W,G)*.9).rgb;
 if(vU.y>350.){float fy=fwidth(vU.y),fd=sat(1.4-fy*2.6);float c=abs(f-.5)*2.;float ro_=sqrt(max(0.,1.-c*c*1.9));h=(c<.72?ro_*.07:-.02*(1.-(1.-c)/.28))*fd;ch=smoothstep(.62,.80,c)*fd+.25*(1.-fd);j=fract(vU.x/.34);id=h21(vec2(floor(vU.x/.34),k));dk=smoothstep(.90,.99,j)*sat(1.2-px*8.)*.5;}
 else if(vU.y>199.){id=h21(floor(W.xz*1.3)+floor(W.y*2.));h=0.;}
 else if(vU.y>99.){float q=vU.x/.14;j=fract(q);id=h21(vec2(floor(q),k));float fd=sat(1.3-px*14.);h=-.013*j*fd;dk=smoothstep(.80,1.,j)*.75*fd;ch=1.;}
 else{float q=vU.x/.34;j=fract(q);id=h21(vec2(floor(q),k*7.+3.));float fd=sat(1.3-px*7.);h=-.010*j*fd;dk=smoothstep(.93,1.,j)*.85*fd+smoothstep(.06,.0,j)*.15*fd;}
 float a=fb2(W.xz*.6+W.y*.3),b=n2(flatUV(W,G)*9.),c2=n2(flatUV(W,G)*31.);vec3 c=mix(vec3(.105,.112,.120),vec3(.215,.210,.200),id*.65+a*.35);c*=.72+.56*dot(sc,vec3(.9));
 float li=smoothstep(.56,.72,a*.55+b*.45+id*.10-.04);c=mix(c,vec3(.33,.335,.29)*(.7+.5*c2),li*.55*(1.-ch*.6));                      // pale lichen
 float mo=smoothstep(.42,.75,vC.y*.55+a*.35+b*.25)*(.35+.65*ch);c=mix(c,vec3(.060,.072,.022)*(.6+.9*c2),mo*.75);                     // moss in the channels
 c=mix(c,vec3(.075,.060,.042),ch*.45*smoothstep(.3,.7,b));c*=1.-dk;alb=c*mix(.42,1.,oc);ao=oc*(1.-dk*.6)*mix(1.,.62,ch);ro=mix(.62,.9,li*.6+mo*.5+ch*.2);
 float fn=smoothstep(40.,10.,D);N=bump(N,vP,h+(sn.a*.0022+b*.0007)*fn);`
  })
  // ---- paint on wood, from the atlas. aC.x wear, aC.y glow of the paper behind the lattice
  X.art = fix({
    decl:H,uni,
    frag:S+`vec4 t=texture(tAr,vU);vec2 q=flatUV(W,G);float a=n2(q*1.3+3.),b=n2(q*vec2(5.,17.)),c2=n2(q*vec2(3.,60.));float gold=smoothstep(.72,.9,t.a),pap=smoothstep(.32,.12,t.a);
 vec3 c=t.rgb;float lum=dot(c,vec3(.3,.6,.1));c=mix(c,vec3(lum)*vec3(1.08,1.,.88),.22);c=mix(c,vec3(.20,.17,.125),.10+.22*vC.x*a);                                     // dust and sun
 float pe=smoothstep(.60,.70,b*.55+a*.30+c2*.16+vC.x*.12)*(1.-pap)*sat(1.3-fwidth(q.x)*18.);float ste=step(vU.x,.256)*step(vU.y,.2525);pe*=1.-ste;c=mix(c,mix(vec3(.16,.115,.075),vec3(.29,.24,.18),c2),pe*.85);
 alb=c*mix(.42,1.,oc)*(1.-.25*smoothstep(.6,.9,c2)*(1.-pap));ro=mix(mix(.62,.88,ste),.86,pe);met=0.;if(gold>.01){alb=mix(alb,vec3(.80,.52,.17)*mix(.55,1.,a)*mix(.5,1.,oc),gold*(1.-pe));met=gold*(1.-pe)*.92;ro=mix(ro,.36+.2*b,gold*(1.-pe));}
 ao=oc;N=bump(N,vP,(lum*mix(.0022,.0035,ste)-pe*.0009)*smoothstep(22.,5.,D));
 if(pap>.01){alb=mix(alb,vec3(.52,.42,.26)*mix(.6,1.,oc),pap);ro=mix(ro,.8,pap);float g=vC.y;if(g>0.){float v=.55+.45*n2(W.xz*.35+W.y*.6),fl=1.+.05*sin(uT*7.+W.x)*sin(uT*4.3+W.z*2.);emi+=pap*g*uGl*vec3(2.35,1.02,.30)*v*fl*(1.+2.6*smoothstep(140.,900.,D));}}else if(vC.y>0.)emi+=c*vec3(1.,.5,.2)*.10*vC.y*uGl;`
  })
  // ---- carved stone. aC.x tint: 1 white marble, 0 dark slate, between = grey granite
  X.stone = fix({
    decl:H,uni,
    frag:S+`vec2 q=flatUV(W,G);vec4 n=texture(tB,q*.8);vec3 s=texture(tA,q*.8).rgb;float a=n2(q*1.1),b=n2(q*7.),gr=n2(q*240.)*sat(2.-D*.25);float wm=smoothstep(.70,.80,vC.x),dk=smoothstep(.16,.08,vC.x);
 vec3 c=vec3(.245,.235,.215)*(.75+.5*a);c*=mix(1.,.72+.56*gr,.8);c=mix(c,vec3(.56,.54,.50)*(.86+.2*a-.10*smoothstep(.45,.5,n2(q*vec2(1.6,3.)+a*2.))),wm);c=mix(c,vec3(.075,.080,.090)*(.8+.4*a),dk);c*=.62+.75*dot(s,vec3(.8));
 float up=sat(G.y),mo=smoothstep(.40,.80,vC.y*.7+b*.35+a*.2-.15*wm);c=mix(c,vec3(.075,.090,.030)*(.7+.6*b),mo*.55);c=mix(c,c*vec3(.45,.42,.38),(1.-smoothstep(.15,.75,oc))*.6);
 alb=c*mix(.42,1.,oc);ao=oc;ro=mix(.82,.48,max(wm,dk)*(1.-mo))-.08*gr;N=bump(N,vP,(n.a*.0028+b*.0006)*smoothstep(16.,4.,D)*(1.-.7*max(wm,dk)));`
  })
  X.bronze = fix({
    decl:H,uni,
    frag:S+`vec2 q=flatUV(W,G);vec4 n=texture(tB,q*1.3);float a=n2(q*2.3),b=n2(q*11.),p=smoothstep(.42,.72,a*.5+b*.25+vC.y*.8+(1.-oc)*.25);vec3 c=mix(vec3(.34,.205,.095),vec3(.20,.125,.065),a)*(1.-.5*vC.x);c=mix(c,vec3(.095,.155,.120)*(.7+.6*b),p*.8);
 alb=c*mix(.45,1.,oc);met=.9*(1.-p*.85);ro=mix(.36+.18*b,.82,p);ao=oc;N=bump(N,vP,(n.a*.0012+b*.0004)*smoothstep(12.,3.,D));`
  })
  X.gold = fix({
    decl:H,uni,
    frag:S+`vec2 q=flatUV(W,G);float a=n2(q*3.),b=n2(q*vec2(8.,34.)),p=smoothstep(.62,.74,b*.6+a*.4+vC.x*.2);alb=mix(vec3(.82,.54,.18),vec3(.16,.05,.03),p*.85)*mix(.45,1.,oc);met=.95*(1.-p);ro=mix(.30+.2*a,.8,p);ao=oc;N=bump(N,vP,b*.0010*smoothstep(12.,3.,D));`
  })
  X.char = fix({
    decl:H,
    frag:S+`vec2 q=flatUV(W,G);float a=n2(q*14.),b=n2(q*40.+uT*.15);float e=smoothstep(.52,.80,a*.6+b*.4)*(.7+.3*sin(uT*3.+W.x*9.));alb=vec3(.022,.020,.019)*(.6+a);ro=.95;ao=.7;emi+=e*vec3(9.,1.9,.25);N=bump(N,vP,a*.012);`
  })
  X.bark = fix({
    decl:H,uni:{tA:val(bk.c),tB:val(bk.n),tAr:val(art)},
    frag:S+`vec2 u=vU.yx*vec2(1.6,.8);vec4 n=texture(tB,u);float a=n2(vU*2.);alb=mix(texture(tA,u).rgb*1.2,mix(vec3(.10,.080,.060),vec3(.21,.185,.15),n.a*.7+a*.3),.5);alb=mix(alb,vec3(.07,.085,.03),vC.y*smoothstep(.4,.7,a));alb*=mix(.5,1.,oc);ro=.92;ao=oc;N=bump(N,vP,n.a*.010*smoothstep(14.,3.,D));`
  })
  // ---- leaves (uv 0..1) and dry grass (uv.x = 2 + colour, uv.y = 0 root .. 1 tip)
  X.leaf = fix({
    side:T.DoubleSide,decl:H,vdecl:'uniform vec4 uWind;',
    vert:`{vec3 w0=(uMR*vec4(p,1.)).xyz;float g=step(1.5,uv.x),am=g>.5?uv.y*uv.y*70.:46.;float ph=w0.x*1.3+w0.z*1.7+aC.y*6.28;p.x+=am*uWind.z*(.55*sin(uT*2.1+ph)+.35*sin(uT*5.3+ph*2.3));p.y+=am*.5*uWind.z*sin(uT*4.1+ph*1.7)*(1.-g);p.z+=am*uWind.z*(.45*sin(uT*2.7+ph*1.3)+.25*sin(uT*6.1+ph));}`,
    frag:`float oc=vC.z;if(vU.x<1.5){vec2 q=vec2(vU.x*2.-1.,vU.y*2.-.86);float r=length(q),a=atan(q.x,q.y),l=.52+.40*pow(abs(cos(a*2.5)),1.7)*(1.-.28*abs(a)/3.14);l-=.05*abs(sin(a*17.));if(r>l&&!(abs(q.x)<.035&&q.y<0.))discard;float ve=smoothstep(.05,.0,abs(sin(a*2.5))*r);
 vec3 c=mix(vec3(.42,.035,.012),vec3(.52,.17,.018),smoothstep(.25,.6,vC.x));c=mix(c,vec3(.50,.33,.045),smoothstep(.62,.95,vC.x));c*=.7+.5*vC.y;alb=c*.62*mix(.6,1.,oc)*(1.+.25*ve);tr=c*vec3(1.1,1.,.6)*.85*oc;ro=.52;ao=oc;}
 else{float cl=vU.x-2.;vec3 c=mix(vec3(.30,.215,.095),vec3(.17,.155,.055),cl);alb=c*mix(.35,1.,vU.y)*mix(.6,1.,oc);tr=c*.45*vU.y;ro=.7;ao=mix(.35,1.,vU.y)*oc;N=normalize(mix(N,vec3(0.,1.,0.),.5));}`
  })
  // ---- cloth: aI = (kind 0 pennant | 1 hanging banner, width or length, height, phase). The plane is x 0..1 (along the pole's fly or across the banner), y 0..1 down
  X.cloth = mat({
    side:T.DoubleSide,decl:H,uni,vdecl:`uniform vec4 uRa[2],uWind;`,
    vert:`{float k=aI.x,L=aI.y,Hh=aI.z,f=aI.w*6.283,wd=uWind.z,a=uv.x,b=uv.y;vec2 q=vec2(a,1.-b);
 if(k<.5){float v=(b-.5)*(1.-a*.985),am=.17*L*pow(a,1.25)*(.6+.4*wd),w=7.2*a-uT*(5.2+wd)+f,z=am*(sin(w+v*1.4)+.36*sin(w*1.9+1.3+v*3.)),dz=am*(7.2*cos(w+v*1.4)+.36*13.7*cos(w*1.9+1.3+v*3.))+am*1.25/max(a,.08)*(sin(w)+.36*sin(w*1.9+1.3));float sag=L*(.20+.10*sin(uT*.8+f))*a*a/(.5+.5*wd);p=vec3(a*L*(.955-.03*wd),(-v-.5)*Hh-sag+.05*L*a*sin(w*.8+.7),z);n=normalize(vec3(-dz/L,.12*cos(w+v),1.));vU=mix(uRa[0].xy,uRa[0].zw,q);}
 else{float s1=b,am=.050*Hh*s1*(.55+.45*wd),w=6.5*s1-uT*2.9+f,z=am*(sin(w+a*2.2)+.45*sin(w*1.7+a*5.+1.))+.018*sin(a*19.+f+s1*2.)*(.3+s1),lean=(.10+.09*sin(uT*.7+f))*Hh*s1*s1*wd;float dz=am*6.5*(cos(w+a*2.2)+.76*cos(w*1.7+a*5.+1.));p=vec3((a-.5)*L*(1.-.04*s1),-b*Hh+.35*lean*s1,z+lean);n=normalize(vec3(-.34*cos(a*19.+f+s1*2.)*(.3+s1)/L-.2*cos(w+a*2.2)*s1,dz/Hh+.25*s1,1.));vU=mix(uRa[1].xy,uRa[1].zw,q);}}`,
    frag:`vec4 t=texture(tAr,vU);vec3 W=vP+uCamW;float D=length(vP),a=n2(vU*90.),b=n2(vU*vec2(900.,60.));vec3 c=t.rgb;c=mix(c,vec3(dot(c,vec3(.33)))*vec3(1.1,1.,.85),.18+.15*a)*.92;alb=c*(.86+.2*b);tr=c*vec3(1.15,.9,.6)*.95;ro=.8;float we=sin(vU.x*9000.)*sin(vU.y*9000.);N=bump(N,vP,(we*.0002+b*.0004)*smoothstep(9.,2.,D));`
  })
  // ---- lanterns: aC.x part (0 paper, .5 gilt caps, 1 tassel and cord); aI = swing x, swing z, phase, light. The origin is the point it hangs from
  X.lantern = mat({
    color:true,decl:H+'uniform float uGl;',uni:{...uni,uGl:X.art.uniforms.uGl},
    vert:`{float a=aI.x,b=aI.y,f=aC.x>.9&&p.y<-1.?1.6:1.;float ca=cos(a*f),sa=sin(a*f),cb=cos(b*f),sb=sin(b*f);p=vec3(p.x,p.y*ca-p.z*sa,p.y*sa+p.z*ca);n=vec3(n.x,n.y*ca-n.z*sa,n.y*sa+n.z*ca);p=vec3(p.x*cb-p.y*sb,p.x*sb+p.y*cb,p.z);n=vec3(n.x*cb-n.y*sb,n.x*sb+n.y*cb,n.z);}`,
    frag:`float k=vC.x,D=length(vP);if(k<.25){float v=vU.y,rb=abs(fract(vU.x*18.)-.5)*2.,fd=sat(1.4-fwidth(vU.x*18.)*1.6),rib=smoothstep(.80,.98,rb)*fd;float nn=n2(vU*vec2(60.,26.)),st=n2(vec2(vU.x*9.,v*3.)+vI.z*7.);vec3 c=vec3(.42,.030,.012)*(.75+.4*nn)*(1.-.55*rib);alb=c;ro=.62;tr=c*.5;
 float nv=sat(dot(N,normalize(-vP))),core=pow(nv,1.5);float fl=1.+.07*sin(uT*9.+vI.z*40.)*sin(uT*5.7+vI.z*17.);float lo=smoothstep(1.05,.15,abs(v-.42)*1.7);emi=vec3(3.6,.62,.085)*(.30+1.0*core*lo)*(.72+.36*nn)*(1.-.62*rib)*(.8+.3*st)*vI.w*uGl*fl+vec3(3.2,1.7,.5)*pow(core*lo,5.)*.75*vI.w*uGl*fl;N=bump(N,vP,-abs(rb)*.004*fd*smoothstep(12.,3.,D));}
 else if(k<.75){alb=vec3(.78,.50,.17);met=.9;ro=.34;emi=vec3(.5,.13,.02)*vI.w*uGl*.35;}else{float s=n2(vec2(vU.x*70.,vU.y*3.));alb=vec3(.40,.045,.018)*(.5+.8*s);tr=alb*.5;ro=.7;N=bump(N,vP,s*.003);}`
  })
  X.reg = J => {
    const r = J.reg;
    for (const m of[X.cloth,X.cloth.userData.depth])
      m.uniforms.uRa = val([new T.Vector4(...r.pennant),new T.Vector4(...r.banner)])
  }
  return X
}
