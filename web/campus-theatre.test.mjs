import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CampusTheatre, AUDITORIUM_DOOR_ORIGIN, AUDITORIUM_DOOR_YAW} from './campus-theatre.mjs';

async function loadCampus() {
  const raw = await readFile(new URL('../kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.glb', import.meta.url));
  const length = raw.readUInt32LE(12);
  const json = JSON.parse(raw.subarray(20, 20 + length));
  delete json.images;
  delete json.textures;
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

function createHarness(scene, campusRoot) {
  const meshes = [], grounds = [];
  campusRoot.traverse(object => {
    if (!object.isMesh) return;
    meshes.push(object);
    if (/ground|paths|promenade|stairs|side_banks|music[ _]stage/i.test(object.name)) grounds.push(object);
  });
  const originalGrounds = [...grounds];
  const theatre = new CampusTheatre({
    screenTexture: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1),
  });
  theatre.place(scene, campusRoot, meshes, grounds);
  return {theatre, meshes, grounds, originalGrounds};
}

test('auditorium cutout preserves the facade UVs and leaves a traversable framed doorway', async () => {
  const campus = await loadCampus();
  const scene = new THREE.Scene();
  scene.add(campus.scene);
  campus.scene.updateMatrixWorld(true);
  const wall = campus.scene.getObjectByName('Repo_auditorium__wall_replacement');
  const projection = [];
  campus.scene.traverse(object => {
    if (object.isMesh && object.name.includes('entry_projection')) projection.push(object);
  });
  assert.ok(wall);
  assert.equal(projection.length, 1);
  const originalUvCount = projection[0].geometry.attributes.uv.count;

  const {theatre, meshes} = createHarness(scene, campus.scene);
  const ray = new THREE.Raycaster();
  const inward = new THREE.Vector3(-Math.sin(AUDITORIUM_DOOR_YAW), 0, -Math.cos(AUDITORIUM_DOOR_YAW));
  for (const y of [0.9, 2.15]) {
    const origin = theatre.group.localToWorld(new THREE.Vector3(0, y, 2.4));
    ray.set(origin, inward);
    ray.far = 4;
    const hits = ray.intersectObjects(theatre.shellMeshes, false);
    assert.equal(hits.length, 0, `cutout is clear at y=${y}; blocked by ${hits.map(hit => `${hit.object.name}@${hit.distance.toFixed(2)}`).join(', ')}`);
  }
  assert.equal(wall.geometry.attributes.uv.count > originalUvCount, true);
  assert.equal(theatre.doorOpen, true, 'the doorway is ready to walk through without a door interaction');
  theatre.update(0, theatre.group.localToWorld(new THREE.Vector3(0, 0.18, 2.4)), true);
  for (const y of [0.9, 2.15]) {
    ray.set(theatre.group.localToWorld(new THREE.Vector3(0, y, 2.4)), inward);
    ray.far = 4;
    const hits = ray.intersectObjects(meshes, false);
    assert.equal(hits.length, 0, `open doorway is clear at y=${y}; blocked by ${hits.map(hit => `${hit.object.name}@${hit.distance.toFixed(2)}`).join(', ')}`);
  }
  assert.equal(theatre.screen.material.map, theatre.screenTexture);
  assert.ok(AUDITORIUM_DOOR_ORIGIN.distanceTo(theatre.group.position) < 1e-6);
  const firstSeat = theatre.seats[0];
  assert.equal(theatre.findAvailableSeat(firstSeat.position), firstSeat);
  const remoteOccupant = {id: 'remote', pose: {...firstSeat.position, animation: 'Sit'}};
  assert.notEqual(theatre.findAvailableSeat(firstSeat.position, [remoteOccupant]), firstSeat);
  assert.equal(theatre.findAvailableSeat(firstSeat.position, [
    remoteOccupant,
    {id: 'local', pose: {...firstSeat.position, animation: 'Sit'}},
  ], 'local'), theatre.seats.find(seat => seat !== firstSeat));
});

test('theatre screen only switches to the MP4 canvas after a decoded frame is available', () => {
  const theatre = new CampusTheatre({
    screenTexture: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1),
    videoUrl: './sample.mp4',
  });
  const fallback = new THREE.DataTexture(new Uint8Array([1, 2, 3, 255]), 1, 1);
  theatre.screen = {material: {map: fallback, needsUpdate: false}};
  theatre.video = {readyState: 1, videoWidth: 1280, videoHeight: 720};
  theatre.videoCanvas = {width: 960, height: 540};
  let drawCalls = 0;
  theatre.videoCanvasContext = {
    fillStyle: '',
    fillRect() {},
    drawImage() { drawCalls++; },
  };
  theatre.videoTexture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);

  assert.equal(theatre.showVideoFrame(), false);
  assert.equal(theatre.screen.material.map, fallback, 'keep the visible fallback until a video frame is decoded');
  theatre.video.readyState = 2;
  assert.equal(theatre.showVideoFrame(), true);
  assert.equal(theatre.screen.material.map, theatre.videoTexture);
  assert.equal(theatre.screen.material.needsUpdate, true);
  assert.equal(drawCalls, 1);
});

