// EVERYTHING THAT MOVES ON ITS OWN: leaves in the air and behind the tyres, flocks and eagles, dust, grit and brick chips, tyre tracks, motes in the sun.
// All motion is a formula of time in the vertex shaders; the processor only writes a few numbers when something is born. No garbage per frame.
import * as T from 'three'
import {mat,U,V3,COMMON,SUN} from './core.js'
import {image} from './tex.js'
import * as K from './track.js'
import {leaf as leafGeo,rng,clamp,mix,sm} from './plants_geo.js'
import {hw} from './plants_place.js'
// until the plants have measured the real tops
const topY = (s,sd) => {
  const p = K.parapet(s, sd);
  return p > 5 ? 0 : p
}
const val = v => ({value:v}), TAU = Math.PI*2, R = rng(777)
const GUST0 = `float gust(vec2 w){vec2 d=normalize(uWind.xy);float u=dot(w,d),v=dot(w,vec2(-d.y,d.x)),a=sin((u-11.*uT)/34.+1.7*sin(v/61.+uT*.05)),b=sin((u-14.*uT)/15.+1.3*sin(v/37.+2.)+.7),c=sin((u*.9+v*.3-9.*uT)/7.3+2.1*sin(v/23.));return smoothstep(.22,.96,.5+.25*a+.16*b+.09*c);}\n`
const inst = (g,n,at) => {
  const q = new T.InstancedBufferGeometry;
  if (g.ix) q.setIndex(g.ix);
  for (const k in g.at) q.setAttribute(k, g.at[k]);
  const o = {};
  for (const k in at) {
    const[w,dyn] = at[k], a = new T.InstancedBufferAttribute(new Float32Array(n*w),w);
    if (dyn) a.setUsage(T.DynamicDrawUsage);
    q.setAttribute(k, a);
    o[k] = a
  }
  q.instanceCount = n;
  q.boundingSphere = new T.Sphere(V3(),1e5);
  return[q,o]
}
const mesh = (g,m,name) => {
  const o = new T.Mesh(g,m);
  o.frustumCulled = false;
  o.matrixAutoUpdate = false;
  o.name = 'life_'+name;
  return o
}
// ================================================================== leaves in the air
const LEAFV = `in vec4 iA,iB;uniform vec3 uCamW;uniform vec4 uWind;out vec2 vL;
const vec2 LC[12]=vec2[12](vec2(0,0),vec2(1,0),vec2(2,0),vec2(3,0),vec2(0,0),vec2(3,1),vec2(6,0),vec2(7,0),vec2(5,7),vec2(6,7),vec2(1,0),vec2(5,0));
mat3 ax(vec3 a,float t){float c=cos(t),s=sin(t),k=1.-c;return mat3(c+a.x*a.x*k,a.x*a.y*k+a.z*s,a.x*a.z*k-a.y*s,a.x*a.y*k-a.z*s,c+a.y*a.y*k,a.y*a.z*k+a.x*s,a.x*a.z*k+a.y*s,a.y*a.z*k-a.x*s,c+a.z*a.z*k);}
`
const LEAFB = `{vec3 pos;float sc,sd=iB.w,fr=1.,tt;
#ifdef FREE
 // endless drift: the same leaves come round again in a box that travels with the camera
 vec3 bx=vec3(30.,13.,30.);vec2 wd=uWind.xy;tt=uT;float r1=iB.x,r2=iB.y,fa=.75+.8*r1;vec3 q=iA.xyz*bx+vec3(wd.x*(1.1+1.5*r2)*tt,-fa*tt,wd.y*(1.1+1.5*r2)*tt);
 float a=tt*(.8+.9*r2)+sd*40.;q+=vec3(sin(a)*.55+sin(a*.37+2.)*1.1,.22*sin(a*2.+1.),cos(a*.83)*.55+cos(a*.31)*1.1);
 vec3 e=mod(q-uCamW+bx*.5,bx)-bx*.5;e.y-=1.2;vec3 u=abs(e+vec3(0.,1.2,0.))/bx*2.;fr=smoothstep(1.,.86,max(u.x,max(u.y,u.z)))*smoothstep(1.7,3.8,length(e));pos=e+uCamW;sc=(.055+.05*r1)*fr;
#else
 // thrown up by a tyre: drag, then a slow fall to the ground (plane through the point of birth, its slope in iC)
 float ag=uT-iA.w;tt=ag;float k=2.1,dr=(1.-exp(-k*ag))/k,vt=1.15;pos=iA.xyz+iB.xyz*dr;pos.xz+=uWind.xy*max(0.,ag-dr)*.45;float yy=iB.y*dr-vt*(ag-dr);float fl=dot(pos.xz-iA.xz,iC.xy);float h=yy-fl;fr=smoothstep(.0,.18,h);pos.y=iA.y+max(yy,fl+.012+.02*fract(sd*7.));
 sc=(.05+.05*fract(sd*13.))*step(0.,ag)*smoothstep(iC.z,iC.z-.8,ag);
#endif
 float w=(3.2+4.5*fract(sd*3.7))*(fract(sd*5.1)<.5?-1.:1.);vec3 A=normalize(vec3(fract(sd*11.3)-.5,.35*(fract(sd*17.9)-.5),fract(sd*23.1)-.5)+1e-3);
#ifndef FREE
 w*=mix(1.,.0,0.);
#endif
 mat3 M=ax(vec3(0.,1.,0.),sd*50.+tt*.7*fr)*ax(A,(tt*w+1.2*sin(tt*2.3+sd*30.))*fr+(1.-fr)*.25);
 float c=(fract(sd*29.)-.3)*1.3,x=p.x-.5,z=p.z*2.;p=vec3(x,c*z*z*.24+c*.5*x*x,p.z*(1.-.15*abs(c)));n=normalize(vec3(-c*x,1.,-c*z*.96));p=M*p*sc+pos;n=M*n;
 int ci=int(fract(sd*41.7)*12.);vU+=vec2(LC[ci].x,-LC[ci].y)*.125;vL=vec2(sd,fr);}`
const LEAFF = `vec4 t=texture(tA,vU,-.7);float al=t.a;
#ifdef DEPTH
 if(al<.4)discard;
#else
 float fw=max(fwidth(al),.05);al=sat((al-.4)/fw+.5);if(al<ign(gl_FragCoord.xy)*.98+.01)discard;
#endif
 float th=texture(tB,vU).b;vec3 V=normalize(-vP),n0=normalize(vN);bool bk=dot(n0,V)<0.;G=bk?-n0:n0;N=G;vec3 c=t.rgb*mix(vec3(.72,.66,.60),vec3(1.2,1.12,1.05),fract(vL.x*9.7));if(bk)c=mix(c,vec3(dot(c,vec3(.4)))*vec3(1.2,1.02,.8),.35);alb=c;ro=.55;tr=c*vec3(1.55,1.25,.8)*th*mix(.35,1.05,vL.y);`
