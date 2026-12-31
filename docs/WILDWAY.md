# Windway game guide

`npm run dev` serves the game at http://127.0.0.1:4175/WindWay/. The public game is at https://waqar-743.github.io/WindWay/.

## Rules

- Eight cars start: Waqar (you) and seven rivals (`grid.ts`). Difficulty changes rival pace, grip and how well they use boosts (`difficulty.ts`).
- Gates must be crossed in order and driving forwards. A missed gate, a fall or the water puts you back at the last gate you earned while the clock keeps running.
- Item boxes give a weapon or defence. Coins and hits earn points (`items.ts`, `race.ts`).
- The boost meter fills from drifting, following closely and pickups. Hold Shift to charge and let go in the green zone for a perfect boost (`launch.ts`).
- Drift holds the tail at an angle that steering changes, and gives a push on exit after 0.7 seconds (`drift.ts`).
- A hard enough hit breaks off half or all of the front wing, or the rear wing (`damage.ts`). The wings are cut out of the car model when the race loads (`wings.ts`) and tumble down the road (`Wreckage.tsx`). A shield prevents damage and recovering repairs it.
- Controllers use the browser's standard layout for driving and menus (`gamepad.ts`).
- Snow lowers grip and top speed, and marked black ice lowers them again. The ascent has no ramp and finishes at the summit.
- The Grand Prix circuit has 5.5 m of run-off with less grip on each side, then a solid wall. It has no ramp (`track` in `maps.ts`).
- Records, paint and settings stay on the device. There is no account or server.

## Driving on a phone

- Steer a little to trim your line. On a coarse pointer, partial analogue steering gets a small correction for the bend ahead and your position on the road (`assist.ts`). Release to stop turning. Full lock, reversing, jumps and active item spins stay under the usual rules.
- To drift, hold Drift and steer past roughly a third of full lock for 80 ms above 32 km/h. Ease off the steering to open the turn. The tail swings less on touch, and releasing Drift after 0.7 seconds of sliding still gives the exit push.
- A scrape sheds speed and slides along the rail. Keep accelerating after a head-on hit to let the nose turn away, or brake to take over. Damage comes from the collision before the car turns away.
- The chase camera sits higher and farther back on phones. Portrait has a wider lens. Reduced motion disables the extra look into bends.

## Source map

| Folder | What it holds |
| --- | --- |
| `src/game` | Rules, tracks, physics, rivals, input, saved state, and the Android menus and bridge |
| `src/vehicle` | Chase camera, car liveries, tyre marks, smoke and flames |
| `src/world`, `public/world` | Scenery, photographed skies and surfaces, and stored light for the five maps. Start with its README to add a map |
| `tools/bake` | Prepares the photographs and ray traces the light |
| `src/cinema` | The opening film before every race, with its Skip button, and the podium |
| `src/ui` | Menus, race display and results |
| `src/audio` | Synthesised engine, effects and music, plus an announcer who only calls the start, the final lap and a podium |
| `src/offline.ts`, `tools/offline.ts`, `tools/sw.template.js` | Storing the game for offline play |
| `scripts` | Tests, model optimising and Android packing |

A race runs through `loading`, `intro`, `countdown`, `running` and `finished` in `store.ts`. The rest of the game follows that state.

## Development addresses

`npm run dev` accepts these in the address: `?go` starts a race, `&skipIntro` goes to the lights, `&testDrive` lets the car drive itself, `&map=alpine|town|jungle|snow|circuit` picks the map and `?page=garage` opens a page. They are not in the public build, except `map`.

- `node tools/play.mjs jungle` drives a whole race, listens to the sound level and pictures the podium.
- `node tools/measure.mjs` reports frame rate, draw calls and triangles for each map.
- `node tools/film.mjs circuit` steps through the opening film and saves one sheet of pictures.
- `node tools/shot.mjs <url> <file>` takes a screenshot.

They expect the development server on port 4175 and Chrome.

## Tests

`npm run test:game` runs the race rules, launch boosts, full physics laps in both cars, barriers, all maps, the interface in Chrome, the race display at five screen sizes and the announcer's cue sheet. `npm run test:android:bridge` covers the Android cockpit at real phone sizes. `npm run test:scenery` builds each map and checks that nothing stands on the driving line. After `npm run build`, `npm run test:build` checks the published files and size, and `npm run test:offline` plays with the network off.

Run `node scripts/test-driving.mjs` for rail impacts, camera framing, drift exits and seeded races on all five tracks. The simulated driver updates every 100 ms with 150 ms of delay, noisy steering and the touch wheel's rise and release times. Check thumb reach, display lag and sight lines on a real phone.
