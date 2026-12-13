# Campus walkthrough

A local Three.js game in the existing University of Kelaniya asset repository. The player explores the compact science faculty campus. Phone users pair a USB/Bluetooth keyboard; phone orientation controls the viewing direction. Default third person with first-person switching, side-by-side Cardboard stereo, keyboard locomotion and recentering. No mouse is required. The full viewport belongs to the campus. Asset provenance is preserved in the campus documentation.

Before loading the map, players choose Hoodie, Hooded Adventurer, Frog Astronaut, Punk, SWAT, Demon, Panda, Trail Adventurer, Astronaut or Cosmic Astronaut from the supplied GLBs. A live animated preview, keyboard/touch selection and remembered local choice lead into play. Controls include returning to character selection. The user supplied a playful teal illustrated game-menu reference; the menu uses a teal low-poly landscape, warm chunky buttons and the actual 3D characters.

## Multiplayer

Players choose their character before creating or joining a four-player room with a six-character code or invite link. Two to four players can start after everyone readies and everyone finishes loading; each receives a different spawn. The shared waiting room shows named animated characters. Audio-only microphone controls are available before joining, in the waiting room and in campus; M toggles mute. Voice uses WebRTC and continues across map loading. The Node WebSocket server holds room state and relays movement and signaling. Rooms are in memory on one instance. Vercel can host the static frontend with a separately hosted Node server. TURN configuration is supported for voice connectivity across restrictive networks.

## Festival actions and night mode

In campus, E opens the actions/emotes panel and N switches between local day and night. Keys 1–6 play Groove, Disco, Sway, Wave, Clap and Cheer; Shift + 1–6 shows a head emote for two seconds. Movement or jumping cancels the action; stationary actions end after eight seconds. The same actions and emotes are visible to room teammates. Touch buttons provide the same choices; the keyboard shortcuts remain available in Cardboard.

Madura Yamaya uses a runtime timber pergola in the existing stage location, with an open backdrop, lattice fascia, surrounding trees, roof-to-tree and roof-to-wall string lights, hanging lanterns, and a glowing Sinhala SVG sign. Campus palm strings, eight existing lamp heads and the Christmas tree receive light effects. Day/night is a local viewing preference. See `docs/FESTIVAL.md` for implementation and verification limits.

The festival actions include controlled knee bends, alternating taps and small steps. Madura Yamaya now uses the supplied Man by Quaternius model for two stage dancers and eight audience dancers, with varied dance styles, tempos and clothing colours that remain stable across reloads. The old block figures are removed.
