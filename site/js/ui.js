// THE INTERFACE. Plain DOM over the canvas, no three.js. Page skeleton, first paint and the loading animation are in index.html (window.__L), the look is in css/ui.css
//
//   import {makeUI} from './ui.js'
//   const ui=makeUI({towers:[...]})              towers (optional): their places on the way down, 0 = start, 1 = gate
//   ui.load(.3,'Growing the forest')             how much of the WORK is done, 0..1. What the player sees is time: the line in index.html counts the bytes of every fetch by itself, guesses how long the rest takes and rides evenly. The words may be left out
//   ui.ready()                                   the bike rolls to the end of the line, then the menu opens. Returns a promise
//   ui.show('load'|'menu'|'play'|'pause'|'end')  ui.screen = the current one. Safe to repeat
//   ui.hud({t:seconds, v:metres per second, p:0..1 of the way})        every frame; touches the page only when a shown value changes
//   ui.jump(38,{x,y,note})                       "38 m" that rises and fades beside the rider; x,y = css pixels of the rider's shoulders (optional). "Longest yet" is added by itself; note = another second line
//   ui.hint('pedal')  ui.hint('my','Hold [F] to fly')  ui.hint(null)   one hint at a time, texts in HINTS; false when the player has already learnt it (kept between visits)
//   ui.did('pedal')                              learnt: the hint goes and never comes back
//   ui.charge(0..1)                              the arc while Space is held, 0 hides it
//   ui.finish({time,jump,falls,medals:{gold,silver,bronze}})           fills and opens the end screen, keeps the records (ui.records={time,jump}). best and record may be passed to override
//   ui.on.medal=(name)=>{}                       called at the moment the medal lights up (1.3 s after finish()), for a sound: 'gold'|'silver'|'bronze'
//   ui.error('text',{title,buttons:[[label,fn]]})
//   ui.settings                                  live values (see DEFAULTS), saved by themselves. ui.set(key,value) changes one from code
//   ui.on.{play,resume,restart,menu,pause}=()=>{}   ui.on.setting=(key,value)=>{}   ui.on.fullscreen=()=>{} (without it the page goes full screen by itself)
// After play/resume/restart the screen turns to 'play', after menu to 'menu', by itself: return false from the handler to do it later with ui.show().
// play, restart and menu change the place, so the picture dips to dark first: the handler is called .2 s after the key, at the dark moment, and the picture comes back over .45 s after two drawn frames. Browsers still accept pointer lock and sound then (the key press counts for seconds).
// If the game flies its camera over instead of cutting, set ui.dip=false: only the words fade and the handler is called at once, inside the key press. resume is always called at once.
// In 'play' the interface listens only for pause: Esc, P, Start on the gamepad, lost pointer lock, hidden or blurred window (ui.autoPause=false switches the last three off).
// Browser facts: Esc takes the pointer lock away without telling the page (handled: it pauses); after that Chrome refuses a new lock for about 1.3 s, so when requestPointerLock() fails on resume, ask again on the next click.
import {GOALS,STUNT_MEDALS} from './stunts.js'
export const HINTS = {                              // [X] is drawn as a key; the second text is for a gamepad
  pedal:['Hold [W] to pedal','Hold [RT] to pedal'],lean:['Steer with [A] [D]','Steer with the left stick'],
  brake:['Hold [S] to brake','Hold [LT] to brake'],
  jump:['Hold [Space] and let go at the edge','Hold [A] and let go at the edge'],
  whip:['[A] [D] in the air to whip','Left stick in the air to whip'],
  ramp:['Hold [Space] on the ramp, let go at the top','Hold [A] on the ramp, let go at the top'],
  flip:['In the air: hold [S] for a backflip, let go to land','In the air: pull the left stick back to flip, let go to land'],
  spin:['In the air: hold [A] or [D] to spin, let go to land','In the air: left stick to the side to spin, let go to land'],
  grab:['Try [Q] + [Shift] for a barspin or [Q] + [C] for a tailwhip','In the air: [X] [B] [RB] [LB] for tricks'],
  boost:['Hold [Shift] for boost','Hold [X] for boost'],
  wheel:['Hold [Q] for a wheelie, it keeps the combo alive','Hold [RB] for a wheelie, it keeps the combo alive'],
  back:['[R] takes you back to the last tower','[Y] takes you back to the last tower']
}
export const CONTROLS = [                           // keys by their code, so other keyboard layouts show their own letters
  [
    'On the wall',
    [
      [['KeyW','ArrowUp'],'Pedal'],[['KeyS','ArrowDown'],'Brake'],
      [['KeyA','KeyD','ArrowLeft','ArrowRight'],'Lean and turn'],
      [['Space'],'Hold, let go to jump','Longer hold, higher jump']
    ]
  ],
  ['In the air',[[['KeyA','KeyD'],'Whip'],[['KeyW','KeyS'],'Nose down, nose up'],[['ShiftLeft'],'No hands'],[['KeyE'],'Superman']]],
  ['Stunt Run and Endless',[[['KeyS','KeyW'],'Backflip, frontflip','Let go to land'],[['KeyA','KeyD'],'Spin'],[['KeyQ','KeyF','KeyC'],'Whip, tabletop, can-can'],[['ShiftLeft'],'Boost on the ground'],[['KeyQ'],'Wheelie, coast for manual'],[['KeyQ','ShiftLeft'],'Barspin together'],[['KeyQ','KeyC'],'Tailwhip together'],[['KeyE','KeyC'],'Nac-nac together'],[['KeyE','ShiftLeft'],'Heel-clicker together'],[['KeyF','ShiftLeft'],'Cliffhanger together']]],
  ['Any time',[[['Mouse'],'Look around'],[['KeyR'],'Back to the last tower'],[['Escape'],'Pause']]]
]
export const PAD = [
  ['RT','Pedal'],['LT','Brake'],['Left stick','Lean'],['A','Jump'],['X','No hands'],['B','Superman'],
  ['LB','Tabletop'],['RB','Whip, wheelie'],['Right stick','Look'],['Y','Last tower'],['Start','Pause']
]
export const DEFAULTS = {graphics:'auto',scale:1,volume:.8,sens:1,invertY:false,fov:72,shake:true,speed:true}
const num = v => Math.round(v).toLocaleString('en')
const pct = v => Math.round(v*100)+'%'
export const SETTINGS = [                           // o = choice, r = [min,max,step], nothing = on/off
  {k:'graphics',t:'Graphics',o:[['auto','Auto'],['high','High'],['medium','Medium'],['low','Low'],['tiny','Lowest']]},
  {k:'scale',t:'Resolution scale',r:[.5,1,.05],f:pct,late:1},{k:'volume',t:'Sound volume',r:[0,1,.05],f:pct},
  {k:'sens',t:'Mouse sensitivity',r:[.2,3,.1],f:v => v.toFixed(1)},{k:'invertY',t:'Invert Y'},
  {k:'fov',t:'Field of view',r:[60,95,1],f:v => v+'°'},{k:'shake',t:'Camera shake'},{k:'speed',t:'Show speed'},
  {k:'full',t:'Full screen'}
]
export const MEDALS = {gold:95,silver:115,bronze:150}
const TOWERS = [0,.1056,.3195,.5016,.8191,1]        // (sm-START)/(FINISH-START) of track.js

