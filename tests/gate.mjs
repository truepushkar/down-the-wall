import {chromium} from 'playwright'
import {serve} from '../start.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const server=await serve(0),browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11']})
const dir='../review/gate-'+(process.argv[2] || 'diwali')
fs.mkdirSync(dir,{recursive:true})
try{
 const page=await browser.newPage({viewport:{width:864,height:486}}),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
 const base=process.env.GAME_URL || 'http://localhost:'+server.address().port+'/'
 await page.goto(base+'?world=diwali&bot=1&man=1&fin=1')
 await page.waitForFunction(()=>window.READY,null,{timeout:120000})
 const overlaps=await page.evaluate(()=>{
   const {S,K,T}=G, houses=S.getObjectByName('towns'), matrix=new T.Matrix4(), found=[]
   if(!houses?.count)throw Error('Missing Diwali towns')
   for(let i=0;i<houses.count;i++){
     houses.getMatrixAt(i,matrix)
     const center=new T.Vector3().setFromMatrixPosition(matrix)
     const size=new T.Vector3().setFromMatrixScale(matrix)
     const {s,d}=K.nearest(center.x,center.z)
     if(d<Math.hypot(size.x,size.z)/2+4)found.push({s:Math.round(s),d:+d.toFixed(2),height:+(center.y+size.y/2-K.axisY(s)).toFixed(2)})
   }
   return found
 })
 console.log('Buildings near wall',overlaps)
 assert.deepEqual(overlaps,[])
 for(const mode of ['time','stunt']){
  await page.evaluate(async m=>{await G.play(m);G.ui.show('play');G.snap()},mode)
  await page.waitForTimeout(900)
  for(const s of [1350,1356,1372,1388,1414,1716]){
   await page.evaluate(s=>{G.ride.reset(s,13);G.snap();for(let i=0;i<7;i++)G.step(1/60)},s)
   await page.screenshot({path:dir+'/'+mode+s+'.jpg'})
  }
  await page.evaluate(async m=>{await G.play(m);G.ui.show('play')},mode)
  const ride=await page.evaluate(()=>{
    const {ride}=G
    ride.reset(1340,15)
    ride.grace=0
    for(let i=0;i<2400 && !ride.done && !ride.falls;i++){
      G.pilot(ride,1/60,{leap:0})
      ride.update(1/60)
    }
    return {s:Math.round(ride.r.s),why:ride.why,falls:ride.falls,finish:!!ride.done}
  })
  console.log(mode,ride)
  assert(ride.finish && !ride.falls)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close();server.close()}
