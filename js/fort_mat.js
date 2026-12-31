// Surfaces of the fort and the palace. The scans are the same as on the wall, laid on from three sides in the space of the building.
import * as T from 'three'
import {mat} from './core.js'
import {load,GLSL} from './tex.js'
const val = v => ({value:v})
export async function fortMat() {
  const bl = await load('medieval_blocks_03')
  return mat({
    color:true,side:T.DoubleSide,uni:{tA:val(bl.c),tB:val(bl.n)},
    vert:`if(uv.x>6.5&&uv.x<7.5){float a=-position.y+uv.y*3.;n=normalize(n+vec3(.35*sin(position.x*9.+uT*1.3),0.,.0));p+=normal*(.05*sin(position.y*3.1+uT*2.1+uv.y*4.)+.03*sin(position.x*7.+uT*1.7));}`,
    decl:GLSL+`uniform sampler2D tA,tB;
// pierced stone screen: hexagons and stars, 1 = opening
float jali(vec2 q){q*=5.2;vec2 r=vec2(1.,1.732),a=mod(q,r)-r*.5,b=mod(q-r*.5,r)-r*.5,g=dot(a,a)<dot(b,b)?a:b;float w=.03+.7*fwidth(q.x),t=atan(g.y,g.x),l=length(g);float st=.36+.055*cos(t*6.);return mix(1.-smoothstep(st-w,st+w,l),.42,smoothstep(.25,.75,fwidth(q.x)));}
`,
    frag:`float kd=floor(vU.x+.5),D=length(vP),oc=vC.x,wm=vC.y,rn=vC.z;vec3 W=vP+uCamW;
 vec3 on=normalize(cross(dFdx(vO),dFdy(vO))),an=abs(on);
 vec2 q=an.y>.72?vO.xz:an.x>an.z?vO.zy:vO.xy;
 vec3 glow=vec3(1.,.43,.12)*(.96+.04*sin(uT*5.+W.x*.7+W.z));
 if(kd<1.5||kd==9.){
  bool rd=kd<.5;vec2 u=q/(rd?2.5:1.45);vec3 c=texture(tA,u).rgb;vec4 n=texture(tB,u);float h=ht(n),g=dot(c,vec3(.33));if(!rd){c=mix(vec3(.17),c,.45);g=dot(c,vec3(.33));}
  float a=n2(q*.42+vO.z*.1),b=n2(q*2.3+7.),st=n2(vec2((an.x>an.z?vO.z:vO.x)*2.2,vO.y*.22));
  vec3 tint=kd==9.?vec3(1.05,.98,.88):rd?mix(vec3(1.02,.43,.21),vec3(1.05,.53,.29),a):mix(vec3(1.18,.70,.38),vec3(1.24,.82,.50),a);
  c=mix(vec3(g),c,.25)*tint*(rd?2.7:2.1)*(.86+.28*rn*step(.5,kd));
  // rain has darkened the edges and run down below the cornices, the wind has bleached the rest
  c*=mix(1.,.55,smoothstep(.52,.86,st*.75+b*.35)*step(an.y,.7));c=mix(c,c*vec3(.55,.50,.47),smoothstep(.62,.9,a*.5+b*.6)*.55);
  if(!rd&&vU.y>.5&&an.z>.7){                                       // carved panel: a vase with a flowering branch, white and dark inlay
   vec2 p=(vO.xy-vec2(sign(vO.x)*3.05,1.5));p.x=abs(p.x);float fr=max(abs(p.x)-.31,abs(p.y)-1.02),l=9.;for(int i=0;i<5;i++){float y=-.35+float(i)*.27;vec2 c0=p-vec2(.15+.05*sin(float(i)*2.),y);l=min(l,length(c0)-.075*(.75+.25*cos(atan(c0.y,c0.x)*5.)));}
   l=min(l,abs(p.x-.03*sin(p.y*6.))-.012+step(1.,abs(p.y)));l=min(l,length((p-vec2(0.,-.68))*vec2(1.,.8))-.17);float w=.004+fwidth(p.y);
   c=mix(c,vec3(.78,.68,.54),1.-smoothstep(0.,w,l));c=mix(c,vec3(.14,.045,.03),1.-smoothstep(0.,w,abs(fr)-.022));N=bump(N,vP,.02*smoothstep(.02,-.02,l)*smoothstep(25.,8.,D));}
  alb=c*oc;ro=clamp(n.b+.05,.55,1.);ao=oc*mix(.6,1.,smoothstep(.15,.6,h));N=tnorm(N,vP,u,nx(n,(rd?1.35:.5)*smoothstep(70.,12.,D)+.15));
  // grazing light of the foot lamps picks out the relief
  float rel=mix(1.,.55+.9*smoothstep(.2,.75,h),smoothstep(60.,14.,D));emi=alb*glow*wm*2.3*rel;
 }else if(kd==2.){float g=n2(vec2(vO.z*22.,vO.y*1.7)),pl=smoothstep(.02,.05,abs(fract(vO.z*4.)-.5));alb=mix(vec3(.10,.045,.022),vec3(.21,.105,.05),g)*mix(.4,1.,pl);ro=.6;emi=alb*glow*wm*1.4;N=bump(N,vP,g*.002+pl*.004);}
 else if(kd==3.){alb=vec3(.95,.60,.20);met=1.;ro=.30;emi=alb*glow*(.10+.5*wm);}
 else if(kd==4.){float o=jali(q),f=.93+.07*sin(uT*4.+rn*40.);vec3 s=vec3(.55,.31,.16);alb=s*(1.-o);ro=.8;
  float v=.55+.45*n2(q*.9+rn*9.);emi=o*vec3(4.4,1.75,.46)*(.35+.9*rn)*v*f+(1.-o)*s*glow*.55;}
 else if(kd==5.){alb=vec3(0.);emi=vec3(13.,5.6,1.5)*(.55+vU.y)*(.95+.05*sin(uT*6.+rn*50.));}
 else if(kd==6.){vec3 c=vU.y<.25?vec3(.95,.33,.02):vU.y<.75?vec3(1.,.62,.03):vec3(.62,.03,.04);alb=c*(.6+.5*rn);tr=alb*.4;ro=.8;emi=alb*glow*wm*1.3;}
 else if(kd==7.){float e=abs(fract(vO.x/.62+.5)-.5);vec3 c=vU.y>.5?vec3(.62,.035,.05):vec3(.80,.30,.02);float y=vO.y-3.7;c=mix(c,vec3(.95,.66,.20),max(step(.80,abs(y)),step(length(vec2(abs(vO.x)-3.08,y)),.17)));alb=c;tr=c*.6;ro=.85;emi=c*glow*.55;}
 else{                                                                 // rangoli: rings of petals in powder colour, vU.y = middle of the disc
  vec2 p=vec2(vO.x,vO.z-vU.y);float r=length(p)/1.3,t=atan(p.y,p.x),w=.01+fwidth(r)*1.5;vec3 c=vec3(.42,.20,.11);
  vec3 C[5]=vec3[5](vec3(.92,.80,.62),vec3(.85,.05,.13),vec3(.98,.55,.03),vec3(.10,.30,.52),vec3(.90,.22,.45));
  for(int i=4;i>=0;i--){float fi=float(i),k=8.+4.*fi,R0=.26+fi*.165+.055*abs(cos(t*k*.5+fi*1.57));int j=int(mod(fi+floor(rn*5.),5.));c=mix(c,C[j],1.-smoothstep(R0-w,R0+w,r));c=mix(c,vec3(.95,.90,.80),1.-smoothstep(.008,.012+w,abs(r-R0)));}
  c=mix(c,C[2],1.-smoothstep(.10,.10+w,r));alb=c*(.75+.35*n2(p*60.));if(r>.985)alb=vec3(.42,.20,.11);ro=.95;emi=alb*glow*wm*.8;}`
  })
}
