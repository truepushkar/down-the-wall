// Atmosphere, morning clouds and the sun above the wall
import * as T from 'three'
import {U,V3,NIGHT,BOTH} from './core.js'
const val = v => ({value:v})
// the sky itself is made in daylight, env() in core.js turns it into night
const SA = NIGHT ? 'sunRaw' : 'sunAt'
const G = {tN3:U.tN3,tW:val(null),uCl:val(new T.Vector4(2.6,4.3,.47,.8))}   // cloud base km, top km, coverage, density
const CLOUD = `
uniform sampler2D tW;uniform vec4 uCl;
vec4 weather(vec2 k){return texture(tW,k/160.);}                                   // k = km
float cover(vec2 k,float lod){vec4 w=textureLod(tW,k/160.,lod);float big=textureLod(tW,k.yx*vec2(1,-1)/610.+.37,lod).g;return sat((w.r*.62+big*.75-.68)*2.2+uCl.z-.5);}
float cbase(vec3 p){vec4 n=textureLod(tN3,p*.213+vec3(uT*.0006,0.,uT*.0009),0.),m=textureLod(tN3,p.zxy*vec3(.071,.071,.071)+vec3(.31,.17,.53),0.);return n.r*.50+m.r*.34+n.g*.24-.02;}
float crem(float b,float c){float k=1.-c;return sat((b-k*.90)/(1.-k*.90));}
float cden(vec3 p,float hh,bool det){float y=(hh-uCl.x)/(uCl.y-uCl.x);if(y<=0.||y>=1.)return 0.;vec4 w=textureLod(tW,p.xz/160.,0.);float c=cover(p.xz,0.);{float q=.45*smoothstep(17.,5.,distance(p.xz,uCamW.xz*.001));c=sat((c-q)/(1.-q)*1.22);}if(c<.01)return 0.;float top=mix(.16,1.,sat(c*c*.9+(w.b-.45)*1.1));float pr=smoothstep(0.,.05,y)*(1.-smoothstep(top*.35,top,y)*.9)*step(y,top);
 float d=crem(cbase(p)*mix(.86,1.12,c)*pr,c*.98);if(d<=0.)return 0.;
 if(det){vec4 n=textureLod(tN3,p.yzx*1.13+vec3(uT*.002,0.,0.),0.);float e=n.b*.6+textureLod(tN3,p*3.1,0.).b*.4;e=mix(e,textureLod(tN3,p*6.3+.4,0.).b,.25);float k=mix(1.-e,e,sat(y*5.));d=sat((d-k*.46*(1.-d))/(1.-k*.46));}return sat(d*2.4)*uCl.w*mix(.5,1.2,y);}
float cshadow(vec2 k){float o=0.;for(int i=0;i<3;i++){float H=uCl.x+.18+.42*float(i);vec2 q=k+uSunD.xz/uSunD.y*H;float c=cover(q,0.);if(c>.01)o+=crem(cbase(vec3(q.x,H,q.y))*mix(.86,1.12,c)*(1.-.28*float(i)),c*.98);}return mix(1.,.13,smoothstep(0.,.32,o));}
`
const LAND = `
// what lies under the horizon beyond the last modelled mountains: hazy wooded land
vec3 surf(vec2 m,vec3 d,float dist){float n=n2(m*.00035)*.6+n2(m*.0014)*.4;vec3 a=mix(vec3(.050,.066,.026),vec3(.105,.075,.030),n);return a*(${SA}(300.)*uSunD.y*1.3+msAt(.3,uSunD.y)*uE*PI);}
`
export const SKY = CLOUD+LAND

