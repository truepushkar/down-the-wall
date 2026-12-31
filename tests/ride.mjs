// Plays the whole ride without a picture and without a browser:  node tests/ride.mjs
// Run it after every change of site/js/track.js or site/js/ride.js. If the autopilot cannot reach the finish, a person will not either.
import * as K from '../site/js/track.js'
import { Ride } from '../site/js/ride.js'
import { pilot } from '../site/js/pilot.js'

K.setTerrain(() => -999)                       // no mountains here: only the wall itself is tested

export function play({ leap = 1, limit = 300 } = {}) {
  const log = [], R = new Ride({ event: (name, force, data) => { if (name === 'crash') log.push(`fell at ${Math.round(R.r.s)} m (${data})`) } })
  let t = 0, top = 0
  R.start()
  while (!R.done && t < limit) {
    pilot(R, 1 / 60, { leap })
    R.update(1 / 60)
    t += 1 / 60
    top = Math.max(top, R.r.v)
  }
  return { finished: !!R.done, seconds: +R.time.toFixed(1), falls: R.falls, longestJump: +R.best.toFixed(1), topSpeed: Math.round(top * 3.6), at: Math.round(R.r.s), of: Math.round(K.FINISH), log }
}

let bad = 0
for (const [name, leap] of [['with the great leap', 1], ['on the wall all the way', 0]]) {
  const r = play({ leap })
  console.log(`${name}: ${r.finished ? 'finish' : 'STUCK'} at ${r.at} of ${r.of} m in ${r.seconds} s, ${r.falls} falls, longest jump ${r.longestJump} m, top speed ${r.topSpeed} km/h`)
  for (const l of r.log) console.log('  ' + l)
  if (!r.finished || r.falls > 2) bad = 1
}
process.exitCode = bad
