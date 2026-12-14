# How Campus Days works

## Components

| Component | Responsibility |
| --- | --- |
| `index.html`, `web/style.css` | Character menu, team setup, waiting room and in-game controls |
| `web/campus-details.mjs` | Distance culling for additive geometry, preserving original shells; shorter cutoff in Cardboard |
| `web/bench-seating.mjs` | Finds two seat slots per exported timber bench and reserves nearby open slots against seated room poses |
| `web/campus-bike-park.mjs` | Batched, distance-culled two-bike rack on the lawn by the long hall |
| `web/campus-carrom.mjs` | Walk-in base-canteen carrom room, board physics, turns and synchronized state |
| `web/cricket-pitch.js` | Lowered-field cricket pitch, compact nearby scorecard, animated match players, bowler/batter/fielding zones, ball physics and multiplayer match state |
| `web/dj-party.js` | Dharmaloka Hall Bay 7 entrance door, dark club interior, `m3_demo_day_stage` lightning screen, supplied WebAudio DJ track and indoor dancing crowd |
| `web/main.js` | Campus loading, local player, cameras, movement and multiplayer integration |
| `web/lobby.js` | Main-menu 3D scene, character selection and remembered choice |
| `web/character-catalog.mjs` | Shared roster used by the browser and server-side character validation |
| `web/characters.js` | GLB loading/cache, cloned skeletons, normalized character height and animation switching |
| `web/party.js` | Create/join UI, waiting-room character previews, ready controls, loading and voice status |
| `web/network.js` | WebSocket connection, request/reply matching, room updates, poses, carrom/cricket events and voice signaling |
| `web/remote-players.js` | Teammate models, name labels, position/rotation interpolation and animation |
| `web/voice.js` | Microphone permission, mute, WebRTC peers, audio playback and cleanup |
| `server/index.mjs` | HTTP assets, health endpoint, WebSocket upgrades, origin checks and ICE configuration |
| `server/rooms.mjs` | Room membership, codes, capacity, slots, readiness, loading barrier and message routing |
| `web/build.mjs` | Static output and public room-server endpoint configuration |

```mermaid
flowchart LR
    A[Player A browser] <-->|Room state, poses, signaling| S[Node WebSocket server]
    B[Player B browser] <-->|Room state, poses, signaling| S
    A <-->|Direct WebRTC audio when possible| B
    A <-->|WebRTC audio| T[TURN relay]
    T <-->|WebRTC audio| B
```

HTTPS serves the application and assets. WebSocket messages synchronize the game and negotiate voice. WebRTC carries audio independently; TURN is a fallback audio route, not the room server.

## Character selection and local rendering

The menu loads the selected GLB and previews its idle animation. A transparent interaction area follows the projected preview bounds; horizontal pointer dragging rotates the model, with pointer capture retaining the gesture outside those bounds. Touch scrolling is disabled only over this area. It is also a keyboard-accessible rotation slider, separate from the character-selection arrow keys. Character files are cached, so switching back does not require another download. The selected ID is remembered in local storage; no account is involved.

Each displayed character uses a cloned skeleton so players can animate independently, even if several choose the same model. Characters are normalized to 1.8 metres. The animation mixer blends between idle, walk and run. The ten-entry catalog preserves the original first four indices for compatibility, and the server accepts every catalog entry while retaining the four-player room limit. Historical requests cannot replace a more recently selected preview.

The campus GLB loads when solo play starts or the multiplayer team readies. A successful map load is reused for later sessions in the same page. Cancellation guards prevent an old multiplayer load from changing a newer avatar or spawn after the player leaves.

## Room lifecycle

```mermaid
stateDiagram-v2
    [*] --> waiting: Create room
    waiting --> waiting: Join, leave, or change ready vote
    waiting --> loading: 2–4 players and everyone ready
    loading --> playing: Every remaining player loaded
    loading --> waiting: Load failure, timeout, or fewer than 2 remain
    playing --> playing: Pose updates, mic changes, departures
    waiting --> [*]: Last player leaves
    loading --> [*]: Last player leaves
    playing --> [*]: Last player leaves
```

The server generates a six-character code and assigns each connection a player ID. A player belongs to at most one room. Capacity is enforced on the server, not just in the UI. Character IDs and player names are checked before membership is added.

Each player receives an unused slot from 0 to 3. Slots map to four distinct starting positions near the palm avenue. Duplicate characters are allowed; slots, rather than character choices, determine spawn positions.

Changing membership while waiting invalidates previous ready votes. When at least two players are present and all are ready, the server enters `loading`. Every browser loads its map and character, then sends `loaded`. Only when all remaining players report success does the server publish `playing`.

The loading timeout is 90 seconds. A reported load failure, timeout or departure that leaves fewer than two players returns the room to waiting and clears ready/loaded flags. New joins are rejected once loading or gameplay has started. If the creator leaves, another remaining player becomes host; there is no host-only start button because starting is based on everyone's ready state.

## Movement and remote avatars