// ================================================================== birds
// jackdaw / chough sized 1 = 0.36 m from bill to tail, forward -z; eagle: broad wings with fingers. aW = distance from the shoulder along the wing (signed), feather number, kind of surface
function birdGeo(eagle) {
  const p = [], n = [], u = [], w = [], ix = [];
  const V = (x,y,z,nx,ny,nz,a,b,s,k) => {
    p.push(x, y, z);
    const l = Math.hypot(nx, ny, nz) || 1;
    n.push(nx/l, ny/l, nz/l);
    u.push(a, b);
    w.push(s, k);
    return p.length/3-1
  }
  // body: rings along z. [z, half width, half height, y]
  const B = eagle ? [
    [-.40,.004,.004,.002],[-.375,.020,.022,.004],[-.345,.034,.034,.010],[-.30,.043,.042,.014],
    [-.24,.050,.050,.010],[-.16,.078,.074,.0],[-.05,.092,.086,-.006],[.07,.080,.072,-.004],[.18,.052,.044,.004],
    [.27,.030,.020,.010],[.30,.022,.012,.012]
  ] : [
    [-.475,.003,.003,.026],[-.44,.011,.013,.030],[-.412,.018,.020,.036],[-.40,.042,.042,.040],
    [-.365,.064,.063,.046],[-.31,.068,.068,.040],[-.25,.080,.080,.020],[-.16,.112,.112,-.002],
    [-.04,.123,.122,-.012],[.08,.102,.098,-.006],[.19,.062,.054,.006],[.28,.030,.020,.014]
  ]
  const S = 12;
  let pr = null;
  B.forEach(([z,a,b,y],i) => {
    const row = [], q = B[Math.min(B.length-1, i+1)], o = B[Math.max(0, i-1)], dz = q[0]-o[0], da = -(q[1]-o[1])/dz;
    for (let j = 0;j <= S;j++) {
      const f = j/S*TAU, c = Math.cos(f), s = Math.sin(f);
      row.push(V(c*a, y+s*b, z, c/a*.1, s/b*.1, da, j/S, i/(B.length-1), 0, (eagle ? i < 2 : i < 3) ? 1 : 0))
    }
    if (pr)
      for (let j = 0;j < S;j++) ix.push(pr[j], row[j], row[j+1], pr[j], row[j+1], pr[j+1]);
    pr = row
  })
  // tail fan
  {
    const N = eagle ? 7 : 7, L = eagle ? .24 : .30, z0 = eagle ? .24 : .20;
    for (let i = 0;i < N;i++) {
      const f = (i-(N-1)/2)/((N-1)/2), a0 = (f-.17)*(eagle ? .55 : .30), a1 = (f+.17)*(eagle ? .55 : .30), l = L*(eagle ? 1-.10*f*f : 1-.12*f*f);
      const y = .012-.003*Math.abs(f)*3, a = V(Math.sin(a0)*.03, y, z0, 0, 1, 0, 0, .0, 0, 3), b = V(Math.sin(a1)*.03, y, z0, 0, 1, 0, 1, .0, 0, 3),
        c = V(Math.sin(a1)*l*.95, y-.004, z0+Math.cos(a1)*l*.93, 0, 1, 0, 1, .85, 0, 3),
        d = V(Math.sin((a0+a1)/2)*l, y-.004, z0+Math.cos((a0+a1)/2)*l, 0, 1, 0, .5, 1, 0, 3),
        e = V(Math.sin(a0)*l*.95, y-.004, z0+Math.cos(a0)*l*.93, 0, 1, 0, 0, .85, 0, 3);
      ix.push(a, b, c, a, c, d, a, d, e)
    }
  }
  // wings: arm (thick, with coverts) and separate flight feathers, primaries spread like fingers
  const sp = eagle ? 1.02 : .62, wr = eagle ? .46 : .24, ch = eagle ? .30 : .20, z0 = eagle ? -.15 : -.20;
  for (const s of[-1,1]) {
    let r0 = null;
    const M = 9;
    for (let i = 0;i <= M;i++) {
      const t = i/M, x = .045+t*(sp*.70-.045),
        le = z0-(eagle ? .055 : .05)*Math.sin(Math.min(1, x/wr)*1.57)+(x > wr ? (x-wr)*(eagle ? .10 : .42) : 0),
        c = ch*(eagle ? .42 : .40)*(1-.55*t*t), th = (eagle ? .020 : .016)*(1-.75*t);
      const row = [[0,0],[.18,1],[.55,.75],[1,.05]].map(([q,h]) => V(s*x, th*h, le+c*q, 0, 1, q*.5-.18, t, q, s*x, 2));
      if (r0)
        for (let j = 0;j < 3;j++)
          s > 0 ? ix.push(r0[j], row[j], row[j+1], r0[j], row[j+1], r0[j+1]) : ix.push(r0[j], r0[j+1], row[j+1], r0[j], row[j+1], row[j]);
      r0 = row
    }
    const F = eagle ? 19 : 16, np = eagle ? 8 : 8;
    for (let i = 0;i < F;i++) {
      const pm = i >= F-np, q = i/(F-1), k = pm ? (i-(F-np))/(np-1) : 0, x0 = pm ? mix(wr*1.02, sp*.70, k*.9) : mix(.05, wr*1.02, i/(F-np)),
        zb = z0+ch*.12+(x0 > wr ? (x0-wr)*(eagle ? .10 : .42) : 0),
        an = pm ? mix(.12, eagle ? 1.42 : 1.18, Math.pow(k, .85)) : mix(-.08, .10, i/(F-np)),
        L = pm ? mix(ch*1.0, eagle ? .42 : .36, Math.sin(Math.min(1, k*1.15)*1.57))*(eagle && k > .99 ? .9 : 1) : ch*(.98-.06*Math.sin(q*9)),
        W = pm ? (eagle ? .078 : .066) : (eagle ? .092 : .062), dx = Math.sin(an), dz = Math.cos(an), y = .004+.0012*(F-i)*.3,
        P = (l,o) => [s*(x0+dx*l*L+dz*o*W*.5),y-.010*l*l*L,zb+dz*l*L-dx*o*W*.5];
      const row = [];
      for (const[l,o0,o1]of pm ? [[0,.75,.75],[.40,1,1],[eagle ? .62 : .80,eagle ? .86 : .94,eagle ? .60 : .88],[.95,eagle ? .42 : .50,eagle ? .30 : .40]] : [[0,.8,.8],[.35,1,1],[.78,1,1],[.95,.80,.74]])
        for (const o of[-o0,o1]) {
          const c = P(l, o);
          row.push(V(c[0], c[1], c[2], o*.13*s*dz, 1, -o*.13*dx, o*.5+.5, l, s*(x0+dx*l*L*.9), 2+(pm ? .5 : .25)))
        }
      const e = P(1, 0), t = V(e[0], e[1], e[2], 0, 1, 0, .5, 1, s*(x0+dx*L*.9), 2+(pm ? .5 : .25));
      for (let j = 0;j < 3;j++) {
        const a = row[j*2], b = row[j*2+1], c = row[j*2+3], d = row[j*2+2];
        ix.push(a, b, c, a, c, d)
      }
      ix.push(row[6], row[7], t)
    }
  }
  // legs are only there while it sits
  if (!eagle)
    for (const s of[-1,1]) {
      const T3 = (a,b,w) => {
          const d = [b[0]-a[0],b[1]-a[1],b[2]-a[2]], l = Math.hypot(...d), u = Math.abs(d[1])/l > .7 ? [1,0,0] : [0,1,0],
            r = [d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]].map(x => x/l),
            q = [r[1]*d[2]-r[2]*d[1],r[2]*d[0]-r[0]*d[2],r[0]*d[1]-r[1]*d[0]].map(x => x/l), o = p.length/3;
          for (const e of[a,b])
            for (let j = 0;j < 3;j++) {
              const c = Math.cos(j*2.094), n = Math.sin(j*2.094), m = [0,1,2].map(k => r[k]*c+q[k]*n);
              V(e[0]+m[0]*w, e[1]+m[1]*w, e[2]+m[2]*w, ...m, 0, 0, 0, 4)
            }
          for (let j = 0;j < 3;j++) {
            const k = (j+1)%3;
            ix.push(o+j, o+3+j, o+3+k, o+j, o+3+k, o+k)
          }
        },
        x = s*.045, a = [x,.012,.01];
      T3([x*.9,.20,.03], a, .012);
      T3(a, [x,.006,-.085], .008);
      T3(a, [x+.045,.006,-.065], .007);
      T3(a, [x-.045,.006,-.065], .007);
      T3(a, [x,.006,.055], .007)
    }
  const f = (d,k) => new T.BufferAttribute(new Float32Array(d),k);
  return{at:{position:f(p, 3),normal:f(n, 3),uv:f(u, 2),aW:f(w, 2)},ix:new T.BufferAttribute(new Uint16Array(ix),1),tris:ix.length/3}
}
const BIRDV = `in vec4 iA,iB,iC;in vec2 aW;uniform vec3 uEg;out vec4 vB;
// where bird is at time t. iC.w: 0 = circling flock (iA centre and radius, iB phase, speed, height, seed), 1 = sitting, then startled at iC.x (iA place; iB direction and seed), 2 = eagle
vec3 way(float t){float sd=iB.w;if(iC.w<.5){float a=iB.x+iB.y*t*(1.+.05*sin(sd*9.)),r=iA.w*(1.+.28*sin(t*.23+sd*6.3)+.10*sin(t*.61+sd*17.));vec3 o=vec3(cos(a)*r,iB.z+iA.w*.16*sin(a*1.7+sd*2.)+2.2*sin(t*.5+sd*31.),sin(a)*r*.82);return iA.xyz+o+vec3(sin(t*.71+sd*50.),0.,cos(t*.63+sd*70.))*2.6;}
 if(iC.w<1.5){float e=max(0.,t-iC.x),q=1.-exp(-e*3.2),v=9.+3.*fract(sd*7.);vec3 d=iB.xyz;float tn=(fract(sd*3.3)-.5)*.55;float s=v*(e-q/3.2);vec3 f=vec3(d.x,0.,d.z),g=vec3(-d.z,0.,d.x);return iA.xyz+f*s*(1.-.12*tn*tn*e)+g*(sin(e*1.3+sd*20.)*.9*q+tn*s*.6*q)+vec3(0.,q*(1.2+.8*fract(sd*5.))+d.y*s+.35*sin(e*2.1+sd*9.)*q,0.);}
 float a=iB.x+iB.y*t,r=iA.w*(1.+.22*sin(t*.11+sd*3.));return uEg+iA.xyz+vec3(cos(a)*r,iB.z+5.*sin(t*.09+sd*5.),sin(a)*r);}
`
const BIRDB = `{float sd=iB.w,sc=iC.y,fl=1.,sit=0.,am=1.,t=uT;float eg=step(1.5,iC.w);vec3 a=way(t),b=way(t+.06),c=way(t+.12),ve=(b-a)/.06,ac=(c-2.*b+a)/.0036;float sp=length(ve);vec3 f=sp>.3?ve/sp:vec3(0.,0.,-1.);
 if(iC.w>.5&&iC.w<1.5){float e=t-iC.x;sit=1.-smoothstep(-.02,.16,e);if(e<.4){vec3 q=normalize(vec3(iC.z,0.,sqrt(max(0.,1.-iC.z*iC.z))*(fract(sd*37.)<.5?-1.:1.)));f=normalize(mix(q,normalize(vec3(iB.x,.5,iB.z)),smoothstep(-.02,.35,e)));}sc*=1.-smoothstep(13.,15.,e);}
 vec3 s=normalize(cross(f,vec3(0.,1.,0.))),uu=cross(s,f);float bank=clamp(dot(ac,s)*.085,-1.05,1.05);
 float fq=eg>.5?2.1:(4.6+1.8*fract(sd*13.)),gl=eg>.5?smoothstep(.93,.99,sin(t*.33+sd*8.)):iC.w>.5?1.:smoothstep(-.45,.25,sin(t*(.55+.3*fract(sd*3.))+sd*40.));if(iC.w>.5&&iC.w<1.5)fq*=mix(1.55,1.,smoothstep(.0,3.,t-iC.x));
 float ph=t*fq*6.2832+sd*50.;am=gl*(eg>.5?.42:.80)*(1.-sit);float w=abs(aW.x),sg=sign(aW.x),x0=.045,wr=eg>.5?.46:.24;float a1=am*sin(ph)+(eg>.5?.13:.10)*(1.-gl)+.10,a2=am*.75*sin(ph-1.15)-am*.18+(eg>.5?.10:-.04)*(1.-gl);
 if(w>x0&&aW.y>1.5){// upper stroke is made with a folded hand
  float fo=sit*1.45+(1.-sit)*am*.45*sat(-cos(ph-.5));vec3 q=p;q.x=abs(q.x);
  if(q.x>wr){vec3 h=q-vec3(wr,0.,-.2);float cf=cos(fo),sf=sin(fo);h=vec3(h.x*cf-h.z*sf*0.+h.z*0.,h.y,h.z+h.x*sf);h.xy=mat2(cos(a2),sin(a2),-sin(a2),cos(a2))*h.xy;q=vec3(wr,0.,-.2)+h;}
  vec3 h=q-vec3(x0,0.,0.);h.x=mix(h.x,h.x*.20+.062*smoothstep(0.,.12,h.x),sit);h.xy=mat2(cos(a1),sin(a1),-sin(a1),cos(a1))*h.xy;q=vec3(x0,.0,0.)+h;q.y+=sit*.030;q.z+=sit*.05;p=vec3(q.x*sg,q.yz);float na=a1+(w>wr?a2:0.);n=normalize(vec3(n.x-sin(na)*sg,n.y*cos(na),n.z));}
 if(aW.y>3.5){p*=smoothstep(.55,1.,sit);}else{p.y-=am*.05*sin(ph)*(1.-eg*.7);if(sit>.0){float ti=.34+.22*fract(sd*19.),cs=cos(ti*sit),sn=sin(ti*sit);p.yz=mat2(cs,sn,-sn,cs)*p.yz*1.;p.y+=.205*sit;if(p.z<-.2)p.x+=.03*sin(floor(t*.9+sd*9.)*7.)*sit;}}
 float cb=cos(bank),sb=sin(bank);p.xy=mat2(cb,-sb,sb,cb)*p.xy;n.xy=mat2(cb,-sb,sb,cb)*n.xy;mat3 M=mat3(s,uu,-f);p=M*(p*sc)+a;n=M*n;vB=vec4(sd,eg,aW.y,w);}`
