# Science faculty — compact outdoor campus

Open **kelaniya_science_mobile.blend** to edit. Load **kelaniya_science_mobile.glb** in Three.js with `GLTFLoader`. All raster textures are embedded in both files; the `textures` directory also holds editable originals.

This is a rework of the existing `kelaniya_science_blosm_3d_map.blend`, which is left intact. It represents the fourteen original campus masses, with the screenshot-identified IT-centre wing now separately selectable. The northern library, city buildings, satellite imagery and distant terrain are excluded. The eleven original palm positions and road alignments are retained.

## Latest location and building-identity corrections

- The completed base canteen and the small hall to its left in the aerial view have exchanged sites. The legacy `Repo_A10` hall now occupies the old canteen site; the canteen, roof, plinth and apron move together into the former small-hall site. Translation is about 8.87 m east and 24.03 m south for the canteen, with the reverse for the hall.
- The large block facing Thal Weta is **B1 main block** and now has the same pale-yellow galleries, white parapets and maroon pipes/fascia as the original B1 hall. The original hall retains that design.
- The long hall immediately right of the relocated canteen in the established aerial view is **IT Hall**. It shares the existing ICT centre's actual wall and roof materials and facade-bay pattern.
- The short white western wing beside the blue-and-white tower, identified by the user's Blender screenshot, is **New IT Centre**. It has been separated from the imported combined campus-block mesh at its existing junction and receives the same ICT-centre finish. The remaining large frontage keeps the B1 finish. Their combined roof area and overall bounds are preserved.

Legacy `Repo_*` names remain for compatibility; objects have corrected `display_name` and style-source properties. `Repo_new-it-center` is the newly separate wing. `scene_report.json` retains original reference footprints and records corrected footprints separately in `current_footprints`.

Backups: `kelaniya_science_mobile_before_layout_corrections.blend` and `kelaniya_science_mobile_before_new_it_wing.blend`.

## Photo-referenced building facades

Five buildings now have distinct projected facade textures and shallow architectural details interpreted from the six supplied photographs:

| Building | Reference treatment |
|---|---|
| Auditorium | Pale cream plaster, ochre entrance posts, grey canopy, sparse high service openings and dark entrance doors |
| B1 | Pale-yellow columned corridors, white gallery parapets, maroon fascia and red rainwater pipes |
| Dharmaloka Hall | White veranda and columns, timber-coloured glazing, ochre upper fascia, narrow shaded ventilation and a low dark roof |
| New building | Blue vertical structural grid, white projecting floor decks and shaded galleries |
| A7 | Blue beams and columns, ivory walls, white horizontal gallery rails/louvers |

These share one original **2048×1024 opaque atlas** (`reference_building_facades.jpg`) containing eight rectified facade bays. The artwork recreates the visible colors and arrangements; screenshot controls, trees, people and overhead wires are not baked into the facades. Unseen elevations use the same architectural style as an approximation. Building shell footprints and heights, other buildings, and the lowered field/terraces are preserved. The previous version is saved as `kelaniya_science_mobile_before_reference_facades.blend`.

## Pavilion, base canteen, A4 and A8

The next four reference photos are interpreted in a second shared **2048×1024 atlas**, `additional_building_facades.jpg`, and lightweight structural geometry:

| Building | Reference treatment |
|---|---|
| Pavilion | The former windowed block is an open concrete spectator stand: two seating banks with eight rows, central entrance/viewing room, broad canopy, support posts and end guardrails. It follows the original curved footprint. |
| Base canteen | Salmon upper plaster and narrow windows above pale serving doors, with a set-back upper floor and rust-coloured corrugated roofs at two levels. |
| A4 | Cream walls, muted green frames and cornices, a two-storey wing, a three-storey corner, rounded glazed entrance bay and green-grey hipped roofs. |
| A8 | Last of the four attachments: red vertical fins, grey/silver-framed window bands, two glazed lower floors and a projecting beige-framed glazed tower. |

The building locations and ground outlines remain in place. To follow the visible storeys, the canteen is estimated at **6.2 m** and A8 at **21.7 m / seven storeys**, plus roof/frame details. A4 retains its 9.3 m taller section with a lower 6.2 m wing. These are photo-based modeling estimates, not surveyed dimensions. The other ten building shells and all terrace/field geometry are unchanged. The previous version is `kelaniya_science_mobile_before_pavilion_A4_A8.blend`.

## Modeling choices

- Shared 1024×1024 facade atlas supplies plaster, window frames, opaque glass reflections, sills and double doors. These details use base-color raster textures and export to glTF without Blender-only shader nodes.
- Six shared 512×512 textures supply grass, concrete paving, asphalt, bark and roof surfaces.
- Lightweight roof caps, floor bands, plinths, selected pitched roofs, benches, lamp posts and planting add outdoor detail.
- Repeated details are combined by material to reduce draw calls. Building objects remain individually named `Repo_*` for selection and simplified collision generation.
- All measurements are in metres. Blender is Z-up; exported GLB is Y-up. Geometry retains its original XY campus coordinates.

Facade arrangements, entrances, roof forms and added planting are **illustrative**. Most heights use the existing generator values; photo-based changes are listed above. The coarse satellite terrain is replaced with a simplified campus surface. Following the supplied photographs, the main playing field is now 2.7 m below the palm avenue, with six long stone-faced seating terraces (0.45 m rise, 1.10 m tread) and an 18-step side access stair with handrails. These dimensions are visual estimates, not survey measurements. Grass banks meet the field at the remaining edges. This version has no finished interiors, working door animations or runtime physics colliders.

