import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const BORDER_FENCE_INSET = 0.6;
export const BORDER_FENCE_HEIGHT = 1.55;
const POST_SPACING = 4.6;
const PICKET_SPACING = 0.24;
const PICKET_BOTTOM = 0.24;
const PICKET_TOP = BORDER_FENCE_HEIGHT + 0.04;
const ROAD_OPENING_MARGIN = 1.0;
const MIN_ROAD_OPENING_WIDTH = 1.5;
const FALLBACK_BOUNDS = {minX: -112, maxX: 83, minZ: -100, maxZ: 180};

function floorAt(groundAt, x, z) {
  const floor = groundAt?.(new THREE.Vector3(x, 2, z));
  return Number.isFinite(floor) ? floor : -0.02;
}

function addBox(parts, cx, cy, cz, sx, sy, sz) {
  const geometry = new THREE.BoxGeometry(sx, sy, sz);
  geometry.translate(cx, cy, cz);
  parts.push(geometry);
}

function mergeIntervals(intervals, minCoord, maxCoord) {
  if (!intervals.length) return [];
  const sorted = intervals
    .map(([a, b]) => [Math.max(minCoord, a), Math.min(maxCoord, b)])
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [start, end] of sorted) {
    if (!merged.length || start > merged.at(-1)[1] + 0.5) merged.push([start, end]);
    else merged.at(-1)[1] = Math.max(merged.at(-1)[1], end);
  }
  return merged;
}

function subtractIntervals(minCoord, maxCoord, openings) {
  const segments = [];
  let cursor = minCoord;
  for (const [openStart, openEnd] of openings) {
    if (openStart > cursor + 0.4) segments.push([cursor, openStart]);
    cursor = Math.max(cursor, openEnd);
  }
  if (maxCoord > cursor + 0.4) segments.push([cursor, maxCoord]);
  return segments;
}

function detectRoadOpenings(asphalt, edge) {
  if (!asphalt) return [];
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const length = edge.max - edge.min;
  const steps = Math.max(1, Math.ceil(length / 0.5));
  const rawSpans = [];
  let current = null;
  for (let i = 0; i <= steps; i++) {
    const coord = edge.min + (length * i) / steps;
    let hitRoad = false;
    for (const probeInset of [0.2, 1.0, 1.8]) {
      const x = edge.axis === 'x' ? coord : edge.fixed + edge.inward * probeInset;
      const z = edge.axis === 'z' ? coord : edge.fixed + edge.inward * probeInset;
      ray.set(new THREE.Vector3(x, 10, z), down);
      ray.far = 20;
      if (ray.intersectObject(asphalt, false).length > 0) {
        hitRoad = true;
        break;
      }
    }
    if (hitRoad) {
      if (!current) current = [coord, coord];
      else current[1] = coord;
    } else if (current) {
      rawSpans.push(current);
      current = null;
    }
  }
  if (current) rawSpans.push(current);
  const realRoads = rawSpans
    .filter(([a, b]) => b - a >= MIN_ROAD_OPENING_WIDTH)
    .map(([a, b]) => [a - ROAD_OPENING_MARGIN, b + ROAD_OPENING_MARGIN]);
  return mergeIntervals(realRoads, edge.min, edge.max);
}

function getCampusOutlineBounds(campusRoot) {
  const ground = campusRoot?.getObjectByName('Campus_ground_with_field_cutout');
  if (ground) {
    const box = new THREE.Box3().setFromObject(ground);
    if (!box.isEmpty()) {
      return {minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z};
    }
  }
  return FALLBACK_BOUNDS;
}

function createPicketTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 128, 256);

  // Single pointed white vinyl picket centered horizontally with clean gaps on both sides.
  const left = 24;
  const right = 104;
  const tipY = 6;
  const shoulderY = 38;

  const grad = ctx.createLinearGradient(left, 0, right, 0);
  grad.addColorStop(0, '#e3e8ee');
  grad.addColorStop(0.22, '#fbfcfe');
  grad.addColorStop(0.78, '#ffffff');
  grad.addColorStop(1, '#dce3ea');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(left, 256);
  ctx.lineTo(left, shoulderY);
  ctx.lineTo((left + right) / 2, tipY);
  ctx.lineTo(right, shoulderY);
  ctx.lineTo(right, 256);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#cfd7df';
  ctx.lineWidth = 2;
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function addPicketPanel(panelParts, edge, start, end, baseY) {
  const span = end - start;
  const height = PICKET_TOP - PICKET_BOTTOM;
  const geometry = new THREE.PlaneGeometry(span, height);
  const repeats = Math.max(1, Math.round(span / PICKET_SPACING));
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setX(i, uv.getX(i) * repeats);
  }
  if (edge.axis === 'z') {
    geometry.rotateY(Math.PI / 2);
  }
  const mid = (start + end) / 2;
  const cx = edge.axis === 'x' ? mid : edge.fixed;
  const cz = edge.axis === 'z' ? mid : edge.fixed;
  geometry.translate(cx, baseY + PICKET_BOTTOM + height / 2, cz);
  panelParts.push(geometry);
}

