// THE SOUND of the ride. Free recordings (CC0) and modelled sounds, four files with a table: assets/snd/index.json. No three.js here.
// const snd=makeSound(K);  snd.load(p=>...)            any time, best after the first picture (4 files, about 3.4 MB)
// button.onclick=()=>snd.start()                      needs a user gesture; if loading is not over yet it begins by itself when ready
// new Ride({event:(n,f,d)=>snd.event(n,f,d)})         start step jump land hit smash crash respawn trick tower finish contact; unknown names are ignored
// every frame, AFTER ride.update:  snd.update(dt,st)  st.r must be the live object of ride.js: from r.s at the moment of an event the exact time inside the frame is found
// snd.ui('hover'|'click'|'back'|'gold'|'silver'|'bronze')  snd.volume(0..1)  snd.pause() / snd.resume()  pause keeps a far, muffled ambience and the clicks; pause(true) stops the audio engine (tab hidden)
// the fall:  snd.event('contact',impulse,{what:'bike'|'body',v})   one call per blow of the tumbling bodies: impulse = jump of the body's speed in m/s, v = its speed along the ground. Without such calls the fall is guessed from st.r
// Two kinds of sound. What FLOWS (wind, tyre hiss, water) is a loop. What HITS (joints between bricks, proud bricks, treads, planks, teeth of the freehub) is fired one by one at its true metre of the wall by a small
// player in the audio thread (GRAINS below), so every place on the wall has its own sound and nothing ever repeats. Heavy blows go round the compressor and keep their weight.
// Levels are written as loudness in LUFS (every sound's own loudness stands in index.json), so a rebuilt sound keeps its place in the mix. Riding sits near -18 LUFS, flight 7-10 dB lower, a big landing 10 dB and more above the flight.
const clamp = (x,a,b) => x < a ? a : x > b ? b : x, mix = (a,b,k) => a+(b-a)*k, sm = (a,b,x) => {
    x = clamp((x-a)/(b-a), 0, 1);
    return x*x*(3-2*x)
  },
  lin = d => d < -75 ? 0 : Math.pow(10, d/20), lg = x => 20*Math.log10(Math.max(x, 1e-4)), vcurve = a => a*a*(3-2*a), TAU = Math.PI*2,
  WR = .37, WB = .62, JOINT = .196, TEETH = 36
