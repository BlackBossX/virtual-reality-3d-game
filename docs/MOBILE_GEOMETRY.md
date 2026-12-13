# Mobile geometry detail pass

The campus adds physical close-range features while keeping the existing textured building shells as the distant version. These additions follow the original facade atlas openings and are illustrative, not surveyed architectural measurements.

## What changed

- 314 window surrounds with raised jambs/lintels, projecting sills and selected lower-floor mullions. The existing textured window pane sits behind the raised frame, creating reveal depth without cutting into the building shell.
- 59 door surrounds with handles and thresholds.
- 112 roof-edge lip segments following the actual roof-cap boundaries, including different wing heights.
- Six sets of bench armrests and six polygonal waste bins beside existing benches.

Lower floors and nearby openings receive priority. The pass does not detail every window on every elevation, add interiors, or change campus building locations. Original meshes are preserved; new geometry lives in its own Blender collection.

![Close-up of physical window surrounds, door frames and handles](../kelaniya_3d_map/mobile_campus/preview_geometry_b1.jpg)

![Bench armrests and polygonal waste bin](../kelaniya_3d_map/mobile_campus/preview_geometry_furniture.jpg)

These are Blender reference renders. The runtime uses its existing Three.js lighting, so shadows and exposure will differ.

## Asset budget

| Measurement | Original campus | Detailed campus |
| --- | ---: | ---: |
| Environment triangles | 58,378 | 88,462 |
| Exported draw primitives | 90 | 132 |
| Materials | 36 | 36 |
| Embedded images | 10 | 10 |
| Campus GLB | 4.32 MiB | 6.36 MiB |

The added geometry is 30,084 triangles, below a hard 32,000-triangle addition budget. Geometry is batched by building and material rather than exported as one object per frame or handle. There are 42 added mesh batches. Counts exclude character models and do not represent an FPS measurement. Draw primitives are an asset-level count; actual rendered calls depend on visibility, stereo and other scene content.

## Distance visibility

`web/campus-details.mjs` reads `mobile_detail` and `detail_distance_m` from the GLB's object extras. It measures distance to each batch's world-space bounding box, not just its center, so details remain visible when standing beside a large building.

- Standard-view entry distance: 45 metres.
- Cardboard entry distance: 38.25 metres (85% of standard).
- Exit hysteresis: an extra 4 metres avoids rapid toggling at the boundary.
- Distance checks run approximately every 150 ms.

The original textured shells, roads, field and terraces remain visible. Only the new fine geometry switches off. Each material/building batch switches as a whole; this is additive detail culling rather than a separately simplified replacement building mesh.

Architectural detail is excluded from movement/camera raycasts to avoid making thin frames interfere with walking. The new furniture batches remain in obstacle raycasts. Existing ground rays still use the original ground/path/stair surfaces.

## Regeneration

From the repository root, using an available Blender executable:

```sh
blender --background --python kelaniya_3d_map/mobile_campus/add_mobile_geometry_details.py
python3 kelaniya_3d_map/mobile_campus/verify_export.py
blender --background --python kelaniya_3d_map/mobile_campus/verify_geometry_details.py
blender --background --python kelaniya_3d_map/mobile_campus/verify_layout_corrections.py
npm test
npm run build
```

The detail script opens the current `kelaniya_science_mobile.blend`, removes its own previous detail collection and rebuilds it. It replaces the working `.blend` and `.glb`, updates the report and creates close-up preview images. Commit or back up source assets before regenerating. The full `build_mobile_campus.py` generator also applies the detail pass after final layout corrections.

On this development machine the Snap launcher could not start inside the execution environment; the installed binary at `/snap/blender/current/blender` was used directly. Other machines should use their normal Blender executable.

Validation checks confirm the original meshes stay unchanged, repeated application produces identical geometry counts, UVs/normals are valid, no textures are added, every feature category is present, and the environment stays below 100,000 triangles. The existing layout/terrace validation and portable GLB validation also pass.

## Phone verification still needed

The budget and distance culling are design controls, not a guarantee for every phone. Test four active players, voice and Cardboard on the target devices, including sustained use and thermal throttling. The Blender previews and desktop test results do not establish mobile FPS. If performance drops, reduce the detail distance/budget before increasing renderer pixel ratio or adding dynamic shadows.

The later [photo landmark pass](PHOTO_LANDMARKS.md) adds 17,956 triangles for A8, office and planting refinements. The full campus plus signs is now 119,553 triangles; the earlier pass budgets above describe the base architectural detail stage.

See [road and canteen layout corrections](ROAD_REPAIRS.md) for clean intersections, the extended canteen road, lower canteen level and relocated auditorium tree.

The latest [campus identity update](CAMPUS_IDENTITY.md) supersedes the earlier yellow-board style, tree location and 0.9 m canteen drop, and records the current building width and asset budget.