test('auditorium video audio is unmuted only inside and stops outside', async () => {
  const theatre = new CampusTheatre({
    screenTexture: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1),
    videoUrl: './sample.mp4',
  });
  let plays = 0, pauses = 0;
  theatre.videoRequested = true;
  theatre.video = {
    muted: true,
    paused: true,
    play() { plays++; this.paused = false; return Promise.resolve(); },
    pause() { pauses++; this.paused = true; },
  };

  theatre.updateVideo(true, true, true);
  await Promise.resolve();
  assert.equal(theatre.video.muted, false, 'the embedded video soundtrack plays inside');
  assert.equal(plays, 1);

  theatre.updateVideo(true, true, false);
  assert.equal(theatre.video.muted, true, 'the sound toggle mutes the video soundtrack');

  theatre.updateVideo(true, false, true);
  assert.equal(theatre.video.muted, true, 'the video is muted outside');
  assert.equal(theatre.video.paused, true, 'the video pauses outside');
  assert.equal(pauses, 1);
});

test('players can walk inside, use the tiers, and restore the exterior shell on exit', async () => {
  const campus = await loadCampus();
  const scene = new THREE.Scene();
  scene.add(campus.scene);
  campus.scene.updateMatrixWorld(true);
  const {theatre, meshes, grounds, originalGrounds} = createHarness(scene, campus.scene);
  const shellBefore = theatre.shellMeshes.map(mesh => mesh.visible);
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const groundAt = point => {
    ray.set(point.clone().add(new THREE.Vector3(0, 1.2, 0)), down);
    ray.far = 50;
    return ray.intersectObjects(grounds, false)[0]?.point.y ?? null;
  };
  const player = theatre.group.localToWorld(new THREE.Vector3(0, 0.06, 0));
  const approach = player.clone();
  const originalGroundAt = point => {
    ray.set(point.clone().add(new THREE.Vector3(0, 1.2, 0)), down);
    ray.far = 50;
    return ray.intersectObjects(originalGrounds, false)[0]?.point.y ?? null;
  };
  player.y = originalGroundAt(player);
  assert.ok(Number.isFinite(player.y), `ground not found at the door threshold ${approach.toArray().map(value => value.toFixed(2)).join(',')}`);
  const inward = new THREE.Vector3(-Math.sin(AUDITORIUM_DOOR_YAW), 0, -Math.cos(AUDITORIUM_DOOR_YAW));
  for (let step = 0; step < 60; step++) {
    const next = player.clone().addScaledVector(inward, 0.18);
    ray.set(player.clone().add(new THREE.Vector3(0, 0.85, 0)), inward);
    ray.far = 0.48;
    assert.equal(ray.intersectObjects(meshes, false).length, 0, `player is not blocked at doorway step ${step}`);
    const floor = groundAt(next);
    assert.ok(floor !== null && Math.abs(floor - player.y) < 0.5, `walkable floor at step ${step}`);
    player.copy(next);
    player.y = floor;
    theatre.update(step * 16, player, true);
  }
  assert.equal(theatre.isInside, true);
  assert.equal(theatre.interior.visible, true);
  const frontWall = theatre.shellMeshes.find(mesh => mesh.name === 'Repo_auditorium__wall_replacement');
  const entryProjection = theatre.shellMeshes.find(mesh => mesh.name.includes('entry_projection'));
  assert.ok(frontWall?.visible && entryProjection?.visible, 'the facade remains visible around the doorway when inside');
  assert.ok(meshes.includes(frontWall) && meshes.includes(entryProjection), 'the doorway facade remains in collision checks');
  assert.ok(theatre.shellMeshes.filter(mesh => mesh !== frontWall && mesh !== entryProjection).every(mesh => !mesh.visible),
    'only room-obstructing shell pieces hide in the local interior view');
  const wallRayDirection = new THREE.Vector3(-Math.sin(AUDITORIUM_DOOR_YAW), 0, -Math.cos(AUDITORIUM_DOOR_YAW));
  ray.set(theatre.group.localToWorld(new THREE.Vector3(3.2, 1.4, 2.4)), wallRayDirection);
  ray.far = 4;
  assert.ok(ray.intersectObject(frontWall, false).length > 0, 'opening the door does not remove the rest of the front wall');
  const fineExterior = theatre.shellMeshes.find(mesh => mesh.name.startsWith('NearDetail__'));
  if (fineExterior) {
    fineExterior.visible = true;
    theatre.update(1000, player, true);
    assert.equal(fineExterior.visible, false, 'distance detail updates cannot reveal the shell through the room');
  }
  assert.ok(Math.abs(groundAt(theatre.group.localToWorld(new THREE.Vector3(3.3, 2, -10.1))) - 0.36) < 0.03);
  assert.ok(Math.abs(groundAt(theatre.group.localToWorld(new THREE.Vector3(3.3, 2, -3.66))) - 1.62) < 0.03);

  const outside = theatre.group.localToWorld(new THREE.Vector3(0, player.y, 0.5));
  theatre.update(1500, outside, true);
  assert.equal(theatre.isInside, false);
  assert.equal(theatre.interior.visible, true, 'the room remains visible through the open door');
  assert.deepEqual(theatre.shellMeshes.map(mesh => mesh.visible), shellBefore);
  assert.ok(theatre.shellMeshes.every(mesh => meshes.includes(mesh)), 'shell collision returns after leaving');

  theatre.update(1600, outside, true);
  assert.equal(theatre.interior.visible, true, 'the walk-through remains open without a manual door interaction');
  assert.ok(AUDITORIUM_DOOR_ORIGIN.distanceTo(theatre.group.position) < 1e-6);
});
