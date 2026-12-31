// POINTS: tricks, combos, boost, goals and the clock of the endless mode. No three.js, no page: tests/stunts.mjs plays it in node.
//   const S=new Stunts(ride,{emit}); S.start('stunt'|'endless'); S.event(name,force,data) for every event of the ride; S.update(dt)
//   emit(name,data): trick {name,pts,grade} · bank {pts,time} · lost {pts} · hoop · pickup {kind} · goal {id,text} · near · low · over
import * as K from './track.js'
const cl = (x,a,b) => Math.min(b, Math.max(a, x))
export const GOALS = [
  ['flip','Land a backflip'],['spin','Land a 360 with a grab'],['hoops','Jump through 5 hoops'],
  ['combo','Bank a combo of 10,000'],['clean','Finish without a crash']
]
export const STUNT_MEDALS = {bronze:25000,silver:90000,gold:200000}
export const GRAB = {whip:['Whip',150],nohand:['No-hander',250],superman:['Superman',400],table:['Tabletop',200],cancan:['Can-can',250]}
export const CLOCK = {start:45,cap:60,lap:12,crash:5,pick:6}
const N = ['','','Double ','Triple ','Quad ']
// everything done in one jump, as a list of [name, points]
export function tricks(J) {
  const L = [], f = Math.abs(J.flips || 0), s = Math.abs(J.spins || 0);
  if (f) L.push([(N[f] ?? f+'× ')+(J.flips > 0 ? 'Backflip' : 'Frontflip'),(J.flips > 0 ? 500 : 600)*f*(1+.5*(f-1))]);
  if (s) L.push([s*360+'',400*s*(1+.5*(s-1))]);
  for (const k in J.grabs)
    if (J.grabs[k] > .12) L.push([GRAB[k][0],Math.round(GRAB[k][1]+Math.min(1.5, J.grabs[k])*200)]);
  return L
}
export class Stunts{
  constructor(ride,o={}) {
    this.R = ride;
    this.emit = o.emit || (() => {});
    this.done = new Set(o.goals || []);
    this.start('stunt')
  }
  start(mode) {
    this.mode = mode;
    this.score = this.sum = this.mult = this.wait = this.best = this.laps = this.hoops = this.falls = 0;
    this.names = [];
    this.log = [];
    this.clock = CLOCK.start;
    this.over = 0;
    this.lowAt = 9;
    this.beam = 0;
    this.near = new Map;
    this.R.fuel = .35;
    this.took = new Set
  }
  goal(id) {
    if (this.mode != 'stunt' || this.done.has(id)) return;
    this.done.add(id);
    this.emit('goal', {id,text:GOALS.find(g => g[0] == id)[1]})
  }
  // worth less each time it is done again within the last eight tricks
  fresh(n) {
    const c = this.log.filter(x => x == n).length;
    this.log.push(n);
    if (this.log.length > 8) this.log.shift();
    return 1/(1+.35*c)
  }
  add(name,pts,m=1) {
    this.sum += pts;
    this.mult = Math.min(8, this.mult+m);
    if (name) this.names.push(name);
    if (this.names.length > 5) this.names.shift();
    this.wait = 2.4
  }
  small(name,pts) {
    // small things keep a combo going but do not raise it
    this.add(this.names.at(-1) == name ? '' : name, pts, this.mult ? 0 : 1)
  }
  land(d) {
    const J = d.J;
    if (!J) return;
    let T = tricks(J), air = d.t > .9 ? Math.round((d.t-.9)*150+Math.max(0, d.d-15)*8) : 0;
    if (!T.length && !(d.t > 1.1) && !J.hoops) {
      return
    }
    const q = J.grade == 'perfect' ? 1.25 : J.grade == 'sketchy' ? .5 : 1;
    let pts = air;
    for (const[n,p]of T) pts += p*this.fresh(n);
    // several things in one jump are worth more than one after the other
    pts = Math.round(pts*q*(1+.25*Math.max(0, T.length-1))/10)*10;
    const name = T.map(x => x[0]).join(' ') || 'Air';
    this.add(name, pts, Math.max(T.length, 1));
    this.R.fuel = Math.min(1, this.R.fuel+(J.grade == 'perfect' ? .22 : .08)+T.length*.06);
    this.emit('trick', {name,pts,grade:J.grade,n:T.length,time:T.length ? this.gain(Math.min(5, 1+pts/450)) : 0});
    if (J.flips > 0) this.goal('flip');
    if (J.spins && T.length > (J.flips ? 2 : 1)) this.goal('spin')
  }
  // seconds given back to the clock: at once for every trick, a little more when the combo is banked, less on every lap
  gain(t) {
    if (this.mode != 'endless') return 0;
    t *= Math.pow(.88, this.laps);
    this.clock = Math.min(CLOCK.cap, this.clock+t);
    return t
  }
  bank() {
    if (!this.sum) return;
    const p = Math.round(this.sum*this.mult/10)*10;
    let t = 0;
    this.score += p;
    this.best = Math.max(this.best, p);
    t = this.gain(Math.min(5, .5*Math.sqrt(p/1000)));
    this.sum = this.mult = this.wait = 0;
    this.names = [];
    this.emit('bank', {pts:p,time:t});
    if (p >= 1e4) this.goal('combo')
  }
  event(n,f,d) {
    if (this.over) return;
    if (n == 'land') this.land(d);
    if (n == 'smash') this.small('Smash', 50);
    if (n == 'crash') {
      this.falls++;
      if (this.sum) this.emit('lost', {pts:this.sum*this.mult});
      this.sum = this.mult = this.wait = 0;
      this.names = [];
      if (this.mode == 'endless') this.clock = Math.max(0, this.clock-CLOCK.crash)
    }
    if (n == 'lap') {
      this.laps++;
      this.near.clear();
      this.took.clear();
      this.clock = Math.min(CLOCK.cap, this.clock+CLOCK.lap*Math.pow(.88, this.laps-1))
    }
    if (n == 'finish') {
      this.bank();
      if (!this.falls) this.goal('clean')
    }
  }
  // course.items: hoops, clocks and boost, passed between the last step and this one
  items(L=[]) {
    const r = this.R.r, p = this.p || (this.p = {x:r.x,y:r.y,z:r.z});
    if (Math.hypot(r.x-p.x, r.z-p.z) < 12)
      for (const q of L) {
        if (Math.abs(q.s-r.s) > 12 || this.took.has(q)) continue;
        const s = Math.sin(q.h), c = -Math.cos(q.h), a = (p.x-q.x)*s+(p.z-q.z)*c, b = (r.x-q.x)*s+(r.z-q.z)*c;
        if (a > 0 || b < 0) continue;
        const k = a/(a-b || 1), x = p.x+(r.x-p.x)*k-q.x, y = p.y+(r.y-p.y)*k+.75-q.y, z = p.z+(r.z-p.z)*k-q.z;
        if (Math.hypot(x, y, z) > q.r) continue;
        this.took.add(q);
        if (q.kind == 'hoop') {
          if (this.R.J) this.R.J.hoops++;
          this.add('Hoop', 300);
          this.R.fuel = Math.min(1, this.R.fuel+.08);
          this.emit('hoop', q);
          if (++this.hoops >= 5) this.goal('hoops')
        } else {
          if (q.kind == 'clock') this.clock = Math.min(CLOCK.cap, this.clock+CLOCK.pick); else this.R.fuel = Math.min(1, this.R.fuel+.4);
          this.emit('pickup', q)
        }
      }
    p.x = r.x;
    p.y = r.y;
    p.z = r.z
  }
  update(dt,items) {
    const R = this.R, r = R.r;
    if (this.over || !R.run || R.done || !(dt > 0)) return;
    this.items(items);
    if (!r.crash && !r.air) {
      if (R.plank?.id == 'beam' && r.v > 2) {
        this.beam += dt;
        this.small('Beam', 250*dt)
      } else this.beam = 0;
      if (r.wheel > .7) this.small('Wheelie', 120*dt)
    }
    // close passes
    if (!r.crash && r.v > 8)
      for (const q of R.obs) {
        if (q.kind == 'baskets' || q.kind == 'pots' || Math.abs(q.s-r.s) > 3 || this.near.get(q) == 2) continue;
        const d = Math.hypot(r.x-q.x, r.z-q.z)-q.r;
        if (r.s > q.s+.8) {
          if (this.near.get(q) == 1) {
            this.near.set(q, 2);
            this.small('Close pass', 100);
            this.emit('near', q)
          }
        } else if (d < .85 && r.y < q.y+q.h) this.near.set(q, 1)
      }
    if (this.wait > 0 && !r.air && !(r.wheel > .7)) {
      this.wait -= dt;
      if (this.wait <= 0) this.bank()
    }
    if (this.mode == 'endless') {
      if (R.time > 0) this.clock = Math.max(0, this.clock-dt);
      const n = Math.ceil(this.clock);
      if (n <= 8 && n < this.lowAt && n > 0) this.emit('low', n);
      this.lowAt = n;
      // out of time: a jump already begun still counts, and may save the ride
      if (this.clock <= 0 && !r.air && !r.crash) {
        this.bank();
        if (this.clock <= 0) {
          this.over = 1;
          this.emit('over')
        }
      }
    }
  }
}
