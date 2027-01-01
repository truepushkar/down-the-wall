// DOWN THE WALL: puts the parts together. ?bot=1 autopilot, ?m=a,b only these modules, ?s=600 start there, ?q=high|medium|low
import * as T from 'three'
import {Pipe,V3,U,SUN,BOTH} from './core.js'
import {makeSky} from './sky.js'
import * as K from './track.js'
import {Ride,drawPose} from './ride.js'
import {pilot,stuntPilot} from './pilot.js'
import {ghost} from './ghost.js'
import {endless} from './endless.js'
import {Stunts} from './stunts.js'
import {layout,warm} from './course.js'
import {sharpen} from './tex.js'
const Q = new URLSearchParams(location.search), cl = (x,a,b) => Math.min(b, Math.max(a, x)), mix = (a,b,k) => a+(b-a)*k,
  ez = (r,dt) => 1-Math.exp(-r*dt), sm = (a,b,x) => {
    x = cl((x-a)/(b-a), 0, 1);
    return x*x*(3-2*x)
  },
  wrap = a => {
    a = (a+Math.PI)%(2*Math.PI);
    return a < 0 ? a+Math.PI : a-Math.PI
  }
// a file that does not arrive is asked for again, three times at most
{
  const f = self.fetch.bind(self);
  self.fetch = async(...a) => {
    for (let k = 0;;k++)
      try{return await f(...a)}catch(e){
        if (k > 2) throw e;
        await new Promise(q => setTimeout(q, 300<<k))
      }
  }
}
const mod = async n => {
  for (let k = 0;;k++)
    try{return await import(k ? `./${n}.js?r=${k}` : `./${n}.js`)}catch(e){
      if (k > 2 || !/fetch|load|import/i.test(e.message)) throw e;
      await new Promise(q => setTimeout(q, 300<<k))
    }
}
const festival = n => BOTH ? (n-1)%4 >= 2 : Q.get('world') == 'diwali'
let night = festival(1)
const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches
const TEST = Q.has('man') || Q.has('bot')
// ------------------------------------------------------------------ interface (a silent stand-in when it is absent)
const none = () => {},
  stub = () => ({settings:{},on:{},load:none,ready:none,show:none,hud:none,jump:none,hint:none,did:none,stub:1,charge:none,finish:none,score:none,trick:none,toast:none,setGame:none,error:console.error})
let ui = stub(), snd = null;
if (!Q.has('noui') && document.querySelector('#ui'))
  try{ui = (await import('./ui.js')).makeUI()}catch(e){console.warn('ui', e.message)}
const REAL = !ui.stub;
if (TEST) ui.autoPause = false
const SET = ui.settings, opt = (k,d) => SET[k] === undefined ? d : SET[k]
// ------------------------------------------------------------------ renderer
const cv = document.querySelector('#gl') || document.querySelector('canvas')
let R;
try{
  R = new T.WebGLRenderer({canvas:cv,antialias:false,depth:false,stencil:false,powerPreference:'high-performance',preserveDrawingBuffer:TEST})
}catch(e){
  ui.error('This browser cannot draw the scene. Please open the page in an up to date Chrome, Edge or Firefox on a computer.');
  throw e
}
R.debug.checkShaderErrors = TEST;
R.toneMapping = T.NoToneMapping;
R.outputColorSpace = T.LinearSRGBColorSpace;
R.autoClear = false;
R.info.autoReset = false;
R.setPixelRatio(1)
// Pipe.render works out the places once per picture, not once per shadow map
const nightSky = night || BOTH ? (await import("./night.js")).sky : ""
const S = new T.Scene, C = new T.PerspectiveCamera(66,16/9,.08,3e4), P = new Pipe(R,S,C,makeSky,nightSky), mods = {};
if (night) P.fin.uniforms.uG.value.set(.13, 1.27, 1.2, 1.06)
S.matrixAutoUpdate = false;
S.matrixWorldAutoUpdate = false
const ride = new Ride({event}), r = ride.r, st = {cam:C.position,s:K.START,rider:V3(0, -999, 0),mode:'menu',q:'high',r,ride}
// ------------------------------------------------------------------ size and quality
let scale = 1, W = 0, Hh = 0, vs = 1000/60
const LEVEL = {high:{s:1,v:34,c:80},medium:{s:.75,v:25,c:70},low:{s:.58,v:16,c:48},tiny:{s:.5,v:10,c:32}}, QI = ['high','medium','low','tiny']   // v: steps through the mist, c: through the clouds
// steps of the automatic quality: [share of the full sharpness that is drawn, amount of detail, size of the finished picture, cost for the graphics card]. The picture is always rebuilt to its finished size
// det: least index in QI, raised when the processor is the slow part
const STEPS = [
  [1,'high',1,1],
  [.9,'high',1,.93],
  [.82,'high',1,.87],
  [.75,'high',1,.82],
  [.68,'high',1,.77],
  [.62,'high',1,.72],
  [.66,'medium',1,.63],
  [.58,'medium',1,.57],
  [.58,'low',1,.46],
  [.5,'low',1,.41],
  [.6,'tiny',.75,.24],
  [.56,'tiny',.667,.19]
];
let lv = -1, top = 0, det = 0, osc = 1
const first = () => {
  const k = Math.sqrt(1920*1200/(W*Hh));
  return Math.max(0, STEPS.findIndex(a => a[0] <= k+.03))
}
function quality() {
  const g = Q.get('q') || opt('graphics', 'auto');
  st.auto = g == 'auto';
  if (st.auto) {
    if (lv < 0) {
      osc = 1;
      size(1);
      lv = first()
    }
    [scale,st.q,osc] = STEPS[lv];
    if (det > QI.indexOf(st.q)) st.q = QI[det]
  } else {
    st.q = LEVEL[g] ? g : 'high';
    scale = LEVEL[st.q].s;
    osc = st.q == 'tiny' ? .75 : 1;
    lv = -1
  }
  scale = cl(scale*cl(+opt('scale', 1) || 1, .4, 1), .4, 1);
  if (Q.has('rs')) scale = +Q.get('rs');
  P.vol.uniforms.uVN.value = LEVEL[st.q].v;
  P.sky.uni.uCW.value = LEVEL[st.q].c;
  P.lite = QI.indexOf(st.q);
  P.shadowSize(P.lite > 1 ? 1024 : 2048);
  U.uPN.value = P.lite > 2 ? 5 : 10;
  size();
  if (shm > 0) sharp()
}
function size(only) {
  const px = Math.min(devicePixelRatio || 1, 1.5)*osc, w = innerWidth*px, h = innerHeight*px, k = Math.min(1, Math.sqrt(2560*1440/(w*h)));
  W = Math.max(320, Math.round(w*k/2)*2);
  Hh = Math.max(180, Math.round(h*k/2)*2);
  const c = R.domElement;
  if (c.width != W || c.height != Hh) R.setSize(W, Hh, false);
  if (only === 1) return;
  C.aspect = innerWidth/innerHeight;
  P.size(Math.round(W*scale/2)*2, Math.round(Hh*scale/2)*2, W, Hh);
  still = 0
}
cv.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  ui.error('The graphics card was reset. Load the page again to ride on.')
})
let still = 0;
addEventListener('resize', () => {
  clearTimeout(size.t);
  size.t = setTimeout(() => {
    lv = -1;
    top = 0;
    quality();
    if (gms) pick(gms)
  }, 120)
})
// ------------------------------------------------------------------ input: keyboard, mouse, gamepad
const key = {},
  look = {
    yaw:0,pitch:0,ty:0,tp:0,py:0,pp:0,gx:0,gy:0,idle:9,back:0,raw:0,
    zero() {this.yaw = this.pitch = this.ty = this.tp = this.py = this.pp = this.gx = this.gy = this.back = 0}
  },
  A = (...k) => k.some(x => key[x]) ? 1 : 0
