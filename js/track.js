// THE ROUTE. Pure data and maths, no three.js: the same file feeds the physics, the wall builder, the terrain baker and the tools.
// World: metres, +y up, -z north, +x east. heading h: forward=(sin h,0,-cos h), right=(cos h,0,sin h). s = distance along the wall axis, t = metres to the right of the axis.
const clamp = (x,a,b) => Math.min(b, Math.max(a, x)), sm = (a,b,x) => {
  x = clamp((x-a)/(b-a), 0, 1);
  return x*x*(3-2*x)
}, mix = (a,b,k) => a+(b-a)*k
export const DS = .25, DF = .02, WR = .37                 // step of the axis table, step of the fine surface table, wheel radius
// [length, turn in degrees (+ right), slope, kind, tag]; kind: d = paved ramp, s = stairs, g = gap (nothing underfoot), T = watchtower passage (flat)
export const PLAN = [
  [22,0,0,'T','T1'],
  [12,0,-.01,'d','start'],
  [60,0,-.36,'s','firstStairs'],
  [14,8,-.05,'d'],
  [62,40,-.17,'d','sweep1'],
  [18,10,.05,'d','crest'],
  [10,0,-.06,'d'],
  [16,0,0,'T','T2'],
  [50,-14,-.36,'s','porch'],
  [72,-64,-.15,'d','sweep2'],
  [24,0,-.06,'d'],
  [18,0,.10,'d','kick1'],
  [7.5,0,-.16,'g','gap1'],
  [34,0,-.30,'s','land1'],
  [54,48,-.16,'d','ruinA'],
  [54,-54,-.18,'d','ruinB'],
  [38,20,-.10,'d','ruinC'],
  [14,0,0,'T','T3'],
  [18,0,-.30,'s'],
  [70,0,-.62,'s','skyStair'],
  [40,0,-.32,'s'],
  [28,0,-.05,'d','bottom'],
  [36,0,.15,'d','kick2'],
  [17,0,-.16,'g','gap2'],
  [44,0,-.40,'d','land2'],
  [44,-26,-.13,'d'],
  [16,0,0,'T','T4'],
  [46,0,-.34,'s','runup'],
  [16,0,-.04,'d','edge'],
  [20,90,-.05,'d','loopA'],
  [48,0,-.15,'d','loopB'],
  [20,-90,-.08,'d','loopC'],
  [14,0,-.24,'s','loopD'],
  [20,-90,-.08,'d','loopE'],
  [48,0,-.17,'d','loopF'],
  [20,90,-.05,'d','loopG'],
  [64,0,-.34,'d','leapLand'],
  [54,-34,-.12,'d'],
  [84,54,-.10,'d','avenueA'],
  [74,-48,-.12,'d','avenueB'],
  [16,0,0,'T','T5'],
  [76,30,-.33,'s','valleyStairs'],
  [62,-40,-.12,'d','lakeSweep'],
  [16,0,.09,'d','kick3'],
  [12,0,-.18,'g','gap3'],
  [30,0,-.28,'d','land3'],
  [86,0,-.07,'d','finalStraight'],
  [20,0,0,'T','T6'],
  [52,0,0,'d','yard']
]
export const MERLON = 2.6, OPEN = .62                     // spacing of the merlons, length of an opening
export const WALLH = 6.2                                // masonry height below the walkway, metres
// towards the sun: ahead and to the left
export const SUNV = (() => {
  const az = -34*Math.PI/180, el = 13.5*Math.PI/180;
  return[Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el)]
})()
// height of a ramp above its foot at u = 0..1 along it: up (a kicker, curve near 0 = a level deck), down = the landing side, roll = a wave
export const rampUp = (q,u) => q.shape == 'flat' ? q.rise : q.shape == 'down' ? q.rise*Math.pow(1-u, q.curve) : q.shape == 'roll' ? q.rise*Math.sin(Math.PI*u)**2 : q.rise*Math.pow(u, q.curve)
// One route: every table and every question about it. The game comes with PLAN; the endless rides make more of them (sections.js).
// A made route brings its own place and looks: opt = {x,z,h,y: where it begins, lake: water level, ramps: [[s,t,l,w,rise,{...}]], obst: [{s,t,r,h,kind}], spawns: [s], start, finish}
// and every piece may carry a sixth entry {r: ruin 0..1, w: half width, open: [left,right] = no parapet}
export function makeRoute(PLAN,opt={}) {
  const Y0 = 430
  const N0 = [];
  let S = 0;
  for (const p of PLAN) {
    N0.push({a:S,b:S+p[0],turn:p[1],slope:p[2],kind:p[3],tag:p[4] || '',...p[5]});
    S += p[0]
  }
  const LEN = S, ZONES = N0, zone = t => N0.find(z => z.tag == t), made = opt.y !== undefined
  const n = Math.round(LEN/DS)+1,
    raw = (f) => {
      const a = new Float64Array(n);
      let k = 0;
      for (let i = 0;i < n;i++) {
        const s = Math.min(i*DS, LEN-1e-6);
        while (s >= N0[k].b) k++;
        a[i] = f(N0[k])
      }
      return a
    }
  const blur = (a,sg) => {
    const r = Math.ceil(sg*2.6/DS), w = [];
    let q = 0;
    for (let i = -r;i <= r;i++) {
      const v = Math.exp(-.5*(i*DS/sg)**2);
      w.push(v);
      q += v
    }
    const o = new Float64Array(a.length);
    for (let i = 0;i < a.length;i++) {
      let v = 0;
      for (let j = -r;j <= r;j++) v += a[clamp(i+j, 0, a.length-1)]*w[j+r];
      o[i] = v/q
    }
    return o
  }
  const K = blur(raw(z => z.turn*Math.PI/180/(z.b-z.a)), 3.2), G0 = raw(z => z.slope), G = blur(G0, 2.6)
  // towers and the lips of the jumps stay crisp: no smoothing across them
  for (let i = 0;i < n;i++) {
    const s = i*DS;
    for (const z of N0) {
      if (z.kind == 'T' && s > z.a-.5 && s < z.b+.5) G[i] = made ? G0[i] : 0;
      if (z.kind == 'g' && s > z.a-5 && s < z.b) {
        const p = N0[N0.indexOf(z)-1];
        G[i] = mix(p.slope, p.slope+.12, sm(z.a-5, z.a-1, s));
        if (s >= z.a) G[i] = z.slope
      }
    }
  }
  const H = new Float64Array(n), X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n);
  Y[0] = made ? opt.y : Y0
  if (made) {
    H[0] = opt.h;
    X[0] = opt.x;
    Z[0] = opt.z
  }
  for (let i = 1;i < n;i++) {
    H[i] = H[i-1]+(K[i-1]+K[i])*.5*DS;
    const h = (H[i-1]+H[i])/2;
    X[i] = X[i-1]+Math.sin(h)*DS;
    Z[i] = Z[i-1]-Math.cos(h)*DS;
    Y[i] = Y[i-1]+(G[i-1]+G[i])*.5*DS
  }
  // the last gate of the wall that comes with the game stays beside the lake whatever you change above it: the whole wall is lifted or lowered to keep it at this height
  if (!made) {
    const GATE = 122.0996, e = N0.filter(z => z.kind == 'T').pop().b, d = GATE-Y[Math.round(e/DS)];
    if (Math.abs(d) > .01)
      for (let i = 0;i < n;i++) Y[i] += d
  }
  const lerpA = (A,s) => {
    const f = clamp(s/DS, 0, n-1.001), i = f|0;
    return A[i]+(A[i+1]-A[i])*(f-i)
  }
  const axisY = s => lerpA(Y, s), slope = s => lerpA(G, s), curv = s => lerpA(K, s), head = s => lerpA(H, s)
  function at(s,t=0,o={}) {
    const h = head(s), c = Math.cos(h), q = Math.sin(h);
    o.h = h;
    o.fx = q;
    o.fz = -c;
    o.rx = c;
    o.rz = q;
    o.x = lerpA(X, s)+c*t;
    o.z = lerpA(Z, s)+q*t;
    o.y = axisY(s);
    return o
  }
  const zoneAt = s => {
    let k = 0, b = N0.length-1;
    while (k < b) {
      const m = k+b>>1;
      if (s < N0[m].b) b = m; else k = m+1
    }
    return N0[k]
  }
  // ---- towers: a straight vaulted passage, clear width 3.0 m, 3.7 m high
  const TOWERS = (made ? N0.filter(z => z.kind == 'T').reduce((l,z) => {
    const p = l[l.length-1];
    if (p && p.tag == z.tag && p.b == z.a) p.b = z.b; else l.push({...z});
    return l
  }, []) : N0.filter(z => z.kind == 'T')).map((z,i) => ({id:z.tag,s0:z.a,s1:z.b,sm:(z.a+z.b)/2,half:1.5,high:3.7,kind:made ? z.tag : ['start','hall','ruin','hall','pavilion','gate'][i]}))
  const START = opt.start ?? TOWERS[0].s1+3, FINISH = opt.finish ?? TOWERS[5].s1, GAPS = N0.filter(z => z.kind == 'g').map(z => ({id:z.tag,a:z.a,b:z.b}))
  // ---- how whole the wall is: 0 = restored, 1 = wild ruin
  const soft = (f,sg) => made && blur(raw(f), sg), RU = soft(z => z.r || 0, 5), WI = soft(z => z.w || 2.45, 2)
  const ruin = s => {
    if (made) return lerpA(RU, s)
    const a = zone('land1').a, b = zone('T3').b, c = zone('bottom').a, d = zone('land2').b, e = zone('leapLand').a, f = zone('avenueB').b;
    return Math.max(sm(a-24, a+10, s)*(1-sm(b, b+22, s)), .75*sm(c, c+20, s)*(1-sm(d-10, d+20, s)), .55*sm(e-60, e-20, s)*(1-sm(e+50, e+90, s)), .45*sm(e+100, e+140, s)*(1-sm(f-20, f, s)))
  }
  const h1 = x => {
      const v = Math.sin(x*127.1+3.7)*43758.5453;
      return v-Math.floor(v)
    },
    vn = x => {
      const i = Math.floor(x), f = x-i;
      return mix(h1(i), h1(i+1), f*f*(3-2*f))
    }
  // half width of the walkway to the left (sd=-1) and right (+1)
  function half(s,sd) {
    for (const w of TOWERS)
      if (s >= w.s0 && s <= w.s1) return w.half;
    const r = ruin(s);
    let b = made ? lerpA(WI, s) : 2.45;
    const y = made ? null : zone('yard');
    if (y && s > y.a) b = mix(2.45, 9, sm(y.a, y.a+5, s));
    return b-r*(.75*vn(s*.21+(sd > 0 ? 40 : 0))**2+.25*vn(s*1.7+(sd > 0 ? 9 : 70)))
  }
  // height of the parapet above the walkway; 0 = none. Outer side (left, -1) carries merlons 1.45 m high with openings down to .78; inner side (right) a plain .85 m wall
  const leapGap = () => {
    const e = zone('loopA');
    return e ? e.a : LEN*9
  }
  function parapet(s,sd) {
    for (const w of TOWERS)
      if (s > w.s0-.2 && s < w.s1+.2) return 9;
    for (const g of GAPS)
      if (s > g.a-1.5 && s < g.b+1.5) return 0
    // the open corner for the great leap, and the open corner where it comes in
    if (made) {
      const z = zoneAt(s);
      if (z.open && z.open[sd < 0 ? 0 : 1]) return 0
    } else {
      const a = zone('loopA');
      if (sd < 0 && s > a.a-2 && s < a.a+14) return 0;
      const lg = zone('loopG');
      if (sd < 0 && s > lg.a+4 && s < lg.b+5) return 0
    }
    const r = ruin(s);
    const m = vn(s*.13+(sd > 0 ? 21 : 4));
    const e = clamp((r-.25)*1.7-m*.9, 0, 1);
    const full = sd < 0 ? 1.12 : .85;
    return e > .62 ? 0 : full*(1-e*.9)
  }
  // ---- stairs: explicit list of treads {a,b,y}
  const STEPS = []
  for (const z of N0)
    if (z.kind == 's') {
      let s = z.a+.6;
      const e = z.b-.4;
      while (s < e) {
        const g = Math.max(.12, -slope(s+.2)), ri = g > .5 ? .235 : g > .33 ? .195 : .17, tr = clamp(ri/g, .34, 1.15);
        const b = Math.min(e, s+tr);
        STEPS.push({a:s,b,y:axisY((s+b)/2)+.02});
        s = b
      }
    }
  const M = Math.round(LEN/DF)+1;
  const FINE = new Float32Array(M);
  {
    for (let i = 0;i < M;i++) FINE[i] = axisY(i*DF);
    for (const q of STEPS)
      for (let i = Math.ceil(q.a/DF);i*DF < q.b;i++) FINE[i] = q.y;
    for (const g of GAPS)
      for (let i = Math.ceil(g.a/DF);i*DF < g.b;i++) FINE[i] = -1e3
    for (const w of TOWERS) {
      if (w.id == 'T2' || w.id == 'T4') {}
    }
  }
  // what a wheel feels: the upper envelope of a rolling circle over the real steps
  const DW = .04, MW = Math.round(LEN/DW)+1;
  const WHEEL = new Float32Array(MW);
  {
    const r = Math.round(WR/DF), C = [];
    for (let j = -r;j <= r;j++) C.push(Math.sqrt(Math.max(0, WR*WR-(j*DF)**2))-WR);
    for (let i = 0;i < MW;i++) {
      const c = Math.round(i*DW/DF);
      let v = -1e3;
      for (let j = -r;j <= r;j++) {
        const y = FINE[clamp(c+j, 0, M-1)]+C[j+r];
        if (y > v) v = y
      }
      WHEEL[i] = v
    }
  }
  const wheelY = s => {
    const f = clamp(s/DW, 0, MW-1.001), i = f|0;
    return WHEEL[i]+(WHEEL[i+1]-WHEEL[i])*(f-i)
  }
  const deckY = s => FINE[clamp(Math.floor(s/DF+.5), 0, M-1)]
  // ---- extra planks: timber ramps on top of the walkway. Local frame: starts at (s,t), runs l metres along heading h, width w, height profile up(u) above `y`
  const mk = (s,t,l,w,rise,o={}) => {
    const p = at(s, t);
    return{x:p.x,z:p.z,h:p.h+(o.dh || 0),l,w,y0:axisY(s)-.02,rise,g:o.g ?? slope(s),curve:o.curve || 1.7,id:o.id || '',s,t,...(made && {shape:o.shape,kind:o.kind,v:o.v,far:o.far})}
  }
  const RAMPS = made ? (opt.ramps || []).map(a => mk(...a)) : [mk(zone('loopA').a-7.5, -.1, 10.5, 2.6, 1.9, {id:'leap',g:-.045,curve:1.8})]
  if (!made) {
    const a = zone('gap2');
    RAMPS.push(mk(a.a-5, -.75, 6.2, 1.7, .85, {id:'gap2',curve:1.6,g:.15}))
  }
  // narrow plank bridges for those who would rather not jump: over each gap, right edge
  const BRIDGES = made ? [] : GAPS.map(g => {
    const a = g.a-1.2, b = g.b+1.4, p = at(a, 1.72), q = at(b, 1.72);
    return{id:g.id,x0:p.x,z0:p.z,y0:axisY(a)+.07,x1:q.x,z1:q.z,y1:axisY(b)+.07,w:.95}
  })
  // ---- solid things on the walkway {s,t,r,h,kind}
  const OBST = made ? (opt.obst || []).map(o => ({...o})) : [];
  if (!made) {
    const z = (a,f,t,r,h,kind) => {
      const q = zone(a);
      OBST.push({s:mix(q.a, q.b, f),t,r,h,kind})
    }
    z('ruinA', .38, .75, .20, 6, 'tree');
    z('ruinA', .80, -1.15, .17, 5, 'tree');
    z('ruinB', .24, 1.2, .2, 6, 'tree');
    z('ruinB', .55, -.35, .24, 7, 'tree');
    z('ruinB', .86, 1.3, .5, .55, 'rubble');
    z('ruinC', .45, -1.2, .55, .6, 'rubble');
    z('ruinC', .7, 1.35, .5, .55, 'rubble')
    z('sweep1', .34, .62, .42, .8, 'baskets');
    z('sweep1', .72, -1.3, .5, .55, 'rubble');
    z('crest', .5, 1.5, .4, .8, 'baskets');
    z('sweep2', .22, -1.2, .45, .9, 'cart');
    z('sweep2', .55, 1.25, .5, .55, 'rubble');
    z('sweep2', .86, -1.3, .4, .8, 'baskets')
    z('land2', .8, .55, .5, .55, 'rubble');
    z('leapLand', .86, -.5, .5, .55, 'rubble');
    z('finalStraight', .35, .4, .4, .8, 'baskets');
    // Keep the landing line into the illuminated finish gate clear.
    if (!opt.festival) z('finalStraight', .62, -.45, .45, .9, 'cart')
    z('bottom', .5, -1.05, .45, .5, 'rubble');
    z('avenueA', .3, -.5, .35, .8, 'baskets');
    z('avenueA', .72, .9, .4, .9, 'cart');
    z('avenueB', .42, .3, .35, .8, 'baskets');
    z('lakeSweep', .5, -.5, .4, .8, 'baskets')
  }
  for (const o of OBST)
    Object.assign(o, (({x,z}) => ({x,z}))(at(o.s, o.t)), {y:axisY(o.s)})
  // ---- nearest point of the axis: grid of 6 m cells
  const C = 6, GR = new Map(), key = (i,j) => i*4096+j;
  for (let i = 0;i < n;i += 2) {
    const a = Math.floor(X[i]/C)+2048, b = Math.floor(Z[i]/C)+2048;
    for (let p = -2;p <= 2;p++)
      for (let q = -2;q <= 2;q++) {
        const k = key(a+p, b+q);
        let l = GR.get(k);
        if (!l) GR.set(k, l = []);
        if (l[l.length-1] !== i) l.push(i)
      }
  }
  const ref = (x,z,i,o) => {
    let s = i*DS;
    for (let k = 0;k < 3;k++) {
      const h = head(s);
      const dx = x-lerpA(X, s), dz = z-lerpA(Z, s), f = dx*Math.sin(h)-dz*Math.cos(h), t = dx*Math.cos(h)+dz*Math.sin(h);
      s = clamp(s+f/Math.max(.3, 1-t*curv(s)), 0, LEN-.01);
      o.t = t;
      o.f = f
    }
    o.s = s;
    return o
  }
  // (x,z) -> {s,t,d}; near=last known s keeps it on the same arm of the wall. null when farther than ~12 m
  function locate(x,z,near=-1,o={}) {
    let b = -1, bd = 1e9;
    if (near >= 0) {
      const c = Math.round(near/DS);
      for (let i = Math.max(0, c-40);i < Math.min(n, c+41);i += 2) {
        const d = (X[i]-x)**2+(Z[i]-z)**2;
        if (d < bd) {
          bd = d;
          b = i
        }
      }
      if (bd > 36) b = -1
    }
    if (b < 0) {
      bd = 1e9;
      const l = GR.get(key(Math.floor(x/C)+2048, Math.floor(z/C)+2048));
      if (!l) return null;
      for (const i of l) {
        const d = (X[i]-x)**2+(Z[i]-z)**2;
        if (d < bd) {
          bd = d;
          b = i
        }
      }
    }
    ref(x, z, b, o);
    o.d = Math.sqrt(bd);
    return o
  }
  const nearest = (x,z) => {
    let b = 0, bd = 1e18;
    for (let i = 0;i < n;i += 8) {
      const d = (X[i]-x)**2+(Z[i]-z)**2;
      if (d < bd) {
        bd = d;
        b = i
      }
    }
    for (let i = Math.max(0, b-8);i <= Math.min(n-1, b+8);i++) {
      const d = (X[i]-x)**2+(Z[i]-z)**2;
      if (d < bd) {
        bd = d;
        b = i
      }
    }
    return{i:b,s:b*DS,d:Math.sqrt(bd)}
  }
  // planks banked up on the outside of a bend (pieces with berm: 1): height above the walkway at (s,t)
  const BERMS = made ? N0.filter(z => z.berm).map(z => ({a:z.a-5,b:z.b+5,sd:-Math.sign(z.turn)})) : [], berm = (s,t) => {
    for (const q of BERMS) {
      if (s < q.a || s > q.b) continue;
      const d = t*q.sd-.55;
      if (d > 0 && d < 1.95) return .30*d*d*sm(q.a, q.a+6, s)*(1-sm(q.b-6, q.b, s))
    }
    return 0
  }
  const LAKE = made ? opt.lake : axisY(FINISH)-6.8               // water level of the reservoir beside the gate and of the river under gap3
  const BOUNDS = (() => {
    let a = [1e9,1e9,-1e9,-1e9];
    for (let i = 0;i < n;i++) {a = [Math.min(a[0], X[i]),Math.min(a[1], Z[i]),Math.max(a[2], X[i]),Math.max(a[3], Z[i])]}
    return a
  })()
  const ground = (x,z) => {
    const q = nearest(x, z);
    return axisY(q.s)-5.5-.62*Math.max(0, q.d-4)-.0012*q.d*q.d*.2
  }
  // ---- the great leap: straight on where the wall turns away; it meets the wall again at LEAP.s1
  const LEAP = made ? null : (() => {
    const r = RAMPS[0], z = zone('leapLand');
    return{x:r.x,z:r.z,h:r.h,s0:r.s,s1:z.a,lip:{x:r.x+Math.sin(r.h)*r.l,z:r.z-Math.cos(r.h)*r.l,y:r.y0+r.g*r.l+r.rise}}
  })()
  return{
    BERMS,BOUNDS,BRIDGES,FINE,FINISH,GAPS,H,LAKE,LEAP,LEN,OBST,RAMPS,START,
    STEPS,TOWERS,WHEEL,X,Y,Y0,Z,ZONES,at,axisY,berm,curv,deckY,
    half,head,leapGap,locate,mk,nearest,parapet,ruin,slope,wheelY,zone,zoneAt,
    ground,PLAN,opt
  }
}
// The names below always speak of the route in use; useRoute() puts another one in its place.
// A worker that is to work on another route sets self.ROUTE = [plan, options] before it loads this file.
export let BERMS,BOUNDS,BRIDGES,FINE,FINISH,GAPS,H,LAKE,LEAP,LEN,OBST,RAMPS,START,
  STEPS,TOWERS,WHEEL,X,Y,Y0,Z,ZONES,at,axisY,berm,curv,deckY,
  half,head,leapGap,locate,mk,nearest,parapet,ruin,slope,wheelY,zone,zoneAt
export let ROUTE = null
export const useRoute = r => {
  ROUTE = r;
  ({BERMS,BOUNDS,BRIDGES,FINE,FINISH,GAPS,H,LAKE,LEAP,LEN,OBST,RAMPS,START,
    STEPS,TOWERS,WHEEL,X,Y,Y0,Z,ZONES,at,axisY,berm,curv,deckY,
    half,head,leapGap,locate,mk,nearest,parapet,ruin,slope,wheelY,zone,zoneAt} = r)
}
useRoute(globalThis.ROUTE ? makeRoute(...globalThis.ROUTE) : makeRoute(PLAN,{festival:globalThis.document?.documentElement.dataset.world == 'diwali'}))
export const HOME = ROUTE                               // the route this page or worker began with
// ---- the ground outside the wall. The terrain module replaces it with the real height map: setTerrain((x,z)=>y)
let TF = null
export const setTerrain = f => {TF = f}, terrain = (x,z) => TF ? TF(x, z) : ROUTE.ground(x, z)
