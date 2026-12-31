// builds the plank ramps of Stunt Run and Endless away from the picture: message in = keys of course.js RAMPS, out = points of each
import {ramp} from './wall_wood.js'
import {RAMPS} from './course.js'
onmessage = e => {
  for (const key of e.data) {
    const s = ramp(RAMPS[key]), r = {key,o:s.o,p:s.p.out(),k:s.k.out(),t:s.t.out(),c:s.c.out(),ix:{}}, T = [r.p.buffer,r.k.buffer,r.t.buffer,r.c.buffer];
    for (const k in s.ix) {
      r.ix[k] = new Uint32Array(s.ix[k]);
      T.push(r.ix[k].buffer)
    }
    r.at = new Uint8Array(r.c.length/4);
    for (let i = 0;i < r.at.length;i++) r.at[i] = r.c[i*4+3];
    T.push(r.at.buffer);
    postMessage(r, T)
  }
  postMessage(null)
}