const D = document, H = D.documentElement, L = window.__L
const store = {
  get(k) {
    try{return JSON.parse(localStorage.getItem('wall.'+k))}catch(e){return null}
  },
  set(k,v) {
    try{localStorage.setItem('wall.'+k, JSON.stringify(v))}catch(e){}
  }
}
export const clock = (t,d=2) => {
  const k = 10**d, c = Math.floor(Math.max(0, t)*k+1e-4), s = Math.floor(c/k);
  return Math.floor(s/60)+':'+String(s%60).padStart(2, '0')+(d ? '.'+String(c%k).padStart(d, '0') : '')
}
const el = (tag,cls,...kids) => {
  const e = D.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids);
  return e
}
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches
// ---- drawings of keys
const ARROW = {ArrowUp:0,ArrowRight:90,ArrowDown:180,ArrowLeft:270}, NAME = {ShiftLeft:'Shift',Escape:'Esc'}
let layout = null
const letter = c => {
  if (c.length == 4 && c.startsWith('Key')) {
    const g = layout?.get(c);
    return(g && /^[a-z]$/i.test(g) ? g : c[3]).toUpperCase()
  }
  return NAME[c] || c
}
function key(c) {
  const e = el('kbd', 'k'+(c == 'Space' ? ' wide' : ''));
  e.dataset.c = c
  if (c in ARROW)
    e.innerHTML = `<svg viewBox="0 0 16 16" style="transform:rotate(${ARROW[c]}deg)"><path d="M8 13V3.4M3.9 7.4 8 3.2l4.1 4.2"/></svg>`
  else if (c == 'Mouse') {
    e.className = 'mouse';
    e.innerHTML = '<svg viewBox="0 0 22 32"><rect x="1.2" y="1.2" width="19.6" height="29.6" rx="9.8"/><path d="M11 7v5.4"/></svg>'
  }
  else e.textContent = letter(c)
  return e
}
const PADS = /^(RT|LT|RB|LB|A|B|X|Y|Start)$/, SAME = {Space:'A',W:'RT',S:'LT',Shift:'X',E:'B',R:'Y',Esc:'Start'}
const rich = (s,pad) => s.split(/(\[[^\]]+\])/).filter(Boolean).map(x => {
  if (x[0] != '[') return x;
  x = x.slice(1, -1);
  if (pad && !PADS.test(x)) x = SAME[x] || x;
  if (pad && PADS.test(x)) return el('kbd', 'k pad', x);
  return key(/^[A-Z]$/.test(x) ? 'Key'+x : x)
})

