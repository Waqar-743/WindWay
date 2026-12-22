# Performance notes

Measured with `node tools/measure.mjs` on 22 December 2026: Chrome at 1280 × 720, automatic graphics, development build, on a laptop with Intel UHD 620 graphics and 8 GB of memory. Eight cars on track, averaged over ten seconds of driving. Ranges are from repeated runs.

| Map | Frames per second | Draw calls | Triangles |
| --- | --- | --- | --- |
| Alpine Loop | 46 to 55 | 95 | 304,000 |
| Old Town | 50 to 60 | 82 | 310,000 |
| Canopy Run | 38 to 45 | 82 | 281,000 |
| Frostbite Ascent | 58 to 59 | 88 | 276,000 |
| Windway Grand Prix | 57 to 60 | 80 | 250,000 |

Phones were not measured.

## How it stays light

- Scenery is drawn in instanced batches by area, and areas beyond the fog are skipped.
- Rivals use a lighter car model (about 127 KB). Your own car is about 450 KB.
- Automatic graphics lower the resolution when the frame rate stays under 42, at most three times in a race.
- Low graphics turn off shadows and shorten the view. High adds mist, light shafts and glossy paint.
- Physics runs at a fixed 60 steps per second, whatever the frame rate.

## Download

The site is 6.1 MB (it was 52 MB). Offline play stores 5.2 MB. `npm run test:build` fails if the site passes 12 MB or offline storage passes 9 MB.
