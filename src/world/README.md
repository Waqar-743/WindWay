# WindWay world kit

WorldStage runs inside Physics. GameScene remounts Physics when the level changes. Build after activateMap and always use live imports from game/track and game/trackBarriers. Avoid file-level snapshots of the layout.

## Add a map

1. In index.tsx replace the appropriate fallback with your map. Keep Sunlight, which follows renderedVehicle with a quantised shadow target. Horizon installs an equirectangular sky as the background and environment. Three derives and caches PMREM for standard materials. Add a map-specific gradient, haze and fog range there. The two legacy maps still use SceneAtmosphere.
2. Follow District.tsx. Memoise a new Kit, populate it once and call finish once. Mount it as a primitive, call tick(camera, seconds, far) each frame, use zero seconds for reduced motion and dispose on unmount. Use profile.dense to cap decoration density and match far to fog. Each shape batches into 100 metre cells. Rendering uses distance and frustum culling.
3. Call roadside(kit, false) for barrier visuals, bridge supports, gantry, marker posts, race boards, crowd and jump stripes. For an open course skip jump stripes and use your own finish treatment. Mount Course separately for the track, checkpoint state and static physics. Its alpine prop adds the three valley slabs. Jungle needs its own named slabs and station. Snow needs its own slab and hurdle colliders. Neither belongs in Course. Retain the original collider names and dimensions.
4. Supply a map-specific terrain. surface.ts terrain is for the two closed maps only. Use the edge cross-sections there as a template. Keep the first vertex on roadHalfWidthAt(t) at the sampled track height. The valley height function assumes a river centred on world Z zero. It is unsuitable for the ascent. Reuse pavement or extend it for wet or icy surfaces.

## Coordinates and drawing

Kit.at(point, yaw) copies a world anchor and rotation. Local +X is track right, +Y is up and +Z is tangent when using a track frame. Kit.point converts back to world space. Kit.beam takes world endpoints and changes the anchor. The box arguments are centre XYZ, full size XYZ, colour, atlas tile, yaw, pitch, roll and shape. Angles are radians. Use round sparingly. Kit.card faces local +Z. Turn it by half pi along a verge. Kit.tree uses a tapered trunk and two intersecting foliage cards, three for dense close trees. The terrain samples the kit shade canvas at world XZ coordinates for contact shadows.

The 8 by 4 atlas in paint.ts uses row-major indices from the top left.

| Tiles | Artwork                                            |
| ----- | -------------------------------------------------- |
| 0–4   | weathering, brick, stone, broken glass, warm glass |
| 5–8   | race and fuel signage                              |
| 9–15  | shop signs                                         |
| 16–19 | pine, deciduous canopy, flowers, spectators        |
| 20–23 | chevrons, grate and lamp halo                      |
| 24–29 | awning, boards, checks, plaster, glass and grille  |
| 30–31 | available                                          |

Use seededRandom for stable decoration. Keep solid decoration outside the driveable corridor, checking neighbouring frames in tight corners. Physics uses the original ribbonGeometry and jumpRampGeometry. No scenery instance implicitly creates a collider.
