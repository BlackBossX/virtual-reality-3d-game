# Campus identity signs and junction layout

This update follows the supplied university logo, faculty sign, trilingual entrance monument and marked map locations. The sign locations are estimated from those marks, with a small adjustment to keep their entire footprint on grass.

## Signs

The red-marked area has a charcoal frame holding three green panels: **UNIVERSITY OF KELANIYA**, **FACULTY OF SCIENCE** and **SRI LANKA**. A circular university logo sits above them. The final clear grass site is Blender `(67, 67)` / game `(67, -67)`, near the faculty frontage.

![Faculty sign](../kelaniya_3d_map/mobile_campus/preview_faculty_sign.jpg)

The green-marked area has a large black monument, curved top, stone base, circular logo and cream lettering in Sinhala, Tamil and English. It is at Blender `(54, 32)` / game `(54, -32)`.

![Trilingual monument](../kelaniya_3d_map/mobile_campus/preview_entrance_monument.jpg)

All 15 yellow freestanding name boards are replaced by **green wall-mounted plaques with cream text**. The auditorium reads **FACULTY AUDITORIUM**. These plaques use an unlit Three.js material so their lettering remains readable in shade, with a shared 2048×512 atlas. Their backing frames and text are batched into two meshes, totalling 210 triangles. The supplied old board model is retained as a source asset but is no longer loaded or copied into the production build.

The supplied university logo is resized to **512×512**, preserving the original artwork. The full source is retained in `Assets/textures/university-logo-source.png`; only the compact copy is embedded in the game. Textures for the large signs are generated with Pillow/RAQM and installed Noto Sinhala/Tamil fonts, so script shaping is retained. Large-sign text uses light cream on deep green or black rather than dark lettering on a dark board.

## Layout

The spreading tree is centred in a **protected island at the four-way junction**, at Blender `(-35, -106)` / game `(-35, 106)`. The island radius is 1.8 m, surrounded by a widened 5.8 m-radius road junction. The canteen and A7 routes join the paved ring and leave the tree out of the walking lane.

![Junction tree island](../kelaniya_3d_map/mobile_campus/preview_junction_island.jpg)

The old batched tree that blocked the A8 road is removed. Geometry checks now verify **59 remaining trunks** are outside asphalt, including the junction tree because the road has a real island opening.

The canteen drop is increased from 0.9 m to **1.5 m**, giving a sampled maximum centreline grade of approximately **8.0%**. The canteen shell, roof, architectural details, apron and surrounding graded ground follow the new level. The New Building's frontage is **45% wider**, expanding westward while retaining its road-side edge. Its facade trim and detailed geometry transform with it.

![Wider New Building](../kelaniya_3d_map/mobile_campus/preview_wide_new_building.jpg)

## Regeneration

From the repository root, with Blender and Python/Pillow/RAQM installed:

```bash
python3 scripts/make_campus_identity_textures.py
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/repair_campus_routes.py -- --skip-preview
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/refine_photo_landmarks.py -- --skip-preview
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/campus_identity.py
python3 scripts/make_sign_atlas.py
blender -b -t 2 --python scripts/fit_building_plaques.py
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/verify_campus_identity.py
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/verify_campus_routes.py
python3 kelaniya_3d_map/mobile_campus/verify_export.py
npm test
npm run build
```

`campus_identity.py` replaces its own sign collection, applies only the difference in building width on repeat, and removes old trees whose roots intersect asphalt. The full campus generator runs identity after the photo and road stages. Run the plaque atlas generator after the final layout so its locations match the updated footprints.

The campus GLB contains **119,081 triangles**, or **119,291 with the 15 wall plaques**, excluding player characters. It is approximately 9.2 MiB and embeds 14 images. The runtime building plaques use a separate shared atlas. No new npm dependencies are required. Actual phone and Cardboard FPS still need testing on target hardware.

The checks cover tree-root and faculty-sign clearance, the unpaved junction island, measured New Building width, canteen level, compact logo size, all plaque entries, road coverage/collisions and unchanged surrounding building shells. The 25 game tests pass, and the npm audit reported no known advisories at the time of this update. Live loading was checked without browser console errors.

The widened blue building now has complete wall infill, 60 recessed window bays and seven full floor/roof slabs behind the blue frame. Spatial regression checks cast rays into every facade bay and onto each slab to guard against the earlier empty-frame appearance. No additional textures are required for this infill.

## Plaque clearance

Dharmaloka Hall, A7, A8 and A11 plaques sit above their floor bands. The base canteen plaque hangs at the front edge below its lean-to roof, accounting for the setback upper floor. `scripts/fit_building_plaques.py` clips actual facade triangles against each complete plaque rectangle and records a forward mount offset where needed. The backing clears nearby beams and columns by at least 10 cm. Runtime placement uses that saved offset; it does not disable depth testing or add loading-time raycasts. Run the fitting script after regenerating plaque locations. Results are saved in `plaque_clearance_validation.json`.
