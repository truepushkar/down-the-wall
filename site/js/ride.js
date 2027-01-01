// THE RIDE: all physics and rules of the game. No three.js here, so node can play it too (tests/ride.mjs).
import * as K from './track.js'
const clamp = (x,a,b) => x < a ? a : x > b ? b : x, mix = (a,b,k) => a+(b-a)*k, sm = (a,b,x) => {
    x = clamp((x-a)/(b-a), 0, 1);
    return x*x*(3-2*x)
  },
  ease = (r,dt) => 1-Math.exp(-r*dt), PI = Math.PI, wrap = a => {
    a = (a+PI)%(2*PI);
    return a < 0 ? a+PI : a-PI
  }
export const T = {
  g:9.81,H:1/240,pedal:4.6,vPedal:13.5,brake:8.2,drag:.0030,tuck:.50,roll:.16,stair:.55,grip:10.2,leanMax:.92,
  yawLow:1.9,pop0:1.7,pop1:3.7,charge:.42,air:3.4,align:1.4,follow:.20,turn:21,flip:28,yawE:13,leanE:13,barE:12,
  crashN:17.5,hardN:7.5,sideCrash:7.5,bar:.36
}
// Stunt Run and the endless rides. Time Run never reads these.
// A turn in the air gets its swing at the take-off (kickA, more with a well loaded jump) and keeps it: pulled in tight the body turns fast, opened out it turns slowly (open).
// help = how well he brings a turn round by himself when the key is let go; home = pull towards the middle of the wall, only a little
export const TS = {...T,pop0:1.8,pop1:3.3,crashN:20,hardN:8,home:1.4,homeV:1.9,homeMax:9.5,flipV:7.8,spinV:7.8,kickA:30,twistA:13,open:.62,help:7,snapV:6.6,bad:1.0,ok:.42,fine:.2,boost:8.5,vBoost:27,drain:.34,pump:6}
// Pro: no help, a landing has to be met
export const TP = {...TS,crashN:18,hardN:7,home:.9,homeV:1.4,homeMax:9,help:0,bad:.78,ok:.34,fine:.16}
const NOLEAP = {x:0,z:0,h:0}, WB = .62, TAU = 2*Math.PI
export const GRABS = ['whip','nohand','superman','table','cancan','nacnac','heel','cliff'], SPINS = ['barspin','tailwhip']
// two keys together make another trick
const trickOf = i => i.whip && i.nohand ? 'barspin' : i.whip && i.cancan ? 'tailwhip' : i.superman && i.cancan ? 'nacnac' : i.superman && i.nohand ? 'heel' : i.table && i.nohand ? 'cliff'
  : i.superman ? 'superman' : i.nohand ? 'nohand' : i.table ? 'table' : i.cancan ? 'cancan' : 'whip'
