# Campus Days · University of Kelaniya

A Three.js campus walkthrough of the University of Kelaniya Faculty of Science. Choose an animated character, explore in third or first person, or invite friends into a four-player room with voice chat. Phones support head tracking and side-by-side Google Cardboard viewing with a USB or Bluetooth keyboard for movement.

**[Play the game](https://virtual-reality-3d-game.onrender.com/)**

![Campus Days character-selection menu with the Adventurer character](docs/images/character-selection.png)

*Character-selection screenshot supplied by the project owner.*

## What you can do

- Choose Hoodie, Adventurer, Frog Astronaut, Punk, SWAT, Demon, Panda, Trail Adventurer, Astronaut or Cosmic Astronaut. The selector scrolls through all ten and remembers your choice. Touch or click the character preview and drag horizontally to rotate it; when the preview is keyboard-focused, Left/Right rotate and Home resets the view.
- Explore alone using **Let’s explore**, or create/join a team using **Play with friends**.
- Share a six-character room code or an invite link. Rooms allow at most four players; two to four can start.
- See teammates and their selected characters in the waiting room. Everyone must ready up before the map loads.
- Enter campus together after everyone finishes loading, with a different starting position for each player.
- See live teammate movement and animations. Talk in the waiting room and campus using room-wide voice chat.
- Switch between third person, first person and Cardboard stereo without leaving the voice session.

## Run locally

Use Node.js 22 or newer; Node.js 24 is the deployment target.

```sh
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The same Node server serves the website, game assets, room connections and voice signaling. Two browser tabs can test room joining and readiness; use separate devices and HTTPS to test phone microphones and head tracking.

For a production-style local run:

```sh
npm run build
npm start
```

## Play with friends

1. Choose your character in the main menu. You can use the character buttons, Left/Right arrows or number keys **1–9**, with **0** selecting the tenth character.
2. Click **Enable mic** and allow microphone access, or continue muted. Before joining a room, microphone audio is not sent to anyone.
3. Click **Play with friends**, enter your name, and choose **Create a team**. Friends enter the team code using **Join team**, or open the copied invite link. To change character before joining, return to the character menu.
4. In the waiting room, check each player's character, ready state and microphone state. Voice starts connecting as teammates join. Duplicate character choices are allowed.
5. Everyone clicks **I’m ready**. All players load the campus; play begins only when all have finished. Voice stays connected during this transition.
6. Explore and talk. **Leave team** closes voice connections, stops microphone capture and returns to character selection. Changing character from the in-game controls also leaves the team.

A new join or a departure while waiting clears previous ready votes. Players cannot join after loading has started. If loading fails or times out, the room returns to the waiting state so the team can retry.

## Controls

| Input | Action |
| --- | --- |
| W / S | Walk forward / backward |
| A / D | Step left / right |
| Shift | Walk faster |
| Phone rotation | Look around after enabling head tracking |
| Arrow keys | Look around without sensors / adjust heading |
| Mouse or touch drag | Look around when sensor data is unavailable |
| F | Switch third person / first person. Sprinting in first person adds a gentle camera bob. |
| C | Toggle Cardboard stereo |
| M | Enable / mute the microphone |
| R | Recenter head direction |
| Home | Return to your assigned spawn |
| H | Show/hide controls; opening controls pauses movement |
| Escape | Pause and show controls |

Losing focus clears movement keys and pauses walking. Resume through **Controls → Resume walking**. If the browser blocks incoming voice playback, click **Enable sound**. Use headphones to reduce feedback.

## Phone and Google Cardboard

1. Pair a Bluetooth keyboard or connect a USB keyboard to the phone.
2. Open the game's **HTTPS** URL. A LAN HTTP address can show the game, but phone microphone and orientation features need a secure context outside localhost.
3. After entering campus, enable head tracking through the controls and grant permission where requested.
4. Hold the phone in landscape at your normal viewing angle and press **R** to recenter.
5. Enter Cardboard mode, place the phone in the viewer, and use the keyboard to move. **F** changes viewpoint; **M** controls the microphone.

The renderer uses side-by-side stereo with 64 mm eye separation. It does not require WebXR. Viewer-specific lens distortion, QR calibration, positional head tracking and native Cardboard SDK integration are not implemented. Test comfort and browser sensor behavior on the actual phone/viewer.

## Hosting and cross-network voice

The entire application can run on **one Render Web Service**. Vercel is optional; the existing Vercel setup hosts only the static frontend and needs a separate room server.

| Render setting | Value |
| --- | --- |
| Root directory | Leave blank when the repository root contains `package.json` |
| Branch | A branch containing the multiplayer implementation, currently `feature/multiplayer` |
| Node version | `24` |
| Build command | `npm ci && npm run build` |
| Start command | `npm start` |
| Health check | `/health` |

Leave `MULTIPLAYER_SERVER_URL` unset when using Render for both the game and the room server. Same-origin connections do not require `ALLOWED_ORIGINS`.

**Voice on different networks needs a working TURN configuration when direct connections are blocked.** The Render server handles rooms and signaling; it does not relay the audio itself. Set `TURN_URL`, `TURN_USERNAME` and `TURN_CREDENTIAL` on Render using your TURN provider's client credentials. `TURN_URL` contains only comma-separated `turn:` / `turns:` addresses—not a JavaScript snippet or ICE-server array.

See **[deployment, TURN configuration and troubleshooting](docs/DEPLOYMENT.md)** for the exact setup that resolved cross-network voice, including UDP/TCP/TLS fallbacks. The project owner confirmed cross-network voice worked after correcting the `TURN_URL` format.

## How it works

The browser renders the GLB campus and animated characters. A Node WebSocket server owns room membership, player slots, ready votes and the loading barrier, then forwards player poses to teammates. Browsers interpolate remote avatars between updates.

Voice uses a separate WebRTC audio connection to each teammate: direct when possible, otherwise through TURN. The room server forwards connection setup messages but does not receive or record voice audio. The application requests audio only, never video. Muting disables the microphone track; leaving the team stops capture.

Read **[architecture and code guide](docs/ARCHITECTURE.md)** for the room state machine, movement synchronization, character animation and voice lifecycle.

## Build and verify

```sh
npm test
npm run build
npm audit
```

The static build in `dist/` includes local Three.js files, all ten character GLBs and the campus GLB. No CDN is needed for those assets. Running multiplayer still requires the Node room server, whether hosted alongside this build or separately.

Tests cover room capacity, ready/load barriers, distinct spawns, room-scoped signaling, host migration, invalid payloads, cross-origin rejection, disconnects during loading, private token recovery/expiry, real socket reconnection, jumping, microphone cancellation and autoplay recovery. Two browser clients were also checked through room joining, map entry and live avatar movement. Automated tests do not verify microphone audio quality or every phone/network combination.

## Close-range geometry

The campus now has physical window surrounds and sills, door frames and handles, roof-edge accents, bench armrests and waste bins. Fine detail is batched and distance-limited while the original textured shells remain visible. The base campus GLB is **88,462 triangles** (119,553 including the building signs and photo refinements below). The architectural detail pass adds no textures or materials; this is a controlled budget, not a measured mobile FPS claim.

See [mobile geometry details, previews and regeneration](docs/MOBILE_GEOMETRY.md).

## Scope and assets

Rooms are held in memory on a single server instance. Restarting the server removes rooms; there is no account system, persistent session restoration or shared room storage across server instances. Voice is room-wide rather than proximity-based.

The outdoor map uses ground raycasts, obstacle rays and camera obstruction checks. These provide basic collision avoidance rather than a full physics capsule. Narrow corners, detailed geometry and performance need device testing. There are no finished interiors or game objectives.

Campus source assets and attribution are documented in [the campus README](kelaniya_3d_map/README.md). Character models are the supplied Quaternius GLBs in `characters/`; the preview and game use their idle, walk and run animations where available. Included weapon meshes are hidden. Display-font licensing is included in `web/fonts/LICENSE.txt`.

### Building signs, jumping and returning to a game

Every campus building now has a named board using the supplied sign model and artwork. Press **Space** (or tap **Jump**) to jump. Multiplayer spawns are spread across four campus areas. Refreshing restores your game in the same tab; dropped connections reserve your place for five minutes. Enable the mic again after reconnecting. See [signs and session recovery](docs/SIGNS_AND_RECOVERY.md) for asset preparation, mobile budgets and recovery limits.

### Photo-referenced landmarks and planting

A8 now has broader red fins, recessed window geometry and a projecting gold-framed glass tower. Thalweta has additional palms, spreading shade trees and low planting, without flags. The marked office corner has a blue-and-violet entrance frontage, and the A7 approach has a planted tree island and paving. See [photo landmarks and previews](docs/PHOTO_LANDMARKS.md) for locations, regeneration and the mobile budget.

See [road and canteen layout corrections](docs/ROAD_REPAIRS.md) for clean intersections, the extended canteen road, lower canteen level and relocated auditorium tree.

### Latest campus signs and junction update

The yellow name boards are replaced by readable green wall plaques. The faculty frontage has a three-panel sign with the university logo, and the entrance has a black monument with Sinhala, Tamil and English lettering. The auditorium-area tree now sits in a protected four-way junction island; the canteen approach has a 1.5 m drop and the New Building is 45% wider. See [campus identity and current layout](docs/CAMPUS_IDENTITY.md) for previews, generation steps and current budgets. This supersedes the earlier sign style and placement notes above.
### Outdoor music stage

The lawn in front of the New IT Centre has a small covered stage with speakers, microphones, a drum kit, two performers and twelve spectators. The stage faces east across the lawn. Two strings of fairy lights and the colored fixtures pulse while the supplied recording of “Sudu Araliya Mala” by Ajith Muthukumarana plays automatically within 35 metres of the stage and gets louder as you approach. Choosing Play in solo mode or readying up in multiplayer unlocks browser audio. After a reload, your first gameplay interaction can unlock audio again. Use **Controls → Stage music** to mute or enable the music independently of voice chat. The [stage generator](kelaniya_3d_map/mobile_campus/add_music_stage.py) runs as part of the full campus build and can also refresh the stage in the existing Blender scene and GLB. The environment totals 119,759 triangles with wall plaques. The runtime lighting adds 240 triangles, bringing the environment to 119,999 with the lights visible. The fourteen low-poly people add a further 1,512 triangles. The performers, crowd and lighting remain visible at the same distances as the stage.

### Cricket pitch

The lowered playing field has a central cricket strip with white crease lines and wickets at both ends. The strip sits flush with the walkable field.

### Christmas tree

Scattered snow patches leave grass and pavement visible across campus. Snow falls around the player in standard and Cardboard views. The device’s reduced-motion setting disables falling flakes.

Christmas wreaths and colored garlands mark the faculty entrance and buildings across campus. The decorations use a shared cutout texture and are grouped by area.

The lawn at the north end of Dharmaloka Hall has a seasonal tree approximately 6.8 m tall. [Low Poly Christmas Tree](https://sketchfab.com/3d-models/low-poly-christmas-tree-2b78bbb6adbc4286af8fc1d37ea0de8d) by [Flimichan](https://sketchfab.com/Flimichan) is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The runtime version merges the meshes, simplifies the ornaments and scales the tree to 4.2 m. The 462-triangle tree and its gifts, colored bulbs, snow cover and falling flakes stay visible from a distance. The decorations use up to four additional draw calls. A quiet Jingle Bells phrase fades in near the tree.