## Phone / Three.js use

The GLB contains the geometry and materials. Set up daylight/environment lighting in the web app; Blender preview lighting is not baked into the GLB. Use a modest device pixel ratio and test stereo performance on the target phone before increasing detail. The accompanying `scene_report.json` records triangle count, texture dimensions and file size; these are asset measurements, not a measured frame rate.

The upper ground surface is at Blender Z=−0.02 (Three.js Y=−0.02), the playing field at −2.72 m, and building bases at 0.18 m. The palm avenue is around Blender XY=(25, 0), or Three.js XYZ=(25, 0, 0). Use a camera height around 1.6–1.7 m **above the local surface**, and add your own movement, collision, interaction and phone-headset rendering logic. A flat global ground clamp will no longer work across the stairs and field; use ground raycasts or colliders.

## Previews and regeneration

- `preview_aerial.jpg`: scene overview.
- `preview_palm_walk.jpg`: eye-level palm avenue.
- `preview_hall.jpg`: view toward the hall.
- `preview_field_terraces.jpg`: view from the lowered field toward the seating.
- `preview_auditorium.jpg`, `preview_b1.jpg`, `preview_new_building.jpg`, `preview_a7.jpg`: reference-matched building previews. `preview_hall.jpg` shows Dharmaloka Hall.
- `preview_reference_facades.jpg`: labeled contact sheet of the five buildings and campus overview, generated by `make_facade_contact_sheet.py` after rendering.
- `preview_pavilion.jpg`, `preview_base_canteen.jpg`, `preview_a4.jpg`, `preview_a8.jpg`: four additional building renders. `preview_pavilion_canteen_a4_a8.jpg` is their labeled contact sheet, generated by `make_additional_contact_sheet.py`.
- `preview_layout_corrections.jpg`: labeled current aerial overview; `preview_b1_main_block.jpg`, `preview_it_hall.jpg` and `preview_new_it_center.jpg` show the corrected identities.
- `kelaniya_science_mobile_before_terraces.blend`: backup before the field-level change.
- `make_textures.py`: creates the original small texture maps with Pillow.
- `make_terrace_textures.py`: creates the small rubble-stone and weathered-concrete maps.
- `make_reference_facades.py`: creates the eight-bay reference facade atlas.
- `make_additional_facades.py`: creates the pavilion/canteen/A4/A8 atlas.
- `apply_reference_facades.py`: applies the five photo-referenced facades; the main build script calls it automatically. Do not apply twice to the same scene.
- `apply_additional_facades.py`: builds the four additional photo-referenced buildings; called automatically by the main build script. Do not apply twice.
- `verify_reference_facades.py`: Blender checks for preserved body bounds, other buildings, terrace geometry, UV ranges and packed atlas.
- `verify_additional_facades.py`: checks the four-building revision against its historical snapshot, before the later location corrections.
- `correct_campus_layout.py` and `apply_new_it_center.py`: apply the final site swap, B1 main-block design, IT Hall design and screenshot-based new IT wing. Called by the main build script; do not reapply to an already corrected file.
- `verify_layout_corrections.py`: **current final-state validator**, checking relocation, shared materials, the main-block partition and preserved other buildings/terraces. The earlier validators compare historical snapshots and should be run on the corresponding earlier versions.
- `add_field_terraces.py`: applies the photographed seating arrangement to a base scene. The main build script calls it automatically; do not reapply it to a scene that already contains terraces.
- `build_mobile_campus.py`: reads the original Blender scene, builds the compact copy, exports GLB and renders the previews.

Run all four texture-generation scripts with Python/Pillow, then run the build script with Blender's background Python interpreter. No downloading of image assets or third-party Blender add-ons is needed.

Campus footprint provenance remains the same as the source scene: Dulan-Vishwajith/University-3D-Map and OpenStreetMap contributors. See the parent README for source links and attribution. The new textures are generated locally by the included script.

## Mobile geometric detail pass

`add_mobile_geometry_details.py` adds physical window/door surrounds, sills, handles, roof-edge lips, bench armrests and waste bins without modifying the original mesh geometry. The current environment contains 88,462 triangles (30,084 added), 132 exported draw primitives, the same 36 materials and the same 10 embedded images. The GLB is about 6.36 MiB.

The web game reads the added object extras and hides fine detail at distance; base textured shells remain. `verify_geometry_details.py` checks idempotence, mesh preservation, valid geometry and the addition budget. Phone FPS remains unmeasured. See [the full detail guide](../../docs/MOBILE_GEOMETRY.md) and previews `preview_geometry_b1.jpg`, `preview_geometry_a4.jpg`, and `preview_geometry_furniture.jpg`.

## Additional photo landmarks

`refine_photo_landmarks.py` adds A8 facade depth, Thalweta planting, the Faculty of Science office frontage and the A7 courtyard approach. It preserves original shell/road/terrace geometry and adds 17,956 triangles. See [the landmark guide and four previews](../../docs/PHOTO_LANDMARKS.md). `verify_photo_landmarks.py` verifies the repeatable pass, geometry and budgets. The full GLB is 113,703 triangles; game building signs add another 5,850.

See [road and canteen layout corrections](../../docs/ROAD_REPAIRS.md) for clean intersections, the extended canteen road, lower canteen level and relocated auditorium tree.
