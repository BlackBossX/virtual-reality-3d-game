# Faculty of Science 3D Map — University of Kelaniya

## Compact textured campus for mobile

The improved science faculty subset is in [`mobile_campus`](mobile_campus/README.md). Open [`kelaniya_science_mobile.blend`](mobile_campus/kelaniya_science_mobile.blend) to edit, or use [`kelaniya_science_mobile.glb`](mobile_campus/kelaniya_science_mobile.glb) in Three.js. It includes shared facade textures, detailed palms, roof trim and campus furniture, with the surrounding city removed. The original files below remain intact. Ground levels and architectural details are simplified; see the subset README for scope and limitations.

![Compact textured campus](mobile_campus/preview_aerial.jpg)

Walkable 3D campus and city scene of the **Faculty of Science, University of Kelaniya (Dalugama)** built in Blender 5.3 for VR / 3D walkthrough integration.

## Previews

| Street View (Thal Weta & Faculty of Science) | Aerial City View (Blosm Terrain + Satellite) |
|---|---|
| ![Street Walkthrough Preview](preview_blosm_street.png) | ![Aerial City Preview](preview_blosm_aerial.png) |

## Files

- `kelaniya_science_blosm_3d_map.blend` — Full Blender scene built with **Blosm** (SRTM terrain, packed `3584×3584` Esri World Imagery satellite overlay, OpenStreetMap city roads & buildings) combined with the exact Faculty of Science buildings, courtyard, 24 landmark labels, and Thal Weta palm avenue.
- `kelaniya_science_blosm_3d_map.glb` — Portable glTF/GLB export of the full Blosm + Faculty scene for WebXR, Unity, Godot, or Three.js.
- `kelaniya_science_3d_map.blend` / `.glb` — Lightweight flat-ground version (no satellite texture, smaller file size for rapid prototyping).
- `build_kelaniya_blosm.py` / `build_kelaniya_map.py` — Blender Python generator scripts.
- `faculty_map_data.json` — Extracted building polygons, heights, colors, landmark coordinates, and Thal Weta palms.
- `kelaniya_osm.xml` / `kelaniya_city_osm.xml` — OpenStreetMap vector data.

## Walk Through the Roads in Blender

1. Open `kelaniya_science_blosm_3d_map.blend` in Blender 4.5+ / 5.3.
2. Press **`Shift + ~`** *(View → Navigation → Walk Navigation)*.
3. Press **`Tab`** or **`G`** to toggle **Gravity** so you stay grounded on the roads and terrain.
4. Move with **`W A S D`** and look with the mouse (`Shift` to sprint, mouse wheel to adjust walk speed).
5. To play the pre-built guided tour along Sarasavi Mawatha into the Faculty of Science, select `Tour_Follow_Camera`, press **`Ctrl + Numpad 0`**, and press **`Space`**.

## Sources & Credits

- Faculty building geometries, heights, colors, and campus landmark coordinates adapted from [Dulan-Vishwajith/University-3D-Map](https://github.com/Dulan-Vishwajith/University-3D-Map).
- City roads, pathways, and surrounding building footprints from [OpenStreetMap](https://www.openstreetmap.org/) contributors (ODbL).
- Terrain, satellite imagery overlay, and OSM city import powered by [Blosm (vvoovv/blosm)](https://github.com/vvoovv/blosm).
