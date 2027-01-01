import {serve} from '../start.mjs'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const world=process.argv[2]||'both'
const server=await serve(0),browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11','--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:960,height:540}}),errors=[]
 const error=e=>{errors.push(String(e));console.log(String(e).slice(0,1200))}
 page.on('pageerror',error)
 page.on('console',m=>{if(m.type()==='error'||m.text().startsWith('module '))error(m.text())})
 page.on('response',r=>{if(r.status()>=400)console.log(r.url())})
 await page.goto('http://localhost:'+server.address().port+'/?bot=1&man=1&world='+world)
 await page.waitForFunction(()=>window.READY,null,{timeout:120000})
 console.log('ready')
 await page.evaluate(()=>G.ui.show('menu'))
 await page.waitForTimeout(700)
 if(world==='both') {
   assert.equal(await page.locator('#mn .big').count(),1)
   await page.locator('#mn .big').click()
   await page.waitForFunction(()=>G.st.mode==='play')
 } else {
   await page.locator('#mn').getByText('Stunts · Normal').click()
   assert(await page.evaluate(()=>G.ui.pro))
   await page.evaluate(async()=>{await G.play('stunt');G.ui.show('play');G.step(1/60)})
   assert.equal(await page.evaluate(()=>G.ride.T.help),0)
   await page.evaluate(()=>{G.menu();G.ui.show('menu')})
 }
 await page.evaluate(async()=>{if(!G.way.on)await G.play('endless');G.ui.show('play');G.step(1/60)})
 for(let n=1;n<=5;n++){
   const state=await page.evaluate(()=>[G.way.n,G.stunts.distance,G.U.uMoon?.value.x,G.course.items.length])
   console.log(state)
   assert.equal(state[0],n)
   if(world==='both')assert.equal(state[2]<.5,n===3||n===4)
   await page.evaluate(()=>{G.ride.reset(120,12);G.snap();for(let i=0;i<24;i++)G.step(1/60)})
   if(n===1||n===3)await page.screenshot({path:'../review/'+world+n+'.jpg'})
   if(n===5)break
   await page.waitForFunction(()=>{G.way.frame();return G.way.ready},null,{timeout:45000,polling:16})
   await page.evaluate(()=>{G.ride.reset(G.K.LEN-29.05,11);G.step(1/60)})
 }
 await page.evaluate(()=>{for(let i=0;i<3;i++)G.stunts.event('crash');G.step(1/60)})
 assert.equal(await page.evaluate(()=>G.st.mode),'end')
 assert(await page.evaluate(()=>G.ui.own.endless.distance>3000))
 await page.evaluate(async()=>{await G.play('endless');G.ui.show('play')})
 await page.waitForFunction(()=>G.S.getObjectByName('best-run-ghost'),null,{timeout:15000})
 await page.evaluate(()=>{G.ride.reset(110,9);G.snap();for(let i=0;i<6;i++)G.step(1/60)})
 assert(await page.evaluate(()=>{const o=G.S.getObjectByName('best-run-ghost');return o.visible && o.position.distanceTo(G.K.at(120))<5}))
 await page.evaluate(()=>{G.menu();G.step(1/60)})
 assert.deepEqual(errors,[])
}finally{await browser.close();server.close()}
