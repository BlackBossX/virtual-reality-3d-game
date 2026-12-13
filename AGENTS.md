# Project rules for coding agents

These rules apply throughout this repository. Follow the user's current request and preserve unrelated work. Complete routine, reversible implementation and verification without repeatedly asking for confirmation. These rules do not create an extra approval process.

## Product and supported devices

This is a Three.js campus exploration game for desktop and phones, including Google Cardboard-style side-by-side stereo. Mobile support is a core requirement, not a later optimization.

- Preserve phone orientation/head tracking, keyboard movement, jumping, recentering, third-person and first-person views, and Cardboard mode.
- A phone can use a USB or Bluetooth keyboard. Essential gameplay must not require a mouse.
- Preserve touch-friendly menus, character selection and direct dragging of the character preview. Do not replace dragging with a visible rotation bar or button.
- Keep gameplay controls readable on phones and avoid covering the world. Preserve landscape stereo viewing and the exit control.
- Microphone and motion permissions must follow browser requirements and explicit user actions. HTTPS is required on hosted deployments; a LAN HTTP address does not provide the same secure-context capabilities as localhost.

Read `PRODUCT.md`, `DESIGN.md` and the relevant files in `docs/` before changing established behavior or visual style. Use the current implementation as evidence when older documentation describes an earlier version.

## Mobile performance budget

Treat the following as a baseline and a working asset budget, not proof of phone performance. Check the current validation reports rather than copying these numbers blindly after future changes.

| Item | Baseline when these rules were written | Rule |
| --- | --- | --- |
| Campus GLB geometry | 119,081 triangles | Keep the full environment, including plaques, at or below approximately 120,000 triangles. |
| Runtime wall plaques | 210 triangles | Include them in the environment budget. Current combined environment: 119,291 triangles. |
| Campus draw primitives | 198, plus two plaque batches | Prefer reducing this baseline. Batch new detail and avoid growing the potential draw count without compensating optimization or documented device measurements. |
| Campus materials/images | 51 materials, 14 embedded images | Reuse materials and atlases before adding more. Plaques also use one shared external atlas. |
| Campus GLB download | Approximately 9.2 MiB | Avoid increasing the current download and decoded-memory cost without a concrete reason and an optimization plan. |
| Device pixel ratio | Capped at 1.5 | Preserve the cap. Lower-resolution quality modes are preferable to losing frame stability. |
| Multiplayer | Maximum four players | Include four active avatars and voice connections in device testing. |

Player characters are additional to the environment geometry budget. Profile their animation, skinning, texture and draw costs separately. Do not use the environment total as the complete frame cost.

- Optimize the scene within these limits when adding content. A higher-poly model or larger texture is not automatically an improvement.
- Prioritize recognizable silhouettes and useful physical detail: building proportions, roofs, floor slabs, window reveals, doors, curbs and landmarks.
- Keep coarse building shells, roofs and tree canopies visible at distance. Distance-limit fine leaves, mullions, small props and similar detail through the existing `CampusDetails` mechanism.
- Preserve shorter detail distances in stereo, update throttling and visibility hysteresis. Avoid flickering or leaving bare trunks when detailed foliage disappears.
- Batch static geometry by useful spatial region and shared material. Use instancing for repeated assets when appropriate. Do not create a draw call for every leaf, window or plant.
- Prefer opaque foliage geometry or carefully bounded cutouts. Avoid large stacks of transparent vegetation, unnecessary double-sided surfaces, real-time shadows, screen-space reflections, bloom and other expensive full-screen effects unless measured on target phones.
- Use mipmaps and the existing capped anisotropic filtering. Most textures should be 512–1024 px; use shared 2048 px atlases only when they materially improve readability or reuse. Keep the university logo at 512×512 for its current uses.
- Never upscale a low-resolution image and describe that as added visual detail. Check UV density, texture filtering, normals and material setup first.
- Load assets on demand. Avoid preloading the whole character catalogue into gameplay. Keep the active player and teammates efficient, and dispose of unused GPU resources when changing asset ownership.
- Avoid new per-frame work for static problems. Plaque fitting, mesh repair and road geometry should be calculated during asset generation where possible.

Target stable 60 FPS on representative phones, especially in Cardboard. Measure sustained frame time and thermal behavior instead of reporting a brief peak. A passing build, desktop screenshot or triangle count alone does not establish mobile optimization. Record the tested device/browser, resolution, viewing mode, player count and limitations. If phone testing is unavailable, state that phone FPS remains untested.

## Geometry and campus layout

- Preserve campus scale and spatial relationships unless the user requests a layout change. Use the supplied photos and marked map areas. Do not invent surveyed dimensions or factual building/department names.
- Blender uses Z-up; exported glTF/Three.js uses Y-up. Blender `(x, y, z)` becomes game `(x, z, -y)`. Check coordinate conversion for signs, cameras, spawns and movement.
- When moving, widening or lowering a building, update its shell, structural trim, windows, floor/roof slabs, foundations, apron, collision, footprint data, labels and associated generated detail together.
- Buildings must not accidentally become empty frames. Keep continuous walls and solid floor/roof slabs behind structural columns. Verify actual geometry from multiple sides, not only material previews.
- Repair mirrored transforms, duplicate/copanar faces, incorrect normals and missing UVs. Embedded campus textures must work without external Blender file paths.
- Keep player routes walkable. Do not put trees, shrubs, posts, name boards or garden edging on asphalt. An explicitly requested junction tree belongs in a real unpaved island with a clear route around it.
- Build road junctions from combined road coverage. Curbs belong on exterior road boundaries and island boundaries, not across intersections. Grade roads and adjacent terrain together so grass does not clip through asphalt.
- Check slopes, step heights, collision, camera clearance and spawn locations after terrain/layout changes. Preserve the playing field and terraces unless they are part of the request.
- Store persistent layout changes in generation scripts and metadata. Reapplying a generation pass must not accumulate translations, scaling, duplicates or material/image copies.
- Preserve user-supplied originals and asset attribution/license information. Keep editable Blender sources and the deployed GLB consistent. Do not delete source assets just because a runtime variant exists.

