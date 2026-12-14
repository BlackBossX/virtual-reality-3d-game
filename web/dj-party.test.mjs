import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {
  IndoorDjParty,
  DOOR_ORIGIN,
  DOOR_YAW,
  COCKTAIL_BAR,
  COCKTAIL_MENU,
  COCKTAIL_DIZZY_MS,
  COCKTAIL_SERVE_TOTAL_MS,
  cocktailById,
  cocktailDizzyStrength,
  cocktailServePhase,
  drawLightningScreen,
  createDjMixBuffer,
  DJ_TRACK_URL,
  loadDjTrack,
} from './dj-party.js';
import {FestiveLighting} from './festive-lighting.js';

async function loadUntexturedGlb(relativePath) {
  const raw = await readFile(new URL(relativePath, import.meta.url));
  const length = raw.readUInt32LE(12);
  const json = JSON.parse(raw.subarray(20, 20 + length));
  delete json.images;
  delete json.textures;
  // Strip textures/materials identically to characters.test.mjs for headless Node GLTFLoader
  delete json.materials;
  for (const mesh of json.meshes) {
    for (const primitive of mesh.primitives) delete primitive.material;
  }
  const text = Buffer.from(JSON.stringify(json));
  const padded = Buffer.alloc(Math.ceil(text.length / 4) * 4, 32);
  text.copy(padded);
  const bin = raw.subarray(20 + length);
  const glb = Buffer.alloc(20 + padded.length + bin.length);
  raw.copy(glb, 0, 0, 12);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(padded.length, 12);
  glb.writeUInt32LE(0x4e4f534a, 16);
  padded.copy(glb, 20);
  bin.copy(glb, 20 + padded.length);
  return new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
}