const GAMEK = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','KeyE','KeyQ','KeyR','KeyF','KeyC'])
addEventListener('keydown', e => {
  if (st.mode == 'play') {
    if (GAMEK.has(e.code)) e.preventDefault();
    if (e.code == 'Escape' && !e.repeat && !REAL) {
      e.preventDefault();
      pause();
      return
    }
    if (e.code == 'KeyR' && !e.repeat && !ride.done) {
      ride.respawn(1);
      snap = 1
    }
  }
  if (!e.repeat) key[e.code] = 1
})
addEventListener('keyup', e => {key[e.code] = 0});
addEventListener('blur', () => {
  for (const k in key) key[k] = 0;
  if (st.mode == 'play' && !TEST && !REAL) pause()
})
// the hand itself: no acceleration, no cut-off flicks, nothing that catches up later
addEventListener('mousemove', e => {
  if (st.mode != 'play' || (!document.pointerLockElement && !TEST)) return;
  const k = (look.raw ? .0021 : .0019)*(+opt('sens', 1) || 1), m = look.raw ? 4000 : 600, x = e.movementX, y = e.movementY;
  if (x || y) {
    look.ty = cl(look.ty+cl(x, -m, m)*k, -3.0, 3.0);
    look.tp = cl(look.tp-cl(y, -m, m)*k*(opt('invertY', false) ? -1 : 1), -.62, .62);
    look.idle = look.back = 0
  }
})
if (!REAL)
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && st.mode == 'play' && !TEST && performance.now()-lockAt > 400) pause()
  })
cv.addEventListener('click', () => {
  if (st.mode == 'play' && !document.pointerLockElement) lock()
});
addEventListener('pointerdown', () => {
  if (st.mode == 'play' && !document.pointerLockElement) lock()
})
let lockAt = 0, lockN = 0, canRaw = 1, again = 0
// raw counts of the mouse (without the acceleration of the system) where the browser can give them, otherwise the plain lock. Chrome refuses any lock for about a second after Esc: then once more later
// paused while the browser was still thinking: give the mouse back
const take = () => {
  const n = ++lockN, raw = canRaw;
  let p;
  const no = e => {
    if (st.mode != 'play') return;
    if (raw && e?.name == 'NotSupportedError') {
      canRaw = 0;
      take()
    } else if (n == lockN) relock()
  };
  try{p = raw ? cv.requestPointerLock({unadjustedMovement:true}) : cv.requestPointerLock()}catch(e){return no(e)}
  if (p?.then)
    p.then(() => {
      look.raw = raw;
      if (st.mode != 'play') document.exitPointerLock?.()
    }, no)
  else look.raw = 0
}
const lock = () => {
    if (TEST || navigator.webdriver) return;
    lockAt = performance.now();
    again = 0;
    take()
  },
  relock = () => {
    clearTimeout(relock.t);
    if (again) return;
    relock.t = setTimeout(() => {
      if (st.mode == 'play' && !document.pointerLockElement && !document.hidden && !navigator.webdriver && !again) {
        again = 1;
        take()
      }
    }, 1450)
  }
