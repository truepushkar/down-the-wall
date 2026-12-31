// ------------------------------------------------------------------ one brick: a box. position = corner code -1..1, aO = direction of the rounding, iF = face (0 front, 1 ends, 2 sides). closed = with a back, for whatever can be seen from below or behind
export function brickMesh(nx,nz,simple,closed) {
  const p = [], n = [], o = [], f = [], ix = [],
    V = (x,y,z,N,O,F) => {
      p.push(x, y, z);
      n.push(...N);
      o.push(...O);
      f.push(F);
      return p.length/3-1
    },
    q = (a,b,c,d) => ix.push(a, b, c, a, c, d), U = [0,1,0]
  const g = [];
  for (let j = 0;j <= nz;j++)
    for (let i = 0;i <= nx;i++) g.push(V(i/nx*2-1, 1, j/nz*2-1, U, U, 0));
  for (let j = 0;j < nz;j++)
    for (let i = 0;i < nx;i++) {
      const a = j*(nx+1)+i;
      q(g[a], g[a+nx+1], g[a+nx+2], g[a+1])
    }
  // sides, walked around so that the outside is on the right
  const S = [
    [[0,0,1],2,nx,i => [-1+2*i/nx,1],i => nz*(nx+1)+i],[[1,0,0],1,nz,i => [1,1-2*i/nz],i => (nz-i)*(nx+1)+nx],
    [[0,0,-1],2,nx,i => [1-2*i/nx,-1],i => nx-i],[[-1,0,0],1,nz,i => [-1,-1+2*i/nz],i => i*(nx+1)]
  ]
  const cor = (k,e) => {
    const A = S[k][0], B = S[(k+(e ? 1 : 3))%4][0];
    return[A[0]+B[0],A[2]+B[2]]
  }, r2 = .7071, r3 = .57735
  S.forEach(([N,F,c,P,gi],k) => {
    let pr = null;
    for (let i = 0;i <= c;i++) {
      const[x,z] = P(i), end = i == 0 || i == c;
      let O45 = [N[0]*r2,r2,N[2]*r2], OS = N;
      if (end) {
        const d = cor(k, i == c);
        O45 = [d[0]*r3,r3,d[1]*r3];
        OS = [d[0]*r2,0,d[1]*r2]
      }
      const n45 = [N[0]*r2,r2,N[2]*r2], a = g[gi(i)], b = V(x, 1, z, n45, O45, 0), b2 = V(x, 1, z, simple ? N : n45, O45, F), c1 = simple ? b2 : V(x, 1, z, N, OS, F), d1 = V(x, -1, z, N, OS, F);
      if (pr) {
        q(pr[0], pr[1], b, a);
        if (!simple) q(pr[2], pr[3], c1, b2);
        q(pr[3], pr[4], d1, c1)
      }
      pr = [a,b,b2,c1,d1]
    }
  })
  if (closed) {
    const D = [0,-1,0], h = [];
    for (let i = 0;i <= nx;i++)
      for (let j = 0;j <= nz;j++) {
        const e = i == 0 ? -1 : i == nx ? 1 : 0, f = j == 0 ? -1 : j == nz ? 1 : 0, l = e && f ? r2 : 1;
        h.push(V(i/nx*2-1, -1, j/nz*2-1, D, [e*l,e || f ? 0 : -1,f*l], 0))
      }
    for (let i = 0;i < nx;i++)
      for (let j = 0;j < nz;j++) {
        const a = i*(nz+1)+j, b = a+nz+1;
        q(h[a], h[b], h[b+1], h[a+1])
      }
  }
  return{at:{position:[p,3],normal:[n,3],aO:[o,3],iF:[f,1],uv:[new Array(p.length/3*2).fill(0),2]},ix,tris:ix.length/3}
}