const BIRDF = `float k=vB.z,x=vU.x,l=vU.y;bool eg=vB.y>.5,dove=!eg&&fract(vB.x*91.7)<.0;vec3 n0=normalize(vN);bool un=dot(n0,-vP)<0.;if(k>1.5&&k<3.5&&un)n0=-n0;G=n0;N=bump(n0,vP,(eg?.0016:.0008)*n3(vec3(x*7.,l*(k>1.9?3.:34.),vB.w*70.+k)));
 if(eg){vec3 br=vec3(.060,.036,.020),gd=vec3(.23,.135,.055);alb=br;if(k<.5)alb=mix(gd,br,smoothstep(.12,.42,l))*(.8+.4*n2(vec2(x*50.,l*40.)));else if(k<1.5)alb=mix(vec3(.05),vec3(.42,.30,.06),step(.1,l));else if(k<2.1)alb=mix(gd*.8,br,l)*(.75+.5*n2(vec2(vB.w*60.,l*9.)));else if(k<2.9)alb=mix(un?mix(vec3(.10,.075,.055),vec3(.25,.21,.165),smoothstep(.5,.0,l)):mix(vec3(.045,.028,.016),vec3(.085,.054,.028),smoothstep(.45,.0,l)),vec3(.028,.020,.015),smoothstep(.45,.9,l))*(.82+.3*n2(vec2(vB.w*31.,l*5.)));else alb=mix(vec3(.13,.10,.075),vec3(.03,.022,.016),smoothstep(.55,.8,l));ro=.86;}
 else{vec3 b=vec3(.0105,.0110,.0140);alb=b*(.8+.5*n2(vec2(x*40.+vB.w*50.,l*30.)));ro=.90;if((k>.5&&k<1.5)||k>3.5)alb=vec3(.42,.045,.020);else if(k>2.1)alb=b*1.15;else alb*=.8+.45*smoothstep(.35,.65,n3(vec3(x*9.,l*26.,vB.x*30.)*vec3(6.,1.,1.)));}
 if(k>1.9){float sh=smoothstep(.07,.0,abs(x-.42));alb*=1.-.22*smoothstep(.40,.5,abs(x-.5));alb=mix(alb,alb*1.5,sh*.4);tr=(eg?vec3(.055,.034,.018)*(un?1.:.25):vec3(.010,.0085,.0075))*smoothstep(.5,.95,l)*step(2.1,k)*step(k,3.5);}`