function addFenceSegment(frameParts, panelParts, edge, start, end, groundAt) {
  const span = end - start;
  if (span < 0.4) return;
  const postCount = Math.max(2, Math.round(span / POST_SPACING) + 1);
  let ySum = 0;
  for (let i = 0; i < postCount; i++) {
    const coord = start + (span * i) / (postCount - 1);
    const x = edge.axis === 'x' ? coord : edge.fixed;
    const z = edge.axis === 'z' ? coord : edge.fixed;
    const y = floorAt(groundAt, x, z);
    ySum += y;
    const isEnd = i === 0 || i === postCount - 1;
    const width = isEnd ? 0.17 : 0.14;
    const height = isEnd ? BORDER_FENCE_HEIGHT + 0.04 : BORDER_FENCE_HEIGHT - 0.02;
    addBox(frameParts, x, y + height / 2, z, width, height, width);
    // Clean square post cap matching white vinyl picket fence posts
    addBox(frameParts, x, y + height + 0.025, z, width + 0.045, 0.05, width + 0.045);
  }
  const baseY = ySum / postCount;
  const mid = (start + end) / 2;
  const cx = edge.axis === 'x' ? mid : edge.fixed;
  const cz = edge.axis === 'z' ? mid : edge.fixed;
  // Crisp bottom rail + broad upper rail (pickets rise cleanly above the upper rail)
  const rails = [
    {y: 0.27, h: 0.10, t: 0.095},
    {y: 1.22, h: 0.13, t: 0.095},
  ];
  for (const rail of rails) {
    const sx = edge.axis === 'x' ? span : rail.t;
    const sz = edge.axis === 'z' ? span : rail.t;
    addBox(frameParts, cx, baseY + rail.y, cz, sx, rail.h, sz);
  }
  // Vertical pointed white picket panel spanning bottom rail to pointed tips above upper rail
  addPicketPanel(panelParts, edge, start, end, baseY);
}

export function createCampusBorderFence(campusRoot, groundAt) {
  const {minX, maxX, minZ, maxZ} = getCampusOutlineBounds(campusRoot);
  const xMin = minX + BORDER_FENCE_INSET;
  const xMax = maxX - BORDER_FENCE_INSET;
  const zMin = minZ + BORDER_FENCE_INSET;
  const zMax = maxZ - BORDER_FENCE_INSET;
  const asphalt = campusRoot?.getObjectByName('Ground_and_paths__Asphalt') ?? null;

  const edges = [
    {name: 'north', axis: 'x', fixed: zMin, min: xMin, max: xMax, inward: 1},
    {name: 'south', axis: 'x', fixed: zMax, min: xMin, max: xMax, inward: -1},
    {name: 'west', axis: 'z', fixed: xMin, min: zMin, max: zMax, inward: 1},
    {name: 'east', axis: 'z', fixed: xMax, min: zMin, max: zMax, inward: -1},
  ];

  const frameParts = [];
  const panelParts = [];
  const openings = [];
  const segments = [];
  for (const edge of edges) {
    const edgeOpenings = detectRoadOpenings(asphalt, edge);
    for (const [start, end] of edgeOpenings) openings.push({edge: edge.name, start, end});
    for (const [start, end] of subtractIntervals(edge.min, edge.max, edgeOpenings)) {
      segments.push({edge: edge.name, start, end});
      addFenceSegment(frameParts, panelParts, edge, start, end, groundAt);
    }
  }

  const frameGeometry = mergeGeometries(frameParts, false);
  for (const part of frameParts) part.dispose();
  const frameMaterial = new THREE.MeshStandardMaterial({
    color: 0xf7f9fb,
    roughness: 0.42,
    metalness: 0.04,
  });
  const frameMesh = new THREE.Mesh(frameGeometry, frameMaterial);
  frameMesh.name = 'Campus_border_fence_frame';
  frameMesh.castShadow = false;
  frameMesh.receiveShadow = false;

  const panelGeometry = mergeGeometries(panelParts, false);
  for (const part of panelParts) part.dispose();
  const picketTexture = createPicketTexture();
  const panelMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: picketTexture,
    alphaTest: picketTexture ? 0.5 : 0,
    side: THREE.DoubleSide,
    roughness: 0.45,
    metalness: 0.04,
  });
  const panelMesh = new THREE.Mesh(panelGeometry, panelMaterial);
  panelMesh.name = 'Campus_border_fence_pickets';
  panelMesh.castShadow = false;
  panelMesh.receiveShadow = false;

  const group = new THREE.Group();
  group.name = 'Campus_border_fence_group';
  group.userData.bounds = {xMin, xMax, zMin, zMax};
  group.userData.openings = openings;
  group.userData.segments = segments;
  // Expose the ultra-low-poly (~14 tri) picket panel as the sole collision mesh to avoid per-frame raycasts against posts.
  group.userData.collider = panelMesh;
  group.add(frameMesh, panelMesh);
  return group;
}