test('Dharmaloka doorway opens Bay 7 for walking and camera clearance while enclosing the indoor club', async () => {
  const campus = await loadUntexturedGlb('../kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.glb');
  const scene = new THREE.Scene();
  scene.add(campus.scene);
  campus.scene.updateMatrixWorld(true);

  const dharmaloka = campus.scene.getObjectByName('Repo_dharmaloka');
  assert.ok(dharmaloka, 'Repo_dharmaloka must exist in campus GLB');

  const outsideStart = DOOR_ORIGIN.clone().add(
    new THREE.Vector3(Math.sin(DOOR_YAW) * 2.2, 0.93, Math.cos(DOOR_YAW) * 2.2)
  );
  const inwardDir = new THREE.Vector3(-Math.sin(DOOR_YAW), 0, -Math.cos(DOOR_YAW)).normalize();

  // Before placing the doorway, walking inward at Bay 7 hits Repo_dharmaloka's wall
  const ray = new THREE.Raycaster();
  ray.set(outsideStart, inwardDir);
  ray.far = 5;
  assert.ok(ray.intersectObject(dharmaloka, true).length > 0, 'original wall blocks Bay 7 before cutout');

  const party = new IndoorDjParty();
  party.place(scene, campus.scene, null);

  const dharmalokaMeshes = [];
  campus.scene.traverse(obj => {
    if (obj.isMesh && (/dharmaloka/i.test(obj.name) || /dharmaloka/i.test(obj.parent?.name || ''))) {
      if (!obj.userData.mobile_detail) dharmalokaMeshes.push(obj);
    }
  });
  const colliders = [...dharmalokaMeshes, ...party.colliders];
  // After doorway placement, both player body height (0.93 m) and 3rd-person camera height (2.18 m) pass cleanly
  for (const y of [0.93, 2.18]) {
    ray.set(new THREE.Vector3(outsideStart.x, y, outsideStart.z), inwardDir);
    ray.far = 6;
    const hits = ray.intersectObjects(colliders, false);
    assert.equal(hits.length, 0, `doorway must be clear at y=${y}m`);
  }

  // Side jambs and back club wall block walking outside the hall bounds
  const insideCenter = party.group.localToWorld(new THREE.Vector3(0, 0.93, -10));
  assert.equal(party.containsPoint(insideCenter), true);
  assert.equal(party.containsPoint(outsideStart), false);

  ray.set(insideCenter, inwardDir);
  ray.far = 20;
  assert.ok(ray.intersectObjects(party.colliders, false).length > 0, 'back club wall encloses stage area');

  // Walkable floor, stage step, and m3_demo_day_stage deck all have < 0.5m step transitions
  const down = new THREE.Vector3(0, -1, 0);
  const sampleFloor = localZ => {
    const p = party.group.localToWorld(new THREE.Vector3(0, 2.0, localZ));
    ray.set(p, down);
    ray.far = 5;
    const hit = ray.intersectObjects(party.grounds, false)[0];
    assert.ok(hit, `ground must exist at localZ=${localZ}`);
    return hit.point.y;
  };
  const yThreshold = sampleFloor(0.6);
  const yFloor = sampleFloor(-8.0);
  const yStep = sampleFloor(-16.95);
  const yDeck = sampleFloor(-18.5);
  assert.ok(Math.abs(yFloor - yThreshold) < 0.15);
  assert.ok(yStep > yFloor + 0.15 && yStep - yFloor < 0.45);
  assert.ok(yDeck > yStep + 0.15 && yDeck - yStep < 0.45);

  // Simulate full player locomotion walking from campus road straight through the new doorway
  // across the dance floor and up onto the m3_demo_day_stage deck using main.js's exact ray rules.
  const allGrounds = [];
  campus.scene.traverse(obj => {
    if (obj.isMesh && /ground|paths|promenade|stairs|side_banks/i.test(obj.name)) allGrounds.push(obj);
  });
  allGrounds.push(...party.grounds);

  const groundAt = pt => {
    ray.set(new THREE.Vector3(pt.x, pt.y + 1.2, pt.z), down);
    ray.far = 50;
    const hit = ray.intersectObjects(allGrounds, false)[0];
    return hit ? hit.point.y : null;
  };

  const player = party.group.localToWorld(new THREE.Vector3(0, 0.06, 4.0));
  player.y = groundAt(player);
  assert.equal(party.containsPoint(player), false, 'player starts outside on campus road');

  const stepVec = inwardDir.clone().multiplyScalar(0.18);
  for (let step = 0; step < 121; step++) {
    const next = player.clone().add(stepVec);
    ray.set(player.clone().add(new THREE.Vector3(0, 0.85, 0)), inwardDir);
    ray.far = 0.18 + 0.3;
    const blocked = ray.intersectObjects(colliders, false).length > 0;
    const floor = groundAt(next);
    assert.equal(blocked, false, `walk-in blocked unexpectedly at step ${step}`);
    assert.ok(floor !== null && Math.abs(floor - player.y) < 0.5, `unwalkable floor delta at step ${step}: ${floor} vs ${player.y}`);
    player.copy(next);
    player.y = floor;
  }
  assert.equal(party.containsPoint(player), true, 'player walked cleanly inside Dharmaloka DJ club');
  assert.ok(Math.abs(player.y - yDeck) < 0.02, `player walked up onto m3_demo_day_stage deck (${player.y} vs ${yDeck})`);

  // Walking further forward on the deck cleanly collides with the central DJ turntable console
  ray.set(player.clone().add(new THREE.Vector3(0, 0.85, 0)), inwardDir);
  ray.far = 1.5;
  assert.ok(ray.intersectObjects(party.colliders, false).length > 0, 'DJ console on stage deck has solid collision');

  // Cocktail bar sits on the right wall with a serving front, solid collision, and buy radius
  assert.ok(party.group.getObjectByName('DJ_Club_Cocktail_Neon'), 'cocktail neon trim is present');
  assert.ok(party.group.getObjectByName('DJ_Club_Cocktail_Sign'), 'cocktail menu sign is present');
  const barStand = party.group.localToWorld(new THREE.Vector3(
    COCKTAIL_BAR.standX,
    0.93,
    COCKTAIL_BAR.z
  ));
  assert.equal(party.nearCocktailBar(barStand), true, 'standing in front of the bar is in buy range');
  assert.equal(party.nearCocktailBar(insideCenter), false, 'dance-floor centre is outside the bar radius');
  const counterBack = COCKTAIL_BAR.counterX + COCKTAIL_BAR.counterDepth / 2;
  const shelfFront = COCKTAIL_BAR.shelfX - COCKTAIL_BAR.shelfDepth / 2;
  assert.ok(shelfFront - counterBack > 1.0, 'bartender bay must leave over 1 m behind the counter');
  assert.ok(
    COCKTAIL_BAR.tenderX > counterBack && COCKTAIL_BAR.tenderX < shelfFront,
    'bartender stands inside the open bay'
  );
  assert.equal(COCKTAIL_MENU.length, 4, 'club bar lists four priced cocktails');
  assert.ok(COCKTAIL_MENU.every(drink => Number.isFinite(drink.price) && drink.price > 0));
  assert.equal(cocktailById('stage-light')?.price, 600);
  assert.equal(COCKTAIL_DIZZY_MS, 30000);
  assert.ok(cocktailDizzyStrength(1000, 1000 + COCKTAIL_DIZZY_MS) > 0.9);
  assert.equal(cocktailDizzyStrength(1000 + COCKTAIL_DIZZY_MS, 1000 + COCKTAIL_DIZZY_MS), 0);
  assert.equal(cocktailDizzyStrength(1000, 1000 + COCKTAIL_DIZZY_MS, true), 0, 'reduced motion disables dizzy');

  assert.ok(party.group.getObjectByName('DJ_Club_Cocktail_Serve'), 'serve props exist for pour animation');
  assert.equal(cocktailServePhase(0), 'pour');
  assert.equal(cocktailServePhase(COCKTAIL_SERVE_TOTAL_MS - 1), 'give');
  assert.equal(cocktailServePhase(COCKTAIL_SERVE_TOTAL_MS), 'done');

  const buy = party.buyCocktailAt(barStand, 'pink-pulse', 1000);
  assert.equal(buy.ok, true);
  assert.equal(buy.pending, true);
  assert.equal(buy.drink, 'Pink Pulse');
  assert.equal(buy.price, 520);
  assert.equal(buy.dizzyMs, 30000);
  assert.equal(party.servePhase, 'pour');
  assert.equal(party.buyCocktailAt(barStand, 'pink-pulse', 1200).reason, 'wait', 'orders wait while pouring');
  assert.equal(party.takeServedCocktail(), null, 'drink is not ready until serve finishes');

  party._updateCocktailServe(1000 + COCKTAIL_SERVE_TOTAL_MS);
  const served = party.takeServedCocktail();
  assert.equal(served?.drink, 'Pink Pulse');
  assert.equal(served?.price, 520);
  assert.equal(party.servePhase, null);
  assert.equal(party.buyCocktailAt(barStand, 'nope', 1000 + COCKTAIL_SERVE_TOTAL_MS + 500).reason, 'unknown');
  const towardBar = party.group.localToWorld(new THREE.Vector3(1, 0, 0)).sub(party.group.localToWorld(new THREE.Vector3(0, 0, 0))).normalize();
  ray.set(barStand, towardBar);
  ray.far = 1.6;
  assert.ok(ray.intersectObjects(party.colliders, false).length > 0, 'cocktail counter blocks walking into the shelf');
});

