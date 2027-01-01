// lays the wall in the background: message in = {ground, gaps, AP, festival}, message out = typed arrays, transferred
import {lay} from './wall_pack.js'
onmessage = e => {
  const t = performance.now(), {out,T} = lay(e.data);
  out.ms = Math.round(performance.now()-t);
  postMessage(out, T)
}
