// Rides through many changes of section in the real page and measures every picture: node tests/endless.mjs sunrise|diwali [changes] [look]
// look: no timing, but pictures of the passage and of the new wall, in ../review/endless-*
import {createRequire} from 'node:module'
import fs from 'node:fs'
import {serve} from '../start.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const [world='sunrise',many='10',part='live']=process.argv.slice(2),look=part==='look',dir='../review/endless-'+world
if(look)fs.mkdirSync(dir,{recursive:true})
const server=await serve(0),browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11','--enable-precise-memory-info','--js-flags=--expose-gc']})
const page=await browser.newPage({viewport:look?{width:1600,height:900}:{width:1920,height:1080}}),fail=[]
page.on('pageerror',e=>{if(fail.length>10){page.close();return}fail.push(e.stack.slice(0,500));console.log(fail.at(-1))})
page.on('console',m=>{const t=m.text();if(m.type()==='error'||/^module |section/.test(t)){fail.push(t.slice(0,500));console.log(fail.at(-1))}})
try{
 await page.goto('http://localhost:'+server.address().port+'/?bot=1&leap=0&'+(process.argv.includes('bench')?'bench=1&':'')+'world='+world+(look?'&man=1':'&game=endless'),{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.READY,null,{timeout:180000})
 if(look){
  const shot=async n=>{await page.evaluate(()=>{document.getElementById('ui')?.style.setProperty('display','none');for(let i=0;i<14;i++){const v=G.r.v;G.P.render()}});await page.waitForTimeout(200);await page.screenshot({path:dir+'/'+n+'.jpg',type:'jpeg',quality:90})}
  await page.evaluate(async()=>{await G.play('endless');G.ride.reset(40,9);G.snap();G.ui.show('play');for(let i=0;i<5;i++)G.step(1/60)})
  const go=s=>page.evaluate(async s=>{for(let i=0;i<9000&&G.r.s<s;i++){const P=G.P,f=P.render;if(G.r.s<s-3)P.render=()=>{};try{G.step(1/60)}finally{P.render=f}if(i%40==0)await new Promise(r=>setTimeout(r))}G.P.fresh=true;return[G.r.s,G.r.t,G.r.v,G.ride.falls,G.way.n]},s)
  for(const s of [44,60,95,150,260,400]){console.log(s,await go(s));await shot('a'+s)}
  await page.waitForFunction(()=>{G.step(1/60);return G.way.ready},null,{timeout:30000,polling:30})
  for(const d of [115,80,45,31]){const L=await page.evaluate(d=>G.K.LEN-d,d);console.log(-d,await go(L));await shot('b'+d)}
  const n=await page.evaluate(()=>G.way.n);await page.evaluate(()=>{for(let i=0;i<60&&G.way.n==1;i++)G.step(1/60)});await shot('c-after');for(const s of [45,66,110,180]){console.log('next',s,await go(s));await shot('c'+s)}
 }else{
  await page.waitForFunction(()=>G.st.mode==='play' && G.way.on)
  const out=await page.evaluate(async many=>{
   const mem=()=>{window.gc?.();return{heap:Math.round(performance.memory.usedJSHeapSize/1e6),geo:G.R.info.memory.geometries,tex:G.R.info.memory.textures}}
   G.ride.reset(40,9);G.snap()
   const cost={draw:0,way:0,n:0},wrap=(o,k,c)=>{const f=o[k];o[k]=function(...a){const t=performance.now();try{return f.apply(this,a)}finally{cost[c]+=performance.now()-t}}};wrap(G.P,'render','draw');wrap(G.way,'frame','way');for(const k in G.mods)if(G.mods[k].update)wrap(G.mods[k],'update',k);if(G.snd)wrap(G.snd,'update','snd');wrap(G.ui,'hud','hud');wrap(G.ride,'update','ride')
   const long=[];new PerformanceObserver(l=>{for(const e of l.getEntries())long.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({entryTypes:['longtask']})
   const frame=()=>new Promise(requestAnimationFrame),all=[],slow=[],memory=[mem()];let t=performance.now()
   const ride=async(f,tag)=>{const t1=performance.now();while(!f()&&performance.now()-t1<90000){for(const k in cost)cost[k]=0;const n=await frame(),d=n-t;t=n;if(n-t1>300){all.push(d);if(d>40)slow.push([tag,G.way.n,G.r.s|0,Math.round(d),G.way.jobs,Object.entries(cost).filter(q=>q[1]>1).map(q=>q[0]+' '+q[1].toFixed(1)).join(', '),G.tune.lv,Math.round(n)])}}}
   for(let i=0;i<5;i++)await frame();t=performance.now()
   for(let k=0;k<many;k++){
    const n=G.way.n
    // only the way out of each section is ridden, after the next one has been made
    {await ride(()=>G.way.ready,'build');G.ride.reset(G.K.LEN-95,11);G.snap();await frame();await frame();t=performance.now()}
    await ride(()=>G.way.n>n&&G.r.s>95,'switch');if(k%3==2||k==many-1)memory.push(mem())
   }
   all.sort((a,b)=>a-b);const q=p=>+all[Math.min(all.length-1,all.length*p|0)].toFixed(1)
   return{pictures:all.length,median:q(.5),p95:q(.95),p99:q(.99),max:q(1),slow,long,memory,note:G.way.note,falls:G.ride.falls,tune:G.tune}
  },+many)
  console.log(world,JSON.stringify({...out,note:undefined}));console.log('made',JSON.stringify(out.note.made));console.log('switches',JSON.stringify(out.note.switches),'held',out.note.held)
  if(out.max>50)fail.push('a picture took '+out.max+' ms')
  if(out.note.switches.length<+many)fail.push('only '+out.note.switches.length+' changes')
 }
}finally{await browser.close();server.close()}
if(fail.length){console.log(fail);process.exitCode=1}
