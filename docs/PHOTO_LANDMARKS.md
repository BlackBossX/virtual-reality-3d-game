# Photo-referenced campus landmarks

The supplied A8, Thalweta and Faculty of Science photographs and annotated map views guide these additions. Geometry is a mobile-oriented interpretation, rather than a surveyed reconstruction; occluded sides and dimensions are estimated. Existing building shells, road meshes, terraces and map footprint coordinates are preserved.

## A8

Broad red projecting fins extend above the roof edge, with recessed dark glazing, aluminium mullions and gold columns around the two lower glazed storeys. The corner tower projects beyond the wall and uses gold framing and full-height glass panels. The seven-storey height of the existing A8 model is retained.

![A8 geometry](../kelaniya_3d_map/mobile_campus/preview_photo_a8.jpg)

## Thalweta avenue

The existing two-row palm alignment is retained and extended with four palms. Six spreading shade trees, low planting, and bed edging add depth along the avenue. No flags, advertising banners or scaffolding are added. Tree and plant locations are outside building footprints; the original road remains in place.

![Thalweta avenue](../kelaniya_3d_map/mobile_campus/preview_photo_thalweta.jpg)

## Faculty office frontage

The red-marked main-block wing receives an outward-projecting portico, blue roof fascia and Faculty of Science lettering, five violet columns with white bases/caps, white upper walls and blue glazing. Two smaller palms and low planting frame the entrance.

The placement is centred at Blender `(45.56, 46.18)` / game `(45.56, -46.18)`, on the outward east face of the existing main block. The portico extends outward without moving the original shell.

![Faculty office frontage](../kelaniya_3d_map/mobile_campus/preview_photo_office.jpg)

## Approach to A7

The green-marked junction initially received a spreading tree in a curved planted island, low planting along the edge, a paved apron and connecting approach, and scattered lilac petals. The view from Blender `(-30, -125, 1.75)` faces the existing blue-and-white A7 building. The tree has since moved to the auditorium frontage at Blender `(-40, -115.5)` / game `(-40, 115.5)`; see the [road and placement corrections](ROAD_REPAIRS.md).

![Auditorium tree after placement correction](../kelaniya_3d_map/mobile_campus/preview_auditorium_tree.jpg)

## Mobile cost and rendering

The photo pass adds **17,956 triangles**. The campus GLB contains **113,703 triangles**, or **119,553 including all building signs**, excluding characters. It is approximately 8.2 MiB and has 11 embedded images. The only additional image for this pass is a 1024×128 office lettering texture; planting uses solid materials and geometric leaves, without transparent foliage cards or new lighting effects.

Geometry is batched by area and material. Coarse tree crowns and palm stems remain visible at distance; individual shoots, leaflets and small petals are distance-limited through `CampusDetails`. This avoids leaving bare tree trunks when fine leaves are hidden. Standard building and portico geometry remains visible. Paving participates in ground sampling, trunks and portico structure participate in collision, and fine foliage is excluded from collision. Blender preview lighting differs from game lighting.

This is a bounded asset budget, not a measured phone FPS result. Phone thermal behavior, Cardboard stereo, foliage visibility and four animated characters still need testing on target hardware.

## Regeneration and verification

From the repository root, with Blender installed:

```bash
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/refine_photo_landmarks.py
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/verify_photo_landmarks.py
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/verify_layout_corrections.py
python3 kelaniya_3d_map/mobile_campus/verify_export.py
npm test
npm run build
```

Use `-- --skip-preview` after the refinement script to regenerate the assets without rendering the four reference views. Reapplying replaces only this pass's collection. The full campus generator applies this pass after layout corrections and the earlier architectural detail pass.

The checks verify repeatable generation, valid normals/UVs, preservation of existing meshes, the photo-pass triangle cap and total campus budget. The runtime model URL has an asset version suffix so existing browsers fetch the updated GLB on reload. Changes must still be committed and deployed to appear on the hosted game.

See [road and canteen layout corrections](ROAD_REPAIRS.md) for clean intersections, the extended canteen road, lower canteen level and relocated auditorium tree.

The latest [campus identity update](CAMPUS_IDENTITY.md) supersedes the earlier yellow-board style, tree location and 0.9 m canteen drop, and records the current building width and asset budget.
