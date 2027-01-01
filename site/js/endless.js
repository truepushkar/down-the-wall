// THE ENDLESS WALL. Keeps one made section under the wheels and the next one ready on the graphics card, unseen. In the middle of a gallery, where neither end can be seen,
// the next takes the place of the last: wall, ground and trees change, speed, place and turn stay. Everything is done in steps of a few milliseconds, so no picture comes late.
import * as T from 'three'
import * as K from './track.js'
import {MID,LOOP} from './sections.js'
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), STEP = 2.6
export function endless({R,P,S,mods,ride,cam,festival=()=>document.documentElement.dataset.world === "diwali",onSwitch=() => {}}) {
  const L = mods.terrain, home = K.ROUTE, jobs = [], HIDE = ['towers','loose'], note = {switches:[],made:[],held:0};
  let seed = 1, n = 0, hard = null, now = null, next = null, run = 0, on = false, F = null;
  // heights and distances for the search, one sample every 8 m
  const coarse = () => {
    if (!F) {
      const q = L.base({i:0,j:0,w:2048,h:2048}), h = new Float32Array(512*512);
      for (let j = 0;j < 512;j++) for (let i = 0;i < 512;i++) h[j*512+i] = q.H[j*4*2048+i*4];
      F = {h,d:q.W,n:512,cell:8,x0:-2248,z0:-2708,lake:K.LAKE}
    }
    return F
  }
  // a job is done when it returns nothing; true = call me again
  const work = ms => {
    const t = performance.now();
    while (jobs.length) {
      if (!jobs[0]()) jobs.shift();
      if (performance.now()-t > ms) break
    }
  }
  const upload = (s,quick) => new Promise(ok => {
    const gl = R.getContext(), A = s.attrs.filter(a => a.array.length && !R.attrs.get(a)), M = s.meshes.slice(), go = [];
    go.push(() => {
      if (!A.length) return;
      // about a megabyte at a time
      for (let b = 0;A.length && b < 9e5;) {
        const a = A.pop();
        b += a.array.byteLength;
        R.attrs.update(a, a.array instanceof Uint32Array ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER)
      }
      return A.length > 0
    }, () => {
      for (let i = 0;i < 4 && M.length;i++) P.prime(M.pop());
      return M.length > 0
    }, () => {
      for (const a of s.attrs) a.array = new a.array.constructor(0);
      ok()
    });
    if (quick) for (const f of go) while (f());
    else jobs.push(...go)
  });
  // section number k: {k, route, wall, land}
  const make = async(k,quick) => {
    const id = run, w = new Worker(new URL('./section_worker.js',import.meta.url),{type:'module'}), t0 = performance.now(), say = m => new Promise((ok,no) => {
      w.onmessage = e => e.data.err ? no(new Error(e.data.err)) : ok(e.data);
      w.onerror = e => no(new Error('section worker '+e.message));
      w.postMessage(...m)
    });
    try{
      const a = await say([{seed,n:k,hard,F:coarse(),festival:festival(k),plants:!!mods.plants?.set,trees:mods.plants?.trees}]);
      if (id != run) return null;
      const q = L.base(a.box), b = await say([q, [q.H.buffer,q.W.buffer]]);
      if (id != run) return null;
      const route = K.makeRoute(a.plan, a.opt), wall = await mods.wall.section(b.d, R);
      if (id != run) {
        wall.dispose();
        return null
      }
      S.add(wall.root);
      wall.root.updateMatrixWorld(true);
      await upload(wall, quick);
      if (id != run) {wall.dispose(); return null}
      let grass = null;
      if (b.pl) {
        grass = mods.plants.set(b.pl);
        if (quick) for (const f of grass.jobs) while (f()); else await new Promise(ok => jobs.push(...grass.jobs, () => {ok()}))
      }
      if (id != run) {
        wall.dispose();
        grass?.dispose();
        return null
      }
      if (note.made.length >= 32) note.made.shift();
      note.made.push({k,ms:Math.round(performance.now()-t0),worker:b.ms,len:Math.round(route.LEN),hard:a.hard});
      return{k,route,course:a.course,wall,grass,land:b.land,hard:a.hard}
    }finally{w.terminate()}
  };
  const drop = q => {
    q?.wall.dispose();
    q?.grass?.dispose()
  };
  const ahead = k => {
    next = null;
    const id = run;
    make(k).then(q => {
      if (!q) return;
      if (id == run) next = q; else drop(q)
    }).catch(e => {
      console.warn(e.message);
      if (id == run) setTimeout(() => id == run && ahead(k), 1500)
    })
  };
  // what stands on the ground follows it; tests: every job is kept short
  const settle = (q,old) => {
    jobs.push(...L.patch(q?.land || null));
    if (mods.forest?.patch) jobs.push(...mods.forest.patch(q ? q.land.box : null));
    jobs.push(() => {old?.wall.dispose()}, () => {old?.grass?.dispose()})
  };
  const use = q => {
    K.useRoute(q ? q.route : home);
    ride.course(q?.course);
    mods.props?.show(q?.course);
    mods.wall.use(q ? q.wall : null);
    mods.towers?.section?.(q?.k || 1,q?.wall.lamps);
    gates();
    mods.plants?.use?.(q ? q.grass : null);
    mods.life?.moved?.();
    mods.crash?.world?.setCourse?.(ride.ramps, ride.obs);
    for (const k of HIDE) if (mods[k]?.root) mods[k].root.visible = !q
  };
  const gates = () => mods.towers?.stand?.(K.ROUTE === home ? null : K.TOWERS.filter(w => w.kind == 'gate').map(w => {
    const p = K.at(w.sm);
    return{x:p.x,y:p.y,z:p.z,h:p.h}
  }));
  // the rider, the eye and the memory of the last picture go from place s0 of one wall to s1 of another (or the same)
  const move = (s0,s1,route) => {
    const r = ride.r, a = K.at(s0, 0), ay = K.axisY(s0);
    if (route) use(route);
    const b = K.at(s1, 0), d = wrap(b.h-a.h), dy = K.axisY(s1)-ay, c = Math.cos(d), q = Math.sin(d), M = new T.Matrix4().makeRotationY(-d),
      t = new T.Vector3(a.x,0,a.z).applyMatrix4(M), to = o => {
        const x = o.x, z = o.z;
        o.x = x*c-z*q+b.x-t.x;
        o.z = x*q+z*c+b.z-t.z;
        o.y += dy
      };
    M.setPosition(b.x-t.x, dy, b.z-t.z);
    to(r);
    [r.vx,r.vz] = [r.vx*c-r.vz*q,r.vx*q+r.vz*c];
    r.h += d;
    r.s += s1-s0;
    ride.moved(r.s);
    cam.h += d;
    cam.y += dy;
    [cam.px,cam.pz] = [(cam.px || 0)*c-(cam.pz || 0)*q,(cam.px || 0)*q+(cam.pz || 0)*c];
    P.carry(M)
  };
  return{
    note,get on() {return on},get n() {return n},get now() {return now},get ready() {return !!next},get jobs() {return jobs.length},
    // the first section: waits for it, then everything changes at once (behind the menu or a dark picture)
    async start(o={}) {
      this.stop(true);
      const id = ++run;
      seed = o.seed || 1;
      hard = o.hard ?? null;
      n = o.n || 1;
      const q = await make(n, true);
      if (id != run || !q) return false;
      on = true;
      now = q;
      use(q);
      settle(q);
      work(1e9);
      P.fresh = true;
      ahead(n+1);
      return true
    },
    stop(quiet) {
      run++;
      work(1e9);
      drop(next);
      next = null;
      if (!on) return;
      on = false;
      const old = now;
      now = null;
      use(null);
      settle(null, old);
      work(1e9);
      if (!quiet) P.fresh = true
    },
    // once per picture, before the picture is drawn
    frame() {
      if (!on) {
        work(STEP);
        return
      }
      const s = ride.r.s, end = K.LEN-MID;
      if (s >= end && s < end+14) {
        if (next) {
          const old = now, q = next, t = performance.now();
          next = null;
          work(1e9);
          move(end, MID, q);
          now = q;
          n = q.k;
          settle(q, old);
          jobs.push(() => {ahead(n+1)});
          if (note.switches.length >= 32) note.switches.shift();
          note.switches.push({n,ms:+(performance.now()-t).toFixed(1)});
          onSwitch(n, end-MID, q.course)
        } else if (s >= end+LOOP/2) {                       // not ready yet: the passage is round and even here, so it simply goes on
          note.held++;
          move(s, s-LOOP)
        }
      }
      work(STEP)
    }
  }
}
