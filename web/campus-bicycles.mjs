import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const WHEEL_RADIUS = 0.34;
export const BIKE_MOUNT_RADIUS = 2.6;
export const BIKE_NOSE_CLEARANCE = 0.75;
export const DEFAULT_BIKE_COUNT = 6;

export function isBicycleBlockedByBuildings(nextPoint, moveDir, indoorChecks) {
  if (!indoorChecks?.length) return false;
  const nose = moveDir && moveDir.lengthSq() > 1e-8
    ? nextPoint.clone().addScaledVector(moveDir, BIKE_NOSE_CLEARANCE)
    : null;
  for (const check of indoorChecks) {
    if (check(nextPoint) || (nose && check(nose))) return true;
  }
  return false;
}

// Verified clear, flat lawn spots across campus (off asphalt roads and away from buildings/trees).
// Index 0 sits beside Palm Avenue near the main spawn; the rest span landmarks around the campus.
export const BICYCLE_SPAWN_SPOTS = [
  {x: 30, z: -1, yaw: 1.9, area: 'Palm Avenue'},
  {x: 0, z: 23, yaw: 0.4, area: 'Field Promenade'},
  {x: -6, z: 48, yaw: 1.7, area: 'Dharmaloka Lawn'},
  {x: -42, z: 47, yaw: 0.2, area: 'IT Hall Lawn'},
  {x: 52, z: -14, yaw: -1.2, area: 'East Palm Walk'},
  {x: 12, z: -37, yaw: 2.5, area: 'Main Block Courtyard'},
  {x: -30, z: -55, yaw: 0.8, area: 'B1 North Lawn'},
  {x: 66, z: -7, yaw: -2.1, area: 'East Entrance Lawn'},
  {x: -60, z: 77, yaw: 1.1, area: 'A8 Path Lawn'},
  {x: 24, z: 131, yaw: -0.6, area: 'A4 / A5 Lawn'},
  {x: -78, z: 131, yaw: 0.9, area: 'Auditorium Lawn'},
  {x: 66, z: 131, yaw: -2.4, area: 'South Field Corner'},
];

const FRAME_COLORS = [0x1b8a7a, 0xd9483b, 0x2c64b8, 0xe2a029, 0x7b4bb7, 0x2e8b57];

function floorAt(groundAt, x, z) {
  const floor = groundAt ? groundAt(new THREE.Vector3(x, 0.2, z)) : null;
  return Number.isFinite(floor) ? floor : -0.02;
}

function transformed(geometry, position, quaternion = new THREE.Quaternion()) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (geometry !== g) geometry.dispose();
  g.applyMatrix4(new THREE.Matrix4().compose(position, quaternion, new THREE.Vector3(1, 1, 1)));
  return g;
}

function addRod(parts, a, b, radius) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return;
  const geom = new THREE.CylinderGeometry(radius, radius, len, 4, 1, true);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parts.push(transformed(geom, new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), quat));
}

function buildWheel(tireMat, rimMat) {
  const wheel = new THREE.Group();
  const rotY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const tire = new THREE.Mesh(transformed(new THREE.TorusGeometry(WHEEL_RADIUS, 0.032, 4, 12), new THREE.Vector3(), rotY), tireMat);
  const spokeParts = [];
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI) / 3;
    const s = Math.sin(angle) * (WHEEL_RADIUS - 0.02);
    const c = Math.cos(angle) * (WHEEL_RADIUS - 0.02);
    addRod(spokeParts, new THREE.Vector3(0, -c, -s), new THREE.Vector3(0, c, s), 0.008);
  }
  const hub = new THREE.CylinderGeometry(0.032, 0.032, 0.08, 6, 1, true);
  hub.rotateZ(Math.PI / 2);
  spokeParts.push(hub.index ? hub.toNonIndexed() : hub);
  const rim = new THREE.Mesh(mergeGeometries(spokeParts, false), rimMat);
  spokeParts.forEach(g => g.dispose());
  wheel.add(tire, rim);
  return wheel;
}

