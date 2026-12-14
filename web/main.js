import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { movement, clampPitch, isWalkableGround, JumpMotion, RunCameraMotion } from './movement.mjs?v=terrace-walk-1';
import {createLobby} from './lobby.js?v=lobby-swap-1';
import {loadCharacter,createCharacter} from './characters.js';
import {RoomClient} from './network.js?v=sync-wheelie-1';
import {VoiceChat} from './voice.js?v=lobby-swap-1';
import {PartyUI} from './party.js?v=lobby-swap-1';
import {RemotePlayers} from './remote-players.js?v=wheelie-align-1';
import {CampusDetails} from './campus-details.mjs?v=mobile-fps-1';
import {addBuildingSigns,improveTextures} from './building-signs.js';
import {MusicShow} from './music-show.js';
import {ChristmasDisplay} from './christmas-display.js';
import {coverCampus, createSnowfall} from './snow.js?v=mobile-fps-1';
import {FestiveLighting} from './festive-lighting.js?v=sat-revert-1';
import {HeadEmotes} from './emotes.js';
import {bodyActions,emotes} from './social-catalog.mjs';
import {CricketMatch,shouldShowScorecard} from './cricket-pitch.js';
import {IndoorDjParty,COCKTAIL_MENU,cocktailDizzyStrength} from './dj-party.js?v=cocktail-bay-1';
import {findBenchSeats,findAvailableBench} from './bench-seating.mjs';
import {createCampusBikePark} from './campus-bike-park.mjs';
import {createCampusBorderFence} from './campus-border-fence.mjs?v=mobile-opt-1';
import {CampusBicycles,isBicycleBlockedByBuildings} from './campus-bicycles.mjs?v=wheelie-align-1';
import {findClimbableTrees,TreeClimber} from './tree-climbing.mjs';
import {CampusA7Lab,STARTER_ESP32_CODE} from './campus-a7-lab.mjs?v=sync-wheelie-1';
import {CampusA11Class} from './campus-a11-class.mjs?v=a11-sit-1';
import {CampusTheatre} from './campus-theatre.mjs?v=canteen-carrom-1';
import {CampusCarrom} from './campus-carrom.mjs?v=carrom-board-view-4';
import {CanteenSnacks} from './canteen-snacks.mjs?v=mobile-opt-1';

const $ = id => document.getElementById(id);
const isMobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 768;
const canvas = $('world'), scene = new THREE.Scene();
scene.background = new THREE.Color('#b4d4dc');
scene.fog = new THREE.Fog('#b4d4dc', isMobile ? 115 : 180, isMobile ? 255 : 500);
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: 'high-performance' }); }
catch {
  $('lobby-status').textContent = '3D graphics could not start. Enable hardware acceleration or try another browser, then reload.';
  $('play').textContent = 'Reload game'; $('play').disabled = false; $('play').onclick = () => location.reload();
  throw new Error('WebGL unavailable');
}
const targetDpr = () => Math.min(devicePixelRatio, isMobile ? (cardboard ? .85 : 1.0) : 1.5);
renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.0 : 1.5));
const updateSnowfall = createSnowfall(scene, renderer.getPixelRatio(), isMobile ? 450 : 1400);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
const hemisphere = new THREE.HemisphereLight(0xe2f4ff, 0x727c4d, 2.3); scene.add(hemisphere);
const sun = new THREE.DirectionalLight(0xfff0d5, 2.7); sun.position.set(-60, 120, 40); scene.add(sun);
const lighting = new FestiveLighting(scene, hemisphere, sun);
const headEmotes = new HeadEmotes(); let bodyAction = null, actionUntil = 0, lastEmoteAt = 0;
const camera = new THREE.PerspectiveCamera(72, 1, .08, isMobile ? 270 : 650);
const stereo = new THREE.StereoCamera(); stereo.eyeSep = .064;
const player = new THREE.Vector3(25, .06, 0);
const avatar = new THREE.Group(); avatar.rotation.order = 'YXZ'; scene.add(avatar);
let playerCharacter = null;
let ready = false, active = false, third = true, cardboard = false, yaw = 0, pitch = 0;
let sensorOn = false, sensorSeen = false, sensorQ = new THREE.Quaternion(), yawOffset = 0;
let last = performance.now(), bounds;
const keys = new Set(), meshes = [], grounds = [];
let meshBounds = [], groundBounds = [];
const rayCandidates = [], rayBox = new THREE.Box3(), vRayEnd = new THREE.Vector3(), vNext = new THREE.Vector3(), vMoveDir = new THREE.Vector3(), vRayOrigin = new THREE.Vector3(), vTarget = new THREE.Vector3(), vOffset = new THREE.Vector3(), vUp = new THREE.Vector3(0, 1, 0), vXAxis = new THREE.Vector3(1, 0, 0), vBoundsCheck = new THREE.Vector3(), qTemp = new THREE.Quaternion();
let hudElapsed = 1, cachedGroundX = NaN, cachedGroundZ = NaN, cachedGroundHit = null, cachedCamKey = '', cachedCamDist = null;
function rebuildSpatialBounds() {
  const toEntries = list => list.map(mesh => { mesh.updateWorldMatrix(true, false); return { mesh, box: new THREE.Box3().setFromObject(mesh) }; });
  meshBounds = toEntries(meshes);
  groundBounds = toEntries(grounds);
  cachedGroundX = NaN; cachedCamKey = '';
}
function intersectNearbyMeshes(origin, dir, far) {
  ray.set(origin, dir); ray.far = far;
  if (!meshBounds.length) return ray.intersectObjects(meshes, false);
  vRayEnd.copy(origin).addScaledVector(dir, far);
  rayBox.min.set(Math.min(origin.x, vRayEnd.x) - .15, Math.min(origin.y, vRayEnd.y) - .15, Math.min(origin.z, vRayEnd.z) - .15);
  rayBox.max.set(Math.max(origin.x, vRayEnd.x) + .15, Math.max(origin.y, vRayEnd.y) + .15, Math.max(origin.z, vRayEnd.z) + .15);
  rayCandidates.length = 0;
  for (let i = 0; i < meshBounds.length; i++) {
    const entry = meshBounds[i];
    if (entry.mesh.visible && entry.box.intersectsBox(rayBox)) rayCandidates.push(entry.mesh);
  }
  return rayCandidates.length ? ray.intersectObjects(rayCandidates, false) : [];
}
function setText(el, text) { if (el.textContent !== text) el.textContent = text; }
function setHidden(el, hidden) { if (el.hidden !== hidden) el.hidden = hidden; }
const campusDetails = new CampusDetails();
const musicShow = new MusicShow();
const christmasDisplay = new ChristmasDisplay();
const djParty = new IndoorDjParty();
const campusTheatre = new CampusTheatre({ videoUrl: document.body.dataset.theatreVideoUrl || null });
const campusCarrom = new CampusCarrom();
const canteenSnacks = new CanteenSnacks();
const cricketMatch = new CricketMatch();
const campusBicycles = new CampusBicycles();
const treeClimber = new TreeClimber();
const campusA7Lab = new CampusA7Lab();
const campusA11Class = new CampusA11Class();
const indoorChecks = [point => djParty.containsPoint(point), point => campusTheatre.containsPoint(point), point => campusCarrom.isInRoom(point), point => campusA7Lab.containsPoint(point), point => campusA11Class.containsPoint(point)];
const isInsideBuilding = point => indoorChecks.some(check => check(point));
let benchSeats = [], sitting = false, seatAnchor = null, theatreSeatAnchor = null;
const jumpMotion = new JumpMotion(); let jumpRequested = false, savedAt = 0;
const runCameraMotion = new RunCameraMotion();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), direction = new THREE.Vector3();
const euler = new THREE.Euler(0, 0, 0, 'YXZ'), axis = new THREE.Vector3(0, 0, 1);
const correction = new THREE.Quaternion(-Math.sqrt(.5), 0, 0, Math.sqrt(.5));
const status = message => $('status').textContent = message;
const network = new RoomClient(), voice = new VoiceChat(network), remotePlayers = new RemotePlayers(scene);
const sendCricketEvent = event => network.send('cricket', { event });
let spawn = { x: 25, y: .06, z: 0 }, sentAt = 0, bikeSentAt = 0, characterIndex = 0, wheelieHeld = false;

