import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Weight the irregular field's triangles by area so the banks don't skew the center.
function fieldCenter(field) {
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

function pitchTexture(renderer) {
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
    const wicket = end * 10.06;
    paint.fillRect(-1.32, wicket - .03, 2.64, .06);
    paint.fillRect(-1.525, wicket - end * 1.22 - .03, 3.05, .06);
    for (const side of [-1, 1]) {
      paint.fillRect(side * 1.32 - .03, wicket - end * 1.22, .06, end * 2.55);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return map;
}

export function addCricketPitch(campus, renderer, colliders) {
  const field = campus.getObjectByName('Main_ground_lowered_2_7m');
  if (!field) return;
  const pitch = new THREE.Group();
  pitch.name = 'Cricket pitch';
  pitch.position.copy(fieldCenter(field));
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(3.05, 23),
    new THREE.MeshStandardMaterial({map: pitchTexture(renderer), roughness: 1, polygonOffset: true,
      polygonOffsetFactor: -1, polygonOffsetUnits: -2}),
  );
  strip.rotation.x = -Math.PI / 2;
  pitch.add(strip);

  const timber = [];
  for (const z of [-10.06, 10.06]) {
    for (const x of [-.096, 0, .096]) {
      timber.push(new THREE.BoxGeometry(.038, .71, .038).translate(x, .355, z));
    }
    for (const x of [-.05, .05]) {
      timber.push(new THREE.BoxGeometry(.098, .026, .03).translate(x, .723, z));
    }
  }
  const wickets = new THREE.Mesh(mergeGeometries(timber), new THREE.MeshStandardMaterial({color: 0xf4d897}));
  for (const piece of timber) piece.dispose();
  pitch.add(wickets);
  campus.add(pitch);
  pitch.updateWorldMatrix(true, true);
  colliders.push(wickets);
}