let gpPrev = []
function input(dt) {
  const i = ride.inp;
  let gx = 0, gb = 0, gp = 0, gj = 0, gn = 0, gw = 0, gh = 0, gs = 0, gt = 0, gc = 0;
  const g = navigator.getGamepads ? [...navigator.getGamepads()].find(x => x && x.mapping == 'standard') : null
  if (g) {
    const d = (v,z=.14) => Math.abs(v) < z ? 0 : (v-Math.sign(v)*z)/(1-z);
    gx = d(g.axes[0]);
    gn = -d(g.axes[1], .3);
    gp = g.buttons[7].value > .1;
    gb = g.buttons[6].value > .1;
    gj = g.buttons[0].pressed;
    gh = g.buttons[2].pressed;
    gs = g.buttons[1].pressed;
    if (ride.stunt) {
      gt = g.buttons[4].pressed;
      gw = g.buttons[5].pressed;
      gc = g.buttons[13]?.pressed
    }
    const lx = d(g.axes[2]), ly = d(g.axes[3]);
    look.gx += (lx-look.gx)*ez(16, dt);
    look.gy += (ly-look.gy)*ez(16, dt);
    if (Math.abs(look.gx)+Math.abs(look.gy) > .004) {
      look.ty = cl(look.ty+look.gx*2.4*dt, -3, 3);
      look.tp = cl(look.tp-look.gy*1.6*dt, -.62, .62);
      look.idle = look.back = 0
    }
    if (g.buttons[9].pressed && !gpPrev[9] && st.mode == 'play' && !REAL) pause();
    if (g.buttons[3].pressed && !gpPrev[3] && st.mode == 'play' && !ride.done) {
      ride.respawn(1);
      snap = 1
    }
    gpPrev = g.buttons.map(b => b.pressed)
  }
  i.steer = cl(A('KeyD', 'ArrowRight')-A('KeyA', 'ArrowLeft')+gx, -1, 1);
  const up = A('KeyW', 'ArrowUp') || gp, dn = A('KeyS', 'ArrowDown') || gb;
  i.pedal = up ? 1 : 0;
  i.brake = dn ? 1 : 0;
  i.jump = A('Space') || gj ? 1 : 0;
  i.nose = r.air || ride.stunt ? cl((A('KeyS', 'ArrowDown')-A('KeyW', 'ArrowUp'))+(-gn), -1, 1) : 0;
  i.nohand = A('ShiftLeft', 'ShiftRight') || gh ? 1 : 0;
  i.superman = A('KeyE') || gs ? 1 : 0;
  i.whip = A('KeyQ') || gw ? 1 : 0;
  i.table = ride.stunt && (A('KeyF') || gt) ? 1 : 0;
  i.cancan = ride.stunt && (A('KeyC') || gc) ? 1 : 0;
  i.boost = i.nohand;
  i.wheel = i.whip
}
// ------------------------------------------------------------------ events of the ride
let snap = 1
function event(n,f,d) {
  if (game != 'time') stunts.event(n, f, d);
  mods.props?.event?.(n, f, d, r);
  snd?.event?.(n, f, d);
  mods.life?.event?.(n, f, d, r);
  mods.wall?.event?.(n, f, d, r);
  mods.towers?.event?.(n, f, d, r);
  mods.loose?.event?.(n, f, d, r);
  if (n == 'jump' && d == 'pop') {
    ui.did('jump');
    if (ride.plank) ui.did('ramp')
  }
  if (n == 'trick' && d == 'whip') ui.did('whip');
  if (n == 'land' && ride.big && d.d > 50) ui.did('leap');
  if (n == 'start') mods.crash?.stop?.();
  if (n == 'land' && d.t > .75 && d.d > 9 && game == 'time') {
    _a.set(r.x, r.y+2.4, r.z).project(C);
    ui.jump(d.d, _a.z < 1 ? {x:(_a.x*.5+.5)*innerWidth,y:(.5-_a.y*.5)*innerHeight-innerHeight*.06} : {})
  }
  if (n == 'crash') {
    fade = 0;
    mods.crash?.start?.(r, f, d)
  }
  if (n == 'respawn') {
    mods.crash?.stop?.();
    look.zero();
    snap = 1;
    veil = 1
  }
  if (n == 'land') kick += cl(f, 0, 1)*1.1;
  if (n == 'hit') kick += f*.5;
  if (n == 'finish') finish()
}
let kick = 0, kv = 0, veil = 0, fade = 0, endT = 0
function finish() {
  if (ride.run && !endT) endT = .001
}
// counted in game time, so a pause waits and a restart forgets it
function ended() {
  mode('end');
  document.exitPointerLock?.();
  const result = game == 'time' ? ui.finish({time:ride.time,jump:ride.best,falls:ride.falls})
    : ui.finish({game,time:ride.time,jump:ride.best,falls:ride.falls,distance:Math.floor(stunts.distance),score:stunts.score,combo:stunts.best,laps:stunts.laps,goals:[...stunts.done]})
  if (result?.record) replay?.save(game == 'time' ? ride.time : game == 'stunt' ? stunts.score : Math.floor(stunts.distance))
  else replay?.stop()
}
// ------------------------------------------------------------------ modes
function mode(m) {
  st.mode = r.mode = m;
  still = 0;
  document.documentElement.dataset.mode = m;
  if (m == 'play') snd?.resume?.(); else if (m == 'pause') snd?.pause?.()
}
// Game modes
let replay, way = null, game = 'time', course = null, generation = 0, over = 0
const stunts = new Stunts(ride,{emit:say})
const ready = c => {
  course = c;
  ride.course(c);
  mods.props?.prepare(c).then(() => {if (course == c) P.fresh = true});
  mods.props?.show(c);
  mods.crash?.world?.setCourse?.(ride.ramps, ride.obs)
}
function setGame(g) {
  game = g;
  over = 0;
  course = g == 'time' ? null : g == 'endless' ? way.now.course : layout(1,1,ui.pro?'pro':'stunt');
  ride.setMode(g,course,g=='stunt' && ui.pro);
  if (g != 'endless') {
    if (course) ready(course);
    else {
      mods.props?.show(null);
      mods.crash?.world?.setCourse?.(ride.ramps,ride.obs)
    }
  }
  stunts.done = new Set(ui.goals || []);
  stunts.start(g);
  ui.setGame?.(g)
}
// what the points have to tell: words for the page, a sound, a light on the course
function say(n,d) {
  snd?.event?.('s_'+n, 1, d);
  if (n == 'trick') {
    ui.trick(d);
    if (d.n) {
      const N = d.name;
      if (/Back|Front/.test(N)) ui.did('flip');
      if (/\d60|720|1080/.test(N)) ui.did('spin');
      if (/Whip|No-hander|Superman|Tabletop|Can-can/.test(N)) ui.did('grab')
    }
  }
  if (n == 'bank') ui.toast('+'+d.pts.toLocaleString('en'), '', 'bank');
  if (n == 'lost') ui.toast('Combo lost', '', 'lost');
  if (n == 'hoop' || n == 'pickup') mods.props?.take(d);
  if (n == 'pickup') ui.toast(d.kind == 'life' ? '+1 life' : 'Boost', '', 'pick');
  if (n == 'goal') ui.toast(d.text, 'Goal done', 'goal');
  if (n == 'over') {
    over = 1;
    ui.toast('Out of lives', '', 'lap');
    if (!endT) endT = .001
  }
}
async function play(g='time') {
  if (typeof g != 'string') g = 'time';
  if (BOTH) g = 'endless';
  const id = ++generation;
  if (g == 'endless') {
    mods.crash?.stop?.();
    replay?.stop();
    mode('loading');
    const status = document.createElement('div');
    status.id = 'building';
    status.setAttribute('role','status');
    status.textContent = 'Building route #'+(ui.seed || 1)+'…';
    document.body.append(status);
    try {
      if (!await way.start({seed:ui.seed || +Q.get('seed') || 1}) || id != generation) return false
    } catch(e) {
      if (id == generation) {menu(); ui.error('Could not build the wall. '+e.message)}
      return false
    } finally {status.remove()}
  } else way?.stop();
  setGame(g);
  replay?.start(g == 'time' ? g : g == 'stunt' ? g+'.'+Number(ui.pro) : g+'.'+ui.seed,
    g == 'time' ? ui.records?.time : g == 'stunt' ? ui.own?.stunt.score : ui.own?.endless.distance);
  try{snd?.start?.()}catch(e){
    snd = null;
    console.warn('sound', e.message)
  }
  last = 0;
  ride.start();
  endT = 0;
  hintId = null;
  kick = 0;
  look.zero();
  snap = 1;
  mode('play');
  lock()
}
function pause() {
  if (st.mode != 'play') return;
  mode('pause');
  if (!REAL) {
    ui.show('pause');
    document.exitPointerLock?.()
  }
}
function resume() {
  for (const k in key) key[k] = 0;
  mode('play');
  lock();
  last = 0
}
function menu() {
  replay?.stop();
  generation++;
  way?.stop();
  mode('menu');
  mods.crash?.stop?.();
  endT = 0;
  setGame('time');
  ride.reset(K.START, 0);
  ride.run = 0;
  snap = 1;
  snd?.resume?.()
}
Object.assign(ui.on, {
  play:() => play('time'),stunt:() => play('stunt'),endless:() => play('endless'),resume,restart:() => play(game),menu,pause,medal:k => snd?.ui?.(k),
  clearGhosts:()=>replay?.clear(),
  setting:(k,v) => {
    if (k == 'volume') snd?.volume?.(+v);
    else if (k == 'graphics' || k == 'scale') {
      if (k == 'graphics') {
        lv = -1;
        top = det = 0
      }
      quality()
    }
    still = 0
  }
})
// ------------------------------------------------------------------ camera: yours. The mouse turns it round the rider; after a pause it drifts back behind him
const cam = {p:V3(),q:V3(),h:0,g:0,y:0,d:4.6,f:66,roll:0,sh:0}, _a = V3(), _b = V3(), LO = {}
function camera(dt) {
  if (st.mode == 'menu') {
    menuCam();
    return
  }
  const vel = r.crash ? cam.h : r.air ? Math.atan2(r.vx, -r.vz) : r.h, on = r.crash ? 0 : 1;
  look.idle += dt
  // the view stays exactly where the hand put it. Only after a long look aside, with the mouse left alone, it swings back behind the rider; any touch stops that
  if (ride.done) look.back = 0;
  else if (!look.back && look.idle > 2.4 && r.v > 3 && on && (Math.abs(look.ty) > .45 || Math.abs(look.tp) > .34)) look.back = .001;
  if (look.back) {
    look.back += dt;
    const k = ez(1.7*sm(0, 1, look.back), dt);
    look.ty -= look.ty*k;
    look.tp -= look.tp*k;
    if (Math.abs(look.ty)+Math.abs(look.tp) < .006) look.back = 0
  }
  // 1:1. Half of a movement in this picture, half in the next (4-8 ms), so a mouse that reports seldom does not stutter; then it is complete, there is no tail
  const wy = look.yaw;
  look.yaw = (look.ty+look.py)*.5;
  look.pitch = (look.tp+look.pp)*.5;
  look.py = look.ty;
  look.pp = look.tp;
  const turn = Math.abs(look.yaw-wy)/dt
  const sl = r.air ? Math.atan2(r.vy, Math.max(6, Math.hypot(r.vx, r.vz))) : Math.atan(K.slope(cl(r.s, 0, K.LEN-1)));
  if (snap) {
    cam.h = r.h;
    cam.g = sl;
    cam.y = r.y;
    cam.d = 4.4;
    cam.f = 66;
    cam.ox = 0
  }
  cam.h += wrap(vel-cam.h)*ez(on ? 4.6 : .6, dt);
  cam.g += (cl(sl, -.75, .3)-cam.g)*ez(on ? 2.4 : .5, dt);
  cam.y += (r.y-cam.y)*ez(r.air ? 26 : 20, dt)
  const sp = sm(4, 26, r.v);
  cam.d += (4.15+1.15*sp+(r.air ? game != 'time' && !CALM ? .9+.7*sm(.4, 1.2, r.airT) : .5 : 0)-cam.d)*ez(2.2, dt);
  const fv = (+opt('fov', 72) || 72);
  cam.f += (fv-6+13*sp+(CALM ? 0 : r.boost*7)-cam.f)*ez(2.6, dt)
  // Diwali: past the last gate the view swings round the rider to the lit gate and the finale
  const orb = night && endT && ride.done && !CALM ? sm(0, 2.7, endT) : 0
  const yaw = cam.h+look.yaw+orb*2.75, pit = cl(-.235+cam.g*.50*Math.cos(look.yaw)+look.pitch+orb*.27, -1.25, .62), cp = Math.cos(pit),
    fx = Math.sin(yaw)*cp, fy = Math.sin(pit), fz = -Math.cos(yaw)*cp
  // aim over the rider's shoulder; the frame leaves room for the view
  const tx = r.x, ty = cam.y+1.38, tz = r.z;
  let d = cam.d+orb*2.2, x = tx-fx*d, y = ty-fy*d+.12, z = tz-fz*d
  // stay out of floor, parapets, towers: every limit fades in over some metres and the push is eased, so the eye never jumps
  const ix = x, iy = y, iz = z, up = r.y > K.axisY(cl(r.s, 0, K.LEN-.2))-3   // up: the rider is on the wall, not beside it far below. Measured where he is: on steep stairs the wall behind him is metres higher
  for (let n = 0;n < 2;n++) {
    const L = K.locate(x, z, r.s, LO);
    if (L && Math.abs(L.t) < 9 && L.s > 0 && L.s < K.LEN-.2) {
      const s = L.s, ay = K.axisY(s), sd = L.t < 0 ? -1 : 1, hw = K.half(s, sd);
      let k = 0;
      for (const w of K.TOWERS) k = Math.max(k, sm(w.s0-9, w.s0-1.6, s)*(1-sm(w.s1+1, w.s1+8, s)))
      let at = Math.abs(L.t);
      if (k > 0 && r.y < ay+6) {
        const m = mix(5.6, 1.05, k);
        if (at > m) {
          const p = K.at(s, sd*m);
          x = p.x;
          z = p.z;
          at = m
        }
        y = mix(y, Math.min(y, ay+Math.min(3.15, 2+Math.sqrt(2.25-Math.min(at, 1.4)**2))), k)
      }
      if (up) {
        const m = mix(.62, 2.3, sm(hw-1.6, hw+.1, at)*(1-k));
        y = mix(Math.max(y, ay+m), y, r.air ? sm(hw+.3, hw+1.8, at) : 0)
      }
    }
    const gy = K.terrain(x, z);
    if (gy > -900 && !(L && Math.abs(L.t) < 4 && up)) y = Math.max(y, gy+.7)
  }
  for (const o of K.OBST)
    if (o.kind == 'tree') {
      const a = x-o.x, b = z-o.z, e = Math.hypot(a, b) || 1, m = o.r+.75;
      if (e < m) {
        x += a/e*(m-e);
        z += b/e*(m-e)
      }
    }
  {
    const e = snap ? 1 : ez(16+22*turn, dt);
    cam.px = mix(cam.px || 0, x-ix, e);
    cam.py = mix(cam.py || 0, y-iy, e);
    cam.pz = mix(cam.pz || 0, z-iz, e);
    x = ix+cam.px;
    y = iy+cam.py;
    z = iz+cam.pz
  }
  // and never through the paving, however fast the look
  if (up) {
    const L = K.locate(x, z, r.s, LO);
    if (L && L.s > 0 && L.s < K.LEN-.2) {
      const at = Math.abs(L.t), hw = K.half(L.s, L.t < 0 ? -1 : 1);
      if (at < hw+.2) y = mix(Math.max(y, K.axisY(L.s)+.34), y, sm(hw-.2, hw+.2, at))
    }
  }
  // damped spring for bumps and landings, small by design
  kv += (-210*cam.sh-21*kv)*dt;
  if (kick) {
    kv -= kick;
    kick = 0
  }
  cam.sh += kv*dt;
  const sk = opt('shake', true) ? 1 : 0;
  y += cam.sh*.55*sk
  const t = U.uT.value, rb = sk*r.rough*sm(4, 18, r.v)*.0045*(r.air ? 0 : 1);
  C.position.set(x, y, z);
  _b.set(tx+(x-tx)*0, ty+.05, tz);
  _a.set(tx+fx*8+Math.sin(t*61)*rb, ty+fy*8+Math.sin(t*73+1)*rb*1.4, tz+fz*8);
  C.up.set(0, 1, 0);
  C.lookAt(_a);
  cam.roll += (-r.lean*.10*Math.cos(look.yaw)-cam.roll)*ez(5, dt);
  C.rotateZ(cam.roll);
  if (Math.abs(C.fov-cam.f) > .01) {
    C.fov = cam.f;
    C.updateProjectionMatrix()
  }
  r.look = look.yaw;
  if (snap) {
    P.fresh = true;
    snap = 0
  }
}
// menu: a calm hand-held view past the rider down the wall, the same view as the picture behind the loading line (assets/ui/menu.webp)
export const MENU = {s:21.6,t:-.9,y:1.9,yaw:-3,pitch:-8,fov:52}
function menuCam() {
  const a = U.uT.value-8, w = 1-Math.exp(-a*.4), o = K.at(MENU.s, MENU.t+.16*Math.sin(a*.21)*w), d = Math.PI/180;
  let up = 0, turn = 0, tilt = 0
  // Diwali: a slow crane shot out of the gate, past the rider and up over the wall, and back again. It begins at the picture of the loading screen
  if (night && !CALM && a > 4) {
    const u = .5-.5*Math.cos((a-4)*Math.PI/26), f = sm(0, .75, u);
    K.at(MENU.s+9.5*f, MENU.t-1.05*sm(0, .3, u)+1.4*sm(.55, 1, u), o);
    up = K.axisY(MENU.s+9.5*f)-K.axisY(MENU.s)+6.2*sm(.3, 1, u);
    turn = -4*u;
    tilt = -1.5*u
  }
  C.position.set(o.x, K.axisY(MENU.s)+MENU.y+up+.05*Math.sin(a*.33)*w, o.z);
  C.rotation.set((MENU.pitch+tilt)*d+.006*Math.sin(a*.27)*w, -(o.h+(MENU.yaw+turn)*d+.014*Math.sin(a*.17)*w), 0, 'YXZ');
  const f = C.aspect < 1.5 ? MENU.fov*1.5/C.aspect : MENU.fov;
  if (Math.abs(C.fov-f) > .01) {
    C.fov = f;
    C.updateProjectionMatrix()
  }
  if (snap) {
    P.fresh = true;
    snap = 0
  }
}
// ------------------------------------------------------------------ rider placement
const D = {}, qa = new T.Quaternion, qb = new T.Quaternion, AX = V3(1, 0, 0), AY = V3(0, 1, 0), AZ = V3(0, 0, 1), PIV = .55
function place(dt) {
  const o = mods.rider?.root;
  st.rider.set(r.x, r.y, r.z);
  if (!o) return;
  drawPose(ride, D);
  const turn = r.flip || r.spin || r.wheel, whe = r.wheel*(.50+.035*Math.sin(U.uT.value*5.3));
  qa.setFromAxisAngle(AY, -D.h-r.spin);
  qb.setFromAxisAngle(AX, D.pitch+r.flip+whe);
  qa.multiply(qb);
  qb.setFromAxisAngle(AZ, -D.lean);
  if (!r.crash || !mods.crash) {
    o.quaternion.copy(qa).multiply(qb);
    o.position.set(D.x, D.y, D.z);
    // wheelie and the rest of a turn after landing: about the wheel that stands on the ground
    if (!r.air && turn) o.position.y += .62*Math.abs(Math.sin(r.flip+whe));
    if (r.air) {
      // flips and spins turn about the middle of man and bike, not about the wheels
      const k = PIV+(.98-PIV)*sm(0, .9, Math.max(Math.abs(r.flip), Math.abs(r.spin)));
      _a.set(0, k, 0).applyQuaternion(o.quaternion);
      o.position.y += k-_a.y;
      o.position.x -= _a.x*.9;
      o.position.z -= _a.z*.9
    }
    mods.rider.pose(r, dt)
  }
  o.updateMatrixWorld(true)
}
// ------------------------------------------------------------------ frame
let last = 0
function sim(dt) {
  if (st.mode == 'play') {
    if (Q.has('bot') && game != 'time') stuntPilot(ride, dt, {skill:+(Q.get('skill') ?? 2)});
    else if (Q.has('bot'))
      pilot(ride, dt, {leap:Q.get('leap') !== '0',tricks:Q.has('tricks')});
    else input(dt);
    if (ride.done) ride.inp.jump = 0;
    if (ride.done && ride.r.s > K.FINISH+14) ride.inp.brake = 1;
    if (over) Object.assign(ride.inp, {pedal:0,brake:1,jump:0,boost:0,wheel:0});
    ride.update(dt);
    if (game != 'time') stunts.update(dt, course?.items);
    if (endT) {
      endT += dt;
      look.ty += dt*.16;
      if (endT > (TEST && !Q.has('fin') ? 0 : 2.6)) ended()
    }
  } else if (st.mode == 'end') {
    Object.assign(ride.inp, {pedal:0,steer:0,jump:0,brake:1});
    ride.update(dt);
    look.ty += dt*.10
  }
  way?.frame();
  st.s = r.s;
  st.mode = r.mode;
  U.uRd.value.set(r.x, r.y, r.z, st.mode == 'menu' ? .2 : cl(.35+r.v*.05, 0, 1.4));
  place(dt);
  if (st.mode == 'play' && !endT) replay?.update(dt,mods.rider?.root,r,way?.on ? way.n : 0,game == 'endless' ? ui.own?.endless.distance-stunts.offset+K.START : 0);
  camera(dt);
  for (const k in mods) mods[k].update?.(U.uT.value, dt, st);
  snd?.update?.(dt, st)
  let ex = 1, tw = 0;
  for (const w of K.TOWERS)
    if (st.s > w.s0 && st.s < w.s1) tw = Math.min(sm(w.s0-1, w.s0+4, st.s), 1-sm(w.s1-6, w.s1, st.s));
  ex = 1+(night ? 0 : .55)*tw;
  expo += (ex-expo)*ez(3.2, dt);
  veil *= Math.exp(-5*dt);
  const dark = r.crash ? 1-sm(.95, 1.22, r.crashT) : 1;
  P.exp = BASE*expo;
  P.fin.uniforms.uFade.value = Math.min(dark, 1-veil*.9)
  if (st.mode == 'play') {
    ui.hud({t:ride.time,v:r.v,p:(st.s-K.START)/(K.FINISH-K.START)});
    ui.charge(ride.ch);
    if (game != 'time') ui.score({score:stunts.score,sum:stunts.sum,mult:stunts.mult,names:stunts.names,wait:r.air || r.wheel > .7 ? 1 : stunts.wait/2.4,fuel:ride.fuel,lives:stunts.lives,distance:stunts.distance});
    hints(dt)
  }
}
let expo = 1;
const BASE = 1
function hints() {
  if (Q.has('bot') && !Q.has('hints')) return;
  const n = x => K.zone(x);
  let h = null
  if (r.s < K.START+16 && r.v < 5 && !stunts.laps) h = 'pedal';
  else if (game != 'time') {
    if (r.v > 6) ui.did('pedal');
    if (r.boost > .8) ui.did('boost');
    if (r.wheel > .9) ui.did('wheel');
    // one thing at a time: the jump before a ramp, the next trick in the air or right before it, boost and wheelie on open wall
    const q = (course?.marks || course?.ramps)?.find(q => q.s+q.l > r.s && q.s < r.s+45), L = ['flip','spin','grab'].find(k => !ui.knows?.(k));
    if (r.air) h = ride.tg > .5 || r.airT < .8 ? L : null;
    else if (q) h = !ui.knows?.('ramp') ? 'ramp' : L;
    else if (ride.fuel > .5 && !ui.knows?.('boost')) h = 'boost';
    else if (stunts.sum && !ui.knows?.('wheel')) h = 'wheel'
  }
  else {
    if (r.v > 6) ui.did('pedal');
    if (Math.abs(r.lean) > .12) {
      ui.leant = (ui.leant || 0)+1;
      if (ui.leant > 50) ui.did('lean')
    }
    if (r.brake > .4 && r.v > 4) ui.did('brake')
    const g = K.GAPS.find(g => r.s > g.a-62 && r.s < g.a);
    if (g) h = 'jump';
    else if (r.s < K.START+75) h = 'lean'; else if (r.s > n('sweep1').a-46 && r.s < n('sweep1').a+20 && r.v > 13) h = 'brake'
    if (r.s > n('runup').a-8 && r.s < K.LEAP.s0+6) h = 'leap';
    if (r.air && r.hgt > 5 && r.airT > .5 && h != 'leap') h = 'whip'
  }
  if (h != hintId) {
    hintId = h;
    if (h == 'leap')
      ui.hint('leap', 'Straight on for the great leap. Hold [Space]');
    else ui.hint(h)
  }
}
let hintId = null
function step(dt) {
  U.uT.value += dt;
  sim(dt);
  R.info.reset();
  P.render()
}
function loop(n) {
  requestAnimationFrame(loop);
  if (document.hidden || st.mode == 'loading') return;
  const raw = last ? (n-last)/1000 : 1/60;
  last = n;
  const dt = cl(raw, 1/240, .05);
  if (st.mode == 'pause') {
    if (++still > 40) return;
    for (const k in mods)
      if (k != 'life') mods[k].update?.(U.uT.value, 0, st);
    R.info.reset();
    P.render();
    return
  }
  const t = performance.now();
  timer(() => step(dt));
  jms += (performance.now()-t-jms)*.08;
  tune(raw)
}
// automatic quality. While loading the card is timed once (pick), so a slow computer starts at its own step and not at the top. Then real frame times are watched second by second.
// Two different brakes: the graphics card (then fewer pixels help) and the processor (then only fewer things help). gms = ms the card needs for a picture, where the browser tells it; jms = ms of our own code
const F = {t:0,n:0,bad:0,ok:0,up:-1e9,wait:0}, X = R.getContext().getExtension('EXT_disjoint_timer_query_webgl2');
let gms = 0, jms = 0, tq = null, ts = 0, tn = 0
function timer(f) {
  const g = R.getContext();
  if (tq && ts == 2 && g.getQueryParameter(tq, g.QUERY_RESULT_AVAILABLE)) {
    if (!g.getParameter(X.GPU_DISJOINT_EXT)) {
      const v = g.getQueryParameter(tq, g.QUERY_RESULT)/1e6;
      gms = gms ? gms+(v-gms)*.3 : v
    }
    g.deleteQuery(tq);
    tq = null
  }
  if (!X || !st.auto || tq || ++tn%7) return f();
  tq = g.createQuery();
  ts = 1;
  g.beginQuery(X.TIME_ELAPSED_EXT, tq);
  f();
  g.endQuery(X.TIME_ELAPSED_EXT);
  ts = 2
}
// the first step whose cost fits into the time of one picture
// Diwali: a richer picture may take longer, about 43 pictures a second instead of 60
const want = () => night ? 23 : vs > 12 ? vs*.86 : 14   // ms a picture may take: a little less than one beat of the screen; a faster screen gets at least 70 pictures a second
function pick(ms) {
  const c = ms/STEPS[lv][3];
  let i = STEPS.findIndex((a,k) => k >= first() && c*a[3] <= want());
  if (i < 0) i = STEPS.length-1;
  if (i == lv) return 0;
  gms *= STEPS[i][3]/STEPS[lv][3];
  lv = i;
  quality();
  return 1
}
async function bench() {
  if (!st.auto || (TEST && !Q.has('bench'))) return;
  const o = K.at(K.START+6, 0), m = st.mode;
  C.position.set(o.x, K.axisY(K.START+6)+2, o.z);
  C.rotation.set(-.2, -o.h, 0, 'YXZ');
  C.fov = 72;
  C.updateProjectionMatrix();
  C.updateMatrixWorld();
  const w0 = want(), g = R.getContext();
  let A = null, no = 0;
  for (let k = 0;k < 5;k++) {
    for (let i = 0;i < 2;i++) P.render();
    await P.idle();
    let j = 1e9, v = 1e9, c = 0;
    for (let q = 0;q < 2;q++) {
      const n = 4, t = performance.now();
      for (let i = 0;i < n;i++) P.render();
      j = Math.min(j, (performance.now()-t)/n);
      await P.idle();
      v = Math.min(v, (performance.now()-t)/n)
    }
    if (X) {
      const q = g.createQuery();
      g.beginQuery(X.TIME_ELAPSED_EXT, q);
      P.render();
      g.endQuery(X.TIME_ELAPSED_EXT);
      await P.idle();
      for (let i = 0;i < 60 && !g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE);i++) await new Promise(r => setTimeout(r, 5));
      if (g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE)) c = g.getQueryParameter(q, g.QUERY_RESULT)/1e6;
      g.deleteQuery(q)
    }
    // only clear evidence lowers anything: when neither the card nor our code is slow, the computer was busy with something else
    c = Math.min(c || v, v);
    gms = c;
    jms = j;
    console.log('bench', STEPS[lv].join(' '), st.q, 'picture', v.toFixed(1), 'ms, card', c.toFixed(1), 'ms, code', j.toFixed(1), 'ms');
    if (v < w0*1.15 || (X && c < w0 && j < w0*.5)) break
    const w = v > w0*2 ? 3 : 2, cut = () => {
        if (QI.indexOf(st.q) >= w) return 0;
        det = w;
        quality();
        return 1
      },
      less = () => {
        const l = lv;
        if (no || !pick(c)) return 0;
        A = {l,v,k:STEPS[lv][3]/STEPS[l][3]};
        return 1
      }
    // fewer pixels have not made it faster: back to the sharp picture
    if (A && v > A.v*(.4+.6*A.k)) {
      lv = A.l;
      A = null;
      no = 1;
      quality();
      if (cut()) continue;
      break
    }
    A = null
    if (v < j*1.5 ? cut() || less() : less() || cut()) continue;
    break
  }