let campusPromise = null, campusRoot = null;
function loadCampus(onProgress) {
  if (campusPromise) return campusPromise;
  const loader = new GLTFLoader();
  const campus = loader.loadAsync('./kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.glb?v=music-stage-3', event => {
    onProgress(event.total ? `Loading campus · ${Math.round(event.loaded / event.total * 100)}%` : 'Loading campus…');
  });
  const tree = loader.loadAsync('./Assets/models/christmas-tree.glb?v=1').catch(error => {
    console.warn('The Christmas tree could not load.', error);
    return null;
  });
  campusPromise = Promise.all([campus, tree]).then(([gltf, christmasTree]) => {
    campusRoot = gltf.scene; scene.add(gltf.scene); gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(object => { if (!object.isMesh) return; if (object.userData.mobile_detail) { campusDetails.add(object); if (String(object.userData.detail_building).startsWith('furniture_')) meshes.push(object); return; } meshes.push(object); if (isWalkableGround(object)) grounds.push(object); });
    campusTheatre.place(scene, gltf.scene, meshes, grounds);
    campusCarrom.place(scene, gltf.scene, meshes, grounds);
    canteenSnacks.place(campusCarrom.root, meshes, avatar);
    const bikePark = createCampusBikePark(groundAt);
    campusRoot.add(bikePark);
    bikePark.traverse(object => { if (object.isMesh) campusDetails.add(object); });
    const borderFence = createCampusBorderFence(gltf.scene, groundAt);
    campusRoot.add(borderFence);
    borderFence.updateWorldMatrix(true, true);
    if (borderFence.userData.collider) meshes.push(borderFence.userData.collider);
    campusBicycles.place(campusRoot, groundAt);
    bounds = new THREE.Box3().setFromObject(gltf.scene);
    benchSeats = findBenchSeats(gltf.scene, groundAt);
    treeClimber.setTrees(findClimbableTrees(gltf.scene, groundAt));
    improveTextures(gltf.scene, renderer);
    coverCampus(gltf.scene);
    cricketMatch.place(gltf.scene, renderer, meshes, avatar);
    // Lawn between the north end of Dharmaloka Hall and the road.
    if (christmasTree) {
      const treeRoot = christmasTree.scene;
      const position = new THREE.Vector3(-37.5, 0, 20);
      const floor = groundAt(position);
      if (floor !== null) {
        treeRoot.position.copy(position);
        treeRoot.position.y = floor;
        treeRoot.scale.setScalar(1.62);
        campusRoot.add(treeRoot);
        treeRoot.updateWorldMatrix(true, true);
        improveTextures(treeRoot, renderer);
        christmasDisplay.place(treeRoot, lighting);
        treeRoot.traverse(object => { if (object.isMesh) meshes.push(object); });
      }
    }
    return addBuildingSigns(scene, renderer, meshes, groundAt).then(() => {
      const stage = meshes.find(object => /music[ _]stage/i.test(object.name));
      if (stage) { musicShow.place(scene, stage, renderer, lighting); meshes.splice(meshes.indexOf(stage), 1); if (grounds.includes(stage)) grounds.splice(grounds.indexOf(stage), 1); meshes.push(...musicShow.colliders); grounds.push(...musicShow.colliders); }
      djParty.place(scene, campusRoot, renderer); meshes.push(...djParty.colliders); grounds.push(...djParty.grounds);
      campusA7Lab.place(scene, campusRoot); meshes.push(...campusA7Lab.colliders); grounds.push(...campusA7Lab.grounds);
      campusA11Class.place(scene, campusRoot); meshes.push(...campusA11Class.colliders); grounds.push(...campusA11Class.grounds);
      lighting.placeCampus(); lighting.build();
      rebuildSpatialBounds();
      const floor = groundAt(player); if (floor !== null) player.y = floor;
      ready = true; $('start').disabled = false; $('cardboard').disabled = false; $('start').textContent = 'Resume walking';
      status('Campus ready. Connect your keyboard and start exploring.');
    });
  }).catch(error => { if (campusRoot) scene.remove(campusRoot); campusRoot = null; meshes.length = 0; grounds.length = 0; meshBounds = []; groundBounds = []; campusDetails.entries.length = 0; campusPromise = null; throw error; });
  return campusPromise;
}
async function prepareCharacter(index, point, onProgress, isCurrent = () => true) {
  const [gltf] = await Promise.all([loadCharacter(index), loadCampus(onProgress)]);
  if (!isCurrent()) return;
  if (playerCharacter) { avatar.remove(playerCharacter.root); playerCharacter.dispose(); }
  characterIndex = index; playerCharacter = createCharacter(gltf); avatar.add(playerCharacter.root); avatar.rotation.y = Math.PI;
  spawn = { ...point }; reset(); if (Number.isFinite(point.yaw)) yaw = point.yaw - Math.PI; pause();
}
const lobby = createLobby({
  onPlay: async (index, onProgress) => {
    await prepareCharacter(index, { x: 25, y: .06, z: 0 }, onProgress); start();
  }, onOptions: () => {
    $('lobby-info').hidden = false;
    [...$('lobby').children].forEach(child => { if (child !== $('lobby-info')) child.inert = true; });
    $('close-lobby-info').focus();
  }
});
function setNightMode(enabled, broadcast = true) {
  lighting.night = Boolean(enabled);
  $('night-mode').setAttribute('aria-pressed', String(lighting.night));
  $('night-mode').textContent = lighting.night ? 'Day mode · N' : 'Night mode · N';
  if (broadcast && network.room?.phase === 'playing') network.send('world', { event: { k: 'night', enabled: lighting.night } });
}
function applyRoomWorld(world) {
  if (!world) return;
  if (world.bikes) campusBicycles.syncFromWorld(world.bikes, network.id, groundAt);
  if (world.esp32) campusA7Lab.applySyncedState(world.esp32);
  if (typeof world.night === 'boolean') setNightMode(world.night, false);
}
const party = new PartyUI({ network, voice, lobby, prepare: prepareCharacter, onStart: room => { remotePlayers.sync(room, network.id); applyRoomWorld(room.world); start(); }, onLeave: () => { pause(); remotePlayers.clear(); $('panel').hidden = true; $('resume-walk').hidden = true; setHudMenuOpen(false); } });
network.addEventListener('room', event => { if (event.detail.phase === 'playing') { remotePlayers.sync(event.detail, network.id); applyRoomWorld(event.detail.world); } });
network.addEventListener('pose', event => remotePlayers.pose(event.detail));
network.addEventListener('emote', event => { const remote = remotePlayers.players.get(event.detail.id); if (remote) headEmotes.show(remote.root, event.detail.emote); });
network.addEventListener('cricket', event => cricketMatch.receiveNetworkEvent(event.detail.event, event.detail.id, network.room?.hostId));
network.addEventListener('carrom', event => campusCarrom.receive(event.detail.event, event.detail.id));
network.addEventListener('world', event => {
  const payload = event.detail?.event;
  if (!payload) return;
  if (payload.k === 'bike-mount' || payload.k === 'bike-pose' || payload.k === 'bike-dismount') {
    campusBicycles.receiveWorldEvent(payload, network.id, groundAt);
  } else if (payload.k === 'esp32') {
    campusA7Lab.applySyncedState(payload);
    if (payload.fixed) status(`${payload.by || 'A teammate'} fixed the A7 Lab ESP32! LED is blinking.`);
  } else if (payload.k === 'night') {
    setNightMode(payload.enabled, false);
  }
});
function resetCarromState() {
  campusCarrom.state = null;
  campusCarrom.resetTokenMeshes();
  campusCarrom.setBoardView(scene, false);
  document.body.classList.remove('carrom-board-view');
  $('carrom-board-controls').hidden = true;
  $('carrom-leave-view').hidden = true;
}
for (const eventName of ['reconnecting', 'disconnected', 'left']) network.addEventListener(eventName, resetCarromState);
function chooseAction(name) { if (!active || sitting || campusBicycles.activeBike || treeClimber.activeTree || !bodyActions.includes(name)) return; bodyAction = name; actionUntil = performance.now() + 8000; $('social-status').textContent = name.replace('Dance', 'Dance: ') + ' · move to stop'; }
function chooseEmote(emoji) { const now = performance.now(); if (!active || now - lastEmoteAt < 500) return; lastEmoteAt = now; headEmotes.show(avatar, emoji); network.send('emote', { emote: emoji }); $('social-status').textContent = 'Emote shown for 2 seconds'; }
function setHudMenuOpen(open) { const menu = $('hud-menu'); if (!menu) return; menu.hidden = !open; $('hud-menu-toggle').setAttribute('aria-expanded', String(open)); if (!open) { $('social-panel').hidden = true; $('social-toggle').setAttribute('aria-expanded', 'false'); } }
$('hud-menu-toggle').onclick = () => setHudMenuOpen($('hud-menu').hidden);
function toggleSocial() { const panel = $('social-panel'); const show = panel.hidden; if (show) setHudMenuOpen(true); panel.hidden = !show; $('social-toggle').setAttribute('aria-expanded', String(show)); if (show) panel.querySelector('button').focus(); else $('social-toggle').focus(); }
$('social-toggle').onclick = toggleSocial;
for (const [i, name] of bodyActions.entries()) { const b = document.createElement('button'); b.textContent = `${i + 1} · ${['Groove', 'Disco', 'Sway', 'Wave', 'Clap', 'Cheer'][i]}`; b.onclick = () => chooseAction(name); $('body-actions').append(b); }
for (const [i, emoji] of emotes.entries()) { const b = document.createElement('button'); b.textContent = emoji; b.setAttribute('aria-label', ['Love', 'Laugh', 'Fire', 'Applause', 'Music', 'Sparkles'][i] + ` (Shift + ${i + 1})`); b.onclick = () => chooseEmote(emoji); $('head-emotes').append(b); }
$('stop-action').onclick = () => { bodyAction = null; $('social-status').textContent = 'Action stopped'; };
$('night-mode').onclick = () => setNightMode(!lighting.night, true);
$('close-lobby-info').onclick = () => {
  $('lobby-info').hidden = true;
  [...$('lobby').children].forEach(child => child.inert = false);
  $('lobby-options').focus();
};
function playInjuryCrack() {
  const ctx = musicShow.enabled ? musicShow.context : null;
  if (!ctx || ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sawtooth'; osc.frequency.setValueAtTime(160, now); osc.frequency.exponentialRampToValueAtTime(42, now + .14);
    gain.gain.setValueAtTime(.28, now); gain.gain.exponentialRampToValueAtTime(.001, now + .16);
    osc.connect(gain); gain.connect(ctx.destination); osc.start(now); osc.stop(now + .17);
  } catch { }
}
function triggerJump() {
  if (!active || !ready || sitting || campusBicycles.activeBike) return;
  if (treeClimber.activeTree) {
    camera.getWorldDirection(direction);
    treeClimber.jumpOff(Math.atan2(-direction.x, -direction.z));
    jumpMotion.reset();
    jumpRequested = true;
    return;
  }
  jumpRequested = true;
}
$('jump').onclick = triggerJump;
$('jump').addEventListener('pointerdown', () => { if (active && campusBicycles.activeBike) wheelieHeld = true; });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('jump').addEventListener(ev, () => { wheelieHeld = false; });
window.addEventListener('blur', () => { wheelieHeld = false; });
function climbNearbyTree() {
  if (!active || !ready || sitting || campusBicycles.activeBike || campusCarrom.isBoardView || treeClimber.activeTree || isInsideBuilding(player)) return;
  const tree = treeClimber.findNearest(player);
  if (!tree) return;
  if (treeClimber.startClimb(tree, player)) {
    avatar.rotation.y = treeClimber.sideAngle + Math.PI;
    jumpMotion.reset(); jumpRequested = false; bodyAction = null;
    status('Climbing tree · Hold W to climb up. Jump (Space) is the only way down!');
  }
}
$('tree-action').onclick = climbNearbyTree;
$('esp32-code').value = STARTER_ESP32_CODE;
function openEsp32Task() {
  if (!active || !ready || !campusA7Lab.nearBench) return;
  keys.clear();
  $('esp32-panel').hidden = false;
  $('esp32-code').focus();
}
function closeEsp32Task() {
  $('esp32-panel').hidden = true;
}
$('esp32-action').onclick = openEsp32Task;
$('esp32-close').onclick = closeEsp32Task;
$('esp32-reset').onclick = () => { $('esp32-code').value = STARTER_ESP32_CODE; $('esp32-status').dataset.ok = 'false'; $('esp32-status').textContent = 'Starter code restored. Fix setup() and loop().'; };
$('esp32-hint').onclick = () => { $('esp32-status').dataset.ok = 'false'; $('esp32-status').textContent = 'Hint: Change INPUT to OUTPUT in setup(), and change the first digitalWrite(LED_PIN, LOW) to HIGH in loop().'; };
$('esp32-run').onclick = () => {
  const res = campusA7Lab.applyCode($('esp32-code').value);
  $('esp32-status').dataset.ok = String(res.ok);
  $('esp32-status').textContent = res.ok ? res.message : res.error;
  if (res.ok) {
    status('A7 Lab ESP32 fixed! Watch the LED blinking on the breadboard.');
    if (network.room?.phase === 'playing') network.send('world', { event: { k: 'esp32', fixed: true, blinkMs: res.blinkMs } });
  }
};
function toggleBenchSeat() {
  if (!active || !ready || campusBicycles.activeBike || treeClimber.activeTree) return;
  if (sitting) { sitting = false; seatAnchor = null; theatreSeatAnchor = null; playerCharacter?.setAnimation('Idle'); return; }
  const seat = findAvailableBench(benchSeats, player, network.room?.players, network.id);
  if (!seat) { status('This bench is full.'); return; }
  sitting = true; seatAnchor = seat; player.copy(seat.position); yaw = seat.yaw; pitch = 0;
  theatreSeatAnchor = null;
  avatar.rotation.y = seat.yaw + Math.PI; jumpMotion.reset(); jumpRequested = false; keys.clear(); bodyAction = null;
  playerCharacter?.setAnimation('Sit');
}
$('bench-action').onclick = toggleBenchSeat;
let cocktailMenuOpen = false;
let cocktailMenuDismissed = false;
let dizzyUntil = 0;
const cocktailList = $('cocktail-list');
const cocktailMenuStatus = $('cocktail-menu-status');
const dizzyVeil = $('dizzy-veil');
const BASE_FOV = 72;
function fillCocktailMenu() {
  cocktailList.replaceChildren(...COCKTAIL_MENU.map((drink, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.drinkId = drink.id;
    button.setAttribute('role', 'listitem');
    button.innerHTML = `<span class="cocktail-key">${index + 1}</span><span class="cocktail-copy"><strong>${drink.name}</strong><span>${drink.blurb}</span></span><span class="cocktail-price">Rs. ${drink.price}</span>`;
    button.onclick = () => orderCocktail(drink.id);
    return button;
  }));
}
fillCocktailMenu();
function setCocktailMenuOpen(open) {
  const next = !!open;
  const wasOpen = cocktailMenuOpen;
  cocktailMenuOpen = next;
  $('cocktail-menu').hidden = !cocktailMenuOpen;
  $('cocktail-action').hidden = true;
  if (cocktailMenuOpen && !wasOpen) {
    cocktailMenuStatus.textContent = 'Tap a drink or press 1–4 to order.';
  }
}
function closeCocktailMenu() { setCocktailMenuOpen(false); }
function dismissCocktailMenu() {
  cocktailMenuDismissed = true;
  closeCocktailMenu();
}
function syncCocktailMenu(nearCocktail) {
  if (!nearCocktail) {
    cocktailMenuDismissed = false;
    if (cocktailMenuOpen) closeCocktailMenu();
    return;
  }
  if (active && !sitting && !cocktailMenuDismissed && !cocktailMenuOpen) setCocktailMenuOpen(true);
}
function orderCocktail(drinkId) {
  if (!active || !ready || sitting) return;
  const result = djParty.buyCocktailAt(player, drinkId);
  if (result.ok) {
    status(`Bartender is pouring ${result.drink}…`);
    cocktailMenuStatus.textContent = `Pouring ${result.drink} · Rs. ${result.price}…`;
    return;
  }
  if (result.reason === 'wait') {
    cocktailMenuStatus.textContent = 'Bartender is still serving…';
    status('Bartender is still serving…');
    return;
  }
  if (result.reason === 'far') {
    closeCocktailMenu();
    status('Stay at the bar counter to order.');
  }
}
function receiveServedCocktail() {
  const served = djParty.takeServedCocktail();
  if (!served) return;
  dizzyUntil = performance.now() + served.dizzyMs;
  status(`Cheers — ${served.drink} for Rs. ${served.price}. Feeling dizzy for 30 seconds.`);
  cocktailMenuStatus.textContent = `Served ${served.drink} · Rs. ${served.price}. Dizzy for 30s.`;
  chooseEmote('✨');
}
$('cocktail-action').hidden = true;
$('cocktail-menu-close').onclick = dismissCocktailMenu;
function toggleTheatreSeat() {
  if (!active || !ready || campusBicycles.activeBike || treeClimber.activeTree) return;
  if (sitting && theatreSeatAnchor) { sitting = false; seatAnchor = null; theatreSeatAnchor = null; playerCharacter?.setAnimation('Idle'); return; }
  if (sitting) return;
  const seat = campusTheatre.findAvailableSeat(player, network.room?.players, network.id)
    || campusA11Class.findAvailableSeat(player, network.room?.players, network.id);
  if (!seat) { status('No available seat nearby.'); return; }
  sitting = true; seatAnchor = seat; theatreSeatAnchor = seat; player.copy(seat.position); yaw = seat.yaw; pitch = 0;
  avatar.rotation.y = seat.yaw + Math.PI; jumpMotion.reset(); jumpRequested = false; keys.clear(); bodyAction = null;
  playerCharacter?.setAnimation('Sit');
}
$('auditorium-seat').onclick = toggleTheatreSeat;
function headingForDismount(parked) {
  return parked ? parked.group.rotation.y : avatar.rotation.y;
}
function toggleBicycle() {
  if (!active || !ready || sitting || treeClimber.activeTree || campusCarrom.isBoardView) return;
  if (campusBicycles.activeBike) {
    const parked = campusBicycles.dismount(groundAt);
    wheelieHeld = false;
    avatar.rotation.set(0, headingForDismount(parked), 0);
    if (parked && network.room?.phase === 'playing') {
      network.send('world', { event: { k: 'bike-dismount', bikeId: parked.id, x: parked.group.position.x, y: parked.group.position.y, z: parked.group.position.z, yaw: parked.group.rotation.y } });
    }
    playerCharacter?.setAnimation('Idle');
    status('Parked bicycle.');
    return;
  }
  const bike = campusBicycles.findNearest(player, undefined, network.id);
  if (!bike || isInsideBuilding(player)) return;
  if (campusBicycles.mount(bike, network.id)) {
    player.x = bike.group.position.x; player.z = bike.group.position.z;
    const floor = groundAt(player); if (floor !== null) player.y = floor;
    avatar.rotation.y = bike.group.rotation.y;
    jumpMotion.reset(); jumpRequested = false; bodyAction = null;
    playerCharacter?.setAnimation('Ride');
    if (network.room?.phase === 'playing') {
      network.send('world', { event: { k: 'bike-mount', bikeId: bike.id } });
    }
    status('Riding bicycle · W/S to pedal, A/D to steer, Hold Space for wheelie, G to get off.');
  }
}
$('bike-action').onclick = toggleBicycle;
$('carrom-two').onclick = () => openCarrom(2);
$('carrom-four').onclick = () => openCarrom(4);
$('carrom-join').onclick = joinCarrom;
$('carrom-strike').onclick = shootCarrom;
$('carrom-close').onclick = closeCarrom;
$('carrom-aim-left').onclick = () => campusCarrom.adjustAim(-0.08);
$('carrom-aim-right').onclick = () => campusCarrom.adjustAim(0.08);
$('carrom-power-down').onclick = () => campusCarrom.adjustPower(-0.05);
$('carrom-power-up').onclick = () => campusCarrom.adjustPower(0.05);
$('carrom-leave-view').onclick = leaveCarromGame;
$('carrom-view-aim-left').onclick = () => campusCarrom.adjustAim(-0.08);
$('carrom-view-aim-right').onclick = () => campusCarrom.adjustAim(0.08);
$('carrom-view-power-down').onclick = () => campusCarrom.adjustPower(-0.05);
$('carrom-view-power-up').onclick = () => campusCarrom.adjustPower(0.05);
$('carrom-view-strike').onclick = shootCarrom;
function consumeCanteenItem(itemId) {
  if (!active || !ready || sitting || campusCarrom.isBoardView || !canteenSnacks.nearby) return;
  const item = canteenSnacks.consume(itemId);
  if (!item) return;
  headEmotes.show(avatar, item.emote);
  bodyAction = 'Wave'; actionUntil = performance.now() + 1400;
  status(item.eatingMessage);
}
$('snack-eat').onclick = () => consumeCanteenItem('snack');
$('snack-water').onclick = () => consumeCanteenItem('water');
$('snack-juice').onclick = () => consumeCanteenItem('juice');
function updateSnackControls() {
  const prompt = canteenSnacks.getPromptState();
  const boost = canteenSnacks.getBoostState();
  const badge = $('energy-boost-badge');
  const showBadge = !!active && !campusCarrom.isBoardView && boost.active;
  badge.hidden = !showBadge;
  if (showBadge) setCarromText('energy-boost-badge', boost.text);
  const panel = $('canteen-snack-panel');
  const visible = !!active && !sitting && !campusCarrom.isBoardView && prompt.visible;
  panel.hidden = !visible;
  if (!visible) return;
  setCarromText('canteen-snack-status', prompt.status);
  $('snack-eat').dataset.active = String(prompt.activeItem === 'snack');
  $('snack-water').dataset.active = String(prompt.activeItem === 'water');
  $('snack-juice').dataset.active = String(prompt.activeItem === 'juice');
}
function playCricketTurn() {
  if (!active || !ready) return;
  musicShow.unlock();
  camera.getWorldDirection(direction);
  const currentHeading = Math.atan2(-direction.x, -direction.z);
  const role = cricketMatch.role;
  if (cricketMatch.triggerAction(currentHeading, musicShow.enabled ? musicShow.context : null)) {
    bodyAction = role === 'bowler' ? 'Wave' : 'DanceDisco';
    actionUntil = performance.now() + 650;
  }
}
$('cricket-action').onclick = playCricketTurn;
function sendCarromEvent(event) { network.send('carrom', { event }); }
function openCarrom(mode) {
  if (!active || !network.room || !campusCarrom.nearby) return;
  campusCarrom.open(mode, network.id, sendCarromEvent);
}
function joinCarrom() {
  if (!active || !network.room || !campusCarrom.nearby) return;
  campusCarrom.join(network.id, sendCarromEvent);
}
function shootCarrom() {
  if (!active || !campusCarrom.nearby) return;
  campusCarrom.shoot(network.id, sendCarromEvent);
}
function closeCarrom() {
  if (campusCarrom.state?.host !== network.id) return;
  sendCarromEvent({ k: 'close' });
  campusCarrom.state = null;
  campusCarrom.resetTokenMeshes();
}
function leaveCarromGame() {
  if (!campusCarrom.leaveGame(network.id, sendCarromEvent)) return;
}
function setCarromText(id, value) {
  const element = $(id);
  if (element.textContent !== value) element.textContent = value;
}
function updateCarromControls() {
  const state = campusCarrom.state;
  const prompt = campusCarrom.getPromptState(network.room, network.id);
  const panel = $('carrom-panel');
  const boardView = !!active && !!state?.started && state.players.includes(network.id);
  campusCarrom.setBoardView(scene, boardView);
  document.body.classList.toggle('carrom-board-view', boardView);
  panel.hidden = !active || !prompt.visible || boardView || canteenSnacks.nearby;
  $('carrom-board-controls').hidden = !boardView;
  $('carrom-leave-view').hidden = !boardView;
  for (const id of ['carrom-view-aim-left', 'carrom-view-aim-right', 'carrom-view-power-down', 'carrom-view-power-up']) {
    $(id).disabled = !prompt.turn || state?.moving;
  }
  $('carrom-view-strike').disabled = !prompt.turn || state?.moving;
  if (panel.hidden) return;
  setCarromText('carrom-detail', prompt.detail);
  const open = prompt.mode === 'open';
  $('carrom-start').hidden = !open;
  const join = prompt.mode === 'join';
  $('carrom-join').hidden = !join;
  const playing = !!state?.started;
  $('carrom-playing').hidden = !playing;
  $('carrom-waiting').hidden = !state || playing;
  $('carrom-close').hidden = !state || state.host !== network.id;
  if (!state) return;
  const scoreLabel = state.mode === 4 ? 'Teams' : 'Players';
  setCarromText('carrom-score', `${scoreLabel} · ${state.scores.slice(0, 2).join(' – ')}`);
  setCarromText('carrom-turn', playing
    ? `Turn ${state.players[state.turn] === network.id ? 'you' : state.players[state.turn]} · ${state.players.length} players`
    : `${state.players.length}/${state.mode} players`);
  setCarromText('carrom-aim-value', `${Math.round(THREE.MathUtils.radToDeg(campusCarrom.angle))}°`);
  setCarromText('carrom-power-value', `${Math.round(campusCarrom.power * 100)}%`);
  const canShoot = prompt.turn === true && !state.moving;
  $('carrom-strike').disabled = !canShoot;
  for (const id of ['carrom-aim-left', 'carrom-aim-right', 'carrom-power-down', 'carrom-power-up']) $(id).disabled = !prompt.turn;
}
async function exitToLobby() { try { sessionStorage.removeItem('campus-solo'); } catch { } campusBicycles.dismount(groundAt); treeClimber.reset(); $('resume-walk').hidden = true; setHudMenuOpen(false); if (network.room) await party.leave(); else { pause(); $('panel').hidden = true; $('exit-solo').hidden = true; lobby.show(); } }
$('change-character').onclick = exitToLobby;
$('exit-solo').onclick = exitToLobby;
function groundHitAt(point) {
  vRayOrigin.set(point.x, point.y + 1.2, point.z);
  ray.set(vRayOrigin, down); ray.far = 50;
  if (!groundBounds.length) return ray.intersectObjects(grounds, false)[0] || null;
  rayCandidates.length = 0;
  for (let i = 0; i < groundBounds.length; i++) {
    const entry = groundBounds[i], b = entry.box;
    if (entry.mesh.visible && point.x >= b.min.x - .05 && point.x <= b.max.x + .05 && point.z >= b.min.z - .05 && point.z <= b.max.z + .05) {
      rayCandidates.push(entry.mesh);
    }
  }
  return rayCandidates.length ? ray.intersectObjects(rayCandidates, false)[0] || null : null;
}
function playerGroundHit() {
  if (Math.abs(player.x - cachedGroundX) < .01 && Math.abs(player.z - cachedGroundZ) < .01) return cachedGroundHit;
  cachedGroundX = player.x; cachedGroundZ = player.z;
  cachedGroundHit = groundHitAt(player);
  return cachedGroundHit;
}
function groundAt(point) { return groundHitAt(point)?.point.y ?? null; }
function reset() { sitting = false; seatAnchor = null; theatreSeatAnchor = null; dizzyUntil = 0; dizzyVeil.hidden = true; dizzyVeil.dataset.active = 'false'; camera.fov = BASE_FOV; camera.updateProjectionMatrix(); campusBicycles.dismount(groundAt); treeClimber.reset(); player.set(spawn.x, spawn.y, spawn.z); const floor = groundAt(player); if (floor !== null) player.y = Math.max(player.y, floor); jumpMotion.reset(); runCameraMotion.reset(); jumpRequested = false; yaw = 0; pitch = 0; recenter(); }
function recenter() { if (sensorSeen) { const a = new THREE.Euler().setFromQuaternion(sensorQ, 'YXZ'); yawOffset = -a.y; } else { yaw = 0; pitch = 0; } }
function orientation(event) {
  if (event.alpha === null || event.beta === null || event.gamma === null) return;
  const angle = THREE.MathUtils.degToRad(screen.orientation?.angle ?? window.orientation ?? 0);
  sensorQ.setFromEuler(euler.set(THREE.MathUtils.degToRad(event.beta), THREE.MathUtils.degToRad(event.alpha), -THREE.MathUtils.degToRad(event.gamma), 'YXZ'));
  sensorQ.multiply(correction).multiply(new THREE.Quaternion().setFromAxisAngle(axis, -angle));
  if (!sensorSeen) { sensorSeen = true; recenter(); }
}
async function enableMotion() {
  if (!window.isSecureContext) { status('Head tracking needs HTTPS. Open a secure phone URL; keyboard look is available now.'); return; }
  if (!window.DeviceOrientationEvent) { status('Motion sensors are unavailable. Use the arrow keys to look around.'); return; }
  try {
    if (typeof DeviceOrientationEvent.requestPermission === 'function' && await DeviceOrientationEvent.requestPermission() !== 'granted') { status('Motion permission was denied. Enable it in browser settings or use arrow keys.'); return; }
    if (!sensorOn) { window.addEventListener('deviceorientation', orientation); sensorOn = true; }
    status('Waiting for phone motion. Hold the phone in viewing position, then press R to recenter.');
    setTimeout(() => { if (!sensorSeen) status('No sensor data received. Check browser motion permissions; arrow keys still work.'); }, 4000);
  } catch { status('Head tracking could not start. Check motion permissions and try again.'); }
}
$('motion').onclick = enableMotion;
function start() { if (!ready) return; active = true; $('panel').hidden = true; $('resume-walk').hidden = true; $('exit-solo').hidden = Boolean(network.room); $('help').setAttribute('aria-expanded', 'false'); $('start').textContent = 'Resume walking'; }
function pause() { active = false; sitting = false; seatAnchor = null; theatreSeatAnchor = null; bodyAction = null; setHudMenuOpen(false); $('cricket-prompt').hidden = true; $('bench-action').hidden = true; $('bike-action').hidden = true; $('tree-action').hidden = true; $('esp32-action').hidden = true; $('esp32-panel').hidden = true; $('cocktail-action').hidden = true; closeCocktailMenu(); $('auditorium-seat').hidden = true; $('canteen-snack-panel').hidden = true; $('energy-boost-badge').hidden = true; keys.clear(); jumpRequested = false; musicShow.silence(); christmasDisplay.silence(); campusTheatre.silence(); }
function pauseForTabSwitch() { const wasPlaying = active && ready && !lobby.visible && !party.visible && $('team-setup').hidden; pause(); if (wasPlaying && $('panel').hidden) $('resume-walk').hidden = false; }
function help() { if (lobby.visible || party.visible || !$('team-setup').hidden) return; const show = $('panel').hidden; $('panel').hidden = !show; $('help').setAttribute('aria-expanded', String(show)); if (show) { $('resume-walk').hidden = true; pause(); } }
async function toggleCardboard() {
  if (!ready || lobby.visible || party.visible) return;
  cardboard = !cardboard; document.body.classList.toggle('stereo', cardboard); $('exit').hidden = !cardboard; $('divider').hidden = !cardboard;
  if (cardboard) { start(); enableMotion(); try { await document.documentElement.requestFullscreen(); } catch { } try { await screen.orientation?.lock('landscape'); } catch { } }
  else { if (document.fullscreenElement) try { await document.exitFullscreen(); } catch { } screen.orientation?.unlock?.(); }
  resize();
}
$('start').onclick = start; $('resume-walk').onclick = start; $('help').onclick = help; $('cardboard').onclick = toggleCardboard; $('exit').onclick = toggleCardboard;
const showSound = $('show-sound'), hudSound = $('hud-sound');
function setSoundEnabled(enabled) {
  musicShow.enabled = Boolean(enabled);
  voice.setOutputMuted(!musicShow.enabled);
  showSound.setAttribute('aria-pressed', String(musicShow.enabled));
  if (hudSound) {
    hudSound.setAttribute('aria-pressed', String(musicShow.enabled));
    hudSound.textContent = musicShow.enabled ? 'Sound on' : 'Sound off';
  }
  if (musicShow.enabled) { musicShow.unlock(); campusTheatre.unlockVideoAudio(); voice.unlock(); }
  else { musicShow.silence(); christmasDisplay.silence(); djParty.silence(); campusTheatre.silence(); }
}
showSound.onclick = () => setSoundEnabled(!musicShow.enabled);
if (hudSound) hudSound.onclick = () => setSoundEnabled(!musicShow.enabled);
for (const id of ['play', 'team-ready', 'start', 'resume-walk', 'cardboard']) $(id).addEventListener('click', event => {
  if (event.isTrusted) { musicShow.unlock(); campusTheatre.unlockVideoAudio(); }
});
window.addEventListener('keydown', event => {
  if (lobby.visible || party.visible || !$('team-setup').hidden) return;
  if (event.target instanceof HTMLButtonElement && ['Enter', 'Space'].includes(event.code)) return;
  if (event.isTrusted && !event.repeat && active) { musicShow.unlock(); campusTheatre.unlockVideoAudio(); }
  if (event.code === 'Escape' && !$('esp32-panel').hidden) { event.preventDefault(); closeEsp32Task(); return; }
  if (event.target.matches('input,textarea,select') || event.ctrlKey || event.metaKey || event.altKey) return;
  const carromOpen = !$('carrom-panel').hidden || campusCarrom.isBoardView;
  if (['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Home', 'KeyV', 'KeyT', 'KeyG', 'KeyQ',
    ...(carromOpen ? ['KeyJ', 'KeyL', 'KeyI', 'KeyK'] : [])].includes(event.code)) event.preventDefault();
  if (!event.repeat) {
    if (event.code === 'KeyN') $('night-mode').click();
    if (event.code === 'KeyE') { event.preventDefault(); toggleSocial(); }
    const number = Number(event.code.replace('Digit', '')); if (number >= 1 && number <= 6 && !cocktailMenuOpen) { event.preventDefault(); if (event.shiftKey) chooseEmote(emotes[number - 1]); else chooseAction(bodyActions[number - 1]); }
    if (event.code === 'KeyB' && active) { event.preventDefault(); playCricketTurn(); }
    if (event.code === 'KeyV' && active) toggleBenchSeat();
    if (event.code === 'KeyT' && active) toggleTheatreSeat();
    if (active && canteenSnacks.nearby && !campusCarrom.isBoardView) {
      if (event.code === 'KeyU') { event.preventDefault(); consumeCanteenItem('snack'); }
      if (event.code === 'KeyO') { event.preventDefault(); consumeCanteenItem('water'); }
      if (event.code === 'KeyP') { event.preventDefault(); consumeCanteenItem('juice'); }
    }
    if (event.code === 'KeyG' && active) toggleBicycle();
    if (event.code === 'KeyQ' && active) climbNearbyTree();
    if (event.code === 'KeyX' && active) { event.preventDefault(); openEsp32Task(); }
    if (cocktailMenuOpen) {
      const drinkIndex = Number(event.code.replace('Digit', '')) - 1;
      if (drinkIndex >= 0 && drinkIndex < COCKTAIL_MENU.length) { event.preventDefault(); orderCocktail(COCKTAIL_MENU[drinkIndex].id); }
    }
    if (carromOpen && event.code === 'KeyJ') campusCarrom.adjustAim(-0.08);
    if (carromOpen && event.code === 'KeyL') campusCarrom.adjustAim(0.08);
    if (carromOpen && event.code === 'KeyI') campusCarrom.adjustPower(0.05);
    if (carromOpen && event.code === 'KeyK') campusCarrom.adjustPower(-0.05);
    if (event.code === 'Space' && active && !sitting) { if (carromOpen) shootCarrom(); else if (!campusBicycles.activeBike) triggerJump(); } if (event.code === 'KeyF') { third = !third; }
    if (event.code === 'KeyC') toggleCardboard(); if (event.code === 'KeyR') recenter(); if (event.code === 'Home') reset(); if (event.code === 'KeyH') help();
    if (event.code === 'Escape') {
      if (cocktailMenuOpen) { dismissCocktailMenu(); return; }
      if (campusCarrom.isBoardView) leaveCarromGame();
      else { pause(); $('resume-walk').hidden = true; if (cardboard) { cardboard = false; document.body.classList.remove('stereo'); $('exit').hidden = true; $('divider').hidden = true; resize(); } $('panel').hidden = false; $('help').setAttribute('aria-expanded', 'true'); }
    }
  }
  keys.add(event.code);
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', pauseForTabSwitch); document.addEventListener('visibilitychange', () => { if (document.hidden) pauseForTabSwitch(); });
let pointer = null;
canvas.addEventListener('pointerdown', event => { if (active && event.isTrusted) { musicShow.unlock(); campusTheatre.unlockVideoAudio(); } if (active && !sensorSeen) { pointer = { x: event.clientX, y: event.clientY }; canvas.setPointerCapture(event.pointerId); } });
canvas.addEventListener('pointermove', event => { if (pointer) { yaw -= (event.clientX - pointer.x) * .004; pitch = clampPitch(pitch - (event.clientY - pointer.y) * .004); pointer = { x: event.clientX, y: event.clientY }; } });
canvas.addEventListener('pointerup', () => pointer = null); canvas.addEventListener('pointercancel', () => pointer = null);
function resize() { const width = innerWidth, height = innerHeight; renderer.setPixelRatio(targetDpr()); renderer.setSize(width, height); camera.aspect = width / height; camera.updateProjectionMatrix(); $('rotate').hidden = !(cardboard && height > width); lobby.resize(width, height); }
window.addEventListener('resize', resize); resize();
function frame(time) {
  requestAnimationFrame(frame); const dt = Math.min((time - last) / 1000, .05); last = time;
  if (party.visible) { party.render(renderer, dt); return; }
  if (lobby.visible) { lobby.render(renderer, dt); return; }
  const esp32Open = !$('esp32-panel').hidden;
  if (active && !campusCarrom.isBoardView && !esp32Open) { yaw += ((keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0)) * dt * 1.5; pitch = clampPitch(pitch + ((keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0)) * dt * 1.2); }
  if (sensorSeen) { camera.quaternion.setFromAxisAngle(vUp, yawOffset + yaw).multiply(sensorQ).multiply(qTemp.setFromAxisAngle(vXAxis, pitch)); }
  else camera.quaternion.setFromEuler(euler.set(pitch, yaw, 0, 'YXZ'));
  camera.getWorldDirection(direction); const heading = Math.atan2(-direction.x, -direction.z);
  let moving = false;
  const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const dizzyStrength = cocktailDizzyStrength(time, dizzyUntil, reducedMotion.matches);
  const riding = Boolean(campusBicycles.activeBike);
  const climbing = Boolean(treeClimber.activeTree);
  if (active && ready) { treeClimber.updateSlow(dt); }
  let bikeDistance = 0, bikeSteer = 0;
  if (active && ready && !sitting && !campusCarrom.isBoardView && !esp32Open) {
    const forwardInput = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
    const strafeInput = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    if (climbing) {
      moving = treeClimber.stepClimb(player, forwardInput, dt);
      avatar.rotation.y = treeClimber.sideAngle + Math.PI;
    } else if (riding) {
      if (strafeInput !== 0) { yaw -= strafeInput * dt * 1.65; bikeSteer = -strafeInput; }
      const targetSpeed = forwardInput > 0 ? (sprinting ? 9.6 : 7.0) : forwardInput < 0 ? -2.4 : 0;
      campusBicycles.speed = THREE.MathUtils.damp(campusBicycles.speed, targetSpeed, forwardInput !== 0 ? 4.2 : 3.2, dt);
      const speed = Math.abs(campusBicycles.speed) < .05 ? 0 : campusBicycles.speed;
      const step = movement(Math.sign(speed), 0, heading, Math.abs(speed), dt);
      const next = vNext.copy(player).add(vMoveDir.set(step.x, 0, step.z)); const distance = Math.hypot(step.x, step.z);
      if (distance > 0) {
        vMoveDir.set(step.x, 0, step.z).normalize();
        const blockedByWall = intersectNearbyMeshes(vRayOrigin.set(player.x, player.y + .85, player.z), vMoveDir, distance + .55).length > 0;
        const blockedByBuilding = isBicycleBlockedByBuildings(next, vMoveDir, indoorChecks);
        const floor = groundAt(next);
        if (!blockedByWall && !blockedByBuilding && floor !== null && (jumpMotion.grounded ? Math.abs(floor - player.y) < .55 : floor < player.y + .45) && bounds.containsPoint(vBoundsCheck.set(next.x, 0, next.z))) { player.copy(next); if (jumpMotion.grounded) player.y = floor; moving = true; bikeDistance = Math.sign(speed) * distance; }
        else { campusBicycles.speed = 0; if (blockedByBuilding) status('Park your bicycle (G) before entering a building.'); }
      }
      avatar.rotation.y = heading + Math.PI;
    } else {
      const slowed = treeClimber.slowRemaining > 0;
      const walkSpeed = (slowed ? 2.3 * .45 : (sprinting ? 4.2 : 2.3)) * canteenSnacks.speedMultiplier * (dizzyStrength > 0 ? 0.62 : 1);
      const step = movement(forwardInput, strafeInput, heading, walkSpeed, dt);
      if (treeClimber.jumpedFromTree && !jumpMotion.grounded) { step.x += treeClimber.jumpVelocityXZ.x * dt; step.z += treeClimber.jumpVelocityXZ.z * dt; }
      const next = vNext.copy(player).add(vMoveDir.set(step.x, 0, step.z)); const distance = Math.hypot(step.x, step.z);
      if (distance > 0) {
        vMoveDir.set(step.x, 0, step.z).normalize();
        const blocked = intersectNearbyMeshes(vRayOrigin.set(player.x, player.y + .85, player.z), vMoveDir, distance + .3).length > 0; const floor = groundAt(next);
        if (!blocked && floor !== null && (jumpMotion.grounded ? Math.abs(floor - player.y) < .5 : floor < player.y + .45) && bounds.containsPoint(vBoundsCheck.set(next.x, 0, next.z))) { player.copy(next); if (jumpMotion.grounded) player.y = floor; moving = true; avatar.rotation.y = heading + Math.PI; }
      }
    }
  }
  const currentGroundHit = active && ready ? playerGroundHit() : null;
  if (active && ready && !sitting && !climbing && !campusCarrom.isBoardView) {
    const floor = currentGroundHit?.point.y ?? null; let ceiling = Infinity;
    if (jumpMotion.velocity > 0 || jumpRequested) {
      const hit = intersectNearbyMeshes(vRayOrigin.set(player.x, player.y + 1.75, player.z), vUp, .6)[0]; if (hit) ceiling = player.y + Math.max(0, hit.distance - .05);
    }
    player.y = jumpMotion.step(player.y, floor, dt, jumpRequested, ceiling); jumpRequested = false;
    if (treeClimber.jumpedFromTree && jumpMotion.grounded && treeClimber.onLanded()) {
      headEmotes.show(avatar, '🤕');
      playInjuryCrack();
      status('Ouch! Leg injured from jumping out of the tree — limping for 10 seconds.');
    }
    if (player.y < -8) reset();
  }
  if (moving || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].some(key => keys.has(key)) || !jumpMotion.grounded || time >= actionUntil) bodyAction = null;
  if (sitting && seatAnchor) player.copy(seatAnchor.position);
  const legInjured = treeClimber.slowRemaining > 0;
  const animation = climbing ? (moving ? 'Walk' : 'Idle') : riding ? 'Ride' : sitting ? 'Sit' : !jumpMotion.grounded ? 'Jump' : legInjured ? 'Limp' : moving ? (sprinting ? 'Run' : 'Walk') : (bodyAction || 'Idle');
  playerCharacter?.setAnimation(animation);
  playerCharacter?.mixer.update((riding || legInjured) && !moving ? dt * .15 : dt);
  avatar.position.copy(player); if (sitting && seatAnchor) avatar.rotation.set(0, seatAnchor.yaw + Math.PI, 0); avatar.visible = third;
  const riderYaw = heading + Math.PI;
  if (riding) {
    const wheelieInput = active && (keys.has('Space') || wheelieHeld);
    campusBicycles.updateMounted(player, riderYaw, bikeDistance, bikeSteer, dt, wheelieInput, avatar);
    if (network.room?.phase === 'playing' && time - bikeSentAt > 66) {
      bikeSentAt = time;
      const b = campusBicycles.activeBike;
      network.send('world', { event: { k: 'bike-pose', bikeId: b.id, x: b.group.position.x, y: b.group.position.y, z: b.group.position.z, yaw: riderYaw, w: campusBicycles.wheelie, s: campusBicycles.steer } });
    }
  } else if (avatar.rotation.x !== 0 || avatar.rotation.z !== 0) {
    avatar.rotation.set(0, avatar.rotation.y, 0);
  }
  campusBicycles.updateRemote(dt);
  campusCarrom.update(player, ready ? dt : 0, network.id, sendCarromEvent);
  campusCarrom.syncTokenMeshes();
  const snackUpdate = canteenSnacks.update(player, ready ? dt : 0, reducedMotion.matches, campusCarrom.inside);
  if (snackUpdate?.activatedBoost) {
    headEmotes.show(avatar, snackUpdate.activatedBoost.boostEmote);
    bodyAction = 'Cheer'; actionUntil = performance.now() + 1200;
    status(snackUpdate.activatedBoost.message);
  }
  updateCarromControls();
  updateSnackControls();
  if (campusCarrom.isBoardView) {
    const aspect = cardboard ? innerWidth / (2 * innerHeight) : innerWidth / innerHeight;
    campusCarrom.updateBoardCamera(campusCarrom.viewCamera, aspect);
    renderer.setScissorTest(false);
    if (cardboard) {
      campusCarrom.updateBoardStereoCameras(stereo.eyeSep);
      const w = innerWidth, h = innerHeight;
      renderer.setScissorTest(true);
      renderer.setScissor(0, 0, w / 2, h); renderer.setViewport(0, 0, w / 2, h);
      renderer.render(scene, campusCarrom.viewCameraLeft);
      renderer.setScissor(w / 2, 0, w / 2, h); renderer.setViewport(w / 2, 0, w / 2, h);
      renderer.render(scene, campusCarrom.viewCameraRight);
      renderer.setScissorTest(false);
    } else {
      renderer.setViewport(0, 0, innerWidth, innerHeight);
      renderer.render(scene, campusCarrom.viewCamera);
    }
    return;
  }
  remotePlayers.update(dt, campusBicycles.bikes);
  headEmotes.update(time, reducedMotion.matches);
  for (const root of headEmotes.items.keys()) if (!root.parent) headEmotes.remove(root);
  djParty.update(time, dt, player, active, musicShow.context, musicShow.enabled, reducedMotion.matches);
  campusA7Lab.update(dt, player);
  campusA11Class.update(time, dt, player, active);
  receiveServedCocktail();
  campusDetails.update(player, dt, cardboard, isMobile ? .62 : 1);
  campusTheatre.update(time, player, active, reducedMotion.matches, musicShow.enabled);
  cricketMatch.setMultiplayer(network.room, network.id, sendCricketEvent);
  cricketMatch.update(time, dt, player, active, heading, musicShow.context, musicShow.enabled && !djParty.isInside && !campusTheatre.isInside, reducedMotion.matches);
  hudElapsed += dt;
  if (hudElapsed >= .12) {
    hudElapsed = 0;
    const nearbyBench = riding ? null : sitting && !theatreSeatAnchor ? seatAnchor : !sitting ? findAvailableBench(benchSeats, player, network.room?.players, network.id) : null;
    setHidden($('bench-action'), !active || !nearbyBench);
    setText($('bench-action'), sitting ? 'Stand up · V' : 'Sit on bench · V');
    const nearbyBike = sitting || climbing ? null : campusBicycles.findNearest(player, undefined, network.id);
    setHidden($('bike-action'), !active || !nearbyBike);
    setText($('bike-action'), riding ? 'Get off bicycle · G' : nearbyBike ? `Ride bicycle (${nearbyBike.area}) · G` : 'Ride bicycle · G');
    setText($('jump'), riding ? 'Wheelie · Space' : 'Jump · Space');
    const nearbyTree = sitting || riding || isInsideBuilding(player) ? null : treeClimber.findNearest(player);
    const treeBtn = $('tree-action');
    if (!active) { setHidden(treeBtn, true); }
    else if (climbing) { setHidden(treeBtn, false); treeBtn.disabled = true; setText(treeBtn, 'In tree · W to climb up · Jump (Space) to get down'); }
    else if (nearbyTree) { setHidden(treeBtn, false); treeBtn.disabled = false; setText(treeBtn, legInjured ? `Climb tree · Q (🤕 limping ${Math.ceil(treeClimber.slowRemaining)}s)` : 'Climb tree · Q'); }
    else if (legInjured) { setHidden(treeBtn, false); treeBtn.disabled = true; setText(treeBtn, `🤕 Leg broken · limping ${Math.ceil(treeClimber.slowRemaining)}s`); }
    else { setHidden(treeBtn, true); }
    const esp32Btn = $('esp32-action');
    setHidden(esp32Btn, !active || !campusA7Lab.nearBench || esp32Open);
    setText(esp32Btn, campusA7Lab.codeFixed ? 'Edit ESP32 code · X (LED blinking)' : 'Fix ESP32 code · X');
    const nearCocktail = active && !sitting && djParty.nearCocktailBar(player);
    syncCocktailMenu(nearCocktail);
    const theatreSeat = $('auditorium-seat');
    const nearbyTheatreSeat = sitting && theatreSeatAnchor ? theatreSeatAnchor
      : !sitting ? (campusTheatre.findAvailableSeat(player, network.room?.players, network.id)
        || campusA11Class.findAvailableSeat(player, network.room?.players, network.id)) : null;
    setHidden(theatreSeat, !active || !nearbyTheatreSeat);
    setText(theatreSeat, sitting && theatreSeatAnchor ? 'Stand up · T' : nearbyTheatreSeat?.kind === 'a11' ? 'Sit in A11 lecture hall · T' : 'Sit in auditorium · T');
    const cricketUi = cricketMatch.getPromptState();
    const promptEl = $('cricket-prompt');
    const onRoad = /asphalt/i.test(currentGroundHit?.object.name || '');
    const scorecardVisible = shouldShowScorecard(cricketMatch, player, { active, onRoad, indoors: djParty.isInside || campusTheatre.isInside });
    if (scorecardVisible) {
      setHidden(promptEl, false);
      promptEl.dataset.role = cricketUi.role || 'score';
      promptEl.dataset.scorecardOnly = String(!cricketUi.visible);
      setText($('cricket-key'), cricketUi.key || 'B');
      setText($('cricket-label'), cricketUi.actionLabel || 'Cricket action');
      setHidden($('cricket-action'), !cricketUi.visible);
      $('cricket-action').disabled = !cricketUi.ready;
      const scorecard = cricketMatch.getScorecardState();
      setText($('cricket-runs'), String(scorecard.runs));
      setText($('cricket-wickets'), String(scorecard.wickets));
      setText($('cricket-overs'), String(scorecard.overs));
      setText($('cricket-detail'), cricketUi.detail || scorecard.detail);
    } else if (!promptEl.hidden) {
      promptEl.hidden = true;
    }
  }
  const injuryEl = $('injury-overlay');
  if (legInjured && active && !reducedMotion.matches) {
    setHidden(injuryEl, false);
    const strength = Math.min(1, treeClimber.slowRemaining / 10);
    const throb = .72 + .28 * Math.sin(time * .0075);
    injuryEl.style.opacity = String((.25 + .75 * strength) * throb);
  } else if (!injuryEl.hidden) {
    injuryEl.hidden = true; injuryEl.style.opacity = '0';
  }
  setHidden(dizzyVeil, dizzyStrength <= 0);
  dizzyVeil.dataset.active = String(dizzyStrength > 0.05);
  lighting.update(dt, player, djParty.isInside ? 1 : 0);
  musicShow.update(time, player, active && !djParty.isInside && !campusTheatre.isInside, dt);
  christmasDisplay.update(time, dt, player, active && !djParty.isInside && !campusTheatre.isInside, musicShow.context, reducedMotion.matches);
  updateSnowfall(player, dt, reducedMotion.matches || djParty.isInside || campusTheatre.isInside || campusCarrom.inside || campusA7Lab.isInside || campusA11Class.isInside);
  if (network.room?.phase === 'playing' && time - sentAt > 66) { sentAt = time; network.send('pose', { pose: { x: player.x, y: player.y, z: player.z, yaw: riding ? riderYaw : avatar.rotation.y, animation } }); }
  if (active && ready && !network.room && time - savedAt > 500) { savedAt = time; try { sessionStorage.setItem('campus-solo', JSON.stringify({ character: characterIndex, point: { x: player.x, y: player.y, z: player.z }, yaw })); } catch { } }
  const target = vTarget.set(player.x, player.y + (riding ? 1.82 : 1.65), player.z);
  camera.position.copy(target);
  if (third || reducedMotion.matches) runCameraMotion.reset();
  else {
    camera.position.y += runCameraMotion.update(dt, animation === 'Run', cardboard);
    if (legInjured && moving && !cardboard) {
      const hobble = Math.sin(time * .0085);
      camera.position.y -= Math.max(0, hobble) * .11;
      camera.rotation.z += hobble * .035;
    }
  }
  if (third) {
    vOffset.set(0, .45, 3.8).applyQuaternion(camera.quaternion);
    const fullLen = vOffset.length();
    const camKey = `${Math.round(target.x * 20)},${Math.round(target.y * 20)},${Math.round(target.z * 20)},${Math.round(vOffset.x * 50)},${Math.round(vOffset.y * 50)},${Math.round(vOffset.z * 50)}`;
    if (camKey !== cachedCamKey) {
      cachedCamKey = camKey;
      vMoveDir.copy(vOffset).divideScalar(fullLen);
      const obstruction = intersectNearbyMeshes(target, vMoveDir, fullLen)[0];
      cachedCamDist = obstruction ? Math.max(.2, obstruction.distance - .2) : null;
    }
    if (cachedCamDist !== null) vOffset.setLength(cachedCamDist);
    camera.position.add(vOffset);
  }
  if (dizzyStrength > 0) {
    const wobble = time * 0.0032;
    camera.rotateZ(Math.sin(wobble * 1.7) * 0.14 * dizzyStrength);
    camera.rotateX(Math.sin(wobble * 2.2) * 0.06 * dizzyStrength);
    camera.rotateY(Math.cos(wobble * 1.3) * 0.05 * dizzyStrength);
    camera.position.x += Math.sin(wobble * 1.15) * 0.05 * dizzyStrength;
    camera.position.y += Math.cos(wobble * 1.45) * 0.035 * dizzyStrength;
    camera.fov = BASE_FOV + Math.sin(wobble * 1.9) * 5 * dizzyStrength;
  } else if (camera.fov !== BASE_FOV) {
    camera.fov = BASE_FOV;
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  renderer.setScissorTest(false);
  if (cardboard) { stereo.aspect = .5; stereo.update(camera); const w = innerWidth, h = innerHeight; renderer.setScissorTest(true); renderer.setScissor(0, 0, w / 2, h); renderer.setViewport(0, 0, w / 2, h); renderer.render(scene, stereo.cameraL); renderer.setScissor(w / 2, 0, w / 2, h); renderer.setViewport(w / 2, 0, w / 2, h); renderer.render(scene, stereo.cameraR); renderer.setScissorTest(false); }
  else { renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.render(scene, camera); }
}
requestAnimationFrame(frame);

if (network.resumeToken) network.restore();
else {
  try {
    const saved = JSON.parse(sessionStorage.getItem('campus-solo'));
    if (saved && Number.isInteger(saved.character) && ['x', 'y', 'z'].every(k => Number.isFinite(saved.point?.[k]))) {
      $('lobby-status').textContent = 'Returning to your walk…'; $('play').disabled = true;
      prepareCharacter(saved.character, saved.point, text => $('lobby-status').textContent = text).then(() => { lobby.hide(); yaw = Number.isFinite(saved.yaw) ? saved.yaw : 0; start(); }).catch(() => { $('play').disabled = false; $('lobby-status').textContent = 'Could not restore your walk. Choose a character to try again.'; });
    }
  } catch { }
}
