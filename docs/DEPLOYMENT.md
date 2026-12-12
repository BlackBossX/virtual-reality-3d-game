# Deploying Campus Days and configuring voice

## Run everything on Render

The current game address is [virtual-reality-3d-game.onrender.com](https://virtual-reality-3d-game.onrender.com/). One Render **Web Service** can host both the static game output and the Node room server; a separate Vercel frontend is not required.

| Setting | Value |
| --- | --- |
| Service type | Web Service, not Static Site |
| Repository root | Directory containing `package.json`; leave Root Directory blank for this repository |
| Branch | Branch containing the multiplayer changes, currently `feature/multiplayer` |
| Runtime | Node.js |
| `NODE_VERSION` | `24` |
| Build command | `npm ci && npm run build` |
| Start command | `npm start` |
| Health check path | `/health` |

The **Start Command** field belongs to the Render Web Service settings. The process uses Render's assigned `PORT` and listens on all interfaces. Open `/health` on the deployed URL; a running service returns `{"ok":true}`. This checks the HTTP server, not TURN authentication or voice playback.

For this single-origin setup, leave `MULTIPLAYER_SERVER_URL` unset and omit `ALLOWED_ORIGINS`. Browsers connect back to the same host at `/room-websocket`. `render.yaml` is also available as a starting Blueprint; it exposes an `ALLOWED_ORIGINS` setting for deployments that use a separate frontend.

Use one server instance: room state is in memory and is not synchronized across instances. Restarts remove active rooms. Choose hosting settings that match the availability you need; the application cannot keep rooms alive after the process stops.

## TURN: make voice work across different networks

The initial symptom was that voice worked on the same Wi-Fi but not between different networks. Direct WebRTC connections worked locally, while the other network needed a relay. Configuring TURN resolved the reported cross-network problem.

The game server is a **signaling server**: it helps browsers exchange connection information. It is not a TURN server and does not forward the audio itself. A TURN service relays encrypted WebRTC media when a direct connection cannot be established.

### Provider setup

For Metered, create client TURN credentials, then open **Show ICE Servers Array**. The provider supplies `urls`, `username` and `credential` fields. See the official [credential guide](https://www.metered.ca/docs/turn-server-service/creating-turn-credentials/) and [ports/transports reference](https://www.metered.ca/docs/turn-server-service/overview/).

In **Render → your Web Service → Environment**, add:

| Environment variable | What to enter |
| --- | --- |
| `TURN_URL` | Comma-separated TURN addresses, as one plain-text line |
| `TURN_USERNAME` | The provider's client TURN `username` |
| `TURN_CREDENTIAL` | The provider's client TURN `credential` (password) |

For the Metered global endpoints used by this project, `TURN_URL` can be:

```text
turn:global.relay.metered.ca:80,turn:global.relay.metered.ca:80?transport=tcp,turn:global.relay.metered.ca:443,turns:global.relay.metered.ca:443?transport=tcp
```

These entries provide UDP, TCP and TLS-over-TCP routes. Use the endpoints supplied by your own credential's provider if they differ. The STUN endpoint is not a substitute for these TURN endpoints; the app already supplies a default STUN server.

**Do not paste any of these into `TURN_URL`:**

- `var myPeerConnection = new RTCPeerConnection(...)`;
- the whole `iceServers` array;
- a JSON object, surrounding quotes or square brackets;
- a dashboard URL, credential API URL or the Render website URL.

The actual deployment failure came from saving the entire JavaScript sample as `TURN_URL`. The server splits this variable on commas; splitting JavaScript produces invalid ICE server addresses. Replacing the sample with the plain address list fixed the configuration.

Never put real credentials in the README, Git, screenshots or public issue reports. Use **client TURN credentials**, not the Metered account password or a provider secret/API key. Browsers necessarily receive the client ICE credentials to connect to the relay; use appropriately scoped, preferably short-lived credentials. Rotate any credential shared outside its intended use.

### Apply and test

1. Save the environment variables and restart/redeploy the Render service.
2. If credentials are newly created, allow the provider's propagation time; Metered documents up to two minutes.
3. Both players leave the old room, refresh the page and create/join a new room. ICE configuration is sent when each new WebSocket session opens, so an existing tab can retain old settings.
4. Put the devices on different networks, such as Wi-Fi and mobile data. Use the same deployed HTTPS game URL on both.
5. Enable microphone access on both devices. Check **Mic on**, browser/site microphone permissions and device volume.
6. Check that voice status reaches the expected connected-peer count. If **Enable sound** appears, tap it.
7. Confirm that each player hears the other in the waiting room, then ready up and verify audio continues in campus.

The project owner confirmed voice worked across networks after correcting the TURN URL configuration. Automated tests cover voice lifecycle and signaling, but do not measure real microphone audio, relay quota, audio quality or every network's restrictions.

## Optional: keep the frontend on Vercel

The repository's existing Vercel configuration serves a static build. It does not start `server/index.mjs`; deploy the Node room server separately if you keep this arrangement.

1. Deploy the Node service above.
2. On the Node host, set `ALLOWED_ORIGINS` to the exact frontend origin, such as `https://virtual-reality-3d-game.vercel.app`. No trailing slash. Multiple origins are comma-separated; list preview origins explicitly if needed.
3. In Vercel's build environment, set `MULTIPLAYER_SERVER_URL` to the Node host's HTTPS URL, for example `https://virtual-reality-3d-game.onrender.com`.
4. Keep Vercel's install command `npm ci`, build command `npm run build`, and output directory `dist` with no leading/trailing spaces.
5. Redeploy Vercel. Its build writes the endpoint into `dist/web/runtime-config.json`; changing the environment without rebuilding does not update the static file.
6. Keep TURN variables on the **Node service**, not Vercel. The Node server sends ICE configuration to the clients.

`MULTIPLAYER_SERVER_URL` is a public service address, not a secret. It should not contain credentials. When the game uses HTTPS, use an HTTPS/WSS backend address to avoid mixed-content blocking.

## Environment reference

| Variable | Read by | Purpose |
| --- | --- | --- |
| `PORT` | Node server at startup | HTTP and WebSocket port; defaults to `5173` locally |
| `ALLOWED_ORIGINS` | Node server at startup | Exact extra browser origins allowed to open WebSockets |
| `TURN_URL` | Node server at startup | Comma-separated client relay URLs |
| `TURN_USERNAME` | Node server at startup | Client relay username |
| `TURN_CREDENTIAL` | Node server at startup | Client relay credential |
| `MULTIPLAYER_SERVER_URL` | Static build | Separate room-server URL; blank uses the game's origin |
| `NODE_VERSION` | Hosting platform | Requested Node runtime version |

`.env.example` contains placeholders only. The application does not automatically load `.env`. For optional local environment-file testing on a supported Node version:

```sh
node --env-file=.env server/index.mjs --dev
```

Real `.env` files are ignored by Git. Local HTTP on a phone's LAN address does not become a secure context just because TURN is configured: use trusted HTTPS for microphones and orientation sensors.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `npm ci` reports no lockfile | Deploy a commit/branch containing both `package.json` and `package-lock.json` |
| Root directory does not exist | Leave the root blank when the repository itself is already the project directory |
| Build finishes but output is missing | Enter exactly `dist`, without spaces or quotes |
| Vercel tries `wss://...vercel.app/room-websocket` | Its endpoint configuration is empty; deploy/configure the Node backend and rebuild |
| Room connection rejected after splitting hosts | Check exact `ALLOWED_ORIGINS`, including scheme and hostname |
| Room/movement works, voice only works on the same Wi-Fi | Check TURN URLs, credentials, active provider quota and TCP/TLS fallback addresses |
| Voice fails after adding TURN | Confirm `TURN_URL` contains only addresses, redeploy, then refresh both clients and rejoin |
| Voice says connected but nothing is audible | Check both mic states, browser permission, device volume and **Enable sound** |
| Old room disappears | The last player left, the server restarted, or the clients are using different backend instances |
| Phone sensors/microphone unavailable over LAN HTTP | Use trusted HTTPS; opening a port does not enable secure browser APIs |

Useful provider-side isolation tests: [Metered TURN testing tool](https://www.metered.ca/turn-server-testing) or the [WebRTC Trickle ICE sample](https://webrtc.github.io/samples/src/content/peerconnection/trickle-ice/). A gathered `relay` candidate indicates a TURN allocation was obtained; it does not by itself prove the entire call or audio playback succeeds. Use only the test service you intend to trust with client TURN credentials.