// the picture takes as long as our own code: the processor is the brake, fewer pixels would only blur the view
}
function tune(dt) {
  if (!st.auto || (st.mode != 'play' && st.mode != 'menu') || dt > .25) return;
  if (F.wait > 0) {
    F.wait -= dt;
    return
  }
  const lim = Math.max(night ? 27 : 15.2, vs*1.22)/1000, many = night ? .5 : .25;
  F.n++;
  F.t += dt;
  if (dt > lim) F.bad++;
  if (F.t < 1) return
  // the card waits for the processor
  const avg = F.t/F.n, b = F.bad/F.n;
  F.n = F.t = F.bad = 0;
  const now = performance.now(), cpu = jms > avg*620 || (gms > 0 && gms < avg*600)
  if (b > many && cpu) {
    const q = QI.indexOf(st.q);
    if (q < 3) {
      det = q+1;
      F.ok = 0;
      F.wait = .5;
      quality()
    }
  }
  else if (b > many && lv < STEPS.length-1) {
    if (now-F.up < 45000) top = lv+1;
    F.ok = 0;
    F.wait = .5;
    if (!(gms > 0 && avg > lim*1.15 && pick(gms))) {
      lv++;
      quality()
    }
  }
  else if (b < .03 && st.mode == 'menu' && (vs > 12 || avg < lim*.74)) {
    if (++F.ok > 2 && (lv > Math.max(top, first()) || det)) {
      F.ok = 0;
      F.up = now;
      F.wait = .5;
      if (det) {
        if (jms < avg*300) det--
      } else {
        const c = gms/STEPS[lv][3];
        let i = lv-1;
        while (gms > 0 && i > Math.max(top, first()) && c*STEPS[i-1][3] < want()*.92) i--;
        lv = i
      }
      quality()
    }
  } else F.ok = 0
// upwards only in the menu: a change of size costs one long picture
}
// ------------------------------------------------------------------ loading in stages
const LIST = (Q.get('m') || 'terrain,wall,towers,forest,plants,rider,life,loose,props,crash').split(','),
  WORDS = {
    terrain:'Raising the mountains',wall:'Laying bricks',towers:'Lighting the lanterns',
    forest:'Growing the forest',plants:'Planting grass between the stones',rider:'Pumping up the tyres',
    life:'Waking the birds',loose:'Picking persimmons',crash:'Checking the helmet',shader:'Letting the mist in'
  }
