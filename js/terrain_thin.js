// Height maps at half the size, for the far grids. n x N samples. Pure maths, used by both terrain workers
// half the size. A plain average cuts 5-20 m off a sharp ridge, and the trees that stand on it hang in the air: where the land is convex the highest neighbour wins.
// al: sample j of the result lies exactly on sample 2j (grid vertices), otherwise between 2j and 2j+1
export const half = (d,n,N,cell,al) => {
  const h = n>>1, H = N>>1, T = new Float32Array(h*N), X = new Float32Array(h*N), B = new Float32Array(h*H), M = new Float32Array(h*H)
  if (al) {
    for (let y = 0;y < N;y++) {
      const o = y*n, q = y*h;
      for (let x = 0;x < h;x++) {
        const c = d[o+2*x], a = d[o+(x ? 2*x-1 : 0)], b = d[o+2*x+1];
        T[q+x] = .5*c+.25*(a+b);
        const m = a > b ? a : b;
        X[q+x] = m > c ? c+.2*(m-c) : c
      }
    }
    for (let y = 0;y < H;y++) {
      const c = 2*y*h, a = (y ? 2*y-1 : 0)*h, b = (2*y+1)*h, q = y*h;
      for (let x = 0;x < h;x++) {
        B[q+x] = .5*T[c+x]+.25*(T[a+x]+T[b+x]);
        const u = X[a+x], v = X[b+x], w = X[c+x];
        const m = u > v ? u : v;
        M[q+x] = m > w ? w+.2*(m-w) : w
      }
    }
  }
  else {
    for (let y = 0;y < N;y++) {
      const o = y*n, q = y*h;
      for (let x = 0;x < h;x++) {
        const a = d[o+2*x], b = d[o+2*x+1];
        T[q+x] = .375*(a+b)+.125*(d[o+(x ? 2*x-1 : 0)]+d[o+Math.min(n-1, 2*x+2)]);
        X[q+x] = a > b ? a : b
      }
    }
    for (let y = 0;y < H;y++) {
      const a = 2*y*h, b = a+h, c = (y ? 2*y-1 : 0)*h, e = Math.min(N-1, 2*y+2)*h, q = y*h;
      for (let x = 0;x < h;x++) {
        B[q+x] = .375*(T[a+x]+T[b+x])+.125*(T[c+x]+T[e+x]);
        const u = X[a+x], v = X[b+x];
        M[q+x] = u > v ? u : v
      }
    }
  }
  const o = new Float32Array(h*H), k = 1/(.10*cell);
  for (let y = 0;y < H;y++) {
    const u = y ? -h : 0, v = y < H-1 ? h : 0;
    for (let x = 0;x < h;x++) {
      const q = y*h+x, b = B[q], l = x ? q-1 : q, r = x < h-1 ? q+1 : q;
      let c = (b-Math.min(.5*(B[l]+B[r]), .5*(B[q+u]+B[q+v]), .5*(B[(x ? u-1 : u)+q]+B[(x < h-1 ? v+1 : v)+q]), .5*(B[(x < h-1 ? u+1 : u)+q]+B[(x ? v-1 : v)+q])))*k;
      c = c < 0 ? 0 : c > 1 ? 1 : c;
      o[q] = b+(M[q]-b)*c
    }
  }
  return o
}
