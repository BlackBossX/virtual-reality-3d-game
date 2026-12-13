import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const width = 5.5;
const height = 1.375;

function garlandTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const paint = canvas.getContext('2d');
  const greens = ['#16533c', '#226745', '#337e4e', '#448556'];
  const bulbs = ['#ffdc93', '#ff7b72', '#a0ddff', '#ffe9ad'];
  const leaf = (x, y, angle, shade) => {
    paint.save();
    paint.translate(x, y);
    paint.rotate(angle);
    paint.fillStyle = shade;
    paint.beginPath();
    paint.ellipse(0, 0, 11, 3.3, 0, 0, Math.PI * 2);
    paint.fill();
    paint.restore();
  };
  const swag = x => 54 + 32 * Math.sin(x / 512 * Math.PI * 2) ** 2;
  paint.strokeStyle = '#205137';
  paint.lineWidth = 8;
  paint.beginPath();
  for (let x = 12; x <= 500; x += 4) paint.lineTo(x, swag(x));
  paint.stroke();
  for (let x = 16, i = 0; x <= 496; x += 6, i++) {
    leaf(x, swag(x) - 5, -.65, greens[i % 4]);
    leaf(x, swag(x) + 5, .54, greens[(i + 2) % 4]);
  }
  for (let x = 20, i = 0; x <= 492; x += 20, i++) {
    paint.fillStyle = bulbs[i % 4];
    paint.beginPath();
    paint.ellipse(x, swag(x) + 10, 4.8, 5.6, 0, 0, Math.PI * 2);
    paint.fill();
  }
  paint.strokeStyle = '#235539';
  paint.lineWidth = 16;
  paint.beginPath();
  paint.arc(256, 52, 31, 0, Math.PI * 2);
  paint.stroke();
  for (let i = 0; i < 36; i++) {
    const angle = i * Math.PI / 18;
    leaf(256 + 32 * Math.cos(angle), 52 + 32 * Math.sin(angle), angle + .8, greens[i % 4]);
  }
  paint.fillStyle = '#ce333c';
  for (const x of [245, 267]) {
    paint.beginPath();
    paint.ellipse(x, 24, 12, 8, x < 256 ? .42 : -.42, 0, Math.PI * 2);
    paint.fill();
  }
  paint.fillStyle = '#f4bd61';
  paint.fillRect(252, 19, 8, 10);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function addFacultyChristmas(scene, mounts, colliders, groundAt, renderer) {
  const texture = garlandTexture();
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const material = new THREE.MeshBasicMaterial({map: texture, alphaTest: .35, toneMapped: false});
  const regions = new Map();
  const ray = new THREE.Raycaster(undefined, undefined, 0, 1.6);
  const forward = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const add = (point, yaw) => {
    const region = `${point.x < -32}:${point.z < 52}`;
    const parts = regions.get(region) ?? [];
    parts.push(new THREE.PlaneGeometry(width, height).rotateY(yaw).translate(point.x, point.y, point.z));
    regions.set(region, parts);
  };
  for (const {position, yaw, signHeight} of mounts) {
    const center = position.clone().add(new THREE.Vector3(0, signHeight + 1.02, 0));
    forward.set(Math.sin(yaw), 0, Math.cos(yaw));
    tangent.set(forward.z, 0, -forward.x);
    ray.ray.direction.copy(forward).negate();
    // Allow for window trims and ledges above the already fitted plaque.
    let standOff = .065;
    for (const x of [-2.5, -1.25, 0, 1.25, 2.5]) {
      for (const y of [-.42, 0, .42]) {
        ray.ray.origin.copy(center).addScaledVector(forward, .8).addScaledVector(tangent, x);
        ray.ray.origin.y += y;
        const hit = ray.intersectObjects(colliders, false)[0];
        if (hit) standOff = Math.max(standOff, .84 - hit.distance);
      }
    }
    add(center.addScaledVector(forward, standOff), yaw);
  }
  const entrance = new THREE.Vector3(54, .06, -32);
  const floor = groundAt(entrance);
  if (floor !== null) {
    entrance.set(54 + .28 * .97234, floor + 4.34, -32 - .28 * .23357);
    add(entrance, Math.atan2(.97234, -.23357));
  }
  for (const parts of regions.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.name = 'Faculty Christmas garlands';
    scene.add(mesh);
    for (const geometry of parts) geometry.dispose();
  }
}
