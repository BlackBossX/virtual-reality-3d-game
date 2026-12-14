import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {
  CampusA7Lab,
  A7_DOOR_ORIGIN,
  A7_DOOR_YAW,
  STARTER_ESP32_CODE,
  SOLUTION_ESP32_CODE,
  validateEsp32BlinkCode,
} from './campus-a7-lab.mjs';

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

test('A7 Lab cuts a traversable doorway into Repo_A7 and encloses the electronics lab', async () => {
  const campus = await loadUntexturedCampus();
  const scene = new THREE.Scene();
  scene.add(campus.scene);
  campus.scene.updateMatrixWorld(true);

  const a7 = campus.scene.getObjectByName('Repo_A7');
  assert.ok(a7, 'Repo_A7 must exist in campus GLB');

  const outDir = new THREE.Vector3(Math.sin(A7_DOOR_YAW), 0, Math.cos(A7_DOOR_YAW)).normalize();
  const inDir = outDir.clone().negate();
  const outsideStart = A7_DOOR_ORIGIN.clone().addScaledVector(outDir, 2.0);
  outsideStart.y = 0.93;

  const ray = new THREE.Raycaster();
  ray.set(outsideStart, inDir);
  ray.far = 4.5;
  assert.ok(ray.intersectObject(a7, true).length > 0, 'original A7 wall blocks doorway before cutout');

  const lab = new CampusA7Lab();
  lab.place(scene, campus.scene);

  const a7Meshes = [];
  campus.scene.traverse(obj => {
    if (obj.isMesh && (/A7/i.test(obj.name) || /A7/i.test(obj.parent?.name || '')) && !obj.userData.mobile_detail) {
      a7Meshes.push(obj);
    }
  });
  const colliders = [...a7Meshes, ...lab.colliders];

  for (const y of [0.93, 2.18]) {
    ray.set(new THREE.Vector3(outsideStart.x, y, outsideStart.z), inDir);
    ray.far = 4.5;
    assert.equal(ray.intersectObjects(colliders, false).length, 0, `A7 doorway must be clear at y=${y}m`);
  }

  const nearBenchWorld = lab.group.localToWorld(new THREE.Vector3(0, 0.08, -4.0));
  assert.equal(lab.containsPoint(nearBenchWorld), true);
  assert.equal(lab.containsPoint(outsideStart), false);
  lab.update(0.016, nearBenchWorld);
  assert.equal(lab.isInside, true);
  assert.equal(lab.nearBench, true);
});

test('ESP32 code validator catches starter bugs and blinks the 3D LED once fixed', () => {
  const starterRes = validateEsp32BlinkCode(STARTER_ESP32_CODE);
  assert.equal(starterRes.ok, false);
  assert.match(starterRes.error, /OUTPUT/);

  const onlyOutput = STARTER_ESP32_CODE.replace('INPUT', 'OUTPUT');
  const missingHigh = validateEsp32BlinkCode(onlyOutput);
  assert.equal(missingHigh.ok, false);
  assert.match(missingHigh.error, /HIGH/);

  const fixedRes = validateEsp32BlinkCode(SOLUTION_ESP32_CODE.replace('500', '250'));
  assert.equal(fixedRes.ok, true);
  assert.equal(fixedRes.blinkMs, 250);

  const scene = new THREE.Scene();
  const lab = new CampusA7Lab();
  lab.place(scene, null);
  assert.equal(lab.ledOn, false);
  assert.equal(lab.ledLight.intensity, 0);

  const applied = lab.applyCode(SOLUTION_ESP32_CODE);
  assert.equal(applied.ok, true);
  assert.equal(lab.codeFixed, true);
  assert.equal(lab.ledOn, true);
  assert.ok(lab.ledLight.intensity > 0, 'LED light illuminates when HIGH');

  const benchPos = lab.group.localToWorld(new THREE.Vector3(0, 0.08, -4.0));
  lab.update(0.51, benchPos);
  assert.equal(lab.ledOn, false, 'LED toggles OFF after 500ms delay');
  assert.equal(lab.ledLight.intensity, 0);

  lab.update(0.51, benchPos);
  assert.equal(lab.ledOn, true, 'LED toggles ON again after next 500ms delay');
  assert.ok(lab.ledLight.intensity > 0);
});
