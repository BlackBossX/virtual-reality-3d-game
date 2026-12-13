import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {loadStageMan, createStageGuest} from './stage-crowd.js';

export const BOWLER_ZONE_Z = -10.6;
export const BATTER_ZONE_Z = 8.85;
export const ZONE_RADIUS = 3.7;
const STUMP_Z = 10.06;
const GRAVITY = 9.8;

// Weight the irregular field's triangles by area so the banks don't skew the center.
export function fieldCenter(field) {
  const {index, attributes} = field.geometry;
  const triangle = new THREE.Triangle();
  const center = new THREE.Vector3();
  const midpoint = new THREE.Vector3();
  let area = 0;
  for (let i = 0; i < index.count; i += 3) {
    triangle.setFromAttributeAndIndices(attributes.position, index.getX(i), index.getX(i + 1), index.getX(i + 2));
    const weight = triangle.getArea();
    center.addScaledVector(triangle.getMidpoint(midpoint), weight);
    area += weight;
  }
  return field.localToWorld(center.divideScalar(area));
}

function paintGeom(geometry, hex) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (geometry !== g) geometry.dispose();
  const c = new THREE.Color(hex);
  const colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function pitchTexture(renderer) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const paint = canvas.getContext('2d');
  paint.fillStyle = '#c8ab75';
  paint.fillRect(0, 0, 256, 1024);
  let seed = 31;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < 18000; i++) {
    paint.fillStyle = i % 2 ? '#72552c20' : '#ffeab42b';
    paint.fillRect(random() * 256, random() * 1024, 1 + random() * 3, 1 + random() * 9);
  }
  paint.translate(128, 512);
  paint.scale(256 / 3.05, 1024 / 23);
  paint.fillStyle = '#fffdf2';
  for (const end of [-1, 1]) {
    const wicket = end * STUMP_Z;
    paint.fillRect(-1.32, wicket - .03, 2.64, .06);
    paint.fillRect(-1.525, wicket - end * 1.22 - .03, 3.05, .06);
    for (const side of [-1, 1]) {
      paint.fillRect(side * 1.32 - .03, wicket - end * 1.22, .06, end * 2.55);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  if (renderer) map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return map;
}

function zoneLabelTexture(title, subtitle, accent) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(14, 34, 29, 0.88)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 112, 22);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.font = '800 38px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 48);
  ctx.fillStyle = '#f4f8f0';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 90);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBatMesh() {
  const parts = [
    // Willow blade + slight ridge
    paintGeom(new THREE.BoxGeometry(0.108, 0.56, 0.038).translate(0, -0.44, 0.01), 0xe2be7e),
    // Rubber grip handle
    paintGeom(new THREE.CylinderGeometry(0.017, 0.017, 0.28, 8).translate(0, -0.04, 0), 0x222831),
    paintGeom(new THREE.CylinderGeometry(0.019, 0.019, 0.06, 8).translate(0, 0.08, 0), 0xd7ef97),
  ];
  const mesh = new THREE.Mesh(
    mergeGeometries(parts),
    new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.72})
  );
  parts.forEach(g => g.dispose());
  mesh.name = 'Cricket_Bat';
  return mesh;
}

function playCricketSound(context, kind) {
  if (!context || context.state !== 'running') return;
  try {
    const now = context.currentTime;
    if (kind === 'bat') {
      // Crisp wooden bat-on-ball crack
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(135, now + 0.075);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (kind === 'bounce') {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(155, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.055);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    } else if (kind === 'wicket') {
      // Double timber stump clatter
      for (const [delay, freq] of [[0, 680], [0.045, 510], [0.09, 760]]) {
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, now + delay);
        osc.frequency.exponentialRampToValueAtTime(190, now + delay + 0.07);
        gain.gain.setValueAtTime(0.15, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.08);
        osc.connect(gain);
        gain.connect(context.destination);
        osc.start(now + delay);
        osc.stop(now + delay + 0.085);
      }
    } else if (kind === 'bowl') {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.08);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    }
  } catch {
    // Ignore transient WebAudio node errors
  }
}

