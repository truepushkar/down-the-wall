// everything that moves on the towers: lanterns, pennants, banners, beacon smoke and fire, dust shafts in the passages, two real lights near the camera
import * as T from 'three'
import {U,COMMON,SUN,V3} from './core.js'
const val = v => ({value:v}), TAU = Math.PI*2
let sd = 5;
const rnd = () => {
  sd = Math.imul(sd^sd>>>15, 1|sd);
  sd = sd+Math.imul(sd^sd>>>7, 61|sd)^sd;
  return((sd^sd>>>14)>>>0)/4294967296
}
// a lantern of height 1 hanging from the origin: cord, cap, ribbed paper body, cap, tassel
function lanternGeo(cord) {
  const p = [], n = [], u = [], c = [], ix = [],
    turn = (pr,seg,k) => {
      const o = p.length/3, m = pr.length;
      for (let i = 0;i < m;i++) {
        const a = pr[Math.max(0, i-1)], b = pr[Math.min(m-1, i+1)];
        let nx = -(b[1]-a[1]), ny = b[0]-a[0];
        const l = Math.hypot(nx, ny) || 1;
        nx /= l;
        ny /= l;
        if (nx < 0 && k < .9) {
          nx = -nx;
          ny = -ny
        }
        for (let j = 0;j <= seg;j++) {
          const t = j/seg*TAU, x = Math.cos(t), z = Math.sin(t);
          p.push(pr[i][0]*x, pr[i][1], pr[i][0]*z);
          n.push(nx*x, ny, nx*z);
          u.push(j/seg, i/(m-1));
          c.push(k, 0, 1)
        }
      }
      for (let i = 0;i < m-1;i++)
        for (let j = 0;j < seg;j++) {
          const a = o+i*(seg+1)+j, b = a+seg+1;
          ix.push(a, a+1, b, b, a+1, b+1)
        }
    }
  const y = -cord, R = .47, H = .74, body = [];
  for (let i = 0;i <= 12;i++) {
    const t = -1+2*i/12;
    body.push([R*Math.pow(1-Math.pow(Math.abs(t), 2.6)*.80, .5),y-.10-H/2-t*H/2])
  }
  turn([[.009,0],[.009,y]], 5, 1);
  turn([[0,y+.005],[.11,y-.01],[.225,y-.05],[.245,y-.085],[.245,y-.125],[.20,y-.135]], 18, .5);
  turn(body, 36, 0);
  const z = y-.10-H;
  turn([[.20,z+.035],[.245,z+.025],[.245,z-.02],[.20,z-.05],[.06,z-.075],[0,z-.08]], 18, .5);
  turn([[.012,z-.07],[.012,z-.14],[.04,z-.15],[.052,z-.19],[.030,z-.215],[.05,z-.25],[.062,z-.50],[.066,z-.56],[0,z-.56]], 12, 1)
  const g = new T.BufferGeometry;
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(p),3));
  g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n),3));
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array(u),2));
  g.setAttribute('aC', new T.BufferAttribute(new Float32Array(c),3));
  // look outwards everywhere
  const q = (i,k) => p[i*3+k];
  for (let t = 0;t < ix.length;t += 3) {
    const[a,b,d] = [ix[t],ix[t+1],ix[t+2]], ax = q(b, 0)-q(a, 0), ay = q(b, 1)-q(a, 1), az = q(b, 2)-q(a, 2), bx = q(d, 0)-q(a, 0),
      by = q(d, 1)-q(a, 1), bz = q(d, 2)-q(a, 2),
      f = (ay*bz-az*by)*n[a*3]+(az*bx-ax*bz)*n[a*3+1]+(ax*by-ay*bx)*n[a*3+2]+(ay*bz-az*by)*n[d*3]+(az*bx-ax*bz)*n[d*3+1]+(ax*by-ay*bx)*n[d*3+2];
    if (f < 0) {
      ix[t+1] = d;
      ix[t+2] = b
    }
  }
  g.setIndex(ix);
  return g
}
const FXV = `precision highp float;out vec2 vQ;out vec3 vP;out vec4 vA;`
export async function life({T:_t,P,K,root,TW,J,X,tick}) {
  X.reg(J);
  const collide = [], lan = [], LG = [lanternGeo(.62),lanternGeo(1.2)], m4 = new T.Matrix4, q4 = new T.Quaternion, E = new T.Euler, cl = new T.PlaneGeometry(1,1,30,10);
  {
    const p = cl.attributes.position, u = cl.attributes.uv;
    for (let i = 0;i < p.count;i++) {
      const x = p.getX(i)+.5, y = .5-p.getY(i);
      u.setXY(i, x, y);
      p.setXYZ(i, x, y, 0)
    }
  }
  const loc = (w,L,x,y,u) => V3(x, y, L/2-u), glow = [], smoke = [], flags = []
  for (const id in TW) {
    const w = TW[id], D = J.x[id];
    if (!D) continue;
    const L = D.L, x = D.x;
    w.anim = []
    for (const ty of[0,1]) {
      const l = (x.lan || []).filter(a => a[4] == ty);
      if (!l.length) continue;
      const m = new T.InstancedMesh(LG[ty].clone(),X.lantern,l.length), A = new Float32Array(l.length*4), cord = ty ? 1.2 : .62;
      m.geometry.setAttribute('aI', new T.InstancedBufferAttribute(A,4).setUsage(T.DynamicDrawUsage));
      m.matrixAutoUpdate = false;
      const c = V3();
      let R = 0
      l.forEach((a,i) => {
        const s = a[3], p = loc(w, L, a[0], a[1]+cord*s, a[2]);
        m.setMatrixAt(i, m4.compose(p, q4.identity(), V3(s, s, s)));
        c.add(p);
        A[i*4+2] = rnd();
        A[i*4+3] = .85+.3*rnd();
        const wp = V3(p.x, p.y-(cord+.47)*s, p.z).applyMatrix4(w.root.matrix);
        lan.push({w,m,i,A,s,x:p.x,y:p.y,z:p.z,wp,ax:0,az:0,vx:0,vz:0,ph:rnd()*TAU,om:Math.sqrt(9.8/((cord+.5)*s)),g:A[i*4+3]});
        glow.push([wp,s*.5,1,rnd()])
      });
      c.multiplyScalar(1/l.length);
      for (let i = 0;i < l.length;i++) {
        m.getMatrixAt(i, m4);
        R = Math.max(R, V3().setFromMatrixPosition(m4).distanceTo(c))
      }
      m.boundingSphere = new T.Sphere(c,R+2.5);
      m.geometry.boundingSphere = m.boundingSphere;
      m.userData.casc = 3;
      m.name = id+'lanterns';
      w.root.add(m);
      w.anim.push(m);
      m.userData.far = 420
    }
    for (const a of x.lamp || []) {
      const wp = loc(w, L, a[0], a[1], a[2]).applyMatrix4(w.root.matrix);
      glow.push([wp,.10,2,rnd()]);
      lan.push({w,wp,lamp:1,g:.55,s:.3})
    }
    const F = [...(x.pen || []).map(a => [0,...a]),...(x.ban || []).map(a => [1,...a])];
    if (F.length) {
      const m = new T.InstancedMesh(cl.clone(),X.cloth,F.length), A = new Float32Array(F.length*4), c = V3(), ps = [];
      F.forEach((a,i) => {
        const p = loc(w, L, a[1], a[2], a[3]);
        ps.push(p);
        c.add(p);
        A.set([a[0],a[4],a[5],rnd()], i*4);
        if (a[0]) {
          const back = a[3] > L/2;
          m4.makeRotationY(back ? Math.PI : 0).setPosition(p)
        } else m4.makeTranslation(p.x, p.y, p.z);
        m.setMatrixAt(i, m4)
      });
      m.geometry.setAttribute('aI', new T.InstancedBufferAttribute(A,4));
      c.multiplyScalar(1/F.length);
      let R = 0;
      for (const p of ps) R = Math.max(R, p.distanceTo(c));
      m.boundingSphere = new T.Sphere(c,R+9);
      m.geometry.boundingSphere = m.boundingSphere;
      m.matrixAutoUpdate = false;
      m.userData.casc = 6;
      m.name = id+'flags';
      m.userData.far = 2500;
      w.root.add(m);
      w.anim.push(m);
      flags.push({w,m,F,ps,A})
    }
    for (const a of x.fire || []) {
      const wp = loc(w, L, a[0], a[1], a[2]).applyMatrix4(w.root.matrix);
      smoke.push({w,wp,s:a[3],k:a[4] || 1});
      glow.push([wp.clone().add(V3(0, .3*a[3], 0)),.75*a[3],3,rnd()])
    }
    for (const c of D.col || []) {
      const p = V3(c[0], 0, L/2-c[1]).applyMatrix4(w.root.matrix);
      if (c.length == 3) collide.push({x:p.x,z:p.z,r:c[2],y0:p.y-.2,y1:p.y+2.6});
      else
        collide.push({x:p.x,z:p.z,hx:c[2],hz:c[3],h:w.h,y0:p.y-.2,y1:p.y+(c[2] > 1 ? .3 : 2.4)})
    }
    await tick()
  }
  root.updateMatrixWorld(true)
  // ---------------------------------------------------------------- pictures drawn over the finished frame: P.fx (no depth buffer there, so they look into the distance image themselves)
  const D = P.D,
    keep = {
      blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
      blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,depthTest:false,depthWrite:false,transparent:true,
      glslVersion:T.GLSL3
    },
    uv = {...U,tV:D.tV,uR:D.uR,uGl:X.art.uniforms.uGl}
  // glow round every flame; from afar it never gets smaller than about two pixels, so the gate is a chain of lights from a kilometre away
  const gn = glow.length, gg = new T.InstancedBufferGeometry;
  gg.setAttribute('position', new T.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));
  gg.setIndex([0,1,2,0,2,3]);
  const ga = new Float32Array(gn*4), gb = new Float32Array(gn*2);
  glow.forEach((g,i) => {
    ga.set([g[0].x,g[0].y,g[0].z,g[1]], i*4);
    gb.set([g[2],g[3]], i*2)
  });
  gg.setAttribute('aA', new T.InstancedBufferAttribute(ga,4));
  gg.setAttribute('aB', new T.InstancedBufferAttribute(gb,2));
  gg.instanceCount = gn
  const gm = new T.ShaderMaterial({
    ...keep,uniforms:uv,
    vertexShader:FXV+`in vec4 aA;in vec2 aB;uniform vec3 uCamW;uniform sampler2D tV;uniform vec2 uR;uniform float uT;
 void main(){vec3 c=aA.xyz-uCamW;float d=length(c),k=aB.x;vec4 v=vec4(mat3(viewMatrix)*c,1.),q=projectionMatrix*v;gl_Position=vec4(2.,2.,2.,1.);vQ=position.xy;vP=c;vA=vec4(0.);if(q.w<.3)return;vec2 u=q.xy/q.w*.5+.5;float o=0.;for(int i=0;i<4;i++){vec2 e=vec2(i==0?1.:i==1?-1.:0.,i==2?1.:i==3?-1.:0.)*max(1.5/uR,.25*aA.w*vec2(projectionMatrix[0][0],projectionMatrix[1][1])/q.w*.5);float z=textureLod(tV,u+e,0.).b;o+=(z<=0.||z>d-aA.w*1.3-.15-d*.004)?.25:0.;}
  if(o<=0.)return;float s=aA.w*(k>2.5?2.2:k>1.5?3.2:2.7),px=2.*d/(projectionMatrix[1][1]*uR.y),mn=px*(k>2.5?8.:k>1.5?2.6:4.4);float gain=1.;if(s<mn){gain=pow(s/mn,k>2.5?.45:.85);s=mn;}float fl=.9+.1*sin(uT*8.+aB.y*50.)*sin(uT*5.1+aB.y*23.);v.xy+=position.xy*s;gl_Position=projectionMatrix*v;vA=vec4(o*gain*fl,k,smoothstep(1.2,4.,d),smoothstep(60.,500.,d));}`,
    fragmentShader:COMMON+`in vec2 vQ;in vec3 vP;in vec4 vA;out vec4 oC;uniform float uGl;void main(){if(vA.x<=0.)discard;float r=length(vQ);if(r>1.)discard;float g=pow(1.-r,2.6)+.6*exp(-r*r*34.)*vA.w*3.;vec3 c=vA.y>1.5?vec3(1.,.50,.14):vec3(1.,.27,.055);float a=vA.y>2.5?.55:vA.y>1.5?.85:.105;if(vA.y>1.5&&vA.y<2.5){vec2 q=vQ*vec2(3.4,1.9)*3.2;q.y+=.25;float f=smoothstep(1.,.1,length(vec2(q.x/(1.05-.45*clamp(q.y,-1.,1.4)),q.y*.62)));g=g*.35+f*f*5.;}
  float ex=exp(-length(vP)*uFog.x*.5);oC=vec4(c*g*a*vA.x*uGl*mix(1.,11.,vA.w*vA.w)*vA.z*mix(ex,1.,.6)*2.4,0.);}`
  })
  const gM = new T.Mesh(gg,gm);
  gM.name = 'tw_glow';
  gM.frustumCulled = false;
  gM.renderOrder = 5;
  P.fx.add(gM)
  // smoke: one ribbon per fire that always turns to the camera. Noise climbs through it, its grain grows with the width, a second look towards the sun gives the shaded side
  let sM = null, fM = null, wM = null;
  if (smoke.length) {
    const NS = 44, ps = [], ix = [];
    for (let i = 0;i <= NS;i++) {
      ps.push(-1, i/NS, 0, 1, i/NS, 0);
      if (i < NS) {
        const a = i*2;
        ix.push(a, a+1, a+3, a, a+3, a+2)
      }
    }
    const sg = new T.InstancedBufferGeometry;
    sg.setAttribute('position', new T.BufferAttribute(new Float32Array(ps),3));
    sg.setIndex(ix);
    const so = new Float32Array(smoke.length*4), sp = new Float32Array(smoke.length*2);
    smoke.forEach((f,i) => {
      so.set([f.wp.x,f.wp.y,f.wp.z,f.s], i*4);
      sp.set([f.k == 2 ? 135 : 62,i*7.3], i*2)
    });
    sg.setAttribute('aA', new T.InstancedBufferAttribute(so,4));
    sg.setAttribute('aB', new T.InstancedBufferAttribute(sp,2));
    sg.instanceCount = smoke.length
    const WID = `float wid(float h,float s){return (.30+.135*h/(1.+h*.012))*s;}`
    sM = new T.Mesh(sg,new T.ShaderMaterial({
      ...keep,uniforms:uv,
      vertexShader:FXV+`in vec4 aA;in vec2 aB;out vec2 vS;uniform vec3 uCamW,uSunD;uniform vec4 uWind;uniform float uT;`+WID+`
 vec3 ctr(float h){float d=uWind.z*(.10*h+.0032*h*h);vec2 w=normalize(uWind.xy),q=vec2(-w.y,w.x);float a=smoothstep(0.,6.,h)*wid(h,aA.w);return aA.xyz+vec3(0.,h-.25*aA.w,0.)+vec3(w.x,0.,w.y)*(d+a*.55*sin(h*.115-uT*.42+aB.y))+vec3(q.x,0.,q.y)*a*.50*sin(h*.083-uT*.33+aB.y*2.);}
 void main(){float y=position.y,h=aB.x*y*y;vec3 c=ctr(h)-uCamW,t=normalize(ctr(h+.5)-uCamW-c),v=normalize(c),x=normalize(cross(v,t));float w=wid(h,aA.w);c+=x*position.x*w*1.7;vP=c;vQ=vec2(position.x*1.7,h);vA=vec4(w,aB.y,aB.x,aA.w);vS=vec2(dot(uSunD,x),dot(uSunD,t));gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*c,1.);}`,
      fragmentShader:COMMON+`in vec2 vQ,vS;in vec3 vP;in vec4 vA;out vec4 oC;uniform sampler2D tV;uniform vec2 uR;
 float one(vec2 p,float l){vec3 q=vec3(p.x,p.y,p.x*.31+vA.y+uT*.10*l)/(7.5*l);return texture(tN3,q).r*.62+texture(tN3,q*2.3+.37).g*.38;}
 float den(vec2 p,float w,float x){float l=log2(w/.42),i=floor(l),f=l-i,L=.42*exp2(i),n=mix(one(p,L*.8),one(p,L*1.6),f);return sat((1.05-x*x*1.05)*1.05+(n-.5)*3.0-mix(.42,.22,step(100.,vA.z)));}
 void main(){float h=vQ.y,w=vA.x,d=length(vP),z=texture(tV,gl_FragCoord.xy/uR).b,so=z<=0.?1.:sat((z-d)/(w*1.2));if(so<=0.)discard;vec2 p=vec2(vQ.x*w,h-uT*(1.5+.8*vA.w));p.x+=w*.35*(texture(tN3,vec3(p.yx*.05/max(.4,w*.4),vA.y)).r-.5);float a=den(p,w,vQ.x);if(a<=.004)discard;
  float s1=den(p+vS*w*.45,w,vQ.x+vS.x*.45),s2=den(p+vS*w*.95,w,vQ.x+vS.x*.95),sh=exp(-(s1*1.3+s2*.9)*mix(1.5,.8,smoothstep(0.,60.,h)));float T0=2.7*(vA.z>100.?2.3:1.)/(1.+w*mix(.42,.30,step(100.,vA.z))),al=(1.-exp(-a*T0))*smoothstep(1.,.45,h/vA.z)*smoothstep(0.,.5,h)*so*smoothstep(.5,2.5,d);
  vec3 V=normalize(vP);float mu=dot(V,uSunD);vec3 W=vP+uCamW,sun=sunAt(W.y)*csh(W)*(.10+.32*pow(sat(mu*.5+.5),6.)+.10*sat(-mu))*2.2,L=sun*sh+env(vec3(0.,1.,0.),1.)*.36+env(normalize(vec3(-uSunD.x,.1,-uSunD.z)),1.)*.14;vec3 c=mix(vec3(.34,.32,.30),vec3(.66,.645,.63),smoothstep(0.,14.,h))*L;c+=vec3(1.,.30,.06)*(3.4*exp(-h*1.5/vA.w)+.35*exp(-h*.45)); 
  float ex=exp(-d*uFog.x*.55);c=mix(env(normalize(vec3(V.x,.05,V.z)),.15),c,ex);al*=mix(.75,1.,ex);oC=vec4(c*al,al);}`
    }));
    sM.name = 'tw_smoke';
    sM.frustumCulled = false;
    sM.renderOrder = 3;
    P.fx.add(sM)
    // flames: five tongues in every basket, sparks above them
    const fq = [[0,0,0,1.25],[.34,-.05,.10,.95],[-.32,-.02,-.12,1.],[.06,-.05,-.34,.85],[-.10,-.08,.34,.8]],
      fa = new Float32Array(smoke.length*20), fb = new Float32Array(smoke.length*5), fg = new T.InstancedBufferGeometry;
    smoke.forEach((f,i) => fq.forEach((q,k) => {
      fa.set([f.wp.x+q[0]*f.s,f.wp.y+(q[1]-.25)*f.s,f.wp.z+q[2]*f.s,q[3]*f.s], (i*5+k)*4);
      fb[i*5+k] = i*3.1+k*1.7
    }));
    fg.setAttribute('position', gg.attributes.position);
    fg.setIndex([0,1,2,0,2,3]);
    fg.setAttribute('aA', new T.InstancedBufferAttribute(fa,4));
    fg.setAttribute('aB', new T.InstancedBufferAttribute(fb,1));
    fg.instanceCount = smoke.length*5
    fM = new T.Mesh(fg,new T.ShaderMaterial({
      ...keep,uniforms:uv,
      vertexShader:FXV+`in vec4 aA;in float aB;uniform vec3 uCamW;uniform vec4 uWind;uniform float uT;void main(){vec3 c=aA.xyz-uCamW;vec3 z=normalize(vec3(c.x,0.,c.z)),x=vec3(-z.z,0.,z.x);float y=position.y*.5+.5;c+=x*position.x*aA.w*.62+vec3(0.,1.,0.)*(y*2.3-.15)*aA.w;c.xz+=normalize(uWind.xy)*uWind.z*.22*y*y*aA.w;vP=c;vQ=position.xy;vA=vec4(aB,aA.w,0.,0.);gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*c,1.);}`,
      fragmentShader:COMMON+`in vec2 vQ;in vec3 vP;in vec4 vA;out vec4 oC;uniform sampler2D tV;uniform vec2 uR;void main(){float z=texture(tV,gl_FragCoord.xy/uR).b,d=length(vP);if(z>0.&&z<d-1.3*vA.y)discard;vec2 q=vQ;float y=q.y*.5+.5,s=vA.x*3.7;vec2 k=vec2(q.x*1.3+s,y*1.9-uT*1.55);float n=fb2(k*1.7+s)*.66+.34*n2(k*vec2(8.,4.)+vec2(s,-uT*2.1)),m=n2(vec2(q.x*2.+s,y*2.4-uT*2.6));q.x+=(n2(vec2(y*2.2-uT*1.7,s))-.5)*.9*y;float w=.60*pow(1.-y,.70)*smoothstep(-.04,.18,y);float f=smoothstep(w,w*.10,abs(q.x)+(n-.42)*.62*y);f*=smoothstep(1.02,.35,y+(m-.5)*1.1)*smoothstep(.20,.50,n+f*.42-.32*y);
 vec2 e=vec2(vQ.x*5.+s,y*7.-uT*2.4),ei=floor(e),ef=fract(e)-.5-(h22(ei)-.5)*.7;float sp=step(.80,h21(ei+3.))*smoothstep(.07,.015,length(ef*vec2(1.,.55)))*smoothstep(.25,.5,y)*smoothstep(1.,.6,y)*smoothstep(1.,.5,abs(vQ.x));if(f+sp<.01)discard;float hot=f*(1.25-y*1.05);vec3 c=mix(vec3(1.7,.20,.012),vec3(3.6,1.05,.12),smoothstep(.15,.55,hot));c=mix(c,vec3(5.6,3.1,.85),smoothstep(.50,1.05,hot));oC=vec4(c*f*f*1.15+vec3(6.,2.,.4)*sp,f*.18);}`
    }));
    fM.name = 'tw_fire';
    fM.frustumCulled = false;
    fM.renderOrder = 4;
    P.fx.add(fM)
    // the lights of the gate on the water: long broken streaks below their mirror images, drawn only where the picture shows the lake
    const wl2 = [];
    const g6 = TW.T6;
    if (g6) {
      for (const f of smoke)
        if (f.k == 2) wl2.push([f.wp,5.2,1]);
      const gr = {};
      for (const l of lan)
        if (l.w === g6 && !l.lamp && l.wp.y > g6.y+8) {
          const k = Math.round(l.x/5)+'|'+(l.wp.y > g6.y+19)+'|'+(l.z > 0);
          (gr[k] = gr[k] || []).push(l.wp)
        }
      for (const k in gr) {
        const c = V3();
        gr[k].forEach(p => c.add(p));
        wl2.push([c.multiplyScalar(1/gr[k].length),1.3,.42*gr[k].length])
      }
    }
    if (wl2.length) {
      const n = wl2.length, wa = new Float32Array(n*4), wb = new Float32Array(n);
      wl2.forEach((q,i) => {
        wa.set([q[0].x,q[0].y,q[0].z,q[1]], i*4);
        wb[i] = q[2]
      });
      const wg = new T.InstancedBufferGeometry;
      wg.setAttribute('position', gg.attributes.position);
      wg.setIndex([0,1,2,0,2,3]);
      wg.setAttribute('aA', new T.InstancedBufferAttribute(wa,4));
      wg.setAttribute('aB', new T.InstancedBufferAttribute(wb,1));
      wg.instanceCount = n
      wM = new T.Mesh(wg,new T.ShaderMaterial({
        ...keep,uniforms:{...uv,uLk:val(K.LAKE)},
        vertexShader:FXV+`in vec4 aA;in float aB;uniform vec3 uCamW;uniform float uLk;uniform vec2 uR;void main(){vec3 c=vec3(aA.x,2.*uLk-aA.y,aA.z)-uCamW;float d=length(c),px=2.*d/(projectionMatrix[1][1]*uR.y),w=max(aA.w*.55,px*2.6),l=max(aA.w*6.,d*.055);vec4 v=vec4(mat3(viewMatrix)*c,1.);v.xy+=position.xy*vec2(w,l);vP=c;vQ=position.xy;vA=vec4(aB*min(1.,aA.w*.55/w),aA.x*.37,w,l);gl_Position=projectionMatrix*v;}`,
        fragmentShader:COMMON+`in vec2 vQ;in vec3 vP;in vec4 vA;out vec4 oC;uniform sampler2D tV;uniform vec2 uR;uniform float uLk,uGl;uniform mat4 projectionMatrix;void main(){vec2 u=gl_FragCoord.xy/uR;float z=texture(tV,u).b;if(z<=0.)discard;vec2 q=(u*2.-1.)/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);vec3 D=normalize(transpose(mat3(viewMatrix))*vec3(q,-1.));vec3 W=uCamW+D*z;if(abs(W.y-uLk)>.5+z*.0016)discard;
 float r=n2(vec2(W.x*.9+W.z*.5,W.z*.7-W.x*.3)*1.7+uT*vec2(.5,.35)),r2=n2(W.xz*.45-uT*.22);float a=exp(-vQ.x*vQ.x*3.2-vQ.y*vQ.y*2.6)*smoothstep(.30,.75,r*.65+r2*.45+.12);oC=vec4(vec3(1.,.34,.075)*a*vA.x*uGl*1.5*exp(-z*uFog.x*.5),0.);}`
      }));
      wM.name = 'tw_water';
      wM.frustumCulled = false;
      wM.renderOrder = 1;
      P.fx.add(wM)
    }
  }
  // dust in the passage: a box is marched and asks the sun's shadow map, so the beams come from the real openings. Light is lost on the way through the dust and never outshines what the beam falls on
  const bx = new T.BoxGeometry(1,1,1),
    bm = new T.ShaderMaterial({
      ...keep,side:T.BackSide,
      uniforms:{...uv,uL:val(new T.Matrix4),uBa:val(V3()),uBb:val(V3()),uK:val(0),uSt:val(18)},
      vertexShader:FXV+`uniform vec3 uCamW;void main(){vec3 c=(modelMatrix*vec4(position,1.)).xyz-uCamW;vP=c;vQ=uv;vA=vec4(0.);gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*c,1.);}`,
      fragmentShader:COMMON+`in vec2 vQ;in vec3 vP;in vec4 vA;out vec4 oC;uniform sampler2D tV;uniform vec2 uR;uniform mat4 uL;uniform vec3 uBa,uBb;uniform float uK,uSt;
 float sh0(vec3 p){vec3 q=(uSM[0]*vec4(p,1.)).xyz;if(all(lessThan(abs(q-.5),vec3(.49))))return textureLod(uS0,q-vec3(0,0,uSB.x),0.);return shad1(p);}
 void main(){vec3 d=normalize(vP),lo=(uL*vec4(uCamW,1.)).xyz,ld=mat3(uL)*d,sl=mat3(uL)*uSunD;vec3 a=(uBa-lo)/ld,b=(uBb-lo)/ld,mn=min(a,b),mx=max(a,b);float t0=max(max(mn.x,mn.y),max(mn.z,.25)),t1=min(mx.x,min(mx.y,mx.z)),z=texture(tV,gl_FragCoord.xy/uR).b;if(z>0.)t1=min(t1,z);if(t1<=t0+.02)discard;
  int N=int(uSt);float j=ign(gl_FragCoord.xy),j2=fract(j*7.31+.37),dt=(t1-t0)/uSt,o=0.,tr=1.;vec3 sx=normalize(cross(uSunD,vec3(0.,1.,0.))),sy=cross(uSunD,sx);
  for(int i=0;i<N;i++){float t=t0+(float(i)+j)*dt;vec3 p=d*t,l=lo+ld*t,q=mix((uBa-l)/sl,(uBb-l)/sl,step(0.,sl));float in_=min(q.x,min(q.y,q.z));float an=6.283*fract(j2+float(i)*.618),rr=(.008+.018*in_)*sqrt(fract(j+float(i)*.755));float s=sh0(p+(sx*cos(an)+sy*sin(an))*rr);
   vec3 w=p+uCamW;float n=texture(tN3,w*.045+vec3(uT*.006,-uT*.003,uT*.002)).r*.40+texture(tN3,w*.16+vec3(-uT*.011,uT*.005,uT*.004)).g*.35+texture(tN3,w*.52+vec3(uT*.017,-uT*.012,0.)).r*.25;vec3 e=min(l-uBa,uBb-l);float ds=uK*(.25+1.9*smoothstep(.30,.72,n))*smoothstep(0.,.9,min(e.x,e.z)),k=exp(-ds*dt);o+=tr*(1.-k)*s*exp(-in_*.21);tr*=k;}
  float mu=dot(d,uSunD),g=.58,ph=.0795775*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)+.035;o*=ph*2.6;o=.11*(1.-exp(-o/.11));oC=vec4(sunAt(uCamW.y)*o,0.);}`
    }),
    shaft = new T.Mesh(bx,bm);
  shaft.name = 'tw_shaft';
  shaft.frustumCulled = false;
  shaft.visible = true;
  shaft.renderOrder = 2;
  P.fx.add(shaft)
  const SH = {T1:[6.1,.0,4.2,10.9,.026],T2:[5.0,0,4.2,7.9,.17],T4:[5.2,0,4.2,7.9,.045],T6:[2.3,0,6,9.9,.05]}
  const v = V3(), v2 = V3(), near = [], inv = {}, wl = new T.Vector3;
  for (const id in TW) inv[id] = TW[id].root.matrixWorld.clone().invert()
  return{
    collide,
    update(t,dt,st) {
      dt = Math.min(dt, .05);
      const c = st.cam, r = st.r, W = U.uWind.value;
      let best = null
      for (const id in TW) {
        const w = TW[id];
        for (const m of w.anim || []) m.visible = w.d < m.userData.far;
        if (SH[id] && w.d < 16 && (!best || w.d < best.d)) best = w
      }
      // ---- lanterns are pendulums: the wind leans on them, the rider's rush pushes them
      const seen = new Set;
      near.length = 0
      for (const l of lan) {
        const d = l.wp.distanceTo(c);
        l.d = d;
        if (d < 34) {
          const inn = l.lamp || (l.w.w && l.w.id != 'T5' && l.y < 3.8 && Math.abs(l.z) < (l.w.hi[2]-l.w.lo[2])/2-1.2), ci = l.w.d < .01 && l.w.ly < 4.6 && Math.abs(l.w.lx) < 6.2;
          if (inn ? ci : !ci) near.push(l)
        }
        if (l.lamp || !l.m.visible || l.w.d > 120) continue
        const wd = v.set(W.x, 0, W.y).applyQuaternion(q4.setFromRotationMatrix(inv[l.w.id])), gu = .5+.5*Math.sin(t*.63+l.ph)+.35*Math.sin(t*1.7+l.ph*2.1);
        let fx = wd.x*W.z*gu*.55, fz = wd.z*W.z*gu*.55;
        if (l.w.id != 'T5' && l.y < 4.2 && l.w.w) {
          fx *= .35;
          fz *= .35
        }
        if (r && !r.crash) {
          v2.set(r.x-l.wp.x, 0, r.z-l.wp.z);
          const q = v2.lengthSq();
          if (q < 30) {
            v2.set(r.vx || Math.sin(r.h)*r.v, 0, r.vz || -Math.cos(r.h)*r.v);
            const k = Math.exp(-q/5.5)*Math.min(1.6, r.v*r.v*.006);
            v2.normalize().transformDirection(inv[l.w.id]);
            fx += v2.x*k*6;
            fz += v2.z*k*6
          }
        }
        const o2 = l.om*l.om, ax = -o2*Math.sin(l.ax)-.55*l.vx-fz/(l.s*1.1), az = -o2*Math.sin(l.az)-.55*l.vz+fx/(l.s*1.1);
        l.vx += ax*dt;
        l.vz += az*dt;
        l.ax = Math.max(-1.1, Math.min(1.1, l.ax+l.vx*dt));
        l.az = Math.max(-1.1, Math.min(1.1, l.az+l.vz*dt));
        l.A[l.i*4] = l.ax;
        l.A[l.i*4+1] = l.az;
        seen.add(l.m)
      }
      for (const m of seen) m.geometry.attributes.aI.needsUpdate = true
      // ---- pennants turn with the wind
      for (const f of flags)
        if (f.m.visible && f.w.d < 900) {
          const wd = v.set(W.x, 0, W.y).transformDirection(inv[f.w.id]), a = Math.atan2(-wd.z, wd.x);
          f.F.forEach((q,i) => {
            if (q[0]) return;
            m4.makeRotationY(a+.16*Math.sin(t*.7+i*1.9)+.08*Math.sin(t*1.9+i)).setPosition(f.ps[i]);
            f.m.setMatrixAt(i, m4)
          });
          f.m.instanceMatrix.needsUpdate = true
        }
      // ---- the two real lights go to the flames nearest to the camera, and fade in and out so nothing pops
      near.sort((a,b) => a.d-b.d);
      const lim = near[2] ? Math.min(near[2].d, 34) : 34;
      for (let i = 0;i < 2;i++) {
        const l = near[i], p = U.uFlP.value[i], q = U.uFlC.value[i];
        if (!l) {
          p.w = 0;
          continue
        }
        const k = 1-Math.min(1, Math.max(0, (l.d/lim-.72)/.28)),
          e = (l.lamp ? .7 : (l.w.w && l.y < 3.6 && Math.abs(l.x) > 3 ? 6.5 : 1.4)*l.s*l.g)*(1+.08*Math.sin(t*9+l.wp.x)*Math.sin(t*5.7));
        p.set(l.wp.x, l.wp.y, l.wp.z, e*k*k*(3-2*k)*X.art.uniforms.uGl.value);
        if (l.lamp) q.set(1, .60, .27); else q.set(1, .47, .19)
      }
      if (sM) {
        let o = 1e9;
        for (const f of smoke) o = Math.min(o, f.wp.distanceTo(c));
        fM.visible = o < 900;
        if (wM) wM.visible = c.y > K.LAKE && TW.T6.d < 2600
      }
      if (best && st.q != 'low' && st.q != 'tiny') {
        const h = SH[best.id], u = bm.uniforms;
        shaft.visible = true;
        u.uL.value.copy(inv[best.id]);
        u.uBa.value.set(-h[0], h[1], -h[3]);
        u.uBb.value.set(h[0], h[2], h[3]);
        u.uK.value = h[4]*Math.min(1, Math.max(0, (16-best.d)/6));
        u.uSt.value = st.q == 'medium' ? 16 : 28;
        shaft.matrixAutoUpdate = false;
        shaft.matrix.makeScale(h[0]*2, h[2]-h[1], h[3]*2).setPosition(0, (h[1]+h[2])/2, 0).premultiply(best.root.matrixWorld);
        shaft.matrixWorld.copy(shaft.matrix);
        shaft.matrixWorldNeedsUpdate = false
      } else shaft.visible = false
    }
  }
}
