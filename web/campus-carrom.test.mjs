import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {
  CampusCarrom,
  CANTEEN_DOOR_ORIGIN,
  CARROM_TABLE_CENTER,
  simulateCarromStep,
} from './campus-carrom.mjs';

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

test('the carrom room cuts a walkable opening in the real canteen facade and leaves adjacent wall intact', async () => {
  const campus = (await loadCampus()).scene;
  campus.updateMatrixWorld(true);
  const meshes = [], grounds = [];
  const scene = new THREE.Scene();
  scene.add(campus);
  campus.traverse(object => {
    if (!object.isMesh) return;
    meshes.push(object);
    if (/ground|paths|promenade|stairs|side_banks/i.test(object.name)) grounds.push(object);
  });
  const game = new CampusCarrom();
  game.place(scene, campus, meshes, grounds);
  assert.ok(game.canteenMeshes.length >= 1);
  assert.ok(game.collisionMeshes.some(mesh => mesh.name === 'Base canteen carrom room side wall'));
  assert.ok(grounds.some(mesh => mesh.name === 'Base canteen carrom room floor'));
  assert.ok(game.tokenMeshes[0].position.z < -4, 'the striker starts on the board, not at the doorway');
  const chairs = game.root.children.filter(mesh => mesh.name === 'Carrom chair seat');
  const backs = game.root.children.filter(mesh => mesh.name === 'Carrom chair back');
  const table = game.root.children.find(mesh => mesh.name === 'Carrom table base');
  assert.equal(chairs.length, 4);
  assert.equal(backs.length, 4);
  for (const seat of chairs) {
    const back = backs.reduce((closest, candidate) =>
      seat.position.distanceTo(candidate.position) < seat.position.distanceTo(closest.position) ? candidate : closest);
    const outward = new THREE.Vector2(seat.position.x - table.position.x, seat.position.z - table.position.z);
    const backOffset = new THREE.Vector2(back.position.x - seat.position.x, back.position.z - seat.position.z);
    assert.ok(outward.dot(backOffset) > 0, 'each chair back sits away from the board behind its seat');
  }

  const ray = new THREE.Raycaster();
  ray.set(new THREE.Vector3(-71.5, 0, 56), new THREE.Vector3(-1, 0, 0));
  ray.far = 4;
  assert.equal(ray.intersectObjects(game.canteenMeshes, false).length, 0, 'door opening is clear through the facade');
  ray.set(new THREE.Vector3(-71.5, 0, 54), new THREE.Vector3(-1, 0, 0));
  assert.ok(ray.intersectObjects(game.canteenMeshes, false).length > 0, 'the neighboring exterior wall remains');
  assert.ok(game.isNear(CARROM_TABLE_CENTER));
  assert.ok(game.isInRoom(CARROM_TABLE_CENTER));
  assert.deepEqual(CANTEEN_DOOR_ORIGIN.toArray(), [-73.52, -1.28, 56]);
});

test('two- and four-player matches assign opposite striker baselines and apply one turn at a time', () => {
  for (const mode of [2, 4]) {
    const game = new CampusCarrom();
    game.createState(mode, 'p0');
    game.state.players = Array.from({length: mode}, (_, index) => `p${index}`);
    game.state.started = true;
    let shot;
    assert.equal(game.shoot('p0', event => { shot = event; }), true);
    assert.equal(shot.k, 'shot');
    assert.ok(game.state.moving);
    assert.equal(game.shoot('p0', () => {}), false);
    for (let frame = 0; frame < 600 && game.state.moving; frame++) {
      simulateCarromStep(game.state, 1 / 60);
    }
    assert.equal(game.state.moving, false, 'coins settle before the next shot');
    let nextShot;
    assert.equal(game.shoot('p1', event => { nextShot = event; }), true);
    assert.equal(nextShot.z < 0, mode === 2, 'two-player opponents use opposite baselines');
    assert.equal(nextShot.x < 0, mode === 4, 'four-player seats advance around the board');
  }
});

