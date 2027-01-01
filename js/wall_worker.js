// lays the wall in the background: message in = {ground, gaps, AP, festival}, message out = typed arrays, transferred
import * as K from './track.js'
import {lay} from './wall_pack.js'
onmessage = e => {
  // Use the same obstacles as the ride, including world-specific omissions.
  if (e.data.obstacles) K.useRoute({...K.HOME,OBST:e.data.obstacles});
  const t = performance.now(), {out,T} = lay(e.data);
  out.ms = Math.round(performance.now()-t);
  postMessage(out, T)
}
