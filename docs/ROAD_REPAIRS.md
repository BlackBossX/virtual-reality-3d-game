# Road junctions and canteen approach

The road strips originally received their own curbs independently, leaving curb lines and small triangular islands across intersections. `road_geometry.py` now combines the asphalt coverage, removes duplicate overlapping surfaces, and finds only the road union's exterior for curb placement. The road union uses dependency-free polygon clipping; its original surfaces are recorded in `route_surface_source.json` for repeatable regeneration.

![Clean avenue junction](../kelaniya_3d_map/mobile_campus/preview_clean_junction.jpg)

## Route and levels

A 4.6 m connection joins the A7 approach to the existing A11-side road. A 4.2 m branch continues toward the base canteen through the space beside A8 and A11, ending in a paved arrival area.

The base canteen, its roof, foundation, apron and window/door details sit **0.9 m lower** than before. Surrounding ground is locally graded; other building foundations retain their existing height. The road follows a gentle descent, with a sampled maximum centreline grade of **4.8%**. The road, curb and terrain profiles share the same elevation function, with extra clearance under asphalt to prevent grass clipping through it. These dimensions are design estimates based on the requested relationship, not surveyed elevations.

![Canteen route](../kelaniya_3d_map/mobile_campus/preview_canteen_road.jpg)

![Lower canteen arrival](../kelaniya_3d_map/mobile_campus/preview_canteen_arrival.jpg)

## Requested placement changes

A8 moves approximately four metres toward the auditorium: Blender `(1.86, -3.54, 0)`, or game `(1.86, 0, 3.54)`. Its architectural trim, detailed windows, foundation and apron move with it. Its name board is repositioned on the south side to keep the new road clear. The nearby small tree also stays outside the route.

The spreading tree and its circular planted island move to **the front of the auditorium**, at Blender `(-40, -115.5)` / game `(-40, 115.5)`. The A7 approach remains paved and connects to the road, without the former central tree.

![Auditorium tree and junction](../kelaniya_3d_map/mobile_campus/preview_auditorium_tree.jpg)

## Regeneration and checks

Run from the repository root with Blender installed:

```bash
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/refine_photo_landmarks.py -- --skip-preview
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/repair_campus_routes.py
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/verify_campus_routes.py
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/verify_layout_corrections.py
python3 kelaniya_3d_map/mobile_campus/test_road_geometry.py
python3 kelaniya_3d_map/mobile_campus/verify_export.py
npm test
npm run build
```

`-- --skip-preview` after the road repair script skips preview rendering. Placement offsets are recorded in the Blender scene and do not accumulate on repeat runs. The full campus generator runs photo refinement before road repair. Source road surfaces are kept separately so cleaned roads are regenerated from the original coverage each time.

The checks cover crossing/duplicate/touching road strips, repeatability, A8 and canteen placement, and **226 route samples** for road coverage, road/ground separation, crossing curbs and collision with buildings/trunks. The layout checks retain the field and terraces while allowing the requested A8 translation and canteen drop.

The GLB contains **113,703 triangles**; the full environment including name boards is **119,553**, excluding characters. It is approximately 8.2 MiB. This remains an asset budget, not a measured mobile FPS result. Phone and Cardboard performance still need target-device testing.

## Planting clearance at junctions

Garden-bed edging is clipped back before crossing asphalt. Low shrubs are excluded using their footprint radius and a margin, so their leaves also stay out of the lane. Roadside plants remain on grass. `verify_road_planting.py` checks 2,712 projected mesh vertices across the eight low-planting and garden-edge meshes against the actual road surface. The preview below shows the cleared intersection.

![Garden edges and plants clear of the road](../kelaniya_3d_map/mobile_campus/preview_road_planting_clearance.jpg)

```bash
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/verify_road_planting.py
```

The latest [campus identity update](CAMPUS_IDENTITY.md) supersedes the earlier yellow-board style, tree location and 0.9 m canteen drop, and records the current building width and asset budget.
