# Campus festival additions

Implemented 2026-12-13. The supplied courtyard photograph guides the timber, lattice, foliage and warm hanging-light treatment. The existing lobby, campus geography, voice and room lifecycle are retained.

## Controls

| Control | Behavior |
| --- | --- |
| E / Actions & emotes | Toggle the nonmodal action panel |
| 1–3 | Groove, Disco, Sway |
| 4–6 | Wave, Clap, Cheer |
| Shift + 1–6 | Love, Laugh, Fire, Applause, Music, Sparkles |
| N / Night mode | Toggle the local day/night view |
| Movement / Space / Stop action | Cancel the body action |

Actions automatically finish after eight seconds. Emotes float above the avatar and disappear after 2,000 ms, with a short fade before expiry. Replacing an emote removes its old sprite immediately. Keyboard shortcuts work in stereo, whose overlay controls stay hidden. First-person users see other players' emotes; their own avatar and its head emote remain hidden with the existing first-person behavior.

## Rendering and assets

`madura-stage.js` replaces the rendered GLB stage at its existing centre and yaw; it also supplies replacement collision and walkable deck/step geometry. The original stage is hidden and removed from runtime collision/ground arrays. No campus GLB or Blender source is modified. The runtime module is the persistent source for the replacement decoration; rebuilding the static site includes it automatically.

`madura-yamaya.svg` contains shaped Sinhala text, an embedded Noto Sans Sinhala Bold subset and its own glow filter. It is about 12 KB and makes no external font request. The font license is shipped as `web/fonts/madura-sign-OFL.txt`. The server now serves SVG with the correct MIME type.

`festive-lighting.js` batches bulb cores as points, halos as points and cables as line segments. Larger lamp heads share one mesh. It attaches overhead campus strings to trunk centres measured from the deployed GLB and lights the eight existing lamp positions from the campus generator. The new stage has its own timber/tree anchors and wall fixings. Christmas-tree ornament positions use the existing surface raycasts, with a glowing topper and nearby illumination.

Night mode blends sky/fog, hemisphere fill and moon-coloured directional light. Four unshadowed point lights follow the nearest fixture sources, selected at 5 Hz within 30 m. No bloom or full-screen postprocessing is added. The existing 1.5 pixel-ratio cap remains. Light strings are decorative and overhead; stage structure and trunks participate in collision.

`characters.js` aims the arms in the model’s facing frame over a paused neutral stance. Each arm uses its actual child-joint direction, including finger-base fallbacks on rigs without wrist bones. This avoids mirrored local-axis rotations sending hands behind the body. The actions add alternating foot taps, shallow knee bends, small forward/side steps and a gentle body bounce. Two-bone leg solving keeps the shin endpoint attached to the independent foot control and preserves shoe orientation. This replaces the earlier fixed-leg implementation. Bone names are normalized because glTF loading sanitizes punctuation in names such as UpperArm.R. Idle/walk/run/jump continue through the original animation system. `social-catalog.mjs` shares the action/emote allowlists with the server. The server accepts only known emotes during gameplay, rate limits them to one per 500 ms and broadcasts within the sender's room using the server's sender identity. Emotes are transient and are not restored on reconnect. Day/night is intentionally local; actions and emotes are shared.

## Verification

- 28 Node tests passed, including real WebSocket lifecycle/recovery and new social-action, emote allowlist, cooldown, sender identity and room-isolation checks.
- Production build passed. npm audit returned zero known advisories on 2026-12-13; npm outdated reported no newer packages. Dependencies are unchanged.
- Headless Chrome with software WebGL: desktop 1440×900 and phone-sized 390×844. Inspected day/night stage, sign, animated avatar, emote and responsive panel. No horizontal overflow or runtime exceptions in the checked flow.
- All ten character rigs loaded and exercised all six actions. A separate bone-quaternion check confirmed that Groove actually changes the right upper arm on every rig.
- Emote lifecycle checked immediately before and at the two-second boundary: one sprite before, zero at expiry.
- Campus-plus-stage rehearsal measured 122,063 mesh triangles and 209 potential draw submissions before culling, including 14 block performers/audience (1,512 triangles). Scenery in that rehearsal is approximately 120,551 triangles. This measurement excludes runtime wall plaques, the separately loaded Christmas tree/display, cricket details, snow and player characters; it is not a complete frame-cost measurement. Point bulbs avoid adding thousands of mesh triangles. The source campus GLB is unchanged.

