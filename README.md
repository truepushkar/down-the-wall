# Down the Wall

**[Play Down the Wall](https://truepushkar.github.io/down-the-wall/)** · Made by Pushkar

Ride the Great Wall at sunrise, Diwali Nights in a fictional Rajasthan hill fort, or alternate between them in Both Worlds. Time Run and Stunt Run follow the original 1.74 km descent. Endless generates more wall as you ride. The game uses plain JavaScript modules, three.js for rendering and Jolt Physics for falls.

[![The rider of Diwali Nights in the air above the lit wall](docs/showcase.jpg)](docs/showcase.mp4)

**[Watch the one-minute showcase](docs/showcase.mp4)**: menus, Stunt Run in both worlds, Endless and the finish of a Time Run, ridden by the autopilot.

## Start it

You need Node.js (any version from 18) or Python 3. Open a terminal in this folder and type one line:

```
node start.mjs
```

or, if you have Python and no Node:

```
python start.py
```

Then open http://localhost:5220 in Chrome or Edge on a computer. Other browsers were not tested with this package. A double click on `index.html` does not work: a page with modules and workers needs a server, and this is a very small one.

Choose a landscape with the mouse or use Tab and Enter. **Change world** returns to the selection screen. **Ride again** keeps the current world. Fastest time and longest jump are stored separately in this browser. The original Great Wall scores stay in place. Settings → Clear records for this world resets only the selected world.

Direct links for a running local server are [Great Wall](http://localhost:5220/?world=sunrise) and [Diwali Nights](http://localhost:5220/?world=diwali). [Both Worlds](http://localhost:5220/?world=both) combines them. A direct link opens that world's menu.

### Game modes

| Game | What it is |
|---|---|
| Time Run | The wall as it is. Reach the last gate as fast as possible |
| Stunt Run | Link tricks for medals and goals. Normal and Pro save separate scores. |
| Endless | Ride for distance with three lives. A crash costs a life and drops your combo. Red hearts restore one life up to three. |
| Both Worlds | Start at sunrise and alternate between the Great Wall and Diwali Nights every two sections under Endless rules. |

**New route** changes your route number and starts a separate distance record. Each route is repeatable. Gaps get longer, corners tighten and boosts become less frequent. Gold posts mark your best distance. Earlier timed Endless scores stay separate.

After a personal best, a translucent ghost replays your ride on the same course. Replays use browser storage. If storage is unavailable the ride still works.

In the air, hold Q + Shift for a barspin, Q + C for a tailwhip, E + C for a nac-nac, E + Shift for a heel-clicker or F + Shift for a cliffhanger. Hold Q while coasting for a manual or pedal for a wheelie. Release a spin early so the bike finishes turning in time. Pro disables automatic alignment. Pump the downhill side of rollers with Space to gain speed.

- The ride module keeps Time Run physics in T, Normal in TS and Pro in TP.
- sections.js generates and tests the route. section_worker.js builds scenery and endless.js switches sections inside the gallery.
- `site/js/course.js` chooses ramps and obstacles from checked places. `props.js` draws them, `props_worker.js` builds the ramps ahead of time.
- `?game=stunt&bot=1` or `?game=endless&bot=1` lets the autopilot play. `?seed=7` gives the same Endless course every time.

### How the night ride works

- `site/js/core.js` turns the sun into moonlight for this world only (`NIGHT`, `uMoon`) and adds two rows of lamp light beside the rider and the light of the last fireworks (`uLp`, `uBuC`).
- `site/js/night.js` draws the sky, the stars, the thin cloud and the haze, before antialiasing and bloom.
- `site/js/fireworks.js` plans and draws the fireworks, their reflections in the lake and the fountains beside the gates. Bursts keep at least half a second between them, so there are fewer than three flashes a second. `prefers-reduced-motion` gives fewer and softer ones and keeps the menu and finish cameras still.
- `site/js/festival.js` adds the night score to the mixer and plays the report of every planned burst, later and duller with distance. The score is optional. A missing recording does not stop the ride.
- `site/js/fort_geo.js` shapes the six gates, `fort_mat.js` is their stone, `palace.js` places three palaces and the towns, `fort.js` puts them together and batches the lamps. The wall worker exports anchor points on surviving coping stones. The same route file still controls the wheels and collisions.
- The rider wears festival clothes in this world: `site/assets/rider/rider_c_diwali.avif` (and its small copy in `assets/lo`) is the painted cloth, `site/js/safa.js` adds the turban with its loose end, the marigolds and the small lights on the bag. The Great Wall rider is the original one.
- `SAND` in `site/js/wall_mat.js` recolours the riding wall as sandstone.
- Automatic quality aims at about 43 pictures a second here and at 60 in the Great Wall world (`want` in `main.js`).

### Review checks

Use Chrome and install Playwright for the optional browser tests. Run the following from this folder. Reports and footage are written to a sibling folder named `review`.

```
node tests/ride.mjs
node tests/stunts.mjs
node tests/sections.mjs 500
node tests/stream.mjs both
node tests/endless.mjs both 10
node tests/games.mjs diwali stunt
node tests/showcase.mjs
node tests/games.mjs sunrise endless
node tests/games.mjs diwali live
node tests/selection.mjs
node tests/worlds.mjs diwali 1 shots
node tests/worlds.mjs sunrise 0 shots
node tests/worlds.mjs diwali 1 live
node tests/worlds.mjs diwali 1 slow
node tests/worlds.mjs diwali 1 network
node tests/worlds.mjs diwali 1 moments
node tests/worlds.mjs diwali 1 calm
node tests/preview.mjs
node tests/preview.mjs stunt diwali
```

Choose either world and use 1 for the leap or 0 for the longer route. The screenshot test skips GPU draws between samples. Use the live profiles to measure frame times. The slow profile uses 4× CPU throttling. The network profile uses 10 Mbit/s. Moments captures the menu shot, the lake and the finish and counts flashes; calm repeats it with reduced motion. Timing arrays list sample count, median, 95th percentile and maximum.

## Keys

| Key | What it does |
|---|---|
| W / S | pedal / brake |
| A / D | lean and turn, in the air: whip |
| Space | hold, let go to jump. A longer hold jumps higher |
| Shift, E | in the air: no hands, superman |
| S / W, A / D | Stunt Run and Endless, in the air: backflip / frontflip, spin |
| Q, F, C | Stunt Run and Endless, in the air: whip, tabletop, can-can |
| Shift, Q | Stunt Run and Endless, on the ground: boost, wheelie |
| Mouse | look around |
| R | back to the last tower |
| Esc | pause |

A gamepad works too.

## See it drive by itself

- http://localhost:5220/?bot=1 the autopilot rides
- `?s=600` start 600 m down the wall, `?q=high` or `medium`, `low`, `tiny` fix the graphics
- `?m=terrain,wall,rider` load only these parts

## Check your changes

```
node tests/ride.mjs
```

This plays the whole ride in a second, without a picture. If the autopilot reaches the finish, your route is possible. For pictures and errors from the real page: `npm install playwright` once, then `node tests/browser.mjs`.

## Where to change what

| You want to change | Open | Look for |
|---|---|---|
| The route: length, turns, stairs, gaps | `site/js/track.js` | `PLAN`, one line per piece: length in m, turn in degrees (+ is right), slope, kind (`d` paved, `s` stairs, `g` gap, `T` tower), name |
| Ramps, plank bridges, things in the way | `site/js/track.js` | `RAMPS`, `BRIDGES`, `OBST` |
| How the bike rides: grip, brakes, jump, air | `site/js/ride.js` | `T`, one line with all numbers |
| The camera and the mouse | `site/js/main.js` | `function camera` |
| The bike's paint and logo | `site/js/bike.js`, `site/assets/rider/bike_k.*` | `paint under clear coat` |
| The sun | `site/js/track.js` | `SUNV`: direction and height in degrees |
| Season, colour of the leaves | `site/js/forest.js` | `PAL`, three colours per kind of tree |
| Mist and haze | `site/js/core.js` | `uFog` |
| Colour of the final picture | `site/js/core.js` | `uG`: bloom, contrast, saturation, gain |
| Menu, keys, hints, medals | `site/js/ui.js`, `site/css/ui.css` | `CONTROLS`, `HINTS`, `MEDALS` |
| Steps of the automatic quality | `site/js/main.js` | `STEPS` |

Three things to know before you change the route:

1. **Keep every piece that has a name.** The code looks for `'sweep1'`, `'T3'` and so on. Change their numbers, add new pieces without a name, but do not delete a named one.
2. **The ground follows you.** The mountains were made for the old route. When `PLAN` changes, `site/js/route_check.js` notices it and lifts the ground under the new wall while the game loads. The last gate always stays at the height of the lake. This is made for trying things out. The mountains, their shade and the mist stay where they were, so a route that turns towards a mountain gets dark. Look at the whole new route before you share it.
3. **Towers stay flat and straight.** Slope 0 and turn 0 for every `T`.

If you move the sun, know that the shade of the mountains (`assets/terrain/field.pak`) and the light inside the towers were calculated for the old sun. A few degrees are fine.

## What each file does

| File in `site/js` | Job |
|---|---|
| `track.js` | the route: the only place that knows where the wall is. Everybody else asks it |
| `ride.js` | the ride itself: 240 steps a second, no picture, no three.js |
| `pilot.js` | the autopilot for tests |
| `main.js` | puts the parts together: input, camera, modes, loading, automatic quality |
| `core.js`, `sky.js` | the picture: air, sun, shadows, mist, sharpening over time, colour |
| `tex.js`, `tex_worker.js` | pictures: small ones first, full ones after the menu |
| `masonry.js` | stone, tile and wood for everything that is built |
| `terrain*.js` | mountains, lake, rocks, boulders |
| `route_check.js` | moves the ground when you change the route |
| `wall*.js` | the wall: every brick near you is a real brick |
| `towers*.js` | six towers with doors, lanterns, flags, fires |
| `forest*.js`, `plants*.js` | trees and grass, and the wind in them |
| `rider.js`, `bike.js`, `safa.js` | the man, the bike, and what he wears in Diwali Nights |
| `phys.js`, `crash.js`, `loose.js` | Jolt Physics: falls and fruit baskets |
| `life.js` | birds, falling leaves, dust |
| `sound.js` | all sound |
| `ui.js` | menu, settings, result |
| `multi.js`, `pak.js`, `pak_w.js`, `tick.js` | many pieces in one draw, packed files, pauses for the page |

World: metres, `+y` up, `-z` north, `+x` east. `s` is the distance along the wall, `t` the metres to the right of its middle.

The files in `site/assets` ending in `.pak`, `.bin` and `.glb` are packed, `pak.js` and the workers next to it open them. A normal 3D program will not read them. The scripts that made the mountains, the towers, the trees and the rider before the game are not in this package.

## Deployment

GitHub Pages serves the contents of `site/` from the `gh-pages` branch. After changing the game on `main`, run `git subtree push --prefix site origin gh-pages` to deploy it.

## Licence

The code is MIT: use it, change it, sell it, keep the licence file. Scans and source sound effects are CC0. The Diwali score is generated music. three.js and Jolt Physics are MIT, the font is under the Open Font License. Details: `licenses/README.md`.
