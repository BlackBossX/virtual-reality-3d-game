import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DataTexture, DoubleSide, Group, Raycaster, Scene, Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {
  CampusBicycles,
  BICYCLE_SPAWN_SPOTS,
  pickBicycleSpots,
  isBicycleBlockedByBuildings,
  WHEEL_RADIUS,
} from './campus-bicycles.mjs';
import {IndoorDjParty, DOOR_ORIGIN as DJ_DOOR_ORIGIN, DOOR_YAW as DJ_DOOR_YAW} from './dj-party.js';
import {CampusTheatre, AUDITORIUM_DOOR_ORIGIN, AUDITORIUM_DOOR_YAW} from './campus-theatre.mjs';
import {CampusCarrom, CANTEEN_DOOR_ORIGIN} from './campus-carrom.mjs';

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

async function loadUntexturedCampus() {
  const raw = await readFile(new URL('../kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.glb', import.meta.url));
  const length = raw.readUInt32LE(12);
  const json = JSON.parse(raw.subarray(20, 20 + length));
  delete json.images;
  delete json.textures;
  delete json.materials;
  for (const mesh of json.meshes) for (const primitive of mesh.primitives) delete primitive.material;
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

test('pickBicycleSpots keeps Palm Avenue starter bike and randomizes remaining campus spots', () => {
  const a = pickBicycleSpots(6, seeded(101));
  const b = pickBicycleSpots(6, seeded(909));
  assert.equal(a.length, 6);
  assert.equal(b.length, 6);
  assert.deepEqual(a[0], BICYCLE_SPAWN_SPOTS[0]);
  assert.deepEqual(b[0], BICYCLE_SPAWN_SPOTS[0]);
  assert.equal(new Set(a.map(s => `${s.x},${s.z}`)).size, 6);
  assert.notDeepEqual(a.map(s => s.area), b.map(s => s.area), 'different random seeds pick different locations');
});

test('CampusBicycles mounts, spins wheels, steers, dismounts cleanly and stays mobile-sized', () => {
  const parent = new Group();
  const bicycles = new CampusBicycles();
  const bikes = bicycles.place(parent, () => -0.02, {count: 6, random: seeded(42)});
  assert.equal(bikes.length, 6);

  // Measure triangle budget across all 6 bicycles
  let triangles = 0;
  bicycles.root.traverse(obj => {
    if (!obj.isMesh) return;
    triangles += obj.geometry.index ? obj.geometry.index.count / 3 : obj.geometry.attributes.position.count / 3;
  });
  assert.ok(triangles < 5000, `expected lightweight mobile bicycle geometry, got ${triangles} triangles`);

  const starter = bikes[0];
  const nearStarter = starter.group.position.clone().add(new Vector3(1.2, 0, 0));
  const found = bicycles.findNearest(nearStarter);
  assert.equal(found, starter);

  assert.equal(bicycles.mount(found), true);
  assert.equal(found.kickstand.visible, false);

  const ridePos = new Vector3(34, 0.05, 4);
  bicycles.updateMounted(ridePos, 1.2, 2.0, 1, 0.1);
  assert.deepEqual(found.group.position.toArray(), ridePos.toArray());
  assert.ok(Math.abs(found.rearWheel.rotation.x - 2.0 / WHEEL_RADIUS) < 1e-6);
  assert.ok(Math.abs(found.frontWheel.rotation.x - 2.0 / WHEEL_RADIUS) < 1e-6);
  assert.ok(found.steerPivot.rotation.y > 0, 'front fork steers into turn');

  const parked = bicycles.dismount(() => 0.04);
  assert.equal(parked, starter);
  assert.equal(bicycles.activeBike, null);
  assert.equal(starter.kickstand.visible, true);
  assert.equal(starter.group.position.y, 0.04);
  assert.equal(starter.steerPivot.rotation.y, 0);

  bicycles.clear();
  assert.equal(bicycles.bikes.length, 0);
});

test('all bicycle spawn candidates sit on flat off-asphalt lawn in the campus GLB', async () => {
  const campus = await loadUntexturedCampus();
  campus.scene.updateMatrixWorld(true);
  const grounds = [];
  campus.scene.traverse(obj => {
    if (!obj.isMesh || !/ground|paths|promenade|stairs|side_banks|music[ _]stage/i.test(obj.name)) return;
    grounds.push(obj);
    for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      if (mat) mat.side = DoubleSide;
    }
  });
  const ray = new Raycaster();
  ray.far = 30;
  for (const spot of BICYCLE_SPAWN_SPOTS) {
    ray.set(new Vector3(spot.x, 8, spot.z), new Vector3(0, -1, 0));
    const hit = ray.intersectObjects(grounds, false)[0];
    assert.equal(hit?.object.name, 'Campus_ground_with_field_cutout', `expected lawn at ${spot.area} (${spot.x}, ${spot.z})`);
  }
});

test('bicycles cannot ride inside Dharmaloka Hall, Faculty Auditorium, or Base Canteen', async () => {
  const campus = await loadUntexturedCampus();
  const scene = new Scene();
  scene.add(campus.scene);
  campus.scene.updateMatrixWorld(true);
  const meshes = [], grounds = [];
  campus.scene.traverse(obj => {
    if (!obj.isMesh) return;
    meshes.push(obj);
    if (/ground|paths|promenade|stairs|side_banks/i.test(obj.name)) grounds.push(obj);
  });

  const djParty = new IndoorDjParty();
  djParty.place(scene, campus.scene, null);
  const theatre = new CampusTheatre({screenTexture: new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)});
  theatre.place(scene, campus.scene, meshes, grounds);
  const carrom = new CampusCarrom();
  carrom.place(scene, campus.scene, meshes, grounds);

  const checks = [
    p => djParty.containsPoint(p),
    p => theatre.containsPoint(p),
    p => carrom.isInRoom(p),
  ];

  // Riding on open campus road is allowed
  assert.equal(isBicycleBlockedByBuildings(new Vector3(25, 0.06, 0), new Vector3(0, 0, 1), checks), false);

  // Attempting to ride through Dharmaloka Hall doorway is blocked before entering
  const djInward = new Vector3(-Math.sin(DJ_DOOR_YAW), 0, -Math.cos(DJ_DOOR_YAW));
  const djThreshold = DJ_DOOR_ORIGIN.clone().addScaledVector(djInward, -0.4);
  assert.equal(isBicycleBlockedByBuildings(djThreshold, djInward, checks), true);

  // Attempting to ride through Faculty Auditorium doorway is blocked before entering
  const audInward = new Vector3(-Math.sin(AUDITORIUM_DOOR_YAW), 0, -Math.cos(AUDITORIUM_DOOR_YAW));
  const audThreshold = AUDITORIUM_DOOR_ORIGIN.clone().addScaledVector(audInward, -0.4);
  assert.equal(isBicycleBlockedByBuildings(audThreshold, audInward, checks), true);

  // Attempting to ride through Base Canteen doorway is blocked before entering
  const canteenThreshold = CANTEEN_DOOR_ORIGIN.clone().add(new Vector3(0.3, 0, 0));
  assert.equal(isBicycleBlockedByBuildings(canteenThreshold, new Vector3(-1, 0, 0), checks), true);
});
