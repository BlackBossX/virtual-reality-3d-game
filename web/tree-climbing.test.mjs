import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {
  findClimbableTrees,
  TreeClimber,
  TREE_SLOW_DURATION_S,
  TREE_SLOW_MULTIPLIER,
} from './tree-climbing.mjs';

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

test('findClimbableTrees extracts campus trees and palms with valid heights from the GLB', async () => {
  const campus = await loadUntexturedCampus();
  const trees = findClimbableTrees(campus.scene, () => 0);
  assert.ok(trees.length >= 25, `expected many campus trees, found ${trees.length}`);
  for (const tree of trees) {
    assert.ok(Number.isFinite(tree.x) && Number.isFinite(tree.z));
    assert.ok(tree.topY >= tree.baseY + 2.4, 'climbable perch sits well above ground');
    assert.ok(tree.radius >= 0.3 && tree.radius <= 0.7);
  }
});

test('TreeClimber climbs up only, requires jumping to get down, and slows walking for 10 seconds on landing', () => {
  const climber = new TreeClimber();
  const tree = {id: 0, x: 10, z: 5, baseY: 0, topY: 5.5, radius: 0.4};
  climber.setTrees([tree]);

  const player = new Vector3(11.4, 0, 5);
  assert.equal(climber.findNearest(player), tree);
  assert.equal(climber.startClimb(tree, player), true);
  assert.equal(climber.activeTree, tree);

  // Climb upward with forward input
  const startY = player.y;
  for (let i = 0; i < 40; i++) climber.stepClimb(player, 1, 0.05);
  assert.ok(player.y > startY + 2.5, 'player climbs up the tree');

  // Backward input does NOT allow climbing back down
  const highY = player.y;
  for (let i = 0; i < 20; i++) {
    const moved = climber.stepClimb(player, -1, 0.05);
    assert.equal(moved, false);
  }
  assert.equal(player.y, highY, 'cannot climb down the tree');
  assert.equal(climber.activeTree, tree, 'remains on tree until jumping');

  // Jumping off detaches from the tree with outward horizontal velocity
  assert.equal(climber.jumpOff(0), tree);
  assert.equal(climber.activeTree, null);
  assert.equal(climber.jumpedFromTree, true);
  assert.ok(climber.jumpVelocityXZ.length() > 2.5);

  // Landing triggers the 10-second walking speed slow-down
  assert.equal(climber.onLanded(), true);
  assert.equal(climber.slowRemaining, TREE_SLOW_DURATION_S);
  assert.equal(climber.getSpeedMultiplier(), TREE_SLOW_MULTIPLIER);

  climber.updateSlow(9.5);
  assert.ok(climber.slowRemaining > 0);
  assert.equal(climber.getSpeedMultiplier(), TREE_SLOW_MULTIPLIER);

  climber.updateSlow(1.0);
  assert.equal(climber.slowRemaining, 0);
  assert.equal(climber.getSpeedMultiplier(), 1);
});
