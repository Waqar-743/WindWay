# WindWay world kit

WorldStage runs inside Physics. GameScene remounts Physics when the level changes. Build after activateMap and always use live imports from game/track and game/trackBarriers. Avoid file-level snapshots of the layout.

## How the picture is made

| File | What it does |
| --- | --- |
| `assets.ts` | Downloads one map's pictures from `public/world` and holds them. A missing picture falls back to a plain or drawn one |
| `Horizon.tsx` | The photographed sky, the reflections made from it and the haze |
| `Sunlight.tsx` | Sun, sky light, camera exposure and the sun's glare |
| `light.ts` | Adds the stored sun and sky light to a material |
| `grade.ts` | The film look, built into every material |
| `surface.ts`, `course.tsx`, `circuitSurface.ts` | Photographed ground and road, laid out in metres |
| `kit.ts`, `paint.ts` | Instanced blocks, trees and cards, and the stack of tile pictures they use |

Sun and sky light on the scenery are ray traced ahead of time (`tools/bake`) and stored in two files per map: `light.avif`, a top-down picture for the ground, and `light.bin`, a grid of cells for everything else, cars included. Red is sun, green is open sky. Only cars cast live shadows. Call `receiveWorldLight`, `receiveGroundLight` or, for foliage, `receiveLeafLight` in a material's `onBeforeCompile`, after your own edits.

## Bake the light again

Do this after moving scenery, trees or the sun. A plain computer is enough; no graphics card is needed.

1. `pip install embreex opencv-python-headless pillow numpy`
2. `npm run dev`, then `node tools/bake/export.mjs scenes`
3. `python3 tools/bake/assets.py public/world sky` writes the skies and `sky.json`. Add `surfaces` for the ground pictures.
4. `sh tools/bake/all.sh scenes public/world`
5. `python3 tools/bake/pack.py public/world src/world/baked.json`

## Add a map

1. In index.tsx add your map next to District and Wild. Add its sky to `SKIES` in `tools/bake/assets.py`, its fog range in Horizon.tsx, its light in Sunlight.tsx and its surfaces in assets.ts.
2. Follow District.tsx. Memoise a new Kit, populate it once and call finish once. Mount it as a primitive, call tick(camera, seconds, far) each frame, use zero seconds for reduced motion and dispose on unmount. Use profile.dense to cap small decoration, but keep the same trees and buildings in every quality level because their shadows are stored. Rendering uses distance and frustum culling by area.
3. Call roadside(kit, false) for barrier visuals, bridge supports, gantry, marker posts, race boards, crowd and jump stripes. For an open course skip jump stripes and use your own finish treatment. Mount Course separately for the track, checkpoint state and static physics. Its alpine prop adds the three valley slabs. Jungle needs its own named slabs and station. Snow needs its own slab and hurdle colliders. Neither belongs in Course. Retain the original collider names and dimensions.
4. Supply a map-specific terrain with landMaterial and set `userData.ground = true` on its meshes, so the bake can find them. surface.ts terrain is for the two closed maps only. Keep the first vertex on roadHalfWidthAt(t) at the sampled track height. The valley height function assumes a river centred on world Z zero. It is unsuitable for the ascent.

## Coordinates and drawing

Kit.at(point, yaw) copies a world anchor and rotation. Local +X is track right, +Y is up and +Z is tangent when using a track frame. Kit.point converts back to world space. Kit.beam takes world endpoints and changes the anchor. The box arguments are centre XYZ, full size XYZ, colour, tile, yaw, pitch, roll and shape. Angles are radians. Use round sparingly. Kit.card faces local +Z. Turn it by half pi along a verge. Kit.tree plants one photographed tree that turns towards the camera; its size is the full height.

| Tiles | Artwork |
| --- | --- |
| 0, 1, 2, 22, 25, 27 | concrete, brick, stone, corrugated metal, boards and plaster, repeated in metres |
| 3, 4, 28, 40 | old, lit, town and chalet windows |
| 5–15 | signs |
| 16, 17, 33, 34 | two conifers or palms, two broadleaf trees |
| 18, 30, 31, 35 | grass, plants and bushes |
| 19, 36, 37, 38 | spectators |
| 20, 21, 23, 24, 26, 29 | chevrons, lamp halo, awning, checks and grille |
| 32 | rock |
| 39 | plain glass, chosen by colour |
| 41, 42, 43 | two shopfronts and a door |
| 44, 45 | clay and slate roof |

Use seededRandom for stable decoration. Keep solid decoration outside the driveable corridor, checking neighbouring frames in tight corners. Physics uses the original ribbonGeometry and jumpRampGeometry. No scenery instance implicitly creates a collider.