test('m3_demo_day_stage loads with replaceable banner screen and indoor dark lighting transitions cleanly', async () => {
  const stageGltf = await loadUntexturedGlb('../characters/m3_demo_day_stage.glb');
  let bannerMesh = null;
  let stageStructureMesh = null;
  stageGltf.scene.traverse(node => {
    if (!node.isMesh) return;
    if (node.name === 'Object_4' || /banner/i.test(node.material?.name || '')) bannerMesh = node;
    else stageStructureMesh = node;
  });
  assert.ok(bannerMesh, 'm3_demo_day_stage must contain Object_4 / banner screen mesh');
  assert.ok(stageStructureMesh, 'm3_demo_day_stage must contain concert stage structure mesh');

  // Exercise lightning visualizer drawing routines against a mock 2D canvas context
  const ops = [];
  const gradient = {addColorStop() {}};
  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: '',
    lineJoin: '',
    globalAlpha: 1,
    createRadialGradient: () => gradient,
    fillRect: (...args) => ops.push(['fillRect', ...args]),
    beginPath: () => ops.push(['beginPath']),
    moveTo: (...args) => ops.push(['moveTo', ...args]),
    lineTo: (...args) => ops.push(['lineTo', ...args]),
    closePath: () => ops.push(['closePath']),
    stroke: () => ops.push(['stroke']),
  };
  drawLightningScreen(mockCtx, 512, 256, 0.02, false);
  assert.ok(ops.filter(o => o[0] === 'stroke').length >= 12, 'lightning screen draws grid, rings, and multi-layer bolts');
  assert.ok(ops.filter(o => o[0] === 'fillRect').length >= 50, 'lightning screen draws backdrop and spectrum equalizer bars');

  // Verify FestiveLighting darkens the scene indoors during daytime and restores outdoor brightness on exit
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#b4d4dc');
  scene.fog = new THREE.Fog('#b4d4dc', 180, 500);
  const hemi = new THREE.HemisphereLight(0xe2f4ff, 0x727c4d, 2.3);
  const sun = new THREE.DirectionalLight(0xfff0d5, 2.7);
  const lighting = new FestiveLighting(scene, hemi, sun);
  const p = new THREE.Vector3();

  for (let i = 0; i < 40; i++) lighting.update(0.05, p, 1);
  assert.ok(hemi.intensity < 0.3, 'indoor dark theme dims hemisphere fill');
  assert.ok(sun.intensity < 0.2, 'indoor dark theme blocks bright outdoor sun');
  assert.ok(scene.background.r < 0.05 && scene.background.b < 0.1, 'indoor background becomes dark club tone');

  for (let i = 0; i < 40; i++) lighting.update(0.05, p, 0);
  assert.ok(hemi.intensity > 2.2, 'exiting the door restores daytime hemisphere light');
  assert.ok(sun.intensity > 2.6, 'exiting the door restores daytime sun');
});