Real-phone sustained FPS, thermals, four-player rendering/voice load and physical Cardboard use remain unmeasured. The browser checks do not establish a mobile performance claim. The new rendering applies on the next page load; no deployment or commit was performed.

Animation correction: all six actions were exercised for two seconds each on all ten real skeletons. Regression checks cover forward-facing hands, bounded leg rotations, foot lift and shin-to-foot continuity, finite poses and resuming authored walking.


## Saved direction: full-body actions and Man crowd

The agreed direction is a festive campus with full-body player actions, two-second head emotes, local night mode, campus/Christmas lighting and the reference-inspired timber Madura Yamaya stage. Keep the corrected forward-facing arm poses while extending leg movement.

The old block performers/audience have been removed. `stage-crowd.js` uses the supplied `characters/Man by Quaternius - HMnuH5geEG.glb` for two stage dancers and eight audience dancers. Three dance styles are mixed with distinct speeds, phase offsets and small height differences. Shirt and trousers colours use a stable seeded shuffle, so outfits persist across refreshes and match between teammates. Skin, eyes, socks and hair retain their source colours. The Man model's `Standing` clip is a stand-up transition, so its paused `Idle` pose supplies the dance base; using the start of `Standing` would freeze guests in a crouch.

The asset is loaded once when the player comes within 52 m. Crowd animation stops outside that range and while paused; it updates at 24 Hz near the stage and 12 Hz farther away. The six original material primitives are merged into a single vertex-coloured skinned mesh per guest. Each guest has its own skeleton and colour buffer while sharing the template's remaining geometry attributes. The ten guests add 18,520 character triangles and ten draw submissions when visible, rather than sixty material submissions. This supersedes the old block-figure portion of the earlier rehearsal measurement; it remains additional character cost, not evidence of real-phone FPS.

Verification now covers all ten playable rigs plus the Man rig for all six actions, small but nonzero foot lifts, bounded leg angles, foot/shin continuity, forward-facing arms and returning to walking. The crowd test checks a single skinned mesh per guest, three dance styles, varied shirts, repeatable profiles and unchanged skin/source colour buffers. No extra dependencies were added.

## Dharmaloka Hall indoor DJ party

`web/dj-party.js` opens a walkable double club entrance in Bay 7 on the southeast (road- and pavilion-facing) facade of Dharmaloka Hall (`x = -11.774`, `z = 57.407`, clearing veranda posts and the green `DHARMALOKA HALL` wall plaque). The source `kelaniya_science_mobile.glb` remains unmodified; only Bay 7's ground-floor wall quad, window mullions and doorway curb strip are excised at runtime and replaced by batched architectural jambs, open doors, a neon portal and a continuous road-to-interior floor walkway.

Entering through the doorway transitions the interior to a dark nightclub atmosphere (`FestiveLighting` damps hemisphere/sunlight down and darkens background/fog while inside, hides indoor snowfall, ducks outdoor stage/Christmas audio and restores outdoor lighting upon exit). Inside the enclosed dark hall:

- `characters/m3_demo_day_stage.glb` loads on demand within 68 m and is scaled (`0.24`) to fit under the 6 m hall ceiling with walkable front steps and deck colliders.
- Its `Object_4` (`banner`) backdrop screen is replaced with a live 512×256 `CanvasTexture` (`flipY = false`) rendering beat-synced branching neon lightning bolts, cyber diamond rings and spectrum equalizer bars at ~18 Hz, disposing the unused embedded screen textures.
- Three unshadowed pulsing club `PointLight`s (active only inside/near the doorway), four additive sweeping laser cones and a 256×256 animated LED dance-floor grid illuminate the dark hall without shadow maps or post-processing.
- Twelve humans (`loadStageMan()` single-mesh vertex-coloured clones: one DJ behind the riser turntable console, two stage hype dancers and nine floor dancers) animate at 24 Hz indoors and hide outside view range.
- `createDjMixBuffer` synthesizes a three-section 128 BPM stereo WebAudio EDM/electro DJ set (zero additional download bytes), attenuated and low-pass filtered outside the open doorway and full-spectrum indoors, respecting the existing `Stage music` mute control and pause lifecycle.

Phone sustained FPS, thermals and physical Cardboard stereo frame times with the indoor stage and twelve dancers remain untested on physical mobile hardware.