// ================================================================== chips and grit: closed form flight with three bounces on the plane of the ground
const CHIPV = `in vec4 iA,iB,iC;out vec3 vK;
`
const CHIPB = `{float ag=uT-iA.w,sd=iB.w;vec3 sn=normalize(vec3(-iC.x,1.,-iC.y)),P=iA.xyz,v=iB.xyz;float vn=dot(v,sn),gn=9.81*sn.y,t=ag,ro_=0.;vec3 vt=v-sn*vn;vt+=vec3(0.);float mv=1.;if(ag<0.){mv=0.;t=0.;}
 for(int i=0;i<4;i++){float T1=2.*vn/gn;if(i==3){P+=vt*.12*(1.-exp(-t*8.));mv=0.;ro_+=.3*(1.-exp(-t*8.));break;}if(t<T1){P+=vt*t+sn*(vn*t-.5*gn*t*t);ro_+=t;break;}P+=vt*T1;t-=T1;ro_+=T1;vn*=.36;vt*=.58;}
 float sc=iC.w*step(0.,ag)*smoothstep(iC.z,iC.z-.5,ag),an=ro_*(9.+22.*fract(sd*7.))+sd*9.;vec3 A=normalize(vec3(fract(sd*11.)-.5,fract(sd*17.)-.5,fract(sd*23.)-.5));float c=cos(an),s=sin(an);
 vec3 k=vec3(1.3,.55+.4*fract(sd*31.),.9);p*=k;p=p*c+cross(A,p)*s+A*dot(A,p)*(1.-c);n=n*c+cross(A,n)*s+A*dot(A,n)*(1.-c);p=p*sc+P+sn*sc*.35;vK=vec3(sd,0.,0.);}`
