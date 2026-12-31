# Down the Wall

**[Play Down the Wall](https://truepushkar.github.io/down-the-wall/)** · Made by Pushkar

Choose the Great Wall at sunrise or Diwali Nights in a fictional Rajasthan hill fort. Both rides follow the same 1.74 km course down to the lake. It runs in a browser. No engine, no build step, nothing to install: plain JavaScript modules, three.js for the picture, Jolt Physics for the falls.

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

Direct links for a running local server are [Great Wall](http://localhost:5220/?world=sunrise) and [Diwali Nights](http://localhost:5220/?world=diwali). A direct link opens that world's menu.

### How the night ride works

- `site/js/night.js` sets the sky, distant fireworks, haze and moonlit colours in the compositing pass, before antialiasing and bloom.
- `site/js/fort.js` builds six sandstone gates and batches the lamps. The wall worker exports anchor points on surviving coping stones. The same route file still controls the wheels and collisions.
- `site/js/festival.js` adds the night score and distant firework reports to the existing mixer. The score is optional. A missing recording does not stop the ride.

### Review checks

Use Chrome and install Playwright for the optional browser tests. Run the following from this folder. Reports and footage are written to a sibling folder named `review`.

```
node tests/ride.mjs
node tests/selection.mjs
node tests/worlds.mjs diwali 1 shots
node tests/worlds.mjs sunrise 0 shots
node tests/worlds.mjs diwali 1 live
node tests/worlds.mjs diwali 1 slow
node tests/worlds.mjs diwali 1 network
node tests/preview.mjs
```

Choose either world and use 1 for the leap or 0 for the longer route. The screenshot test skips GPU draws between samples. Use the live profiles to measure frame times. The slow profile uses 4× CPU throttling. The network profile uses 10 Mbit/s. Timing arrays list sample count, median, 95th percentile and maximum.

## Keys

| Key | What it does |
|---|---|
| W / S | pedal / brake |
| A / D | lean and turn, in the air: whip |
| Space | hold, let go to jump. A longer hold jumps higher |
| Shift, E | in the air: no hands, superman |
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
| `rider.js`, `bike.js` | the man and the bike |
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
