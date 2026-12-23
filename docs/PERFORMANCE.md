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
- Automatic graphics lower the resolution when the frame rate stays under 42, at most three times in a race.
- Low graphics turn off shadows and shorten the view. High adds mist, light shafts, glossy paint, shadows for every car and sharper ground.
- Phones load half-size pictures.
- Physics runs at a fixed 60 steps per second, whatever the frame rate.

## Download

The home page is 0.4 MB. The first race brings the total to about 4.3 MB, because it loads only its own map. The whole site is 11.2 MB, up from 6.1 MB before the photographs. Offline play stores 10.3 MB in the background. `npm run test:build` fails if the site passes 14 MB or offline storage passes 12 MB.