// ================================================================== effects drawn over the finished picture (P.fx)
const FXV = `precision highp float;uniform vec3 uCamW,uSunD;uniform float uT;uniform vec4 uWind;\n`
export async function build({P,mods={}}) {
  let GUST = GUST0;
  try{
    const g = (await import('./forest.js')).GUST;
    if (typeof g == 'string' && /float gust\(vec2/.test(g)) GUST = g
  }catch(e){}
  const[tA,tB] = await Promise.all([image('assets/plants/leaf_c.webp', true),image('assets/plants/leaf_n.webp', false)]), root = new T.Group;
  root.name = 'life';
  root.matrixAutoUpdate = false
  const LG = leafGeo(), uL = {tA:val(tA),tB:val(tB)}, DL = 'uniform sampler2D tA,tB;in vec2 vL;'
  // ---------------------------------------------------------------- leaves
  const NF = 150, [fg,fa] = inst(LG[1], NF, {iA:[4],iB:[4]});
  for (let i = 0;i < NF;i++) {
    fa.iA.setXYZW(i, R(), R(), R(), 0);
    fa.iB.setXYZW(i, R(), R(), 0, R())
  }
  const free = mesh(fg, mat({side:T.DoubleSide,defs:{FREE:''},vdecl:LEAFV,vert:LEAFB,decl:DL,frag:LEAFF,uni:uL}), 'leaves');
  free.userData.casc = 1;
  root.add(free)
  const NK = 72, [kg,ka] = inst(LG[1], NK, {iA:[4,1],iB:[4,1],iC:[4,1]});
  ka.iA.array.fill(1e9);
  const kick = mesh(kg, mat({side:T.DoubleSide,vdecl:LEAFV+'in vec4 iC;\n',vert:LEAFB,decl:DL,frag:LEAFF,uni:uL}), 'kicked');
  kick.userData.casc = 1;
  kick.visible = false;
  root.add(kick);
  let kn = 0, kT = -99
  const throwLeaf = (x,y,z,vx,vy,vz,gx,gz,now) => {
    const i = kn++%NK;
    ka.iA.setXYZW(i, x, y, z, now);
    ka.iB.setXYZW(i, vx, vy, vz, R());
    ka.iC.setXYZW(i, gx, gz, 4.5+3*R(), 0);
    ka.iA.needsUpdate = ka.iB.needsUpdate = ka.iC.needsUpdate = true;
    kT = now
  }
  // ---------------------------------------------------------------- birds
  const SE = {}, FL = [],
    flock = (s,t,h,n,r,sp,sz) => {
      const o = K.at(s, t);
      for (let i = 0;i < n;i++)
        FL.push([o.x,K.axisY(s)+h,o.z,r*(.7+.6*R()), R()*1.9,sp*(.85+.3*R())/r*(1),(R()-.5)*r*.35,R(), 0,sz*(.9+.2*R()),0,0])
    }
  flock(330, -46, 16, 34, 24, 10.5, .36);
  flock(905, 40, 22, 42, 30, 11.5, .36);
  flock(1650, -60, 24, 38, 34, 10.5, .36);
  flock(120, 70, -18, 20, 26, 10, .36)
  // those that sit on the wall until somebody comes: along the merlons, a few on the walkway
  const G0 = [[163,-1,9],[318,-1,11],[867,-1,9],[1238,1,8],[1355,-1,10],[1568,-1,8],[1676,-1,12],[1712,1,7]].map(([s,sd,n]) => ({s,sd,n,i:FL.length,t:1e9}))
  for (const g of G0) {
    g.i = FL.length;
    for (let i = 0;i < g.n;i++) {
      let s = g.s+(i-g.n/2)*(.55+.5*R()), ty = topY(s, g.sd);
      const o = K.at(s, g.sd*(hw(s, g.sd)+.2)), dn = R() < .18 && ty > .3;
      let x = o.x, z = o.z, y = K.axisY(s)+ty;
      if (dn) {
        const p = K.at(s, g.sd*(hw(s, g.sd)-.3-1.0*R()));
        x = p.x;
        z = p.z;
        y = K.deckY(s)
      }
      const a = o.h+g.sd*(.35+.75*R());
      if (!dn) SE[FL.length] = [s,g.sd];
      FL.push([x,y,z,0,Math.sin(a),.16+.20*R(),-Math.cos(a),R(),1e9,.33*(.9+.2*R()),R()*2-1,1])
    }
    g.e = FL.length
  }
  const BG = birdGeo(0), [bg,ba] = inst(BG, FL.length, {iA:[4],iB:[4],iC:[4,1]});
  FL.forEach((f,i) => {
    ba.iA.setXYZW(i, f[0], f[1], f[2], f[3]);
    ba.iB.setXYZW(i, f[4], f[5], f[6], f[7]);
    ba.iC.setXYZW(i, f[8], f[9], f[10], f[11])
  })
  const uEg = val(V3(0, -1e4, 0)), bm = mat({side:T.DoubleSide,vdecl:BIRDV,vert:BIRDB,decl:'in vec4 vB;',frag:BIRDF,uni:{uEg}}), birds = mesh(bg, bm, 'birds');
  birds.userData.casc = 2;
  root.add(birds)
  // only the flocks in view, or near enough to throw a shadow into the middle map, are sent to the card
  const GR = [], bv = {}, Fr = new T.Frustum, Pv = new T.Matrix4, sp = new T.Sphere, o1 = V3();
  let bk = '';
  for (const k of['iA','iB','iC']) {
    bv[k] = ba[k].clone();
    bg.setAttribute(k, bv[k])
  }
  for (let i = 0, g = null;i < FL.length;i++) {
    const f = FL[i], w = f[11], k = w ? G0.findIndex(q => i >= q.i && i < q.e) : f[0]+','+f[2];
    if (!g || g.k !== k)
      GR.push(g = {k,i,e:i,c:V3(f[0], f[1], f[2]),r:0,g:w ? G0[k] : null});
    g.e = i+1;
    g.r = Math.max(g.r, w ? Math.hypot(f[0]-g.c.x, f[1]-g.c.y, f[2]-g.c.z)+4 : Math.hypot(1.38*f[3]+3.7, Math.abs(f[6])+.16*f[3]+2.2)+1)
  }
  const flocks = (t,lo) => {
    const C = P.c;
    C.updateMatrixWorld();
    Fr.setFromProjectionMatrix(Pv.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse));
    C.getWorldDirection(o1).multiplyScalar(28).add(C.position);
    let k = lo+''+ba.iA.version+','+ba.iC.version, sh = false;
    const on = GR.filter(g => {
      let r = g.r;
      if (g.g && g.g.t < 1e8) {
        const e = t-g.g.t;
        if (e > 15.2) return false;
        r += 13.8*Math.max(0, e)+3.5
      }
      sp.center.copy(g.c);
      sp.radius = r+.5+.01*g.c.distanceTo(C.position);
      const v = Fr.intersectsSphere(sp) && !(lo && !g.g && g.c.distanceTo(C.position) > 700), x = g.c.x-o1.x, y = g.c.y-o1.y, z = g.c.z-o1.z,
        a = x*SUN.x+y*SUN.y+z*SUN.z, s = !lo && Math.abs(a) < 222+r && x*x+y*y+z*z-a*a < (55+r)**2;
      if (s) sh = true;
      if (v || s) k += ','+g.i;
      return v || s
    })
    birds.userData.noShadow = !sh;
    birds.visible = on.length > 0;
    if (k == bk) return;
    bk = k;
    let n = 0;
    for (const g of on) {
      const e = lo && !g.g ? g.i+(g.e-g.i>>1) : g.e;
      for (const q in bv) bv[q].array.set(ba[q].array.subarray(g.i*4, e*4), n*4);
      n += e-g.i
    }
    bg.instanceCount = n;
    for (const q in bv) bv[q].needsUpdate = true
  }
  const EG = birdGeo(1), [eg,ea] = inst(EG, 2, {iA:[4],iB:[4],iC:[4]});
  [[0,0,0,30,0,.24,14,.31],[26,-6,-18,38,2.6,-.19,6,.77]].forEach((f,i) => {
    ea.iA.setXYZW(i, f[0], f[1], f[2], f[3]);
    ea.iB.setXYZW(i, f[4], f[5], f[6], f[7]);
    ea.iC.setXYZW(i, 0, .98, 0, 2)
  });
  const eagles = mesh(eg, bm, 'eagles');
  eagles.userData.casc = 2;
  root.add(eagles)
  const setT = (g,t) => {
    g.t = t;
    for (let i = g.i;i < g.e;i++) ba.iC.setX(i, t+(t < 1e8 ? .55*R()*R()+.02*(i-g.i) : 0));
    ba.iC.needsUpdate = true
  }
  // ---------------------------------------------------------------- chips
  const NC = 110;
  const ico = new T.IcosahedronGeometry(1,0);
  {
    const a = ico.attributes.position, m = new Map;
    for (let i = 0;i < a.count;i++) {
      const k = [0,1,2].map(j => Math.round(a.array[i*3+j]*99)).join();
      let q = m.get(k);
      if (!q) m.set(k, q = .62+.6*R());
      a.setXYZ(i, a.getX(i)*q, a.getY(i)*q, a.getZ(i)*q)
    }
    ico.computeVertexNormals()
  }
  const[cg,ca] = inst({at:{position:ico.attributes.position,normal:ico.attributes.normal,uv:ico.attributes.uv}}, NC, {iA:[4,1],iB:[4,1],iC:[4,1]});
  ca.iA.array.fill(1e9);
  const chips = mesh(cg, mat({vdecl:CHIPV,vert:CHIPB,decl:'in vec3 vK;',frag:`float a=fract(vK.x*51.);alb=mix(vec3(.20,.165,.115),vec3(.37,.34,.29),a)*(.8+.4*n3(vO*300.));ro=.9;`}), 'chips');
  chips.userData.casc = 1;
  chips.visible = false;
  root.add(chips);
  let cn = 0, cT = -99
  const chip = (x,y,z,vx,vy,vz,gx,gz,sz,now) => {
    const i = cn++%NC;
    ca.iA.setXYZW(i, x, y, z, now);
    ca.iB.setXYZW(i, vx, vy, vz, R());
    ca.iC.setXYZW(i, gx, gz, 2.2+2*R(), sz);
    ca.iA.needsUpdate = ca.iB.needsUpdate = ca.iC.needsUpdate = true;
    cT = now
  }
  // ---------------------------------------------------------------- effects over the picture
  const D = P.D,
    fxm = (o) => new T.ShaderMaterial({
      glslVersion:T.GLSL3,uniforms:{...U,tV:D.tV,uR:D.uR,...(o.uni || {})},vertexShader:FXV+o.v,
      fragmentShader:COMMON+'uniform sampler2D tV;uniform vec2 uR;layout(location=0) out vec4 o0;\n'+o.f,
      transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,blending:T.CustomBlending,
      blendEquation:T.AddEquation,blendSrc:o.s,blendDst:o.d,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor
    })
  const quad = {at:{position:new T.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3)},ix:new T.BufferAttribute(new Uint16Array([0,1,2,0,2,3]),1)}
  // tyre tracks: a quad per piece of the way, multiplied into the picture
  const NT = 420, tp = new Float32Array(NT*12), td = new Float32Array(NT*16), te = new Float32Array(NT*4), tg = new T.BufferGeometry,
    tpA = new T.BufferAttribute(tp,3).setUsage(T.DynamicDrawUsage),
    tdA = new T.BufferAttribute(td,4).setUsage(T.DynamicDrawUsage),
    teA = new T.BufferAttribute(te,1).setUsage(T.DynamicDrawUsage), tix = new Uint16Array(NT*6);
  for (let i = 0;i < NT;i++) tix.set([0,1,2,0,2,3].map(k => k+i*4), i*6);
  tg.setAttribute('position', tpA);
  tg.setAttribute('aD', tdA);
  tg.setAttribute('aE', teA);
  tg.setIndex(new T.BufferAttribute(tix,1));
  tg.boundingSphere = new T.Sphere(V3(),1e5)
  const uDi = val(0),
    track = mesh(tg, fxm({
      s:T.ZeroFactor,d:T.SrcColorFactor,uni:{uDi},
      v:`in vec4 aD;in float aE;out vec4 vD;out vec3 vP;out float vE;void main(){vP=position-uCamW;vE=aE;vD=vec4(aD.xyz,uT-aD.w);gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*vP,1.);}`,
      f:`in vec4 vD;in vec3 vP;in float vE;uniform float uDi;void main(){float z=texelFetch(tV,ivec2(gl_FragCoord.xy),0).b,d=length(vP);float hy=(d-z)*abs(vP.y)/max(d,1e-3);if(z<=0.||hy>.11||hy<-.10)discard;float sk=vD.z,l=vD.y,bh=uDi-l;vec2 w=(vP+uCamW).xz;
  float g=n2(w*37.),b=n2(w*5.),x=abs(vD.x)*(1.+.45*(n2(vec2(l*3.1,1.))-.5)),near=smoothstep(14.,5.,d),ru=vE;
  // loose earth: a print pressed lighter in the middle, dark thin rims, blocks of the tread; clean brick: next to nothing, only where dust lies; it wears off within a few metres
  float dust=max(smoothstep(.25,.8,ru),.75*smoothstep(.56,.74,n2(w*2.1)))*smoothstep(.12,.45,b+.25*g),life=smoothstep(mix(7.,34.,smoothstep(.2,.7,ru)),2.,bh)*exp(-vD.w*.03);
  float ph=l*31.,kn=mix(.6,smoothstep(.20,.50,abs(fract(ph+x*.55)-.5)*2.),near),in_=smoothstep(.70,.45,x),rim=smoothstep(.55,.80,x)*smoothstep(1.08,.86,x),jo=smoothstep(.0,.16,abs(fract(l/.196)-.5))*.6+.4;
  vec3 pr=vec3(1.)+vec3(.075,.070,.060)*in_*kn-vec3(.20,.21,.22)*rim*(.4+.6*g)-vec3(.13,.14,.15)*in_*(1.-kn);vec3 o=mix(vec3(1.),pr,sat(dust*life*mix(jo,1.,ru)*mix(.55,1.,ru)));
  // rubber only where the wheel was really locked
  float bl=smoothstep(.18,.5,sk)*smoothstep(1.,.7,x)*(.40+.6*g)*(.5+.6*b)*exp(-vD.w*.05)*smoothstep(60.,30.,vD.w);o*=mix(vec3(1.),mix(vec3(.38,.37,.365),vec3(.74,.71,.66),smoothstep(.3,.8,ru)),sat(bl));
  o0=vec4(mix(vec3(1.),o,smoothstep(34.,18.,d)),1.);}`
    }), 'track');
  track.renderOrder = 0;
  P.fx.add(track)
  let tn = 0, tl = 0;
  const tr = [{on:0,x:0,y:0,z:0,rx:0,rz:0},{on:0,x:0,y:0,z:0,rx:0,rz:0}]
  const lay = (q,x,y,z,rx,rz,w,sk,l0,now,ru) => {
    if (q.on) {
      const i = tn++%NT, a = i*12, b = i*16;
      tp[a] = q.x-q.rx*w;
      tp[a+1] = q.y;
      tp[a+2] = q.z-q.rz*w;
      tp[a+3] = q.x+q.rx*w;
      tp[a+4] = q.y;
      tp[a+5] = q.z+q.rz*w;
      tp[a+6] = x+rx*w;
      tp[a+7] = y;
      tp[a+8] = z+rz*w;
      tp[a+9] = x-rx*w;
      tp[a+10] = y;
      tp[a+11] = z-rz*w;
      const d = Math.hypot(x-q.x, z-q.z);
      for (let k = 0;k < 4;k++) {
        td[b+k*4] = k == 0 || k == 3 ? -1 : 1;
        td[b+k*4+1] = l0-(k < 2 ? d : 0);
        td[b+k*4+2] = k < 2 ? q.sk : sk;
        td[b+k*4+3] = now;
        te[i*4+k] = k < 2 ? q.ru : ru
      }
      tpA.needsUpdate = tdA.needsUpdate = teA.needsUpdate = true
    }
    q.on = 1;
    q.x = x;
    q.y = y;
    q.z = z;
    q.rx = rx;
    q.rz = rz;
    q.sk = sk;
    q.ru = ru
  }
  // dust: many small thin puffs, drawn out along their way, eaten up by noise as they age, lit through by the low sun
  const ND = 360, [dg,da] = inst(quad, ND, {iA:[4,1],iB:[4,1],iC:[4,1]});
  da.iA.array.fill(1e9)
  const dust = mesh(dg, fxm({
    s:T.OneFactor,d:T.OneMinusSrcAlphaFactor,
    v:`in vec4 iA,iB,iC;out vec3 vP,vC;out vec2 vQ;out vec4 vA;out vec2 vG;void main(){float ag=uT-iA.w,li=iC.z,u=ag/li;vA=vec4(0.);vQ=position.xy;vG=vec2(0.);vP=vC=vec3(0.);gl_Position=vec4(9.,9.,9.,1.);if(ag<0.||u>=1.)return;
   float k=3.0,dr=(1.-exp(-k*ag))/k;vec3 p=iA.xyz+iB.xyz*dr;p.xz+=uWind.xy*(ag-dr)*.9;p.y+=.10*ag;float s=iB.w*(1.+3.6*pow(ag,.62));p.y+=s*.25;vC=p-uCamW;mat3 VM=mat3(viewMatrix);vec3 v=VM*vC;
   vec2 dv=(VM*(iB.xyz*exp(-k*ag)+vec3(uWind.x,.12,uWind.y)*.8*(1.-exp(-k*ag)))).xy;float lv=length(dv),st=1.+.9*clamp(lv*.30,0.,1.),an=iC.x*6.28;vec2 X=lv>.05?dv/lv:vec2(cos(an),sin(an)),Y=vec2(-X.y,X.x);v.xy+=X*position.x*s*sqrt(st)*1.12+Y*position.y*s/sqrt(st);vP=v*VM;float d=-v.z;
   vA=vec4(iC.y*smoothstep(0.,.05,ag)*pow(1.-u,1.2)*smoothstep(.8,2.4,d),s,iC.x,iC.w);vG=vec2(u,st);if(vA.x<.003)return;gl_Position=projectionMatrix*vec4(v,1.);}`,
    f:`in vec3 vP,vC;in vec2 vQ,vG;in vec4 vA;void main(){float r=dot(vQ,vQ);if(r>=1.)discard;float z=texelFetch(tV,ivec2(gl_FragCoord.xy),0).b,d=length(vP);if(z<=0.)z=1e5;float sf=sat((z-d+vA.y*.30)/(vA.y*.9));if(sf<=0.)discard;
   vec3 q=vec3(vQ*vec2(.16*vG.y,.16)+vA.z*7.,vA.z*3.+uT*.07);float n=textureLod(tN3,q*1.5,0.).r*.45+textureLod(tN3,q*4.1+.3,0.).b*.33+textureLod(tN3,q*9.7,0.).r*.22,e=1.-r,th=mix(.10,.66,vG.x),a=vA.x*smoothstep(th,th+.42,n*1.15+e*.45-.22)*e*sf;if(a<.0015)discard;
   vec3 V=normalize(vP);float mu=dot(V,uSunD),s=shad1(vC)*sunM(vC+uCamW);vec3 al=mix(vec3(.36,.285,.195),vec3(.37,.345,.31),vA.w);
   vec3 L=al*(sunAt(uCamW.y)*s*(.26+.42*pow(sat(mu*.5+.5),2.)+1.5*pow(sat(mu),7.)+2.6*pow(sat(mu),40.))+env(vec3(0.,1.,0.),1.)*mix(vec3(.13,.14,.165),vec3(.56),s));o0=vec4(L*a,a);}`
  }), 'dust');
  dust.renderOrder = 2;
  dust.visible = false;
  P.fx.add(dust);
  let dn = 0, dT = -99
  const puff = (x,y,z,vx,vy,vz,s,al,li,gr,now) => {
    const i = dn++%ND;
    da.iA.setXYZW(i, x, y, z, now);
    da.iB.setXYZW(i, vx, vy, vz, s);
    da.iC.setXYZW(i, R(), al, li, gr);
    da.iA.needsUpdate = da.iB.needsUpdate = da.iC.needsUpdate = true;
    dT = Math.max(dT, now+li)
  }
  // motes and small insects: only against the light, only before something dark, in clouds, warm and faint
  const NM = 190, [mg,ma] = inst(quad, NM, {iA:[4]});
  for (let i = 0;i < NM;i++) ma.iA.setXYZW(i, R(), R(), R(), R());
  const uMo = val(1)
  const motes = mesh(mg, fxm({
    s:T.OneFactor,d:T.OneFactor,uni:{uMo},
    v:`uniform float uMo;uniform vec2 uR;in vec4 iA;out vec3 vP;out vec2 vQ;out vec2 vA;void main(){vP=vec3(0.);vQ=position.xy;vA=vec2(0.);gl_Position=vec4(9.,9.,9.,1.);if(uMo<=0.)return;bool bug=iA.w>.92;vec3 bx=bug?vec3(13.,3.6,13.):vec3(7.,4.,7.);float t=uT,w=iA.w*40.;vec3 q=iA.xyz*bx+(bug?vec3(sin(t*.9+w)*.8+sin(t*2.3+w*2.)*.16,sin(t*1.3+w*3.)*.35+.07*sin(t*3.7+w),cos(t*.8+w*1.3)*.8+cos(t*2.6+w)*.15):vec3(uWind.x*.05*t+.35*sin(t*.31+w),.02*t+.25*sin(t*.23+w*2.),uWind.y*.05*t+.35*cos(t*.27+w)));
   vec3 e=mod(q-uCamW+bx*.5,bx)-bx*.5;if(bug)e.y-=.9;vec3 u=abs(e+vec3(0.,bug?.9:0.,0.))/bx*2.;float fd=smoothstep(1.,.7,max(u.x,max(u.y,u.z)));vec3 v=mat3(viewMatrix)*e;float d=-v.z;if(d<.5)return;float mu=dot(normalize(e),uSunD),fw=smoothstep(.80,.985,mu);if(fw*fd<=0.)return;
      float px=2./(projectionMatrix[1][1]*uR.y)*d,s=bug?.0045:.0012,bo=.0022*abs(1./d-.28)*d*step(d,1.6),S=max(s+min(bo,4.*px),px*(bug?1.9:1.35)),am=fd*fw*uMo*(bug?.9+.5*sin(t*60.+w):(.35+.65*pow(.5+.5*sin(t*(1.1+2.*fract(w*3.))+w*5.),3.)))*(bo>s?.15:1.);if(am<.004)return;vP=e;vA=vec2(am,0.);v.xy+=position.xy*S*1.6;gl_Position=projectionMatrix*vec4(v,1.);}`,
    f:`in vec3 vP;in vec2 vQ,vA;void main(){float r=dot(vQ,vQ);if(r>1.)discard;float z=texelFetch(tV,ivec2(gl_FragCoord.xy),0).b;
   // what lies behind it: nothing shines before the sky, the mist or sunlit ground
   if(z<=0.||z<length(vP))discard;float bg=(1.-smoothstep(18.,60.,z))*(1.-.92*shad1(normalize(vP)*z));if(bg<.02)discard;float cl=smoothstep(.36,.56,n3((vP+uCamW)*.55+vec3(0.,uT*.03,0.)))*shad1(vP);o0=vec4(sunAt(uCamW.y)*vec3(1.,.80,.50)*vA.x*bg*cl*(exp(-r*3.5)-.03)*2.6,0.);}`
  }), 'motes');
  motes.renderOrder = 1;
  P.fx.add(motes)
  // ================================================================ every frame
  const O = {}, pr = {landT:9,air:0,s:-1,mode:'',x:0,z:0};
  let accD = 0, accL = 0, accC = 0, dist = 0, now = 0, eS = 0, amb = 0, egI = 0
  const ground = (s,o) => {
    const st = K.zoneAt(clamp(s, 0, K.LEN-.1)).kind == 's', g = K.slope(clamp(s, 0, K.LEN-.1));
    K.at(clamp(s, 0, K.LEN-.1), 0, o);
    o.gx = o.fx*g;
    o.gz = o.fz*g;
    o.st = st;
    return o
  }
  // dust and splinters of a hard landing or of a broken thing
  function burst(x,y,z,f,vx,vz,s) {
    const r = K.ruin(clamp(s, 0, K.LEN-1)), n = Math.round(30+80*Math.min(1, f)), al = (.045+.085*Math.min(1, f))*(.42+.70*r);
    ground(s, O);
    for (let i = 0;i < n;i++) {
      const a = R()*TAU, q = (.15+2.7*R()*R())*(.35+f*.85), c = Math.cos(a), e = Math.sin(a);
      puff(x+c*.22*R(), y+.03, z+e*.22*R(), vx*(.22+.30*R())+c*q, .06+.42*R()*f+(O.gx*c+O.gz*e)*q, vz*(.22+.30*R())+e*q, .055+.06*R(), al*(.5+.7*R()), .55+1.1*R(), clamp(1-r*1.2, 0, 1), now)
    }
    const m = Math.round(3+26*f*f);
    for (let i = 0;i < m;i++) {
      const a = R()*TAU, q = .5+2.6*R();
      chip(x+Math.cos(a)*.10, y+.01, z+Math.sin(a)*.10, vx*(.15+.45*R())+Math.cos(a)*q, .8+3.4*R()*f+O.gx*vx+O.gz*vz > 0 ? .8+3.4*R()*f : .8, vz*(.15+.45*R())+Math.sin(a)*q, O.gx, O.gz, .0022+.010*R()*R()*R()*(.6+.6*f), now)
    }
    const l = Math.round(2+7*f);
    for (let i = 0;i < l;i++) {
      const a = R()*TAU, q = .7+2.2*R();
      throwLeaf(x+Math.cos(a)*.4, y+.02, z+Math.sin(a)*.4, vx*.35+Math.cos(a)*q, 1.4+2.4*R(), vz*.35+Math.sin(a)*q, O.gx, O.gz, now)
    }
  }
  function reset() {
    for (const g of G0)
      if (g.t < 1e8) setT(g, 1e9);
    for (const q of tr) q.on = 0
  }
  function rider(r,dt) {
    const v = r.v, fx = Math.sin(r.h), fz = -Math.cos(r.h), rx = -fz, rz = fx, s = clamp(r.s, 0, K.LEN-.2), ru = K.ruin(s);
    const plank = !r.air && Math.abs(r.y-K.axisY(s)) > .22;
    if (!r.air && pr.air && r.landV > 1.2 || (r.landT < pr.landT-.05 && r.landV > 1.2 && !r.air)) {
      if (!plank) burst(r.x, r.y, r.z, clamp((r.landV-1)/8, .06, 1.2), r.vx, r.vz, s)
    }
    pr.air = r.air;
    pr.landT = r.landT;
    if (r.air || r.crash || plank || v < .6) {
      tr[0].on = tr[1].on = 0;
      if (!r.crash) return
    }
    ground(s, O);
    const st = O.st;
    if (r.crash) {
      if (r.crashT < .9 && v > 1) {
        accD += dt*Math.min(70, v*9);
        while (accD > 1) {
          accD--;
          puff(r.x+(R()-.5)*.9, K.axisY(s)+.05, r.z+(R()-.5)*.9, r.vx*(.25+.3*R())+(R()-.5)*1.2, .10+R()*.35, r.vz*(.25+.3*R())+(R()-.5)*1.2, .06+.06*R(), (.10+.13*ru)*(.6+.6*R()), .8+.9*R(), clamp(1-ru*1.2, 0, 1), now)
        }
      }
      return
    }
    // ---- dust from the rear wheel, a little from the front one: one puff every 13 cm; ruin, braking and speed make it denser, not more
    const hard = .30*r.brake*sm(3, 9, v)+1.0*Math.min(1, r.skid), loose = sm(.12, .75, ru)+(K.LEN-s < 52 ? .35 : 0),
      al = (.012+.135*loose+hard*(.075+.12*loose))*sm(1.5, 9, v);
    accD += dt*v/.13*(1+.8*hard);
    if (accD > 6) accD = 6;
    while (accD > 1) {
      accD--;
      const a1 = al*(.25+1.3*R())*(.35+1.3*sm(.25, .75, .5+.5*Math.sin(dist*1.9+2.3*Math.sin(dist*.53))));
      if (a1 < .0065) continue;
      const w = R() < .80, o = w ? -.66 : .60, sd = (R()-.5)*(.09+.16*loose), bk = R()*v*dt;
      puff(r.x+fx*(o-bk)+rx*sd, r.y+.035, r.z+fz*(o-bk)+rz*sd, fx*v*(.18+.34*R())+rx*((R()-.5)*(.5+1.5*hard+1.1*loose)-r.steer*r.skid*1.6), .06+.38*R()*(.5+hard*.7+.03*v)+(O.gx*fx+O.gz*fz)*v*.18, fz*v*(.18+.34*R())+rz*((R()-.5)*(.5+1.5*hard+1.1*loose)-r.steer*r.skid*1.6), (.055+.045*R())*(1+.35*hard+.35*loose), Math.min(.20, a1), .55+.75*R()+.35*loose, clamp(1-loose*1.1, 0, 1), now)
    }
    // ---- grit
    accC += dt*v*(.05+.75*ru+2.2*r.skid+.5*r.brake*sm(3, 9, v)+(st ? .35 : 0));
    while (accC > 1) {
      accC--;
      const o = R() < .75 ? -.66 : .60, sd = (R()-.5)*.5;
      chip(r.x+fx*o, r.y+.01, r.z+fz*o, fx*v*(.15+.5*R())+rx*sd*v*.35, .5+1.9*R()*(.5+v*.05), fz*v*(.15+.5*R())+rz*sd*v*.35, O.gx, O.gz, .0014+.0040*R()*R(), now)
    }
    // ---- leaves drawn up behind him
    const near = clamp(1-(hw(s, r.t < 0 ? -1 : 1)-Math.abs(r.t))/1.3, 0, 1);
    accL += dt*v*(.10+.22*ru+.40*near*near+.25*r.skid)*sm(2.5, 8, v);
    while (accL > 1) {
      accL--;
      const sd = (R()-.5)*1.2, b = -.3-1.1*R();
      throwLeaf(r.x+fx*b+rx*sd, r.y+.03, r.z+fz*b+rz*sd, fx*v*(.22+.42*R())+rx*(sd*1.4+(R()-.5)), .9+2.2*R()*Math.min(1.4, v*.09)+(O.gx*fx+O.gz*fz)*v*.3, fz*v*(.22+.42*R())+rz*(sd*1.4+(R()-.5)), O.gx, O.gz, now)
    }
    // ---- tracks: only where the wheels touch flat ground
    if (st || r.rough > .92) {
      tr[0].on = tr[1].on = 0;
      return
    }
    dist += v*dt;
    uDi.value = dist;
    tl += v*dt;
    const step = r.skid > .2 ? .16 : .30;
    if (tl < step) return;
    tl = 0;
    const ca = 1-K.slope(s)*0, yr = K.axisY(clamp(s-.62, 0, K.LEN))+.012, yf = K.axisY(clamp(s+.62, 0, K.LEN))+.012, sk = clamp(r.skid*1.3, 0, 1);
    if (yr < -900 || K.zoneAt(clamp(s+.9, 0, K.LEN-.1)).kind == 'g') {
      tr[0].on = tr[1].on = 0;
      return
    }
    const wo = .010*Math.sin(dist*1.7+2*Math.sin(dist*.31));
    lay(tr[0], r.x-fx*.62+rx*wo, yr, r.z-fz*.62+rz*wo, rx, rz, .027*(1+.18*Math.sin(dist*2.9)), sk, dist, now, loose);
    lay(tr[1], r.x+fx*.62+rx*.012*Math.sin(dist*.9), yf, r.z+fz*.62+rz*.012*Math.sin(dist*.9), rx, rz, .024, clamp(sk*.35, 0, 1), dist, now, loose)
  }
  function update(t,dt,st) {
    now = t;
    const r = st.r, c = st.cam, s = st.s || 0;
    const jump = Math.abs(s-pr.s) > 25;
    if (jump && pr.s >= 0) {
      for (const q of tr) q.on = 0;
      if (s < pr.s-40) reset()
    }
    pr.s = s
    if (r && dt > 0 && st.mode != 'menu' && st.mode != 'pause') rider(r, dt)
    if (!seat && mods.plants) sit()
    // startled birds
    const vv = r ? r.v : st.mode === undefined ? 0 : 0;
    for (let i = 0;i < G0.length;i++) {
      const g = G0[i];
      if (g.t > 1e8 && s > g.s-14-Math.min(20, vv*1.1) && s < g.s+12 && (vv > 1.5)) setT(g, t)
    }
    // the eagles keep to the valley beside and ahead of him
    {
      const q = clamp(s+95, 0, K.LEN-1);
      K.at(q, 58, O);
      const k = egI && Math.abs(O.x-uEg.value.x)+Math.abs(O.z-uEg.value.z) < 350 ? 1-Math.exp(-dt*.16) : 1;
      egI = 1;
      uEg.value.x += (O.x-uEg.value.x)*k;
      uEg.value.z += (O.z-uEg.value.z)*k;
      uEg.value.y += (O.y+4-uEg.value.y)*k
    }
    // now and then the wind lifts dust off the bare ground of the ruins
    if (st.mode != 'pause') {
      amb += dt*(.35+2.6*K.ruin(clamp(s+14, 0, K.LEN-1)));
      if (amb > 1) {
        amb -= 1;
        const q = clamp(s+5+24*R(), 0, K.LEN-1);
        if (K.deckY(q) > -900 && K.ruin(q) > .15) {
          K.at(q, (R()-.5)*3.6, O);
          puff(O.x, K.axisY(q)+.06, O.z, U.uWind.value.x*(1+2*R()), .06+.15*R(), U.uWind.value.y*(1+2*R()), .20+.20*R(), .020+.030*R(), 2.5+2*R(), 0, t)
        }
      }
    }
    kick.visible = t-kT < 8;
    chips.visible = t-cT < 4.5;
    dust.visible = t < dT;
    track.visible = tn > 0;
    uMo.value = (st.q == 'low' ? .7 : st.q == 'tiny' ? .5 : 1)*(1-sm(3, 7, r ? r.v : 0));
    motes.visible = uMo.value > 0;
    flocks(t, st.q == 'tiny' ? 1 : 0);
    fg.instanceCount = st.q == 'tiny' ? 45 : st.q == 'low' ? 70 : st.q == 'medium' ? 110 : NF
  }
  // the tops of the parapets are known for certain only when wall and plants stand: seat the birds once more
  let seat = 0;
  const sit = () => {
    seat = 1;
    for (const g of G0)
      for (let i = g.i;i < g.e;i++) {
        if (!SE[i]) continue;
        const[s,sd] = SE[i];
        ba.iA.setY(i, K.axisY(s)+mods.plants.topY(s, sd))
      }
    ba.iA.needsUpdate = true
  }
  function event(n,f,d,r) {
    if (n == 'respawn' || n == 'start') {
      for (const q of tr) q.on = 0;
      if (n == 'start') reset()
    }
    if (n == 'smash' && r) burst(r.x, r.y+.2, r.z, .7, r.vx, r.vz, r.s)
  }
  return{root,update,event,moved() {for (const q of tr) q.on = 0},burst,puff,chip,birds,eagles,G0,tris:{bird:BG.tris,eagle:EG.tris}}
}