const N3 = `
float wor(vec3 p,float n){p*=n;vec3 i=floor(p),f=fract(p);float d=1.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z),c=mod(i+g,n);vec3 r=g+vec3(h31(c+1.3),h31(c.yzx+7.7),h31(c.zxy+13.1))-f;d=min(d,dot(r,r));}return 1.-sqrt(d);}
float gn(vec3 p,float n){p*=n;vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
#define Q(a) h31(mod(i+a,n)+3.7)
return mix(mix(mix(Q(vec3(0,0,0)),Q(vec3(1,0,0)),f.x),mix(Q(vec3(0,1,0)),Q(vec3(1,1,0)),f.x),f.y),mix(mix(Q(vec3(0,0,1)),Q(vec3(1,0,1)),f.x),mix(Q(vec3(0,1,1)),Q(vec3(1,1,1)),f.x),f.y),f.z);}
`
export function makeSky(P,dep,fmat,n) {
  // tiling 3D cloud noise and 2D weather map, drawn once on the GPU
  const S = 128,
    t3 = new T.WebGL3DRenderTarget(S,S,S,{type:T.UnsignedByteType,depthBuffer:false,generateMipmaps:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  t3.texture.wrapS = t3.texture.wrapT = t3.texture.wrapR = T.RepeatWrapping
  const f3 = fmat(N3+`uniform float uZ;void main(){vec3 p=vec3(vU,uZ);float a=0.,w=.5;for(int i=0;i<5;i++){a+=w*gn(p,4.*exp2(float(i)));w*=.5;}float w1=wor(p,4.)*.62+wor(p,8.)*.26+wor(p,16.)*.12,w2=wor(p,8.)*.62+wor(p,16.)*.26+wor(p,32.)*.12,w3=wor(p,6.)*.55+wor(p,13.)*.3+wor(p,27.)*.15;float pw=sat((a-(1.-w1)*.42)/(1.-(1.-w1)*.42)*1.35);o0=vec4(pw,w2,w3,1.);}`, {uZ:val(0)})
  P.early.push(() => {
    for (let i = 0;i < S;i++) {
      f3.uniforms.uZ.value = (i+.5)/S;
      P.qmr(f3, t3, i)
    }
  });
  G.tN3.value = t3.texture
  const tw = new T.WebGLRenderTarget(1024,1024,{depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping});
  tw.texture.anisotropy = 4
  P.lut(fmat(N3+`void main(){vec3 p=vec3(vU,.31);float a=0.,w=.5;for(int i=0;i<6;i++){a+=w*gn(p+.17*float(i),5.*exp2(float(i)));w*=.5;}vec3 q=vec3(vU+.03*(vec2(gn(p,9.),gn(p+.5,9.))-.5),.67);float b=0.;w=.5;for(int i=0;i<5;i++){b+=w*gn(q,3.*exp2(float(i)));w*=.5;}float c=wor(vec3(vU,.11),14.)*.6+wor(vec3(vU,.71),30.)*.4;vec2 s=vec2(vU.x+vU.y,(vU.y-vU.x)*3.);float e=0.;w=.5;for(int i=0;i<6;i++){float k=exp2(float(i));e+=w*gn(vec3(s.x+.08*b,s.y+.2*b,.4),2.*k);w*=.52;}o0=vec4(sat(a*.55+c*.55),b,c,e);}`), tw);
  G.tW.value = tw.texture
  const uni = {...G,uCW:val(80),tL:n(),tTT:n(),tSDc:n()}
  const e = fmat(SKY+`void main(){float a=(vU.x-.5)*6.2831853,b=(vU.y-.5)*PI;vec3 d=vec3(cos(b)*cos(a),sin(b),cos(b)*sin(a));float h=max(uAlt,2.)*.001;vec3 q=hits(h,d),L=vec3(0.),Tr=vec3(1.);if(q.z>0.)atmos(h,d,q.y,q.x>0.?q.x:q.z,18,.5,L,Tr);
 if(q.x>0.){vec2 m=uCamW.xz+d.xz*q.x*1000.;L+=Tr*surf(m,d,q.x*1000.);}
 else{float H=uCl.x+.4,tc=-(RG+h)*d.y+sqrt((RG+h)*(RG+h)*d.y*d.y+(H-h)*(2.*RG+h+H));vec2 k=uCamW.xz*.001+d.xz*tc;float c=smoothstep(.18,.75,cover(k,1.5))*smoothstep(90.,30.,tc);float mu=dot(d,uSunD);L=mix(L,${SA}(3000.)*(.28+.9*pow(sat(mu),6.))+msAt(3.,uSunD.y)*uE*PI*.8,c*.7);L+=${SA}(h*1000.)*PI*.0*mu;}
 o0=vec4(L,1.);}`, uni)
  // at night only the distance is asked for: night.js draws the stars
  const m = NIGHT && !BOTH ? fmat('void main(){o0=vec4(0.);o1=vec4(1.);o2=vec4(3000.,1.,-1.,1.);}', {...P.D,...G,uCW:uni.uCW}, 3) : fmat(dep+SKY+`uniform float uCW;   // how finely the clouds are walked through
float hg(float m,float g){return .0795775*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5);}
void main(){{ivec2 b=ivec2(gl_FragCoord.xy)*2-2,mx=textureSize(tV,0)-1;bool sk=false;for(int y=0;y<6&&!sk;y++)for(int x=0;x<6;x++)if(texelFetch(tV,clamp(b+ivec2(x,y),ivec2(0),mx),0).b<=0.){sk=true;break;}if(!sk){o0=vec4(0.);o1=vec4(1.);o2=vec4(3000.,1.,-1.,1.);return;}}vec3 d=ray(vU);float h=max(uAlt,1.)*.001;vec3 q=hits(h,d),L=vec3(0.),Tr=vec3(1.);float t=q.x>0.?q.x:q.z,j=ign(gl_FragCoord.xy);float ct=1.,cd=-1.;vec3 CL=vec3(0.);vec2 ck=uCamW.xz*.001;
 // ---- clouds: shell between uCl.x and uCl.y
 float ta=-1.,tb=-1.;{float b=(RG+h)*d.y;float ca=(h-uCl.x)*(2.*RG+h+uCl.x),cb=(h-uCl.y)*(2.*RG+h+uCl.y),Da=b*b-ca,Db=b*b-cb;
  if(h>uCl.y){if(d.y<0.&&Db>0.){ta=cb/(-b+sqrt(Db));tb=Da>0.?ca/(-b+sqrt(Da)):-b+sqrt(Db);}}
  else if(h<uCl.x){if(q.x<0.){ta=-b+sqrt(Da);tb=-b+sqrt(Db);}}
  else{ta=0.;tb=(d.y<0.&&Da>0.)?ca/(-b+sqrt(Da)):-b+sqrt(Db);}}
 tb=min(tb,ta+(h>uCl.y?70.:60.));if(q.x>0.)tb=min(tb,q.x);
 if(ta>=0.&&tb>ta&&ta<520.){float mu=dot(d,uSunD);float x=ta,wsum=0.;cd=0.;float base=max((tb-ta)/uCW,.022);x+=base*j;vec3 sc=vec3(0.);vec3 amT=msAt(uCl.y,uSunD.y)*uE*PI*1.15+vec3(.07,.12,.21)*uE*.30;
  for(int i=0;i<96;i++){if(x>tb||ct<.02)break;float dt=max(base,x*.88/uCW);vec3 p=vec3(ck.x,0.,ck.y)+vec3(d.x*x,0.,d.z*x);float hh=htAt(h,d,x);p.y=hh;bool near=x<60.;float de=cden(p,hh,near);
   if(de>.004){float od=0.;float ls=.07;vec3 lp=p;float lh=hh;for(int k=0;k<5;k++){lp+=uSunD*ls;lh+=uSunD.y*ls;od+=cden(lp,lh,k<2&&near)*ls;ls*=1.75;}
    float sg=de*24.;od*=24.;float y=(hh-uCl.x)/(uCl.y-uCl.x);vec3 su=${SA}(hh*1000.)*PI;float lum=0.,a=1.,b2=1.,c2=1.;for(int o=0;o<3;o++){lum+=b2*exp(-od*a)*mix(hg(mu,.72*c2),hg(mu,-.18*c2),.45)*1.9;a*=.28;b2*=.52;c2*=.5;}
    vec3 S=su*lum*(1.-.55*exp(-sg*.12))+amT*mix(.32,1.,y)*.30;float e=exp(-sg*dt);CL+=ct*S*(1.-e);wsum+=ct*(1.-e);cd+=x*ct*(1.-e);ct*=e;}
   x+=dt;}
  cd=wsum>.001?cd/wsum:-1.;ct=mix(1.,ct,smoothstep(520.,300.,ta));CL*=smoothstep(520.,300.,ta);}
 // ---- thin cirrus sheet at 9.6 km
 float ci=0.,tc=-1.;{float H=9.6,b=(RG+h)*d.y,c=(h-H)*(2.*RG+h+H),D=b*b-c;if(D>0.){tc=h>H?(d.y<0.?c/(-b+sqrt(D)):-1.):-b+sqrt(D);if(tc>.0){vec2 k=ck+d.xz*tc;vec2 kk=k+4.*(textureLod(tW,k/95.,0.).gb-.5);float w1=textureLod(tW,kk/170.0,0.).a,w2=textureLod(tW,kk/45.900000000000006+.21,0.).a,mg=smoothstep(.36,.60,textureLod(tW,k/900.+.3,2.).g),w=w1*.62+w2*.38;ci=smoothstep(0.4,0.66,w)*mg*(.55+.9*w2)*.42*smoothstep(900.,250.,tc)*sat(tc*.4);}}}
 float t0=cd>0.?min(cd,t):t;
 if(q.z>0.){vec3 L1,T1,L2=vec3(0.),T2=vec3(1.);atmos(h,d,q.y,max(t0,q.y+.001),cd>0.?14:26,j,L1,T1);if(cd>0.&&t>t0)atmos(h,d,t0,t,12,j,L2,T2);L=L1+T1*(CL+ct*L2);Tr=T1*ct*T2;L=L1+T1*ct*L2+T1*CL;}
 if(ci>0.){float mu=dot(d,uSunD);vec3 c=${SA}(9600.)*(hg(mu,.6)*2.2+.16)+vec3(.07,.12,.2)*uE*.2;bool fr=cd<0.||(h>9.6);L=L*(1.-ci)+c*ci*(fr?1.:ct);Tr*=1.-ci;}
 o0=vec4(L,1.);o1=vec4(Tr,1.);o2=vec4(cd>0.?mix(cd,q.x>0.?q.x:cd+400.,ct*ct):(q.x>0.?q.x:3000.),ct*(1.-ci),cd,1.);}`, {...P.D,...G,uCW:uni.uCW}, 3)
  return{
    G,uni,
    glsl:SKY+`uniform sampler2D tL,tTT,tSDc;
vec3 back(vec2 u,vec3 d){vec3 L=texture(tL,u).rgb,Tr=texture(tTT,u).rgb;float h=max(uAlt,1.)*.001;vec3 q=hits(h,d);if(q.x>0.)L+=Tr*surf(uCamW.xz+d.xz*q.x*1000.,d,q.x*1000.);else {float m=dot(d,uSunD);L+=Tr*trans(h,uSunD.y)*uE*(700.*smoothstep(.999975,.99999,m)+2.2*pow(sat(m),1800.)+.10*pow(sat(m),90.));}return L;}
vec3 aerial(vec3 c,vec3 d,float z){float h=max(uAlt,1.)*.001;vec3 L,Tr;if(z<60.)return c;vec4 s=texelFetch(tSDc,ivec2(vU*vec2(textureSize(tSDc,0))),0);if(s.z>0.&&s.z*1000.<z*.97){return c*texture(tTT,vU).rgb+texture(tL,vU).rgb;}atmos(h,d,0.,z*.001,6,.5,L,Tr);return c*Tr+L;}
`,
    env(p) {
      if (p.frame%20 == 1 || p.fresh) p.pass(e, p.rEnv)
    },
    size(w,h,R) {
      this.t?.dispose();
      this.t = R(w/2, h/2, {count:3});
      P.all.push(this.t);
      uni.tL.value = this.t.textures[0];
      uni.tTT.value = this.t.textures[1];
      uni.tSDc.value = this.t.textures[2]
    },
    render(p) {p.pass(m, this.t)},dist() {return this.t.textures[2]}
  }
}
