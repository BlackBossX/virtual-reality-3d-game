# Kelaniya campus walk

Three.js outdoor walkthrough using the existing Faculty of Science campus model. Third person is the default; switch to first person at any time. A USB or Bluetooth keyboard controls walking on a phone while phone orientation controls looking around.

## Run locally

Requires Node.js 22+ (Node.js 24 recommended).

```sh
npm ci
npm run dev
```

Open http://localhost:5173 on your computer. Choose one of the four animated characters, then click **Let’s explore**. Use the character buttons, Left/Right arrows, or number keys 1–4 to choose; Enter activates the focused button. The campus loads after you press Play. Your choice is remembered on this browser.

The **How to play** menu explains the controls before entering campus. During play, open **Controls → Change character** to return to the selection screen. Character models are the supplied Quaternius GLBs in `characters/`; their idle, walk and run clips drive the preview and gameplay avatar. Weapons included in the models are hidden.

## Phone and Cardboard

1. Pair a Bluetooth keyboard or connect a USB keyboard to your phone.
2. Serve the game over a trusted HTTPS connection (for example, deploy the generated `dist` directory to static HTTPS hosting). Ordinary `http://<computer-IP>:5173` can preview the game over Wi-Fi, but phone sensors generally require HTTPS.
3. Open the HTTPS URL on your phone. Tap **Enable head tracking** and grant motion permission if prompted.
4. Hold the phone in landscape at your normal viewing angle. Press **R** to set the forward direction.
5. Tap **Enter Cardboard**, then place the phone in the viewer. Fullscreen and orientation lock are requested where the browser supports them.

This implements side-by-side stereo with 64 mm eye separation using Three.js StereoCamera. It does not require WebXR. Viewer-specific lens distortion, QR calibration, positional head tracking and native Cardboard SDK integration are not implemented. Actual phone sensor behavior and headset comfort require device testing. Third person orbits the camera around the avatar; first person places the camera at the avatar's eye position. Keyboard movement follows the horizontal viewing direction, so looking up does not make the player fly.

| Input | Action |
| --- | --- |
| W / S | Walk forward / backward |
| A / D | Step left / right |
| Shift | Walk faster |
| Phone rotation | Look around |
| Arrow keys | Look without phone sensors / adjust heading |
| F | Toggle third person / first person |
| C | Toggle stereo Cardboard mode |
| R | Recenter head direction |
| Home | Reset player position |
| H | Show/hide controls; showing controls pauses movement |
| Escape | Pause and show controls |

Desktop also supports dragging the scene to look around when sensor data is unavailable. Losing focus clears movement keys and pauses walking; resume from the controls panel.

## Build and verify

```sh
npm test
npm run build
npm audit
```

Upload the contents of `dist/` to static hosting. The build copies the campus GLB and Three.js locally; no CDN requests are needed at runtime. Keep the original campus model at `kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.glb`.

Ground raycasts follow paths, steps and the lowered field. Forward obstacle raycasts and camera obstruction checks provide basic collision avoidance, not a complete physics capsule: narrow corners and detailed geometry need further device/play testing. There are no interiors or game objectives. Multiplayer is described below.

See [campus documentation](kelaniya_3d_map/README.md) for source asset descriptions and attribution.

## Multiplayer teams and voice

1. Choose a character in the normal menu. **Enable mic** requests audio-only permission; before joining a room your audio is not sent to anyone. You may also join muted.
2. Click **Play with friends**, enter your name and **Create a team**, or enter an existing six-character code and **Join team**. **Copy invite link** shares a URL with the code filled in. Characters are chosen before joining; duplicate character choices are allowed.
3. The waiting room shows up to four named, animated characters and each player's ready/microphone state. Voice connections begin here. Two to four players can start; all connected players must press **I’m ready**. Joining/leaving while waiting clears earlier ready votes.
4. Everyone loads the campus, then the server starts the map only after all players finish. Each player has a distinct spawn near the palm avenue. Teammates' positions, facing and idle/walk/run animations update live.
5. Voice remains connected across loading and gameplay. **M** toggles your microphone, including in Cardboard. Use **Enable sound** if browser autoplay blocks incoming voice. **Leave team** disconnects peer audio, stops microphone capture and returns to character selection. Lost server connections leave the room and show a rejoin message; there is no automatic session restoration.

Voice is room-wide WebRTC audio, not proximity audio. Use headphones to avoid feedback. Microphone permission and phone head tracking require HTTPS outside localhost. The app never requests video or records audio. Muting disables the audio track; leaving stops it. Browser microphone permission and actual audio playback must still be tested on the target phones.

### Local server

Requires Node.js 22+ (Node.js 24 LTS is the deployment target).

```sh
npm ci
npm run dev
```

The Node server now serves the game and WebSocket rooms together on port 5173. Use two browser tabs to check room creation, joining and readiness. For microphone testing use two devices over trusted HTTPS. Rooms live in memory on one server instance; a server restart removes rooms. This version does not share rooms between multiple server instances and does not persist accounts or sessions.

### Deploy everything on one Node host

A Node web service that supports WebSockets can serve both the frontend and room server. A Render Blueprint is included in `render.yaml`, or configure a web service manually:

- Repository/branch: this repository and the branch containing these multiplayer changes.
- Runtime: Node.js 24.
- Build: `npm ci && npm run build`.
- Start: `npm start`.
- Health check: `/health`.
- Leave `MULTIPLAYER_SERVER_URL` unset for same-origin hosting.

The service must run a persistent Node process and accept WebSocket upgrades. Static hosting alone cannot run the room server.

### Keep the frontend on Vercel

1. Deploy the Node service above. Its HTTPS URL is the room-server address.
2. On the Node service, set `ALLOWED_ORIGINS` to the exact Vercel game origin, for example `https://your-game.vercel.app`. Separate multiple allowed origins with commas. Preview deployments have different origins and must be listed explicitly.
3. In Vercel's build environment, set `MULTIPLAYER_SERVER_URL` to `https://your-room-server.onrender.com`, then redeploy. Existing Vercel build/output settings remain `npm run build` and `dist`.
4. Use the same Vercel frontend URL and backend for all players. `MULTIPLAYER_SERVER_URL` is a public endpoint, not a credential; the build writes it to `web/runtime-config.json`.

### Voice connectivity across networks

Default ICE configuration uses a public STUN server. Some mobile networks, routers and firewalls require a TURN relay. Configure `TURN_URL`, `TURN_USERNAME` and `TURN_CREDENTIAL` on the Node server using credentials from your TURN provider, then restart it. The server sends these **client ICE credentials** to connected browsers; they must be scoped for that use, not a provider account password or API key. Prefer short-lived relay credentials. No provider secrets belong in Vercel's public runtime config or Git. `.env.example` lists the available settings; real `.env` files are ignored. Room creation and movement can work even when a missing TURN relay prevents voice connectivity.

### Verification

`npm test` covers real HTTP/WebSocket room lifecycle, four-player capacity, ready/load barriers, distinct spawns, host migration, room-scoped signaling, rejected cross-origin requests, invalid payloads, disconnect-during-load, microphone cancellation and persistent autoplay recovery. These checks do not replace a two-phone audio test or a deployed HTTPS test. The server validates membership, payload sizes and pose bounds; client-side collision behavior remains as described above.
