// Stunt Run and Endless in the real page: node tests/games.mjs sunrise|diwali [stunt|endless|live]
// stunt, endless: the autopilot plays, every kind of moment gets a picture in ../review/games-*; live: frame times over a lap change
import {createRequire} from 'node:module'
import fs from 'node:fs'
import {serve} from '../start.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const [world='sunrise',part='stunt']=process.argv.slice(2),live=part==='live'
const dir='../review/games-'+world+'-'+part
fs.mkdirSync(dir,{recursive:true})
const server=await serve(0)
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11','--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:live?{width:1920,height:1080}:{width:1600,height:900}}),fail=[]
page.on('pageerror',e=>fail.push(e.message))
page.on('console',m=>{if(m.type()==='error'||m.text().startsWith('module ')){fail.push(m.text().slice(0,900));console.log(fail.at(-1))}})
page.on('response',r=>{if(r.status()>=400)fail.push(r.url())})
try{
 await page.goto('http://localhost:'+server.address().port+'/?bot=1&world='+world+'&seed=3'+(live?'&game=endless':'&man=1&fin=1&hints=1'),{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.READY,null,{timeout:180000})
 const shot=async n=>{await page.waitForTimeout(260);await page.screenshot({path:dir+'/'+n+'.jpg',type:'jpeg',quality:92})}
 if(live){
  await page.waitForFunction(()=>G.st.mode==='play'&&G.stunts.mode==='endless'&&G.r.s>120)
  // most of the lap is skipped, then the last gate, the change and the first ramps of the next lap are measured
  const out=await page.evaluate(async()=>{
   const run=async(sec)=>{const a=[];let t0=performance.now(),t=t0,lapAt=0,L=G.stunts.laps;while(t-t0<sec*1000){const n=await new Promise(requestAnimationFrame);if(t-t0>400){a.push([n-t,G.r.s|0]);if(G.stunts.laps!==L){L=G.stunts.laps;lapAt=a.length-1}}t=n}const v=a.map(x=>x[0]).sort((x,y)=>x-y);return{frames:v.length,median:+v[v.length>>1].toFixed(1),p95:+v[v.length*.95|0].toFixed(1),max:+v.at(-1).toFixed(1),change:lapAt?a.slice(Math.max(0,lapAt-3),lapAt+12).map(x=>+x[0].toFixed(0)):null}}
   const ride=await run(12);G.ride.reset(G.K.LEN-60,13);G.snap();const f0=G.ride.falls;const lap=await run(12);return{ride,lap,falls:[f0,G.ride.falls,G.ride.why],laps:G.stunts.laps,tune:G.tune,missing:G.course.ramps.length}
  })
  console.log(world,JSON.stringify(out));if(!out.lap.change)fail.push('No lap change')
  if(out.lap.max>250)fail.push('Lap change stalls '+out.lap.max)
 }else{
  await page.evaluate(()=>{for(let i=0;i<90;i++)G.step(1/60)});await page.evaluate(()=>G.ui.show('menu'));await shot('menu')
  await page.evaluate(async part=>{await G.play(part);G.ui.show('play');G.step(1/60)},part)
  await page.waitForTimeout(1500)                                         // the ramps come from their worker
  // steps until test(G) holds, without drawing all of it
  const until=(f,max=4000)=>page.evaluate(([f,max])=>{const t=eval(f),R=G.P.render;let ok=0;try{G.P.render=()=>{};for(let i=0;i<max&&!(ok=t(G,G.r,G.ride));i++)G.step(1/60)}finally{G.P.render=R}G.P.fresh=true;for(let i=0;i<3;i++){const k=G.cam.sh;G.step(1/240)}return [!!ok,+G.r.s.toFixed(1)]},[f.toString(),max])
  if(part==='endless')await page.waitForFunction(()=>{G.way.frame();return G.way.ready},null,{timeout:45000})
  const L=part==='stunt'?[
   ['ramp',(G,r)=>G.course.ramps.some(q=>q.s-r.s<9&&q.s>r.s)],['flip',(G,r)=>Math.abs(r.flip)>2.2],['hoop',(G,r)=>G.course.items.some(q=>q.kind==='hoop'&&q.s-r.s<7&&q.s-r.s>4)],
   ['spin',(G,r)=>Math.abs(r.spin)>1.3&&Math.abs(r.spin)<1.8],['landed',(G,r,R)=>!r.air&&r.landT<.12&&G.stunts.sum>800],['wheelie',(G,r)=>r.wheel>.95],
   ['jars',(G,r)=>G.ride.obs.some(q=>q.kind==='pots'&&q.s-r.s<7&&q.s-r.s>4)&&!r.air],['barrel',(G,r)=>G.ride.obs.some(q=>q.kind==='block'&&q.s-r.s<12&&q.s-r.s>5)],
   ['table',(G,r)=>r.trickId==='table'&&r.trick>.9],['cancan',(G,r)=>r.trickId==='cancan'&&r.trick>.95],['superman',(G,r)=>r.trickId==='superman'&&r.trick>.95],['boost',(G,r)=>r.boost>.9]
  ]:[['pickup',(G,r)=>G.course.items.some(q=>q.kind==='boost'&&q.s-r.s<8&&q.s-r.s>5)],['gate',(G,r)=>r.s>G.K.LEN-45],['lap2',(G,r)=>G.stunts.laps===1&&r.s>48],['lap2-ramp',(G,r)=>G.stunts.laps===1&&G.course.marks.some(q=>q.s-r.s<11&&q.s>r.s)]]
  for(const [n,f] of L){const a=await until(f,n==='gate'?12000:n==='barrel'?700:1300);console.log(n,a);if(!a[0])console.log('  not met in this run');else await shot(n)}
  if(part==='endless')await page.evaluate(()=>{while(G.stunts.lives>0)G.stunts.event('crash')})
  const e=await until(G=>G.st.mode==='end',20000);if(!e[0])fail.push('No end screen')
  await page.waitForTimeout(2200);await shot('end')
  const r=await page.evaluate(()=>({score:G.stunts.score,falls:G.ride.falls,laps:G.stunts.laps,own:G.ui.own,store:Object.keys(localStorage)}));console.log(world,part,JSON.stringify(r))
  if(!(r.score>0))fail.push('No points')
 }
}finally{await browser.close();server.close()}
if(fail.length){console.log(fail);process.exitCode=1}
