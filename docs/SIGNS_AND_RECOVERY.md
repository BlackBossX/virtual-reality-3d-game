# Building signs, jumping and session recovery

## Building signs and asset quality

The supplied `Assets/models/board.glb` and `Assets/textures/Dharmaloka Hall.png` remain as source assets. The game loads the normalized `board-mobile.glb`, a shared `building-signs.jpg` atlas and the placements in `building-signs.json`.

The preparation pass bakes mirrored transforms, welds duplicate vertices, recalculates outward normals, removes a coplanar duplicate face and simplifies small bevels. The sign artwork is cropped out of the supplied image so its white background and illustrated posts do not appear on the physical board. Every sign has its own building name, readable on both sides. Names follow the existing map identifiers; unverified department names are not invented.

All 15 sign frames are merged into one mesh and all name plates into another: two additional draws, one 2048×1024 atlas, 5,850 additional triangles. Combined campus geometry including the subsequent photo landmark pass is 119,553 triangles, excluding characters. The previous close-range architectural geometry remains in place. Campus textures use mipmaps and up to 4× anisotropic filtering for clearer surfaces viewed at an angle; this does not invent detail beyond the source images. Phone FPS still needs measurement on target devices.

Regenerate from the repository root with Blender and Python/Pillow installed:

```bash
python3 scripts/make_sign_atlas.py
blender -b -t 2 --python scripts/prepare_building_signs.py
blender -b -t 2 --python scripts/verify_building_signs.py
npm run build
```

The build copies only the runtime board, atlas and placements, rather than Blender sources or backup files. Sign positions sit outside their building footprints and follow the existing ground height. Frames participate in movement and camera collision; text planes do not.

## Jumping

Press **Space** or tap **Jump** while walking. Keyboard jumping also works in Cardboard. Jump presses do not repeat while held, and another jump is allowed only after landing. Feet follow gravity, stop below overhead collision and land on ground, paths or terraces. Remote players receive the vertical position and `Jump` animation state. Models without a matching animation use their idle pose while moving through the jump arc.

## Separate spawn areas

New multiplayer games assign four fixed, distinct slots at `(25, 0)`, `(5, 70)`, `(-70, 10)` and `(55, 105)` in world X/Z coordinates. These open areas were checked against the actual ground and building meshes. A reconnect restores the last accepted position instead of assigning a new spawn.

## Refresh and disconnect recovery

Creating or joining a room returns a private random resume token. It is saved in `sessionStorage`, separate from the public invite code. Room snapshots never contain it. On a refresh, the client exchanges that token for its existing slot, character and last server-accepted pose. Each successful recovery rotates the token, so the previous token cannot be reused. Explicitly leaving invalidates recovery.

After an unexpected socket disconnect, the server reserves the slot for **five minutes**. Teammates see “Reconnecting… · Spot reserved”; the player temporarily disappears from the map and voice connections. The client retries with backoff up to 15 seconds between attempts. The Back/Escape action in the reconnect dialog cancels automatic recovery. Reserved slots still count toward the four-player cap.

If the room is already playing, the returning client reloads its map and character and enters that game without a new ready vote. During the initial loading barrier, disconnected players cannot accidentally count as loaded. A loading timeout can still return the team to the waiting room. Voice peers reconnect; microphone capture is reset, so enable the mic again after returning. A refreshed browser may require the existing Enable sound action for autoplay.

Solo play also saves its character, position and heading in the same tab and restores them after refresh. Changing character clears that saved walk. Joining multiplayer clears the previous solo save.

Recovery uses the same browser tab and the same running server instance. Browser storage denial, an expired reservation, closing the tab, a server restart/redeploy or switching devices cannot restore the session. Room state remains in memory; durable accounts and cross-instance persistence are not implemented. Deploy both the updated server and frontend together.

See [road and canteen layout corrections](ROAD_REPAIRS.md) for clean intersections, the extended canteen road, lower canteen level and relocated auditorium tree.

The latest [campus identity update](CAMPUS_IDENTITY.md) supersedes the earlier yellow-board style, tree location and 0.9 m canteen drop, and records the current building width and asset budget.