export function createBicycleMesh(frameColor = FRAME_COLORS[0]) {
  const root = new THREE.Group();
  root.name = 'Rideable_Bicycle';

  const frameMat = new THREE.MeshStandardMaterial({color: frameColor, roughness: 0.42, metalness: 0.25});
  const darkMat = new THREE.MeshStandardMaterial({color: 0x1e2226, roughness: 0.82, metalness: 0.1});
  const metalMat = new THREE.MeshStandardMaterial({color: 0xcbd5db, roughness: 0.35, metalness: 0.65});

  // Bicycle faces local +Z so it matches character avatar forward orientation.
  const rearAxle = new THREE.Vector3(0, WHEEL_RADIUS, -0.58);
  const crank = new THREE.Vector3(0, 0.34, -0.02);
  const seatTop = new THREE.Vector3(0, 0.84, -0.22);
  const headTop = new THREE.Vector3(0, 0.82, 0.40);
  const headBot = new THREE.Vector3(0, 0.66, 0.45);

  const frameParts = [];
  for (const [a, b] of [
    [rearAxle, crank],
    [crank, seatTop],
    [seatTop, rearAxle],
    [seatTop, headTop],
    [crank, headBot],
    [headBot, headTop],
  ]) {
    addRod(frameParts, a, b, 0.024);
  }
  const frameMesh = new THREE.Mesh(mergeGeometries(frameParts, false), frameMat);
  frameParts.forEach(g => g.dispose());

  // Saddle, pedals/crank & rear rack trim
  const darkParts = [];
  darkParts.push(transformed(new THREE.BoxGeometry(0.16, 0.06, 0.28), new THREE.Vector3(0, 0.89, -0.23)));
  addRod(darkParts, new THREE.Vector3(-0.14, 0.34, -0.02), new THREE.Vector3(0.14, 0.34, -0.02), 0.016);
  darkParts.push(transformed(new THREE.BoxGeometry(0.08, 0.025, 0.09), new THREE.Vector3(-0.16, 0.34, 0.04)));
  darkParts.push(transformed(new THREE.BoxGeometry(0.08, 0.025, 0.09), new THREE.Vector3(0.16, 0.34, -0.08)));
  const trimMesh = new THREE.Mesh(mergeGeometries(darkParts, false), darkMat);
  darkParts.forEach(g => g.dispose());

  // Kickstand (hidden while riding)
  const standParts = [];
  addRod(standParts, new THREE.Vector3(-0.04, 0.30, -0.18), new THREE.Vector3(-0.22, 0.02, -0.26), 0.013);
  const kickstand = new THREE.Mesh(mergeGeometries(standParts, false), metalMat);
  standParts.forEach(g => g.dispose());

  // Rear wheel
  const rearWheel = buildWheel(darkMat, metalMat);
  rearWheel.position.copy(rearAxle);

  // Steering fork + handlebars + front wheel (pivots around head tube)
  const steerPivot = new THREE.Group();
  steerPivot.position.set(0, 0.82, 0.40);
  const forkParts = [];
  addRod(forkParts, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.16, 0.03), 0.02);
  addRod(forkParts, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -(0.82 - WHEEL_RADIUS), 0.18), 0.02);
  addRod(forkParts, new THREE.Vector3(-0.30, 0.16, 0.03), new THREE.Vector3(0.30, 0.16, 0.03), 0.018);
  const forkMesh = new THREE.Mesh(mergeGeometries(forkParts, false), frameMat);
  forkParts.forEach(g => g.dispose());

  const gripParts = [
    transformed(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 4, 1, true), new THREE.Vector3(-0.26, 0.16, 0.03), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2)),
    transformed(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 4, 1, true), new THREE.Vector3(0.26, 0.16, 0.03), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2)),
  ];
  const grips = new THREE.Mesh(mergeGeometries(gripParts, false), darkMat);
  gripParts.forEach(g => g.dispose());

  const lamp = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.036, 0),
    new THREE.MeshBasicMaterial({color: 0xfff3c4, toneMapped: false})
  );
  lamp.position.set(0, 0.08, 0.09);

  const frontWheel = buildWheel(darkMat, metalMat);
  frontWheel.position.set(0, -(0.82 - WHEEL_RADIUS), 0.18);

  steerPivot.add(forkMesh, grips, lamp, frontWheel);
  root.add(frameMesh, trimMesh, kickstand, rearWheel, steerPivot);

  return {
    group: root,
    rearWheel,
    frontWheel,
    steerPivot,
    kickstand,
    spin(distanceDelta) {
      const angle = distanceDelta / WHEEL_RADIUS;
      rearWheel.rotation.x += angle;
      frontWheel.rotation.x += angle;
    },
    setSteer(steerAngle) {
      steerPivot.rotation.y = THREE.MathUtils.clamp(steerAngle, -0.45, 0.45);
    },
    dispose() {
      root.traverse(obj => {
        if (obj.isMesh) {
          obj.geometry?.dispose?.();
          obj.material?.dispose?.();
        }
      });
    },
  };
}