const WT = {terrain:3,wall:4,towers:3,forest:4,plants:2,rider:3,life:1,loose:.5,props:.5,crash:.5,shader:5}
let lost = 0, got = 0, word = '';
const tot = LIST.reduce((a,k) => a+(WT[k] || 1), WT.shader), prog = (w,k) => {
  got += w;
  word = WORDS[k] || word;
  ui.load(Math.min(.99, got/tot), WORDS[k])
}
export const G = {T,S,C,P,R,U,K,mods,st,ride,r,step,play,stunts,layout,get game() {return game},get course() {return course},pause,resume,menu,cam,look,key,pilot,quality,ui,get tune() {return{lv,det,gms,jms,vs,top}},snap() {snap = 1}};
window.G = G
const mark = n => console.log('mark', n, Math.round(performance.now())+'ms');
// the menu opens with small copies of the pictures; the full ones come afterwards, one by one (tex.js). Low graphics: half size is all a small picture can show, and it spares the card 300 MB
let SH = null, shm = -1
function sharp() {
  if (!window.READY || SH || Q.get('sharp') === '0') return;
  const m = +Q.get('tmax') || (P.lite > 1 ? 1024 : 0);
  if (shm == 0 || shm > 0 && m && m <= shm) return;
  shm = m;
  SH = sharpen({R,max:m});
  G.sharp = SH;
  SH.then(n => {
    SH = null;
    mark('sharp '+(m || 'full'));
    sharp();
    return n
  })
}
// what lies on the graphics card the page need not keep a second time: decoded pictures and the points of things that never change (400 MB and more; a small computer would start to swap)
function release() {
  const E = new Set;
  let n = 0, m = 0;
  const tex = t => {
      const b = t?.isTexture && t.source.data;
      if (b instanceof ImageBitmap && b.width && R.properties.get(t).__webglTexture && !E.has(b)) {
        E.add(b);
        m += b.width*b.height*4
      }
    },
    uni = o => {
      for (const k in o) tex(o[k]?.value)
    }
  const at = a => {
    const d = a && (a.isInterleavedBufferAttribute ? a.data : a);
    if (!d?.array || d.usage != T.StaticDrawUsage || d.array.byteLength < 65536 || !R.attrs.get(a)) return;
    n += d.array.byteLength;
    d.array = new d.array.constructor(0)
  }
  S.traverse(o => {
    for (const t of[o.material,o.userData?.dm,o.customDepthMaterial].flat())
      if (t) {
        uni(t.uniforms);
        uni(t.userData?.uni);
        for (const k in t) tex(t[k])
      }
    const g = o.geometry;
    if (g && !g.userData.keep) {
      if (!g.boundingSphere) g.computeBoundingSphere();
      for (const k in g.attributes) at(g.attributes[k]);
      at(g.index)
    }
  });
  uni(U);
  for (const b of E) b.close();
  console.log('released', Math.round(n/1e6), 'MB of points,', Math.round(m/1e6), 'MB of pictures')
}
// then every pass of the picture once, so the first real frame does not stand still
async function boot() {
  mark('boot');
  {
    const L = [];
    let l = 0;
    const f = n => {
      if (window.READY) return;
      if (l) L.push(n-l);
      l = n;
      if (L.length > 8) vs = cl([...L].sort((a,b) => a-b)[L.length*.2|0], 4, 17);
      requestAnimationFrame(f)
    };
    requestAnimationFrame(f)
  }
  quality();
  const post = P.post().then(async() => {
    const go = async f => {
      f();
      await P.idle()
    };
    await go(() => {
      for (const f of P.early) f()
    });
    for (const f of[
      () => P.sky.env(P),() => P.pass(P.res, P.geo, {tM:P.main.texture}),() => P.pass(P.ao, P.rA),() => P.pass(P.vol, P.rV),
      () => P.sky.render(P),() => P.pass(P.comp, P.rC, {tC:P.geo.textures[0],tA:P.rA.texture,tVo:P.rV.texture}),
      () => P.pass(P.taa, P.h1, {tC:P.rC.texture,tH:P.h0.textures[0],tHV:P.h0.textures[1],tSD:P.sky.dist()}),
      () => {
        P.pass(P.dn, P.B[0][0], {tC:P.h0.textures[0]});
        P.pass(P.up, P.B[0][1], {tC:P.B[0][0].texture,tL:P.B[1][0].texture})
      }
    ]) await go(f)
  });
  ui.load(.02, WORDS.terrain)
  const jobs = [];
  let seen = 0;
  const NJ = 250,
    iv = setInterval(() => {
      const d = Math.min(1, (P.done || 0)/Math.max(NJ, P.todo || 0));
      if (d > seen) {
        got += WT.shader*(d-seen);
        seen = d;
        ui.load(Math.min(.99, got/tot), parts ? WORDS.shader : word)
      }
    }, 80);
  let parts = 0;
  word = WORDS.terrain
  const ctx = {T,R,P,Q,S,C,K,mods,ride,festive:night,event:(n,f,d) => snd?.event?.(n, f, d)},
    one = async n => {
      const[k,f=k] = n.split(':'), t = performance.now();
      try{
        const b = await(await mod(night && f === "towers" ? "fort" : f)).build(ctx);
        mods[k] = b;
        if (b.root) {
          S.add(b.root);
          S.updateMatrixWorld(true);
          jobs.push(P.queue(b.root))
        }
        console.log('built', n, Math.round(performance.now()-t)+'ms')
      }catch(e){
        console.warn('module '+k+': '+(e.stack || e.message).slice(0, 400));
        if ((!TEST && ['terrain','wall','rider'].includes(k)) || (night && k === 'towers')) {
          lost = 1;
          ui.error('A part of the game did not arrive. Check the connection and load the page again.', {title:'Loading stopped.'})
        }
      }
      prog(WT[k] || 1, k)
    }
  // three things start at once: the terrain (the others stand on it), the wall in its worker, the rider
  const has = k => LIST.includes(k);
  if (has('terrain') && has('wall') && !Q.has('wallpre')) import('./wall.js').then(m => m.early());
  const rd = has('rider') && one('rider');
  if (has('terrain')) await one('terrain');
  await Promise.all([rd,...LIST.filter(k => k != 'terrain' && k != 'crash' && k != 'rider' && k != 'props').map(one)]);
  if (LIST.includes('props')) await one('props');
  if (night && mods.wall && mods.towers) mods.towers.mountLights(mods.wall.lamps)
  if (BOTH && mods.towers && mods.rider) {
    const day = mods.towers, plain = mods.rider;
    const [fort,dressed] = await Promise.all([mod('fort').then(m=>m.build(ctx)),mod('rider').then(m=>m.build({...ctx,festive:true}))]);
    S.add(fort.root,dressed.root);
    fort.root.visible = false;
    // Compile the instanced lamp and light-pool shaders during the loading screen.
    fort.mountLights([]);
    const movers = rider => {
      Pipe.mov.splice(0,Pipe.mov.length,rider.root,...rider.moving);
      rider.resetMotion();
      rider.root.traverse(o=>{if (o.isMesh && !o.isSkinnedMesh) delete o.userData.mid})
    };
    const section = (n,anchors) => {
      night = festival(n);
      plain.root.visible = !night;
      dressed.root.visible = night;
      const rider = night ? dressed : plain;
      if (rider !== mods.rider || !Pipe.mov.length) movers(rider);
      mods.rider = rider;
      U.uMoon.value.set(...(night?[.105,.165,.29]:[1,1,1]));
      U.uBuC.value.setScalar(0);
      for (const p of U.uLp.value) p.w = 0;
      P.fin.uniforms.uG.value.set(...(night?[.13,1.27,1.2,1.06]:[.10,1.30,1.36,1.05]));
      fort.show.visible(night);
      fort.section(n,anchors)
    };
    mods.towers = {...day,section,show:fort.show,
      stand(L) {day.stand(night?null:L); fort.stand(night?L:null)},
      update(...a) {(night?fort:day).update(...a)},
      event(...a) {(night?fort:day).event?.(...a)}
    };
    section(1)
  }
  if (mods.rider) replay = ghost(ctx);
  if (LIST.includes('crash')) await one('crash')
  mark('parts');
  if (!Pipe.mov.length && mods.rider?.root) Pipe.mov.push(mods.rider.root, ...(mods.rider.moving || []))
  if (+Q.get('s')) {ride.reset(+Q.get('s'), +Q.get('v') || 8)} else ride.reset(K.START, 0);
  place(0);
  menuCam();
  C.updateMatrixWorld();
  S.updateMatrixWorld(true)
  parts = 1;
  ui.load(Math.min(.99, got/tot), WORDS.shader);
  jobs.push(P.queue(S));
  const L = (await Promise.all(jobs)).flat();
  await post;
  console.log('shader jobs', P.todo);
  clearInterval(iv);
  mark('shaders')
  {
    let t = performance.now();
    for (const o of L) {
      try{P.prime(o)}catch(e){console.warn(e.message)}
      if (performance.now()-t > 10) {
        await new Promise(q => setTimeout(q));
        t = performance.now()
      }
    }
  }
  mark('first draw');
  await P.warmFx();
  await P.warm(S);
  mark('warm')
  if (mods.wall && mods.terrain) way = G.way = endless({R,P,S,mods,ride,cam,festival,onSwitch(n,metres,c) {
    course = c;
    stunts.event('lap',1,metres);
    ui.toast('Section '+n,'','lap')
  }})
  U.uT.value = 8;
  for (const a of[1.57,3.1,-1.57]) {
    const o = K.at(K.START-4, 0);
    C.position.set(o.x, K.axisY(K.START)+2.2, o.z);
    C.rotation.set(-.2, -(o.h+a), 0, 'YXZ');
    C.fov = 70;
    C.updateProjectionMatrix();
    C.updateMatrixWorld();
    for (const k in mods) mods[k].update?.(8, 1/60, st);
    P.fresh = true;
    P.render();
    await P.idle()
  }
  await bench();
  snap = 1;
  for (let i = 0;i < 3;i++) {
    step(1/60);
    await new Promise(q => setTimeout(q))
  }
  // 1500 objects that never move
  for (const k of['terrain','wall','towers','forest'])
    if (mods[k]?.root) mods[k].root.updateMatrixWorld = () => {}
  release();
  if (lost) return;
  mark('menu');
  mods.props?.show(null);
  ui.load(1);
  mode('menu');
  performance.mark("game-ready")
  window.READY = true;
  if (!Q.has('man')) requestAnimationFrame(loop);
  Promise.resolve(ui.ready()).then(() => {
    if (Q.has('bot') && !Q.has('man')) {
      play(Q.get('game') || 'time');
      ui.show('play')
    }
  })
  // the flights over all ramps, one at a time between pictures, so that a new course is there at once
  const w = () => {if (!way?.on && warm()) setTimeout(w, 45)};
  setTimeout(w, 600);
  import('./sound.js').then(async m => {
    const score = night || BOTH ? await import('./festival.js').catch(()=>null) : null
    const s = m.makeSound(K, {ride,music:()=>night,festival:score && ((x,mix,clock) => score.festival(x,mix,clock,mods.towers?.show)),clockTime:()=>U.uT.value});
    await s.load?.();
    snd = s;
    if (ride.run) s.start?.(); else s.prepare?.();
    snd.volume?.(+opt('volume', .8));
    G.snd = snd
  }).catch(e => console.warn('sound', e.message)).then(sharp)
}
boot().catch(e => {
  ui.error('Something went wrong while loading: '+e.message);
  console.error(e)
})
