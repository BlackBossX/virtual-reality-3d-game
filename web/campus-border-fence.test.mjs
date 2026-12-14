import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createCampusBorderFence} from './campus-border-fence.mjs';
import {isWalkableGround} from './movement.mjs';

async function loadCampusWithMaterialSides() {
  const raw = await readFile(new URL('../kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.glb', import.meta.url));
  const length = raw.readUInt32LE(12), json = JSON.parse(raw.subarray(20, 20 + length));
  delete json.images; delete json.textures;
  for (const material of json.materials || []) {
    if (material.pbrMetallicRoughness) {
      delete material.pbrMetallicRoughness.baseColorTexture;
      delete material.pbrMetallicRoughness.metallicRoughnessTexture;
    }
    delete material.normalTexture; delete material.occlusionTexture; delete material.emissiveTexture;
  }
  const text = Buffer.from(JSON.stringify(json)), padded = Buffer.alloc(Math.ceil(text.length / 4) * 4, 32); text.copy(padded);
  const bin = raw.subarray(20 + length), glb = Buffer.alloc(20 + padded.length + bin.length);
  raw.copy(glb, 0, 0, 12); glb.writeUInt32LE(glb.length, 8); glb.writeUInt32LE(padded.length, 12);
  glb.writeUInt32LE(0x4e4f534a, 16); padded.copy(glb, 20); bin.copy(glb, 20 + padded.length);
  return new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
}

test('white border fence outlines all four campus edges in one batched mesh with entrance road openings and solid collision', async () => {
  const campus = await loadCampusWithMaterialSides();
  campus.scene.updateMatrixWorld(true);
  const grounds = [];
  campus.scene.traverse(object => {
    if (object.isMesh && !object.userData.mobile_detail && isWalkableGround(object)) grounds.push(object);
  });
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const groundAt = point => {
    ray.set(new THREE.Vector3(point.x, point.y + 1.2, point.z), down);
    ray.far = 50;
    return ray.intersectObjects(grounds, false)[0]?.point.y ?? null;
  };

  const fenceGroup = createCampusBorderFence(campus.scene, groundAt);
  fenceGroup.updateWorldMatrix(true, true);

  const fenceMeshes = [];
  fenceGroup.traverse(object => {
    if (object.isMesh) fenceMeshes.push(object);
  });
  assert.equal(fenceMeshes.length, 2, 'picket border fence should batch into frame + picket panel draw calls');
  for (const mesh of fenceMeshes) {
    assert.equal(isWalkableGround(mesh), false, 'fence must not be classified as walkable ground');
  }

  const triangles = fenceMeshes.reduce((sum, mesh) => sum + (mesh.geometry.index
    ? mesh.geometry.index.count / 3
    : mesh.geometry.attributes.position.count / 3), 0);
  assert.ok(triangles > 500 && triangles <= 8000, `expected compact picket fence geometry, got ${triangles} triangles`);

  const {xMin, xMax, zMin, zMax} = fenceGroup.userData.bounds;
  const openings = fenceGroup.userData.openings;
  assert.ok(openings.some(o => o.edge === 'east' && o.start <= -48 && o.end >= -24), 'east entrance road should remain open');
  assert.ok(openings.some(o => o.edge === 'north' && o.start <= 68 && o.end >= 75), 'north entrance road should remain open');

  const collider = fenceGroup.userData.collider;
  assert.ok(collider?.isMesh, 'border fence should expose a dedicated low-poly collider mesh');
  const colliderTriangles = collider.geometry.index
    ? collider.geometry.index.count / 3
    : collider.geometry.attributes.position.count / 3;
  assert.ok(colliderTriangles <= 32, `expected lightweight collider for mobile raycasts, got ${colliderTriangles} triangles`);

  // Verify player chest-height (y = floor + 0.85) collision blocks walking out across all four fenced edges using only the lightweight collider.
  const floorY = -0.02;
  const blockedProbes = [
    {name: 'west', origin: new THREE.Vector3(xMin + 1.0, floorY + 0.85, 20), dir: new THREE.Vector3(-1, 0, 0)},
    {name: 'east', origin: new THREE.Vector3(xMax - 1.0, floorY + 0.85, 40), dir: new THREE.Vector3(1, 0, 0)},
    {name: 'north', origin: new THREE.Vector3(-20, floorY + 0.85, zMin + 1.0), dir: new THREE.Vector3(0, 0, -1)},
    {name: 'south', origin: new THREE.Vector3(-20, floorY + 0.85, zMax - 1.0), dir: new THREE.Vector3(0, 0, 1)},
  ];
  for (const probe of blockedProbes) {
    ray.set(probe.origin, probe.dir);
    ray.far = 2.0;
    assert.ok(ray.intersectObject(collider, false).length > 0, `expected ${probe.name} border fence to block player`);
  }

  // Verify entrance road opening on the east border is unobstructed.
  ray.set(new THREE.Vector3(xMax - 1.0, floorY + 0.85, -36), new THREE.Vector3(1, 0, 0));
  ray.far = 2.0;
  assert.equal(ray.intersectObject(collider, false).length, 0, 'east entrance road opening must stay clear');

  for (const mesh of fenceMeshes) {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});
