# Performance notes

Measured with `node tools/measure.mjs` on 22 December 2026: Chrome at 1280 × 720, automatic graphics, development build, on a laptop with Intel UHD 620 graphics and 8 GB of memory. Five cars on track, averaged over ten seconds of driving. Ranges are from repeated runs.

| Map | Frames per second | Draw calls | Triangles |
| --- | --- | --- | --- |
| Alpine Loop | 55 to 60 | 77 | 264,000 |
| Old Town | 58 to 60 | 60 | 255,000 |
| Canopy Run | 40 to 44 | 71 | 253,000 |
| Frostbite Ascent | 57 to 59 | 78 | 244,000 |

Phones were not measured.

## How it stays light

- Scenery is drawn in instanced batches by area, and areas beyond the fog are skipped.
- Rivals use a lighter car model (about 127 KB). Your own car is about 450 KB.
- Automatic graphics lower the resolution when the frame rate stays under 42, at most three times in a race.
- Low graphics turn off shadows and shorten the view. High adds mist, light shafts and glossy paint.
- Physics runs at a fixed 60 steps per second, whatever the frame rate.

## Download

The site is 6.3 MB (it was 52 MB). Offline play stores 5.5 MB. `npm run test:build` fails if the site passes 12 MB or offline storage passes 9 MB.