## Signs, logos and text

The current standard is cream lettering on green wall-mounted plaques. The old yellow freestanding boards are retired from runtime use. Preserve the faculty's three-panel sign, the black trilingual monument and the supplied university logo unless the user changes that direction.

- Text must be readable against its background and unobstructed by columns, rails, beams, roof edges or terrain. Do not fix occlusion by disabling depth testing.
- Plaque mounting varies by building. Dharmaloka Hall, A7, A8 and A11 are mounted above floor bands; the base canteen plaque is below its lean-to roof at the front edge.
- After regenerating plaque locations or changing their surrounding facade, run `scripts/fit_building_plaques.py` with Blender. Preserve its saved `mountForward` offsets in runtime placement.
- Use proper Sinhala and Tamil fonts with script shaping for trilingual artwork. Preserve the user's wording/reference; do not replace unsupported glyphs with boxes or approximate Latin text.
- Use shared text atlases, sufficient contrast and appropriate filtering. Keep logos faithful to the supplied artwork; optimize resolution without redrawing or distorting them.

## Multiplayer, recovery and voice

- Preserve four-player rooms, six-character room codes/invite links, preselected characters, readiness and the map-loading barrier.
- New games use distinct, safe spawn areas. Reconnecting players restore their previous character, slot and accepted position rather than getting a new spawn.
- Preserve the five-minute disconnect reservation, automatic retry/backoff and same-tab refresh recovery. Resume tokens are private, rotate after recovery and are invalidated on explicit leave. Never include them in public room snapshots.
- Rooms remain process-local. Do not claim recovery survives a server restart, redeploy or device change without implementing durable storage.
- Preserve room-scoped voice signaling and movement validation. Do not allow one room to signal or impersonate players in another room.
- Voice must work in both the waiting room and gameplay. Keep microphone controls and autoplay recovery usable. Stop/release microphone tracks on explicit leave, including late permission results.
- TURN is needed for some cross-network voice connections. Keep credentials in environment variables and out of code, commits, logs, screenshots and documentation. Do not hardcode a user's pasted credentials.
- The Node server supports WebSockets. Vercel's static frontend needs a separately deployed room server; it must not silently assume a Vercel route can host this long-lived socket service.

## Implementation and dependencies

- Keep the existing small Three.js/Node architecture unless the task requires a change. Do not introduce a framework, database, service, heavy library or post-processing stack for a small fix.
- Use the existing lockfile and supported runtime from `package.json`. When changing dependencies, check current advisories, compatibility and resolved versions, then run appropriate verification. Documentation-only work does not require dependency churn.
- Keep production builds self-contained. `web/build.mjs` should copy only runtime assets, not Blender backups, original high-resolution artwork, credentials or development files.
- When a changed GLB or long-cached texture keeps the same filename, update its asset version or caching strategy so reloading actually fetches the change.
- Preserve unrelated user edits. Do not reset the repository or broadly delete assets. Commit, push, deploy or publish only within the user's authorization; do not silently bundle unrelated work into a requested commit.

## Verification and documentation

Run checks appropriate to the change. Do not repeatedly run broad suites after they pass without a new change, failure or unresolved concern.

For application or build changes:

```bash
npm test
npm run build
```

For changed map assets, use the relevant checks from the repository root:

```bash
python3 kelaniya_3d_map/mobile_campus/verify_export.py
python3 kelaniya_3d_map/mobile_campus/test_road_geometry.py
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/verify_campus_routes.py
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/verify_road_planting.py
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/verify_campus_identity.py
blender -b -t 2 --python kelaniya_3d_map/mobile_campus/verify_layout_corrections.py
```

For plaque changes, regenerate and fit in this order:

```bash
python3 scripts/make_sign_atlas.py
blender -b -t 2 --python scripts/fit_building_plaques.py
npm run build
```

- Inspect the changed area visually from walking height, including an oblique view when checking facade depth or signs. Use the actual runtime when changing rendering behavior; Blender lighting differs from game lighting.
- Exercise the relevant interaction, not just loading: slopes/collision for road changes, both views for camera changes, and reconnect/refresh with real sockets for recovery changes.
- For performance changes, check normal and stereo rendering. Count both eyes' render cost; a per-eye counter does not represent the full Cardboard frame. Test a four-player session when claiming multiplayer performance.
- Keep validation reports and relevant README/docs consistent with the resulting asset. Clearly identify later changes that supersede old locations, screenshots, budgets or sign styles.
- Report the outcome, checks performed, and material limits. Distinguish local changes, commits, pushed changes and deployed behavior. Never claim a check or deployment passed without evidence.

Useful references: `docs/ARCHITECTURE.md`, `docs/DEPLOYMENT.md`, `docs/CAMPUS_IDENTITY.md`, `docs/ROAD_REPAIRS.md`, `docs/MOBILE_GEOMETRY.md` and `docs/SIGNS_AND_RECOVERY.md`.
