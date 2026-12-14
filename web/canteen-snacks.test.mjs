import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CampusCarrom} from './campus-carrom.mjs';
import {CanteenSnacks, SNACK_BOOST_DURATION, SNACK_ITEMS} from './canteen-snacks.mjs';
import {isWalkableGround} from './movement.mjs';

async function loadUntexturedCampus() {
  const raw = await readFile(new URL('../kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.glb', import.meta.url));
  const length = raw.readUInt32LE(12), json = JSON.parse(raw.subarray(20, 20 + length));
  delete json.images; delete json.textures; delete json.materials;
  for (const mesh of json.meshes) for (const primitive of mesh.primitives) delete primitive.material;
  const text = Buffer.from(JSON.stringify(json)), padded = Buffer.alloc(Math.ceil(text.length / 4) * 4, 32); text.copy(padded);
  const bin = raw.subarray(20 + length), glb = Buffer.alloc(20 + padded.length + bin.length);
  raw.copy(glb, 0, 0, 12); glb.writeUInt32LE(glb.length, 8); glb.writeUInt32LE(padded.length, 12);
  glb.writeUInt32LE(0x4e4f534a, 16); padded.copy(glb, 20); bin.copy(glb, 20 + padded.length);
  return new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
}

test('base canteen snack corner places menu board, detects corner proximity, and applies eat/water/juice effects', async () => {
  const campus = await loadUntexturedCampus();
  const scene = new THREE.Scene();
  scene.add(campus.scene);
  campus.scene.updateMatrixWorld(true);
  const meshes = [], grounds = [];
  campus.scene.traverse(object => {
    if (!object.isMesh || object.userData.mobile_detail) return;
    meshes.push(object);
    if (isWalkableGround(object)) grounds.push(object);
  });

  const carrom = new CampusCarrom();
  carrom.place(scene, campus.scene, meshes, grounds);
  const avatar = new THREE.Group();
  const snacks = new CanteenSnacks();
  snacks.place(carrom.root, meshes, avatar);

  assert.ok(snacks.root.getObjectByName('Canteen snack menu board'), 'snack menu board must exist inside base canteen');
  assert.equal(snacks.collisionMeshes.length, 2, 'snack counter should use two lightweight box colliders');
  const visibleStaticMeshes = [];
  snacks.root.traverse(object => {
    if (object.isMesh && object.material.visible !== false) visibleStaticMeshes.push(object);
  });
  assert.ok(visibleStaticMeshes.length <= 3, `expected batched static snack corner (<= 3 draw calls), got ${visibleStaticMeshes.length}`);
  assert.ok(snacks.sparkMesh?.isInstancedMesh, 'energise sparks should use a single InstancedMesh draw call');

  // Outside the base canteen: interior snack corner is culled (0 draw calls)
  snacks.update(new THREE.Vector3(25, 0, 0), 0.016, false, false);
  assert.equal(snacks.root.visible, false, 'snack corner should cull when player is outside the base canteen');

  // Outside the corner (at the carrom table center): prompt hidden, cannot consume
  const atTable = carrom.root.localToWorld(new THREE.Vector3(0, 0, -5.2));
  snacks.update(atTable, 0.016);
  assert.equal(snacks.getPromptState().visible, false);
  assert.equal(snacks.consume('snack'), null);

  // Inside the back-right snack corner: prompt visible
  const inCorner = carrom.root.localToWorld(new THREE.Vector3(4.5, 0, -8.5));
  carrom.update(inCorner, 0.016, 'p1', () => {});
  snacks.update(inCorner, 0.016);
  assert.equal(carrom.inside, true, 'snack corner must be inside the base canteen');
  assert.equal(snacks.getPromptState().visible, true);

  for (const id of ['snack', 'water', 'juice']) {
    // Reset boost state before testing each item's post-eat activation
    snacks.boostRemaining = 0;
    snacks.speedMultiplier = 1;
    snacks.auraGroup.visible = false;

    const consumed = snacks.consume(id);
    assert.equal(consumed, SNACK_ITEMS[id]);
    assert.equal(snacks.effectGroup.visible, true);
    assert.equal(snacks.heldMeshes[id].visible, true);
    // Speed power must NOT start until eating finishes
    assert.equal(snacks.speedMultiplier, 1, 'speed power must wait until eating finishes');
    assert.equal(snacks.auraGroup.visible, false, 'energise aura activates after eating finishes');

    const mid = snacks.update(inCorner, 0.5);
    assert.equal(mid.activatedBoost, null);
    assert.ok(snacks.heldMeshes[id].position.y >= 2.2, 'overhead food effect should float high above the player');
    assert.equal(snacks.getPromptState().activeItem, id);

    // Finish eating -> 1-minute speed power and tall energise aura activate right after!
    const done = snacks.update(inCorner, SNACK_ITEMS[id].duration);
    assert.equal(done.activatedBoost, SNACK_ITEMS[id]);
    assert.equal(snacks.effectGroup.visible, false);
    assert.equal(snacks.auraGroup.visible, true);
    assert.equal(snacks.speedMultiplier, SNACK_ITEMS[id].speedMultiplier);
    assert.equal(snacks.getBoostState().active, true);
    assert.ok(snacks.getBoostState().remainingSeconds >= SNACK_BOOST_DURATION - 1);
  }

  // Eating a burger grants a full 30-second 200% speed power that stays active even after leaving the corner
  snacks.boostRemaining = 0;
  snacks.speedMultiplier = 1;
  snacks.auraGroup.visible = false;
  snacks.consume('snack');
  snacks.update(inCorner, SNACK_ITEMS.snack.duration);
  snacks.update(atTable, 15);
  assert.equal(snacks.effectGroup.visible, false, 'held eating prop hides after eating finishes');
  assert.equal(snacks.auraGroup.visible, true, 'energise aura stays active for the full 30-second speed power');
  assert.equal(snacks.speedMultiplier, 2.0);
  assert.equal(snacks.getBoostState().remainingSeconds, 15);

  // Speed power and energise aura expire cleanly after 30 seconds total
  snacks.update(atTable, 16);
  assert.equal(snacks.auraGroup.visible, false);
  assert.equal(snacks.activeItem, null);
  assert.equal(snacks.speedMultiplier, 1);
  assert.equal(snacks.getBoostState().active, false);
});
