import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CricketMatch, BOWLER_ZONE_Z, BATTER_ZONE_Z} from './cricket-pitch.js';

async function loadUntexturedCampus() {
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

test('cricket match places on lowered campus field, pops up letter B in bowler/batter spots, and plays both roles', async () => {
  const campus = await loadUntexturedCampus();
  const colliders = [];
  const avatar = new THREE.Group();
  const match = new CricketMatch();
  // Prevent async GLB fetch in headless unit test while exercising full match physics & state machine
  match.actorsLoaded = true;

  const placed = match.place(campus.scene, null, colliders, avatar);
  assert.equal(placed, true, 'cricket match must find Main_ground_lowered_2_7m');
  assert.ok(colliders.length >= 1, 'wickets collider registered');
  assert.ok(Math.abs(match.pitch.position.y - (-2.72)) < 0.05, 'pitch sits on lowered playing field');

  // Outside the zones: no popup, no held bat
  const sideline = match.pitch.localToWorld(new THREE.Vector3(12, 0, 0));
  match.update(100, 1 / 60, sideline, true, 0, null, false, false);
  assert.equal(match.getPromptState().visible, false);
  assert.equal(match.playerBatPivot.visible, false);

  // 1. Enter Bowler Location -> Popup shows letter 'B' to throw/bowl ball
  const bowlerSpot = match.pitch.localToWorld(new THREE.Vector3(0.1, 0, BOWLER_ZONE_Z));
  match.update(200, 1 / 60, bowlerSpot, true, 0, null, false, false);
  const bowlPrompt = match.getPromptState();
  assert.equal(bowlPrompt.visible, true);
  assert.equal(bowlPrompt.role, 'bowler');
  assert.equal(bowlPrompt.key, 'B');
  assert.equal(bowlPrompt.ready, true);

  // Press 'B' to throw/bowl a ball down the pitch
  const bowled = match.triggerAction(Math.PI, null);
  assert.equal(bowled, true, 'pressing B in bowler zone throws the ball');
  assert.equal(match.state, 'bowling');

  // Step physics forward until the ball pitches on the turf and completes the delivery
  let sawBounce = false;
  for (let i = 0; i < 180; i++) {
    match.update(250 + i * 16, 1 / 60, bowlerSpot, true, Math.PI, null, false, false);
    if (match.bounced) sawBounce = true;
  }
  assert.equal(sawBounce, true, 'bowled ball pitches and bounces on the cricket strip');
  assert.equal(match.balls, 1, 'delivery increments match ball count');

  // 2. Enter Batter Location -> Popup shows letter 'B' to bat & equips 3D bat on player avatar
  const batterSpot = match.pitch.localToWorld(new THREE.Vector3(0.2, 0, BATTER_ZONE_Z));
  match.update(4000, 1 / 60, batterSpot, true, 0, null, false, false);
  const batPrompt = match.getPromptState();
  assert.equal(batPrompt.visible, true);
  assert.equal(batPrompt.role, 'batter');
  assert.equal(batPrompt.key, 'B');
  assert.equal(match.playerBatPivot.visible, true, 'player holds 3D cricket bat in batter zone');

  // Press 'B' to bat (triggers delivery & buffered swing, or hits incoming ball into the outfield)
  const runsBefore = match.runs;
  const ballsBefore = match.balls;
  const swung = match.triggerAction(0, null);
  assert.equal(swung, true, 'pressing B in batter zone triggers batting turn');

  for (let i = 0; i < 120; i++) {
    match.update(4100 + i * 16, 1 / 60, batterSpot, true, 0, null, false, false);
  }
  assert.equal(match.balls, ballsBefore + 1, 'batted delivery completes and updates scoreboard');
  assert.ok(match.runs > runsBefore, `batting swing scored runs (${match.runs} vs ${runsBefore})`);
  assert.match(match.getScoreText(), /Campus XI \d+\/\d+ \(0\.2 ov\)/);

  // 3. Step away from the pitch -> Popup & player bat hide cleanly
  match.update(7000, 1 / 60, sideline, true, 0, null, false, false);
  assert.equal(match.getPromptState().visible, false);
  assert.equal(match.playerBatPivot.visible, false);
});
