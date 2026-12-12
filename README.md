# Kelaniya campus walk

Three.js outdoor walkthrough using the existing Faculty of Science campus model. Third person is the default; switch to first person at any time. A USB or Bluetooth keyboard controls walking on a phone while phone orientation controls looking around.

## Run locally

Requires Node.js 20+ and Python 3.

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

Ground raycasts follow paths, steps and the lowered field. Forward obstacle raycasts and camera obstruction checks provide basic collision avoidance, not a complete physics capsule: narrow corners and detailed geometry need further device/play testing. There are no interiors, objectives or multiplayer.

See [campus documentation](kelaniya_3d_map/README.md) for source asset descriptions and attribution.