// where you come back after a fall: far enough before the next jump to gather speed
const Z = n => K.zone(n), spawns = () => K.ROUTE.opt.spawns || SPAWNS
export const SPAWNS = [
  K.START,Z('sweep1').a,Z('crest').a+2,Z('T2').b+1,Z('sweep2').a+28,Z('land1').a+20,Z('ruinB').a+4,Z('T3').b+1,
  Z('skyStair').a+34,Z('land2').a+24,Z('T4').b+1,Z('loopB').a+4,Z('loopE').a+18,Z('leapLand').a+16,
  Z('avenueA').a+4,Z('avenueB').a+4,Z('T5').b+1,Z('valleyStairs').b-18,Z('land3').a+18,Z('finalStraight').a+20
]
const COME = s => {
  if (K.ROUTE.opt.spawns) return 9
  const n = (a,b) => s > a-2 && s < b+2;
  return n(Z('T4').b, Z('T4').b+3) ? 20 : n(Z('skyStair').a+30, Z('skyStair').b) ? 14 : n(Z('sweep2').a, Z('sweep2').b) ? 13 : n(Z('lakeSweep').a-20, Z('kick3').a) ? 14 : 8
}
export function rideState() {
  return{
    x:0,y:0,z:0,h:0,pitch:0,lean:0,v:0,vx:0,vy:0,vz:0,s:0,t:0,air:0,airT:0,hgt:0,landV:0,landT:9,sf:.25,sr:.25,
    wf:0,wr:0,crank:0,pedal:0,steer:0,crouch:0,pop:0,brake:0,skid:0,rough:0,trick:0,trickId:'whip',look:0,bump:0,
    crash:0,crashT:0,flip:0,spin:0,tuck:0,bars:0,tail:0,manual:0,wheel:0,boost:0,mode:'menu'
  }
}
export class Ride{
  constructor(o={}) {
    this.r = rideState();
    this.ev = o.event || (() => {});
    this.inp = {pedal:0,brake:0,steer:0,jump:0,nose:0,whip:0,nohand:0,superman:0,table:0,cancan:0,boost:0,wheel:0};
    this.mode = 'time';
    this.T = T;
    this.ramps = K.RAMPS;
    this.obs = K.OBST;
    this.fuel = 0;
    this.acc = 0;
    this.o = {};
    this.reset(K.START, 0);
    this.time = 0;
    this.best = 0;
    this.falls = 0;
    this.run = 0;
    this.done = 0;
    this.jump = 0
  }
  // 'time' | 'stunt' | 'endless'. course = {ramps, obst} in addition to what is built into the wall
  setMode(m,course,pro) {
    this.mode = m;
    this.stunt = m != 'time';
    this.T = this.stunt ? pro ? TP : TS : T;
    this.base = 0;
    this.course(course)
  }
  course(c) {
    this.ramps = c ? [...K.RAMPS,...c.ramps] : K.RAMPS;
    this.obs = c ? [...K.OBST,...c.obst] : K.OBST
  }
  start() {
    this.time = 0;
    this.falls = 0;
    this.best = 0;
    this.done = 0;
    this.run = 1;
    this.maxS = 0;
    this.broken?.clear();
    this.safe = K.START;
    this.reset(K.START, 0);
    this.ev('start', 1)
  }
  reset(s,v=6) {
    const r = this.r, p = K.at(s, 0);
    Object.assign(r, rideState(), {x:p.x,z:p.z,y:K.axisY(s),h:p.h,s,t:0,v,mode:r.mode,wf:r.wf,wr:r.wr,crank:r.crank});
    r.vx = p.fx*v;
    r.vz = p.fz*v;
    r.vy = K.slope(s)*v;
    r.pitch = Math.atan(K.slope(s));
    this.ch = 0;
    this.hold = 0;
    this.zf = this.zr = 0;
    this.uf = this.ur = 0;
    this.st = this.sv = this.lv = 0;
    this.yaw = 0;
    this.jx = null;
    this.broken = this.broken || new Set;
    this.sf = s;
    this.grace = 1.2;
    this.lastStep = [-1,-1];
    this.fell = 0;
    this.wF = this.wS = 0;
    this.legs = 3.5;
    this.J = null
  }
  respawn(tower) {
    const s = this.r.crash ? this.crashS : this.r.s;
    let b = K.START;
    if (tower) {
      for (const w of K.TOWERS)
        if (w.s1+2 <= s+.5 && w !== K.TOWERS[K.TOWERS.length-1]) b = Math.max(b, w.s1+2)
    } else
      for (const q of spawns())
        if (q <= s-4) b = Math.max(b, q);
    this.reset(b, b == K.START ? 0 : COME(b));
    this.ev('respawn', 1)
  }
  // the riding surface under (x,z): smooth height (body), true wheel height, roughness. y = height we come from, picks deck, ramp or bridge
  surf(x,z,y,o) {
    const L = K.locate(x, z, this.r.s, this.L || (this.L = {}));
    o.y = o.w = -1e3;
    o.k = 'void';
    o.rough = 0;
    o.plank = 0;
    if (!L || (L.s <= .02 && L.f < -.5)) {
      o.s = this.r.s;
      o.t = 99;
      return o
    }
    const s = L.s, t = L.t;
    o.s = s;
    o.t = t;
    const hw = K.half(s, t < 0 ? -1 : 1);
    o.hw = hw
    if (Math.abs(t) <= hw+.02 && s < K.LEN-.1) {
      const d = K.deckY(s);
      if (d > -900) {
        o.y = K.axisY(s);
        o.w = K.wheelY(s);
        const zn = K.zoneAt(s);
        o.k = zn.kind;
        o.rough = zn.kind == 's' ? 1 : .12+.5*K.ruin(s);
        if (zn.kind == 's') o.y += .05
      }
    }
    for (const q of this.ramps) {
      if (Math.abs(q.s-s) > 24) continue;
      const dx = x-q.x, dz = z-q.z, f = dx*Math.sin(q.h)-dz*Math.cos(q.h), l = dx*Math.cos(q.h)+dz*Math.sin(q.h);
      if (f >= 0 && f <= q.l && Math.abs(l) <= q.w/2) {
        const u = f/q.l, e = q.y0+q.g*f+K.rampUp(q, u);
        if (e > o.y && e < y+.55) {
          o.y = o.w = e;
          o.k = 'ramp';
          o.ramp = q;
          o.plank = 1;
          o.rough = .3
        } else if (e > o.y+.3 && y < e-.3) o.side = q
      }
    }
    if (K.BERMS.length && o.y > -900) {
      const b = K.berm(s, t);
      o.berm = b;
      if (b > 0) {
        o.y += b;
        o.w += b;
        o.plank = 1
      }
    } else o.berm = 0;
    for (const q of K.BRIDGES) {
      const dx = q.x1-q.x0, dz = q.z1-q.z0, n = dx*dx+dz*dz, f = ((x-q.x0)*dx+(z-q.z0)*dz)/n;
      if (f < 0 || f > 1) continue;
      const l = Math.abs((x-q.x0)*dz-(z-q.z0)*dx)/Math.sqrt(n);
      if (l <= q.w/2) {
        const e = mix(q.y0, q.y1, f);
        if (e > o.y && e < y+.6) {
          o.y = o.w = e;
          o.k = 'bridge';
          o.plank = 1;
          o.rough = .35
        }
      }
    }
    return o
  }
  crash(why,f=1) {
    const r = this.r;
    if (r.crash || this.done || this.grace > 0 && why != 'fall') return;
    r.crash = 1;
    this.rel = 0;
    r.crashT = 0;
    r.mode0 = why;
    this.crashS = Math.min(r.s, this.safe ?? r.s);
    this.falls++;
    this.why = why;
    this.ev('crash', f, why)
  }
  // whole pictures only: every picture gets its own round number of equal steps, so motion is even at any screen rate
  update(dt) {
    dt = Math.min(dt, .1);
    if (!(dt > 0)) return this.r;
    const n = Math.max(1, Math.round(dt/T.H)), h = dt/n;
    for (let k = 0;k < n;k++) this.step(h);
    return this.r
  }
  step(dt) {
    const r = this.r, i = this.inp, T = this.T, g = T.g;
    r.landT += dt;
    this.grace = Math.max(0, this.grace-dt);
    r.bump *= Math.exp(-9*dt);
    r.pop *= Math.exp(-4.2*dt)
    if (r.crash) {
      r.crashT += dt;
      r.vy -= g*dt;
      r.x += r.vx*dt;
      r.z += r.vz*dt;
      r.y += r.vy*dt;
      const o = this.surf(r.x, r.z, r.y+1, this.o);
      if (o.y > -900 && r.y < o.y && r.y > o.y-1.5) {
        r.y = o.y;
        r.vy = Math.max(0, r.vy);
        const k = Math.exp(-2.6*dt);
        r.vx *= k;
        r.vz *= k
      }
      r.v = Math.hypot(r.vx, r.vz);
      if (this.run == 1 && !this.done) this.time += dt;
      const any = i.jump || i.pedal;
      if (!any) this.rel = 1;
      if (r.crashT > (this.long || 1.25) || r.crashT > .8 && any && this.rel) this.respawn();
      return
    }
    if (this.run == 1 && !this.done && (this.time > 0 || r.v > .3 || i.pedal > 0)) this.time += dt
    // key -> soft lean: a damped spring, so every turn begins and ends gently without answering later
    const st = clamp(this.done ? 0 : i.steer, -1, 1);
    {
      const w = !st || Math.sign(st) == Math.sign(this.st) || Math.abs(this.st) < .02 ? T.turn : T.flip;
      this.sv += (w*w*(st-this.st)-2*w*this.sv)*dt;
      this.st = clamp(this.st+this.sv*dt, -1, 1)
    }
    // ---- jump key: hold loads the body (and tucks you out of the wind), let go springs up
    let pop = 0;
    if (i.jump) {
      this.hold += dt;
      r.crouch += (1-r.crouch)*ease(11, dt)
    } else {
      if (this.hold > 0) {
        pop = clamp(this.hold/T.charge, .12, 1);
        this.hold = 0
      }
      r.crouch += (0-r.crouch)*ease(14, dt)
    }
    this.ch = i.jump ? clamp(this.hold/T.charge, 0, 1) : 0
    const sh = Math.sin(r.h), chh = -Math.cos(r.h), o = this.o
    if (!r.air) { // ================= on the ground
      const vh = r.v*Math.cos(r.pitch);
      const F = this.surf(r.x+sh*WB, r.z+chh*WB, r.y+.1, this.F || (this.F = {})), R = this.surf(r.x-sh*WB, r.z-chh*WB, r.y+.1, this.R || (this.R = {}));
      this.surf(r.x, r.z, r.y, o)
      if (o.y > -900) {
        if (F.y < o.y-(this.stunt && o.k == 'ramp' && o.ramp.kind ? .4 : .5+.62*1.3)) F.y = F.w = -1e3;
        if (R.y < o.y-.5-.62*1.3) R.y = R.w = -1e3
      }
      let gr;
      if (F.y > -900 && R.y > -900) gr = (F.y-R.y)/(2*WB); else if (o.y > -900 && R.y > -900) gr = (o.y-R.y)/WB; else gr = Math.tan(r.pitch)
      const th = Math.atan(gr);
      r.pitch += (th-r.pitch)*ease(26, dt)
      if (this.stunt) this.play(o, dt);
      // speed
      let a = -g*Math.sin(th);
      const tuck = r.crouch;
      r.pedal += ((i.pedal && !i.jump ? 1 : 0)-r.pedal)*ease(7, dt);
      a += r.pedal*T.pedal*clamp(1.12-r.v/T.vPedal, 0, 1);
      if (r.boost > .01) a += r.boost*T.boost*clamp((T.vBoost-r.v)/6, 0, 1);
      a -= T.drag*(i.jump ? mix(1, T.tuck, tuck) : 1)*r.v*r.v+Math.min(r.v*4, T.roll+(o.k == 's' ? T.stair+.0013*r.v*r.v : 0)+o.rough*.12)
      r.brake += ((i.brake ? 1 : 0)-r.brake)*ease(12, dt);
      // over waves of planks: pressed down on the far side, light on the near side - that gains speed; pressed down uphill it costs some
      if (this.stunt && tuck > .2 && o.k == 'ramp' && (o.ramp.shape == 'roll' || o.ramp.shape == 'down')) {
        const e = gr-K.slope(r.s);
        a += tuck*(e < -.06 ? T.pump : e > .06 ? -.45*T.pump : 0)
      }
      const bk = r.brake*T.brake*(o.k == 's' ? .78 : 1);
      a -= Math.min(bk, r.v/dt)
      r.v = Math.max(0, r.v+a*dt);
      if (i.brake && r.v < .15) r.v = 0
      // turning: lean gives the turn; the wall's own bend helps a little, and with no key pressed the bike straightens along the wall
      const kv = K.curv(r.s), he = wrap(K.head(r.s)-r.h), lm = T.leanMax*sm(0, 5, r.v)+.12;
      const lim = Math.min(g*Math.tan(lm), T.grip)*(1+.55*clamp((o.berm || 0)/.5, 0, 1))*(o.k == 's' ? .72 : o.k == 'bridge' ? .8 : 1),
        want = this.st*Math.min(lim/Math.max(r.v, 1), T.yawLow*sm(0, 2.5, r.v)*1.25)*(r.brake > .3 && r.v > 6 ? 1.12 : 1)
      let yr = want+kv*vh*T.follow*(1-.35*Math.abs(this.st));
      const fr = 1-Math.min(1, Math.abs(this.st)*1.6);
      yr += clamp(he*T.align, -1.1, 1.1)*fr*sm(.5, 4, r.v);
      {
        let tw = null;
        for (const w of K.TOWERS)
          if (r.s > w.s0-20 && r.s < w.s1) {
            tw = w;
            break
          }
        const goal = tw ? clamp(-r.t*.10, -.16, .16)*sm(tw.s0-20, tw.s0-6, r.s) : 0;
        yr += goal*T.align*fr*sm(2, 8, r.v)
      }
      this.yaw += (yr-this.yaw)*ease(T.yawE, dt);
      const lat = this.yaw*r.v, over = Math.abs(lat)-lim;
      r.skid += ((over > .6 || r.brake > .8 && r.v > 5 ? clamp(Math.max(over*.25, r.brake > .8 ? .55+.45*Math.abs(this.st) : 0), 0, 1) : 0)-r.skid)*ease(10, dt);
      r.v -= r.skid*r.v*.10*dt
      r.h += this.yaw*dt;
      this.lv += (T.leanE*T.leanE*(clamp(Math.atan(lat/g), -1.02, 1.02)-r.lean)-2*T.leanE*this.lv)*dt;
      r.lean += this.lv*dt;
      r.steer += (clamp(this.yaw*1.3/Math.max(r.v, 1.2), -.6, .6)-r.steer)*ease(T.barE, dt)
      const s2 = Math.sin(r.h), c2 = -Math.cos(r.h), vh2 = r.v*Math.cos(th);
      let nx = r.x+s2*vh2*dt, nz = r.z+c2*vh2*dt;
      const vy0 = r.v*Math.sin(th)
      this.surf(nx, nz, r.y+.1, o);
      const yb = r.y+(vy0-g*dt)*dt;
      r.rough += ((o.rough || 0)*sm(1, 7, r.v)-r.rough)*ease(10, dt)
      r.vx = s2*vh2;
      r.vz = c2*vh2;
      r.x = nx;
      r.z = nz;
      r.s = o.s;
      r.t = o.t;
      this.grade = gr
      if (pop && r.v >= 0) {
        r.vy = Math.max(vy0, this.vyS ?? vy0)+(T.pop0+T.pop1*pop)*Math.cos(th);
        r.pop = 1;
        this.lift('pop', pop)
      }
      else if (o.y < -900 || yb > o.y+.05+(this.stick || 0)) {
        r.vy = vy0;
        this.lift(o.y < -900 ? 'edge' : 'crest', 0)
      }
      else {
        r.y = o.y;
        r.vy = vy0;
        this.vyS = vy0;
        r.hgt = 0;
        this.plank = o.k == 'ramp' ? o.ramp : null;
        this.safe = r.s
      }
      if (!r.air) {this.walls(o, dt)}
      this.body(dt, F, R)
    } else { // ================= in the air
      r.airT += dt;
      r.vy -= g*dt;
      if (pop && r.airT < .20 && !this.popd) {
        this.popd = 1;
        r.vy += T.pop0+T.pop1*pop;
        r.pop = 1;
        this.ev('jump', pop, 'pop')
      }
      const vh = Math.hypot(r.vx, r.vz), c2 = Math.cos(r.h), s2 = Math.sin(r.h);
      const stunt = this.stunt;
      let la = this.st*T.air*(stunt ? this.J?.rot ? .1 : .7 : i.whip ? .4 : 1);
      // a quiet hand: without steering the flight bends a little towards the middle of the wall ahead
      if (Math.abs(this.st) < .3 || stunt) {
        const k = K.LEAP || NOLEAP, dx = r.x-k.x, dz = r.z-k.z, f = dx*Math.sin(k.h)-dz*Math.cos(k.h), l = dx*Math.cos(k.h)+dz*Math.sin(k.h), lv = r.vx*Math.cos(k.h)+r.vz*Math.sin(k.h);
        this.big = K.LEAP && f > 8 && f < 90 && Math.abs(l) < 9 && r.s > K.zone('edge').a && (!stunt || vh > 13);
        if (this.big) la += clamp(-l*.9-lv*1.5, -3, 3);
        else if (stunt) {
          if (Math.abs(o.t) < 9) {
            const p = K.at(o.s, 0), w = r.vx*p.rx+r.vz*p.rz;
            la += clamp(-o.t*T.home-w*T.homeV+K.curv(o.s)*vh*vh, -T.homeMax, T.homeMax)
          }
        }
        else if (o.y > -900 && Math.abs(o.t) < 4) {
          const p = K.at(o.s, 0), w = r.vx*p.rx+r.vz*p.rz;
          la += clamp(-o.t*.8-w*1.1+K.curv(o.s)*vh*vh*.5, -2.6, 2.6)
        }
      }
      r.vx += c2*la*dt;
      r.vz += s2*la*dt;
      const dv = T.drag*.45*Math.hypot(vh, r.vy);
      r.vx -= r.vx*dv*dt;
      r.vz -= r.vz*dv*dt;
      r.vy -= r.vy*dv*dt
      const vd = Math.atan2(r.vx, -r.vz);
      r.h += wrap(vd-r.h)*ease(3.2, dt)+(this.r.airT < .4 ? this.yaw*dt*.25*Math.exp(-r.airT*6) : 0);
      r.x += r.vx*dt;
      r.z += r.vz*dt;
      r.y += r.vy*dt;
      this.surf(r.x, r.z, r.y, o);
      if (o.y > -900 || Math.abs(o.t) < 12) {
        r.s = o.s;
        r.t = o.t
      }
      // nose: follows the flight path by itself, W/S (nose) trims it; whole flips when held
      const fp = Math.atan2(r.vy, vh), land = o.y > -900 ? Math.atan(K.slope(o.s)) : fp, near = o.y > -900 ? sm(5, .4, r.y-o.y) : 0;
      this.pt = mix(fp*.72+.04, land, near);
      this.pn = (this.pn || 0)+((stunt ? 0 : i.nose*.42)-(this.pn || 0))*ease(6, dt);
      r.pitch += wrap(this.pt+this.pn*(1-near)-r.pitch)*ease(5.5, dt)
      const tr = i.whip || i.nohand || i.superman || i.table || i.cancan || (!stunt && Math.abs(this.st) > .6 && r.airT > .25);
      if (tr && !(near > .75)) {
        const id = stunt ? trickOf(i) : i.superman ? 'superman' : i.nohand ? 'nohand' : i.table ? 'table' : i.cancan ? 'cancan' : 'whip';
        if (stunt && id != r.trickId && r.trick > .1) r.trick *= Math.exp(-14*dt); else r.trickId = id
      }
      r.trick += ((tr && near < .6 ? 1 : 0)-r.trick)*ease(tr ? 7 : 10, dt);
      if (r.trick > .9 && !this.trk) {
        this.trk = 1;
        this.ev('trick', 1, r.trickId)
      }
      this.lv = 0;
      r.lean += (this.st*.34-r.lean)*ease(4, dt);
      r.steer *= Math.exp(-6*dt);
      r.pedal *= Math.exp(-8*dt);
      r.brake = i.brake ? 1 : 0;
      r.skid *= Math.exp(-12*dt);
      r.rough *= Math.exp(-14*dt);
      r.v = Math.hypot(vh, r.vy)
      r.hgt = o.y > -900 ? r.y-o.y : 99;
      this.airS += 0;
      this.free(dt);
      this.sideAir(o, dt)
      // over the broken side: pushed clear of the masonry, falls on
      if (o.y > -900 && r.y <= o.y && !r.crash && r.airT < .12 && r.vy >= Math.hypot(r.vx, r.vz)*(this.grade || 0)-.2) {r.y = o.y+.002} else if (o.y > -900 && r.y <= o.y && !r.crash) {
        const d = o.y-r.y, sd = Math.sign(r.t) || 1, hw = K.half(r.s, sd);
        if (d > .75 && r.airT > .05 && !(r.vy > 0) && Math.abs(r.t) > hw-.4 && K.deckY(r.s-1.5) > -900) {
          const p = K.at(r.s, sd*(hw+.75)), n = (r.vx*p.rx+r.vz*p.rz)*sd;
          r.x = p.x;
          r.z = p.z;
          if (n < 1.5) {
            r.vx += p.rx*sd*(1.5-n);
            r.vz += p.rz*sd*(1.5-n)
          }
        }
        else if (d > .75 && r.airT > .05 && !(r.vy > 0)) {
          this.crash('edge', 1);
          const k = -.25;
          r.vx *= k;
          r.vz *= k
        } else this.touch(o)
      }
      const fl = Math.max(K.axisY(r.s)-26, K.LAKE-1);
      if (!r.crash && (r.y < K.terrain(r.x, r.z)+.2 || r.y < fl) && !(o.y > -900 && r.y > o.y-1)) this.crash('fall', 1)
    }
    // wheels and cranks turn
    if (!r.air || 1) {
      r.wf += r.v*dt/K.WR*(r.air ? .96 : 1);
      r.wr += r.v*dt/K.WR*(r.air ? (i.brake ? 0 : 1) : r.skid > .5 && r.brake > .6 ? .15 : 1);
      const cad = r.pedal > .05 && !r.air ? clamp(r.v/K.WR/2.6, 4.5, 11.5) : 0;
      if (cad) r.crank += cad*dt*sm(.05, .5, r.pedal);
      else {
        const q = Math.round((r.crank-PI/2)/PI)*PI+PI/2;
        r.crank += (q-r.crank)*ease(7, dt)
      }
    }
    if (!r.air)
      for (let k = 0;k < 2;k++) {
        const s = r.s+(k ? -WB : WB);
        const z = K.zoneAt(clamp(s, 0, K.LEN-.1));
        if (z.kind == 's') {
          const n = Math.floor(K.deckY(clamp(s, 0, K.LEN-.1))*50);
          if (n != this.lastStep[k]) {
            if (this.lastStep[k] != -1 && r.v > 1) this.ev('step', clamp(r.v/16, .15, 1), k);
            this.lastStep[k] = n
          }
        } else this.lastStep[k] = -1
      }
    this.obst(dt)
    if (r.s > this.maxS) {
      for (const w of K.TOWERS)
        if (this.maxS < w.s1 && r.s >= w.s1 && w.id != 'T1') this.ev(w.id == 'T6' ? 'finish' : 'tower', 1, w.id);
      this.maxS = r.s
    }
    if (!K.ROUTE.opt.spawns) if (this.run == 1 && !this.done && r.s >= K.FINISH && r.s < K.LEN && !r.air || this.run == 1 && !this.done && r.s >= K.FINISH+3) {this.done = 1}
    if (this.done && r.s > K.FINISH+18) {
      this.inp.brake = 1;
      this.inp.pedal = 0
    }
  }
  lift(why,p) {
    const r = this.r;
    this.popd = why == 'pop';
    this.load = why == 'pop' ? p : .25;
    r.air = 1;
    r.airT = 0;
    r.crouch *= .6;
    this.trk = 0;
    this.r.bars = this.r.tail = 0;
    this.J = null;
    this.pn = 0;
    this.stick = 0;
    this.jx = [r.x,r.y,r.z];
    this.ev('jump', p || .3, why)
  }
  // what a jump of the stunt modes consists of; stunts.js gives the points
  free(dt) {
    if (!this.stunt) return;
    const r = this.r, i = this.inp, T = this.T, J = this.J || (this.J = {grabs:{},rot:0,t:0,hoops:0}), o = this.o, vh = Math.hypot(r.vx, r.vz);
    J.t = r.airT;
    if (r.trick > .7 && !SPINS.includes(r.trickId)) J.grabs[r.trickId] = (J.grabs[r.trickId] || 0)+dt;
    // time left before the ground comes
    const w = r.vy-vh*(o.y > -900 ? K.slope(r.s) : -.2), hg = o.y > -900 ? Math.max(0, r.hgt) : 9;
    const tg = this.tg = (w+Math.sqrt(w*w+2*T.g*hg))/T.g, can = J.rot || (tg > .5 && r.airT > .06);
    // the swing is made while the wheels push off; later only arms and hips can add to it or take from it
    const acc = mix(T.twistA, T.kickA*(.7+.45*this.load), sm(.34, .14, r.airT)), open = () => mix(T.open, 1, r.tuck)
    const turn = (a,vel,key,V) => {
      if (key && can) {
        J.rot = 1;
        return vel+clamp(key*V*open()-vel, -acc*dt, acc*dt)
      }
      if (!J.rot && Math.abs(a) < .02) return vel*Math.exp(-9*dt);
      if (!T.help) return vel*Math.exp(-3.5*dt);
      // let go: he opens out, looks for the ground and brings the turn round for the moment the wheels meet it, as well as he can
      const to = Math.round((a+vel*Math.min(.3, tg))/TAU)*TAU, e = to-a, w = clamp(e/Math.max(.14, tg-.16), -T.snapV, T.snapV);
      return vel+clamp(w-vel, -1, 1)*Math.min(Math.abs(w-vel), 8)*ease(T.help, dt)
    };
    // a key held since long before the take-off means pedalling or steering, not a trick: it has to be pressed anew
    if (J.nk === undefined) {
      J.nk = this.nA < .35 || !(Math.abs(i.nose) > .4);
      J.sk = this.sA < .35 || !(Math.abs(i.steer) > .5);
      J.n0 = Math.sign(i.nose);
      J.s0 = Math.sign(i.steer)
    }
    if (Math.abs(i.nose) < .3 || Math.sign(i.nose) != J.n0) J.nk = true;
    if (Math.abs(i.steer) < .3 || Math.sign(i.steer) != J.s0) J.sk = true;
    this.wF = turn(r.flip, this.wF, J.nk && Math.abs(i.nose) > .4 ? Math.sign(i.nose) : 0, T.flipV);
    this.wS = turn(r.spin, this.wS, J.sk && Math.abs(i.steer) > .5 ? Math.sign(i.steer) : 0, T.spinV);
    const k0 = open();
    r.tuck += ((J.rot && tg > .24 && (J.nk && Math.abs(i.nose) > .4 || J.sk && Math.abs(i.steer) > .5) ? 1 : 0)-r.tuck)*ease(9, dt);
    // what swings keeps its swing: smaller means faster
    const k1 = open()/k0;
    this.wF *= k1;
    this.wS *= k1;
    r.flip += this.wF*dt;
    r.spin += this.wS*dt;
    // bars or frame go round the steering head while the keys are held; once begun, the round is finished
    for (const [id,n,V] of [['barspin','bars',11],['tailwhip','tail',8.4]]) {
      const on = r.trickId == id && r.trick > .45 && trickOf(i) == id && (i.whip && (i.nohand || i.cancan)), a = r[n], left = Math.ceil((a-.5)/TAU)*TAU-a;
      if (on || left > .01 && a > .5) r[n] += Math.min(V*dt, on ? 9 : left); else if (a) r[n] = a > .5 ? a : a*Math.exp(-9*dt)
    }
  }
  // on the ground in the stunt modes: boost and wheelie
  play(o,dt) {
    const r = this.r, i = this.inp;
    this.nA = Math.abs(i.nose) > .4 ? (this.nA || 0)+dt : 0;
    this.sA = Math.abs(i.steer) > .5 ? (this.sA || 0)+dt : 0;
    const on = i.boost && this.fuel > 0 && !r.crash;
    if (on) this.fuel = Math.max(0, this.fuel-this.T.drain*dt);
    if (on && r.boost < .05) this.ev('boost', 1);
    r.boost += ((on ? 1 : 0)-r.boost)*ease(on ? 9 : 5, dt);
    const w = i.wheel && r.v > 3.5 && this.legs > 0 && !i.jump;
    r.manual = w && !i.pedal ? 1 : 0;
    this.legs = clamp(this.legs+(w ? -dt : dt*.7), 0, 3.5);
    if (i.wheel && this.legs <= 0) i.wheel = 0;
    r.wheel += ((w ? 1 : 0)-r.wheel)*ease(w ? 7 : 9, dt);
    // what is left of a turn after touching down straightens out
    r.flip = wrap(r.flip)*Math.exp(-11*dt);
    r.spin = wrap(r.spin)*Math.exp(-11*dt);
    r.tuck *= Math.exp(-12*dt);
    r.bars = r.tail = 0;
    this.wF = this.wS = 0
  }
  // the wall under the wheels has been exchanged (endless.js): forget what belonged to the old one
  moved(s,from=s) {
    this.base += from-s;                        // metres behind us = base + s
    this.safe = this.sf = this.sPrev = this.maxS = s;
    this.broken.clear();
    this.L = {};
    this.lastStep = [-1,-1];
    if (this.jx) this.jx = [this.r.x,this.r.y,this.r.z]
  }
  touch(o) {
    const r = this.r, T = this.T,
      gr = (() => {
        const f = {}, b = {}, s = Math.sin(r.h), c = -Math.cos(r.h);
        this.surf(r.x+s*.4, r.z+c*.4, r.y+.5, f);
        this.surf(r.x-s*.4, r.z-c*.4, r.y+.5, b);
        if (f.y < o.y-1) f.y = -1e3;
        if (b.y < o.y-1) b.y = -1e3;
        return f.y > -900 && b.y > -900 ? (f.y-b.y)/.8 : f.y > -900 ? (f.y-o.y)/.4 : b.y > -900 ? (o.y-b.y)/.4 : K.slope(r.s)
      })(),
      th = Math.atan(gr), vh = Math.hypot(r.vx, r.vz), vt = vh*Math.cos(th)+r.vy*Math.sin(th),
      vn = vh*Math.sin(th)-r.vy*Math.cos(th), dp = Math.abs(wrap(r.pitch-th))
    const T0 = r.airT, d = this.jx ? Math.hypot(r.x-this.jx[0], r.z-this.jx[2]) : 0;
    r.y = o.y;
    r.air = 0;
    r.landV = Math.max(0, vn);
    r.landT = 0;
    r.hgt = 0;
    this.stick = .05
    if (vn > T.crashN+(this.big ? 3.5 : 0) || dp > 1.15) {
      this.crash('landing', 1);
      return
    }
    // a clean landing on a slope keeps the speed, a hard flat one eats it
    let grade = '';
    if (this.stunt && this.J) {
      const J = this.J, eb = Math.max(Math.abs(wrap(r.bars)), Math.abs(wrap(r.tail)));
      if (eb > .9) {
        this.crash('bars', 1);
        return
      }
      J.bars = Math.round(r.bars/TAU);
      J.tails = Math.round(r.tail/TAU);
      const ef = wrap(r.flip), es = wrap(r.spin), e = eb*.5+Math.max(Math.abs(ef), Math.abs(es));
      if (e > T.bad) {
        this.crash('landing', 1);
        return
      }
      J.flips = Math.round(r.flip/TAU);
      J.spins = Math.round(r.spin/TAU);
      J.d = d;
      J.off = e;
      grade = e > T.ok || r.trick > .55 ? 'sketchy' : e < T.fine && r.trick < .25 && vn < T.hardN ? 'perfect' : 'clean';
      J.grade = grade
    }
    r.v = Math.max(0, vt)*(1-(this.stunt ? .42 : .22)*sm(T.hardN, T.crashN, vn))*(this.stunt ? grade == 'sketchy' ? .82 : 1 : r.trick > .55 ? .9 : 1);
    this.uf -= vn*.55;
    this.ur -= vn*.62;
    r.trick *= .5;
    r.bump = Math.max(r.bump, sm(3, 12, vn));
    this.yaw = 0
    if (this.run == 1 && d > this.best && T0 > .35) this.best = d;
    this.ev('land', clamp(vn/12, 0.02, 1.3), this.stunt ? {d,t:T0,J:this.J} : {d,t:T0});
    this.J = null;
    this.jump = d
  }
  // parapets on the ground: scrape, bounce, or a crash when hit hard
  walls(o,dt) {
    const r = this.r, T = this.T;
    if (o.k == 'ramp' || o.k == 'bridge') {return}
    for (const w of K.TOWERS)
      if (r.s > w.s0 && r.s < w.s0+.7 && (this.sPrev ?? 0) <= w.s0) {
        const ex = Math.abs(r.t)+T.bar-w.half;
        if (ex > 0) {
          if (ex > .42 && r.v > 5.5) {
            this.crash('tower', 1);
            r.vx *= -.2;
            r.vz *= -.2;
            return
          }
          const p = K.at(r.s, Math.sign(r.t)*(w.half-T.bar-.02));
          r.x = p.x;
          r.z = p.z;
          r.v *= 1-.35*sm(0, .42, ex);
          r.bump = 1;
          this.ev('hit', .6, 'tower')
        }
      }
    this.sPrev = r.s;
    if (this.grace > 1.1) this.sPrev = r.s
    const sd = r.t < 0 ? -1 : 1, hw = K.half(r.s, sd), ph = K.parapet(r.s, sd);
    if (ph < .22) {return}
    const ex = Math.abs(r.t)+T.bar-hw;
    if (ex <= 0) return
    const p = K.at(r.s, sd*(hw-T.bar)), he = wrap(r.h-p.h), vn = r.v*Math.sin(he)*sd;
    r.x = p.x;
    r.z = p.z;
    r.t = sd*(hw-T.bar)
    if (vn > T.sideCrash && !this.done) {
      this.crash('wall', 1);
      r.vx *= .4;
      r.vz *= .4;
      return
    }
    if (vn > 0) {
      const n = -he*.28;
      r.h = p.h+n;
      this.yaw = -sd*Math.min(.5, vn*.22);
      r.v *= 1-clamp(vn*.035, 0, .22);
      if (vn > .5) {
        r.bump = Math.max(r.bump, clamp(vn/4, 0, 1));
        this.ev('hit', clamp(vn/5, .08, 1), 'wall')
      }
    }
    r.v -= Math.min(r.v, (2.2+.12*r.v)*dt)
  }
  sideAir(o,dt) {
    const r = this.r;
    if (o.t === 99 || !o.hw) return;
    const sd = r.t < 0 ? -1 : 1, ph = K.parapet(clamp(r.s, 0, K.LEN-.1), sd), ay = K.axisY(clamp(r.s, 0, K.LEN-.1));
    if (ph < .22 || r.y > ay+ph || r.y < ay-1.2) return;
    const ex = Math.abs(r.t)+T.bar-o.hw;
    if (ex <= 0 || ex > 1.2) return
    if (ph > 5 && ex > .5) {
      this.crash('tower', 1);
      r.vx *= -.2;
      r.vz *= -.2;
      return
    }
    const p = K.at(r.s, sd*(o.hw-T.bar)), n = (r.vx*p.rx+r.vz*p.rz)*sd;
    r.x = p.x;
    r.z = p.z;
    r.t = sd*(o.hw-T.bar);
    if (n > 0) {
      r.vx -= p.rx*n*sd*1.25;
      r.vz -= p.rz*n*sd*1.25;
      if (n > T.sideCrash) this.crash('wall', 1);
      else if (n > .6) {
        r.bump = clamp(n/4, 0, 1);
        this.ev('hit', clamp(n/5, .1, 1), 'wall')
      }
    }
  }
  obst() {
    const r = this.r;
    if (r.crash) return;
    for (let k = 0;k < this.obs.length;k++) {
      const q = this.obs[k];
      if (Math.abs(q.s-r.s) > 4 || this.broken.has(k)) continue;
      for (const e of[.62,0,-.62]) {
        const x = r.x+Math.sin(r.h)*e, z = r.z-Math.cos(r.h)*e, dx = x-q.x, dz = z-q.z, d = Math.hypot(dx, dz), m = q.r+.24;
        if (d >= m || r.y > q.y+q.h-.12) continue
        if (q.kind == 'baskets' || q.kind == 'pots') {
          this.broken.add(k);
          r.v *= .95;
          r.vx *= .95;
          r.vz *= .95;
          r.bump = .8;
          this.ev('smash', 1, k);
          break
        }
        const nx = dx/(d || 1), nz = dz/(d || 1), vn = -(r.vx*nx+r.vz*nz);
        if (q.kind == 'rubble' && r.y > q.y+q.h*.45) {
          r.vy = Math.max(r.vy, 1.6);
          continue
        }
        if (vn > 6.5 && e > .5) {
          this.crash(q.kind, 1);
          r.vx += nx*vn*1.3;
          r.vz += nz*vn*1.3;
          return
        }
        const c = m-d;
        r.x += nx*c;
        r.z += nz*c;
        if (vn > .3) {
          const p = wrap(Math.atan2(nx, -nz)-r.h);
          r.h += clamp(p, -1, 1)*.10;
          r.v *= .94;
          r.bump = 1;
          this.ev('hit', clamp(vn/7, .15, 1), q.kind)
        }
        break
      }
    }
  }
  // suspension: the body follows the smooth line, the wheels the true stones
  body(dt,F,R) {
    const r = this.r;
    const w = (z,u,q,k) => {
      const n = q.w > -900 ? clamp(q.w-q.y+(q.k == 's' ? .05 : 0), -.09, .12) : 0;
      return n
    };
    const nf = w(0, 0, F), nr = w(0, 0, R), K0 = 520, C = 26;
    this.hf = (this.hf || 0)+(nf-(this.hf || 0))*ease(60, dt);
    this.hr = (this.hr || 0)+(nr-(this.hr || 0))*ease(60, dt)
    this.uf += (-K0*this.zf-C*this.uf-r.crouch*22-r.brake*9*sm(1, 5, r.v))*dt;
    this.zf += this.uf*dt;
    this.ur += (-K0*this.zr-C*this.ur-r.crouch*26+r.brake*6*sm(1, 5, r.v))*dt;
    this.zr += this.ur*dt;
    this.zf = clamp(this.zf, -.13, .045);
    this.zr = clamp(this.zr, -.13, .045)
    r.sf = clamp(.25+(this.hf-this.zf)/.17, 0, 1);
    r.sr = clamp(.25+(this.hr-this.zr)/.165, 0, 1)
  }
}
// root pose of the bike: y of the ground line under both tyres (true stones), for drawing
export function drawPose(R,o={}) {
  const r = R.r;
  o.x = r.x;
  o.z = r.z;
  o.y = r.y;
  o.pitch = r.pitch;
  o.lean = r.lean;
  o.h = r.h;
  if (!r.air && !r.crash && R.F && R.R && R.F.w > -900 && R.R.w > -900) {
    const a = R.F.w, b = R.R.w;
    o.y = (a+b)/2;
    o.pitch = Math.atan((a-b)/(2*WB))
  }
  R.dy = (R.dy || 0);
  const k = r.air ? .12 : .55;
  R.py = R.py === undefined || Math.abs(R.py-r.pitch) > .8 ? o.pitch : R.py+(o.pitch-R.py)*k;
  o.pitch = R.py;
  return o
}
