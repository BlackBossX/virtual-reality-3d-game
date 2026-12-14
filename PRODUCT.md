# Campus walkthrough

A local Three.js game in the existing University of Kelaniya asset repository. The player explores the compact science faculty campus. Phone users pair a USB/Bluetooth keyboard; phone orientation controls the viewing direction. Default third person with first-person switching, side-by-side Cardboard stereo, keyboard locomotion and recentering. No mouse is required. The full viewport belongs to the campus. Asset provenance is preserved in the campus documentation.

Players can sit on either of two spaces on each campus bench by approaching and pressing **V** (or tapping the on-screen sit/stand control). The seated pose keeps the torso upright, knees forward and legs bent like the supplied bench reference; room players reserve separate spaces, and a full bench cannot accept a third sitter.

The lawn beyond the long hall has a compact bike rack with two bicycles.

Before loading the map, players choose Hoodie, Hooded Adventurer, Frog Astronaut, Punk, SWAT, Demon, Panda, Trail Adventurer, Astronaut or Cosmic Astronaut from the supplied GLBs. A live animated preview, keyboard/touch selection and remembered local choice lead into play. Controls include returning to character selection. The user supplied a playful teal illustrated game-menu reference; the menu uses a teal low-poly landscape, warm chunky buttons and the actual 3D characters.

## Multiplayer

Players choose their character before creating or joining a four-player room with a six-character code or invite link. Two to four players can start after everyone readies and everyone finishes loading; each receives a different spawn. The shared waiting room shows named animated characters. At the campus cricket pitch, teammates can take the bowler and batter creases, bowl and bat at one another, run between deliveries, and field or catch the shared ball. In the base canteen, room members can start a two- or four-player carrom game, take turns aiming and striking, and share the board and score. The room server validates carrom membership, turns, canteen proximity and host snapshots before relaying them. Audio-only microphone controls are available before joining, in the waiting room and in campus; M toggles mute. Voice uses WebRTC and continues across map loading. The Node WebSocket server holds room state and relays movement and signaling. Rooms are in memory on one instance. Vercel can host the static frontend with a separately hosted Node server. TURN configuration is supported for voice connectivity across restrictive networks.

The compact cricket scorecard appears near the pitch and stays hidden when the player is on asphalt roads. Cricket match effects attenuate with distance from the playing ground and are silent beyond 42 metres.

The base canteen has a walk-in opening and a compact carrom room built inside its measured footprint. In a playing multiplayer room, approach the board and start a two- or four-player game; teammates approach and join. Starting the game opens a dedicated full-board view with a power-scaled aim axis, minimal touch controls and a **Leave carrom game** button. Aim and adjust power with the on-screen controls or **J/L** and **K/I**, then strike with **Space**; leaving closes the current carrom match without leaving the multiplayer room.

## Festival actions and night mode

In campus, E opens the actions/emotes panel and N switches between local day and night. Keys 1–6 play Groove, Disco, Sway, Wave, Clap and Cheer; Shift + 1–6 shows a head emote for two seconds. Movement or jumping cancels the action; stationary actions end after eight seconds. The same actions and emotes are visible to room teammates. Touch buttons provide the same choices; the keyboard shortcuts remain available in Cardboard.

Madura Yamaya uses a runtime timber pergola in the existing stage location, with an open backdrop, lattice fascia, surrounding trees, roof-to-tree and roof-to-wall string lights, hanging lanterns, and a glowing Sinhala SVG sign. Campus palm strings, eight existing lamp heads and the Christmas tree receive light effects. Day/night is a local viewing preference. See `docs/FESTIVAL.md` for implementation and verification limits.

The Dharmaloka Hall DJ party plays the supplied `Assets/songs/Mahmut Orhan - Game Of.mp3` track through its distance-aware club audio filter. The Faculty Auditorium uses the embedded AAC soundtrack from `Assets/Vedio/4K Relaxing Nature Sounds - Short Video Clips of Nature.mp4`; its video and sound play only inside the auditorium and pause/mute outside. Sound follows the in-game sound toggle, and campus stage, Christmas and cricket effects are silenced while inside.

The Faculty Auditorium entrance is a walk-through opening; no door interaction is needed. The exterior facade remains in place around the door-sized passage. Enter to see the dark, tiered theatre, red seating and large screen; press **T** or tap the nearby seat control to sit. The screen plays `Assets/Vedio/4K Relaxing Nature Sounds - Short Video Clips of Nature.mp4` with its original sound; if unavailable or unsupported, it falls back to the generated animation.

The festival actions include controlled knee bends, alternating taps and small steps. Madura Yamaya now uses the supplied Man by Quaternius model for two stage dancers and eight audience dancers, with varied dance styles, tempos and clothing colours that remain stable across reloads. The old block figures are removed.