// the hash of wall_gen.js: planks lie where they are drawn
const hs = (a,b=0,c=0) => {
  let h = Math.imul(a|0, 374761393)^Math.imul(b|0, 668265263)^Math.imul(c|0, 2246822519);
  h = Math.imul(h^h>>>13, 1274126177);
  h = Math.imul(h^h>>>15, 2654435761);
  return((h^h>>>16)>>>0)/4294967296
}
// ---------------------------------------------------------------- the player of single hits. in: Float64Array of [time,sample,gainL,gainR,rate,lowpass,hold s,decay s,out,duck]...; params f,g = clicks per second and level of the freehub
// outputs: 0 wheels and hub, 1 heavy blows, 2 a control signal that pulls the wind down for a moment under strong hits
const GRAINS = `registerProcessor('grains',class extends AudioWorkletProcessor{
static get parameterDescriptors(){return[{name:'f',defaultValue:0,automationRate:'k-rate'},{name:'g',defaultValue:0,automationRate:'k-rate'}]}
constructor(){super();const N=96;this.N=N;this.B=null;this.M=[];this.id=new Int16Array(N).fill(-1);this.v=new Float64Array(N*10);this.ph=0;this.k=0;this.d=0;this.ds=0;this.H=null;this.sd=7;
this.port.onmessage=e=>{const m=e.data;if(m.bank){this.B=m.bank;this.H=m.hub}else if(m.ping)this.port.postMessage(m.ping);else if(m.stop)this.M.length=0;else this.M.push({m,t:this.lo(m)})}}
lo(m){let t=1e99;for(let i=0;i<m.length;i+=10)if(m[i]<t)t=m[i];return t}
go(id,off,gl,gr,rate,lp,hold,dec,out){const N=this.N,V=this.v;let s=-1,b=-1;for(let i=0;i<N;i++){if(this.id[i]<0){s=i;break}const p=V[i*10];if(p>b){b=p;s=i}}const o=s*10;this.id[s]=id;V[o]=-off*rate;V[o+1]=gl;V[o+2]=gr;V[o+3]=rate;V[o+4]=lp>=19000?1:1-Math.exp(-6.2832*lp/sampleRate);V[o+5]=0;V[o+6]=hold*sampleRate;V[o+7]=Math.exp(-1/(dec*sampleRate));V[o+8]=1;V[o+9]=out}
process(_,O,P){const L0=O[0][0],R0=O[0][1],L1=O[1][0],R1=O[1][1],C=O[2][0],n=L0.length,B=this.B;if(!B)return true;const T=currentTime,E=T+n/sampleRate,M=this.M;
for(let j=0;j<M.length;j++){const w=M[j];if(w.t>=E){if(w.t>E+1)break;continue}const q=w.m;for(let i=0;i<q.length;i+=10)if(q[i]<E){const t=q[i];q[i]=1e99;if(t>T-.12){this.go(q[i+1],Math.max(0,Math.round((t-T)*sampleRate)),q[i+2],q[i+3],q[i+4],q[i+5],q[i+6],q[i+7],q[i+8]);if(q[i+9]>this.d)this.d=q[i+9]}}w.t=this.lo(q);if(w.t>1e98){M.splice(j,1);j--}}
const f=P.f[0],g=P.g[0],H=this.H;if(f>.5&&H){const st=f/sampleRate,e=this.ph+st*n;let k=Math.floor(this.ph)+1;while(k<=e){if(g>1e-5){const o=(k-this.ph)/st,z=(k%${TEETH})*3;this.sd=(this.sd*16807)%2147483647;const a=g*H[z+1]*(.86+.28*this.sd/2147483647);this.go(H[z],Math.min(n-1,Math.max(0,o+H[z+2]/st))|0,a*.66,a*.75,1,20000,1,1,0)}k++}this.ph=e;if(this.ph>${TEETH}*1e6)this.ph-=${TEETH}*1e6}
const V=this.v;for(let s=0;s<this.N;s++){const id=this.id[s];if(id<0)continue;const b=B[id],Z=b.length-1,o=s*10,L=V[o+9]?L1:L0,R=V[o+9]?R1:R0,gl=V[o+1],gr=V[o+2],r=V[o+3],a=V[o+4],dc=V[o+7];let p=V[o],z=V[o+5],h=V[o+6],e=V[o+8],i=0;if(p<0){i=Math.ceil(-p/r);p=0;if(i>=n){V[o]+=n*r;continue}}
for(;i<n;i++){const j=p|0;if(j>=Z||e<2e-4){this.id[s]=-1;break}const x=b[j]+(b[j+1]-b[j])*(p-j);z+=a*(x-z);const y=z*e;L[i]+=y*gl;R[i]+=y*gr;p+=r;if(--h<0)e*=dc}V[o]=p;V[o+5]=z;V[o+6]=h;V[o+8]=e}
const kd=Math.exp(-1/(.055*sampleRate)),ka=1-Math.exp(-1/(.0025*sampleRate));let d=this.d,D=this.ds;for(let i=0;i<n;i++){d*=kd;D+=ka*(d-D);C[i]=-D}this.d=d;this.ds=D;return true}})`
export function makeSound(K,o={}) {
  const base = o.base || 'assets/snd/', off = !!o.clock, want = o.filter || (() => true);
  let x = o.ctx || null, B = null, I = null, g = null, vol = o.volume ?? 1, go = false, paused = false, loading = null, booting = null, sd = o.seed || (Math.random()*1e9|0)
  const rnd = () => {
      sd = sd+0x6D2B79F5|0;
      let t = Math.imul(sd^sd>>>15, 1|sd);
      t = t+Math.imul(t^t>>>7, 61|t)^t;
      return((t^t>>>14)>>>0)/4294967296
    },
    rr = (a,b) => a+(b-a)*rnd(), now = () => off ? o.clock() : x.currentTime
  // ------------------------------------------------ loading: decode away from the main thread, then cut the long files into sounds
  async function fetchAll(cb) {
    const j = await(await fetch(base+'index.json')).json(), got = j.files.map(() => 0), size = j.files.map(() => 1e6);
    I = j.s;
    const b0 = {}, D = new OfflineAudioContext(2,48,48000)
    const raw = await Promise.all(j.files.map(async(f,i) => {
      const r = await fetch(base+f);
      if (!r.ok) throw new Error('sound '+f+' '+r.status);
      size[i] = +r.headers.get('content-length') || size[i];
      if (!r.body?.getReader) {
        const b = await r.arrayBuffer();
        got[i] = size[i];
        return b
      }
      const q = r.body.getReader(), P = [];
      let n = 0;
      for (;;) {
        const{done,value} = await q.read();
        if (done) break;
        P.push(value);
        n += value.length;
        got[i] = Math.min(n, size[i]);
        cb?.(.9*got.reduce((a,b) => a+b)/size.reduce((a,b) => a+b))
      }
      const u = new Uint8Array(n);
      n = 0;
      for (const p of P) {
        u.set(p, n);
        n += p.length
      }
      return u.buffer
    }))
    // the click at 0.1 s
    const N = Object.keys(I);
    let done = 0;
    for (let i = 0;i < raw.length;i++) {
      const d = await D.decodeAudioData(raw[i]);
      raw[i] = null;
      const F = d.sampleRate, c0 = d.getChannelData(0);
      let a = 0, lag = 0;
      for (let k = 0;k < .3*F;k++)
        if (Math.abs(c0[k]) > a) {
          a = Math.abs(c0[k]);
          lag = k-Math.round(.1*F)
        }
      for (const k of N) {
        const e = I[k];
        if (e[0] != i) continue;
        const n = Math.round(e[2]*F), s = Math.max(0, Math.round(e[1]*F)+lag), b = new AudioBuffer({length:n,numberOfChannels:d.numberOfChannels,sampleRate:F});
        for (let c = 0;c < d.numberOfChannels;c++) {
          const S = d.getChannelData(c), O = b.getChannelData(c);
          O.set(S.subarray(s, Math.min(S.length, s+n)));
          if (e[4]) {
            const w = Math.round(.02*F);
            for (let q = 0;q < w;q++) {
              const u = (q+1)/w;
              O[n-w+q] = O[n-w+q]*(1-u)+S[s-w+q]*u
            }
          }
        }
        b0[k] = b;
        if (++done%6 == 0) {
          cb?.(.9+.1*done/N.length);
          await new Promise(r => setTimeout(r, 0))
        }
      }
    }
    B = b0;
    cb?.(1)
  }
  const load = cb => loading || (loading = fetchAll(cb).then(() => {
    if (go) boot();
    return true
  }))
  // ------------------------------------------------ the desk
  // filters and pans once per 128 samples: a third of the cost
  const kr = (...a) => {
    for (const p of a)
      try{p.automationRate = 'k-rate'}catch{}
  }
  const gain = (v=1) => {
      const q = x.createGain();
      q.gain.value = v;
      return q
    },
    filt = (t,f,q=.6,G=0) => {
      const b = x.createBiquadFilter();
      b.type = t;
      b.frequency.value = f;
      b.Q.value = q;
      b.gain.value = G;
      kr(b.frequency, b.Q, b.gain, b.detune);
      return b
    },
    pan = v => {
      const p = x.createStereoPanner();
      p.pan.value = v;
      kr(p.pan);
      return p
    },
    dly = t => {
      const d = x.createDelay(2);
      d.delayTime.value = t;
      return d
    }
  const set = (p,v,k=.04) => {
    const l = p._v;
    if (l !== undefined && Math.abs(v-l) <= Math.abs(l)*.012+1e-5) return;
    p._v = v;
    p.setTargetAtTime(v, now(), k)
  }
  const BANK = ['hub','jnt','brk','stp','brd','slap','ping','clt'], ID = {}, CNT = {}
  function boot() {
    if (booting || !B) return booting;
    if (!x)
      x = new(window.AudioContext || window.webkitAudioContext)({latencyHint:'interactive',sampleRate:48000});
    if (!off && x.state != 'running') x.resume();
    return booting = build().catch(e => console.warn('sound', e.message))
  }
  async function build() {
    let node = null
    if (x.audioWorklet && !o.noworklet)
      try{
        const u = URL.createObjectURL(new Blob([GRAINS],{type:'text/javascript'}));
        await x.audioWorklet.addModule(u);
        URL.revokeObjectURL(u);
        node = new AudioWorkletNode(x,'grains',{numberOfInputs:0,numberOfOutputs:3,outputChannelCount:[2,2,1]})
      }catch(e){node = null}
    const q = {};
    g = null;
    const h = q;
    h.vol = gain(0)
    // the bed goes through a slow, gentle compressor; blows go round it (6 ms later, as late as the compressor is) and meet only the soft ceiling at -0.4 dB
    const c = x.createDynamicsCompressor();
    c.threshold.value = -13;
    c.knee.value = 10;
    c.ratio.value = 3;
    c.attack.value = .014;
    c.release.value = .22;
    const mk = gain(o.makeup ?? .75), cl = x.createWaveShaper(), W = new Float32Array(4097);
    for (let i = 0;i < 4097;i++) {
      const u = i/2048-1, a = Math.abs(u)*3;
      W[i] = Math.sign(u)*(a < .62 ? a : .62+.335*Math.tanh((a-.62)/.335))
    }
    cl.curve = W;
    cl.oversample = '2x';
    const pre = gain(1/3)
    h.sum = gain(1);
    h.mix = gain(1);
    h.mix.connect(c).connect(mk).connect(h.sum);
    h.sum.connect(pre).connect(cl).connect(h.vol).connect(o.out || x.destination)
    // dw: wind and mountains, dk: the bike; a landing or the bell pulls them down
    const bus = (n,to) => {
      const b = h[n] = gain();
      b.connect(to);
      return b
    };
    h.dw = gain();
    h.dk = gain();
    h.dw.connect(h.mix);
    h.dk.connect(h.mix)
    h.eq = filt('peaking', 1500, .55, -4);
    h.eqd = gain();
    h.eq.connect(h.eqd).connect(h.dw);
    bus('air', h.eq);
    h.ambF = filt('lowpass', 18000, .4);
    h.ambF.connect(h.dw);
    bus('amb', h.ambF);
    h.nt = filt('peaking', 3700, .75, 0);
    h.nt.connect(h.dk);
    bus('bike', h.nt);
    bus('clk', h.dk);
    bus('fx', h.mix);
    bus('ui', h.mix);
    bus('hit', h.sum);
    const hd = dly(.006);
    h.hin = gain();
    h.hin.connect(hd).connect(h.hit)
    if (node) {
      h.node = node;
      node.connect(h.clk, 0);
      node.connect(h.hin, 1);
      node.connect(h.eqd.gain, 2)
    }
    h.hubF = node ? node.parameters.get('f') : null;
    h.hubG = node ? node.parameters.get('g') : null
    // towers: one convolver, fed only while a vault is near. Clicks and blows ring in it, the hiss of the tyres hardly
    h.rev = gain(0);
    h.conv = x.createConvolver();
    h.conv.normalize = false;
    h.conv.buffer = B.ir;
    h.wet = gain(.135);
    h.conv.connect(filt('highpass', 250, .5)).connect(h.wet).connect(h.sum);
    const rb = gain(.30);
    h.bike.connect(rb).connect(h.rev);
    h.clk.connect(h.rev);
    h.fx.connect(h.rev);
    const rh = gain(.62);
    h.hin.connect(rh).connect(h.rev);
    h.revOn = off;
    if (off) h.rev.connect(h.conv)
    // the stone sides of the walkway throw the sound of the wheels back, crenel by crenel
    h.side = [-1,1].map(s => {
      const d = dly(s < 0 ? .0118 : .0093), f = filt('lowpass', 3400, .3), e = filt('highpass', 260, .3), a = gain(0);
      h.bike.connect(d);
      h.clk.connect(d);
      d.connect(f).connect(e).connect(a).connect(pan(s*.85)).connect(h.dk);
      return a
    })
    // the ridges answer to everything loud
    // far: the crow, answered by the slopes
    h.echo = gain(0);
    for (const[t,a,f,p]of[[.71,.20,1500,-.7],[1.34,.13,950,.7],[1.93,.07,650,-.2]]) {
      const d = dly(t), l = filt('lowpass', f, .3), e = filt('highpass', 150, .3);
      h.echo.connect(d).connect(l).connect(e).connect(gain(a)).connect(pan(p)).connect(h.mix)
    }
    h.fx.connect(h.echo);
    h.hin.connect(h.echo);
    h.far = gain(.55);
    h.far.connect(h.amb);
    h.far.connect(h.echo)
    // loops: source -> low-pass -> gain -> pan
    h.L = {};
    const L = (n,b,f=20000,p=0,off0=rnd(),k=n) => {
      if (!B[n]) return;
      const s = x.createBufferSource();
      s.buffer = B[n];
      s.loop = true;
      const F = filt('lowpass', f, .3), a = gain(0), P = pan(p);
      a.gain._v = 0;
      s.connect(F).connect(a).connect(P);
      const l = h.L[k] = {n:k,s,F,a,P,b:h[b],lu:I[n][3],v:I[n][5] || 1,on:false,z:0,ok:want(n)};
      if (off) {
        P.connect(l.b);
        l.on = true
      }
      s.start(now(), off0*B[n].duration)
    }
    L('ear', 'air', 6000);
    L('buf', 'air', 900);
    L('flap', 'air', 5200);
    L('mount', 'amb');
    L('mount', 'amb', 900, .3, .5, 'mount2');
    L('leaves', 'amb', 9000);
    L('brook', 'amb', 9000);
    L('lap', 'amb', 9000);
    L('flag', 'amb', 4000)
    for (const n of['bed0','bed1','bed2','bed3','grit','plank','rattle','thrum','chain','pads','squeal','skid','scrape']) L(n, 'bike')
    // voices for longer single sounds
    h.V = {};
    for (const[b,n]of[['bike',8],['fx',7],['amb',7],['far',2],['hin',14],['ui',3]])
      h.V[b] = Array.from({length:n}, () => {
        const f = filt('lowpass', 18000, .3), a = gain(0), p = pan(0);
        f.connect(a).connect(p).connect(h[b]);
        return{f,a,p,end:0,src:null}
      })
    // the bank of the grain player: every number of a family is one sample
    const bank = [];
    for (const p of BANK) {
      let i = 0;
      for (const k of Object.keys(I).filter(k => k.startsWith(p) && /^\d+$/.test(k.slice(p.length))).sort()) {
        ID[p+i] = bank.length;
        bank.push(want(k) ? B[k].getChannelData(0).slice() : new Float32Array(8));
        LU[bank.length-1] = I[k][3];
        NAME[bank.length-1] = k;
        i++
      }
      CNT[p] = i
    }
    const H = new Float64Array(TEETH*3);
    for (let i = 0;i < TEETH;i++) {
      H[i*3] = ID['hub'+(hs(i, 3)*CNT.hub|0)];
      H[i*3+1] = clamp(1+.24*Math.sin(i/TEETH*TAU)+(hs(i, 5)-.5)*.5, .45, 1.5);
      H[i*3+2] = (hs(i, 9)-.5)*.05
    }
    h.H = H;
    if (node) node.port.postMessage({bank,hub:H})
    g = h;
    if (o.festival) h.score = o.festival(x,h.mix,o.clockTime)
    g.vol.gain.setTargetAtTime(vcurve(vol), now(), off ? .01 : .5);
    S.tn = now();
    S.birdT = now()+.6;
    S.crowT = now()+rr(4, 9);
    S.chimeT = now()+rr(2, 6);
    S.breT = now()+2;
    if (paused) hush(1)
  }
  const LU = [], NAME = []
  // level of a loop in LUFS, its rate and brightness
  const lv = (n,d,k=.05,rate=0,lp=0) => {
    const l = g.L[n];
    if (!l) return;
    const a = l.ok ? lin(d-l.lu) : 0;
    if (a <= 0 && !l.on && !off) return;
    if (!l.on) {
      l.P.connect(l.b);
      l.on = true
    }
    l.z = a <= 0 ? l.z+1 : 0;
    if (l.z > 90 && !off) {
      l.P.disconnect();
      l.on = false;
      return
    }
    set(l.a.gain, a, k);
    if (rate) set(l.s.playbackRate, rate, .03);
    if (lp) set(l.F.frequency, clamp(lp, 60, 20000), .05)
  }
  // a longer single sound: L loudness, t time, r rate, p pan, lp low-pass, d cut after d seconds
  const play = (n,b,L,{t=now(),r=1,p=0,lp=18000,d=0}={}) => {
    const e = I[n];
    if (!e || L < -62) return null;
    const P = g.V[b];
    let v = P[0];
    for (const q of P) {
      if (q.end <= t) {
        v = q;
        break
      }
      if (q.end < v.end) v = q
    }
    const du = d ? Math.min(d*1.8, e[2]/r) : e[2]/r;
    if (v.end > t) {
      v.a.gain.cancelScheduledValues(t);
      v.a.gain.setTargetAtTime(0, t, .002);
      t += .008;
      try{v.src.stop(t)}catch{}
    }
    const a = lin(L-e[3]);
    v.end = t+du+.02;
    if (!want(n)) return null;
    v.a.gain.cancelScheduledValues(t);
    v.a.gain.setValueAtTime(a, t);
    if (d) v.a.gain.setTargetAtTime(0, t+d*.6, d*.22);
    v.f.frequency.cancelScheduledValues(t);
    v.f.frequency.setValueAtTime(clamp(lp, 80, 20000), t);
    v.p.pan.cancelScheduledValues(t);
    v.p.pan.setValueAtTime(clamp(p, -1, 1), t);
    const s = x.createBufferSource();
    s.buffer = B[n];
    s.playbackRate.value = r;
    s.connect(v.f);
    s.start(t);
    s.stop(t+du+.015);
    v.src = s;
    return v
  }
  const one = (n,k) => {
      let i;
      do i = rnd()*k|0;while(k > 1 && i === S.last[n]);
      S.last[n] = i;
      return n+i
    },
    two = (n,k) => {
      const q = one(n, k), i = +q.slice(n.length);
      return n+(i < 10 ? '0' : '')+i
    }
  // a short hit. id from ID or a family name; hit=1 round the compressor; k = how much it pushes the wind down (0..1); d = length at high speed
  const Q = new Float64Array(10*160);
  let nQ = 0
  const grain = (f,L,t,{r=1,p=0,lp=20000,d=1,k=0,hit=0,i=-1}={}) => {
    if (!CNT[f] || L < -66) return;
    let q = i < 0 ? rnd()*CNT[f]|0 : i%CNT[f];
    if (i < 0 && q === S.last[f]) q = (q+1)%CNT[f];
    S.last[f] = q;
    const id = ID[f+q], a = lin(L-LU[id]), th = (clamp(p, -1, 1)+1)*Math.PI/4;
    if (!g.node) {
      const b = hit ? 'hin' : 'bike';
      if (rnd() < .5 || hit) play(NAME[id], b, L+(hit ? 0 : 2), {t,r,p,lp,d:d < .3 ? d : 0});
      return
    }
    if (nQ >= Q.length) return;
    Q[nQ] = t;
    Q[nQ+1] = id;
    Q[nQ+2] = a*Math.cos(th);
    Q[nQ+3] = a*Math.sin(th);
    Q[nQ+4] = r;
    Q[nQ+5] = lp;
    Q[nQ+6] = d*.55;
    Q[nQ+7] = d*.20;
    Q[nQ+8] = hit;
    Q[nQ+9] = k*.32;
    nQ += 10
  }
  const flush = () => {
    if (nQ && g.node) g.node.port.postMessage(Q.slice(0, nQ));
    nQ = 0
  }
  // pull a bus down: at t by d dB, hold s, back over r
  const dip = (b,t,d,hold,rel) => {
    const p = g[b].gain;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(lin(-d), t, .005);
    p.setTargetAtTime(1, t+hold, rel)
  }
  // ------------------------------------------------ state
  const S = {
    last:{},tn:0,dt:1/60,birdT:0,crowT:0,chimeT:0,breT:0,brk:0,ps:null,pwr:0,pcr:0,vw:0,cps:0,sf:.25,sr:.25,sqT:0,
    eff:0,in:0,tail:0,plank:0,hop:[0,0],hopD:[.05,.05],far:[],side:1,T:0,look:0,wob:0,amb:0,hg:99,tt:9,up:0,
    cr:null,scr:0,quiet:0,held:0,pf:[null,null]
  }
  const gust = t => .5+.26*Math.sin(t*.37+1.3)+.17*Math.sin(t*.83+Math.sin(t*.21)*2)+.10*Math.sin(t*1.9+.7)
  // ------------------------------------------------ timber: the very planks that wall_wood.js draws
  const WOOD = [], lay = R => {
    const E = [];
    let s = 0, i = 0;
    while (s < R.l-.05) {
      E.push([s,hs(i, 7),i]);
      s = Math.min(R.l, s+.14+.13*hs(i, R.l*10|0, 1));
      i++
    }
    WOOD.push({x:R.x,z:R.z,fx:Math.sin(R.h),fz:-Math.cos(R.h),l:R.l,w:R.w,s:R.s,E,y0:R.y0,g:R.g,rise:R.rise,cv:R.curve})
  }
  K.RAMPS.forEach(lay)
  K.BRIDGES.forEach((q,b) => {
    const dx = q.x1-q.x0, dz = q.z1-q.z0, l = Math.hypot(dx, dz), E = [];
    let s = 0, i = 0;
    while (s < l-.04) {
      E.push([s,hs(i, b, 7),i]);
      s = Math.min(l, s+.15+.08*hs(i, b, 1));
      i++
    }
    WOOD.push({x:q.x0,z:q.z0,fx:dx/l,fz:dz/l,l,w:q.w,s:null,E,y0:q.y0,g:(q.y1-q.y0)/l,rise:0,cv:1})
  })
  const FIX = WOOD.length;
  let laid = K.RAMPS;
  const onWood = (r,u) => {
      // the ramps of the course that is ridden now
      if (o.ride && o.ride.ramps !== laid) {
        laid = o.ride.ramps;
        WOOD.length = FIX;
        for (const q of laid) if (q.kind) lay(q)
      }
      for (const q of WOOD) {
        const dx = r.x-q.x, dz = r.z-q.z;
        if (Math.abs(dx)+Math.abs(dz) > 60) continue;
        const f = dx*q.fx+dz*q.fz, l = -dx*q.fz+dz*q.fx;
        if (f > -.7 && f < q.l+.7 && Math.abs(l) < q.w/2+.1) {
          const e = q.y0+q.g*f+q.rise*Math.pow(clamp(f/q.l, 0, 1), q.cv);
          if (Math.abs(r.y-e) < .55) {
            u.q = q;
            u.f = f;
            return u
          }
        }
      }
      return null
    },
    UW = {q:null,f:0}
  const river = K.HOME.zone('gap3'), lakeS = K.HOME.zone('land3').b, P0 = {}, FAR = o.birds ?? 1
  function update(dt,st) {
    if (!g || dt <= 0) return;
    const t = now(), r = st.r, s = st.s || 0, menu = st.mode == 'menu' || !r;
    S.T += dt;
    S.mode = st.mode;
    g.score?.update((o.music?.() ?? true) && go && !paused && st.mode === 'play')
    S.dt = dt;
    const play_ = !menu && !paused && st.mode != 'pause', v = play_ ? r.v : 0, air = play_ ? r.air : 0, crash = play_ ? r.crash : 0, cam = st.cam;
    S.r = r
    // the clock of the hits: runs with the picture, follows the audio clock softly, so uneven frames do not limp in the rhythm
    if (off) S.tn = t; else {
      const e = t+.010-S.tn;
      if (Math.abs(e) > .06) S.tn = t+.010; else S.tn += e*.10
    }
    const t0 = S.tn;
    S.tn += dt
    // how deep inside a tower
    let w = 0, tw = null;
    for (const q of K.TOWERS)
      if (s > q.s0-3 && s < q.s1+3) {
        w = sm(q.s0-.9, q.s0+1.7, s)*(1-sm(q.s1-1.7, q.s1+1.0, s));
        tw = q
      }
    if (menu) w = 0;
    S.in = w
    if (w > 0) {
      S.tail = t+2.5;
      if (!g.revOn) {
        g.rev.connect(g.conv);
        g.revOn = true
      }
    } else if (g.revOn && !off && t > S.tail) {
      g.rev.disconnect(g.conv);
      g.revOn = false
    }
    set(g.rev.gain, w*(tw?.kind == 'ruin' ? .55 : 1), .03);
    S.eff = Math.max(0, S.eff-dt*.05)
    if (!paused) {
      set(g.air.gain, 1-.72*w, .035);
      set(g.bike.gain, play_ ? 1-.16*w : 0, .05);
      set(g.clk.gain, play_ ? 1 : 0, .05);
      set(g.fx.gain, 1, .05);
      set(g.hit.gain, 1, .05);
      set(g.echo.gain, play_ && !w ? 1 : menu ? .8 : 0, .1)
    }
    // ---------------- flight: silence first. How long since the lip, how long until the ground
    if (air) {
      const h = r.hgt;
      if (h < 60 && S.hg < 60) {
        const c = (S.hg-h)/dt;
        if (c > .5) S.tt += (h/c-S.tt)*.5; else S.tt = 9
      }
      S.hg = h
    } else {
      S.hg = 99;
      S.tt = 9
    }
    const vz = Math.abs(r?.vy || 0), long = air ? sm(.12, .5, r.airT) : 0, open = air ? sm(.30, 1.5, r.airT) : 0, near = air && r.airT > .45 ? 1-sm(.05, .34, S.tt) : 0
    const up = air ? -15.5+9.5*open*sm(4, 17, vz)-3*near : 0, wasUp = S.up;
    S.up = up
    S.amb += ((menu ? 0 : -4-3.5*long-2*near+(st.mode == 'end' ? 5 : 0))-S.amb)*(1-Math.exp(-dt*(air ? 7 : 3)));
    if (!paused) {
      set(g.amb.gain, lin(S.amb)*(1-.80*w), .05);
      set(g.ambF.frequency, mix(18000, 900, Math.sqrt(w)), .05)
    }
    // ---------------- mountain
    const G = gust(S.T), ru = K.ruin(clamp(s, 0, K.LEN-1)), high = clamp((K.axisY(clamp(s, 0, K.LEN-1))-K.LAKE)/310, 0, 1), mv = menu ? -2.5 : -4*sm(6, 18, v)*(1-long)
    lv('mount', -33+5*G+3*high+mv, .3, mix(.9, 1.06, G), 2600+2600*G);
    lv('mount2', -37+6*gust(S.T*.7+40)+3*high+mv, .3, .83, 1500);
    lv('leaves', -40+10*gust(S.T-1.4)+4*ru+mv, .2, mix(.92, 1.1, G), 5200+4200*G);
    set(g.L.leaves.P.pan, .55*Math.sin(S.T*.23), .3)
    const dy = cam.y-K.LAKE, dr = K.ROUTE !== K.HOME ? 1e3 : Math.hypot(s-(river.a+river.b)/2, dy);
    lv('brook', dr < 170 ? -24-17*Math.log10(Math.max(1, dr/22)) : -99, .2, 1, clamp(9500*30/dr, 900, 9500));
    const dl = K.ROUTE !== K.HOME ? 1e3 : Math.max(0, lakeS+40-s);
    lv('lap', dl < 240 ? -29-dl*.075+(st.mode == 'end' ? 3 : 0) : -99, .3, 1, clamp(8000-dl*28, 900, 8000))
    let fl = 1e9, fs = 0;
    for (const q of K.TOWERS) {
      const d = Math.hypot(s-(q.id == 'T6' ? q.s1-4 : q.sm), 7)*(q.id == 'T6' ? .5 : 1.25);
      if (d < fl) {
        fl = d;
        fs = q.id == 'T6' ? 1 : 0
      }
    }
    lv('flag', fl < 70 ? -22-17*Math.log10(Math.max(1, fl/7))-12*sm(7, 13, v) : -99, .15, fs ? .86 : 1.08, clamp(4600*14/fl, 500, 5000))
    if (!paused) {
      if (t > S.birdT && FAR) bird(t, menu, cam, v);
      if (t > S.crowT && FAR) {
        S.crowT = t+(menu ? rr(16, 34) : rr(18, 38));
        const p = rr(.35, .8)*(S.side = -S.side);
        play(one('crow', 4), 'far', (menu ? -29 : -25)+rr(-3, 1.5), {p,r:rr(.94, 1.05),lp:rr(1900, 3000)})
      }
      if (t > S.chimeT) {
        S.chimeT = t+rr(4, 9)/(.6+G);
        const d = K.ROUTE !== K.HOME ? 1e3 : Math.min(Math.abs(s-K.TOWERS[4].sm), Math.abs(s-K.FINISH));
        if (d < 45 && !w && v < 10)
          play(one('chime', 2), 'amb', -25-d*.15, {p:rr(-.5, .5),r:rr(.95, 1.06)})
      }
    }
    for (let i = S.far.length;i--;) {
      const q = S.far[i];
      if (q.v.end < t || q.v.src !== q.src) {
        S.far.splice(i, 1);
        continue
      }
      place(q, cam, r, .05)
    }
    if (!play_) {
      for (const n in g.L)
        if (g.L[n].b !== g.amb) lv(n, -99, .12);
      hub(0, -99);
      S.ps = null;
      flush();
      return
    }
    // ---------------- motion of the parts
    const ds = S.ps === null ? 0 : s-S.ps;
    const wr = S.ps === null ? v : clamp((r.wr-S.pwr)/dt*WR, 0, 40), cp = S.ps === null ? 0 : clamp((r.crank-S.pcr)/dt/TAU, 0, 3);
    S.vw += (wr-S.vw)*(1-Math.exp(-dt*22));
    S.cps += (cp-S.cps)*(1-Math.exp(-dt*12));
    S.pwr = r.wr;
    S.pcr = r.crank
    const gr = air || crash ? 0 : 1, sc = clamp(s, 0, K.LEN-.1), zn = K.zoneAt(sc), wd = gr ? onWood(r, UW) : null, q = wd ? 1 : 0, stair = gr && zn.kind == 's' && !q ? 1 : 0;
    S.plank = q;
    const V18 = Math.log10(Math.max(v, .3)/18)
    // wind in the ears: grows with speed, opens at the top, leans to the ear that meets it when the head turns. Below 22 m/s it stays under the tyres
    const lk = (r.look || 0)+(r.steer || 0)*.3, dlk = Math.abs(lk-S.look)/dt;
    S.look = lk;
    S.wob += (clamp(dlk*.25, 0, 1)-S.wob)*(1-Math.exp(-dt*6));
    const hd = Math.sin(clamp(lk, -1.5, 1.5)), fast = sm(19, 28, v), ka = air ? (r.airT < .2 ? .022 : .10) : .035
    lv('ear', v > .8 ? -29+24*V18+3.5*fast+up+1.6*(G-.5)+1.5*S.wob : -99, ka, clamp(.82+v*.011, .8, 1.25), air ? mix(560, 2400+v*330, open) : clamp(700+v*v*16+v*160, 500, 15000));
    set(g.L.ear.P.pan, -.42*hd, .06);
    set(g.eq.gain, air ? -1 : -5+3*fast, .08)
    lv('buf', v > 3 ? -32+26*V18+3.5*fast+5*Math.abs(hd)+4*S.wob+up*.8+2*(gust(S.T*2.3)-.5) : -99, ka, clamp(.7+v*.02, .7, 1.4), 500+v*45);
    set(g.L.buf.P.pan, .35*hd, .06)
    lv('flap', v > 4 ? -33+20*V18+(air ? -7+11*open*sm(3, 15, vz)-4*near : 0) : -99, ka, clamp(.55+v*.027, .6, 1.45), 2600+v*190)
    breathe(t, air, crash)
    // ---------------- wheels on the ground: the hiss is a loop near its own speed, every joint and every proud brick is a hit at its own metre
    const c1 = sm(4, 7, v), c2 = sm(10, 14, v), c3 = sm(19, 24, v), H = Math.PI/2, mv0 = lg(sm(.15, 1.6, v)),
      R = gr ? -28+(v > 9 ? 7.5 : 5)*Math.log10(Math.max(v, .3)/(v > 9 ? 18 : 18*1.75))+(v > 9 ? 0 : 0)+mv0-(q ? 9 : 0)-(stair ? 8 : 0) : -99,
      k0 = gr ? .018 : .012, lpR = 2600+v*420
    lv('bed0', R+lg(Math.cos(c1*H)), k0, clamp(v/3, .1, 2), lpR);
    lv('bed1', R+lg(Math.sin(c1*H)*Math.cos(c2*H)), k0, clamp(v/8, .45, 1.7), lpR);
    lv('bed2', R+lg(Math.sin(c2*H)*Math.cos(c3*H)), k0, clamp(v/16, .6, 1.45), lpR);
    lv('bed3', R+lg(Math.sin(c3*H)), k0, clamp(v/25, .75, 1.2), lpR)
    const dirt = ru*(1-stair*.4)*(1-q);
    lv('grit', gr && dirt > .06 ? -27.5+13*V18+mv0+lg(Math.min(1, dirt*1.25)) : -99, .06, clamp(v/14, .55, 1.6), 3000+v*330);
    lv('plank', q ? -32+9*V18+mv0 : -99, .012, clamp(.8+v*.012, .8, 1.2), 1200)
    lv('rattle', gr && r.rough > .4 ? -33+13*V18+lg(sm(.4, 1, r.rough)) : -99, .03, clamp(.8+v*.014, .8, 1.25), 7500);
    lv('thrum', stair ? -29+16*V18+mv0 : -99, .03, clamp(.7+v*.018, .7, 1.25), 400)
    if (gr && ds > 0 && ds < 4)
      for (let k = 0;k < 2;k++) {
        const e = k ? -WB : WB;
        if (wd) planks(wd, e, k, ds, dt, t0, v); else if (!stair && !(k && r.skid > .6)) bricks(S.ps+e, s+e, k, r, ds, dt, t0, v, ru, w)
      }
    // ---------------- freehub: ticks whenever the wheel runs faster than the legs. The signature of the ride: the ring never changes, only the rate
    if (crash) {
      S.spin = (S.spin ?? v)*Math.exp(-dt*.7);
      hub(S.spin, -31)
    } else {
      S.spin = undefined;
      const vw = S.vw, co = (r.pedal < .06 || air) && vw > .25;
      set(g.nt.gain, co ? -5 : 0, .10);
      hub(vw, co ? -27+1*sm(12, 5, vw)+(air ? -3.5+1.6*(1-open)-1.5*near : 0)+lg(sm(.25, 1, vw)) : -99)
    }
    lv('chain', S.cps > .12 && r.pedal > .04 ? -27.5+lg(sm(.04, .6, r.pedal))+3*sm(10, 3, v) : -99, .03, clamp(S.cps/1.2, .35, 1.9))
    if (r.pedal > .4) S.eff = Math.min(.75, S.eff+dt*.10)
    // ---------------- brakes: dry pads, rubbing once per turn of the disc; the note only when hard or nearly standing
    const bk = gr && v > .4 ? r.brake : 0, tn = 1+.38*Math.sin(r.wf || 0);
    lv('pads', bk > .08 ? -29+lg(bk)+lg(sm(.3, 4, v))+lg(tn) : -99, .018, clamp(.86+v*.012, .86, 1.15));
    const sq = bk*Math.max(sm(4.2, 2.2, v), .55*sm(.85, .98, bk)*sm(7, 12, v)*(.5+.5*Math.sin(S.T*1.1+2)));
    S.sq = (S.sq || 0)+(sq-(S.sq || 0))*(1-Math.exp(-dt*7));
    lv('squeal', S.sq > .12 ? -31+lg(S.sq)+lg(1+.30*Math.sin((r.wf || 0)+1)) : -99, .018, 1+.006*Math.sin(S.T*2.1))
    lv('skid', gr && r.skid > .05 ? -16.5+lg(r.skid)+6*V18+2 : -99, .03, clamp(.72+v*.022, .7, 1.3), 2200+v*300)
    // ---------------- bar and glove along the parapet; the bike sliding after a fall
    let sr = 0;
    if (gr && !q) {
      const sg = r.t < 0 ? -1 : 1, ph = K.parapet(sc, sg), ex = Math.abs(r.t)+.36+.035-K.half(sc, sg);
      if (ph > .22 && ex > 0 && v > 1) sr = sm(0, .03, ex)
    }
    if (sr > S.scr) S.scr += (sr-S.scr)*(1-Math.exp(-dt*40)); else S.scr += (sr-S.scr)*(1-Math.exp(-dt*14))
    if (crash) fall(dt, t0, r, v);
    const sl = S.cr ? S.cr.sl : 0;
    lv('scrape', Math.max(S.scr, sl) > .03 ? -22+lg(Math.max(S.scr, sl))+9*Math.log10(Math.max(v, 1)/12)+(crash ? 1.5 : 0) : -99, .02, clamp(.72+v*.022, .7, 1.25)*(crash ? .86 : 1), 2500+v*330);
    set(g.L.scrape.P.pan, crash ? .2 : .55*(r.t < 0 ? -1 : 1), .05)
    // parapets beside the wheels
    for (let i = 0;i < 2;i++) {
      const sg = i ? 1 : -1, ph = K.parapet(clamp(s, 0, K.LEN-1), sg), nr = 1-clamp(Math.abs(K.half(clamp(s, 0, K.LEN-1), sg)-sg*r.t)/4.5, 0, .85);
      let a = ph > 5 ? .50 : ph > .2 ? .70*Math.min(1, ph) : 0;
      if (!i && ph > .6 && ph < 5 && ((s+K.OPEN/2)%K.MERLON+K.MERLON)%K.MERLON < K.OPEN) a *= .35;
      set(g.side[i].gain, a*nr*.62, .014)
    }
    // dampers and small stones
    const vf = (r.sf-S.sf)/dt, vr = (r.sr-S.sr)/dt;
    S.sf = r.sf;
    S.sr = r.sr;
    if (gr && !stair && r.landT > .4 && Math.max(vf, vr) > 3.2 && t > S.sqT) {
      S.sqT = t+.34;
      play(one('squish', 3), 'bike', -29+clamp(Math.max(vf, vr)-3, 0, 8)*1.1, {r:rr(.92, 1.15),p:vf > vr ? -.08 : .08})
    }
    if (gr && ru > .2 && v > 5 && rnd() < dt*ru*2.6)
      grain('ping', rr(-33, -24), t0+rnd()*dt, {p:rr(-.4, .4),r:rr(.85, 1.25)})
    // the mouths of the towers and the trees of the ruins rush past
    if (ds > 0 && ds < 4 && !air)
      for (const p of K.TOWERS) {
        if (S.ps < p.s0 && s >= p.s0 && p.id != 'T1') play('whoosh', 'fx', -20+12*V18, {r:clamp(.7+v*.02, .7, 1.25)});
        if (S.ps < p.s1 && s >= p.s1) play('back', 'fx', -22+12*V18, {r:clamp(.75+v*.02, .7, 1.3)})
      }
    if (ds > 0 && ds < 4)
      for (const p of K.OBST)
        if (S.ps < p.s && s >= p.s && Math.abs(p.t-r.t) < 2.6 && p.h > .7 && v > 5)
          play('swish', 'fx', -21+13*V18, {p:clamp((p.t-r.t)*.6, -.9, .9),r:rr(.85, 1.05),lp:5000})
    // one far voice in the middle of a long flight
    if (air && r.airT > .55 && !S.held && FAR && r.hgt > 4) {
      S.held = 1;
      S.birdT = t+rr(.05, .4)
    } else if (!air) S.held = 0
    S.ps = s;
    S.v = v;
    flush()
  }
  // joints between the bricks under one wheel, from a to b metres. The lane of the wheel picks the brick: another line, another sound
  function bricks(a,b,k,r,ds,dt,t0,v,ru,w) {
    let i = Math.floor(a/JOINT)+1;
    const e = Math.floor(b/JOINT);
    if (e-i > 14) return;
    const lane = Math.floor(r.t/.385+(k ? .08 : 0)), pn = clamp(r.t*.10, -.3, .3)+(k ? .07 : -.07),
      L0 = -41.5+5*Math.min(0, Math.log10(Math.max(v, .4)/6)*2)-1*sm(14, 26, v)-(w ? 2 : 0),
      d = clamp(.5/Math.max(v, 2), .020, .042)
    for (;i <= e;i++) {
      const t = t0+(i*JOINT-a)/ds*dt+(hs(i, lane, 23)-.5)*.026/Math.max(v, 3), h = hs(i, lane, 11), q = hs(i, lane, 13), pr = .05+.09*ru, m = -5+15*h*h*h+2*ru*h;
      if (q < pr) {
        const z = Math.pow(q/pr, 2.2), L = -29.5+13.5*z+6*Math.min(0, Math.log10(Math.max(v, .5)/7)*2)+2*sm(9, 24, v)-1.5*ru-(w ? 2.5 : 0)-1.5;
        grain('brk', L, t, {i:hs(i, lane, 17)*99|0,r:(k ? .84 : 1.06)*(.94+.12*h),p:pn,lp:3600+v*300,d:clamp(1.3/Math.max(v, 2), .045, .11),k:z*.8*sm(6, 14, v)});
        if (z > .75 && v > 9 && k && hs(i, lane, 19) < .5) grain('slap', L-9, t+.006, {p:.06,r:.9+.25*h,d:.12})
      }
      else
        grain('jnt', L0+m, t, {r:(k ? .86 : 1.05)*(.92+.16*h),p:pn,lp:2600+v*230,d})
    }
  }
  // planks: a knock for every board, some of them loose
  function planks(W,e,k,ds,dt,t0,v) {
    const f1 = W.f+e, f0 = f1-ds, E = W.q.E;
    for (const[f,h,i]of E) {
      if (f <= f0 || f > f1) continue;
      const t = t0+(f-f0)/ds*dt, loose = h < .17,
        L = -30.5+9*(hs(i, 3, k)-.5)+6*Math.min(0, Math.log10(Math.max(v, .5)/8)*2)-1.5*sm(9, 20, v)+(loose ? 9 : 0),
        p = {i:h*997|0,r:(k ? .90 : 1.04)*(.94+.12*hs(i, 5)),p:k ? .07 : -.07,lp:4200+v*300,d:clamp(1.6/Math.max(v, 2), .05, .13),k:loose ? .6 : .2};
      grain('brd', L, t, p);
      if (loose)
        grain('brd', L-3, t+clamp(.35/Math.max(v, 4), .014, .05), {...p,i:p.i+5,r:p.r*1.13})
    }
    if (W.q.rise && f0 < W.q.l && f1 >= W.q.l)
      grain('brd', k ? -17 : -19.5, t0+(W.q.l-f0)/ds*dt, {r:k ? .72 : .86,p:0,k:.7,d:.16})
  // the last board kicks at the lip
  }
  // the freehub: v = rim speed of the wheel, L = loudness of the whole stream at 17 m/s
  function hub(v,L) {
    if (!g) return;
    const f = v/WR/TAU*TEETH, on = L > -80 && f > .5 && want('hub00');
    if (g.node) {
      set(g.hubF, f, .012);
      set(g.hubG, on ? lin(L-LU[ID.hub0]-10*Math.log10(Math.max(f, 12)*.1)*.82-.18*14) : 0, .010)
    }
    else if (on) {
      S.hp = (S.hp || 0)+f*S.dt;
      const n = Math.min(4, Math.floor(S.hp));
      S.hp -= Math.floor(S.hp);
      for (let i = 0;i < n;i++)
        play(NAME[ID['hub'+(rnd()*CNT.hub|0)]], 'bike', L-5, {t:S.tn+i/f})
    }
  }
  // breath: heard only where there is room for it. Calm rhythm, faster after effort; held in the air, let go after the landing
  function breathe(t,air,crash) {
    if (air || crash) {
      S.breT = Math.max(S.breT, t+.5);
      S.brk = 1;
      return
    }
    if (t < S.breT || S.r.landT < 1) return;
    const e = S.eff, q = S.brk = 1-S.brk, L = (q ? -37 : -36)+9*e;
    play(one(q ? 'inh' : 'exh', 3), 'bike', L, {r:1+.22*e+rr(-.04, .04)});
    S.breT = t+(q ? 1.05 : 1.75)*(1-.42*e)*rr(.92, 1.1)
  }
  // the tumble: blows of the rider's body are read from his real movement; the bike from contact events of the physics, or guessed
  function fall(dt,t0,r,v) {
    const c = S.cr;
    if (!c) return;
    c.t += dt;
    if (c.px !== undefined && dt > .001) {
      const vx = (r.x-c.px)/dt, vy = (r.y-c.py)/dt, vz = (r.z-c.pz)/dt;
      if (c.vx !== undefined) {
        const j = Math.hypot(vx-c.vx, vy-c.vy+9.81*dt, vz-c.vz);
        if (j > 2.1 && c.t > (c.bt || .09) && !c.real) {
          blow('body', Math.min(j, 8*Math.pow(.72, c.bn || 0)), v, t0);
          c.bn = (c.bn || 0)+1;
          c.bt = c.t+.13+.05*c.bn
        }
      }
      c.vx = vx;
      c.vy = vy;
      c.vz = vz;
      v = Math.hypot(vx, vz)
    }
    c.px = r.x;
    c.py = r.y;
    c.pz = r.z
    if (!c.real && c.t > c.nb && c.e > .12) {
      blow('bike', c.e*6.5, v, t0);
      c.nb = c.t+.34*c.e*rr(.7, 1.35)+.03;
      c.e *= rr(.55, .8);
      c.sl = clamp(v/9, 0, 1)*.9
    }
    c.sl *= Math.exp(-dt*(c.real ? 6 : 2.2));
    if (v < 1) c.sl *= Math.exp(-dt*9)
  }
  function blow(what,j,v,t=S.tn) {
    const c = S.cr;
    if (!c || c.dead) return;
    const k = what == 'bike' ? 'tb' : 'tr';
    if (t < (c[k] || 0)) return;
    c[k] = t+.08;
    const L = clamp(-27+22*Math.log10(Math.max(j, 1)/2), -34, -11.5),
      V = what == 'bike' ? play(one('clt', 6), 'hin', L, {t,r:rr(.86, 1.12),p:rr(-.35, .35)}) : play(one('bod', 5), 'hin', L+1, {t,r:rr(.86, 1.12)*(j > 5 ? .92 : 1.05),p:rr(-.25, .25),lp:mix(1800, 9000, sm(3, 9, j))});
    if (V) c.V.push(V, V.src);
    if (what == 'bike' && v > 1.5) c.sl = Math.max(c.sl, clamp(v/9, 0, 1)*sm(2, 6, j))
  }
  // far voices stay where they are in the world while we ride past
  const place = (q,cam,r,k) => {
    const dx = q.x-cam.x, dz = q.z-cam.z, d = Math.hypot(dx, dz)+1, h = r && S.mode != 'menu' ? r.h+(r.look || 0) : S.h0 || 0, a = Math.atan2(dx, -dz)-h, b = Math.cos(a);
    const T = now(), lp = clamp((b < 0 ? .62 : 1)*6200*(40/d)**.6, 1300, 8000);
    if (k) {
      q.v.p.pan.setTargetAtTime(clamp(Math.sin(a)*.92, -.92, .92), T, k);
      q.v.f.frequency.setTargetAtTime(lp, T, k)
    }
    return{p:Math.sin(a)*.92,lp,d}
  }
  // birds talk in short conversations: two or three voices of one kind, then a long pause
  const KIND = [[0,1,2,3],[4,5],[6,7,8],[9,10,11],[12,13],[14,15]]
  function bird(t,menu,cam,v) {
    if (!S.talk) {
      S.talk = 1+(rnd()*2.6|0);
      S.kind = KIND[[0,0,1,2,2,3,3,4,5][rnd()*9|0]]
    }
    S.talk--;
    S.side = -S.side;
    const h = (S.r && !menu ? S.r.h : S.h0 || 0)+S.side*rr(.35, 1.7), d = rr(28, 95), q = {x:cam.x+Math.sin(h)*d,z:cam.z-Math.cos(h)*d};
    const p = place(q, cam, menu ? null : S.r, 0);
    let i;
    do i = S.kind[rnd()*S.kind.length|0];while(i === S.lb);
    S.lb = i;
    const a = play('bird'+(i < 10 ? '0' : '')+i, 'amb', (menu ? -25.5 : -25)-13*Math.log10(d/28)+rr(-2.5, 1.5), {p:p.p,lp:p.lp,r:rr(.94, 1.07)});
    if (a) {
      q.v = a;
      q.src = a.src;
      S.far.push(q)
    }
    S.birdT = t+(S.talk ? rr(.45, 1.9) : menu ? rr(2, 6) : rr(3.5, 9))
  }
  // ------------------------------------------------ things that happen
  function event(n,f=1,d) {
    if (!g || paused && n != 'start' && n != 'respawn') return;
    const r = S.r || P0, v = r.v || 0, off1 = S.ps != null && !r.air && r.s !== undefined ? clamp((r.s-S.ps)/Math.max(v, 1), 0, .05) : 0,
      t = S.tn+off1+.0005, V18 = Math.log10(Math.max(v, 2)/18), pn = clamp((r.t || 0)*.12, -.3, .3)
    if (n == 's_pickup' || n == 's_hoop') {
      ui('click',.65);
      return
    }
    if (n == 's_over') {ui('back'); return}
    if (n == 'step') { // a wheel meets the edge of a tread. Slowly it drops from edge to edge; fast it flies over some and slams into others: the longer the hop, the harder the blow
      const k = d ? 1 : 0;
      if (t < S.hop[k]) {
        if (rnd() < .10) grain('stp', -38+rr(-3, 3), t, {r:1.2,p:pn,d:.02,lp:5000});
        return
      }
      const F = sm(4.5, 11, v), h = S.hopD[k], big = h > .066, L = mix(-28+rr(-3, 2.5)+5*sm(2, 6, v), -27+20*Math.log10(h/.05)+(big ? 3 : 0)+7*V18, F)+(k ? .6 : 0);
      S.hopD[k] = rnd() < .24 ? rr(.070, .11) : rr(.028, .062);
      S.hop[k] = t+S.hopD[k]*F*clamp(17/Math.max(v, 8), .75, 1.35);
      const rate = mix(1/Math.max(.3/Math.max(v, 1), .02), 24, F)
      grain('stp', L, t, {r:(k ? .84 : 1.10)*rr(.95, 1.06),p:pn+(k ? .13 : -.13),lp:(k ? 5200 : 7800)+v*180,d:F > .6 ? (big ? .085 : .040) : clamp(1.2/rate+.03, .05, .15),k:big ? .9 : .35});
      if (big && F > .4) {
        grain('brk', L-5, t+.001, {r:k ? .70 : .86,p:pn,d:.09});
        if (k || rnd() < .4)
          grain('slap', L-7+rr(-3, 2), t+rr(.005, .016), {r:rr(.9, 1.15),p:.08,d:.14})
      }
      return
    }
    if (n == 'jump') {
      const p = d == 'pop' ? f : d == 'edge' ? .25 : .05;
      play('jump', 'fx', (d == 'crest' ? -34 : -30.5)+6*p+3*sm(6, 20, v), {t,r:rr(.94, 1.05)});
      if (p > .5) {
        if (rnd() < .35)
          play(one('hup', 3), 'fx', -40+4*p, {t:t+.02,r:rr(1.0, 1.08),lp:1800});
        play(one('inh', 3), 'bike', -34, {t:t+.16,r:1.15});
        S.eff = Math.min(1, S.eff+.18)
      }
      S.hg = 99;
      S.tt = 9;
      return
    }
    if (n == 'land') {
      land(f, t, r, v, pn);
      return
    }
    if (n == 'hit') {
      const c = d == 'wall' || d == 'tower' ? Math.sign(r.t || 1)*.6 : 0;
      if (t < (S.htT || 0) && f < .5) return;
      S.htT = t+.16;
      play(one('hit', 3), f > .35 ? 'hin' : 'fx', -29+11*Math.min(1, f), {t,p:c,r:rr(.92, 1.08)*(d == 'tree' ? .82 : 1),lp:d == 'tree' ? 2600 : 9000});
      if (f > .55)
        play(one('hup', 3), 'fx', -38+6*f, {t:t+.04,r:rr(.92, 1.02),lp:2400});
      return
    }
    if (n == 'smash') {
      play('smash', 'hin', -13, {t});
      dip('dw', t, 4, .12, .12);
      return
    }
    if (n == 'crash') {
      const kind = d == 'fall' ? 'g' : /tree|cart/.test(d) ? 'w' : 'b', P = c => {
        if (c) V.push(c, c.src)
      }, V = [];
      P(play('imp'+kind+(rnd()*2|0), 'hin', d == 'fall' ? -13 : -6.5, {t,r:rr(.94, 1.06),lp:d == 'fall' ? 2600 : 18000}));
      P(play(one('hup', 3), 'fx', -26+rr(-3, 1), {t:t+.05,r:rr(.86, .97),lp:3000}));
      dip('dw', t, 10, .45, .35);
      dip('dk', t, 6, .05, .05);
      S.eff = 1;
      S.cr = {t:0,nb:rr(.13, .30),e:1,sl:0,V};
      S.spin = v;
      return
    }
    if (n == 'contact') {
      const c = S.cr;
      if (c) {
        c.real = 1;
        if (c.t > .03) blow(d?.what || 'body', f, d?.v || 0)
      }
      return
    }
    if (n == 'respawn') {
      const c = S.cr, T = now();
      if (c) {
        c.dead = 1;
        for (let i = 0;i < c.V.length;i += 2)
          if (c.V[i].src === c.V[i+1] && c.V[i].end > T) {
            const a = c.V[i].a.gain;
            a.cancelScheduledValues(T);
            a.setTargetAtTime(0, T, .035);
            c.V[i].end = T+.18;
            try{c.V[i].src.stop(T+.2)}catch{}
          }
        S.cr = null
      }
      if (!paused) play('back', 'fx', -24, {t:T,r:1.05});
      dip('dw', T, 0, .01, .05);
      S.ps = null;
      S.hop[0] = S.hop[1] = 0;
      S.breT = T+1;
      return
    }
    // points: small bells that climb with the combo, never louder than the ride
    if (n[1] == '_') {
      const w = n.slice(2), T = now()+.004, bell = (L,r,at=0,cut=.35) => {
        const b = play('bell', 'hin', L-3, {t:T+at,r,lp:14000});
        if (b) b.a.gain.setTargetAtTime(1e-4, T+at+cut, .22)
      };
      if (w == 'trick' && d.n) {
        S.up2 = Math.min(7, (S.up2 || 0)+1);
        const r = 1.5*Math.pow(2, [0,2,4,7,9,12,14,16][S.up2]/12);
        bell(d.grade == 'perfect' ? -17 : -21, r, 0, .22);
        if (d.grade == 'perfect') bell(-19, r*1.5, .09, .3)
      }
      if (w == 'bank') {
        S.up2 = 0;
        for (let i = 0;i < 3;i++) bell(-19+Math.min(4, d.pts/8000), [2,2.52,3][i], i*.075, .3)
      }
      if (w == 'lost') S.up2 = 0;
      if (w == 'hoop') {
        play('whoosh', 'fx', -13, {t:T,r:1.35});
        bell(-20, 2.52, .02, .25)
      }
      if (w == 'pickup') {
        bell(-19, 2, 0, .14);
        bell(-18, 3, .08, .3)
      }
      if (w == 'goal') for (let i = 0;i < 4;i++) bell(-16, [1.5,2,2.52,3][i], .15+i*.11, .5);
      if (w == 'low') play('drum', 'hin', d <= 3 ? -12 : -18, {t:T,r:d <= 3 ? 1.5 : 1.25});
      if (w == 'over') {
        play('drum', 'hin', -8, {t:T,r:.8});
        bell(-13, 1, .1, 1.2)
      }
      return
    }
    if (n == 'boost') {
      play('whoosh', 'fx', -12, {t,r:.85});
      return
    }
    if (n == 'lap') {
      play('back', 'fx', -14, {t,r:.8});
      play('drum', 'hin', -13, {t:t+.05});
      return
    }
    if (n == 'trick') {
      play('swish', 'fx', -25, {t,r:rr(.9, 1.05)});
      return
    }
    if (n == 'start') {
      const b = play('drum', 'hin', -13, {t:now()+.002});
      if (b) b.a.gain.setTargetAtTime(lin(-30-I.drum[3]), now()+.35, .40);
      S.eff = .15;
      S.ps = null;
      S.cr = null;
      return
    }
    if (n == 'finish') {
      const b = play('bell', 'hin', -7.5, {t:t+.05,p:.12,lp:16000});
      if (b) b.a.gain.setTargetAtTime(lin(-12.5-I.bell[3]), t+.17, .45);
      dip('dk', t, 11, 2.2, 1.6);
      dip('dw', t, 9, 2.6, 1.8);
      return
    }
  }
  // a landing is put together anew each time: weight, two wheels a few hundredths apart, what lies there, the fork at its end, chain and levers, the rider
  function land(f,t,r,v,pn) {
    const k = clamp(f/1.3, 0, 1), V = clamp(v/18, .4, 1.3);
    if (f < .07) {
      grain('stp', -27, t, {r:.9});
      grain('stp', -28, t+.02, {r:1.05});
      return
    }
    const s = clamp(r.s || 0, 0, K.LEN-1), zn = K.zoneAt(s), ru = K.ruin(s), W = onWood(r, UW), stairs = zn.kind == 's' && !W,
      L = -26+15.5*Math.pow(k, .7)+rr(-.5, .5),
      q = f < .3 ? 0 : f < .72 ? (rnd() < sm(.3, .72, f) ? 2 : 0) : f < 1.12 ? (rnd() < sm(.72, 1.12, f)*.8 ? 4 : 2) : 4
    // nose up: the rear wheel first
    const dp = (r.pitch || 0)-Math.atan(K.slope(s)), gap = clamp(1.24*Math.abs(Math.sin(dp))/Math.max(3,(r.landV || 8))+.008, .012, .060)*rr(.9, 1.15), a = dp > 0 ? 1 : 0
    play('thud'+(q+(S.lt = S.lt ? 0 : 1)), 'hin', L, {t,r:rr(1.0, 1.10)-.13*k*rnd(),p:pn*.4,lp:mix(4200, 19000, sm(.15, .8, k))});
    if (k > .2)
      play('thud'+(q > 1 ? q-2 : 0), 'hin', L-5.5, {t:t+gap,r:rr(1.08, 1.2),p:a ? -.15 : .15})
    grain('stp', L-6.5, t, {hit:1,r:(a ? .80 : 1.02)*rr(.95, 1.05),p:a ? .12 : -.12,d:.12,k:1});
    grain('stp', L-8, t+gap, {hit:1,r:(a ? 1.02 : .80)*rr(.95, 1.05),p:a ? -.12 : .12,d:.12});
    grain('brk', L-8, t, {hit:1,r:.78,d:.1})
    if (W) {
      grain('brd', L-3, t, {hit:1,r:.72,k:1});
      grain('brd', L-5, t+gap, {hit:1,r:.85});
      grain('brd', L-9, t+gap+.03, {hit:1,r:1.0})
    }
    else if (stairs) {
      let u = t+gap, n = 5+(4*k|0);
      for (let i = 0;i < n;i++) {
        u += rr(.018, .045);
        grain('stp', L-7.5-i*1.25+rr(-2, 2), u, {hit:1,r:rr(.85, 1.15),p:rr(-.25, .25),d:.06});
        if (i%2) grain('brk', L-11-i*1.2, u, {hit:1,r:rr(.8, 1.1),p:rr(-.3, .3)})
      }
    }
    else if (ru > .25) play(one('deb', 3), 'hin', L-7+3*ru, {t:t+.008,r:rr(.9, 1.12)});
    else {
      grain('brk', L-7, t+.004, {hit:1,r:1.1,p:-.2});
      grain('brk', L-9, t+gap+.012, {hit:1,r:.95,p:.2});
      play(one('deb', 3), 'hin', L-15, {t:t+.012,r:rr(1.05, 1.25)})
    }
    if (k > .25)
      play(one('rat', 3), 'bike', L-12.5+3*k, {t:t+.05,r:rr(.92, 1.1),p:.06});
    if (k > .8)
      play(one('rat', 3), 'bike', L-17, {t:t+.17,r:rr(1.0, 1.2),p:-.05});
    if (k > .12)
      play(one('squish', 3), 'bike', L-13, {t:t+rr(.075, .095),r:rr(.85, 1.05)})
    if (k > .6 && rnd() < .75)
      play(one('hup', 3), 'fx', -37+9*k+rr(-3, 1), {t:t+.045,r:rr(.90, .99),lp:2600});
    S.eff = Math.min(1, S.eff+k*.55);
    S.brk = 0;
    S.breT = t+1.35;
    if (k > .35)
      play('huh'+(rnd()*2|0), 'bike', -32+4*k, {t:t+rr(.42, .6),r:rr(.95, 1.05)})
    dip('dw', t, 3+7*k, .10+.16*k, .13);
    dip('dk', t+.02, 2+6*k, .06+.17*k, .10)
  }
  const ui = (n,k=1) => {
    if (!g) return;
    const q = {
      hover:['ui0',-34],click:['ui1',-27],back:['ui2',-27],start:['ui1',-25],drum:['drum',-16],bell:['bell',-13],
      gold:['medal0',-22],silver:['medal1',-23],bronze:['medal2',-24]
    }[n] || ['ui1',-28];
    play(q[0], 'ui', q[1]+lg(k), {r:n == 'hover' ? rr(.97, 1.03) : 1})
  }
  // the page by itself: the first key or click of the visitor wakes the sound (menu ambience), buttons of ui.js tick softly. makeSound(K,{wire:false}) switches it off
  if (!off && o.wire !== false && typeof document != 'undefined') {
    let q = 0;
    const wake = () => {
      for (const e of['pointerdown','keydown','touchend']) removeEventListener(e, wake, true);
      api.start()
    };
    for (const e of['pointerdown','keydown','touchend']) addEventListener(e, wake, true)
    document.addEventListener('focusin', e => {
      if (S.mode != 'play' && performance.now()-q > 140 && e.target.closest?.('[data-f],button')) ui('hover')
    });
    document.addEventListener('click', e => {
      const b = e.target.closest?.('button');
      if (!b) return;
      q = performance.now();
      ui(/back|menu|close/i.test(b.textContent || '') ? 'back' : 'click')
    }, true)
    document.addEventListener('visibilitychange', () => {
      if (!g) return;
      if (document.hidden) {
        if (paused) x.suspend()
      } else if (go && x.state == 'suspended') x.resume()
    })
  }
  // pause does everything itself: the game stops calling update() while it is paused
  function hush(on) {
    if (!g) return;
    if (on) {
      for (const b of['air','bike','clk','fx','hit','echo']) set(g[b].gain, 0, .05);
      for (const n in g.L)
        if (g.L[n].b !== g.amb) lv(n, -99, .06);
      hub(0, -99);
      g.node?.port.postMessage({stop:1});
      nQ = 0;
      set(g.ambF.frequency, 900, .08);
      set(g.amb.gain, lin(-5), .08);
      lv('flag', -99, .1);
      const T = now();
      for (const b of['amb','far'])
        for (const v of g.V[b])
          if (v.end > T) {
            v.a.gain.cancelScheduledValues(T);
            v.a.gain.setTargetAtTime(0, T, .08);
            v.end = T+.4;
            try{v.src.stop(T+.45)}catch{}
          }
    }
    else {
      const T = now();
      set(g.ambF.frequency, 18000, .10);
      set(g.amb.gain, lin(S.amb), .10);
      for (const b of['fx','hit']) set(g[b].gain, 1, .05);
      for (const b of['dw','dk']) {
        g[b].gain.cancelScheduledValues(T);
        g[b].gain.setTargetAtTime(1, T, .05)
      }
      S.ps = null;
      S.birdT = T+rr(.8, 2.5);
      S.breT = T+1
    }
  }
  const api = {
    load,prepare() {
      if (B && !booting) boot()
    },/* the desk is built in the menu, silent, so that Play does not have to wait for it */
    start() {
      go = true;
      if (booting) {
        if (!off) x.resume();
        return booting
      }
      return B ? boot() : load().then(() => booting)
    },update,
    event,ui,volume(a) {
      vol = clamp(a, 0, 1);
      if (g) g.vol.gain.setTargetAtTime(vcurve(vol), now(), .06)
    },
    pause(hard) {
      const was = paused;
      paused = true;
      g?.score?.fade(false)
      if (g && !was) hush(1);
      if (g && hard && !off) setTimeout(() => paused && x.suspend(), 220)
    },
    resume() {
      const was = paused;
      paused = false;
      if (g) {
        if (!off && x.state != 'running') x.resume();
        if (was) hush(0)
      }
    },
    heading(h) {S.h0 = h},
    sync() {
      flush();
      return g?.node ? new Promise(r => {
        g.node.port.onmessage = e => r(e.data);
        g.node.port.postMessage({ping:1})
      }) : Promise.resolve(0)
    },
    get ready() {return!!B},get running() {return!!g && (off || x.state == 'running')},get graph() {return g},
    get ctx() {return x}
  };
  return api
}