export function makeUI({towers=TOWERS}={}) {
  const UI = D.getElementById('ui'), home = D.getElementById('home'), on = {}
  let S = 'load', P = '', busy = 0, tPause = 0, opener = null, pad = false, going = 0
  // ---- settings
  const settings = {...DEFAULTS}, saved = store.get('settings') || {}
  for (const q of SETTINGS) {
    const v = saved[q.k];
    if (q.k == 'full' || v === undefined) continue;
    if (q.o ? q.o.some(o => o[0] === v) : q.r ? (typeof v == 'number' && v >= q.r[0] && v <= q.r[1]) : typeof v == 'boolean') settings[q.k] = v
  }
  const isFull = () => !!(D.fullscreenElement || D.webkitFullscreenElement)
  const full = () => {
    if (on.fullscreen) return on.fullscreen(!isFull());
    try{
      if (isFull()) (D.exitFullscreen || D.webkitExitFullscreen).call(D)
      else {
        const r = (H.requestFullscreen || H.webkitRequestFullscreen)?.call(H, {navigationUI:'hide'});
        r?.then?.(() => navigator.keyboard?.lock?.(['Escape'])).catch(() => {})
      }
    }catch(e){}
  // with the key lock Esc pauses instead of leaving full screen
  }
  const lateT = {}
  const set = (k,v,q=SETTINGS.find(x => x.k == k)) => {
    if (k == 'full') {
      if (v != isFull()) full();
      return
    }
    if (settings[k] === v) return;
    settings[k] = v;
    store.set('settings', settings);
    paint(k)
    if (k == 'speed') H.classList.toggle('nospeed', !v)
    if (q?.late) {
      clearTimeout(lateT[k]);
      lateT[k] = setTimeout(() => on.setting?.(k, settings[k]), 180)
    } else on.setting?.(k, v)
  }
  H.classList.toggle('nospeed', !settings.speed)
  // ---- building blocks
  const item = (t,f,cls='') => {
    const b = el('button', 'it '+cls, el('span', '', t));
    b.type = 'button';
    b.dataset.f = '';
    b.onclick = () => {
      if (performance.now() > busy) f(b)
    };
    return b
  }
  const panel = (id,t,...kids) => {
    const e = el('section', 'pn', ...(t ? [el('h2', '', t)] : []), ...kids);
    e.id = id;
    e.setAttribute('aria-label', t || id);
    e.inert = true;
    UI.append(e);
    return e
  }
  const act = (name,to) => async () => {
    if (await on[name]?.() !== false) show(to)
  }
  // to another place of the game: words out, dark, change, two drawn frames, picture back
  const go = (name,to) => () => {
    if (going) return;
    const f = act(name, to);
    if (to == 'play') {
      far0 = records.jump;
      far1 = 0
    }
    if (!ui.dip) return f();
    going = 1;
    H.dataset.cut = '';
    setTimeout(async () => {
      try{await f()}finally{
        const t = performance.now();
        let n = 0;
        const back = () => {
          if (!going) return;
          going = 0;
          delete H.dataset.cut
        };
        const w = () => {
          if (++n > 3 || performance.now()-t > 700) back(); else requestAnimationFrame(w)
        };
        requestAnimationFrame(w);
        setTimeout(back, 900)
      }
    }, 205)
  }
  const open = p => b => {
    opener = b;
    P = p;
    if (p == 'controls') drawControls();
    sync()
  }
  const close = () => {
    P = '';
    sync(opener)
  }
  // ---- main menu (in the slot under the title) and the two lines at the right
  const mn = el('nav', '', item('Time Run', go('play', 'play'), 'big'), item('Stunt Run', go('stunt', 'play'), 'big'), item('Endless', go('endless', 'play'), 'big'), el('div', 'mr', item('Change world', () => location.assign('./')), item('Settings', open('settings')), item('Controls', open('controls'))));
  ['Beat the clock','Ramps, tricks and combos','Three lives, ride for distance'].forEach((t,i) => mn.children[i].firstChild.append(el('small', '', t)));
  const world = H.dataset.world, both = world == 'both';
  let pro = false, seed = +new URLSearchParams(location.search).get('seed') || store.get('route.'+world) || 1;
  const difficulty = item('Stunts · Normal', b => {
    pro = !pro;
    b.firstChild.textContent = 'Stunts · '+(pro?'Pro':'Normal');
    loadScores();
    foot()
  });
  const route = item('New route', () => {
    seed = 1+Math.floor(Math.random()*1e6);
    const url = new URL(location.href);
    url.searchParams.delete('seed');
    history.replaceState(null,'',url);
    store.set('route.'+world,seed);
    loadScores();
    foot()
  });
  if (both) {
    mn.children[0].remove();
    mn.children[0].remove();
    mn.firstChild.firstChild.firstChild.nodeValue = 'Both Worlds'
  }
  mn.insertBefore(el('div','mr',...(both?[]:[difficulty]),route),mn.lastChild);
  mn.id = 'mn';
  mn.setAttribute('aria-label', 'Main menu');
  mn.inert = true;
  home.querySelector('.sl').append(mn)
  const ft = el('div');
  ft.id = 'ft';
  UI.append(ft)
  const pair = (a,b) => el('p', '', el('b', '', a), ' '+b)
  // the longest jump before this run and in it
  const recordKey = world == 'sunrise' ? 'best' : 'best.'+world
  const sb = store.get(recordKey) || {}, records = {time:+sb.time > 45 ? +sb.time : 0,jump:+sb.jump || 0};
  let far0 = records.jump, far1 = 0
  // Stunt Run and Endless keep their own records
  const tail = recordKey.slice(4), good = v => +v > 0 && isFinite(v) ? +v : 0, own = {stunt:{score:0,combo:0,goals:[]},endless:{distance:0,score:0,combo:0,laps:0,time:0}};
  const keyFor = k => k == 'endless' ? 'distance'+tail+'.'+seed : k+tail+(pro?'.pro':'');
  loadScores();
  function loadScores() {
    for (const k in own) {
      const s = store.get(keyFor(k)) || {};
      for (const n in own[k]) own[k][n] = n == 'goals' ? (Array.isArray(s.goals) ? s.goals.filter(g => GOALS.some(q => q[0] == g)) : []) : good(s[n])
    }
  }
  const wipe = () => {
    on.clearGhosts?.();
    Object.assign(own.stunt, {score:0,combo:0,goals:[]});
    Object.assign(own.endless, {distance:0,score:0,combo:0,laps:0,time:0});
    try {
      const prefix = 'wall.distance'+tail+'.';
      for (const k of Object.keys(localStorage))
        if (k == 'wall.stunt'+tail || k == 'wall.stunt'+tail+'.pro' ||
            k.startsWith(prefix) && /^\d+$/.test(k.slice(prefix.length))) localStorage.removeItem(k)
    } catch {}
  }
  const foot = () => ft.replaceChildren(...(records.time ? [pair(clock(records.time), 'best run')] : []), ...(records.jump ? [pair(Math.round(records.jump)+' m', 'longest jump')] : []), ...(own.stunt.score ? [pair(num(own.stunt.score), 'best Stunt Run')] : []), ...(own.endless.distance ? [pair(num(own.endless.distance)+' m', 'best Endless')] : []), el('p','','Route ',el('b','','#'+seed)), el('p', 'dim', both ? 'Both Worlds' : world == 'sunrise' ? 'Great Wall' : 'Diwali Nights'))
  // ---- pause
  const pz = panel('pause', 'Paused', item('Resume', () => resume(), 'big'), item('Restart', go('restart', 'play')), item('Settings', open('settings')), item('Controls', open('controls')), item('Main menu', go('menu', 'menu')))
  // ---- settings
  const rows = {}, paint = k => rows[k]?.()
  const list = el('div', 'st')
  for (const q of SETTINGS) {
    const lb = el('span', 'lb', q.t), box = el('div', 'row');
    lb.id = 'l-'+q.k;
    box.append(lb)
    if (q.o) {
      const g = el('div', 'ch');
      g.setAttribute('role', 'radiogroup');
      g.setAttribute('aria-labelledby', lb.id);
      const bs = q.o.map(([v,t]) => {
        const b = el('button', '', t);
        b.type = 'button';
        b.dataset.t = t;
        b.setAttribute('role', 'radio');
        b.dataset.f = 'ch';
        b.onclick = () => {
          set(q.k, v);
          b.focus({preventScroll:true})
        };
        b._v = v;
        g.append(b);
        return b
      });
      box.append(g)
      rows[q.k] = () => bs.forEach(b => {
        const s = b._v === settings[q.k];
        b.setAttribute('aria-checked', s);
        b.tabIndex = s ? 0 : -1
      })
    }
    else if (q.r) {
      const i = el('input'), o = el('output');
      i.type = 'range';
      [i.min,i.max,i.step] = q.r;
      i.dataset.f = 'r';
      i.setAttribute('aria-labelledby', lb.id);
      i.oninput = () => set(q.k, +(+i.value).toFixed(3));
      box.append(el('div', 'rg', i, o))
      rows[q.k] = () => {
        const v = settings[q.k];
        i.value = v;
        i.style.setProperty('--v', (v-q.r[0])/(q.r[1]-q.r[0]));
        o.textContent = q.f(v);
        i.setAttribute('aria-valuetext', o.textContent)
      }
    }
    else {
      const w = el('span', '', ''), b = el('button', 'sw', w, el('i'));
      b.type = 'button';
      b.setAttribute('role', 'switch');
      b.setAttribute('aria-labelledby', lb.id);
      b.dataset.f = 'sw';
      const val = () => q.k == 'full' ? isFull() : settings[q.k];
      b.onclick = () => set(q.k, !val());
      b._val = val;
      b._set = v => set(q.k, v);
      box.append(b);
      box.addEventListener('click', e => {
        if (e.target == lb || e.target == box) b.click()
      })
      rows[q.k] = () => {
        const v = val();
        b.setAttribute('aria-checked', v);
        w.textContent = v ? 'On' : 'Off'
      }
    }
    list.append(box)
  }
  const paintAll = () => Object.values(rows).forEach(f => f());
  paintAll();
  for (const e of['fullscreenchange','webkitfullscreenchange']) D.addEventListener(e, () => paint('full'))
  const clearRecords = () => {
    const name = both ? 'Both Worlds' : world == 'sunrise' ? 'Great Wall' : 'Diwali Nights'
    if (!confirm('Clear all records and goals for '+name+'?')) return
    records.time = records.jump = far0 = far1 = 0
    store.set(recordKey, records)
    wipe()
    foot()
  }
  panel('settings', 'Settings', el('div', 'rl', list, item('Clear records for this world', clearRecords)), el('div', 'two', item('Back', () => close()), item('Reset to defaults', () => {
    for (const k in DEFAULTS) set(k, DEFAULTS[k])
  })))
  // ---- controls: keys light up when pressed
  const ct = el('div', 'ct'), pl = el('div', 'pl')
  function drawControls() {
    ct.replaceChildren(...CONTROLS.map(([t,r]) => el('div', '', el('h3', '', t), ...r.map(([k,s,n]) => el('div', 'cr', el('div', 'ks', ...k.map(key)), el('p', '', s, ...(n ? [el('small', '', n)] : [])))))))
    pl.replaceChildren(el('h3', '', 'Gamepad'), el('div', 'pr', ...PAD.map(([k,s]) => el('span', '', PADS.test(k) ? el('kbd', 'k pad', k) : el('b', '', k), ' '+s))))
  }
  drawControls();
  panel('controls', 'Controls', el('div', 'rl', ct, pl), el('div', 'two', item('Back', () => close())))
  navigator.keyboard?.getLayoutMap?.().then(m => {
    layout = m;
    drawControls();
    if (hc) putHint()
  }).catch(() => {})
  // ---- the end
  const eT = el('div', 'et'), eS = el('p', 'es'), eM = el('div', 'md'), eR = el('div', 'er'), eG = el('div', 'gl');
  panel('end', '', eS, eT, eM, eR, eG, item('Ride again', go('restart', 'play'), 'big'), item('Main menu', go('menu', 'menu')));
  eT.setAttribute('role', 'status')
  function finishGame({game,time,jump,falls,score,combo,laps,goals,distance}) {
    const o = own[game], st = game == 'stunt', old = st ? o.score : o.distance, rec = (st ? score : distance) > old, M = STUNT_MEDALS, first = o.combo;
    o.score = Math.max(o.score, score);
    if (!st) o.distance = Math.max(old,distance);
    o.combo = Math.max(o.combo, combo);
    if (st) o.goals = goals; else {
      o.laps = Math.max(o.laps, laps);
      o.time = Math.max(o.time, time)
    }
    if (jump > records.jump) {
      records.jump = jump;
      store.set(recordKey, records)
    }
    store.set(keyFor(game), o);
    const tiers = [['bronze','Bronze'],['silver','Silver'],['gold','Gold']].map(([k,t]) => ({k,t,s:M[k]})), got = st ? tiers.filter(m => score >= m.s).pop() : null, next = st ? tiers.find(m => score < m.s) : null,
      say = [...(got ? [el('b', got.k, got.t)] : next ? [el('span', '', num(next.s-score)+' points from '+next.t.toLowerCase())] : [el('b', '', 'Out of lives')]),...(rec && old ? [el('span', '', st ? 'New best score' : 'New best distance')] : [])];
    say.forEach((e,i) => e.style.setProperty('--i', i));
    eS.replaceChildren(...say);
    eT.replaceChildren(st ? num(score) : num(distance)+' m');
    eM.hidden = !st;
    if (st) {
      const X = v => Math.min(1, Math.max(.012, Math.sqrt(v/(M.gold*1.3)))), fill = el('u'), dot = el('em', got?.k || '', ...(got ? [el('s'),el('i')] : []));
      fill.style.setProperty('--x', X(score));
      dot.style.setProperty('--x', X(score));
      eM.replaceChildren(fill, ...tiers.map(m => {
        const e = el('span', (score >= m.s ? 'got ' : '')+(m == got ? 'won '+m.k : ''), el('b', '', m.t), ' '+num(m.s));
        e.style.left = X(m.s)*100+'%';
        return e
      }), el('div', 'dt', dot))
    }
    eR.replaceChildren(pair(num(combo), combo > first && first ? 'best combo, a new best' : 'best combo'), ...(st ? [] : [pair(laps+1,'section reached'),pair(num(score),'points')]), pair(Math.round(jump)+' m', 'longest jump'), pair(falls || 'No', falls == 1 ? 'fall' : 'falls'), ...(old && !rec ? [pair(num(old)+(st?'':' m'), st?'best score':'best distance')] : []));
    eG.replaceChildren(...(st ? GOALS.map(([k,t]) => el('p', goals.includes(k) ? 'on' : '', t)) : []));
    if (got)
      setTimeout(() => {
        if (S == 'end') on.medal?.(got.k)
      }, calm() ? 200 : 1320)
    foot();
    show('end');
    return{record:rec,medal:got?.k || null}
  }
  function finish({time=0,jump=0,falls=0,medals=MEDALS,best,record,...more}={}) {
    if (more.game) return finishGame({time,jump,falls,...more});
    eM.hidden = false;
    eG.replaceChildren();
    const old = best ?? records.time, rec = record ?? (!old || time < old), far = Math.round(jump) > Math.round(far0);
    if (rec) records.time = time;
    if (jump > records.jump) records.jump = jump;
    store.set(recordKey, records)
    const tiers = [['bronze','Bronze'],['silver','Silver'],['gold','Gold']].map(([k,t]) => ({k,t,s:medals[k]})),
      got = tiers.filter(m => time <= m.s).pop(), next = tiers.find(m => time > m.s),
      gap = next ? (Math.ceil((time-next.s)*10-1e-6)/10).toFixed(1)+' s' : ''
    const say = [...(got ? [el('b', got.k, got.t)] : next ? [el('span', '', `${gap} from ${next.t.toLowerCase()}`)] : []),...(rec && old ? [el('span', '', 'New best run')] : [])];
    say.forEach((e,i) => e.style.setProperty('--i', i));
    eS.replaceChildren(...say)
    eT.replaceChildren(clock(time, 2).slice(0, -3), el('i', '', clock(time, 2).slice(-3)))
    const w = medals.bronze-medals.gold, a = medals.bronze+w*.36, b = medals.gold-w*.2, X = t => Math.min(1, Math.max(.012, (a-t)/(a-b))), x = X(time)
    const fill = el('u'), dot = el('em', got?.k || '', ...(got ? [el('s'),el('i')] : []));
    fill.style.setProperty('--x', x);
    dot.style.setProperty('--x', x)
    eM.replaceChildren(fill, ...tiers.map(m => {
      const e = el('span', (time <= m.s ? 'got ' : '')+(m == got ? 'won '+m.k : ''), el('b', '', m.t), ' '+clock(m.s, 0));
      e.style.left = X(m.s)*100+'%';
      return e
    }), el('div', 'dt', dot))
    eR.replaceChildren(pair(Math.round(jump)+' m', far && far0 ? 'longest jump, a new best' : 'longest jump'), pair(falls || 'No', falls == 1 ? 'fall' : 'falls'), ...(rec ? (old ? [pair(clock(old), 'before')] : []) : [pair(clock(old), 'best run')]), ...(got && next ? [pair(gap, 'from '+next.t.toLowerCase())] : []))
    if (got)
      setTimeout(() => {
        if (S == 'end') on.medal?.(got.k)
      }, calm() ? 200 : 1320)
    foot();
    show('end');
    return{record:rec,medal:got?.k || null}
  }
  // ---- HUD. Every value lives in its own small contained box
  const hud = el('div');
  hud.id = 'hud';
  hud.setAttribute('aria-hidden', 'true');
  UI.append(hud)
  const tx = (p,t) => {
    const n = D.createTextNode(t);
    p.append(n);
    return n
  }
  const tb = el('b'), ti = el('i'), tN = tx(tb, '0:00'), tF = tx(ti, '.0'), vb = el('b'), vN = tx(vb, '0');
  hud.append(el('div', 'tm', tb, ti), el('div', 'sp', vb, el('i', '', 'km/h')))
  const rf = el('u'), rd = el('em'), rt = el('div', 'rt', el('b'), rf, ...towers.map((p,i) => el('s', i == towers.length-1 ? 'gate' : '')), rd);
  hud.append(rt);
  const ticks = [...rt.querySelectorAll('s')]
  // the line of the way down stands on whole screen pixels, so that all towers look alike
  const rule = () => {
    const d = devicePixelRatio || 1, rem = parseFloat(getComputedStyle(H).fontSize) || 16, px = (v,m=1) => Math.max(m, Math.round(v*d)),
      W = px(rem*.115), odd = v => v+(v-W&1), box = odd(px(rem*1.35)), k = odd(px(rem*.74)), h = px(innerHeight*.46),
      set = (n,v) => rt.style.setProperty(n, v/d+'px');
    set('--w', W);
    set('--rw', box);
    set('--k', k);
    set('--rh', h);
    set('--ry', px(innerHeight*.24));
    set('--rr', px(innerWidth)-Math.round((innerWidth-rem*3.05)*d));
    ticks.forEach((e,i) => e.style.top = Math.round(towers[i]*(h-W))/d+'px')
  }
  rule();
  let rz = 0;
  addEventListener('resize', () => {
    cancelAnimationFrame(rz);
    rz = requestAnimationFrame(() => {
      rule();
      fit()
    })
  })
  let hT = -1, hS = -1, hV = -1, hP = -1, hVt = -1e3, hK = 0
  function put({t,v,p}) {
    if (t !== undefined && gm != 'endless') {
      const d = Math.floor(Math.max(0, t)*10+1e-4);
      if (d !== hT) {
        hT = d;
        const s = d/10|0;
        if (s !== hS) {
          hS = s;
          tN.nodeValue = (s/60|0)+':'+(s%60 < 10 ? '0' : '')+s%60
        }
        tF.nodeValue = '.'+d%10
      }
    }
    if (v !== undefined) {
      const k = Math.round(Math.abs(v)*3.6);
      if (k !== hV) {
        const n = performance.now();
        if (n-hVt > 90 || k == 0) {
          hVt = n;
          hV = k;
          vN.nodeValue = k
        }
      }
    }
    if (p !== undefined) {
      p = p < 0 ? 0 : p > 1 ? 1 : p;
      if (Math.abs(p-hP) > .0011 || (p == 1 && hP != 1) || (p == 0 && hP != 0)) {
        hP = p;
        rd.style.transform = `translateY(${p*100}%)`;
        rf.style.transform = `scaleY(${p})`;
        let k = 0;
        while (k < towers.length && towers[k] <= p+.001) k++;
        if (k !== hK) {
          hK = k;
          ticks.forEach((e,i) => e.classList.toggle('by', i < k))
        }
      }
    }
  }
  // points: score at the left, the running combo under the clock, what was just done beside the rider, boost under the speed
  const sN = el('b'), sL = el('small'), cN = el('p', 'cn'), cP = el('b'), cX = el('i'), cW = el('u'), cb = el('div', 'cb', cN, el('p', 'cp', cP, cX), cW), bf = el('u'), tR = el('div', 'tr'), tT = el('b'), tG = el('small'), to = el('div', 'to');
  tR.append(tT, tG);
  hud.append(el('div', 'sc_', sN, sL), cb, el('div', 'bo', bf), tR, to);
  let q0 = {}, rS = 0
  const put1 = (k,v,f) => {
    if (q0[k] !== v) {
      q0[k] = v;
      f(v)
    }
  };
  function score({score=0,sum=0,mult=0,names=[],wait=0,fuel=0,lives,distance}) {
    // the number runs up to its value instead of jumping
    rS = score < rS ? score : score-rS < 6 ? score : rS+(score-rS)*.14;
    put1('s', Math.round(rS), v => sN.textContent = num(v));
    put1('l', gm == 'endless' ? 'points' : '', v => sL.textContent = v);
    put1('on', sum > 0, v => cb.classList.toggle('on', v));
    if (sum > 0) {
      put1('n', names.join('  +  '), v => cN.textContent = v);
      put1('p', Math.round(sum), v => cP.textContent = num(v));
      put1('x', mult, v => cX.textContent = '×'+v);
      cW.style.transform = `scaleX(${Math.max(0, Math.min(1, wait)).toFixed(3)})`
    }
    put1('f', Math.round(fuel*100), v => {
      bf.style.transform = `scaleX(${v/100})`;
      bf.classList.toggle('full', v > 98)
    });
    if (gm == 'endless') {
      put1('d', Math.floor(distance), v => tN.nodeValue = num(v)+' m');
      put1('hearts', lives, v => tF.nodeValue = ' '+String.fromCharCode(9829).repeat(v))
    }
  }
  let aT = null, aO = null
  const GR = {perfect:'Perfect',clean:'',sketchy:'Sketchy'}
  function trick({name,pts,grade}) {
    tT.textContent = name;
    tG.textContent = (GR[grade] ? GR[grade]+'  ' : '')+'+'+num(pts);
    tR.className = 'tr '+grade;
    aT?.cancel();
    aT = tR.animate(calm() ? [{opacity:1},{opacity:1,offset:.8},{opacity:0}] : [{opacity:0,transform:'translateY(1rem) scale(.9)',easing:'cubic-bezier(.2,.8,.2,1)'},{opacity:1,transform:'none',offset:.12},{opacity:1,transform:'none',offset:.75},{opacity:0,transform:'translateY(-.6rem)'}], {duration:1500})
  }
  const line = []
  let busyT = 0
  function toast(a,b='',kind='') {
    line.push([a,b,kind]);
    if (line.length > 3) line.shift();
    if (performance.now() > busyT) nextToast()
  }
  function nextToast() {
    const q = line.shift();
    if (!q) return;
    to.replaceChildren(el('b', '', q[0]), ...(q[1] ? [el('small', '', q[1])] : []));
    to.className = 'to '+q[2];
    const d = q[2] == 'goal' ? 2200 : 1250;
    aO?.cancel();
    aO = to.animate([{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.78},{opacity:0}], {duration:d});
    busyT = performance.now()+d-150;
    setTimeout(nextToast, d-140)
  }
  let gm = 'time'
  function setGame(g) {
    gm = g;
    H.dataset.game = g;
    H.classList.remove('low');
    q0 = {};
    rS = 0;
    hT = hS = -1;
    line.length = 0;
    aT?.cancel();
    aO?.cancel();
    cb.classList.remove('on')
  }
  // jump length
  const jm = el('div', 'jm'), jN = el('b'), jn = el('small');
  jm.append(jN, jn);
  hud.append(jm);
  let jA = null
  function jump(m,{x,y,note}={}) {
    const far = Math.max(far0, far1);
    note ??= far && Math.round(m) > Math.round(far) ? 'Longest yet' : '';
    if (m > far1) far1 = m;
    if (m > records.jump) {
      records.jump = m;
      store.set(recordKey, records)
    }
    // beside the rider, never on the road in front of him
    const W = innerWidth, h = innerHeight, rem = parseFloat(getComputedStyle(H).fontSize) || 16, X = x ?? W/2, Y = y ?? h*.42, lf = X > W*.62, d = rem*7.4;
    jN.replaceChildren(String(Math.round(m)), el('i', '', 'm'));
    jn.textContent = note;
    jm.classList.toggle('lf', lf)
    if (lf) {
      jm.style.left = 'auto';
      jm.style.right = Math.max(rem*4, W-X+d)+'px'
    } else {
      jm.style.right = 'auto';
      jm.style.left = Math.min(W-rem*16, Math.max(rem*3, X+d))+'px'
    }
    jm.style.top = Math.min(h*.7, Math.max(h*.16, Y))+'px';
    jA?.cancel()
    const q = calm(), k = (o,d,s,at) => ({opacity:o,transform:q ? 'translateY(-50%)' : `translateY(calc(-50% + ${d}rem)) scale(${s})`,offset:at});
    jA = jm.animate([
      {...k(0, .9, .95, 0),easing:'cubic-bezier(.2,.7,.2,1)'},{...k(1, 0, 1, .17),easing:'linear'},
      {...k(1, -.25, 1, .7),easing:'cubic-bezier(.4,0,.8,.6)'},k(0, -.7, 1, 1)
    ], {duration:note ? 1900 : 1550})
  }
  // hints
  const ht = el('div', 'ht');
  ht.setAttribute('role', 'status');
  UI.append(ht);
  const seen = new Set(store.get('hints') || []);
  let hc = null, hx = '', hw = 0
  const putHint = () => {
    const t = hx || HINTS[hc]?.[pad ? 1 : 0] || '';
    ht.replaceChildren(...rich(t, pad))
  }
  function hint(id,text='') {
    if (!id) {
      hc = null;
      clearTimeout(hw);
      ht.classList.remove('on');
      return false
    }
    if (seen.has(id)) {
      if (hc == id) hint(null);
      return false
    }
    if (hc == id && hx == text) return true
    const was = ht.classList.contains('on');
    hc = id;
    hx = text;
    clearTimeout(hw);
    ht.classList.remove('on');
    hw = setTimeout(() => {
      putHint();
      ht.classList.add('on')
    }, was ? 340 : 0);
    return true
  }
  const did = id => {
    if (seen.has(id)) return;
    seen.add(id);
    store.set('hints', [...seen]);
    if (hc == id) hint(null)
  }
  // the arc under a held jump: grows from its middle to both ends
  const ch = el('div', 'ca');
  ch.innerHTML = '<svg viewBox="0 0 160 40"><path d="M8 33A150 150 0 0 1 152 33"/><path d="M8 33A150 150 0 0 1 152 33"/><path d="M8 33A150 150 0 0 1 152 33" pathLength="100"/></svg>';
  hud.append(ch);
  const arc = ch.querySelectorAll('path')[2];
  let cK = 0
  function charge(k) {
    k = k > 1 ? 1 : k > 0 ? k : 0;
    if (k == cK) return;
    if (k && !cK) ch.classList.add('on');
    if (!k) {
      ch.classList.remove('on', 'max');
      cK = 0;
      return
    }
    if (Math.abs(k-cK) < .006 && k < 1) return;
    cK = k;
    arc.setAttribute('stroke-dasharray', `${(k*100).toFixed(1)} 200`);
    arc.setAttribute('stroke-dashoffset', (k*50-50).toFixed(1));
    ch.classList.toggle('max', k >= .995)
  }
  // samples for the first unseen painting (see [data-s=load] in ui.css): the words of the hints, the length of a jump, the medals
  if (S == 'load') {
    for (const k in HINTS) ht.append(...rich(HINTS[k][0], false), ' ');
    jN.replaceChildren('0123456789', el('i', '', 'm'));
    jn.textContent = 'Longest yet';
    ch.classList.add('on', 'max');
    eT.replaceChildren('0:12', el('i', '', '.34'));
    eS.replaceChildren(el('b', 'gold', 'Gold'));
    eM.replaceChildren(el('u'), ...['gold','silver','bronze'].map(k => el('div', 'dt', el('em', k, el('s'), el('i')))));
    eR.replaceChildren(pair('56 m', 'longest jump, a new best 789'))
  }
  // ---- which screen is on
  const pn = {settings:D.getElementById('settings'),controls:D.getElementById('controls'),pause:pz,end:D.getElementById('end')}
  const root = () => P ? pn[P] : S == 'menu' ? mn : pn[S] || null
  const stops = r => [...r.querySelectorAll('[data-f]')].filter(e => e.tabIndex >= 0)
  const armed = new Set
  // a panel higher than the window: its list scrolls between the heading and Back
  const fit = () => {
    const r = P ? pn[P] : null;
    if (!r) return;
    r.classList.remove('long');
    if (r.scrollHeight > r.clientHeight+2) r.classList.add('long')
  }
  function sync(f) {
    H.dataset.s = S;
    if (P) H.dataset.p = P; else delete H.dataset.p;
    const r = root();
    mn.inert = r !== mn;
    for (const k in pn) pn[k].inert = pn[k] !== r;
    armed.clear();
    held = null
    fit();
    if (r) {
      r.scrollTop = 0;
      const l = r.querySelector('.rl');
      if (l) l.scrollTop = 0;
      (f && r.contains(f) ? f : stops(r)[0])?.focus({preventScroll:true})
    } else D.activeElement?.blur?.()
  }
  function show(s) {
    if (s == 'play' && S != 'pause') {
      far0 = records.jump;
      far1 = 0
    }
    if (s == S && !P) return;
    const was = S;
    S = s;
    P = '';
    if (s == 'menu') foot();
    if (s == 'pause') {
      tPause = performance.now();
      paint('full')
    }
    if (s == 'end') busy = performance.now()+650;
    if (s != 'play') {
      charge(0);
      if (D.pointerLockElement) D.exitPointerLock?.()
    }
    if (s != 'play' && s != 'pause') hint(null);
    if (s != 'load' && was == 'load') {
      L?.done();
      ht.replaceChildren();
      ch.classList.remove('on', 'max');
      jN.replaceChildren();
      jn.textContent = ''
    }
    sync()
  }
  const pause = () => {
    if (S != 'play' || P) return;
    on.pause?.();
    show('pause')
  }, resume = () => {
    if (!going) act('resume', 'play')()
  }
  // ---- keyboard and gamepad move the same focus
  function move(d) {
    const r = root();
    if (!r) return;
    const s = stops(r), i = s.indexOf(D.activeElement);
    const e = s[i < 0 ? 0 : (i+d+s.length)%s.length];
    e.focus({preventScroll:true});
    e.scrollIntoView({block:'nearest'})
  }
  function side(d) {
    const e = D.activeElement, f = e?.dataset?.f;
    if (f == 'r') {
      const v = Math.min(+e.max, Math.max(+e.min, +e.value+d*e.step));
      if (v != +e.value) {
        e.value = v;
        e.oninput()
      }
    } else if (f == 'sw') {
      if (e._val() != d > 0) e._set(d > 0)
    } else if (f == 'ch') {
      const s = [...e.parentNode.children], n = s[s.indexOf(e)+d];
      n?.click()
    } else move(d)
  }
  const back = () => {
    if (P) close(); else if (S == 'pause' && performance.now()-tPause > 260) resume()
  }
  const lit = (c,v) => {
    for (const e of ct.querySelectorAll(`[data-c="${c=='ShiftRight'?'ShiftLeft':c}"]`)) e.classList.toggle('dn', v)
  }
  addEventListener('keydown', e => {
    const c = e.code;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (pad) {
      pad = false;
      if (hc) putHint()
    }
    if (S == 'play') {
      if ((c == 'Escape' || c == 'KeyP') && !e.repeat) {
        e.preventDefault();
        pause()
      }
      return
    }
    if (S == 'load' || H.classList.contains('bad')) return;
    if (going) {
      if (/^(Escape|Enter|Space|Tab|Arrow)/.test(c)) e.preventDefault();
      return
    }
    // keys still held from the ride do nothing here
    if (e.repeat && !armed.has(c)) {
      e.preventDefault();
      return
    }
    armed.add(c)
    if (P == 'controls') {
      lit(c, true);
      if (c == 'Escape' || c == 'Enter' || c == 'NumpadEnter') {
        e.preventDefault();
        if (!e.repeat) close()
      } else if (c != 'Tab') e.preventDefault();
      return
    }
    const go = {
      ArrowDown:() => move(1),KeyS:() => move(1),ArrowUp:() => move(-1),KeyW:() => move(-1),ArrowLeft:() => side(-1),
      KeyA:() => side(-1),ArrowRight:() => side(1),KeyD:() => side(1)
    }[c]
    if (go) {
      e.preventDefault();
      go()
    } else if (c == 'Escape') {
      e.preventDefault();
      if (!e.repeat) back()
    }
    else if (c == 'Enter' || c == 'NumpadEnter' || c == 'Space') {
      e.preventDefault();
      if (!e.repeat) {
        const a = D.activeElement;
        if (a?.dataset?.f !== undefined) a.click(); else if (root()) stops(root())[0]?.focus({preventScroll:true})
      }
    }
  }, true)
  addEventListener('keyup', e => {
    armed.delete(e.code);
    if (P == 'controls') lit(e.code, false);
    if (S != 'play' && e.code == 'Space') e.preventDefault()
  }, true)
  UI.addEventListener('pointermove', e => {
    if (!e.movementX && !e.movementY) return;
    const f = e.target.closest?.('[data-f],.row');
    if (!f) return;
    const t = f.dataset.f === undefined ? f.querySelector('[data-f][tabindex="0"],[data-f]:not([tabindex])') : f.dataset.f == 'ch' ? f.parentNode.querySelector('[tabindex="0"]') : f;
    if (t && t != D.activeElement) t.focus({preventScroll:true})
  })
  // a click on the picture keeps the focus
  UI.addEventListener('pointerdown', e => {
    if (S != 'play' && !e.target.closest('button,input')) e.preventDefault()
  })
  let held = null, rep = 0, tick = 0
  function poll() {
    const g = [...navigator.getGamepads?.() || []].find(x => x && x.connected);
    if (!g) return;
    const b = i => !!g.buttons[i]?.pressed, ax = g.axes[0] || 0, ay = g.axes[1] || 0
    const n = {a:b(0),b:b(1),s:b(9),u:b(12) || ay < -.6,d:b(13) || ay > .6,l:b(14) || ax < -.6,r:b(15) || ax > .6};
    if (!pad && (n.a || n.b || n.s || n.u || n.d || n.l || n.r)) {
      pad = true;
      if (hc) putHint()
    }
    // after a change of screen wait until everything is let go
    const o = held;
    held = n;
    if (!o || S == 'load' || going) return
    const t = performance.now(), hit = k => n[k] && !o[k]
    if (S == 'play') {
      if (hit('s')) pause();
      return
    }
    if (hit('s') && S == 'pause') {
      P ? close() : resume();
      return
    }
    if (hit('b')) return back()
    // on release, so that A does not become a jump at the start
    if (o.a && !n.a && o.ok) {
      D.activeElement?.click?.();
      return
    }
    n.ok = n.a && (hit('a') || o.ok)
    for (const[k,f]of[['u',() => move(-1)],['d',() => move(1)],['l',() => side(-1)],['r',() => side(1)]])
      if (n[k]) {
        if (!o[k]) {
          rep = t+380;
          f()
        } else if (t > rep) {
          rep = t+110;
          f()
        }
        break
      }
  }
  const pads = () => {
    const any = [...navigator.getGamepads?.() || []].some(Boolean);
    if (any && !tick) tick = setInterval(poll, 33);
    else if (!any && tick) {
      clearInterval(tick);
      tick = 0;
      pad = false;
      if (S == 'play') pause()
    }
  }
  addEventListener('gamepadconnected', pads);
  addEventListener('gamepaddisconnected', pads);
  pads()
  const lost = () => {
    if (ui.autoPause) pause()
  }
  D.addEventListener('pointerlockchange', () => {
    if (!D.pointerLockElement) lost()
  });
  D.addEventListener('visibilitychange', () => {
    if (D.hidden) lost()
  });
  addEventListener('blur', lost)
  const ui = {
    get seed(){return seed},get pro(){return pro},settings,records,on,autoPause:true,dip:true,get screen() {return S},get panel() {return P},
    get gamepad() {return pad},root:UI,
    set,show,finish,score,trick,toast,setGame,knows:k => seen.has(k),get goals() {return own.stunt.goals},own,jump,hint,did,charge,hud:put,
    load(p,t) {L?.go(p, t)},ready() {return(L ? L.done() : Promise.resolve()).then(() => {
      if (S == 'load') show('menu')
    })},
    error(text,{title='The ride stopped.',buttons=[['Reload',() => location.reload()]]}={}) {
      S = 'error';
      P = '';
      going = 0;
      D.exitPointerLock?.();
      sync();
      L?.say(title, text, buttons)
    },
    forget() {
      seen.clear();
      store.set('hints', []);
      records.time = records.jump = 0;
      store.set(recordKey, records);
      wipe();
      foot()
    }
  }
  foot();
  return ui
}