export function pickBicycleSpots(count = DEFAULT_BIKE_COUNT, random = Math.random) {
  const clamped = Math.max(1, Math.min(count, BICYCLE_SPAWN_SPOTS.length));
  // Keep spot 0 (Palm Avenue near main spawn) and randomly sample the rest across campus.
  const rest = BICYCLE_SPAWN_SPOTS.slice(1);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [BICYCLE_SPAWN_SPOTS[0], ...rest.slice(0, clamped - 1)];
}

export class CampusBicycles {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'Campus_Rideable_Bicycles';
    this.bikes = [];
    this.activeBike = null;
    this.speed = 0;
    this.steer = 0;
  }

  place(parent, groundAt, {count = DEFAULT_BIKE_COUNT, random = Math.random} = {}) {
    this.clear();
    const spots = pickBicycleSpots(count, random);
    for (const [i, spot] of spots.entries()) {
      const bike = createBicycleMesh(FRAME_COLORS[i % FRAME_COLORS.length]);
      const y = floorAt(groundAt, spot.x, spot.z);
      bike.group.position.set(spot.x, y, spot.z);
      bike.group.rotation.y = spot.yaw + (random() - 0.5) * 0.6;
      bike.area = spot.area;
      bike.id = i;
      this.root.add(bike.group);
      this.bikes.push(bike);
    }
    if (parent && this.root.parent !== parent) parent.add(this.root);
    return this.bikes;
  }

  findNearest(point, radius = BIKE_MOUNT_RADIUS) {
    if (this.activeBike) return this.activeBike;
    let best = null;
    let bestDist = radius;
    for (const bike of this.bikes) {
      const dy = Math.abs(bike.group.position.y - point.y);
      if (dy > 1.8) continue;
      const dist = Math.hypot(bike.group.position.x - point.x, bike.group.position.z - point.z);
      if (dist < bestDist) {
        bestDist = dist;
        best = bike;
      }
    }
    return best;
  }

  mount(bike) {
    if (!bike || this.activeBike) return false;
    this.activeBike = bike;
    this.speed = 0;
    this.steer = 0;
    bike.kickstand.visible = false;
    return true;
  }

  dismount(groundAt) {
    if (!this.activeBike) return null;
    const bike = this.activeBike;
    const pos = bike.group.position;
    pos.y = floorAt(groundAt, pos.x, pos.z);
    bike.group.rotation.z = 0;
    bike.setSteer(0);
    bike.kickstand.visible = true;
    this.activeBike = null;
    this.speed = 0;
    this.steer = 0;
    return bike;
  }

  updateMounted(playerPos, avatarYaw, signedDistance, steerInput, dt) {
    const bike = this.activeBike;
    if (!bike) return;
    bike.group.position.copy(playerPos);
    bike.group.rotation.y = avatarYaw;
    this.steer = THREE.MathUtils.damp(this.steer, steerInput * 0.32, 9, dt);
    bike.setSteer(this.steer);
    bike.group.rotation.z = THREE.MathUtils.damp(bike.group.rotation.z, -this.steer * 0.45, 8, dt);
    bike.spin(signedDistance);
  }

  clear() {
    for (const bike of this.bikes) {
      this.root.remove(bike.group);
      bike.dispose();
    }
    this.bikes.length = 0;
    this.activeBike = null;
    this.speed = 0;
    this.steer = 0;
  }
}
