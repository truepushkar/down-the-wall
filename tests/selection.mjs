// Disposable Chrome profile. Serve from a subdirectory like GitHub Pages.
import {createRequire} from 'node:module'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {serve} from '../start.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const dir='../review'
fs.mkdirSync(dir,{recursive:true})
const server=await serve(0)
const handler=server.listeners('request')[0]
server.removeListener('request',handler)
server.on('request',(req,res)=>{
 if(!req.url.startsWith('/down-the-wall/'))return res.writeHead(404).end()
 req.url=req.url.slice('/down-the-wall'.length)
 handler(req,res)
})
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
const errors=[],urls=[]
page.on('request',r=>urls.push(r.url()))
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
page.on('console',m=>{if(m.type()==='error'||m.text().startsWith('module '))errors.push(m.text().slice(0,320))})
const url='http://localhost:'+server.address().port+'/down-the-wall/'
try {
 await page.goto(url)
 await page.waitForLoadState('networkidle')
 await page.screenshot({path:dir+'/worlds.jpg',quality:92})
 assert(!urls.some(x=>x.includes('/js/main.js')))
 await page.setViewportSize({width:390,height:844})
 await page.screenshot({path:dir+'/portrait.jpg'})
 await page.setViewportSize({width:1440,height:900})
 await page.evaluate(()=>localStorage.setItem('wall.best','{"time":88,"jump":44}'))
 for(const world of ['diwali','sunrise']){
   urls.length=0
   await page.locator('.'+(world==='diwali'?'dusk':'dawn')).focus()
   await page.keyboard.press('Enter')
   await page.waitForFunction(()=>window.READY&&G.ui.screen==='menu',null,{timeout:100000})
   await page.waitForTimeout(900)
   await page.screenshot({path:dir+'/'+world+'-menu.jpg'})
   console.log(world,await page.evaluate(()=>[G.ui.records,G.mods.wall.lamps?.length,G.ui.screen]))
   const night=world==='diwali'
   assert(!urls.some(x=>night?x.includes('/assets/towers/'):x.includes('diwali.')))
   const key=night?'wall.best.diwali':'wall.best',other=night?'wall.best':'wall.best.diwali'
   const read=()=>page.evaluate(()=>({...localStorage}))
   const before=await read()
   assert.deepEqual(await page.evaluate(()=>G.ui.records),night?{time:0,jump:0}:{time:88,jump:44})
   await page.waitForFunction(()=>G.snd?.ready)
   await page.getByRole('button',{name:'Play',exact:true}).click()
   await page.waitForFunction(()=>G.st.mode==='play')
   await page.waitForTimeout(1000)
   console.log(await page.evaluate(()=>[G.snd.running,!!G.snd.graph?.score,G.r.s]))
   assert.equal(await page.evaluate(()=>!!G.snd.graph?.score),night)
   await page.evaluate(()=>{G.ui.jump(71);G.pause();G.resume();G.play()})
   assert.equal(JSON.parse((await read())[key]).jump,71)
   await page.evaluate(()=>G.ui.finish({time:82,jump:75,falls:0}))
   assert.equal((await read())[other],before[other])
   await page.reload()
   await page.waitForFunction(()=>window.READY&&G.ui.screen==='menu',null,{timeout:100000})
   assert.deepEqual(await page.evaluate(()=>G.ui.records),{time:82,jump:75})
   await page.waitForTimeout(800)
   await page.locator('#mn').getByRole('button',{name:'Settings',exact:true}).click()
   page.once('dialog',dialog=>dialog.accept())
   await page.getByRole('button',{name:'Clear records for this world'}).click()
   await page.locator('#settings').getByRole('button',{name:'Back',exact:true}).click()
   assert.equal((await read())[other],before[other])
   assert.deepEqual(JSON.parse((await read())[key]),{time:0,jump:0})
   await page.getByRole('button',{name:'Change world'}).click()
   await page.waitForURL(url)
 }
 assert.deepEqual(errors,[])
 console.log('World switching, storage, audio and reset checks passed')
}finally{console.log(errors);await browser.close();server.close()}
