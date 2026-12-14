import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {loadStageMan, createStageGuest} from './stage-crowd.js';

const stageModelUrl = new URL('../characters/m3_demo_day_stage.glb', import.meta.url);
export const DJ_TRACK_URL = new URL('../Assets/songs/Mahmut Orhan - Game Of.mp3', import.meta.url);

export async function loadDjTrack(context, fetchAsset = fetch) {
  const response = await fetchAsset(DJ_TRACK_URL);
  if (!response.ok) throw new Error(`DJ track request failed (${response.status})`);
  return context.decodeAudioData(await response.arrayBuffer());
}

// Bay 7 center on the southeast (road- and pavilion-facing) wall of Dharmaloka Hall,
// matching the marked entrance location while clearing veranda posts and the wall plaque.
export const DOOR_ORIGIN = new THREE.Vector3(-11.77406, 0, 57.40728);
export const DOOR_YAW = 1.7913259662373286;

const BAY_HALF_W = 2.1593;
const DOOR_HALF_W = 1.20;
const DOOR_HEIGHT = 2.73;
const BAY_TOP_Y = 3.28;
const FLOOR_Y = 0.08;
const CEIL_Y = 6.02;

// Interior arena bounds in partyGroup local space (+Z = outward to road, -Z = inward to stage).
const HALL_HALF_X = 16.8;
const HALL_FRONT_Z = -0.22;
const HALL_BACK_Z = -23.35;

const STAGE_SCALE = 0.24;
const STAGE_POS = new THREE.Vector3(0.51, FLOOR_Y + 0.183 * STAGE_SCALE, -19.8);
const DECK_Y = STAGE_POS.y + 1.99 * STAGE_SCALE;
const RISER_Y = STAGE_POS.y + 3.29 * STAGE_SCALE;

const BPM = 128;
const BEAT_SEC = 60 / BPM;

function paintGeometry(geometry, hex) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (geometry !== g) geometry.dispose();
  const c = new THREE.Color(hex);
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

export function exciseTrianglesInLocalBox(mesh, worldToLocalMatrix, predicate) {
  const geom = mesh.geometry;
  const pos = geom?.attributes?.position;
  if (!pos) return 0;
  mesh.updateWorldMatrix(true, false);
  const toLocal = new THREE.Matrix4().multiplyMatrices(worldToLocalMatrix, mesh.matrixWorld);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), mid = new THREE.Vector3();
  let removed = 0;

  if (geom.index) {
    const src = geom.index.array;
    const kept = [];
    for (let i = 0; i < src.length; i += 3) {
      const i0 = src[i], i1 = src[i + 1], i2 = src[i + 2];
      a.fromBufferAttribute(pos, i0).applyMatrix4(toLocal);
      b.fromBufferAttribute(pos, i1).applyMatrix4(toLocal);
      c.fromBufferAttribute(pos, i2).applyMatrix4(toLocal);
      mid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
      if (predicate(mid, a, b, c)) removed++;
      else kept.push(i0, i1, i2);
    }
    if (removed > 0) {
      geom.setIndex(kept);
      geom.computeBoundingBox();
      geom.computeBoundingSphere();
    }
    return removed;
  }

  const keptIndices = [];
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i).applyMatrix4(toLocal);
    b.fromBufferAttribute(pos, i + 1).applyMatrix4(toLocal);
    c.fromBufferAttribute(pos, i + 2).applyMatrix4(toLocal);
    mid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    if (predicate(mid, a, b, c)) removed++;
    else keptIndices.push(i, i + 1, i + 2);
  }
  if (removed > 0) {
    geom.setIndex(keptIndices);
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
  }
  return removed;
}

export function drawLightningScreen(ctx, width, height, timeSec, reducedMotion = false) {
  const beatPos = (timeSec / BEAT_SEC);
  const beatFrac = beatPos - Math.floor(beatPos);
  const pulse = reducedMotion ? 0.35 : Math.pow(Math.max(0, 1 - beatFrac * 1.45), 2);
  const barIndex = Math.floor(beatPos / 4);
  const palette = [
    ['#00f2ff', '#8c3bff', '#ff2a9d'],
    ['#ff3399', '#ffae00', '#00e5ff'],
    ['#7b2fff', '#00ffaa', '#00c3ff'],
  ][barIndex % 3];

  // Deep dark club background with subtle pulsing radial glow.
  const bg = ctx.createRadialGradient(width * 0.5, height * 0.46, 12, width * 0.5, height * 0.5, width * 0.62);
  bg.addColorStop(0, pulse > 0.55 ? '#26104a' : '#15082c');
  bg.addColorStop(0.55, '#090414');
  bg.addColorStop(1, '#030208');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Perspective cyber grid lines.
  ctx.strokeStyle = 'rgba(120, 68, 255, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 1; i < 8; i++) {
    const y = (i / 8) * height;
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  for (let i = -6; i <= 6; i++) {
    ctx.moveTo(width * 0.5 + i * 26, 0);
    ctx.lineTo(width * 0.5 + i * 64, height);
  }
  ctx.stroke();

  // Pulsing geometric diamond rings behind lightning.
  for (let r = 0; r < 3; r++) {
    const scale = 0.22 + ((r * 0.27 + (reducedMotion ? 0.15 : (beatPos * 0.25) % 0.81)));
    const rx = width * 0.36 * scale;
    const ry = height * 0.44 * scale;
    ctx.strokeStyle = palette[r % 3];
    ctx.globalAlpha = Math.max(0.12, (1 - scale) * (0.45 + 0.45 * pulse));
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(width * 0.5, height * 0.45 - ry);
    ctx.lineTo(width * 0.5 + rx, height * 0.45);
    ctx.lineTo(width * 0.5, height * 0.45 + ry);
    ctx.lineTo(width * 0.5 - rx, height * 0.45);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Deterministic pseudo-random helper so lightning bolts crackle cleanly on beat steps.
  const stepSeed = reducedMotion ? 7 : Math.floor(timeSec * 12);
  let seed = (stepSeed * 2654435761) >>> 0;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const drawBolt = (x0, y0, x1, y1, color, thickness, segments = 12, jag = 24) => {
    const pts = [[x0, y0]];
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const env = Math.sin(t * Math.PI);
      const nx = x0 + (x1 - x0) * t + (rand() - 0.5) * jag * env;
      const ny = y0 + (y1 - y0) * t + (rand() - 0.5) * (jag * 0.55) * env;
      pts.push([nx, ny]);
    }
    pts.push([x1, y1]);

    // Outer neon glow
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.38 + 0.35 * pulse;
    ctx.lineWidth = thickness * 3.2;
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();

    // Mid electric core
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = thickness * 1.45;
    ctx.stroke();

    // Hot white center filament
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = Math.max(1.2, thickness * 0.55);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return pts;
  };

  // Main crisscrossing & branching lightning bolts across the wide stage screen.
  const leftStart = width * (0.06 + rand() * 0.08);
  const rightEnd = width * (0.86 + rand() * 0.08);
  const mainPts = drawBolt(leftStart, height * (0.14 + rand() * 0.2), rightEnd, height * (0.18 + rand() * 0.25), palette[0], 3.4, 15, 34);
  const b1 = mainPts[5];
  drawBolt(b1[0], b1[1], b1[0] - 58 + rand() * 40, height * 0.78, palette[2], 2.0, 8, 20);
  const b2 = mainPts[10];
  drawBolt(b2[0], b2[1], b2[0] + 45 + rand() * 45, height * 0.76, palette[1], 2.2, 8, 22);

  // Vertical strike from top center on strong kicks.
  if (pulse > 0.22 || reducedMotion) {
    const topX = width * (0.44 + (reducedMotion ? 0.06 : (rand() - 0.5) * 0.22));
    const strikePts = drawBolt(topX, 4, width * 0.5 + (rand() - 0.5) * 60, height * 0.74, palette[2], 3.0, 11, 28);
    const mid = strikePts[5];
    drawBolt(mid[0], mid[1], mid[0] + (rand() > 0.5 ? 75 : -75), mid[1] + 55, palette[0], 1.8, 6, 16);
  }

  // Symmetrical bottom DJ spectrum equalizer bars.
  const bars = 28;
  const barW = (width * 0.84) / (bars * 2);
  const centerX = width * 0.5;
  for (let i = 0; i < bars; i++) {
    const freqWave = Math.sin(i * 0.52 + timeSec * (reducedMotion ? 0 : 7.5)) * 0.5 + 0.5;
    const bassBoost = i < 6 ? pulse * 0.55 : pulse * 0.22;
    const h = Math.min(height * 0.34, Math.max(6, (0.14 + 0.55 * freqWave + bassBoost) * height * 0.30));
    ctx.fillStyle = i % 3 === 0 ? palette[0] : i % 3 === 1 ? palette[2] : palette[1];
    const dx = i * barW + 2;
    ctx.fillRect(centerX + dx, height - h - 6, Math.max(2, barW - 2.5), h);
    ctx.fillRect(centerX - dx - barW + 2, height - h - 6, Math.max(2, barW - 2.5), h);
  }
}

