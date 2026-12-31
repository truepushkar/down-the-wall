// Record only the WebGL canvas and the game's mixer, never the desktop or microphone.
import {serve} from '../start.mjs'
import {createRequire} from 'node:module'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
// node tests/preview.mjs [time|stunt|endless] [world]
const [game='time',world='diwali']=process.argv.slice(2),out='../review/'+(game==='time'?'ride':'ride-'+game+'-'+world)+'.webm'
const server=await serve(0)
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11']})
const page=await browser.newPage({viewport:{width:1280,height:720}})
page.on('pageerror',e=>console.log(e.message))
page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,180))})
fs.mkdirSync('../review',{recursive:true})
try{
 await page.goto('http://localhost:'+server.address().port+'/?world='+world+'&bot=1&man=1&seed=3')
 await page.waitForFunction(()=>window.READY&&G.snd?.ready&&(G.snd.graph?.score||!location.search.includes('diwali'))&&G.mods.crash?.world,null,{timeout:120000})
 await page.mouse.click(8,8)
 await page.waitForTimeout(900)
 await page.exposeFunction('savePart',data=>fs.appendFileSync(out,Buffer.from(data,'base64')))
 fs.writeFileSync(out,'')
 await page.evaluate(async game=>{
   const canvas=G.R.domElement, ctx=G.snd.ctx, output=ctx.createMediaStreamDestination()
   G.snd.graph.vol.connect(output)
   const stream=canvas.captureStream(30)
   stream.addTrack(output.stream.getAudioTracks()[0])
   const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:6200000})
   let saved=Promise.resolve()
   recorder.ondataavailable=e=>{saved=saved.then(async()=>{
     const data=new Uint8Array(await e.data.arrayBuffer())
     for(let i=0;i<data.length;i+=32768)await window.savePart(btoa(String.fromCharCode(...data.subarray(i,i+32768))))
   })}
   const stopped=new Promise(resolve=>recorder.onstop=resolve)
   G.play(game);G.ui.show('play')
   G.U.uT.value=11
   recorder.start(500)
   let t=performance.now(),elapsed=0
   while(elapsed<(game==='time'?16:24)){
     const next=await new Promise(requestAnimationFrame)
     const dt=Math.min(.05,Math.max(.004,(next-t)*.001))
     G.step(dt)
     elapsed+=dt
     t=next
   }
   recorder.stop()
   await stopped
   await saved
 },game)
 for(const s of [65,196,1585]){
   const result=await page.evaluate(([s,game])=>{
     G.play(game)
     G.ride.reset(s,12)
     G.step(1/60)
     G.ride.crash('fall')
     const hit=G.r.crash
     const render=G.P.render
     try{
       G.P.render=()=>{}
       for(let i=0;i<105;i++)G.step(1/60)
     }finally{G.P.render=render}
     G.step(1/60)
     return {hit,crash:G.r.crash,s:G.r.s,position:G.C.position.toArray()}
   },[s,game])
   console.log(s,result)
   assert(result.hit&&!result.crash&&result.position.every(Number.isFinite))
 }
}finally{await browser.close();server.close()}
