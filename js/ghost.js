// Record the rendered transform plus the inputs used to pose the rider.
// Keep one replay per world, mode and route. No physics objects enter the scene.
import * as T from 'three'
import {mat} from './core.js'
import {rideState,GRABS,SPINS} from './ride.js'
const tricks = [...GRABS,...SPINS]
const pose = 'v lean pitch steer crouch pop pedal air airT vy hgt trick bars tail crank wf wr sf sr tuck'.split(' ')
const size = 11+pose.length
let database
function open() {
  return database ||= new Promise((ok,no)=>{
    const req = indexedDB.open('wall.replays',1)
    req.onupgradeneeded = () => req.result.createObjectStore('best')
    req.onsuccess = () => ok(req.result)
    req.onerror = req.onblocked = no
  })
}
async function access(key,data) {
  const db = await open()
  return new Promise((ok,no)=>{
    const tx = db.transaction('best',data?'readwrite':'readonly'), store = tx.objectStore('best')
    const req = data ? store.put(data,key) : store.get(key)
    tx.oncomplete = () => ok(req.result)
    tx.onabort = tx.onerror = no
  })
}
export function ghost(ctx) {
  const {S,K} = ctx, r = rideState(), q = new T.Quaternion, v = new T.Vector3
  let actor, building, frames, replay, key, time, cursor, count, ticket = 0
  const mark = new T.Group, gold = mat({frag:'alb=vec3(.8,.38,.02);emi=vec3(1.7,.68,.05);'})
  for (const side of [-1,1]) {
    const flag = new T.Mesh(new T.BoxGeometry(.08,2,.08),gold)
    flag.position.set(side*1.5,1,0)
    mark.add(flag)
  }
  mark.visible = false
  S.add(mark)
  async function build() {
    const model = await (await import('./rider.js')).build({...ctx,festive:false})
    model.root.name = 'best-run-ghost'
    model.root.visible = false
    const seen = new Set()
    model.root.traverse(o=>{
      if (!o.isMesh) return
      o.userData.noShadow = true
      const m = o.material
      if (!m.userData.core) {o.visible=false;return}
      if (seen.has(m)) return
      seen.add(m)
      m.fragmentShader = m.fragmentShader.replace('void main(){','void main(){if(mod(gl_FragCoord.x+gl_FragCoord.y,2.)<1.)discard;').replace('oC=vec4(max(vec3(1e-4),','oC=vec4(vec3(.14,.55,.82)+.3*max(vec3(1e-4),')
    })
    await ctx.P.queue(model.root)
    await ctx.P.warm(model.root)
    S.add(model.root)
    actor = model
  }
  function stop() {
    ticket++
    replay = frames = null
    mark.visible = false
    if (actor) actor.root.visible = false
  }
  return {
    stop,
    clear() {
      const prefix = 'v1.'+document.documentElement.dataset.world+'.'
      open().then(db=>{
        const store = db.transaction('best','readwrite').objectStore('best')
        store.delete(IDBKeyRange.bound(prefix,prefix+'~'))
      }).catch(()=>{})
    },
    start(id,best) {
      stop()
      key = 'v1.'+document.documentElement.dataset.world+'.'+id
      time = cursor = count = 0
      frames = new Float32Array(size*1800)
      const token = ticket
      if (best>0) access(key).then(data=>{
        if (ticket!=token || data?.best!==best || !(data.frames instanceof Float32Array) || !data.frames.length || data.frames.length%size) return
        replay = data.frames
        return building ||= build()
      }).catch(()=>{})
    },
    save(best) {
      if (frames && count) access(key,{best,frames:frames.slice(0,count*size)}).catch(()=>{})
      stop()
    },
    update(dt,root,state,section,marker) {
      if (!frames || !root) return
      // The official clock starts on the first pedal stroke.
      time = ctx.ride.time
      mark.visible = marker>K.START && marker<K.FINISH
      if (mark.visible) {
        const p = K.at(marker)
        mark.position.set(p.x,p.y,p.z)
        mark.rotation.y = -p.h
        mark.updateMatrixWorld(true)
      }
      if (time>0 && time*15>=count) {
        if (count*size===frames.length) {
          const next = new Float32Array(frames.length*2)
          next.set(frames)
          frames = next
        }
        let i = count++*size
        frames[i++] = time
        frames[i++] = section
        frames[i++] = state.crash
        frames[i++] = tricks.indexOf(state.trickId)
        root.position.toArray(frames,i)
        root.quaternion.toArray(frames,i+3)
        i += 7
        for (const k of pose) frames[i++] = state[k] || 0
      }
      if (!actor || !replay) return
      const a = replay, o = actor.root
      o.visible = false
      while (cursor+size<a.length && a[cursor+size]<=time) cursor+=size
      const i=cursor, j=i+size
      if (j>=a.length || a[i+1]!=section || a[j+1]!=section || a[i+2] || a[j+2]) return
      const t = Math.max(0,(time-a[i])/(a[j]-a[i] || 1))
      o.position.fromArray(a,i+4)
      v.fromArray(a,j+4)
      if (v.distanceToSquared(o.position)>36) return
      o.position.lerp(v,t)
      const d = root.position.distanceToSquared(o.position)
      if (d<.85 || d>16000) return
      o.quaternion.fromArray(a,i+7).slerp(q.fromArray(a,j+7),t)
      r.trickId = tricks[a[i+3]]
      for (let k=0;k<pose.length;k++) r[pose[k]]=a[i+11+k]*(1-t)+a[j+11+k]*t
      r.air = a[i+11+pose.indexOf('air')]
      actor.pose(r,dt)
      o.visible = true
      o.updateMatrixWorld(true)
    }
  }
}
