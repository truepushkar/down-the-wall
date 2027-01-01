// The one-minute showcase, 1920x1080 at 60 pictures a second, with menus, score display and the game's own sound.
//   node tests/showcase.mjs            everything; needs ffmpeg
//   node tests/showcase.mjs stunt      the pictures of one part: worlds menu stunt wall endless time
//   node tests/showcase.mjs sound [part]   the sound;   join = put the finished parts together
// The autopilot always rides the same line, so each part runs twice: once picture by picture, as slowly as it likes, and once in real time for the sound.
// Only this browser tab and the game's mixer are recorded, never the desktop or microphone. Result: ../review/down-the-wall-showcase.mp4
import {createRequire} from 'node:module'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import fs from 'node:fs'
import {serve} from '../start.mjs'
// q address, sec length, from = seconds of the ride before the part begins, clk = time of the fireworks and the score
const F=.3,PARTS={
 worlds:{sec:2.9},menu:{q:'?world=diwali&man=1',sec:5.9},
 stunt:{q:'?world=diwali&bot=1&man=1&seed=3',game:'stunt',from:4,sec:24.6,clk:11},
 wall:{q:'?world=sunrise&bot=1&man=1&seed=3',game:'stunt',from:28.6,sec:7.6,clk:11},
 endless:{q:'?world=diwali&bot=1&man=1&seed=5',game:'endless',from:36.2,sec:9.6,clk:20},
 time:{q:'?world=diwali&bot=1&man=1&fin=1',game:'time',from:81.4,sec:10.9,clk:11},
 bed:{q:'?world=diwali&man=1',game:'time',from:1.5,sec:8.5,clk:5}                      // the score under the menus: only sound
}
const ORDER=['worlds','menu','stunt','wall','endless','time'],SOUNDS=['bed',...ORDER.slice(2)],dir='../review/showcase',arg=process.argv.slice(2)
fs.mkdirSync(dir,{recursive:true})
const launch=()=>createRequire(import.meta.url)('playwright').chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11','--autoplay-policy=no-user-gesture-required','--hide-scrollbars']})
const ff=a=>spawn('ffmpeg',['-loglevel','error','-y',...a],{stdio:['pipe','inherit','inherit']})
const ends=async p=>{const [c]=await once(p,'close');if(c)throw Error('ffmpeg '+c)}
// timers and movements of the interface follow the pictures instead of the clock
const slow=()=>{
 let on=0,now=0,id=1e6;const P=performance.now.bind(performance),S=window.setTimeout,C=window.clearTimeout,Q=new Map,seen=new Set
 performance.now=()=>on?now:P()
 window.setTimeout=(f,d=0,...a)=>on?(Q.set(++id,[now+d,()=>f(...a)]),id):S(f,d,...a);window.clearTimeout=i=>{Q.delete(i)||C(i)}
 window.__slow=()=>{now=P();on=1}
 window.__next=ms=>{
  now+=ms;for(const [i,[t,f]] of [...Q])if(t<=now){Q.delete(i);f()}
  for(const a of document.getAnimations()){if(!seen.has(a)){seen.add(a);a.pause()}const e=a.effect.getComputedTiming().endTime,t=(+a.currentTime||0)+ms;if(t>=e)a.finish();else a.currentTime=t}
 }
}
const ride=()=>{
 let el=0,big=0,look=0,n=0;const dt=1/60
 // on long jumps the view swings to the side of the rider
 window.__step=()=>{
  const j=G.r.air&&(G.ride.tg??0)+G.r.airT>1.5?1:0;if(j&&!big)n++;big=j;look+=((j?(n%2?.95:-.95):0)-look)*(1-Math.exp(-dt*(j?3.2:2.6)))
  if(Math.abs(look)>.01&&!G.ride.done){G.look.ty=look;G.look.tp=.1*Math.abs(look);G.look.idle=0}
  if(!G.ride.done)G.cam.d=Math.min(G.cam.d,4.4-.9*Math.abs(look))                       // closer than in play
  G.step(dt);el+=dt
 }
 window.__run=sec=>{const R=G.P.render;G.P.render=()=>{};while(el<sec-1e-6)__step();G.P.render=R;G.P.fresh=true}
 window.__at=()=>[G.r.s.toFixed(2),G.r.t.toFixed(2),G.stunts?.score,G.ride.falls].join(' ')
}
const open=async(b,base,k)=>{
 const o=PARTS[k],p=await b.newPage({viewport:{width:1920,height:1080}})
 p.on('pageerror',e=>console.log(k,e.message));p.on('console',m=>m.type()==='error'&&console.log(k,m.text().slice(0,300)))
 await p.addInitScript(slow);await p.goto(base+(o.q||''))
 if(!o.q){await p.waitForLoadState('networkidle');return p}
 await p.waitForFunction(()=>window.READY&&G.ui.screen==='menu'&&G.snd?.ready&&G.mods.crash?.world,null,{timeout:150000})
 await p.evaluate(()=>G.sharp);await p.mouse.click(8,8);await p.waitForTimeout(1500);await p.evaluate(ride)
 if(o.game){await p.evaluate(async o=>{await G.play(o.game);G.ui.show('play');G.U.uT.value=o.clk;},o);await p.waitForTimeout(1500)}
 return p
}
const film=async(b,base,k)=>{
 const o=PARTS[k],p=await open(b,base,k),c=await p.context().newCDPSession(p),keys={worlds:{45:'.dawn',95:'.dusk'},menu:{75:'ArrowDown',130:'ArrowDown',190:'ArrowUp'}}[k]||{}
 if(o.from)await p.evaluate(s=>__run(s),o.from)
 const v=ff(['-f','image2pipe','-framerate','60','-c:v','mjpeg','-i','-','-c:v','libx264','-preset','veryfast','-crf','12','-pix_fmt','yuv420p',dir+'/'+k+'.mp4'])
 await p.evaluate(()=>__slow());const n=Math.round(o.sec*60),t=Date.now()
 for(let i=0;i<n;i++){
  if(keys[i])await(k==='worlds'?p.locator(keys[i]).focus():p.keyboard.press(keys[i]))
  await p.evaluate(g=>{g?__step():window.G?.step(1/60);__next(1000/60)},!!o.game)
  const d=await c.send('Page.captureScreenshot',{format:'jpeg',quality:95,optimizeForSpeed:true})
  if(!v.stdin.write(Buffer.from(d.data,'base64')))await once(v.stdin,'drain')
 }
 v.stdin.end();await ends(v);console.log(k,'pictures',n,((Date.now()-t)/n).toFixed(0)+' ms each',o.game?await p.evaluate(()=>__at()):'');await p.close()
}
const listen=async(b,base,k)=>{
 const o=PARTS[k],p=await open(b,base,k);await p.evaluate(s=>__run(s),Math.max(0,o.from-1.5))
 const r=await p.evaluate(async o=>{
  const d=G.snd.ctx.createMediaStreamDestination(),A=[];G.snd.graph.vol.connect(d)
  const m=new MediaRecorder(d.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:256e3});m.ondataavailable=e=>A.push(e.data)
  G.P.render=()=>{};let n=0,late=0;const pre=Math.round(Math.min(1.5,o.from)*60),end=pre+Math.round(o.sec*60),all=end+36,t0=performance.now()
  while(n<all){
   await new Promise(requestAnimationFrame);const w=Math.min(all,Math.floor((performance.now()-t0)*.06));late=Math.max(late,w-n)
   while(n<w){if(n===pre)m.start();if(n===end)window.__a=__at();__step();n++}
  }
  await new Promise(k=>{m.onstop=k;m.stop()});const u=new Uint8Array(await new Blob(A).arrayBuffer());let s=''
  for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return{late,at:window.__a,data:btoa(s)}
 },o)
 fs.writeFileSync(dir+'/'+k+'.webm',Buffer.from(r.data,'base64'));console.log(k,'sound, most steps in one go',r.late,r.at);await p.close()
}
const join=async()=>{
 const ins=[],f=[];ORDER.forEach(k=>ins.push('-i',dir+'/'+k+'.mp4'));SOUNDS.forEach(k=>ins.push('-i',dir+'/'+k+'.webm'))
 let t=PARTS.worlds.sec,v='0:v',a='s0'
 for(let i=1;i<6;i++){f.push(`[${v}][${i}:v]xfade=transition=fade:duration=${F}:offset=${(t-F).toFixed(3)}[v${i}]`);v='v'+i;t+=PARTS[ORDER[i]].sec-F}
 SOUNDS.forEach((k,i)=>f.push(`[${6+i}:a]aresample=48000,apad,atrim=0:${PARTS[k].sec},asetpts=PTS-STARTPTS[s${i}]`))
 for(let i=1;i<SOUNDS.length;i++){f.push(`[${a}][s${i}]acrossfade=d=${F}:c1=qsin:c2=qsin[a${i}]`);a='a'+i}
 console.log('length',t.toFixed(2))
 f.push(`[${v}]fade=t=in:d=0.3,fade=t=out:st=59.3:d=0.7,format=yuv420p[V]`,`[${a}]afade=t=in:d=0.4,afade=t=out:st=58.8:d=1.2,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[A]`)
 const p=ff([...ins,'-filter_complex',f.join(';'),'-map','[V]','-map','[A]','-t','60','-c:v','libx264','-preset','medium','-crf','19','-maxrate','16M','-bufsize','32M','-c:a','aac','-b:a','192k','-movflags','+faststart','../review/down-the-wall-showcase.mp4'])
 p.stdin.end();await ends(p)
}
if(arg[0]==='join')await join()
else if(!arg.length){
 // three browsers at a time
 const me=fileURLToPath(import.meta.url),run=k=>new Promise((y,n)=>spawn(process.execPath,[me,...k],{stdio:'inherit'}).on('close',c=>c?n(Error(k+' '+c)):y()))
 await Promise.all([run(['stunt']),run(['wall','endless']),run(['worlds','menu','time'])]);await run(['sound']);await join()
}else{
 const server=await serve(0),base='http://localhost:'+server.address().port+'/',b=await launch()
 try{
  if(arg[0]==='sound')for(const k of arg[1]?[arg[1]]:SOUNDS)await listen(b,base,k)
  else for(const k of arg)await film(b,base,k)
 }finally{await b.close();server.close()}
}
