// THE GALLERY at both ends of a made section: a vaulted passage with a bend, built of the same bricks as the wall. Both halves that meet in its middle are measured from that middle,
// so the brickwork of one is the brickwork of the other. Runs in the worker.
import * as K from './track.js'
import {Shell} from './wall_gen.js'
export const IN = 1.5, SPRING = 2.2, OUT = 2.9, ROOF = 4.75, TEETH = 5.75, LAMP = 5.8, LAMPY = 3.22
// lamps hang along the crown, counted from the middle: [s, height above the walkway]
export const lampsOf = w => {
  const m = (w.s0+w.s1)/2, L = [];
  for (let k = -4;k <= 4;k++) if (Math.abs(k*LAMP) < (w.s1-w.s0)/2-1) L.push(m+k*LAMP)
  return L
}
export function galleries() {
  return K.TOWERS.filter(w => w.kind == 'gallery').map(w => {
    const m = (w.s0+w.s1)/2, c = K.at(m), y0 = K.axisY(m), S = new Shell([c.x,y0+2,c.z]), o = {}, N = 62, L = (w.s1-w.s0)/2;
    // the outline: [t, h, normal t, normal h, v (metres of brick), occlusion]
    const inner = [[-IN,-.06,1,0,-.06],[-IN,SPRING*.5,1,0,SPRING*.5],[-IN,SPRING,1,0,SPRING]], A = 14;
    for (let i = 1;i < A;i++) {
      const a = Math.PI*(1-i/A);
      inner.push([Math.cos(a)*IN,SPRING+Math.sin(a)*IN,-Math.cos(a),-Math.sin(a),SPRING+(i/A)*Math.PI*IN])
    }
    const top = SPRING+Math.PI*IN;
    inner.push([IN,SPRING,-1,0,top],[IN,SPRING*.5,-1,0,top+SPRING*.5],[IN,-.06,-1,0,top+SPRING+.06]);
    const sweep = (P,key,occ,ty,n=N,from=-L,to=L) => {
      let last = null;
      for (let i = 0;i <= n;i++) {
        const d = from+(to-from)*i/n, s = Math.min(K.LEN-.001, Math.max(0, m+d)), y = K.axisY(s), row = [];
        K.at(s, 0, o);
        for (const [t,h,nt,nh,v] of P) {
          const e = Math.min(1, (L-Math.abs(d))/7);
          row.push(S.v(o.x+o.rx*t, y+h, o.z+o.rz*t, o.rx*nt, nh, o.rz*nt, d*(1-K.curv(s)*t), v, .25+.3*Math.max(0, 1-h), .05, occ(h, e), ty(t)))
        }
        if (last) for (let k = 0;k < row.length-1;k++) S.quadI(key, last[k], row[k], row[k+1], last[k+1]);
        last = row
      }
    };
    sweep(inner, 'i', (h) => .62+.25*Math.min(1, h/1.2), () => 0);
    sweep([[-IN,0,0,1,-IN],[-IN*.5,0,0,1,-IN*.5],[0,0,0,1,0],[IN*.5,0,0,1,IN*.5],[IN,0,0,1,IN]], 'i', () => .8, () => 1);
    // outside: both walls up to the top of the battlements, the roof between them
    for (const sd of [-1,1]) {
      sweep([[sd*OUT,-.3,sd,0,-.3],[sd*OUT,ROOF,sd,0,ROOF],[sd*OUT,ROOF+.42,sd,0,ROOF+.42]], 'b', () => .9, t => t > 0 ? 1 : 0);
      sweep([[sd*(OUT-.4),ROOF+.42,-sd,0,ROOF+.42],[sd*(OUT-.4),ROOF,-sd,0,ROOF]], 'b', () => .7, t => t > 0 ? 1 : 0);
      sweep([[sd*(OUT-.4),ROOF+.42,0,1,0],[sd*OUT,ROOF+.42,0,1,.4]], 'b', () => 1, () => 0);
      for (let q = -L+.9;q < L-1;q += 2.1) {
        const a = [[sd*OUT,ROOF+.42,sd,0,ROOF+.42],[sd*OUT,TEETH,sd,0,TEETH]], b = [[sd*(OUT-.4),TEETH,-sd,0,TEETH],[sd*(OUT-.4),ROOF+.42,-sd,0,ROOF+.42]], e = [[sd*(OUT-.4),TEETH,0,1,0],[sd*OUT,TEETH,0,1,.4]];
        for (const P of [a,b,e]) sweep(P, 'b', () => .95, t => t > 0 ? 1 : 0, 2, q, q+1.3);
        for (const d of [q,q+1.3]) {                                                 // the two ends of a tooth
          const s = Math.min(K.LEN-.001, Math.max(0, m+d)), y = K.axisY(s), f = d == q ? -1 : 1, v = (t,h,u) => (K.at(s, t, o),S.v(o.x, y+h, o.z, o.fx*f, 0, o.fz*f, u, h, .3, .05, .9, 0));
          S.quadI('b', v(sd*(OUT-.4), ROOF+.42, 0), v(sd*OUT, ROOF+.42, .4), v(sd*OUT, TEETH, .4), v(sd*(OUT-.4), TEETH, 0))
        }
      }
    }
    sweep([[-(OUT-.4),ROOF,0,1,0],[0,ROOF+.06,0,1,2.5],[OUT-.4,ROOF,0,1,5]], 'b', () => .85, () => 0);
    // both ends closed round the opening; the blind end of the section gets a wall across
    for (const f of [-1,1]) {
      const s = Math.min(K.LEN-.001, Math.max(0, m+f*L)), y = K.axisY(s), blind = s < 1 || s > K.LEN-1, v = (t,h) => (K.at(s, t, o),S.v(o.x+o.fx*f*.01, y+h, o.z+o.fz*f*.01, o.fx*f, 0, o.fz*f, t+7, h, .3, .05, .9, 0)),
        w_ = (t,h) => (K.at(s, t, o),S.v(o.x-o.fx*f*.02, y+h, o.z-o.fz*f*.02, -o.fx*f, 0, -o.fz*f, t+7, h, .3, .05, .5, 0));
      for (let i = 0;i < inner.length-1;i++) {
        const a = inner[i], b = inner[i+1], far = ([t,h]) => h <= SPRING ? [Math.sign(t)*OUT,h < 0 ? -.3 : h] : [t/IN*OUT,ROOF];
        S.quadI('b', v(...a), v(...far(a)), v(...far(b)), v(...b))
      }
      if (blind) {
        S.quadI('b', v(-OUT, -7), v(OUT, -7), v(OUT, ROOF), v(-OUT, ROOF));
        S.quadI('i', w_(-IN-.1, -.3), w_(IN+.1, -.3), w_(IN+.1, 3.8), w_(-IN-.1, 3.8))
      }
    }
    // lamps: a small brass bowl and its flame, aT = 1 for what glows
    for (const s of lampsOf(w)) {
      const y = K.axisY(s)+LAMPY;
      K.at(s, 0, o);
      const x = o.x, z = o.z, ring = [];
      for (const [r,h,gl] of [[.012,.48,0],[.012,.12,0],[.10,.06,1],[.13,-.02,1],[.11,-.12,1],[.03,-.17,0]]) {
        const row = [];
        for (let i = 0;i <= 8;i++) {
          const a = i/8*Math.PI*2;
          row.push(S.v(x+Math.cos(a)*r, y+h, z+Math.sin(a)*r, Math.cos(a), h < 0 ? -.3 : .3, Math.sin(a), 0, h, 0, 0, 1, gl))
        }
        ring.push(row)
      }
      for (let k = 0;k < ring.length-1;k++) for (let i = 0;i < 8;i++) S.quadI('l', ring[k][i], ring[k][i+1], ring[k+1][i+1], ring[k+1][i])
    }
    return S
  })
}
