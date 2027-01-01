// The palace on the skyline and the towns on the slopes. Only scenery: nobody rides there.
import * as T from 'three'
import {mat} from './core.js'
import {Kit,archway,pillar,RED,BUFF,JALI,FIRE,MARBLE} from './fort_geo.js'
const TAU = Math.PI*2
// Where they stand (world metres), chosen by looking for free sight from the course: below the first stairs, on the ridge right of the second bend, beyond the lake.
// s = the place on the course the front looks at
export const SITES = [{x:-120,z:-750,s:60,size:.9},{x:740,z:-680,s:250,size:1},{x:-620,z:-1920,s:1400,size:1.3}]
// the highest shoulder of the hill near the wanted place
function site(H,o) {
  let b = null;
  for (let i = -3;i <= 3;i++)
    for (let j = -3;j <= 3;j++) {
      const x = o.x+i*12, z = o.z+j*12, y = H(x, z), v = y-.1*Math.hypot(i, j)*12;
      if (Number.isFinite(y) && (!b || v > b.v)) b = {x,y,z,v}
    }
  return b
}
function build(size) {
  const k = new Kit, tiers = [[62,40,0,15],[47,30,15,12],[31,21,27,10],[17,13,37,8]];
  k.warm = (x,y,z,nx,ny) => {
    let v = y < 0 ? .10*Math.exp(y*.07) : 0;
    for (const [,,a] of tiers) if (y >= a-.5) v = Math.max(v, .52*Math.exp(-(y-a)*.24));
    return ny > .6 ? v*.22 : v
  }
  // a great battered plinth: it hides trees and uneven ground
  k.box(RED, 0, -28.6, 0, 128, 56, 84);
  tiers.forEach(([w,d,y,h],l) => {
    k.box(l%2 ? BUFF : RED, 0, y+h/2, 0, w*2, h, d*2);
    k.box(BUFF, 0, y+h, 0, w*2+1.4, .7, d*2+1.4);
    for (const f of [0,1,2,3]) k.at(0, 0, 0, f*Math.PI/2, () => {
      const len = f%2 ? d : w, out = f%2 ? w : d;
      // battlements in one toothed band
      const n = Math.round(len*2/2.4);
      for (let i = 0;i < n;i++) k.box(BUFF, (i+.5-n/2)*len*2/n, y+h+.95, out+.45, 1.5, 1.3, .5);
      // arcades, a storey of windows over them
      const m = Math.round(len*2/4.6);
      for (let i = 0;i < m;i++) {
        const x = (i+.5-m/2)*len*2/m;
        k.add(archway(1.9, 4.6, 1.25, 2.3, .5), BUFF, x, y+.6, out+.2);
        k.box(JALI, x, y+2.6, out+.06, 2.6, 4, .1);
        if (h > 9) k.box(JALI, x, y+7.3, out+.06, 1.3, 2.1, .1);
        if (h > 11 && i%2) {
          k.box(BUFF, x, y+8.2, out+.7, 2.6, 3.6, 1.5);
          k.box(JALI, x, y+8.3, out+1.48, 1.8, 2.2, .06);
          k.dome(x, y+10, out+.7, 1.15, 0)
        }
      }
      for (let i = 0;i < n;i += 2) k.add(pillar, FIRE, (i+.5-n/2)*len*2/n, y+h-.4, out+.9, .34, .34, .34, {v:.25});
      if (l) k.bangla(0, y+h-.2, out+.2, len*.34, 2.6, 2, 0)
    });
    for (const sx of [-1,1]) for (const sz of [-1,1]) {
      const r = 5.6-l*1.0;
      k.bastion(sx*w, sz*d, r, l ? y-1 : -50, y+h+2.5, 0);
      k.chhatri(sx*w, y+h+3, sz*d, r*.78, 0)
    }
    if (l < 3) for (const x of [-.5,.5]) for (const z of [-1,1]) k.chhatri(x*w, y+h+.6, z*(d-2.6), 2.1, 0)
  });
  k.box(MARBLE, 0, 49.5, 0, 17, 9, 15);
  for (const f of [0,1,2,3]) k.at(0, 0, 0, f*Math.PI/2, () => {
    for (const x of [-4,0,4]) {
      k.add(archway(1.8, 6, 1.3, 3, .5), MARBLE, x, 45.6, f%2 ? 8.7 : 7.7);
      k.box(JALI, x, 48.3, f%2 ? 8.55 : 7.55, 2.7, 5, .1)
    }
  });
  k.dome(0, 54, 0, 7.4, 1, MARBLE);
  for (const x of [-7,7]) for (const z of [-6,6]) k.chhatri(x, 54, z, 1.9, 0);
  const g = k.geo();
  g.scale(size, size, size);
  return g
}
export function palaces(K,H,material) {
  const root = new T.Group();
  for (const o of SITES) {
    const p = site(H, o);
    if (!p) continue;
    const m = new T.Mesh(build(o.size),material);
    m.name = 'palace';
    m.position.set(p.x, p.y+4, p.z);
    const c = K.at(o.s, 0);
    m.rotation.y = Math.atan2(c.x-p.x, c.z-p.z);
    m.userData.casc = 4;
    root.add(m)
  }
  return root
}
// flat-roofed houses in clusters. aI = (light 0..1, number, height, 1)
export function towns(K,H) {
  const L = [];
  let q = 11;
  const R = () => (q = q*16807%2147483647)/2147483647;
  for (let j = 0;j < 60;j++) {
    const p = K.at(Math.min(K.LEN-1, 30+j*28), (j%2 ? 1 : -1)*(110+80*(1+Math.cos(j*5)))), turn = R()*3;
    for (let i = 0;i < 46;i++) {
      const a = i*2.4, r = 3.6*Math.sqrt(i)*(1.15+.5*R()), x = p.x+Math.cos(a)*r*1.4, z = p.z+Math.sin(a)*r, y = H(x, z);
      if (!Number.isFinite(y) || y < K.LAKE+1.2) continue;
      const h = 3+3.4*R()*R()+(R() > .9 ? 3 : 0);
      // A town on one slope can reach another bend of the wall. Draw all
      // random values first so rejecting a house leaves its neighbours intact.
      const w = 4+3*R(), d = 4+3*R(), angle = turn+Math.floor(R()*2)*.2, light = R();
      const road = K.nearest(x,z);
      // The half diagonal encloses the footprint at any rotation. Allow
      // four metres either side for the path and parapets, more in the yard.
      const clearance = Math.max(4,K.half(road.s,-1)+1,K.half(road.s,1)+1);
      if (road.d <= clearance+Math.hypot(w,d)/2) continue;
      L.push([x,y+h/2-1,z,w,h+3,d,angle,light,i+j*60])
    }
  }
  const g = new T.BoxGeometry(), o = new T.InstancedMesh(g,mat({
    vert:`vU=vec2(position.x+position.z,position.y);`,
    frag:`vec3 o=vO+.5,W=vP+uCamW,an=abs(normalize(cross(dFdx(vO),dFdy(vO))));float D=length(vP),sd=vI.y;vec3 r=vec3(h11(sd+.3),h11(sd+4.1),h11(sd+8.7));alb=mix(vec3(.40,.25,.15),vec3(.52,.42,.30),r.x)*(.7+.4*n2(W.xz+W.y));if(r.y>.8)alb=vec3(.22,.33,.46);ro=.9;
 if(an.y<.6){vec2 q=vec2(an.x>an.z?o.z:o.x,o.y*vI.z/3.);q.x*=3.;q.y-=fract(vI.z/3.);vec2 c=floor(q),f=fract(q)-vec2(.5,.45);float on=step(h21(c+sd),.30+.45*vI.x),w=.04+fwidth(q.y);float a=smoothstep(.17+w,.17-w,abs(f.x))*smoothstep(.27+w,.27-w,abs(f.y));emi=a*on*mix(vec3(5.,2.1,.55),vec3(5.,3.1,1.3),h21(c+sd+9.))*(.5+.7*r.z);
  // a row of lamps on the edge of the roof
  float e=smoothstep(.93,.96,o.y)*smoothstep(.35,.1,abs(fract(q.x*3.)-.5));emi+=e*vec3(7.,2.9,.7)*mix(1.,.45,smoothstep(100.,500.,D));emi+=alb*vec3(1.,.42,.12)*.16*(1.-o.y);}
 else emi=alb*vec3(1.,.42,.12)*.05;`
  }),L.length), m = new T.Matrix4, e = new T.Euler, qn = new T.Quaternion, at = new Float32Array(L.length*4);
  L.forEach(([x,y,z,w,h,d,a,l,n],i) => {
    o.setMatrixAt(i, m.compose(new T.Vector3(x,y,z), qn.setFromEuler(e.set(0, a, 0)), new T.Vector3(w,h,d)));
    at.set([l,n,h,1], i*4)
  });
  g.setAttribute('aI', new T.InstancedBufferAttribute(at,4));
  o.userData.noShadow = true;
  o.name = 'towns';
  return o
}
