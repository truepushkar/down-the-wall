// The hill fort of the Diwali world: six gates, the lamps on the wall, the palace, the towns and the fireworks.
// All gates use the same local axes and passage limits as track.js. fort_geo.js makes the shapes, fort_mat.js the stone.
import * as T from 'three'
import {mat,U,COMMON} from './core.js'
import {gate,lathe} from './fort_geo.js'
import {fortMat} from './fort_mat.js'
import {palaces,towns} from './palace.js'
import {fireworks} from './fireworks.js'
const pause = () => new Promise(q => setTimeout(q, 0))
// Lamps in groups along the course, so off-screen stretches are cheap
function lamps(root,K,P,material,anchors) {
  const groups = new Map(), matrix = new T.Matrix4(), place = new T.Vector3(), rotation = new T.Quaternion(), size = new T.Vector3(1,1,1),
    bowl = lathe([[0,0],[.055,0],[.075,.012],[.125,.052],[.135,.066],[.120,.066],[.07,.035],[0,.03]], 12),
    flame = lathe([[0,0],[.018,.008],[.034,.035],[.036,.06],[.026,.10],[.012,.145],[0,.19]], 7),
    lights = anchors.map(([s,side,x,y,z]) => ({s,side,x,y,z})).sort((a,b) => a.s-b.s);
  for (const l of lights) {
    const id = Math.floor(l.s/80);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(l)
  }
  for (const a of groups.values())
    for (const [shape,power] of [[bowl,0],[flame,1]]) {
      const g = shape.clone(), o = new T.InstancedMesh(g,material,a.length), at = [];
      a.forEach((l,i) => {
        o.setMatrixAt(i, matrix.compose(place.set(l.x, l.y+(power ? .042 : -.005), l.z), rotation, size));
        at.push(power, l.x, l.z, 1)
      });
      g.setAttribute('aI', new T.InstancedBufferAttribute(new Float32Array(at),4));
      o.userData.noShadow = true;
      root.add(o)
    }
  // Farther than the rows of light in core.js reach, every lamp lays a small pool of light on what stands round it (read from the depth of the picture)
  const quad = new T.InstancedBufferGeometry;
  quad.setAttribute('position', new T.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));
  quad.setIndex([0,1,2,0,2,3]);
  quad.setAttribute('iA', new T.InstancedBufferAttribute(new Float32Array(lights.flatMap(l => [l.x,l.y+.12,l.z])),3));
  quad.instanceCount = lights.length;
  quad.boundingSphere = new T.Sphere(new T.Vector3,1e6);
  const pool = new T.Mesh(quad,new T.ShaderMaterial({
    glslVersion:T.GLSL3,uniforms:{...U,tV:P.D.tV},transparent:true,depthTest:false,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    vertexShader:'precision highp float;in vec3 iA;uniform vec3 uCamW;out vec3 vP,vL;out float vF;void main(){vL=iA-uCamW;vP=vec3(0.);float d=length(vL);vF=smoothstep(16.,38.,d)*smoothstep(900.,500.,d);gl_Position=vec4(9.,9.,9.,1.);if(vF<=0.)return;vec3 v=mat3(viewMatrix)*vL;v.xy+=position.xy*3.;vP=v*mat3(viewMatrix);gl_Position=projectionMatrix*vec4(v,1.);}',
    fragmentShader:COMMON+'uniform sampler2D tV;in vec3 vP,vL;in float vF;layout(location=0) out vec4 o0;void main(){float z=texelFetch(tV,ivec2(gl_FragCoord.xy),0).b;if(z<=0.)discard;vec3 q=normalize(vP)*z-vL;float d2=dot(q,q);if(d2>9.)discard;o0=vec4(vec3(1.,.40,.11)*vF*.05*(1.-d2/9.)/(.45+d2),0.);}'
  }));
  pool.frustumCulled = false;
  pool.matrixAutoUpdate = false;
  pool.renderOrder = -1;
  P.fx.add(pool)
  // the two rows beside the rider, five points each, become lines of light in core.js. They stand a little inside the wall, so that its face is lit too
  const rows = [lights.filter(l => l.side < 0),lights.filter(l => l.side > 0)], OFF = [-9,-1.5,5,14,30], POW = [.6,1.15,1.15,.95,.4];
  const light = s => {
    for (let k = 0;k < 2;k++) {
      const row = rows[k];
      for (let i = 0;i < 5;i++) {
        const q = Math.min(K.LEN-1, Math.max(0, s+OFF[i])), at = U.uLp.value[k*5+i];
        let lo = 0, hi = row.length-1;
        while (lo < hi) {
          const m = (lo+hi)>>1;
          if (row[m].s < q) lo = m+1; else hi = m
        }
        const a = row[Math.max(0, lo-1)], b = row[lo], p = K.at(q, (k ? 1 : -1)*1.25), inside = K.zoneAt(q).kind === 'T',
          gap = b ? Math.max(0, Math.min(1, (4.5-Math.min(Math.abs(b.s-q), Math.abs(a.s-q)))/3)) : 0;
        if (inside || gap <= 0) {
          at.set(p.x, p.y+2.7, p.z, inside ? POW[i]*.7 : 0);
          continue
        }
        const t = Math.min(1, Math.max(0, (q-a.s)/(b.s-a.s || 1))), n = (k ? -1 : 1)*.42;
        at.set(a.x+t*(b.x-a.x)+p.rx*n, a.y+t*(b.y-a.y)+.22, a.z+t*(b.z-a.z)+p.rz*n, POW[i]*gap)
      }
    }
  }
  light.pool = pool;
  return light
}
export async function build(ctx) {
  const {K,P,mods} = ctx, root = new T.Group(), stone = await fortMat(), H = mods.terrain?.height || K.terrain, gates = [];
  for (const [i,w] of K.TOWERS.entries()) {
    const p = K.at(w.sm), g = new T.Group();
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = -p.h;
    for (const near of [1,0]) {
      const m = new T.Mesh(gate(i, w.s1-w.s0, near),stone);
      m.name = 'gate'+i+(near ? '' : '_far');
      if (!near) m.userData.casc = 4;
      g.add(m);
      await pause()
    }
    gates.push({g,p});
    root.add(g)
  }
  root.add(palaces(K, H, stone));
  await pause();
  root.add(towns(K, H));
  await pause()
  const oil = mat({
    vert:`if(vI.x>.5){float k=position.y*position.y*22.;p.x+=k*.05*sin(uT*6.+vI.z*3.);p.z+=k*.04*sin(uT*7.3+vI.y*3.);p.y*=1.+.10*sin(uT*9.+vI.y*5.);}`,
    frag:`if(vI.x>.5){float h=sat(vO.y/.19);alb=vec3(0.);emi=mix(vec3(9.,4.3,1.5),vec3(15.,6.6,1.5),smoothstep(.05,.4,h))*mix(1.,.45,smoothstep(.6,1.,h));}
 else{alb=vec3(.36,.13,.055);ro=.85;emi=vec3(1.,.42,.12)*alb*.5*smoothstep(.02,.07,vO.y);}`
  })
  // the gates of the made sections (endless.js): two copies of one of them
  const pair = [];
  const stand = L => {
    if (L && !pair.length)
      for (let i = 0;i < 2;i++) {
        const g = gates[1].g.clone();
        ctx.S.add(g);
        pair.push({g,p:new T.Vector3})
      }
    pair.forEach((q,i) => {
      q.g.visible = !!L;
      if (!L) return;
      q.p.set(L[i].x, L[i].y, L[i].z);
      q.g.position.copy(q.p);
      q.g.rotation.y = -L[i].h;
      q.g.updateMatrixWorld(true)
    })
  }
  const show = fireworks(ctx, H);
  let illuminate, baseLight, group, original
  return {
    root,show,stand,
    mountLights(anchors) {
      original = anchors;
      // Both Worlds has no permanent lamps, but needs one hidden instance at
      // boot so the renderer can prepare the same programs as Diwali.
      const warm = anchors.length ? anchors : [[0,1,0,-1000,0]];
      baseLight = illuminate = lamps(root, K, P, oil, warm);
      show.fountains(anchors)
    },
    section(n,anchors) {
      if (group) {
        group.removeFromParent();
        for (const o of group.children) {o.dispose(); o.geometry.dispose()}
        illuminate.pool.removeFromParent();
        illuminate.pool.geometry.dispose();
        illuminate.pool.material.dispose();
        group = null
      }
      if (baseLight) baseLight.pool.visible = !!original.length && !anchors;
      illuminate = baseLight;
      if (anchors) {
        group = new T.Group;
        ctx.S.add(group);
        illuminate = lamps(group,K,P,oil,anchors)
      }
      show.fountains(anchors || original || [])
    },
    event:(n,f,d,r) => show.event(n, f, d, r),
    update(t,dt,st) {
      illuminate?.(st.s+1.6);
      const far = P.lite > 1 ? 70 : 125;
      for (const {g,p} of [...gates,...pair]) {
        const near = Math.hypot(st.cam.x-p.x, st.cam.z-p.z) < far;
        g.children[0].visible = near;
        g.children[1].visible = !near
      }
      show.update(t, dt, st)
    }
  }
}
