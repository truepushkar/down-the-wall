// The stone, brick, tile and timber of the wall and the towers, so that both look built by the same hands.
// const M=await masonry()  ->  M.pave (walkway, stairs), M.brick (parapets, towers), M.base (big dressed blocks), M.rubble (broken core), M.tile (grey roof), M.wood, M.red (old lacquer), M.plaster
// UVs are in METRES: u along, v across/up. Vertex attribute aC (vec3, optional, color:true): x = wear/dirt 0..1, y = moss 0..1, z = baked occlusion 0..1 (1 = open). Without it use M.brick etc. with plain=true.
import {mat} from './core.js'
import {load,GLSL} from './tex.js'
const val = v => ({value:v})
const HEAD = GLSL+`uniform sampler2D tA,tB,tC2,tD;
vec3 stain(vec3 c,vec3 w,float k){float a=fb2(w.xz*.23+w.y*.17),b=n2(vec2(w.x+w.z,w.y*.18)*2.3);c*=mix(1.,.62+.62*a,k);c=mix(c,c*vec3(.55,.52,.47),smoothstep(.60,.86,b)*k*.55);return c;}`
const WEAR = `float wr=C.x,ms=C.y,oc=C.z;`
const mk = (f,A,B,o={}) => (plain) => mat({
  color:!plain,decl:HEAD+(o.decl || ''),
  uni:{tA:val(A.c),tB:val(A.n),tC2:val((B || A).c),tD:val((B || A).n),...(o.uni || {})},
  frag:`vec3 C=${plain?'vec3(.4,.15,1.)':'vC'};${WEAR}vec3 W=vP+uCamW;float D=length(vP);\n`+f,...(o.x || {})
})
export async function masonry() {
  const[pv,br,bs,sl,tl,ms,wd] = await Promise.all(['floor_bricks_02','castle_brick_01','medieval_blocks_03','castle_wall_slates','grey_roof_tiles','mossy_rock','worn_mossy_plasterwall'].map(load));
  const O = {}, one = (n,f,A,B,o) => {
    const g = mk(f, A, B, o), c = {};
    O[n] = (plain=false) => c[plain] || (c[plain] = g(plain))
  }
  // walkway: grey paving bricks, polished in the middle by feet, grit and moss in the joints; relief by short parallax close to the camera
  one('pave', `vec2 u=vU/1.24;
 if(D<9.){vec3 V=normalize(-vP);vec3 a=dFdx(vP),b=dFdy(vP);vec2 c=dFdx(vU),d=dFdy(vU);vec3 p=cross(b,G),q=cross(G,a);float dt=dot(a,p);vec3 X=(p*c.x+q*d.x)/dt,Y=(p*c.y+q*d.y)/dt;vec2 v2=vec2(dot(V,X),dot(V,Y))/max(.22,dot(V,G))/1.24;float k=.018*smoothstep(9.,5.,D),h=1.;vec2 dx=dFdx(u),dy=dFdy(u),s=v2*k/9.;for(int i=0;i<9;i++){float hh=ht(textureGrad(tB,u,dx,dy));if(h<=hh)break;u-=s;h-=1./9.;}}
 vec3 c=texture(tA,u).rgb;vec4 n=texture(tB,u);float h=ht(n);vec2 id=floor(W.xz*.8);float big=n2(W.xz*.33),md=n2(W.xz*1.7+7.);
 float gr=dot(c,vec3(.33));c=mix(c,vec3(gr)*vec3(1.06,1.,.90),.55)*1.55;c*=mix(vec3(.80,.86,.92),vec3(1.16,1.05,.90),big);
 float pol=(1.-wr)*smoothstep(.35,.8,h);c=mix(c,c*vec3(1.20,1.15,1.06),pol*.5);
 float jt=smoothstep(.46,.20,h);c=mix(c,vec3(.105,.085,.058)*(.7+.6*md),jt*.72);                           // grit in the joints
 float mo=ms*smoothstep(.62,.25,h+.35*md-.2)+ms*ms*smoothstep(.5,.9,md)*.5;c=mix(c,vec3(.060,.082,.018)*(.6+.9*n2(W.xz*61.)),sat(mo)*.85);
 float du=smoothstep(.50,.85,n2(W.xz*.71+3.)*.7+md*.3)*wr;c=mix(c,vec3(.30,.245,.165),du*.45);              // blown earth
 alb=stain(c,W,.55)*mix(.45,1.,oc);ro=clamp(n.b*.95-pol*.24+jt*.2,.30,1.);ao=oc*mix(.55,1.,smoothstep(.1,.55,h));N=tnorm(N,vP,u,nx(n,1.25*smoothstep(60.,8.,D)+.25));`, pv)
  // parapet and tower brick
  one('brick', `vec2 u=vU/1.5;vec3 c=texture(tA,u).rgb;vec4 n=texture(tB,u);float h=ht(n),a=n2(vU*.55+W.y*.1),b=n2(vU*3.1);float gr=dot(c,vec3(.33));c=mix(c,vec3(gr)*vec3(1.04,1.,.93),.62)*1.42;
 vec2 bi=floor(vec2(vU.x*2.7+floor(vU.y*10.)*.5,vU.y*10.));c*=.86+.28*h21(bi);c*=mix(vec3(.84,.89,.96),vec3(1.15,1.04,.90),a);
 float lm=smoothstep(.74,.9,n2(vec2(vU.x*1.3,vU.y*.35)))*.35;c=mix(c,vec3(.50,.47,.41),lm*(1.-ms));          // lime runs
 c=mix(c,c*vec3(.42,.40,.36),wr*smoothstep(.45,.8,b*.5+a*.6)*.8);                                            // soot and lichen crust
 float mo=ms*smoothstep(.35,.8,a*.6+b*.4);c=mix(c,vec3(.085,.098,.030)*(.6+.8*b),mo*.7);
 alb=stain(c,W,.5)*mix(.40,1.,oc);ro=clamp(n.b+.05,.55,1.);ao=oc*mix(.6,1.,smoothstep(.05,.5,h));N=tnorm(N,vP,u,nx(n,1.2));`, br)
  one('base', `vec2 u=vU/2.6;vec3 c=texture(tA,u).rgb;vec4 n=texture(tB,u);float h=ht(n),a=n2(vU*.35),b=n2(vU*2.3);float gr=dot(c,vec3(.33));c=mix(c,vec3(gr)*vec3(1.05,1.,.92),.5)*1.75;c*=mix(vec3(.85,.9,.95),vec3(1.12,1.03,.9),a);
 float li=smoothstep(.60,.75,n2(vU*7.)*.6+b*.4);c=mix(c,vec3(.36,.36,.25),li*.35);float mo=ms*smoothstep(.3,.75,a*.5+b*.5);c=mix(c,vec3(.065,.085,.022),mo*.75);
 alb=stain(c,W,.6)*mix(.4,1.,oc);ro=clamp(n.b+.05,.55,1.);ao=oc;N=tnorm(N,vP,u,nx(n,1.2));`, bs)
  one('rubble', `vec2 u=vU/2.4;vec3 c=texture(tA,u).rgb;vec4 n=texture(tB,u);float a=n2(vU*.6),b=n2(vU*3.);c*=mix(vec3(.85),vec3(1.15,1.05,.9),a)*.95;c=mix(c,vec3(.20,.155,.10),smoothstep(.45,.75,b)*.5);c=mix(c,vec3(.07,.085,.022),ms*smoothstep(.35,.7,a)*.7);alb=c*mix(.35,1.,oc);ro=clamp(n.b+.05,.6,1.);ao=oc;N=tnorm(N,vP,u,nx(n,1.3));`, sl)
  one('tile', `vec2 u=vU/2.4;vec3 c=texture(tA,u).rgb;vec4 n=texture(tB,u);float a=n2(vU*.8);c=mix(c,vec3(dot(c,vec3(.33))),.4)*mix(.75,1.15,a);c=mix(c,vec3(.10,.115,.035),ms*smoothstep(.4,.8,a)*.6);alb=c*mix(.4,1.,oc);ro=clamp(n.b,.45,1.);ao=oc;N=tnorm(N,vP,u,nx(n,1.2));`, tl)
  // old timber, u along the grain (metres)
  const W0 = `float g=n2(vec2(vU.x*1.6,vU.y*46.)),g2=n2(vec2(vU.x*.7+3.,vU.y*13.)),kn=smoothstep(.86,.97,n2(vU*vec2(2.1,5.)));float cr=smoothstep(.62,.80,n2(vec2(vU.x*.9,vU.y*31.+7.)))*smoothstep(.35,.7,g2);float hh=g*.0012+g2*.0015-cr*.004;`
  one('wood', W0+`vec3 c=mix(vec3(.17,.125,.080),vec3(.33,.275,.205),g*.6+g2*.4);c=mix(c,vec3(.27,.26,.24)*(.7+.5*g),.45*(1.-wr*.6));c=mix(c,vec3(.05,.035,.022),max(cr*.85,kn*.6));alb=c*mix(.4,1.,oc);ro=.78+.15*g;ao=oc*(1.-cr*.5);N=bump(N,vP,hh*smoothstep(26.,6.,D));`, wd)
  one('red', W0+`float pe=smoothstep(.56,.66,n2(vU*vec2(3.,9.))*.55+g2*.25+wr*.32);vec3 w=mix(vec3(.17,.125,.08),vec3(.30,.25,.19),g);vec3 r=vec3(.34,.030,.018)*(.75+.45*n2(vU*2.));alb=mix(r,w,pe)*(1.-cr*.7)*mix(.4,1.,oc);ro=mix(.42+.2*g2,.85,pe);ao=oc;N=bump(N,vP,(hh+(1.-pe)*.0011)*smoothstep(26.,6.,D));`, wd)
  one('plaster', `vec2 u=vU/2.2;vec3 c=texture(tA,u).rgb;vec4 n=texture(tB,u);alb=c*vec3(1.05,1.,.92)*mix(.45,1.,oc);ro=clamp(n.b,.5,1.);ao=oc;N=tnorm(N,vP,u,nx(n,1.));`, wd)
  return O
}
