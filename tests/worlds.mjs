// Run with node tests/worlds.mjs sunrise|diwali [leap: 0/1] [profile: shots/live/slow/network/moments/calm]
// moments: the menu shot, a string of pictures of the fireworks and the end of the ride. calm: the same for a viewer who asks for less motion
import {createRequire} from 'node:module'
import fs from 'node:fs'
import {serve} from '../start.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const [world='sunrise',leap='1',profile='shots']=process.argv.slice(2)
const dir='../review/'+[world,leap,profile].join('-')
fs.mkdirSync(dir,{recursive:true})
const server=await serve(0)
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11','--enable-unsafe-swiftshader']})
const live=['live','slow','network'].includes(profile)
const moments=['moments','calm'].includes(profile)
const page=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:profile==='calm'?'reduce':'no-preference'})
await page.addInitScript(()=>{window.long=[];performance.setResourceTimingBufferSize(2000);new PerformanceObserver(l=>window.long.push(...l.getEntries().map(e=>e.duration))).observe({type:'longtask'})})
const cdp=await page.context().newCDPSession(page)
const fail=[],report={world,leap,profile,chrome:browser.version(),fail}
page.on('pageerror',e=>fail.push(e.message))
page.on('console',m=>{if(m.type()==='error'||m.text().startsWith('module ')){fail.push(m.text().slice(0,1300));console.log(fail.at(-1))}})
page.on('response',r=>{if(r.status()>=400)fail.push(r.url())})
try {
 if(profile==='slow')await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
 if(profile==='network')await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:30,downloadThroughput:1250000,uploadThroughput:1250000})
 await page.goto('http://localhost:'+server.address().port+'/?bot=1&leap='+leap+'&world='+world+(live?'':'&man=1')+(moments?'&fin=1':''),{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.READY,null,{timeout:180000})
 report.boot=await page.evaluate(()=>({ms:Math.round(performance.getEntriesByName('game-ready')[0].startTime),longestTask:Math.max(0,...window.long),bytes:performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation')).filter(e=>e.responseEnd<=performance.getEntriesByName('game-ready')[0].startTime).reduce((s,e)=>s+e.transferSize,0),tune:G.tune,dimensions:[G.R.domElement.width,G.R.domElement.height],renderer:G.R.getContext().getExtension('WEBGL_debug_renderer_info')&&G.R.getContext().getParameter(37446)}))
 console.log(report.boot)
 if(live){
 await page.waitForFunction(()=>G.st.mode==='play')
 report.stats=await page.evaluate(async()=>{
 const a=[],cpu=[],gpu=[],draws=[]
 let t0=performance.now(),t=t0
 while(t-t0<11000){
  const n=await new Promise(requestAnimationFrame)
  if(t-t0>1000){a.push(n-t);cpu.push(G.tune.jms);gpu.push(G.tune.gms);draws.push(G.R.info.render.calls)}
  t=n
 }
 function stats(v){v.sort((a,b)=>a-b);return [v.length,v[Math.floor(v.length/2)],v[Math.floor(.95*v.length)],v.at(-1)]}
 return {frames:stats(a),cpu:stats(cpu),gpu:stats(gpu),draws:stats(draws),tune:G.tune,scale:G.P.w/innerWidth}
 })
 console.log(report.stats)
 }else if(moments){
 await page.waitForTimeout(5000)
 const run=(name,seconds)=>page.evaluate(seconds=>{const render=G.P.render;try{G.P.render=()=>{};for(let i=0;i<seconds*60-8;i++)G.step(1/60)}finally{G.P.render=render}G.P.fresh=true;for(let i=0;i<8;i++)G.step(1/60);return G.R.domElement.toDataURL('image/jpeg',.93)},seconds).then(img=>fs.writeFileSync(dir+'/'+name+'.jpg',Buffer.from(img.split(',')[1],'base64')))
 for(const [name,wait] of [['menu-0',.2],['menu-1',9],['menu-2',9],['menu-3',9]])await run(name,wait)
 // light of the fireworks on the land through 60 s of the menu: how often does it jump up?
 report.flash=await page.evaluate(()=>{const show=G.mods.towers?.show;if(!show)return null;const render=G.P.render,rise=[];let low=0,was=0,up=0;try{G.P.render=()=>{};for(let i=0;i<3600;i++){G.step(1/60);const c=G.U.uBuC.value,v=c.x*.2+c.y*.7+c.z*.1;if(v>was&&!up){low=was;up=1}if(v<was&&up){if(was-low>.08)rise.push(G.U.uT.value);up=0}was=v}}finally{G.P.render=render}let most=0;for(const a of rise)most=Math.max(most,rise.filter(b=>b>=a&&b<a+1).length);return {rises:rise.length,mostInOneSecond:most,shells:show.log.length}})
 console.log(report.flash)
 if(report.flash&&report.flash.mostInOneSecond>2)fail.push('Too many flashes')
 await page.evaluate(()=>G.play())
 for(const s of [1500,1739]){await page.evaluate(s=>{const render=G.P.render;try{G.P.render=()=>{};for(let n=0;n<18000&&G.r.s<s&&!G.ride.done;n++)G.step(1/60)}finally{G.P.render=render}},s);for(let i=0;i<4;i++)await run((s===1500?'lake-':'finish-')+i,s===1500?.8:.62)}
 report.result=await page.evaluate(()=>({done:G.ride.done,time:G.ride.time,falls:G.ride.falls}))
 if(!report.result.done||report.result.falls)fail.push('Ride failed')
 }else{
 await page.evaluate(()=>G.play())
 // Skip redundant GPU submissions between samples but keep every simulation step.
 for(const s of [...(process.env.PLACES||'26,60,140,191,205,330,700,900,1200,1560,1725').split(',').map(Number),2000]){
 const state=await page.evaluate(s=>{
 const render=G.P.render
 try{
 G.P.render=()=>{}
 for(let n=0;n<18000&&G.r.s<s&&G.st.mode==='play';n++)G.step(1/60)
 }finally{G.P.render=render}
 return {s:G.r.s,done:G.ride.done,time:G.ride.time,falls:G.ride.falls,mode:G.st.mode}
 },s)
 console.log(s,state.s,state.mode)
 if(s===2000){report.result=state;if(!state.done||state.falls)fail.push('Ride failed');break}
 await page.waitForTimeout(150)
 const img=await page.evaluate(()=>{G.snap();for(let i=0;i<6;i++)G.step(1/60);return G.R.domElement.toDataURL('image/jpeg',.94)})
 fs.writeFileSync(dir+'/'+s+'.jpg',Buffer.from(img.split(',')[1],'base64'))
 }
 }
 if(fail.length)process.exitCode=1
}finally{fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));await browser.close();server.close()}
