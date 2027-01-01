// THE BIKE. One skeleton of rigid parts in one mesh (one draw call) + two wheels. Geometry: assets/rider/bike.glb (packed, pak_w.js opens it): one named node per hinged part.
// const b=await build(ctx): {root, pose(r,dt), grips:[L,R], pedals:[L,R], saddle, steer, wheels:[F,R], levers:[L,R], body}
// fingers:[L,R]: where the first finger rests on the brake lever (moves with it). bike_m.webp = spray of mud, bike_d.webp = scratches, dust, grain, bike_k.webp = lettering
// All handles are Object3D inside root. grips: local +x along the bar to the right, +y up. pedals: centre of the platform, always level. crank=0: arms horizontal, RIGHT foot in front.
import * as T from 'three'
import {mat,Pipe,U} from './core.js'
import {image} from './tex.js'
import {ask} from './pak.js'
const NS = 80, val = v => ({value:v}), V = (a) => new T.Vector3(...a), X = new T.Vector3(1,0,0)
async function glb(u) {
  const b = await ask('glb', u), d = new DataView(b), n = d.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b,20,n))), o = 28+n;
  return{
    j,
    acc(i) {
      const a = j.accessors[i], v = j.bufferViews[a.bufferView],
        c = {5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array}[a.componentType],
        k = {SCALAR:1,VEC3:4,VEC4:4}[a.type];
      return new c(b,o+v.byteOffset,a.count*k)
    }
  }
}
const VD = `in vec4 aM,aB;uniform mat4 uB[20];uniform vec4 uPa[${NS}];uniform vec4 uCn,uSp,uGd;out vec4 vM;out vec3 vR,vQ;out float vCv;`
const VS = (x) => `vR=p;vQ=n;vCv=1.;vM=vec4(aM.x,aM.yz/255.,aB.x);int b=int(aB.x+.5);
if(b==17){float s=fract(p.z*uCn.y+uCn.x)*${NS}.,h=fract(s);int i=int(s)%${NS};vec4 a=uPa[i],c=uPa[(i+1)%${NS}];float h2=h*h,h3=h2*h;vec2 q=a.xy*(2.*h3-3.*h2+1.)+c.xy*(3.*h2-2.*h3)+(a.zw*(h3-2.*h2+h)+c.zw*(h3-h2))*uCn.z,t=normalize(mix(a.zw,c.zw,h));vec3 Z=vec3(0.,t),Y=vec3(0.,t.y,-t.x);p=vec3(mix(.0520,.0490,smoothstep(.24,.56,q.y))+p.x,q)+Y*p.y;n=normalize(vec3(n.x,0.,0.)+Y*n.y+Z*n.z);p=(uB[0]*vec4(p,1.)).xyz;n=mat3(uB[0])*n;}
else if(b==18){
 if(int(aM.x+.5)==14){float w=.00107*(1.-smoothstep(6.,15.,uSp.x)),d=w;     // spokes: never thinner than 1.3 pixels (then partly transparent); at speed they thin out while the haze takes over
#ifndef DEPTH
  d=max(w,.65*length((uMR*vec4(p,1.)).xyz)*uSp.y/projectionMatrix[1][1]);
#endif
  vCv=w/d;p+=n*(d-.00107);if(w<.00002)p=vec3(0.);}
else if(int(aM.x+.5)==17)p*=1.+.035*smoothstep(8.,16.,uSp.x);     // nipples and the valve slip into the rim at speed
 else if(int(aM.x+.5)==6&&p.y<-.2)p.y-=(p.y+.2905)*smoothstep(8.,16.,uSp.x)*.98;
 if(aM.w>.5){float d=sign(aM.w-128.)*.004*smoothstep(25.,55.,uSp.x),c=cos(d),k=sin(d);p.yz=vec2(p.y*c+p.z*k,p.z*c-p.y*k);}
 float r=length(p.yz);if(r>.300&&uGd.w<.3704){vec2 e=p.yz/r;float k=-dot(vec3(0.,e),uGd.xyz);if(k>.6){float d=.3704-uGd.w/k;d=.5*(d+sqrt(d*d+3e-6));float t=clamp((r-.3150)/.0554,0.,1.05);p.yz=e*(r-d*t);p.x+=sign(p.x)*d*.60*sin(3.1416*min(t*1.08,1.));}}}          // the tyre gives way under the load: flat on the ground, bulging sideways
else{mat4 A=uB[b];if(aB.z>.5)A=A*(1.-aB.z/255.)+uB[int(aB.y+.5)]*(aB.z/255.);
#ifndef DEPTH
 if(b==12){vec3 w=(uMR*(A*vec4(p,1.))).xyz;float l=length(w),px=l*uSp.y/projectionMatrix[1][1],c=abs(dot(w,normalize(mat3(uMR)*A[0].xyz)))/l,k=max(smoothstep(.0035,.0060,px),smoothstep(.0012,.0022,px)*smoothstep(.55,.25,c));const float cn[12]=float[12](51.,44.,38.,33.,28.,24.,21.,18.,16.,14.,12.,10.);
  vec2 e=p.yz-vec2(${x.R.split(',').slice(1).join()});float r=length(e),i=clamp(floor((p.x-.0325)/.0033+.5),0.,11.),t=cn[int(i)]*.0020213;if(k>0.&&abs(r-t)<.0062){p.yz+=e/r*(t-r)*k;p.x+=(p.x-.0325-.0033*i)*.65*k;}}     // far away or edge-on the teeth are thinner than a pixel: they melt into plain discs that touch each other
#endif
 p=(A*vec4(p,1.)).xyz;n=normalize(mat3(A)*n);}`
