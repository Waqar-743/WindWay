# Performance notes

Measured with `node tools/measure.mjs` on 23 December 2026: Chrome at 1280 × 720, automatic graphics, development build, on a laptop with Intel UHD 620 graphics and 8 GB of memory. Eight cars on track, averaged over ten seconds of driving. The screen shows at most 60 frames per second.

| Map | Frames per second | Draw calls | Triangles |
| --- | --- | --- | --- |
| Alpine Loop | 54 to 60 | 80 | 288,000 |
| Old Town | 58 to 59 | 76 | 332,000 |
| Canopy Run | 49 to 55 | 77 | 278,000 |
| Frostbite Ascent | 58 to 59 | 77 | 273,000 |
| Windway Grand Prix | 58 to 59 | 78 | 301,000 |

Ranges are from repeated runs. Phones were not measured.

## How it stays light

- Sunlight, shade and sky light on the scenery are ray traced ahead of time and stored (`tools/bake`). The game only reads the result, so only cars cast live shadows.
- The film look is part of every material. There is no full-screen effect pass.
- A tree is one photographed card, trimmed to the outline of its picture and lit at its corners.
- Cars, road and buildings are drawn before the land, so land hidden behind them costs nothing.
- Scenery is drawn in instanced batches by area, and areas beyond the fog are skipped.
- Rivals use a lighter car model (about 127 KB). Your own car is about 450 KB.
- Desktop Auto lowers resolution after sustained slow frames. Phone Auto changes visible detail during play.
- Low graphics turn off shadows and shorten the view. High adds mist, light shafts, glossy paint, shadows for every car and sharper ground.
- Phones with less memory load half-size pictures.
- Physics runs at a fixed 60 steps per second, whatever the frame rate.

## Phone races

The Android host requests 60 Hz and sustained performance where available while the drive is open. Touch events can reach the hardware-accelerated WebView without waiting for a batch. The menu and its audio are unmounted during play.

- Auto starts lighter on Android with limited or unknown memory, even with eight reported cores. The offline app supplies a memory hint. Low and High remain manual choices.
- After a short warm-up, two one-second samples below 42 fps or one below 28 reduce detail. Fog and scenery draw distance ease in. Distant cars share a draw call, trees thin out from the back and contact footprints replace live shadows under load. Canvas size and shader variants stay fixed during automatic adjustments.
- The next drive on that map uses the saved setting for resolution, shadows and scenery. It expires after a week. A steady 15 seconds above 54 fps earns a trial of one higher setting next drive.
- The phone loop draws every other refresh at 90 or 120 Hz. Rapier normally accumulates time in 1/60 s steps, with a 0.5 s input clamp. The phone loop spreads a stall across frames, keeping the excess time for later fixed steps. A pause or hidden tab starts a new timing interval.
- The road keeps its original vertices and triangles. Short sections on hilly roads let physics skip distant slopes. Fixed barrier and deck boxes remain active at least 32 m around the player. This is independent of graphics settings.

Run `node scripts/test-performance.mjs` to check timing, automatic quality and collision coverage. With a development server running, use

```sh
node tools/measure-phone.mjs --url=http://127.0.0.1:4175/WindWay/ --cpu=4 --quality=auto --maps=alpine,town
```

Omit `--maps` to run all five. Set `CHROME_PATH` if needed and pass extra launch flags with `--chrome-args="--flag-a --flag-b"`. The script starts each map with clean preferences and measures 20 seconds of the development test driver at 844 by 390 CSS pixels and 2.6 device scale. CPU throttling starts at countdown.

Each JSON line reports frame intervals, draw counts and CPU time per rendered frame. `worldStepMs` is inside `physicsMs`, which includes gameplay callbacks. `msPerStep` is engine time per fixed tick. `renderMs` measures draw submission. The browser's script and task totals overlap these timings. Detail runs from 0 (full) to 3 (lightest). Simulation rate counts actual fixed steps. Race rate uses periodic telemetry. Both should approach 1 during uninterrupted driving.

Laptop results vary with background work and use the host GPU. Check frame pacing, touch and tilt latency, memory pressure and heat on a real phone over several races.

## Download

The home page is 0.4 MB. The first race brings the total to about 4.3 MB, because it loads only its own map. The whole site is 11.2 MB, up from 6.1 MB before the photographs. Offline play stores 10.3 MB in the background. `npm run test:build` fails if the site passes 14 MB or offline storage passes 12 MB.