function drawDanceFloorPattern(ctx, size, timeSec, reducedMotion = false) {
  const beatPos = timeSec / BEAT_SEC;
  const beatIndex = Math.floor(beatPos);
  const pulse = reducedMotion ? 0.3 : Math.pow(Math.max(0, 1 - (beatPos - beatIndex) * 1.4), 2);

  ctx.fillStyle = '#070510';
  ctx.fillRect(0, 0, size, size);

  const cols = 8;
  const cell = size / cols;
  const colors = ['#00e5ff', '#ff1e8e', '#7c2ae8', '#00ffa6', '#ffb300'];
  for (let r = 0; r < cols; r++) {
    for (let c = 0; c < cols; c++) {
      const dist = Math.hypot(c - 3.5, r - 3.5);
      const ring = Math.sin(dist * 1.7 - (reducedMotion ? 0 : beatPos * 1.5));
      const lit = ring > 0.25;
      const color = colors[(c + r + (reducedMotion ? 0 : beatIndex)) % colors.length];
      ctx.fillStyle = lit ? color : '#100a20';
      ctx.globalAlpha = lit ? (0.38 + 0.48 * pulse) : 0.9;
      ctx.fillRect(c * cell + 3, r * cell + 3, cell - 6, cell - 6);
    }
  }
  ctx.globalAlpha = 1;
}

function makeDoorSignTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#090515';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.strokeStyle = '#ff2a9d';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, 480, 96);

  // Small lightning icons flanking label
  ctx.fillStyle = '#ffdf4d';
  for (const ox of [44, 452]) {
    ctx.beginPath();
    ctx.moveTo(ox + 10, 26);
    ctx.lineTo(ox - 8, 66);
    ctx.lineTo(ox + 4, 66);
    ctx.lineTo(ox - 6, 102);
    ctx.lineTo(ox + 18, 56);
    ctx.lineTo(ox + 5, 56);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DJ PARTY', 256, 54);
  ctx.fillStyle = '#00f0ff';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('ENTER CLUB • LIVE STAGE', 256, 94);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCocktailSignTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#100818';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#ff2a9d';
  ctx.lineWidth = 7;
  ctx.strokeRect(10, 10, 492, 140);
  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 472, 120);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('COCKTAILS', 256, 68);
  ctx.fillStyle = '#ffb3d9';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('MENU · PRICES · ORDER HERE', 256, 112);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Right-side club bar in partyGroup local space (clear of the doorway lane and dance-floor centre).
// Layout is a U-shaped bay: front counter, bartender work gap (~1.2 m), then back bottle shelf.
export const COCKTAIL_BAR = {
  z: -6.4,
  length: 4.0,
  height: 1.12,
  counterX: 6.5,
  counterDepth: 0.72,
  shelfX: 8.55,
  shelfDepth: 0.3,
  tenderX: 7.52,
  tenderZ: -6.4,
  standX: 5.4,
  nearRadius: 2.35,
};

export const COCKTAIL_DIZZY_MS = 30000;

export const COCKTAIL_MENU = [
  {id: 'neon-fizz', name: 'Neon Fizz', price: 450, blurb: 'Citrus glow with club ice', color: 0x00f0ff},
  {id: 'pink-pulse', name: 'Pink Pulse', price: 520, blurb: 'Strawberry sparkle, soft foam', color: 0xff2a9d},
  {id: 'cyber-sour', name: 'Cyber Sour', price: 480, blurb: 'Lime, violet bitters, salt rim', color: 0x8b3dff},
  {id: 'stage-light', name: 'Stage Light', price: 600, blurb: 'House special — bright and strong', color: 0xffb300},
];

export const COCKTAIL_SERVE_POUR_MS = 1400;
export const COCKTAIL_SERVE_GIVE_MS = 1000;
export const COCKTAIL_SERVE_TOTAL_MS = COCKTAIL_SERVE_POUR_MS + COCKTAIL_SERVE_GIVE_MS;

export function cocktailById(id) {
  return COCKTAIL_MENU.find(drink => drink.id === id) || null;
}

export function cocktailDizzyStrength(now, dizzyUntil, reducedMotion = false) {
  if (!(dizzyUntil > now) || reducedMotion) return 0;
  const remaining = (dizzyUntil - now) / COCKTAIL_DIZZY_MS;
  return Math.min(1, Math.max(0, remaining * 1.15));
}

export function cocktailServePhase(elapsedMs) {
  if (elapsedMs < 0) return null;
  if (elapsedMs < COCKTAIL_SERVE_POUR_MS) return 'pour';
  if (elapsedMs < COCKTAIL_SERVE_TOTAL_MS) return 'give';
  return 'done';
}