Local movement is calculated in the browser relative to the horizontal viewing direction. Looking upward does not make the player fly. Ground rays follow the paths, stairs and lowered field; horizontal rays block nearby obstacles. Third-person camera rays reduce clipping into the campus geometry.

During multiplayer play, the browser sends its position, avatar rotation and animation approximately 15 times per second. The server accepts finite poses inside configured bounds and forwards them only to other room members. It does not simulate movement or fully prevent client-side cheating.

Remote players interpolate position and the shortest rotation angle rather than jumping between updates. Animation changes track idle/walk/run/jump messages; stale movement updates fall back to idle. Leaving players' models and labels are removed.

Two seating spots per bench are derived from the exported shared timber-bench mesh. An upright, knees-forward inverse-kinematic pose follows the bench direction; each seated player's pose reserves a spot in multiplayer, including during a reconnect reservation. Players can sit or stand with **V** or the nearby touch control.

The scorecard is restricted to the pitch vicinity and hidden on asphalt, so it does not cover the view during ordinary road traversal.

## Multiplayer cricket

The cricket pitch remains a local AI match in solo play. In a room, the room host advances the shared ball and score and broadcasts validated snapshots over the room WebSocket. A teammate can bowl from the bowler crease, another can swing and tap **B** to run while the ball is in play, and a nearby fielder can press **B** to attempt a catch. Room relays are limited to playing-room members and reject malformed or high-rate cricket events. As with movement, match actions are client-originated and are not a server-authoritative anti-cheat simulation.

## Base canteen carrom

The base-canteen room is placed from the verified canteen facade and floor bounds; a small opening is cut in the existing wall so players can walk in without removing the exterior shell. The board and low-cost tokens are runtime geometry. In an active multiplayer room, a nearby player starts a two- or four-player match and other room members join at the board. Turns, shot ranges, canteen position, event shape and host-only state snapshots are checked by the room server. The opener simulates the board and synchronizes its token positions and scores; this is a lightweight multiplayer relay, not server-authoritative physics or anti-cheat.

Starting a match switches participants to a dedicated orthographic board view: unrelated campus geometry and avatars are hidden, and a direction arrow on the board grows with shot power. Compact touch controls remain available alongside **J/L**, **K/I** and **Space** keyboard controls. **Leave carrom game** resets the current board match but keeps the player in the multiplayer room. Two-player matches use opposite board sides; four-player matches rotate around the board.

## Voice lifecycle

1. **Before joining:** Enable mic requests audio-only permission. The stream stays local because there are no teammate peer connections yet. Joining muted is supported.
2. **Waiting room:** Each browser creates one WebRTC audio connection per teammate. With four players there are six peer-to-peer connections in total, at most three per browser.
3. **Negotiation:** The room server relays SDP descriptions and ICE candidates only between members of the same room. The browser uses perfect negotiation with polite/impolite peers to handle simultaneous offers.
4. **Route selection:** STUN helps find direct connectivity. TURN supplies relay candidates when direct routes are blocked. Multiple UDP, TCP and TLS TURN addresses allow fallback across network restrictions.
5. **Map transition:** Existing WebRTC connections are retained while the map loads and during gameplay; voice is not recreated just because the visible scene changes.
6. **Mute:** Audio tracks are disabled without leaving the room. Tracks can be replaced when a microphone becomes available after peers are already connected.
7. **Leave/disconnect:** Peer connections and audio elements are removed, tracks are stopped and the mic state is cleared. A late permission result is discarded and its tracks stopped if the player has already left.

Browsers may block automatic playback of remote audio. The app retains an **Enable sound** action until playback succeeds or the voice session ends. Connection status shows negotiated voice links; it is not a measurement of whether someone is speaking or whether their device volume is audible.

## Server boundaries and persistence

The room service routes signals and poses using server-side membership, ignores client-supplied sender identities, limits message sizes/rates and rejects unapproved cross-origin WebSocket upgrades. Same-origin connections are accepted automatically; separate frontend origins must be listed in `ALLOWED_ORIGINS`.

Rooms and player sessions live in process-local maps. Private rotating resume tokens allow the same tab to recover a reserved player for five minutes after disconnect, including during an active game. Refresh reloads the map and restores the character and last accepted pose. There is no database or cross-instance room synchronization; a server restart or redeploy removes rooms and invalidates recovery.

TURN credentials are read from the Node server environment and sent to browsers as client ICE credentials when the WebSocket session opens. They are not account login credentials or provider API keys. Changes require a server restart/redeploy and new browser connections. See [deployment and troubleshooting](DEPLOYMENT.md).

## Signs and session recovery

`web/building-signs.js` batches the normalized supplied board and atlas into two meshes, grounds each placement and enables capped anisotropic filtering on campus textures. `JumpMotion` in `web/movement.mjs` handles jump velocity, gravity, ceiling limits and landing.

`RoomService` retains disconnected members for five minutes, with private rotating resume tokens outside public room snapshots. `RoomClient` stores the token in tab session storage and automatically reconnects. `PartyUI` reloads a returning player's character and map directly into a playing room. See [the detailed behavior and limits](SIGNS_AND_RECOVERY.md).
