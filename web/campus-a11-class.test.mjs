import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CampusA11Class, A11_DOOR_ORIGIN, A11_DOOR_YAW} from './campus-a11-class.mjs';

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

test('A11 VR classroom cuts a traversable doorway into Repo_A11 and builds tiered student seating', async () => {
  const campus = await loadUntexturedCampus();
  const scene = new THREE.Scene();
  scene.add(campus.scene);
  campus.scene.updateMatrixWorld(true);

  const a11 = campus.scene.getObjectByName('Repo_A11');
  assert.ok(a11, 'Repo_A11 must exist in campus GLB');

  const outDir = new THREE.Vector3(Math.sin(A11_DOOR_YAW), 0, Math.cos(A11_DOOR_YAW)).normalize();
  const inDir = outDir.clone().negate();
  const outsideStart = A11_DOOR_ORIGIN.clone().addScaledVector(outDir, 2.0);
  outsideStart.y = 0.93;

  const ray = new THREE.Raycaster();
  ray.set(outsideStart, inDir);
  ray.far = 4.5;
  assert.ok(ray.intersectObject(a11, true).length > 0, 'original A11 wall blocks doorway before cutout');

  const classroom = new CampusA11Class();
  classroom.place(scene, campus.scene);

  const a11Meshes = [];
  campus.scene.traverse(obj => {
    if (obj.isMesh && (/A11|IT_Hall_matched_to_ICT_centre/i.test(obj.name) || /A11/i.test(obj.parent?.name || '')) && !obj.userData.mobile_detail) {
      a11Meshes.push(obj);
    }
  });
  const colliders = [...a11Meshes, ...classroom.colliders];

  for (const y of [0.93, 2.18]) {
    ray.set(new THREE.Vector3(outsideStart.x, y, outsideStart.z), inDir);
    ray.far = 4.5;
    assert.equal(ray.intersectObjects(colliders, false).length, 0, `A11 doorway must be clear at y=${y}m`);
  }

  assert.equal(classroom.studentSeats.length, 12, '12 student seats across tiered lecture desks');
  assert.equal(classroom.playerSeats.length, 21, '21 open player seats across all 5 tiered rows');
  const firstSeat = classroom.playerSeats[0];
  const found = classroom.findAvailableSeat(firstSeat.position.clone().add(new THREE.Vector3(0.4, 0, 0.3)));
  assert.equal(found, firstSeat, 'player near an open A11 seat can sit');
  const blocked = classroom.findAvailableSeat(firstSeat.position, [{id: 'other', connected: true, pose: {x: firstSeat.position.x, z: firstSeat.position.z}}], 'self');
  assert.notEqual(blocked, firstSeat, 'occupied A11 seat is skipped for another player');
  assert.equal(classroom.findAvailableSeat(outsideStart), null, 'cannot sit from outside A11');
  const insideAisle = classroom.group.localToWorld(new THREE.Vector3(-1, 0.08, -2.0));
  assert.equal(classroom.containsPoint(insideAisle), true);
  assert.equal(classroom.containsPoint(outsideStart), false);
});
