# Down the Wall licenses

Made by Pushkar

| Part | Where | Licence |
|---|---|---|
| The code of the game | `site/js`, `site/css`, `site/index.html`, `start.mjs`, `start.py`, `tests` | MIT, see `LICENSE` |
| Mountains, wall, towers, trees, plants, bike, rider, birds: all shapes were made for this game with scripts | `site/assets` | MIT, like the code |
| Stone, brick, bark, roof, gravel, soil: scans from [Poly Haven](https://polyhaven.com), repacked | `site/assets/tex`, `site/assets/wall`, `site/assets/terrain/g*`, parts of `site/assets/plants` and of the rider's clothes | CC0 (public domain) |
| Riding and nature sounds: recordings from Freesound and the Versilian Community Sample Library, cut and mixed. Birds, bells, cloth and tyres are partly modelled | `site/assets/snd` | CC0 (public domain) |
| Diwali Nights instrumental score, generated for this game with OpenAI Sound, edited and mixed into a 69-second loop | `site/assets/snd/diwali.m4a` | Generated music, separate from the CC0 recordings |
| Original hill fort geometry, generated in JavaScript, and two previews captured from the game | `site/js/fort.js`, `site/assets/ui/dawn.webp`, `site/assets/ui/diwali.webp` | MIT, like the code |
| three.js r187 | `site/vendor/three.*.js` | MIT, `three.js-LICENSE.txt` |
| Jolt Physics (jolt-physics 1.1.2, WebAssembly build) | `site/vendor/jolt` | MIT, `jolt-physics-LICENSE.txt` |
| The letters of the menu: Hanken Grotesk, cut down to Latin | `site/assets/ui/hanken.woff2` | SIL Open Font License 1.1, `hanken-grotesk-OFL.txt` |

**Poly Haven scans:** floor_bricks_02, castle_brick_01, medieval_blocks_03, castle_wall_slates, worn_mossy_plasterwall, grey_roof_tiles, mossy_rock, forest_leaves_02, forest_floor, bark_brown_02, tree_bark_03, leaves_forest_ground, marble_cliff_05, aerial_rocks_02, dirty_concrete, garage_floor, concrete_floor_damaged_01, white_plaster_02, rock_boulder_dry, gravel.

The names on the bike and on the clothes (Skarn, Torr, Gripwall, Wanli) are made up for the game. They are not sponsors and have nothing to do with real companies. Put your own names there if you sell something with it.

## Small changes in three.js

`three.module.js` differs from the original r187 in three places. All of them only save time:

1. A uniform with `once: true` is sent to the graphics card once per program and `render()` call, not once per object (`WebGLUniforms.upload`, counted by `_epoch`).
2. After a material was sent, its `uniformsNeedUpdate` is set back to false, so it is not sent twice. For the next object with the same material only its place (`uMR`) and its number (`uId`) are sent.
3. The renderer shows its list of buffers as `renderer.attrs`, so the game can free memory that is already on the card.

If you put in another version of three.js, the game may still run, but each frame costs more, and `release()` in `main.js` needs `renderer.attrs`.
