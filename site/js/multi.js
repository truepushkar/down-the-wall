// Many standing pieces in one draw. The pieces of one material lie in shared buffers; a mesh made by batch() sends all of its visible ones at once (WEBGL_multi_draw, a short loop where that is missing).
// piece = {visible, x,y,z,r = ball in the world for culling, R:[first index, number of indices, ...]}. Costs one set of uniforms instead of one per piece.
import * as T from 'three'
let gl = null, X = null
export function batch(attr,index,mat,name,casc,o) {
  const g = new T.BufferGeometry;
  for (const k in attr) g.setAttribute(k, attr[k]);
  g.setIndex(index);
  g.boundingSphere = new T.Sphere(new T.Vector3,1e6)
  const m = new T.Mesh(g,mat), L = m.pieces = [], B = index.array.BYTES_PER_ELEMENT;
  let S = new Int32Array(64), N = new Int32Array(64), n = 0;
  m.name = name;
  m.position.set(...o);
  m.updateMatrix();
  m.matrixAutoUpdate = false;
  if (casc) m.userData.casc = casc; else m.userData.noShadow = true
  g.drawRange.count = 3          // until the first real draw: enough for the warm-up that sends the buffers ahead of time
  // three asks this once per camera, right before it draws: the list belongs to that camera
  m.intersectsFrustum = f => {
    const P = f.planes;
    n = 0;
    for (let i = 0;i < L.length;i++) {
      const p = L[i];
      if (!p.visible) continue;
      let k = 0;
      for (;k < 6;k++) {
        const q = P[k], v = q.normal;
        if (v.x*p.x+v.y*p.y+v.z*p.z+q.constant < -p.r) break
      }
      if (k < 6) continue;
      const R = p.R;
      for (let j = 0;j < R.length;j += 2) {
        if (n == S.length) {
          const a = new Int32Array(n*2), b = new Int32Array(n*2);
          a.set(S);
          b.set(N);
          S = a;
          N = b
        }
        S[n] = R[j]*B;
        N[n++] = R[j+1]
      }
    }
    if (!n) return false;
    g.drawRange.start = S[0]/B;
    g.drawRange.count = N[0];
    return true
  }
  m.onAfterRender = r => {
    if (n < 2) return;
    if (!gl) {
      gl = r.getContext();
      X = gl.getExtension('WEBGL_multi_draw')
    }
    const ty = B == 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    let t = 0;
    for (let i = 1;i < n;i++) t += N[i];
    if (X) X.multiDrawElementsWEBGL(gl.TRIANGLES, N, 1, ty, S, 1, n-1);
    else
      for (let i = 1;i < n;i++) gl.drawElements(gl.TRIANGLES, N[i], ty, S[i]);
    r.info.render.calls++;
    r.info.render.triangles += t/3
  }
  // nearest pieces first
  m.near = c => {
    for (const p of L) p.d = (p.x-c.x)**2+(p.y-c.y)**2+(p.z-c.z)**2-p.r*p.r;
    L.sort((a,b) => a.d-b.d)
  }
  return m
}
// a group whose parts never move: the walk through all of them for new matrices happens only when it is forced
export const still = g => {
  const f = g.updateMatrixWorld;
  g.updateMatrixWorld = function(k) {
    if (k) f.call(this, k)
  };
  return g
}