test('four-player carrom awards opposite seats to their shared team', () => {
  const game = new CampusCarrom();
  game.createState(4, 'p0');
  game.state.players = ['p0', 'p1', 'p2', 'p3'];
  game.state.started = true;
  game.state.lastShooter = 2;
  game.state.tokens[0].vx = 0.1;
  Object.assign(game.state.tokens[1], {x: 0.93, z: 0.93});
  simulateCarromStep(game.state, 1 / 60);
  assert.equal(game.state.scores[0], 1);
  assert.equal(game.state.scores[2], 0);
});

test('the aim axis follows the shot angle and grows with power', async () => {
  const campus = (await loadCampus()).scene;
  const meshes = [], grounds = [];
  const scene = new THREE.Scene();
  scene.add(campus);
  campus.traverse(object => {
    if (!object.isMesh) return;
    meshes.push(object);
    if (/ground|paths|promenade|stairs|side_banks/i.test(object.name)) grounds.push(object);
  });
  const game = new CampusCarrom();
  game.place(scene, campus, meshes, grounds);
  game.createState(2, 'p0');
  game.state.players.push('p1');
  game.state.started = true;
  game.updateAimLine();
  const positions = game.aimLineGeometry.attributes.position;
  const start = new THREE.Vector3().fromBufferAttribute(positions, 0);
  const normalEnd = new THREE.Vector3().fromBufferAttribute(positions, 1);
  game.adjustPower(0.3);
  game.updateAimLine();
  const poweredEnd = new THREE.Vector3().fromBufferAttribute(positions, 1);
  assert.ok(normalEnd.z < start.z, 'the indicator follows the default striker direction');
  assert.ok(poweredEnd.distanceTo(start) > normalEnd.distanceTo(start), 'more power extends the projected shot');
});

test('board view shows only the board and restores the campus when exited', async () => {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#aabbcc');
  scene.fog = new THREE.Fog('#aabbcc', 10, 100);
  const campus = (await loadCampus()).scene;
  scene.add(campus);
  scene.add(new THREE.AmbientLight(0xffffff));
  const unrelated = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  scene.add(unrelated);
  const meshes = [], grounds = [];
  campus.traverse(object => {
    if (!object.isMesh) return;
    meshes.push(object);
    if (/ground|paths|promenade|stairs|side_banks/i.test(object.name)) grounds.push(object);
  });
  const game = new CampusCarrom();
  game.place(scene, campus, meshes, grounds);
  const board = game.boardSurface;
  assert.equal(board.material.color.getHex(), 0x8f603d, 'the board uses brown to contrast the white coins');
  const whiteCoin = game.tokenMeshes[1];
  assert.equal(whiteCoin.material.color.getHex(), 0xfffdf5);
  assert.equal(whiteCoin.material.depthTest, false);
  assert.ok(Math.abs((whiteCoin.position.y - 0.035 / 2) - 0.84) < 1e-6,
    'white coins sit flush on the board surface');
  const floor = game.root.children.find(object => object.name === 'Base canteen carrom room floor');
  const originalBackground = scene.background;
  game.setBoardView(scene, true);
  assert.equal(scene.visible, true);
  assert.equal(board.visible, true);
  assert.equal(game.tokenMeshes[0].visible, true);
  assert.equal(floor.visible, false);
  assert.equal(unrelated.visible, false);
  assert.equal(scene.children.find(object => object.isAmbientLight).visible, true);
  game.updateBoardCamera(game.viewCamera, 1.8);
  const boardBounds = new THREE.Box3().setFromObject(board);
  for (const x of [boardBounds.min.x, boardBounds.max.x]) {
    for (const z of [boardBounds.min.z, boardBounds.max.z]) {
      const projected = new THREE.Vector3(x, board.position.y, z).project(game.viewCamera);
      assert.ok(Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1, 'full board fits in the focused camera');
    }
  }
  game.setBoardView(scene, false);
  assert.equal(board.visible, true);
  assert.equal(floor.visible, true);
  assert.equal(unrelated.visible, true);
  assert.equal(scene.background, originalBackground);
});