// Synthesize a 3-section 128 BPM stereo EDM / Electro House DJ set buffer (zero network download).
export function createDjMixBuffer(context) {
  const rate = 24000;
  const beatsPerSection = 16;
  const sections = 3;
  const totalBeats = beatsPerSection * sections; // 48 beats = 22.5s seamless loop
  const totalSamples = Math.round(totalBeats * BEAT_SEC * rate);
  const buffer = context.createBuffer(2, totalSamples, rate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  const midiHz = note => 440 * Math.pow(2, (note - 69) / 12);

  // deterministic noise table for crisp claps & hi-hats
  const noise = new Float32Array(8192);
  let nSeed = 918273;
  for (let i = 0; i < noise.length; i++) {
    nSeed = (Math.imul(nSeed, 1664525) + 1013904223) >>> 0;
    noise[i] = (nSeed / 2147483648) - 1;
  }

  // 1) Four-on-the-floor club kick, claps on 2 & 4, off-beat hats, snare build at end of each 16-beat phrase
  for (let beat = 0; beat < totalBeats; beat++) {
    const beatStart = Math.round(beat * BEAT_SEC * rate);
    const inBar = beat % 16;
    const kickLen = Math.min(Math.round(0.32 * rate), totalSamples - beatStart);
    for (let i = 0; i < kickLen; i++) {
      const t = i / rate;
      const freq = 46 + 118 * Math.exp(-t * 36);
      const env = Math.exp(-t * 8.5) * Math.min(1, t * 400);
      const click = 0.16 * noise[i & 8191] * Math.exp(-t * 140);
      const sample = 0.52 * (Math.sin(2 * Math.PI * freq * t) * env + click);
      left[beatStart + i] += sample;
      right[beatStart + i] += sample;
    }

    // Clap/snare on backbeats (beats 1, 3, 5...) + fast fill on beat 15
    const claps = inBar === 15 ? [0, 0.25, 0.5, 0.75] : (beat % 2 === 1 ? [0] : []);
    for (const sub of claps) {
      const cStart = beatStart + Math.round(sub * BEAT_SEC * rate);
      const cLen = Math.min(Math.round(0.18 * rate), totalSamples - cStart);
      for (let i = 0; i < cLen; i++) {
        const t = i / rate;
        const burst = (t < 0.022 ? Math.sin(t * 950) * 0.4 + 0.6 : 1) * Math.exp(-t * 24);
        const s = 0.22 * (noise[(i * 3) & 8191] * burst + 0.25 * Math.sin(2 * Math.PI * 195 * t) * Math.exp(-t * 38));
        left[cStart + i] += s * 1.05;
        right[cStart + i] += s * 0.95;
      }
    }

    // Offbeat open hi-hat + 16th closed hats
    for (let s16 = 0; s16 < 4; s16++) {
      const hStart = beatStart + Math.round(s16 * 0.25 * BEAT_SEC * rate);
      const open = s16 === 2;
      const hLen = Math.min(Math.round((open ? 0.13 : 0.045) * rate), totalSamples - hStart);
      const decay = open ? 28 : 85;
      const amp = open ? 0.13 : 0.055;
      for (let i = 0; i < hLen; i++) {
        const t = i / rate;
        // High-frequency metallic difference
        const n = noise[(i + 17) & 8191] - noise[(i + 16) & 8191];
        const v = amp * n * Math.exp(-t * decay);
        left[hStart + i] += v * (s16 % 2 ? 0.85 : 1.1);
        right[hStart + i] += v * (s16 % 2 ? 1.1 : 0.85);
      }
    }
  }

  // 2) Basslines & Lead hooks across the 3 DJ tracks/sections:
  // Section 0: Electro Lightning Drop (Am)
  // Section 1: Progressive Festival Anthem (F - G - Em - Am)
  // Section 2: Cyber Acid Bounce (Am / C / D / E)
  const bassPatterns = [
    [45, 45, 57, 45, 48, 48, 55, 43, 45, 45, 57, 45, 41, 41, 43, 43],
    [41, 41, 53, 41, 43, 43, 55, 43, 40, 40, 52, 40, 45, 45, 57, 45],
    [45, 57, 45, 55, 48, 60, 48, 55, 50, 62, 50, 57, 52, 64, 55, 52],
  ];
  const leadHooks = [
    // 16th-note grid per 4-beat bar (16 steps repeated 4x per section)
    [69, 0, 72, 0, 76, 72, 79, 0, 76, 0, 74, 72, 69, 0, 67, 69],
    [77, 0, 76, 72, 79, 0, 76, 74, 76, 0, 72, 71, 69, 72, 76, 79],
    [81, 0, 79, 76, 72, 76, 79, 0, 74, 76, 79, 81, 83, 0, 79, 76],
  ];
  const chords = [
    [[57, 60, 64], [57, 60, 64], [53, 57, 60], [55, 59, 62]],
    [[53, 57, 60], [55, 59, 62], [52, 55, 59], [57, 60, 64]],
    [[57, 60, 64], [60, 64, 67], [62, 65, 69], [64, 68, 71]],
  ];

  const stepSec = BEAT_SEC * 0.5; // 8th notes for bass
  const sixteenthSec = BEAT_SEC * 0.25;

  for (let sec = 0; sec < sections; sec++) {
    const secBeatOffset = sec * beatsPerSection;

    // Sidechained club bass (8th notes)
    for (let step = 0; step < beatsPerSection * 2; step++) {
      const note = bassPatterns[sec][step % 16];
      const freq = midiHz(note);
      const start = Math.round((secBeatOffset * BEAT_SEC + step * stepSec) * rate);
      const len = Math.min(Math.round(stepSec * 0.94 * rate), totalSamples - start);
      const offbeat = step % 2 === 1;
      for (let i = 0; i < len; i++) {
        const t = i / rate;
        const sidechain = offbeat ? 1 : Math.min(1, t * 14);
        const env = sidechain * Math.exp(-t * 5.2) * Math.min(1, t * 240);
        // Warm sub + rich filtered saw harmonic
        const saw = 0.55 * Math.sin(2 * Math.PI * freq * t)
          + 0.28 * Math.sin(4 * Math.PI * freq * t)
          + 0.14 * Math.sin(6 * Math.PI * freq * t);
        const v = 0.24 * saw * env;
        left[start + i] += v;
        right[start + i] += v;
      }
    }

    // Stereo detuned supersaw DJ lead (16th notes)
    for (let s16 = 0; s16 < beatsPerSection * 4; s16++) {
      const note = leadHooks[sec][s16 % 16];
      if (!note) continue;
      const freq = midiHz(note);
      const start = Math.round((secBeatOffset * BEAT_SEC + s16 * sixteenthSec) * rate);
      const len = Math.min(Math.round(sixteenthSec * 1.35 * rate), totalSamples - start);
      for (let i = 0; i < len; i++) {
        const t = i / rate;
        const env = Math.min(1, t * 260) * Math.exp(-t * 9.5);
        const oscL = Math.sin(2 * Math.PI * freq * 0.996 * t) + 0.45 * Math.sin(4 * Math.PI * freq * 1.004 * t);
        const oscR = Math.sin(2 * Math.PI * freq * 1.004 * t) + 0.45 * Math.sin(4 * Math.PI * freq * 0.996 * t);
        left[start + i] += 0.115 * oscL * env;
        right[start + i] += 0.115 * oscR * env;
      }
    }

    // Sidechained progressive synth chord stabs per 4-beat bar
    for (let bar = 0; bar < 4; bar++) {
      const triad = chords[sec][bar];
      const freqs = triad.map(midiHz);
      for (let b = 0; b < 4; b++) {
        const start = Math.round(((secBeatOffset + bar * 4 + b) * BEAT_SEC) * rate);
        const len = Math.min(Math.round(BEAT_SEC * rate), totalSamples - start);
        for (let i = 0; i < len; i++) {
          const t = i / rate;
          // Classic EDM pumping sidechain envelope
          const pump = Math.min(1, Math.pow(t / (BEAT_SEC * 0.65), 1.7)) * Math.exp(-t * 1.8);
          let sumL = 0, sumR = 0;
          for (let k = 0; k < freqs.length; k++) {
            const f = freqs[k];
            sumL += Math.sin(2 * Math.PI * f * 0.998 * t);
            sumR += Math.sin(2 * Math.PI * f * 1.002 * t);
          }
          left[start + i] += 0.048 * sumL * pump;
          right[start + i] += 0.048 * sumR * pump;
        }
      }
    }
  }

  // Soft club limiter so peaks stay clean and punchy without clipping
  for (let i = 0; i < totalSamples; i++) {
    left[i] = Math.tanh(left[i] * 1.18) * 0.88;
    right[i] = Math.tanh(right[i] * 1.18) * 0.88;
  }
  return buffer;
}

// Seeded neon-club outfits for indoor dancers (distinct from outdoor stage outfits)
const clubShirts = [0x00e5ff, 0xff2a9d, 0x9b4dff, 0x18f2a5, 0xff9e00, 0x3b82f6, 0xf43f5e, 0xe2e8f0];
const clubPants = [0x11131c, 0x1a162b, 0x152232, 0x221829];
const clubDances = ['DanceDisco', 'DanceGroove', 'DanceSway'];

// [x, y, z, yaw] in partyGroup local space (+Z faces the entrance door, -Z faces the DJ stage)
const dancerPlacements = [
  // Headliner DJ behind the console on the central stage riser, facing the dance floor (+Z)
  [0.0, RISER_Y, -19.85, 0],
  // Two stage hype dancers flanking the DJ on the main m3_demo_day_stage deck
  [-2.65, DECK_Y, -18.55, 0.18],
  [2.65, DECK_Y, -18.55, -0.18],
  // Nine crowd humans dancing across the LED dance floor facing the DJ stage (Math.PI)
  // Leaving a clear central lane so players and teammates can walk in and dance among them
  [-3.2, FLOOR_Y, -14.8, Math.PI - 0.18],
  [3.1, FLOOR_Y, -14.6, Math.PI + 0.16],
  [-5.1, FLOOR_Y, -12.4, Math.PI - 0.30],
  [-1.8, FLOOR_Y, -12.0, Math.PI - 0.08],
  [1.9, FLOOR_Y, -11.8, Math.PI + 0.10],
  [5.0, FLOOR_Y, -12.3, Math.PI + 0.28],
  [-3.8, FLOOR_Y, -9.1, Math.PI - 0.22],
  [0.3, FLOOR_Y, -8.8, Math.PI + 0.05],
  [3.7, FLOOR_Y, -9.2, Math.PI + 0.20],
];

export class IndoorDjParty {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'Dharmaloka_Indoor_DJ_Party';
    this.group.position.copy(DOOR_ORIGIN);
    this.group.rotation.y = DOOR_YAW;
    this.colliders = [];
    this.grounds = [];
    this.dancers = [];
    this.lights = [];
    this.lasers = [];
    this.isInside = false;
    this.stageLoaded = false;
    this.loadingAssets = false;
    this.retryAt = 0;
    this.crowdElapsed = 0;
    this.visualElapsed = 0;
    this.audioElapsed = 0;
    this.context = null;
    this.filter = null;
    this.gain = null;
    this.buffer = null;
    this.source = null;
    this.trackLoadPromise = null;
    this._localPos = new THREE.Vector3();
    this.cocktailStandLocal = new THREE.Vector3(
      COCKTAIL_BAR.standX,
      FLOOR_Y,
      COCKTAIL_BAR.z
    );
    this.lastCocktailAt = -Infinity;
    this.cocktailFlashUntil = 0;
    this.cocktailNeon = null;
    this.bartender = null;
    this.serveProps = null;
    this.servePhase = null;
    this.serveStartedAt = 0;
    this.serveOrder = null;
    this.readyServe = null;
  }

  place(scene, campusRoot, renderer) {
    this.renderer = renderer;
    scene.add(this.group);
    this.group.updateMatrixWorld(true);

    // 1. Cut Bay 7 opening on Dharmaloka Hall's marked SE facade without affecting adjacent bays or plaques
    const worldToLocal = this.group.matrixWorld.clone().invert();
    if (campusRoot) {
      campusRoot.traverse(obj => {
        if (!obj.isMesh) return;
        const name = obj.name || '';
        const parentName = obj.parent?.name || '';
        if (name === 'Repo_dharmaloka' || parentName === 'Repo_dharmaloka' || /^Repo_dharmaloka__wall_replacement/.test(name)) {
          exciseTrianglesInLocalBox(obj, worldToLocal, mid =>
            Math.abs(mid.x) < 2.24 && mid.y > 0.10 && mid.y < 3.30 && Math.abs(mid.z) < 0.65
          );
        } else if (/^NearDetail__Repo_dharmaloka__Reference[_ ]•[_ ]warm[_ ]white[_ ]concrete$/.test(name)) {
          exciseTrianglesInLocalBox(obj, worldToLocal, mid =>
            Math.abs(mid.x) < 2.22 && mid.y > 0.12 && mid.y < 2.65 && Math.abs(mid.z) < 0.85
          );
        } else if (/^Dharmaloka[_ ]Hall[_ ]•[_ ]+warm[_ ]white[_ ]concrete$/.test(name)) {
          exciseTrianglesInLocalBox(obj, worldToLocal, mid =>
            Math.abs(mid.x) < (DOOR_HALF_W + 0.12) && mid.y < 0.58 && Math.abs(mid.z) < 0.55
          );
        }
      });
    }

    this._buildArchitecture();
    this._buildScreensAndLights();
    this.group.updateMatrixWorld(true);
  }

  _buildArchitecture() {
    const solidParts = [];
    const neonParts = [];
    const groundParts = [];

    const addSolid = (w, h, d, x, y, z, color, ry = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (ry) g.rotateY(ry);
      g.translate(x, y, z);
      solidParts.push(paintGeometry(g, color));
    };
    const addNeon = (w, h, d, x, y, z, color, ry = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (ry) g.rotateY(ry);
      g.translate(x, y, z);
      neonParts.push(paintGeometry(g, color));
    };
    const addGround = (w, h, d, x, y, z, color) => {
      const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
      groundParts.push(paintGeometry(g, color));
    };

    // Exterior Bay 7 wall infill flanking the 2.40 m × 2.73 m doorway (matching Dharmaloka warm white concrete)
    const wallWhite = 0xdfe1d5;
    const jambW = BAY_HALF_W - DOOR_HALF_W;
    addSolid(jambW, BAY_TOP_Y - 0.06, 0.24, -(DOOR_HALF_W + jambW / 2), (BAY_TOP_Y + 0.06) / 2, -0.06, wallWhite);
    addSolid(jambW, BAY_TOP_Y - 0.06, 0.24, (DOOR_HALF_W + jambW / 2), (BAY_TOP_Y + 0.06) / 2, -0.06, wallWhite);
    addSolid(DOOR_HALF_W * 2, BAY_TOP_Y - DOOR_HEIGHT, 0.24, 0, (BAY_TOP_Y + DOOR_HEIGHT) / 2, -0.06, wallWhite);

    // Architectural dark metal door frame, open double club doors, and neon doorway portal
    const frameDark = 0x151722;
    addSolid(0.14, DOOR_HEIGHT, 0.42, -DOOR_HALF_W, DOOR_HEIGHT / 2, -0.04, frameDark);
    addSolid(0.14, DOOR_HEIGHT, 0.42, DOOR_HALF_W, DOOR_HEIGHT / 2, -0.04, frameDark);
    addSolid(DOOR_HALF_W * 2 + 0.28, 0.14, 0.44, 0, DOOR_HEIGHT + 0.04, -0.04, frameDark);

    // Neon portal accent strips visible from campus road
    addNeon(0.05, DOOR_HEIGHT - 0.08, 0.06, -(DOOR_HALF_W - 0.07), DOOR_HEIGHT / 2, 0.17, 0x00f0ff);
    addNeon(0.05, DOOR_HEIGHT - 0.08, 0.06, (DOOR_HALF_W - 0.07), DOOR_HEIGHT / 2, 0.17, 0xff2a9d);
    addNeon(DOOR_HALF_W * 2 - 0.1, 0.05, 0.06, 0, DOOR_HEIGHT - 0.03, 0.17, 0x00f0ff);

    // Two dark acoustic club doors swung open outward/inward at inviting angles (clear 2.2m walkway)
    addSolid(0.95, 2.52, 0.08, -1.36, 1.34, 0.48, 0x191b28, 1.18);
    addSolid(0.95, 2.52, 0.08, 1.36, 1.34, 0.48, 0x191b28, -1.18);
    addNeon(0.04, 0.9, 0.11, -1.52, 1.34, 0.84, 0x00f0ff, 1.18);
    addNeon(0.04, 0.9, 0.11, 1.52, 1.34, 0.84, 0xff2a9d, -1.18);

    // Dark interior hall walls & ceiling completely enclosed inside Dharmaloka Hall's shell
    const obsidian = 0x080710;
    const acousticPanel = 0x100d1d;
    const hallDepth = HALL_FRONT_Z - HALL_BACK_Z; // 23.13 m
    const hallMidZ = (HALL_FRONT_Z + HALL_BACK_Z) / 2;

    // Front interior wall (split left and right of the 2.40m doorway + header above doorway)
    const sideFrontW = HALL_HALF_X - DOOR_HALF_W;
    addSolid(sideFrontW, CEIL_Y, 0.22, -(DOOR_HALF_W + sideFrontW / 2), CEIL_Y / 2, HALL_FRONT_Z, obsidian);
    addSolid(sideFrontW, CEIL_Y, 0.22, (DOOR_HALF_W + sideFrontW / 2), CEIL_Y / 2, HALL_FRONT_Z, obsidian);
    addSolid(DOOR_HALF_W * 2, CEIL_Y - DOOR_HEIGHT, 0.22, 0, (CEIL_Y + DOOR_HEIGHT) / 2, HALL_FRONT_Z, obsidian);

    // Subtle side vestibule wings (frame entry tunnel so looking in from outside appears pitch-dark)
    addSolid(0.22, DOOR_HEIGHT + 0.4, 1.65, -(DOOR_HALF_W + 0.18), (DOOR_HEIGHT + 0.4) / 2, -0.95, obsidian);
    addSolid(0.22, DOOR_HEIGHT + 0.4, 1.65, (DOOR_HALF_W + 0.18), (DOOR_HEIGHT + 0.4) / 2, -0.95, obsidian);
    addNeon(0.04, 2.2, 0.05, -(DOOR_HALF_W + 0.05), 1.35, -1.65, 0x00f0ff);
    addNeon(0.04, 2.2, 0.05, (DOOR_HALF_W + 0.05), 1.35, -1.65, 0xff2a9d);

    // Back wall, side walls, and dark club ceiling
    addSolid(HALL_HALF_X * 2 + 0.4, CEIL_Y, 0.25, 0, CEIL_Y / 2, HALL_BACK_Z, obsidian);
    addSolid(0.25, CEIL_Y, hallDepth + 0.4, -HALL_HALF_X, CEIL_Y / 2, hallMidZ, obsidian);
    addSolid(0.25, CEIL_Y, hallDepth + 0.4, HALL_HALF_X, CEIL_Y / 2, hallMidZ, obsidian);
    addSolid(HALL_HALF_X * 2 + 0.4, 0.22, hallDepth + 0.4, 0, CEIL_Y + 0.05, hallMidZ, obsidian);

    // Acoustic wall pilasters, ceiling trusses, and neon club light strips along side walls & ceiling
    const neonPalette = [0x00f0ff, 0xff2a9d, 0x8b3dff];
    for (let i = 0; i < 5; i++) {
      const z = -4.2 - i * 3.8;
      // Left and right wall pillars + vertical neon tubes
      for (const sign of [-1, 1]) {
        addSolid(0.35, CEIL_Y - 0.2, 0.45, sign * (HALL_HALF_X - 0.22), CEIL_Y / 2, z, acousticPanel);
        addNeon(0.06, 3.8, 0.08, sign * (HALL_HALF_X - 0.42), 2.5, z, neonPalette[(i + (sign > 0 ? 1 : 0)) % 3]);
      }
      // Overhead ceiling light beams
      addSolid(HALL_HALF_X * 2 - 0.6, 0.18, 0.24, 0, CEIL_Y - 0.12, z, 0x121020);
      addNeon(HALL_HALF_X * 1.55, 0.045, 0.06, 0, CEIL_Y - 0.22, z, neonPalette[i % 3]);
    }

    // Flanking club subwoofers / line-array speaker stacks beside m3_demo_day_stage
    for (const sign of [-1, 1]) {
      const sx = sign * 6.2;
      addSolid(1.5, 2.6, 1.3, sx, FLOOR_Y + 1.3, -18.3, 0x13131f);
      addNeon(1.32, 0.05, 0.05, sx, FLOOR_Y + 2.52, -17.63, sign < 0 ? 0x00f0ff : 0xff2a9d);
      addNeon(0.05, 2.2, 0.05, sx - sign * 0.66, FLOOR_Y + 1.3, -17.63, 0x8b3dff);
    }

    // Glowing DJ controller table / turntables right on top of the central m3_demo_day_stage riser
    addSolid(1.75, 0.86, 0.72, 0, RISER_Y + 0.43, -18.95, 0x141326);
    // Solid collider behind the m3_demo_day_stage LED backdrop screen so players on deck don't clip through it
    addSolid(8.2, 4.4, 0.25, 0.45, FLOOR_Y + 2.2, -21.85, 0x090812);
    addNeon(1.68, 0.12, 0.04, 0, RISER_Y + 0.62, -18.57, 0x00f0ff);
    addNeon(0.46, 0.03, 0.46, -0.42, RISER_Y + 0.88, -18.95, 0xff2a9d);
    addNeon(0.46, 0.03, 0.46, 0.42, RISER_Y + 0.88, -18.95, 0x00f0ff);

    // Cocktail sales bar — U-shaped bay with clear bartender standing space between counter and shelf
    const barZ = COCKTAIL_BAR.z;
    const barLen = COCKTAIL_BAR.length;
    const barH = COCKTAIL_BAR.height;
    const counterX = COCKTAIL_BAR.counterX;
    const counterDepth = COCKTAIL_BAR.counterDepth;
    const shelfX = COCKTAIL_BAR.shelfX;
    const shelfDepth = COCKTAIL_BAR.shelfDepth;
    const bayDepth = shelfX - counterX; // spans counter centre to shelf centre (~2m)
    // Front serving counter (customer side)
    addSolid(counterDepth, barH, barLen, counterX, FLOOR_Y + barH / 2, barZ, 0x1a1528);
    addSolid(counterDepth + 0.14, 0.09, barLen + 0.1, counterX - 0.04, FLOOR_Y + barH + 0.045, barZ, 0x2c243c);
    addNeon(0.05, 0.05, barLen - 0.2, counterX - counterDepth / 2 - 0.02, FLOOR_Y + barH + 0.08, barZ, 0xff2a9d);
    // Back bottle wall / shelf (leaves ~1.2 m work gap for the bartender)
    addSolid(shelfDepth, 2.05, barLen - 0.1, shelfX, FLOOR_Y + 1.1, barZ, 0x12101c);
    addSolid(shelfDepth + 0.04, 0.08, barLen - 0.35, shelfX, FLOOR_Y + 1.55, barZ, 0x1e1830);
    addSolid(shelfDepth + 0.04, 0.08, barLen - 0.35, shelfX, FLOOR_Y + 2.05, barZ, 0x1e1830);
    addNeon(0.05, 1.7, 0.05, shelfX - shelfDepth / 2 - 0.02, FLOOR_Y + 1.7, barZ - barLen / 2 + 0.15, 0x00f0ff);
    addNeon(0.05, 1.7, 0.05, shelfX - shelfDepth / 2 - 0.02, FLOOR_Y + 1.7, barZ + barLen / 2 - 0.15, 0xff2a9d);
    // End returns enclose the bartender bay so players cannot walk into the work gap
    const returnDepth = bayDepth + counterDepth / 2 + shelfDepth / 2;
    const returnX = (counterX + shelfX) / 2;
    addSolid(returnDepth, barH + 0.08, 0.16, returnX, FLOOR_Y + (barH + 0.08) / 2, barZ - barLen / 2, 0x151221);
    addSolid(returnDepth, barH + 0.08, 0.16, returnX, FLOOR_Y + (barH + 0.08) / 2, barZ + barLen / 2, 0x151221);
    addNeon(returnDepth - 0.2, 0.04, 0.04, returnX, FLOOR_Y + barH + 0.06, barZ - barLen / 2, 0x8b3dff);
    addNeon(returnDepth - 0.2, 0.04, 0.04, returnX, FLOOR_Y + barH + 0.06, barZ + barLen / 2, 0x8b3dff);
    const bottleColors = [0xff2a9d, 0x00f0ff, 0xffb300, 0x8b3dff, 0x18f2a5, 0xf43f5e];
    for (let i = 0; i < 6; i++) {
      const bz = barZ - 1.35 + i * 0.54;
      addSolid(0.11, 0.42, 0.11, shelfX - 0.02, FLOOR_Y + 1.76, bz, bottleColors[i]);
      addSolid(0.07, 0.1, 0.07, shelfX - 0.02, FLOOR_Y + 2.02, bz, 0xe8e4ef);
      addNeon(0.04, 0.04, 0.04, shelfX - 0.12, FLOOR_Y + 1.62, bz, bottleColors[i]);
    }
    for (let i = 0; i < 4; i++) {
      const gz = barZ - 1.0 + i * 0.6;
      addSolid(0.09, 0.16, 0.09, counterX - 0.12, FLOOR_Y + barH + 0.17, gz, 0xdce9ff);
      addSolid(0.07, 0.05, 0.07, counterX - 0.12, FLOOR_Y + barH + 0.1, gz, bottleColors[i % bottleColors.length]);
    }

    // Walkable club floor, continuous road-to-doorway entrance mat, and walkable m3_demo_day_stage deck + front steps
    addGround(3.4, 0.085, 3.3, 0, 0.0425, 1.2, 0x161622); // spans z=[-0.45, +2.85] smoothly bridging road & club floor
    addGround(HALL_HALF_X * 2, FLOOR_Y, hallDepth + 0.6, 0, FLOOR_Y / 2, hallMidZ + 0.1, 0x0b0915);
    // Stage deck walkable collider (matches m3_demo_day_stage deck footprint & height)
    addGround(8.4, DECK_Y - FLOOR_Y, 4.75, 0.45, (DECK_Y + FLOOR_Y) / 2, -19.65, 0x131120);
    // Front stage step so players can walk smoothly up onto the DJ stage deck
    const midStepY = (FLOOR_Y + DECK_Y) / 2;
    addGround(3.8, midStepY - FLOOR_Y, 0.65, 0, (midStepY + FLOOR_Y) / 2, -16.95, 0x1a172b);
    addNeon(3.75, 0.035, 0.04, 0, midStepY - 0.02, -16.61, 0x00f0ff);
    addNeon(8.3, 0.04, 0.04, 0.45, DECK_Y - 0.02, -17.26, 0xff2a9d);

    // Merge into minimal batched draw calls
    const structureMesh = new THREE.Mesh(
      mergeGeometries(solidParts),
      new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.88, metalness: 0.12})
    );
    structureMesh.name = 'DJ_Club_Structure';
    solidParts.forEach(g => g.dispose());
    this.group.add(structureMesh);
    this.colliders.push(structureMesh);

    const floorMesh = new THREE.Mesh(
      mergeGeometries(groundParts),
      new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.82, metalness: 0.15})
    );
    floorMesh.name = 'DJ_Club_Floor_And_Deck';
    groundParts.forEach(g => g.dispose());
    this.group.add(floorMesh);
    this.grounds.push(floorMesh);

    this.neonMaterial = new THREE.MeshBasicMaterial({vertexColors: true, toneMapped: false});
    const neonMesh = new THREE.Mesh(mergeGeometries(neonParts), this.neonMaterial);
    neonMesh.name = 'DJ_Club_Neon_Trim';
    neonParts.forEach(g => g.dispose());
    this.group.add(neonMesh);

    // Exterior door marquee sign above the new doorway
    const signTex = makeDoorSignTexture();
    if (signTex) {
      const doorSign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.15, 0.54),
        new THREE.MeshBasicMaterial({map: signTex, toneMapped: false})
      );
      doorSign.position.set(0, 3.01, 0.09);
      this.group.add(doorSign);
    }

    // Cocktail bar menu board facing the dance floor (canvas texture in browser; solid fallback in tests)
    const cocktailSignTex = makeCocktailSignTexture();
    const cocktailSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.85, 0.58),
      cocktailSignTex
        ? new THREE.MeshBasicMaterial({map: cocktailSignTex, toneMapped: false, side: THREE.DoubleSide})
        : new THREE.MeshBasicMaterial({color: 0xff2a9d, toneMapped: false, side: THREE.DoubleSide})
    );
    cocktailSign.name = 'DJ_Club_Cocktail_Sign';
    cocktailSign.position.set(counterX - counterDepth / 2 - 0.03, FLOOR_Y + 2.35, barZ);
    cocktailSign.rotation.y = -Math.PI / 2;
    this.group.add(cocktailSign);

    // Extra neon flash strip along the serving edge (tinted on purchase)
    this.cocktailNeon = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, barLen - 0.25),
      new THREE.MeshBasicMaterial({color: 0xff2a9d, toneMapped: false})
    );
    this.cocktailNeon.name = 'DJ_Club_Cocktail_Neon';
    this.cocktailNeon.position.set(counterX - counterDepth / 2 - 0.03, FLOOR_Y + barH + 0.14, barZ);
    this.group.add(this.cocktailNeon);

    this._buildCocktailServeProps(counterX, barZ, counterDepth, barH);
  }

  _buildCocktailServeProps(counterX, barZ, counterDepth, barH) {
    const props = new THREE.Group();
    props.name = 'DJ_Club_Cocktail_Serve';
    props.visible = false;

    const bottle = new THREE.Group();
    bottle.name = 'Cocktail_Serve_Bottle';
    const bottleBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.055, 0.28, 8),
      new THREE.MeshStandardMaterial({color: 0x1a2030, roughness: 0.35, metalness: 0.2})
    );
    bottleBody.position.y = 0.14;
    const bottleNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.03, 0.1, 6),
      new THREE.MeshStandardMaterial({color: 0x11151f, roughness: 0.4, metalness: 0.15})
    );
    bottleNeck.position.y = 0.32;
    const bottleLiquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.048, 0.2, 8),
      new THREE.MeshBasicMaterial({color: 0x00f0ff, toneMapped: false, transparent: true, opacity: 0.85})
    );
    bottleLiquid.position.y = 0.12;
    bottle.add(bottleBody, bottleNeck, bottleLiquid);
    // Bottle rests on the bartender side of the front counter for the pour
    bottle.position.set(counterX + 0.08, FLOOR_Y + barH + 0.02, barZ + 0.45);
    props.add(bottle);

    const glass = new THREE.Group();
    glass.name = 'Cocktail_Serve_Glass';
    const glassWall = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.04, 0.16, 10, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xdce9ff,
        roughness: 0.15,
        metalness: 0.05,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
    );
    glassWall.position.y = 0.08;
    const glassFill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.035, 1, 10),
      new THREE.MeshBasicMaterial({color: 0x00f0ff, toneMapped: false, transparent: true, opacity: 0.9})
    );
    glassFill.position.y = 0.02;
    glassFill.scale.y = 0.001;
    glassFill.visible = false;
    glass.add(glassWall, glassFill);
    glass.position.set(counterX - 0.18, FLOOR_Y + barH + 0.02, barZ - 0.1);
    props.add(glass);

    const stream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 1, 6),
      new THREE.MeshBasicMaterial({color: 0x00f0ff, toneMapped: false, transparent: true, opacity: 0.75})
    );
    stream.name = 'Cocktail_Serve_Stream';
    stream.visible = false;
    props.add(stream);

    this.group.add(props);
    this.serveProps = {
      root: props,
      bottle,
      bottleLiquid,
      glass,
      glassFill,
      stream,
      glassHome: glass.position.clone(),
      bottleHome: bottle.position.clone(),
      barX: counterX,
      barZ,
      barH,
      standX: COCKTAIL_BAR.standX,
    };
  }

  _buildScreensAndLights() {
    if (typeof document !== 'undefined') {
      // 1. Live animated Lightning Visualizer texture for m3_demo_day_stage's backdrop screen
      this.screenCanvas = document.createElement('canvas');
      this.screenCanvas.width = 512;
      this.screenCanvas.height = 256;
      this.screenCtx = this.screenCanvas.getContext('2d');
      drawLightningScreen(this.screenCtx, 512, 256, 0, false);
      this.screenTexture = new THREE.CanvasTexture(this.screenCanvas);
      this.screenTexture.colorSpace = THREE.SRGBColorSpace;
      // glTF Object_4 UVs have v=0 at top and v=1 at bottom
      this.screenTexture.flipY = false;
      this.screenMaterial = new THREE.MeshBasicMaterial({
        map: this.screenTexture,
        toneMapped: false,
        side: THREE.DoubleSide,
      });

      // Fallback screen plane at exact Object_4 stage coordinates until m3_demo_day_stage.glb finishes streaming
      this.fallbackScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(31.874 * STAGE_SCALE, 17.028 * STAGE_SCALE),
        this.screenMaterial
      );
      // With flipY=false, PlaneGeometry's default UV v=1 at top would invert; swap to stage mesh once loaded
      this.fallbackScreen.scale.y = -1;
      this.fallbackScreen.position.set(
        STAGE_POS.x + (-0.165) * STAGE_SCALE,
        STAGE_POS.y + 10.97 * STAGE_SCALE,
        STAGE_POS.z + (-8.48) * STAGE_SCALE
      );
      this.group.add(this.fallbackScreen);

      // 2. Animated glowing LED Dance Floor
      this.floorCanvas = document.createElement('canvas');
      this.floorCanvas.width = 256;
      this.floorCanvas.height = 256;
      this.floorCtx = this.floorCanvas.getContext('2d');
      drawDanceFloorPattern(this.floorCtx, 256, 0, false);
      this.floorTexture = new THREE.CanvasTexture(this.floorCanvas);
      this.floorTexture.colorSpace = THREE.SRGBColorSpace;
      const danceFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(11.6, 10.2).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({map: this.floorTexture, toneMapped: false})
      );
      danceFloor.position.set(0, FLOOR_Y + 0.014, -11.6);
      this.group.add(danceFloor);
    }

    // 3. Unshadowed colorful DJ stage PointLights (active only when inside/at doorway)
    const lightConfigs = [
      {pos: [-4.2, 4.5, -16.8], color: 0xff2a9d, dist: 22},
      {pos: [4.2, 4.5, -16.8], color: 0x00f0ff, dist: 22},
      {pos: [0, 4.9, -11.5], color: 0x8b3dff, dist: 24},
    ];
    for (const cfg of lightConfigs) {
      const light = new THREE.PointLight(cfg.color, 0, cfg.dist, 1.7);
      light.position.set(...cfg.pos);
      this.group.add(light);
      this.lights.push(light);
    }

    // 4. Sweeping additive laser spotlight cones from the m3_demo_day_stage top truss
    const coneGeom = new THREE.ConeGeometry(2.1, 13.5, 12, 1, true);
    coneGeom.translate(0, -6.75, 0);
    const beamColors = [0x00f0ff, 0xff2a9d, 0x8b3dff, 0x00ffa6];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: beamColors[i],
        transparent: true,
        opacity: 0.17,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const beam = new THREE.Mesh(coneGeom, mat);
      beam.position.set(-3.3 + i * 2.2, 5.35, -18.2);
      beam.rotation.x = 0.62;
      this.group.add(beam);
      this.lasers.push(beam);
    }
  }

  async _loadPartyAssets() {
    if (this.loadingAssets || this.stageLoaded) return;
    this.loadingAssets = true;
    try {
      const loader = new GLTFLoader();
      const [stageGltf, manGltf] = await Promise.all([
        loader.loadAsync(stageModelUrl.href),
        loadStageMan(),
      ]);

      // Place m3_demo_day_stage and replace its banner screen with our live lightning pattern
      const stageRoot = stageGltf.scene;
      stageRoot.position.copy(STAGE_POS);
      stageRoot.scale.setScalar(STAGE_SCALE);
      stageRoot.traverse(node => {
        if (!node.isMesh) return;
        const matName = node.material?.name || '';
        if (node.name === 'Object_4' || /banner/i.test(matName)) {
          if (this.screenMaterial) {
            const oldMat = node.material;
            node.material = this.screenMaterial;
            oldMat?.map?.dispose?.();
            oldMat?.emissiveMap?.dispose?.();
            oldMat?.dispose?.();
          }
        } else if (node.material) {
          node.material.roughness = 0.62;
          node.material.metalness = 0.28;
        }
      });
      this.group.add(stageRoot);
      if (this.fallbackScreen) {
        this.group.remove(this.fallbackScreen);
        this.fallbackScreen.geometry.dispose();
        this.fallbackScreen = null;
      }

      // Populate DJ + stage dancers + dance-floor crowd with varied club outfits & dances
      for (const [index, [x, y, z, yaw]] of dancerPlacements.entries()) {
        const guest = createStageGuest(manGltf, index + 20);
        // Recolor shirt & pants to vibrant dark-club neon party palette
        const shirtColor = new THREE.Color(clubShirts[index % clubShirts.length]);
        const pantsColor = new THREE.Color(clubPants[index % clubPants.length]);
        guest.rig.root.traverse(node => {
          if (!node.isSkinnedMesh) return;
          const colors = node.geometry.attributes.color;
          for (const range of manGltf.clothingRanges) {
            const shade = range.material === 'Shirt' ? shirtColor : range.material === 'Pants' ? pantsColor : null;
            if (!shade) continue;
            for (let i = range.start; i < range.start + range.count; i++) {
              colors.setXYZ(i, shade.r, shade.g, shade.b);
            }
          }
          colors.needsUpdate = true;
        });
        const action = index === 0 ? 'DanceGroove' : clubDances[index % clubDances.length];
        guest.profile.action = action;
        guest.profile.speed = index === 0 ? 1.08 : (0.86 + (index % 5) * 0.08);
        guest.rig.setAnimation(action);
        for (let i = 0; i < 6; i++) guest.rig.mixer.update(0.05);
        guest.rig.mixer.update(index * 0.67);

        guest.rig.root.position.set(x, y, z);
        guest.rig.root.rotation.y = yaw;
        this.group.add(guest.rig.root);
        this.dancers.push(guest);
      }

      // Bartender behind the right-wall cocktail counter, facing customers
      const bartender = createStageGuest(manGltf, 44);
      const barShirt = new THREE.Color(0x1b2438);
      const barPants = new THREE.Color(0x10131c);
      bartender.rig.root.traverse(node => {
        if (!node.isSkinnedMesh) return;
        const colors = node.geometry.attributes.color;
        for (const range of manGltf.clothingRanges) {
          const shade = range.material === 'Shirt' ? barShirt : range.material === 'Pants' ? barPants : null;
          if (!shade) continue;
          for (let i = range.start; i < range.start + range.count; i++) {
            colors.setXYZ(i, shade.r, shade.g, shade.b);
          }
        }
        colors.needsUpdate = true;
      });
      bartender.profile.action = 'Idle';
      bartender.profile.speed = 1;
      bartender.rig.setAnimation('Idle');
      for (let i = 0; i < 6; i++) bartender.rig.mixer.update(0.05);
      // Stand in the open bay between front counter and back shelf, facing customers
      bartender.rig.root.position.set(COCKTAIL_BAR.tenderX, FLOOR_Y, COCKTAIL_BAR.tenderZ);
      bartender.rig.root.rotation.y = -Math.PI / 2;
      bartender.rig.root.name = 'DJ_Club_Bartender';
      this.group.add(bartender.rig.root);
      this.bartender = bartender;

      this.stageLoaded = true;
    } catch (error) {
      console.warn('Indoor DJ party assets could not load.', error);
      this.retryAt = performance.now() + 15000;
    } finally {
      this.loadingAssets = false;
    }
  }

  containsPoint(worldPoint) {
    this._localPos.copy(worldPoint);
    this.group.worldToLocal(this._localPos);
    return (
      Math.abs(this._localPos.x) <= HALL_HALF_X + 0.3 &&
      this._localPos.z <= -0.05 &&
      this._localPos.z >= HALL_BACK_Z - 0.3 &&
      this._localPos.y >= -0.5 &&
      this._localPos.y <= CEIL_Y + 0.8
    );
  }

  nearCocktailBar(worldPoint) {
    this._localPos.copy(worldPoint);
    this.group.worldToLocal(this._localPos);
    if (
      Math.abs(this._localPos.x) > HALL_HALF_X + 0.3 ||
      this._localPos.z > -0.05 ||
      this._localPos.z < HALL_BACK_Z - 0.3
    ) {
      return false;
    }
    const dx = this._localPos.x - this.cocktailStandLocal.x;
    const dz = this._localPos.z - this.cocktailStandLocal.z;
    return Math.hypot(dx, dz) <= COCKTAIL_BAR.nearRadius;
  }

  buyCocktailAt(worldPoint, drinkId = COCKTAIL_MENU[0].id, now = performance.now()) {
    if (!this.nearCocktailBar(worldPoint)) return {ok: false, reason: 'far'};
    const drink = cocktailById(drinkId);
    if (!drink) return {ok: false, reason: 'unknown'};
    if (this.servePhase || now - this.lastCocktailAt < COCKTAIL_SERVE_TOTAL_MS + 400) {
      return {ok: false, reason: 'wait'};
    }
    this.lastCocktailAt = now;
    this.cocktailFlashUntil = now + COCKTAIL_SERVE_TOTAL_MS;
    if (this.cocktailNeon?.material) this.cocktailNeon.material.color.setHex(0xfff0a8);
    this._startCocktailServe(drink, now);
    return {
      ok: true,
      pending: true,
      drink: drink.name,
      drinkId: drink.id,
      price: drink.price,
      dizzyMs: COCKTAIL_DIZZY_MS,
      serveMs: COCKTAIL_SERVE_TOTAL_MS,
    };
  }

  takeServedCocktail() {
    const served = this.readyServe;
    this.readyServe = null;
    return served;
  }

  _startCocktailServe(drink, now) {
    this.servePhase = 'pour';
    this.serveStartedAt = now;
    this.serveOrder = drink;
    this.readyServe = null;
    const color = new THREE.Color(drink.color);
    if (this.serveProps) {
      const {root, bottle, bottleLiquid, glass, glassFill, stream, glassHome, bottleHome} = this.serveProps;
      root.visible = true;
      bottle.position.copy(bottleHome);
      bottle.rotation.set(0, 0, 0);
      glass.position.copy(glassHome);
      glass.rotation.set(0, 0, 0);
      bottleLiquid.material.color.copy(color);
      glassFill.material.color.copy(color);
      stream.material.color.copy(color);
      glassFill.scale.y = 0.001;
      glassFill.position.y = 0.02;
      glassFill.visible = true;
      stream.visible = false;
    }
    if (this.bartender) this.bartender.rig.setAnimation('Wave');
  }

  _resetCocktailServeProps() {
    if (!this.serveProps) return;
    const {root, bottle, glass, glassFill, stream, glassHome, bottleHome} = this.serveProps;
    root.visible = false;
    bottle.position.copy(bottleHome);
    bottle.rotation.set(0, 0, 0);
    glass.position.copy(glassHome);
    glass.rotation.set(0, 0, 0);
    glassFill.scale.y = 0.001;
    glassFill.visible = false;
    stream.visible = false;
  }

  _updateCocktailServe(time) {
    if (!this.servePhase || !this.serveOrder) return;
    const elapsed = time - this.serveStartedAt;
    const phase = cocktailServePhase(elapsed);
    const props = this.serveProps;

    if (phase === 'pour') {
      this.servePhase = 'pour';
      if (props) {
        const t = Math.min(1, elapsed / COCKTAIL_SERVE_POUR_MS);
        props.bottle.rotation.z = -0.85 * Math.min(1, t / 0.25);
        props.glassFill.scale.y = Math.max(0.001, 0.14 * t);
        props.glassFill.position.y = 0.02 + props.glassFill.scale.y * 0.5;
        const bottleTip = props.bottle.position.clone().add(new THREE.Vector3(-0.02, 0.34, 0));
        const glassTop = props.glass.position.clone().add(new THREE.Vector3(0, 0.16, 0));
        const mid = bottleTip.clone().add(glassTop).multiplyScalar(0.5);
        const length = bottleTip.distanceTo(glassTop);
        props.stream.position.copy(mid);
        props.stream.scale.set(1, Math.max(0.05, length), 1);
        props.stream.lookAt(glassTop);
        props.stream.rotateX(Math.PI / 2);
        props.stream.visible = t > 0.08 && t < 0.98;
      }
      return;
    }

    if (phase === 'give') {
      if (this.servePhase !== 'give') {
        this.servePhase = 'give';
        if (this.bartender) this.bartender.rig.setAnimation('Cheer');
        if (props) {
          props.stream.visible = false;
          props.bottle.rotation.z = 0;
        }
      }
      if (props) {
        const t = Math.min(1, (elapsed - COCKTAIL_SERVE_POUR_MS) / COCKTAIL_SERVE_GIVE_MS);
        const ease = t * t * (3 - 2 * t);
        const handoffX = props.standX + 0.35;
        props.glass.position.set(
          props.glassHome.x + (handoffX - props.glassHome.x) * ease,
          props.glassHome.y + 0.04 * Math.sin(ease * Math.PI),
          props.glassHome.z
        );
      }
      return;
    }

    // Serve complete — drink reaches the customer
    this.readyServe = {
      drink: this.serveOrder.name,
      drinkId: this.serveOrder.id,
      price: this.serveOrder.price,
      dizzyMs: COCKTAIL_DIZZY_MS,
    };
    this.servePhase = null;
    this.serveOrder = null;
    this._resetCocktailServeProps();
    if (this.bartender) this.bartender.rig.setAnimation('Idle');
  }

  silence() {
    if (this.gain && this.context) {
      this.gain.gain.setTargetAtTime(0, this.context.currentTime, 0.06);
    }
  }

  update(time, dt, player, active, context, soundEnabled = true, reducedMotion = false) {
    this._localPos.copy(player);
    this.group.worldToLocal(this._localPos);
    const doorDistance = Math.hypot(this._localPos.x, this._localPos.z);
    this.isInside = this.containsPoint(player);

    if (this.cocktailNeon?.material) {
      if (time < this.cocktailFlashUntil) {
        const flash = 0.55 + 0.45 * Math.sin(time * 0.02);
        this.cocktailNeon.material.color.setRGB(1, 0.85 * flash, 0.35 * flash);
      } else {
        this.cocktailNeon.material.color.setHex(0xff2a9d);
      }
    }

    this._updateCocktailServe(time);

    // Stream stage GLB & dancers on demand as the player approaches Dharmaloka Hall
    if ((this.isInside || doorDistance < 68) && !this.stageLoaded && time >= this.retryAt) {
      this._loadPartyAssets();
    }

    const showInteriorActors = this.isInside || (this._localPos.z > -0.5 && doorDistance < 28);
    for (const dancer of this.dancers) dancer.rig.root.visible = showInteriorActors;
    if (this.bartender) this.bartender.rig.root.visible = showInteriorActors;
    if (this.serveProps?.root) this.serveProps.root.visible = showInteriorActors && !!this.servePhase;
    for (const beam of this.lasers) beam.visible = showInteriorActors && !reducedMotion;

    const timeSec = time * 0.001;
    const beatPos = timeSec / BEAT_SEC;
    const pulse = reducedMotion ? 0.35 : Math.pow(Math.max(0, 1 - (beatPos - Math.floor(beatPos)) * 1.4), 2);

    // Update indoor PointLights & sweeping laser beams when inside or peeking through the open door
    if (showInteriorActors) {
      const lightScale = this.isInside ? 1 : Math.max(0, 1 - doorDistance / 18) * 0.45;
      if (this.lights.length === 3) {
        this.lights[0].intensity = (24 + 22 * pulse) * lightScale;
        this.lights[1].intensity = (24 + 20 * (1 - pulse * 0.5)) * lightScale;
        this.lights[2].intensity = (18 + 28 * pulse) * lightScale;
        const hueShift = (Math.floor(beatPos / 4) % 3) * 0.33;
        this.lights[0].color.setHSL((0.88 + hueShift) % 1, 0.95, 0.56);
        this.lights[1].color.setHSL((0.52 + hueShift) % 1, 0.95, 0.54);
        this.lights[2].color.setHSL((0.74 + hueShift) % 1, 0.92, 0.58);
      }

      if (!reducedMotion) {
        for (let i = 0; i < this.lasers.length; i++) {
          const beam = this.lasers[i];
          const phase = timeSec * 1.65 + i * 1.35;
          beam.rotation.z = Math.sin(phase) * 0.48;
          beam.rotation.x = 0.58 + Math.cos(phase * 0.8) * 0.24;
          beam.material.opacity = (0.11 + 0.14 * pulse) * (this.isInside ? 1 : 0.6);
        }
      }

      // Update lightning stage screen & LED dance floor at ~18 Hz
      this.visualElapsed += dt;
      if (this.visualElapsed >= 1 / 18) {
        this.visualElapsed = 0;
        if (this.screenCtx && this.screenTexture) {
          drawLightningScreen(this.screenCtx, 512, 256, timeSec, reducedMotion);
          this.screenTexture.needsUpdate = true;
        }
        if (this.floorCtx && this.floorTexture && this.isInside) {
          drawDanceFloorPattern(this.floorCtx, 256, timeSec, reducedMotion);
          this.floorTexture.needsUpdate = true;
        }
      }

      // Animate dancing crowd + bartender (24 Hz inside, 12 Hz from outside doorway)
      if (active && (this.dancers.length || this.bartender)) {
        this.crowdElapsed += dt;
        const interval = this.isInside ? 1 / 24 : 1 / 12;
        if (this.crowdElapsed >= interval) {
          const step = Math.min(this.crowdElapsed, 0.15);
          this.crowdElapsed = 0;
          for (const dancer of this.dancers) {
            dancer.rig.mixer.update(step * dancer.profile.speed);
          }
          if (this.bartender) this.bartender.rig.mixer.update(step);
        }
      }
    } else {
      for (const light of this.lights) light.intensity = 0;
      this.crowdElapsed = 0;
    }

    this.audioElapsed += dt;
    if (this.audioElapsed < 0.06) return;
    this.audioElapsed = 0;

    const audible = active && soundEnabled && (this.isInside || doorDistance < 18);
    if (!audible || context?.state !== 'running') {
      this.silence();
      if (this.source && !this.isInside && doorDistance >= 24) {
        this.source.stop();
        this.source.disconnect();
        this.source = null;
      }
      return;
    }

    if (!this.gain) {
      this.context = context;
      this.filter = context.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 18000;
      this.gain = context.createGain();
      this.gain.gain.value = 0;
      this.filter.connect(this.gain);
      this.gain.connect(context.destination);
      this.trackLoadPromise = loadDjTrack(context).then(buffer => {
        this.buffer = buffer;
      }).catch(error => {
        console.error('The supplied DJ party track could not be loaded.', error);
      });
    }

    if (!this.source && this.buffer) {
      this.source = context.createBufferSource();
      this.source.buffer = this.buffer;
      this.source.loop = true;
      this.source.connect(this.filter);
      this.source.start();
    }

    const targetVolume = this.isInside
      ? 0.44
      : 0.22 * Math.pow(Math.max(0, 1 - doorDistance / 18), 1.8);
    const targetCutoff = this.isInside ? 18500 : 420 + 1800 * Math.max(0, 1 - doorDistance / 10);
    this.gain.gain.setTargetAtTime(targetVolume, context.currentTime, 0.08);
    this.filter.frequency.setTargetAtTime(targetCutoff, context.currentTime, 0.10);
  }
}