test('createDjMixBuffer synthesizes a punchy, bounded stereo DJ mix across multiple sections', () => {
  const fakeContext = {
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({length: channels}, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData: ch => data[ch],
      };
    },
  };
  const buffer = createDjMixBuffer(fakeContext);
  assert.equal(buffer.numberOfChannels, 2);
  assert.ok(buffer.length > buffer.sampleRate * 20, 'mix spans 3 full DJ sections (>20s)');

  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  let peak = 0;
  let energy = 0;
  let stereoDiff = 0;
  for (let i = 0; i < left.length; i++) {
    const l = left[i], r = right[i];
    assert.ok(Number.isFinite(l) && Number.isFinite(r), 'audio samples must be finite');
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
    energy += l * l + r * r;
    stereoDiff += Math.abs(l - r);
  }
  assert.ok(peak > 0.45 && peak <= 0.9, `DJ mix peak must be loud and unclipped (got ${peak})`);
  assert.ok(energy / left.length > 0.01, 'DJ mix has sustained musical energy');
  assert.ok(stereoDiff / left.length > 0.001, 'DJ mix has stereo width');
});

test('DJ party loads and decodes the supplied song asset',async()=>{
  const encoded=new Uint8Array([0x49,0x44,0x33]).buffer;
  let requested=null,decoded=null;
  const context={async decodeAudioData(data){decoded=data;return {duration:186};}};
  const buffer=await loadDjTrack(context,async url=>{
    requested=url;
    return {ok:true,arrayBuffer:async()=>encoded};
  });
  assert.equal(requested.href,DJ_TRACK_URL.href);
  assert.match(DJ_TRACK_URL.pathname,/\/Assets\/songs\/Mahmut%20Orhan%20-%20Game%20Of\.mp3$/);
  assert.equal(decoded,encoded);
  assert.equal(buffer.duration,186);
});

test('DJ track loading reports failed asset requests',async()=>{
  await assert.rejects(
    loadDjTrack({decodeAudioData(){throw new Error('must not decode');}},async()=>({ok:false,status:404})),
    /DJ track request failed \(404\)/,
  );
});
