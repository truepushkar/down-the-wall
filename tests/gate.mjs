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
 await page.goto('http://localhost:'+server.address().port+'/?world=diwali&bot=1&man=1&fin=1')
 await page.waitForFunction(()=>window.READY,null,{timeout:120000})
 for(const mode of ['time','stunt']){
  await page.evaluate(async m=>{await G.play(m);G.ui.show('play');G.ride.reset(1598,16);G.snap()},mode)
  await page.waitForTimeout(900)
  const ride=await page.evaluate(()=>{
    const {K,ride}=G
    const start=K.zone('finalStraight').a
    const carts=ride.obs.filter(o=>o.kind==='cart' && o.s>start)
    ride.reset(start+45,15)
    ride.grace=0
    for(let i=0;i<400 && !ride.done && !ride.falls;i++)ride.update(1/60)
    return {carts:carts.length,falls:ride.falls,finish:!!ride.done}
  })
  console.log(mode,ride)
  assert.deepEqual(ride,{carts:0,falls:0,finish:true})
  await page.evaluate(async m=>{await G.play(m);G.ui.show('play')},mode)
  for(const s of [1608,1638,1655,1674,1681,1695,1708,1716,1726]){
   await page.evaluate(s=>{G.ride.reset(s,13);G.snap();for(let i=0;i<7;i++)G.step(1/60)},s)
   await page.screenshot({path:dir+'/'+mode+s+'.jpg'})
  }
 }
 assert.deepEqual(errors,[])
}finally{await browser.close();server.close()}