const FD = (x) => `in vec4 vM;in vec3 vR,vQ;in float vCv;uniform sampler2D tBd,tBk,tBm;uniform vec4 uSp,uGd;uniform vec3 uAx;     // uSp.x = how fast the wheel turns, rad/s; uAx = to the right of the bike, in the world
float pw;vec3 dX,dY,gX,gY;     // size of a pixel on the surface, set first thing in the shader
// turned metal: the light of the sun gathers in two fans across a disc. e = from its centre outwards, in the frame of the part
float fan(vec3 e){vec3 t=vec3(0.,-e.z,e.y);float d=dX.y*dY.z-dX.z*dY.y;if(abs(d)<1e-13)return .4;vec3 w=normalize(gX*(t.y*dY.z-t.z*dY.y)/d+gY*(dX.y*t.z-dX.z*t.y)/d);float h=dot(w,normalize(normalize(-vP)+uSunD));return exp(-h*h*22.);}
vec4 tri(vec3 p,vec3 q,float k){vec3 w=pow(abs(q),vec3(6.));w/=w.x+w.y+w.z;p*=k;return texture(tBd,p.zy)*w.x+texture(tBd,p.xz+.37)*w.y+texture(tBd,p.xy+.71)*w.z;}
float spr(vec3 p,vec3 q){vec3 w=pow(abs(q),vec3(8.));w/=w.x+w.y+w.z;p*=4.;return texture(tBm,p.zy).r*w.x+texture(tBm,p.xz+.37).r*w.y+texture(tBm,p.xy+.71).r*w.z;}
// decal: rectangle r (x,y,w,h in pixels of a 2048x1024 sheet, y down), m = place on it in metres from its middle, z = its size in metres
float dcm(vec2 m,vec2 z,vec4 r,vec2 gx,vec2 gy){vec2 u=m/z+.5;if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))return 0.;vec2 s=vec2(r.z,r.w)/vec2(2048.,1024.)/z;return textureGrad(tBk,vec2((r.x+u.x*r.z)/2048.,1.-(r.y+(1.-u.y)*r.w)/1024.),gx*s,gy*s).r;}
float dcl(vec3 p,vec3 c,vec3 a,vec3 b,vec2 z,vec4 r){return dcm(vec2(dot(p-c,a),dot(p-c,b)),z,r,vec2(dot(dX,a),dot(dX,b)),vec2(dot(dY,a),dot(dY,b)));}
// lettering around the wheel: q = (angle, radius), centre angle a0, arc length and height in metres
float arc(vec2 q,float a0,float rm,vec2 z,vec4 r,float s){float a=mod(q.x*s-a0+PI,2.*PI)-PI;vec2 u=vec2(a*rm,q.y-rm)/z+.5;if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))return 0.;vec2 k=vec2(r.z,r.w)/vec2(2048.,1024.);float g=pw*.8;return textureGrad(tBk,vec2((r.x+u.x*r.z)/2048.,1.-(r.y+(1.-u.y)*r.w)/1024.),vec2(max(g,uSp.x*.0085*rm)/z.x*k.x,0.),vec2(0.,g/z.y*k.y)).r;}
float aa(float d){return clamp(.5-d/pw,0.,1.);}
float seg(vec2 p,vec4 s){vec2 a=p-s.xy,b=s.zw-s.xy;float t=sat(dot(a,b)/dot(b,b));return length(a-b*t)+.0004*smoothstep(.3,.5,abs(t-.5));}
const vec3 DU=vec3(.250,.200,.142),DR=vec3(.178,.127,.082),MU=vec3(.092,.064,.041),WH=vec3(.66,.61,.51);
const vec3 U_=vec3(${x.axis}),H_=vec3(${x.H0}),FA_=vec3(${x.FA}),RA_=vec3(${x.R}),BB_=vec3(${x.BB}),BE=vec3(${x.be}),BG=vec3(${x.bg}),PC=vec3(${x.pc}),PU=vec3(${x.pu}),PN=vec3(${x.pn}),PF_=vec3(0.,.438,-.899),E2=vec3(0.,.7059,.7083);
const vec4 SC[9]=vec4[9](vec4(.132,.402,.094,.424),vec4(.105,.396,.066,.405),vec4(.150,.445,.168,.470),vec4(.020,.505,-.012,.520),vec4(.352,.386,.398,.379),vec4(.300,.396,.327,.384),vec4(.430,.377,.452,.384),vec4(.205,.372,.186,.352),vec4(.236,.560,.252,.588));     // knocks of a hard life: (z,y) from, to
// what the bike mirrors: the sky, and below it the wall it rides on - sunny stone, the parapets left and right, its own shadow. (the sky map of the core is small and its lower half is woodland)
vec3 refl(vec3 d,float r){float a=dot(d,uAx),h=.20*a*a,w=.008+r*r*.9+fwidth(d.y)*.6,g=smoothstep(h+w,h-w,d.y);vec3 up=env(vec3(0.,1.,0.),.83),su=sunAt(uCamW.y),fl=vec3(.285,.245,.195)*(su*uSunD.y*.62+up)*mix(1.,.62,smoothstep(.35,1.,-d.y)),wl=vec3(.265,.225,.175)*(su*sat(dot(uAx,uSunD)*-sign(a))*.55+up*.75);
 return mix(env(normalize(vec3(d.x,max(d.y,h*.5+.02+r*.4),d.z)),r),mix(fl,wl,smoothstep(-.22-w,.02,d.y)*smoothstep(.15,.6,abs(a))),g);}
`
const FR = (x) => `dX=dFdx(vR);dY=dFdy(vR);gX=dFdx(vP);gY=dFdy(vP);pw=max(length(dX),length(dY))+1e-6;int m=int(vM.x+.5),B=int(vM.w+.5);vec3 p=vR,q=normalize(vQ),V_=normalize(-vP);float oc=vM.y,wr=vM.z,D=length(vP),nv=sat(dot(N,V_)),sd=p.x>0.?1.:-1.,near=smoothstep(.0016,.0005,pw);
if(vCv<.97&&ign(gl_FragCoord.xy)>vCv)discard;
bool wh=B>17;float bs=smoothstep(6.,18.,uSp.x);vec4 k=tri(p,q,4.),k2=tri(p*1.0+.13,q,11.);float up=wh?.35:smoothstep(.0,.95,q.y),low=wh?.6:smoothstep(.95,.30,p.y),inn=sat(-q.x*sd);
float dust=(.05+.42*up*up+.14*low)*(.55+.75*smoothstep(.25,.85,k.g*.7+k2.g*.3))+(1.-oc)*.38*low,sc=max(k.r*1.6,k2.r*.8)*near,c=0.,bh=0.;
// ---- where the wheels throw the dirt: c = share of the surface that is covered
if(B==0){float nn=dot(q,E2),l=length(p.yz-BB_.yz);if(p.z<.19&&dot(p-vec3(0.,.565,-.04),E2)<.045)c=smoothstep(.10,-.75,nn)*(.10+.75*smoothstep(.46,.16,l));c=max(c,.46*smoothstep(.20,.04,l)*sat(1.05-q.y));if(p.z>.16)c=max(c,smoothstep(.15,.85,q.z)*smoothstep(.74,.40,p.y)*.62);}
else if(B==1)c=.10+.40*smoothstep(.46,.26,p.z)+.42*inn+.10*sat(-q.y);else if(B==2)c=.05+.42*inn+.16*sat(q.z);else if(B==3)c=.06+.2*sat(q.z);
else if(B==8){c=.02+.50*sat(q.z*.85+.15)*smoothstep(.74,.42,p.y)+.34*inn*smoothstep(.74,.50,p.y)+.26*smoothstep(.50,.36,p.y);if(m==2){vec3 o=normalize(p-FA_);c=mix(.10,.78,smoothstep(.0,-.5,dot(q,vec3(0.,o.yz))));}}
else if(B==9)c=.20;else if(B==10||B==11)c=.16;else if(B<7)c=.05;
if(m==17)c*=.2;
vec3 bas=vec3(.02);float glo=1.;
if(m==0||m==16){ // paint under clear coat
 float w=0.;ro=.28;cc=1.;met=.52;
 if(m==0){
  if(B==0){float s=p.z*.85-p.y*.53;float b1=aa(s+.628),b2=aa(abs(s+.608)-.0050),b3=aa(abs(s+.592)-.0017);w=max(b1,max(b2,b3));
   vec3 o=p-vec3(0.,.565,-.040);float v=dot(o,E2);v*=1.+.40*pow(min(abs(v)/.031,1.3),6.);vec2 mm=vec2(dot(o,vec3(0.,.7083,-.7059))*sd,v);float t=q.x*sd>.12?dcm(mm,vec2(.268,.0455),vec4(0.,0.,1408.,256.),dFdx(mm),dFdy(mm)):0.;w=max(w,t);
   t=dcl(p,vec3(0.,.8020,-.045),vec3(0.,.3950,-.9187)*sd,vec3(0.,.9187,.3950),vec2(.150,.0300),vec4(1408.,0.,640.,128.))*smoothstep(.35,.55,q.x*sd);w=max(w,t);
   float hb=dcl(p,vec3(0.,.8950,-.372),vec3(-1.,0.,0.),U_,vec2(.040,.040),vec4(640.,576.,384.,384.))*step(.4,-q.z);w=mix(w,0.,hb);
   float z2=p.z*.4055+p.y*.914;w=max(w,aa(abs(z2-.735)-.0070)*step(.24,p.z)*step(.55,p.y));}
  else{w=B==1?aa(abs(p.z-.505)-.006)+aa(abs(p.z-.523)-.0018):aa(p.z-.372);w=max(w,B==1?dcl(p,vec3(0.,.3765,.405),vec3(0.,.0,-1.)*sd,vec3(0.,1.,0.),vec2(.110,.0190),vec4(1408.,128.,440.,128.))*smoothstep(.45,.7,q.x*sd):0.);w=sat(w);}
  vec3 rd=vec3(.235,.0052,.0040)*(.62+.38*smoothstep(.10,.75,nv));if(pw<.0004)rd*=1.+(h31(floor(p*3300.))-.5)*1.1*smoothstep(.0004,.00015,pw);bas=mix(rd,WH,w);met*=1.-w;
  // rubber guards: under the down tube, on top of the right chain stay
  float g=0.;if(B==0){float nn=dot(q,E2),of=dot(p-vec3(0.,.565,-.033),E2);g=smoothstep(-.60,-.64,nn)*(1.-aa(p.z+.03))*step(of,.0);}
  else if(B==1&&p.x>0.)g=smoothstep(.50,.56,q.y)*aa(abs(p.z-.36)-.095);
  // deliberate knocks: long scratches with a pale edge, down to the dark laminate in the middle
  float ks=0.,kd=0.;for(int i=0;i<9;i++){if((i&1)==(sd>0.?1:0)&&i!=4&&i!=0)continue;float d=seg(p.zy,SC[i])+(k2.a-.5)*.0005;ks=max(ks,aa(d-.00075));kd=max(kd,aa(d-.00032));}ks*=step(.35,abs(q.x))*(1.-g);
  bas=mix(bas,vec3(.40,.31,.28),ks*.75);bas=mix(bas,vec3(.03),ks*kd*.8);cc*=1.-ks;ro+=ks*.25;met*=1.-ks;bh-=ks*.00008;
  if(g>0.){bas=mix(bas,vec3(.018),g);cc*=1.-g;met*=1.-g;ro=mix(ro,.62,g);bh-=g*.0006*smoothstep(.2,.8,abs(fract(p.z*62.)-.5)*2.);}
 }else{bas=vec3(.0105,.0105,.0115);met=0.;if(B==8){float a=atan(dot(p-FA_,PF_)-(${x.FLO}),abs(p.x)-${x.FL}),h=dot(p-FA_,U_);vec2 mm=vec2((.215-h)*sd,(a-.22)*.0216),gx=vec2(-dot(dX,U_)*sd,1.),gy=vec2(-dot(dY,U_)*sd,1.);gx.y=length(dX)*.7;gy.y=length(dY)*.7;float t=dcm(mm,vec2(.190,.0350),vec4(0.,256.,1040.,192.),gx,gy);t=max(t,aa(abs(h-.3340)-.0016));bas=mix(bas,WH,t);}}
 bas=mix(bas,bas*.6+vec3(.10,.085,.075),sc*.5);cc*=1.-.4*sc;ro+=sc*.2;
}else if(m==1){bas=vec3(.027,.027,.029);met=.45;ro=.33+.08*k2.a;bas=mix(bas,vec3(.34,.33,.32),wr*wr*.16+sc*.35);if(B==7||B==1||B==9||B==8)cc=.25;}
else if(m==2){bas=vec3(.0165);ro=.50+.10*k2.a;bh=k2.a*.00006*near;}
else if(m==3){float r=length(p.yz),x=abs(p.x);bas=vec3(.0170,.0165,.0160);float tp=smoothstep(.0008,.0042,length(vec2(p.x/.0302,(r-.3375)/.0282))*.0292-.0292);dust=.30+.40*k.g;bas=mix(vec3(.125,.092,.060)*(.6+.7*k.g),bas,smoothstep(.0,.60,tp));bas=mix(bas,vec3(.085,.070,.052),smoothstep(.75,1.,tp)*(.10+.34*k2.g));ro=.86;c=.42*(1.-tp);dust*=.35;bh=k2.g*.0002*near;}
else if(m==4){float r=length(p.yz),a=atan(-p.z,p.y),e=smoothstep(.326,.3565,r);vec3 tan_=mix(vec3(.355,.215,.106),vec3(.275,.162,.080),k.g*.7+k2.g*.3);float th=(sin((a*.34+r)*2600.)+sin((a*.34-r)*2600.))*.25*(1.-smoothstep(.00025,.0008,pw));tan_*=1.+.10*th;bh=th*.00006*(1.-smoothstep(.0002,.0005,pw));
 float bl=max(1.-smoothstep(.3222,.3230,r),smoothstep(.3515,.3530,r));float t=max(arc(vec2(a,r),.0,.3370,vec2(.250,.0150),vec4(0,448.,820.,128.),sd),arc(vec2(a,r),PI,.3370,vec2(.250,.0150),vec4(0,448.,820.,128.),sd));for(int i=0;i<2;i++){float h=float(i)*2.-1.;t=max(t,max(arc(vec2(a,r),1.571*h,.3350,vec2(.300,.0138),vec4(820.,448.,990.,128.),sd),arc(vec2(a,r),1.571*h+.60,.3350,vec2(.056,.0140),vec4(1808.,448.,182.,128.),1.)));}
 t=mix(t,.17*(1.-smoothstep(.0045,.0085,abs(r-.3362))),smoothstep(6.,16.,uSp.x));bl=max(bl,t);bas=mix(tan_,vec3(.021),bl);bh+=(t*.00022*(1.-bs)+(1.-smoothstep(.0,.0006,abs(r-.3250)))*.0003)*(1.-smoothstep(.0002,.0006,pw));ro=.80;
 bas=mix(bas,vec3(.145,.106,.070)*(.8+.4*k.g),.10+.12*k2.g+e*(.40+.34*k.g));dust=dust*.6;c=.06+.46*e*e;}
else if(m==5){bas=vec3(.64,.36,.135);met=1.;ro=.13+.05*k2.a;cc=.3;dust*=.25;float t=dot(p-H_,U_);float dr=smoothstep(-.300,-.326,t)*smoothstep(.2,.8,k.g);bas=mix(bas,DU,dr*.35);ro+=dr*.25;}
else if(m==6){bas=vec3(.50,.49,.47);met=1.;ro=.26+.2*k2.g;bas*=mix(.45,1.,oc);c*=.5;}
else if(m==7){float r=length(p.yz),a=atan(-p.z,p.y);float ed=.0992+.0008*sin(a*36.)*(1.-bs),in_=.0800+.0022*sin(a*18.)*(1.-bs);float c1=max(r-ed,in_-r);
 float am=mod(a+(r-.02)*7.5,2.*PI/9.)-PI/9.;float ar=max(abs(am)*r-(.0032+.030*max(0.,r-.066))*(1.-bs)+bs*.004,r-in_-.003);c1=min(c1,max(ar,.028-r));c1=min(c1,max(r-.0335,-.001));
 for(int i=0;i<3;i++){float rr=.0845+.0050*float(i),n=36.,o=float(i)*.42;float ah=(fract(a/6.2832*n+o)-.5)*6.2832/n*rr;c1=max(c1,.0021*(1.-bs)-length(vec2(ah,r-rr))-bs*.01);}
 if(c1>0.)discard;float tk=smoothstep(.0790,.0805,r);bas=mix(vec3(.045),vec3(.56,.54,.51)*(1.-.18*bs),tk);bas*=mix(1.,.62+.85*fan(vec3(0.,p.yz)/r),tk);met=mix(.5,1.,tk);ro=mix(.45,.27,tk);bh=tk*n2(vec2(r*5200.,a*3.))*.00003*near;dust*=.25;}
else if(m==8){float r=length(p.yz-RA_.yz);float g=.35*k.g+.25*k2.a;float ci=clamp(floor((p.x-.0325)/.0033+.5),0.,11.);float cn[12]=float[12](51.,44.,38.,33.,28.,24.,21.,18.,16.,14.,12.,10.);float e_=cn[int(ci)]*.0020213-r,aw=atan(p.y-RA_.y,p.z-RA_.z);float sl=smoothstep(.0050,.0056,e_)*smoothstep(.30,.36,abs(fract(aw*cn[int(ci)]/25.13)-.5))*step(ci,8.);float dk=sat((1.-oc)*.6+g*.25+.75*smoothstep(.0035,.0080,e_)+.6*smoothstep(.7,.2,abs(q.x))+sl);bas=mix(vec3(.52,.50,.47),vec3(.045,.037,.028),dk);met=1.-.4*g;ro=.30+.2*g;if(r<.0175)bas*=.4;dust*=.5;if(q.x>.8)bas*=.62+.65*fan((p-RA_)/r);
 if(q.x<-.3&&q.x>-.97&&r>.0175){float s=fract((p.x-.0325)/.0033+.5),b=abs(s-.5),h=smoothstep(.30,.36,abs(fract(aw*1.9099+floor((p.x-.0325)/.0033+.5)*.37)-.5))*smoothstep(.42,.36,b);bas=vec3(.58,.56,.53)*mix(.25,1.,smoothstep(.5,.40,b))*mix(1.,.10,h);oc=max(oc,.55);ro=.42;met=1.-.5*h;c=.12;}     // the machined dome that carries the cogs, seen through the wheel
 float fr=smoothstep(.0022,.0052,pw);bas=mix(bas,bas*.3+vec3(.10,.095,.087),fr);ro=mix(ro,.5,fr);oc=mix(oc,.5,fr);N=normalize(N+V_*2.*fr);}     // teeth smaller than a pixel: one calm grey instead of glitter
else if(m==9){bas=vec3(.0175,.0170,.0170);ro=.62;float gw=length(vec2(dFdx(wr),dFdy(wr)))/pw+1e-4,x=abs(p.x);     // wr runs across the cover: 0 middle, .5 edge of the top, 1 lip
 if(q.y>-.35&&wr<.97){bh=k2.a*.00012*near;float st=abs(wr-.33)/gw;float pn=smoothstep(.325,.335,wr);bas=mix(bas,vec3(.028,.027,.027),pn);float f1=1.-smoothstep(.0004,.0012,pw);bh-=.0007*(1.-smoothstep(.0,.0016,st))*f1;bas*=1.-.5*(1.-smoothstep(.0,.0018,st));float s2=step(.45,fract((p.z*.9+x*.5)*250.))*(1.-smoothstep(.0005,.0010,abs(st-.0026)));bas=mix(bas,vec3(.42,.020,.014),s2*f1);
  float wn=exp(-dot(vec2((x-.034)/.020,(p.z-.405)/.032),vec2((x-.034)/.020,(p.z-.405)/.032)));ro-=.20*wn;bas*=1.-.25*wn;
  float t=dcl(p,vec3(0.,.80,.4330),vec3(1.,0.,0.),vec3(0.,.0,-1.),vec2(.052,.0100),vec4(1024.,576.,480.,128.));bas=mix(bas,WH,t*step(.3,q.y)*.85);}else{bas=vec3(.014);ro=.50;}dust*=.55;c=p.z>.44&&q.z>.3?.14:.0;}
else if(m==10){vec3 e=vec3(BE.x*sd,BE.yz),g_=vec3(BG.x*sd,BG.yz);vec3 c_=vec3(.36*sd,1.02,-.34),d=p-c_;float u=dot(d,e);vec3 w_=d-e*u;vec3 f_=cross(e,g_)*sd;float a=atan(dot(w_,g_),dot(w_,f_));float r1=smoothstep(.25,.75,abs(fract(u*150.)-.5)*2.),kn=smoothstep(.18,.40,abs(fract((u*170.+a*4.775*.5))-.5))*smoothstep(.18,.40,abs(fract((u*170.-a*4.775*.5))-.5));float sel=step(0.,cos(a+.6));bh=mix(r1*.0012,kn*.0014,sel)*smoothstep(4.,1.2,D);bas=vec3(.0190)*(1.+.25*bh/.0012);ro=.80;c=0.;dust*=.7;}
else if(m==11){bas=vec3(.0135);ro=.34;cc=.25;c*=.4;}
else if(m==12){bas=WH*1.02;ro=.36;float f=dot(q,PN);vec2 u=vec2(-dot(p-PC,vec3(1.,0.,0.))/.150,dot(p-PC,PU)/.116)+.5;float g=pw/.15*.3125;vec4 t=textureGrad(tBk,vec2(u.x*640./2048.,1.-(576.+(1.-u.y)*448.)/1024.),vec2(g,0.),vec2(0.,g*1.3));
 float sl=1e3;for(int i=0;i<4;i++){vec2 o=vec2((abs(p.x)-${x.TX}),dot(p-PC,PU)-(${x.bu})-(i<2?1.:-1.)*${x.TS});sl=min(sl,length(max(abs(o)-vec2(.0022,.0005),0.))-.0011);}
 if(f>0.){bas=mix(bas,vec3(.45,.016,.012),t.g);bas=mix(bas,vec3(.012),t.r);tr=vec3(.040,.037,.030);}
 else{float fl=abs(fract(p.x*250.)-.5)*2.,ff=1.-smoothstep(.0008,.0022,pw);bas=mix(WH*.92,WH*.80,smoothstep(.55,.95,fl)*ff+.5*(1.-ff));bas*=mix(vec3(1.),vec3(.80,.62,.58),t.g);bas*=1.-.42*t.r;bh=.0003*smoothstep(.6,1.,fl)*ff;ro=.50;tr=vec3(.090,.082,.064)*(1.-.75*t.r)*mix(vec3(1.),vec3(.9,.25,.2),t.g);}
 bas*=1.-.85*aa(sl);dust*=1.1;c=.07;ro+=.2*k.g;}
else if(m==13){float r=length(p.yz),a=atan(-p.z,p.y);bas=vec3(.0125);ro=.38;cc=.4;if(abs(p.x)>.0140){float t=0.;for(int i=0;i<3;i++)t=max(t,arc(vec2(a,r),float(i)*2.0944+.35,.3030,vec2(.300,.0165),vec4(1024.,256.,1000.,192.),sd));t=mix(t,.035,smoothstep(5.,13.,uSp.x));if(r>.3125||r<.2945)t=0.;bas=mix(bas,WH,t);}dust=dust*.30+.06*k.g+.12*smoothstep(.306,.318,r)*k.g;c=.03+.14*smoothstep(.300,.318,r);}
else if(m==14){bas=vec3(.055);met=.8;ro=.30;dust*=.5;c=0.;}
else if(m==17){bas=vec3(.62,.34,.115);met=1.;ro=.24+.08*k2.a;bas=mix(bas,bas*.4+.2,sc*.4);if(wh)c=.0;}
else if(m==18){bas=WH*.96;ro=.34;cc=.7;bas=mix(bas,vec3(.10),sc*.5);}
else if(m==19){bas=vec3(.022);met=.3;ro=.42;bas=mix(bas,vec3(.42,.41,.40),sat(wr*wr*.34+sc*.8+smoothstep(.70,.95,k2.g)*step(.6,abs(q.y))*.25));}
else if(m==20){bas=mix(vec3(.46,.45,.43),vec3(.055,.045,.035),sat(.35-abs(q.x))*1.6);met=.9;ro=.33;dust=0.;c=0.;float rv=length(vec2(p.y,mod(p.z+.00635,.0127)-.00635));if(abs(p.x)>.0033){bas*=1.-.75*smoothstep(.0005,.0002,abs(rv-.0020));bh=.0004*smoothstep(.0021,.0017,rv);}float fr=smoothstep(.0022,.0052,pw);bas=mix(bas,vec3(.17,.16,.148),fr);bh*=1.-fr;ro=mix(ro,.5,fr);oc=mix(oc,.6,fr);N=normalize(N+V_*1.5*fr);}
dust=sat(dust);bas=mix(bas,DU*(.75+.5*k2.g),dust*(m==0||m==16||m==1?.24:m==13?.16:.34));cc*=1.-.65*smoothstep(.10,.55,dust);ro=mix(ro,.85,dust*.55);met*=1.-dust*.6;
if(c>.012&&m!=14){float f=spr(p,q),mt=smoothstep(1.-c-.05,1.-c+.035,f),e=sat((f-1.+c)/max(.12,c*.6));bas=mix(bas,mix(DR,MU,e*(.35+.5*k2.g))*(.75+.5*k.g),mt);ro=mix(ro,.93,mt);met*=1.-mt;cc*=1.-mt;if(m!=3)bh+=.0008*smoothstep(1.-c-.04,1.-c+.16+c*.3,f)*(.7+.3*k2.g)*(1.-smoothstep(.0006,.0018,pw));}
alb=bas;ao=oc;ro=clamp(ro,.06,1.);N=normalize(bump(N,vP,bh));
// ---- put refl() in the place of the sky map, for the soft, the mirrored and the clear-coat part of the ambient light
#ifndef DEPTH
{float nw=max(.03,dot(N,V_)),r5=pow(1.-nw,5.),so=sat(pow(nw+ao,exp2(-16.*ro-1.))-1.+ao);vec3 F0=mix(vec3(.04),alb,met),Fe=F0+(max(vec3(1.-ro),F0)-F0)*r5,R=reflect(-V_,N);emi=(refl(R,ro)-env(R,ro))*Fe*so+alb*(1.-met)*ao*(refl(N,.83)-env(N,.83));if(cc>0.){float f=.04+.96*r5;emi=emi*(1.-f*cc)+cc*f*so*(refl(R,.05)-env(R,.05));
 float nl=dot(N,uSunD);vec3 h=normalize(uSunD+V_);float s=nl>0.?ggx(sat(dot(N,h)),nw,max(nl,1e-3),.034)*PI*(.04+.96*pow(1.-sat(dot(h,V_)),5.))*nl:0.;if(s>.004)emi+=cc*min(s,8.)*sunAt(uCamW.y+vP.y)*shad(vP,G,ign(gl_FragCoord.xy));}}     // the sun in the lacquer: a tight streak along the tubes
#endif
`
// the spinning spokes and the arms of the discs: thin cones that only darken (or lighten) what is behind them. The picture keeps its distance channel and its signs, therefore it multiplies: colour x M
const HV = `uniform vec4 uSp;out vec3 vO,vW;flat out mat3 vA;void main(){vO=position;vA=mat3(modelMatrix);vW=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;gl_Position=uSp.x<4.?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const HF = `precision highp float;in vec3 vO,vW;flat in mat3 vA;uniform vec4 uSp;uniform vec3 uSunD;layout(location=0) out vec4 o;
float box(float x,float h,float b){return clamp((h+b-abs(x))/(2.*min(h,b)),0.,1.)*min(1.,h/b);}
void main(){float r=length(vO.yz),a=atan(-vO.z,vO.y),bs=smoothstep(5.,15.,uSp.x),B=max(.5*uSp.x*uSp.z,.004),av=smoothstep(.16,.36,B)*.6+.4*smoothstep(14.,40.,uSp.x);float M=1.;vec3 H=normalize(uSunD-normalize(vW));
if(vO.x<-.036){float x=mod(a+(r-.02)*7.5,.69813)-.34907,h=(.0032+.030*max(0.,r-.066))/r;M=1.-bs*mix(box(x,h,max(B,.02)),h/.34907,av)*.88;}
else{float sd=vO.x>0.?1.:-1.,sn=.02753/r,cs=sqrt(max(0.,1.-sn*sn)),f=1.4757-acos(min(1.,sn)),h=.00107/(r*max(cs,.25));for(int i=0;i<2;i++){float s=float(i)*2.-1.,ph=sd>0.?(i==0?0.:.3927):(i==0?.19635:.58905),x=mod(a-ph-s*f+.3927,.7854)-.3927,c=mix(box(x,h,B),h/.3927,av)*bs;
 vec3 e=vec3(0.,vO.yz)/r,t=vec3(0.,-e.z,e.y)*-1.,dr=normalize(vA*(e*cs-t*sn*s-vec3(sd*.1,0.,0.)));float g=dot(dr,H);M*=1.-min(c*1.9,.75)*(1.-.10-1.9*exp(-g*g*420.));}M=mix(1.,M,smoothstep(.030,.040,r));}
o=vec4(vec3(M),1.);}`
export async function build({K,R,wheelMov=false}={}) {   // wheelMov: give the wheels their own motion vectors (only if the motion blur of the core respects depth)
  const[g,tBd,tBk,tBm] = await Promise.all([glb('assets/rider/bike.glb'),image('assets/rider/bike_d.webp', false),image('assets/rider/bike_k.webp', false),image('assets/rider/bike_m.webp', false)]),
    j = g.j, e = j.extras, BN = e.bones, f3 = a => a.map(v => v.toFixed(6)).join()
  const con = {};
  for (const k of['axis','H0','FA','R','BB','be','bg','pc','pu','pn']) con[k] = f3(e[k]);
  for (const k of['FLO','FL','TX','TS','bu']) con[k] = e[k].toFixed(6)
  // ---- one buffer for the whole bike, one for a wheel
  const merge = L => {
    let n = 0, t = 0;
    for (const l of L) {
      n += l.p.length/4*l.c;
      t += l.i.length*l.c
    }
    const P = new Float32Array(n*3), N = new Int8Array(n*4), M = new Uint8Array(n*4), B = new Uint8Array(n*4), I = new(n > 65535 ? Uint32Array : Uint16Array)(t);
    let o = 0, q = 0;
    for (const l of L) {
      const m = l.p.length/4, s = l.s/32767, b = BN.indexOf(l.b);
      for (let c = 0;c < l.c;c++) {
        for (let i = 0;i < m;i++) {
          const a = (o+i)*3, k = (o+i)*4;
          P[a] = l.p[i*4]*s+l.t[0];
          P[a+1] = l.p[i*4+1]*s+l.t[1];
          P[a+2] = l.p[i*4+2]*s+l.t[2]+c*.0254;
          B[k] = b;
          if (l.w) {
            B[k+1] = l.w[i*4];
            B[k+2] = l.w[i*4+1]
          }
        }
        N.set(l.n, o*4);
        M.set(l.m, o*4);
        for (let i = 0;i < l.i.length;i++) I[q+i] = l.i[i]+o;
        o += m;
        q += l.i.length
      }
    }
    const G = new T.BufferGeometry;
    G.setAttribute('position', new T.BufferAttribute(P,3));
    G.setAttribute('normal', new T.BufferAttribute(N,4,true));
    G.setAttribute('aM', new T.BufferAttribute(M,4));
    G.setAttribute('aB', new T.BufferAttribute(B,4));
    G.setIndex(new T.BufferAttribute(I,1));
    return G
  }
  const A = [], W = [], Hz = [];
  const prs = (n,b,t) => j.meshes[n.mesh].primitives.map(p => ({
    b,t,s:n.scale[0],c:1,p:g.acc(p.attributes.POSITION),n:g.acc(p.attributes.NORMAL),m:g.acc(p.attributes._M),
    w:p.attributes._W !== undefined ? g.acc(p.attributes._W) : null,i:g.acc(p.indices)
  }))
  // ---- chain: closed path around ring, cassette and the two jockey wheels, in the plane (y,z)
  const PA = Array.from({length:NS}, () => new T.Vector4), uCn = val(new T.Vector4(0,1,1,0));
  let nL = 0
  const path = (C,first) => {
    const S = [];
    let L = 0;
    for (let i = 0;i < 4;i++) {
      const a = C[i], b = C[(i+1)%4], cx = b[0]-a[0], cy = b[1]-a[1], c = Math.hypot(cx, cy),
        be = Math.atan2(cy, cx)+Math.asin(-(b[3]*b[2]-a[3]*a[2])/c), dx = Math.cos(be), dy = Math.sin(be), nx = dy, ny = -dx;
      S.push({p:[a[0]+a[3]*a[2]*nx,a[1]+a[3]*a[2]*ny],q:[b[0]+b[3]*b[2]*nx,b[1]+b[3]*b[2]*ny],d:[dx,dy],an:be})
    }
    const G = [];
    for (let i = 0;i < 4;i++) {
      const s = S[i], n = S[(i+1)%4], b = C[(i+1)%4], l = Math.hypot(s.q[0]-s.p[0], s.q[1]-s.p[1]);
      G.push({l,line:s});
      let w = (n.an-s.an)*b[3];
      w = ((w%(2*Math.PI))+2*Math.PI)%(2*Math.PI);
      G.push({l:w*b[2],c:b,a0:Math.atan2(s.q[1]-b[1], s.q[0]-b[0])});
    }
    for (const q of G) L += q.l;
    let k = 0, o = 0;
    for (let i = 0;i < NS;i++) {
      const t = i/NS*L;
      while (k < G.length-1 && t > o+G[k].l) {
        o += G[k].l;
        k++
      }
      const q = G[k], f = t-o;
      let u, v, du, dv;
      if (q.line) {
        u = q.line.p[0]+q.line.d[0]*f;
        v = q.line.p[1]+q.line.d[1]*f;
        [du,dv] = q.line.d
      } else {
        const a = q.a0+q.c[3]*f/q.c[2];
        u = q.c[0]+q.c[2]*Math.cos(a);
        v = q.c[1]+q.c[2]*Math.sin(a);
        du = -Math.sin(a)*q.c[3];
        dv = Math.cos(a)*q.c[3]
      }
      PA[i].set(v, -u, dv, -du)
    }
    return L
  // u = forward = -z
  }
  const P = (k) => e[k], J1 = e.piv.jockeyU, J2 = e.piv.jockeyD, rr = e.RR, rc = e.RC, rj = .0265
  const cir = (p,r,s) => [-p[2],p[1],r,s];
  nL = Math.round(path([cir(e.BB, rr, -1),cir(J2, rj, -1),cir(J1, rj, 1),cir(e.R, rc, -1)])/.0254)*2
  for (const n of j.nodes) {
    const pr = prs(n, n.name == 'wheel' || n.name == 'haze' ? 'wheelF' : n.name, n.name == 'wheel' || n.name == 'haze' ? [0,0,0] : n.translation);
    if (n.name == 'wheel') W.push(...pr);
    else if (n.name == 'haze') Hz.push(...pr); else {
      if (n.name == 'chain') pr[0].c = nL/2;
      A.push(...pr)
    }
  }
  const cv = R?.domElement || globalThis.document?.querySelector('canvas'), uB = Array.from({length:20}, () => new T.Matrix4),
    shared = {uB:val(uB),uPa:val(PA),uCn,tBd:val(tBd),tBk:val(tBk),tBm:val(tBm),uAx:val(new T.Vector3(1,0,0))},
    FR_ = FR(con),
    mk = () => mat({vdecl:VD,vert:VS(con),decl:FD(con),frag:FR_,uni:{...shared,uSp:val(new T.Vector4(0,2/900,.0085,0)),uGd:val(new T.Vector4(0,1,0,1))}})
  const root = new T.Group;
  root.name = 'bike';
  const mm = mk(), body = new T.Mesh(merge(A),mm);
  body.name = 'bikeBody';
  body.frustumCulled = false;
  body.matrixAutoUpdate = false;
  body.userData.casc = 3;
  root.add(body)
  const gw = merge(W);
  gw.boundingSphere = new T.Sphere(new T.Vector3,.38);
  const gh = merge(Hz);
  gh.boundingSphere = gw.boundingSphere;
  const wheel = n => {
      const w = new T.Mesh(gw,mk());
      w.name = n;
      w.matrixAutoUpdate = false;
      w.userData.casc = 3;
      root.add(w);
      if (wheelMov && Pipe.mov.length < 7) Pipe.mov.push(w);
      const h = new T.Mesh(gh,new T.ShaderMaterial({
        glslVersion:T.GLSL3,uniforms:{uSp:w.material.uniforms.uSp,uSunD:U.uSunD},vertexShader:HV,fragmentShader:HF,
        side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.ZeroFactor,
        blendDst:T.SrcColorFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor
      }));
      h.name = n+'Haze';
      h.matrixAutoUpdate = false;
      h.userData.noShadow = true;
      h.renderOrder = 5;
      root.add(h);
      w.userData.haze = h;
      return w
    },
    wF = wheel('wheelF'), wR = wheel('wheelR')
  // ---- handles for the rider
  const H = n => {
      const o = new T.Object3D;
      o.name = n;
      o.matrixAutoUpdate = false;
      root.add(o);
      return o
    }, gL = H('gripL'),
    gR = H('gripR'), pL = H('pedalL'), pR = H('pedalR'), sa = H('saddle'), stO = H('steer'), lL = H('leverL'), lR = H('leverR'),
    bd = H('body'), fL = H('fingerL'), fR = H('fingerR')
  const basis = (x,o) => {
      const X_ = V(x).normalize(), Y = new T.Vector3(0,1,0).addScaledVector(X_, -X_.y).normalize(), Z = new T.Vector3().crossVectors(X_, Y);
      return new T.Matrix4().makeBasis(X_, Y, Z).setPosition(...o)
    },
    gr0 = basis(e.be, [.36,1.02,-.34]), gl0 = basis([e.be[0],-e.be[1],-e.be[2]], [-.36,1.02,-.34])
  // ---- linkage in the plane (y,z). A turn by a takes (y,z) to (y cos a - z sin a, y sin a + z cos a)
  const ang = (y,z) => Math.atan2(y, z), pv = e.PV, R0 = e.R, D0 = e.D, S0 = e.S, M0 = e.M, T0 = e.T, B0 = e.B, F0 = e.FA, ax = V(e.axis), h0 = V(e.H0),
    AR = Math.hypot(R0[1]-pv[1], R0[2]-pv[2]), a0 = ang(R0[1]-pv[1], R0[2]-pv[2]), lDS = Math.hypot(S0[1]-D0[1], S0[2]-D0[2]),
    lMS = Math.hypot(S0[1]-M0[1], S0[2]-M0[2]), lSh = Math.hypot(T0[1]-B0[1], T0[2]-B0[2]),
    aSh = ang(T0[1]-B0[1], T0[2]-B0[2]), SK = new T.Vector3(0,(T0[1]-B0[1])/lSh,(T0[2]-B0[2])/lSh)
  // CR = radius over the knobs; sink = how far the loaded tyre gives way (7.5 mm at sag, 18 mm at full travel), the shader flattens it by the same amount
  const m1 = new T.Matrix4, m2 = new T.Matrix4, m3 = new T.Matrix4, bm = new T.Matrix4, sm = new T.Matrix4, v1 = new T.Vector3,
    q1 = new T.Quaternion, CR = .3704, sink = s => s < .25 ? .030*s : .0075+.0145*(s-.25)
  // turn about x through p, then carry p to `to`
  const rot = (o,a,p,to=p) => {
    o.makeRotationX(a);
    const c = Math.cos(a), s = Math.sin(a);
    return o.setPosition(to[0]-p[0], to[1]-(p[1]*c-p[2]*s), to[2]-(p[1]*s+p[2]*c))
  }
  const abt = (o,axis,a,p) => {
    o.makeRotationAxis(axis, a);
    v1.copy(p).applyMatrix4(o);
    return o.setPosition(p.x-v1.x, p.y-v1.y, p.z-v1.z)
  }
  const ix = n => BN.indexOf(n), set = (n,par,m) => uB[ix(n)].multiplyMatrices(par, m), pt = [0,0,0], D1 = [0,0,0], S1 = [0,0,0],
    T1 = [0,0,0], Ra = [0,0,0], Fa = [0,0,0],
    turn = (o,p,c,a,to=c) => {
      const cs = Math.cos(a), s = Math.sin(a), y = p[1]-c[1], z = p[2]-c[2];
      o[0] = p[0];
      o[1] = to[1]+y*cs-z*s;
      o[2] = to[2]+y*s+z*cs;
      return o
    }
  const soft = (s,A) => s < .25 ? s : .25+A*Math.tanh((s-.25)/A)      // the last bit of travel is eaten up (front .74, rear .70 at full input): more, and the rear tyre would cut through the low saddle, the arch through the crown
  const lev = [V([e.bg[0],-e.bg[1],-e.bg[2]]),V(e.bg)], lp = [V(e.piv.leverL),V(e.piv.leverR)];
  const zero = {sf:.25,sr:.25,wf:0,wr:0,crank:0,steer:0,brake:0};
  let pwf, pwr, sF = 0, sR = 0, nf = 0;
  const fg = e.finger, fr0 = basis(e.be, fg), fl0 = basis([e.be[0],-e.be[1],-e.be[2]], [-fg[0],fg[1],fg[2]])
  function pose(r=zero,dt=0) {
    const sf = soft(r.sf ?? .25, .56), sr = soft(r.sr ?? .25, .50), hF = CR-sink(sf), hR = CR-sink(sr)
    const th = a0-Math.asin((R0[1]-pv[1]+.165*(sr-.25))/AR);
    turn(Ra, R0, pv, th);
    const tf = .170*(sf-.25);
    Fa[1] = F0[1]+ax.y*tf;
    Fa[2] = F0[2]+ax.z*tf
    // body: each axle as high as its tyre is, their middle over the origin
    const b = ang(Ra[1]-Fa[1], Ra[2]-Fa[2])-Math.asin((hR-hF)/Math.hypot(Ra[1]-Fa[1], Ra[2]-Fa[2]));
    pt[1] = (Ra[1]+Fa[1])/2;
    pt[2] = (Ra[2]+Fa[2])/2;
    rot(bm, b, pt, [0,(hF+hR)/2,0]);
    if (r.tail) bm.multiply(abt(m1,ax,r.tail,h0));
    uB[ix('frame')].copy(bm);
    bd.matrix.copy(bm)
    set('swingarm', bm, rot(m1, th, pv));
    turn(D1, D0, pv, th)
    // seat stay and rocker: S lies on two circles, take the point next to where it was
    {
      const dy = M0[1]-D1[1], dz = M0[2]-D1[2], d = Math.hypot(dy, dz), a = (lDS*lDS-lMS*lMS+d*d)/(2*d),
        h = Math.sqrt(Math.max(0, lDS*lDS-a*a)), y = D1[1]+dy*a/d, z = D1[2]+dz*a/d, y1 = y+dz*h/d, z1 = z-dy*h/d, y2 = y-dz*h/d,
        z2 = z+dy*h/d;
      if (Math.hypot(y1-S0[1], z1-S0[2]) < Math.hypot(y2-S0[1], z2-S0[2])) {
        S1[1] = y1;
        S1[2] = z1
      } else {
        S1[1] = y2;
        S1[2] = z2
      }
    }
    const ts = ang(S0[1]-D0[1], S0[2]-D0[2])-ang(S1[1]-D1[1], S1[2]-D1[2]), tr = ang(S0[1]-M0[1], S0[2]-M0[2])-ang(S1[1]-M0[1], S1[2]-M0[2]);
    set('seatstay', bm, rot(m1, ts, D0, D1));
    set('rocker', bm, rot(m1, tr, M0));
    turn(T1, T0, M0, tr)
    const tk = aSh-ang(T1[1]-B0[1], T1[2]-B0[2]), l = Math.hypot(T1[1]-B0[1], T1[2]-B0[2]);
    set('shockA', bm, rot(m1, tk, B0));
    set('shockB', bm, rot(m2, tk, T0, T1));
    const ks = (l-.0925)/(lSh-.0925)-1, y = SK.y, z = SK.z, c = y*B0[1]+z*B0[2]+.064;
    m3.set(1, 0, 0, 0, 0, 1+ks*y*y, ks*y*z, -ks*c*y, 0, ks*y*z, 1+ks*z*z, -ks*c*z, 0, 0, 0, 1);
    uB[ix('spring')].multiplyMatrices(bm, m1).multiply(m3)
    // fork and wheels
    abt(m1, ax, -(r.steer || 0)+(r.bars || 0)-(r.tail || 0), h0);
    sm.multiplyMatrices(bm, m1);
    uB[ix('steer')].copy(sm);
    stO.matrix.copy(sm).multiply(m2.makeTranslation(h0.x, h0.y, h0.z));
    set('forkLower', sm, m2.makeTranslation(0, ax.y*tf, ax.z*tf))
    // wheel speeds, smoothed. At speed every picture shows the knobs at another place within the blur of a real shutter: over a few pictures the edge of the tyre turns into a soft fringe
    if (dt > 0 && pwf !== undefined) {
      const k = 1-Math.exp(-dt*14);
      sF += (Math.min(90, Math.abs((r.wf || 0)-pwf)/dt)-sF)*k;
      sR += (Math.min(90, Math.abs((r.wr || 0)-pwr)/dt)-sR)*k
    }
    pwf = r.wf || 0;
    pwr = r.wr || 0;
    nf = (nf+.618034)%1;
    const px = 2/(cv?.height || 900)
    for (const[w,m,A,wa,sp,h]of[[wF,sm,Fa,r.wf || 0,sF,hF],[wR,bm,Ra,r.wr || 0,sR,hR]]) {
      const j = (nf-.5)*Math.min(.224, sp*.0085)*Math.min(1, Math.max(0, (sp-9)/12));
      w.matrix.copy(m).multiply(m1.makeRotationX(-(wa+j)).setPosition(0, A[1], A[2]));
      w.userData.haze.matrix.copy(m).multiply(m1.makeRotationX(-wa).setPosition(0, A[1], A[2]))
      const q = w.matrix.elements, u = w.material.uniforms;
      u.uSp.value.set(sp, px, .0085, 0);
      u.uGd.value.set(q[1], q[5], q[9], h)
    }
    mm.uniforms.uSp.value.y = px
    root.updateWorldMatrix(true, false);
    {
      const q = root.matrixWorld.elements;
      shared.uAx.value.set(q[0], q[1], q[2]).normalize()
    }
    // drive
    const cr = r.crank || 0;
    set('crank', bm, rot(m1, -cr, e.BB));
    for (const[o,n,p]of[[pL,'pedalL',e.piv.pedalL],[pR,'pedalR',e.piv.pedalR]]) {
      turn(pt, p, e.BB, -cr);
      pt[0] = p[0];
      rot(m1, -b, p, pt);
      set(n, bm, m1);
      o.matrix.multiplyMatrices(bm, m2.makeRotationX(-b).setPosition(pt[0], pt[1], pt[2]))
    }
    pt[0] = 0
    turn(T1, J1, pv, th);
    const j1 = [T1[0],T1[1],T1[2]];
    turn(T1, J2, pv, th);
    const L = path([cir(e.BB, rr, -1),cir(T1, rj, -1),cir(j1, rj, 1),cir(Ra, rc, -1)]);
    uCn.value.set(((cr*rr/L)%1+1)%1, 1/(nL*.0127), L/NS, 0);
    rot(m1, th, pv);
    m2.multiplyMatrices(bm, m1);
    set('cassette', m2, rot(m1, -cr*32/24, R0));
    set('jockeyU', m2, rot(m1, cr*32/14, J1));
    set('jockeyD', m2, rot(m1, -cr*32/14, J2))
    // hands and seat
    const bk = (r.brake || 0)*.22;
    set('leverL', sm, abt(m1, lev[0], bk, lp[0]));
    lL.matrix.copy(uB[ix('leverL')]).multiply(m2.makeTranslation(lp[0].x, lp[0].y, lp[0].z));
    set('leverR', sm, abt(m1, lev[1], bk, lp[1]));
    lR.matrix.copy(uB[ix('leverR')]).multiply(m2.makeTranslation(lp[1].x, lp[1].y, lp[1].z));
    fL.matrix.multiplyMatrices(uB[ix('leverL')], fl0);
    fR.matrix.multiplyMatrices(uB[ix('leverR')], fr0)
    gL.matrix.multiplyMatrices(sm, gl0);
    gR.matrix.multiplyMatrices(sm, gr0);
    sa.matrix.multiplyMatrices(bm, m1.makeTranslation(0, .80, .36))
    root.matrixWorldNeedsUpdate = true
  }
  pose();
  return{
    root,pose,grips:[gL,gR],pedals:[pL,pR],saddle:sa,steer:stO,levers:[lL,lR],fingers:[fL,fR],wheels:[wF,wR],
    body:bd,info:{tris:body.geometry.index.count/3+2*gw.index.count/3,links:nL}
  }
}
