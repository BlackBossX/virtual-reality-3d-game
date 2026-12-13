# Campus walkthrough

A local Three.js game in the existing University of Kelaniya asset repository. The player explores the compact science faculty campus. Phone users pair a USB/Bluetooth keyboard; phone orientation controls the viewing direction. Default third person with first-person switching, side-by-side Cardboard stereo, keyboard locomotion and recentering. No mouse is required. The full viewport belongs to the campus. Asset provenance is preserved in the campus documentation.

Before loading the map, players choose Hoodie, Hooded Adventurer, Frog Astronaut, Punk, SWAT, Demon, Panda, Trail Adventurer, Astronaut or Cosmic Astronaut from the supplied GLBs. A live animated preview, keyboard/touch selection and remembered local choice lead into play. Controls include returning to character selection. The user supplied a playful teal illustrated game-menu reference; the menu uses a teal low-poly landscape, warm chunky buttons and the actual 3D characters.

## Multiplayer

Players choose their character before creating or joining a four-player room with a six-character code or invite link. Two to four players can start after everyone readies and everyone finishes loading; each receives a different spawn. The shared waiting room shows named animated characters. Audio-only microphone controls are available before joining, in the waiting room and in campus; M toggles mute. Voice uses WebRTC and continues across map loading. The Node WebSocket server holds room state and relays movement and signaling. Rooms are in memory on one instance. Vercel can host the static frontend with a separately hosted Node server. TURN configuration is supported for voice connectivity across restrictive networks.
