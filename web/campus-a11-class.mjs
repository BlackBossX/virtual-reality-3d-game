import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {exciseTrianglesInLocalBox} from './dj-party.js';
import {loadStageMan, createStageGuest} from './stage-crowd.js';

// Center of ground-floor Bay [0, +3.24] on A11's southeast front facade (clear of the A11 plaque at y=4.05m).
export const A11_DOOR_ORIGIN = new THREE.Vector3(-43.9531, 0, 66.3044);
export const A11_DOOR_YAW = 1.7861531568142834;

const BAY_HALF_W = 1.62;
const DOOR_HALF_W = 1.05;
const DOOR_HEIGHT = 2.55;
const BAY_TOP_Y = 3.28;
const FLOOR_Y = 0.08;
const CEIL_Y = 5.45;

// Lecture hall interior matching the A11 reference photo:
// Doorway opens at the front-left corner (x=0, z=0) right beside the mint-green stage column.
// Front teaching wall is at x = FRONT_WALL_X (+3.4), facing -X toward 5 tiered student desk rows.
const FRONT_WALL_X = 3.4;
const BACK_WALL_X = -16.4;
const LEFT_WALL_Z = -0.22;
const RIGHT_WALL_Z = -15.1;

function paintGeom(geometry, hex) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (geometry !== g) geometry.dispose();
  const c = new THREE.Color(hex);
  const colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function makeDoorSignTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#16352f';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#96d1c1';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('A11 · LECTURE HALL', 256, 48);
  ctx.fillStyle = '#96d1c1';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText('VR LESSON IN SESSION · ENTER', 256, 92);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeVrWhiteboardTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f6f8f6';
  ctx.fillRect(0, 0, 1024, 384);
  ctx.strokeStyle = '#8b999c';
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 1012, 372);

  // Header
  ctx.fillStyle = '#0f3d56';
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.fillText('CSCI · VIRTUAL REALITY (VR) LESSON', 42, 66);
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(42, 82, 640, 5);

  // Left column: Key concepts
  ctx.fillStyle = '#1e293b';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText('1. Stereoscopic Vision (Left / Right Eye)', 42, 142);
  ctx.fillText('2. 6-DoF Head Tracking (Yaw · Pitch · Roll)', 42, 194);
  ctx.fillText('3. Field of View (FOV) & Low Latency (<20ms)', 42, 246);
  ctx.fillText('4. Spatial Audio & Immersive Presence', 42, 298);
  ctx.fillStyle = '#0f766e';
  ctx.font = '700 24px monospace';
  ctx.fillText('Stereo IPD ≈ 64 mm  |  Target: 60–90 FPS', 42, 346);

  // Right diagram: Headset & binocular eye cones
  ctx.strokeStyle = '#0f3d56';
  ctx.lineWidth = 4;
  ctx.strokeRect(720, 120, 240, 120);
  ctx.fillStyle = '#dbeafe';
  ctx.fillRect(736, 140, 92, 80);
  ctx.fillRect(852, 140, 92, 80);
  ctx.strokeStyle = '#1d4ed8';
  ctx.strokeRect(736, 140, 92, 80);
  ctx.strokeRect(852, 140, 92, 80);
  ctx.fillStyle = '#1e3a8a';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('L EYE', 782, 188);
  ctx.fillText('R EYE', 898, 188);
  ctx.fillStyle = '#0f3d56';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('Side-by-Side Stereo HMD', 840, 276);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeVrProjectionSlideTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  // Subtle light projected slide look on off-white wall (matching the photo's projector aesthetic)
  ctx.fillStyle = '#d4dde4';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#16354d';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText('Why Virtual Reality?', 26, 62);
  ctx.fillStyle = '#0f766e';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText('Architecture, Stereo & Immersion', 26, 98);
  ctx.fillStyle = '#334155';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('• Dual eye cameras create real depth perception', 26, 146);
  ctx.fillText('• Gyroscope + accelerometer track head rotation', 26, 178);
  ctx.fillText('• High frame rate prevents VR motion sickness', 26, 210);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBannerRollupTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#181c2e';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#5c4ce6';
  ctx.fillRect(0, 0, 256, 70);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VR LAB', 128, 45);
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText('Building,', 128, 170);
  ctx.fillText('Learning,', 128, 212);
  ctx.fillText('and', 128, 254);
  ctx.fillText('Exploring', 128, 296);
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('Virtual Reality', 128, 344);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildFemaleTeacherAccessories() {
  const parts = [];
  const add = (geom, hex, x, y, z, rx = 0, ry = 0, rz = 0) => {
    if (rx) geom.rotateX(rx);
    if (ry) geom.rotateY(ry);
    if (rz) geom.rotateZ(rz);
    geom.translate(x, y, z);
    parts.push(paintGeom(geom, hex));
  };

  // Wavy shoulder-length brown hair framing crown, sides, and back of head (1:1 metre rig.root space)
  const hairDark = 0x4b3126;
  const hairMid = 0x624234;
  add(new THREE.SphereGeometry(0.165, 10, 8).scale(1.12, 0.92, 1.08), hairMid, 0, 1.74, -0.02);
  add(new THREE.SphereGeometry(0.155, 10, 8).scale(1.18, 1.28, 0.85), hairDark, 0, 1.60, -0.10);
  for (const side of [-1, 1]) {
    // Cascading side waves down to shoulders
    add(new THREE.SphereGeometry(0.085, 8, 6).scale(0.82, 1.25, 0.95), hairMid, side * 0.145, 1.69, 0.01);
    add(new THREE.SphereGeometry(0.082, 8, 6).scale(0.88, 1.25, 0.95), hairDark, side * 0.165, 1.56, -0.01);
    add(new THREE.SphereGeometry(0.075, 8, 6).scale(0.95, 0.9, 0.95), hairMid, side * 0.155, 1.46, 0.02);
  }

  // Dark rectangular glasses frames + bridge
  const frameHex = 0x241813;
  const lensHex = 0xdbeafe;
  for (const side of [-1, 1]) {
    add(new THREE.BoxGeometry(0.072, 0.012, 0.014), frameHex, side * 0.048, 1.692, 0.142);
    add(new THREE.BoxGeometry(0.072, 0.012, 0.014), frameHex, side * 0.048, 1.644, 0.142);
    add(new THREE.BoxGeometry(0.012, 0.056, 0.014), frameHex, side * 0.082, 1.668, 0.142);
    add(new THREE.BoxGeometry(0.012, 0.056, 0.014), frameHex, side * 0.014, 1.668, 0.142);
    add(new THREE.BoxGeometry(0.058, 0.038, 0.006), lensHex, side * 0.048, 1.668, 0.138);
  }
  add(new THREE.BoxGeometry(0.028, 0.010, 0.014), frameHex, 0, 1.674, 0.142);

  // Blue teaching tablet held in left hand
  add(new THREE.BoxGeometry(0.24, 0.31, 0.022), 0x2f5b82, 0.21, 1.19, 0.24, -0.35, -0.42, 0.28);
  add(new THREE.BoxGeometry(0.21, 0.27, 0.006), 0xe2eef8, 0.21, 1.19, 0.227, -0.35, -0.42, 0.28);

  const mesh = new THREE.Mesh(
    mergeGeometries(parts, false),
    new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.65, metalness: 0.08})
  );
  mesh.name = 'A11_Female_Teacher_Style';
  parts.forEach(g => g.dispose());
  return mesh;
}

// Teacher + 12 seated students in the tiered lecture hall rows facing +X (yaw = Math.PI/2)
const STUDENT_SHIRTS = [0x1c2536, 0x6b222a, 0xe8ece8, 0x204d4a, 0x2b3a67, 0x3a4738, 0x4b2e5e, 0x24262b];
const STUDENT_PANTS = [0x1b2029, 0x262220, 0x1e2c3a, 0x3b332b];

export class CampusA11Class {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'A11_VR_Lecture_Hall';
    this.group.position.copy(A11_DOOR_ORIGIN);
    this.group.rotation.y = A11_DOOR_YAW;
    this.colliders = [];
    this.grounds = [];
    this.actors = [];
    this.playerSeats = [];
    this.isInside = false;
    this.actorsLoaded = false;
    this.loadingActors = false;
    this.retryAt = 0;
    this.actorElapsed = 0;
    this._localPos = new THREE.Vector3();
  }

  place(scene, campusRoot) {
    scene.add(this.group);
    this.group.updateMatrixWorld(true);

    // Cut ground-floor Bay [0, +3.24] on A11's front southeast wall cleanly
    const worldToLocal = this.group.matrixWorld.clone().invert();
    if (campusRoot) {
      campusRoot.traverse(obj => {
        if (!obj.isMesh) return;
        const name = obj.name || '';
        const parentName = obj.parent?.name || '';
        if (name === 'Repo_A11' || parentName === 'Repo_A11' || /^IT_Hall_matched_to_ICT_centre/.test(name)) {
          exciseTrianglesInLocalBox(obj, worldToLocal, mid =>
            Math.abs(mid.x) < BAY_HALF_W + 0.08 && mid.y > 0.10 && mid.y < 3.30 && Math.abs(mid.z) < 0.65
          );
        } else if (/^NearDetail__Repo_A11__/.test(name)) {
          exciseTrianglesInLocalBox(obj, worldToLocal, mid =>
            Math.abs(mid.x) < BAY_HALF_W + 0.08 && mid.y > 0.05 && mid.y < 2.65 && Math.abs(mid.z) < 0.85
          );
        }
      });
    }

    this._buildLectureHall();
    this.group.updateMatrixWorld(true);
    this._buildPlayerSeats();
  }

  _buildPlayerSeats() {
    this.playerSeats = [];
    const originWorld = this.group.localToWorld(new THREE.Vector3(0, 0, 0));
    const frontWorld = this.group.localToWorld(new THREE.Vector3(1, 0, 0)).sub(originWorld);
    const seatYaw = Math.atan2(-frontWorld.x, -frontWorld.z);
    for (let row = 0; row < 5; row++) {
      const tierFloorY = FLOOR_Y + row * 0.18;
      const rowX = -2.4 - row * 2.55;
      const zs = row < 4 ? [-3.9, -6.7, -9.7, -12.7] : [-3.9, -6.0, -8.2, -10.4, -12.7];
      for (const sz of zs) {
        const position = this.group.localToWorld(new THREE.Vector3(rowX - 0.30, tierFloorY, sz));
        this.playerSeats.push({position, yaw: seatYaw, row, kind: 'a11'});
      }
    }
  }

  findAvailableSeat(worldPoint, players = [], selfId = null) {
    if (!this.playerSeats.length || !this.containsPoint(worldPoint)) return null;
    let best = null, bestDist = 2.6;
    for (const seat of this.playerSeats) {
      const dy = Math.abs(worldPoint.y - seat.position.y);
      if (dy > 1.1) continue;
      const dist = Math.hypot(worldPoint.x - seat.position.x, worldPoint.z - seat.position.z);
      if (dist > bestDist) continue;
      const occupied = Array.isArray(players) && players.some(p =>
        p && p.id !== selfId && p.connected !== false && p.pose &&
        Math.hypot(p.pose.x - seat.position.x, p.pose.z - seat.position.z) < 0.75
      );
      if (occupied) continue;
      best = seat;
      bestDist = dist;
    }
    return best;
  }

  _buildLectureHall() {
    const solidParts = [];
    const groundParts = [];
    const glowParts = [];

    const addSolid = (w, h, d, x, y, z, color, ry = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (ry) g.rotateY(ry);
      g.translate(x, y, z);
      solidParts.push(paintGeom(g, color));
    };
    const addGround = (w, h, d, x, y, z, color) => {
      groundParts.push(paintGeom(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color));
    };
    const addGlow = (w, h, d, x, y, z, color) => {
      glowParts.push(paintGeom(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color));
    };

    const creamWall = 0xecebe3;
    const mintWall = 0x96d1c1;
    const mahogany = 0x5c2419;
    const deskCream = 0xddd5a8;
    const steelDark = 0x262b30;
    const ceilingWhite = 0xf2f2ec;

    // Exterior bay infill flanking the 2.10 m × 2.55 m doorway
    const jambW = BAY_HALF_W - DOOR_HALF_W;
    addSolid(jambW, BAY_TOP_Y - 0.06, 0.22, -(DOOR_HALF_W + jambW / 2), (BAY_TOP_Y + 0.06) / 2, -0.06, 0xdfe2d8);
    addSolid(jambW, BAY_TOP_Y - 0.06, 0.22, (DOOR_HALF_W + jambW / 2), (BAY_TOP_Y + 0.06) / 2, -0.06, 0xdfe2d8);
    addSolid(DOOR_HALF_W * 2, BAY_TOP_Y - DOOR_HEIGHT, 0.22, 0, (BAY_TOP_Y + DOOR_HEIGHT) / 2, -0.06, 0xdfe2d8);

    // Door frame + open door leaf tucked beside the front-left mint column (matching the arrow in the photo)
    addSolid(0.12, DOOR_HEIGHT, 0.34, -DOOR_HALF_W, DOOR_HEIGHT / 2, -0.04, 0x2c3638);
    addSolid(0.12, DOOR_HEIGHT, 0.34, DOOR_HALF_W, DOOR_HEIGHT / 2, -0.04, 0x2c3638);
    addSolid(DOOR_HALF_W * 2 + 0.24, 0.12, 0.36, 0, DOOR_HEIGHT + 0.03, -0.04, 0x2c3638);
    addSolid(0.92, 2.38, 0.07, -1.16, 1.27, 0.42, 0x3b2f2a, 1.15);

    // Interior lecture hall walls & ceiling
    const roomLenX = FRONT_WALL_X - BACK_WALL_X; // 19.8 m
    const midX = (FRONT_WALL_X + BACK_WALL_X) / 2;
    const roomSpanZ = LEFT_WALL_Z - RIGHT_WALL_Z; // 14.88 m
    const midZ = (LEFT_WALL_Z + RIGHT_WALL_Z) / 2;

    // Left wall (z = LEFT_WALL_Z, split around doorway at x ∈ [-1.05, +1.05])
    const leftBackW = -DOOR_HALF_W - BACK_WALL_X;
    const leftFrontW = FRONT_WALL_X - DOOR_HALF_W;
    addSolid(leftBackW, CEIL_Y, 0.22, BACK_WALL_X + leftBackW / 2, CEIL_Y / 2, LEFT_WALL_Z, creamWall);
    addSolid(leftFrontW, CEIL_Y, 0.22, DOOR_HALF_W + leftFrontW / 2, CEIL_Y / 2, LEFT_WALL_Z, creamWall);
    addSolid(DOOR_HALF_W * 2, CEIL_Y - DOOR_HEIGHT, 0.22, 0, (CEIL_Y + DOOR_HEIGHT) / 2, LEFT_WALL_Z, creamWall);

    // Right wall, back wall, and front wall
    addSolid(roomLenX + 0.4, CEIL_Y, 0.22, midX, CEIL_Y / 2, RIGHT_WALL_Z, creamWall);
    addSolid(0.22, CEIL_Y, roomSpanZ + 0.4, BACK_WALL_X, CEIL_Y / 2, midZ, creamWall);
    addSolid(0.22, CEIL_Y, roomSpanZ + 0.4, FRONT_WALL_X, CEIL_Y / 2, midZ, creamWall);

    // Signature mint-green teaching alcove & flanking columns on the front wall (matching the photo!)
    addSolid(0.12, CEIL_Y, 6.8, FRONT_WALL_X - 0.14, CEIL_Y / 2, midZ, mintWall);
    addSolid(0.55, CEIL_Y, 0.55, FRONT_WALL_X - 0.35, CEIL_Y / 2, midZ + 3.45, mintWall);
    addSolid(0.55, CEIL_Y, 0.55, FRONT_WALL_X - 0.35, CEIL_Y / 2, midZ - 3.45, mintWall);

    // Ceiling & structural cross-beams + glowing square LED light panels + white hanging ceiling fans
    addSolid(roomLenX + 0.4, 0.20, roomSpanZ + 0.4, midX, CEIL_Y + 0.08, midZ, ceilingWhite);
    for (const bx of [-12, -6, 0]) {
      addSolid(0.45, 0.48, roomSpanZ, bx, CEIL_Y - 0.24, midZ, 0xe4e5de);
    }
    for (const lx of [-11, -5, 0.5]) {
      for (const lz of [-3.6, -7.6, -11.6]) {
        addGlow(1.1, 0.04, 1.1, lx, CEIL_Y - 0.03, lz, 0xf8fbff);
      }
    }
    // Ceiling fan downrods + blades
    for (const fx of [-9, -3]) {
      for (const fz of [-4.2, -11.0]) {
        addSolid(0.05, 0.85, 0.05, fx, CEIL_Y - 0.45, fz, 0xeef1ee);
        addSolid(1.25, 0.03, 0.14, fx, CEIL_Y - 0.86, fz, 0xf6f7f4);
        addSolid(0.14, 0.03, 1.25, fx, CEIL_Y - 0.86, fz, 0xf6f7f4);
      }
    }

    // Ceiling-mounted overhead projector aimed toward the front whiteboard
    addSolid(0.06, 0.65, 0.06, FRONT_WALL_X - 2.4, CEIL_Y - 0.35, midZ, 0x333a40);
    addSolid(0.42, 0.16, 0.48, FRONT_WALL_X - 2.4, CEIL_Y - 0.72, midZ, 0x20262b);

    // Raised wooden dais & iconic dark-mahogany lecturer's desk + laptop/mic box
    addGround(2.8, 0.22, 6.6, FRONT_WALL_X - 1.5, FLOOR_Y + 0.11, midZ, 0xbdb7a5);
    addSolid(0.95, 1.02, 5.2, FRONT_WALL_X - 2.2, FLOOR_Y + 0.22 + 0.51, midZ, mahogany);
    addSolid(0.45, 0.32, 0.62, FRONT_WALL_X - 2.15, FLOOR_Y + 0.22 + 1.18, midZ + 1.05, 0x7e8a92); // lectern console
    addSolid(0.32, 0.03, 0.42, FRONT_WALL_X - 2.15, FLOOR_Y + 0.22 + 1.04, midZ + 2.05, 0x1c2228); // laptop

    // Main front-aisle flat floor + threshold walkway + 5 stepped/tiered student rows
    addGround(2.8, 0.085, 2.8, 0, 0.0425, 0.95, 0xc7c2b2);
    addGround(roomLenX, FLOOR_Y, roomSpanZ + 0.5, midX, FLOOR_Y / 2, midZ + 0.1, 0xd8d3c2);

    this.studentSeats = [];
    for (let row = 0; row < 5; row++) {
      const tierRise = row * 0.18;
      const tierFloorY = FLOOR_Y + tierRise;
      const rowX = -2.4 - row * 2.55;
      // Stepped concrete tier across the seating zone (leaving front-left walking aisle at z ∈ [-0.4, -2.5])
      if (row > 0) {
        addGround(2.55, tierRise, 11.8, rowX - 0.25, FLOOR_Y + tierRise / 2, -8.8, 0xd2ccb9);
      }
      // Long cream-yellow lecture desk row with modesty panel & white power-socket boxes
      const deskX = rowX + 0.45;
      addSolid(0.62, 0.05, 11.0, deskX, tierFloorY + 0.76, -8.8, deskCream);
      addSolid(0.05, 0.52, 11.0, deskX + 0.28, tierFloorY + 0.50, -8.8, 0xc8c098);
      for (const lz of [-3.6, -6.2, -8.8, -11.4, -13.8]) {
        addSolid(0.06, 0.76, 0.06, deskX, tierFloorY + 0.38, lz, steelDark);
        addSolid(0.12, 0.07, 0.24, deskX + 0.16, tierFloorY + 0.81, lz + 0.7, 0xf2f4f5);
      }
      // Continuous bench seat behind each desk
      addSolid(0.38, 0.05, 11.0, rowX - 0.32, tierFloorY + 0.45, -8.8, 0xbab38c);
      // Record student seating spots for rows 0..3
      if (row < 4) {
        for (const sz of [-5.2, -8.2, -11.2]) {
          this.studentSeats.push({x: rowX - 0.30, y: tierFloorY, z: sz});
        }
      }
    }

    const structure = new THREE.Mesh(
      mergeGeometries(solidParts),
      new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.82, metalness: 0.08})
    );
    structure.name = 'A11_Classroom_Structure';
    solidParts.forEach(g => g.dispose());
    this.group.add(structure);
    this.colliders.push(structure);

    const floorMesh = new THREE.Mesh(
      mergeGeometries(groundParts),
      new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.9})
    );
    floorMesh.name = 'A11_Classroom_Floor';
    groundParts.forEach(g => g.dispose());
    this.group.add(floorMesh);
    this.grounds.push(floorMesh);

    const lightsMesh = new THREE.Mesh(
      mergeGeometries(glowParts),
      new THREE.MeshBasicMaterial({vertexColors: true, toneMapped: false})
    );
    glowParts.forEach(g => g.dispose());
    this.group.add(lightsMesh);

    // Wide VR Lesson Whiteboard behind the teacher (facing -X toward students)
    const boardTex = makeVrWhiteboardTexture();
    if (boardTex) {
      const board = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 2.05),
        new THREE.MeshBasicMaterial({map: boardTex, toneMapped: false})
      );
      board.position.set(FRONT_WALL_X - 0.22, 2.55, midZ);
      board.rotation.y = -Math.PI / 2;
      this.group.add(board);
    }

    // Two flanking projected VR Lesson slides on the left & right white walls (matching photo!)
    const slideTex = makeVrProjectionSlideTexture();
    if (slideTex) {
      for (const sz of [-2.3, -12.9]) {
        const slide = new THREE.Mesh(
          new THREE.PlaneGeometry(3.2, 1.6),
          new THREE.MeshBasicMaterial({map: slideTex, toneMapped: false})
        );
        slide.position.set(FRONT_WALL_X - 0.14, 2.85, sz);
        slide.rotation.y = -Math.PI / 2;
        this.group.add(slide);
      }
    }

    // Two standing dark roll-up VR Lab banners flanking the stage (matching the two dark banners in the photo!)
    const bannerTex = makeBannerRollupTexture();
    if (bannerTex) {
      for (const bz of [-2.4, -12.6]) {
        const banner = new THREE.Mesh(
          new THREE.PlaneGeometry(0.9, 1.85),
          new THREE.MeshBasicMaterial({map: bannerTex, toneMapped: false, side: THREE.DoubleSide})
        );
        banner.position.set(FRONT_WALL_X - 0.85, FLOOR_Y + 0.96, bz);
        banner.rotation.y = -Math.PI / 2;
        this.group.add(banner);
      }
    }

    // Exterior door sign
    const doorSignTex = makeDoorSignTexture();
    if (doorSignTex) {
      const doorSign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.95, 0.48),
        new THREE.MeshBasicMaterial({map: doorSignTex, toneMapped: false})
      );
      doorSign.position.set(0, 2.84, 0.08);
      this.group.add(doorSign);
    }
  }

  async _loadClassActors() {
    if (this.loadingActors || this.actorsLoaded) return;
    this.loadingActors = true;
    try {
      const manGltf = await loadStageMan();
      const midZ = (LEFT_WALL_Z + RIGHT_WALL_Z) / 2;

      const addPerson = (index, x, y, z, yaw, shirtHex, pantsHex, anim, opts = {}) => {
        const guest = createStageGuest(manGltf, index);
        const shirt = new THREE.Color(shirtHex);
        const pants = new THREE.Color(pantsHex);
        const hair = opts.hairHex ? new THREE.Color(opts.hairHex) : null;
        const socks = opts.socksHex ? new THREE.Color(opts.socksHex) : null;
        guest.rig.root.traverse(node => {
          if (!node.isSkinnedMesh) return;
          const colors = node.geometry.attributes.color;
          for (const range of manGltf.clothingRanges) {
            const shade = range.material === 'Shirt' ? shirt
              : range.material === 'Pants' ? pants
              : range.material === 'Hair' && hair ? hair
              : range.material === 'Socks' && socks ? socks
              : null;
            if (!shade) continue;
            for (let i = range.start; i < range.start + range.count; i++) {
              colors.setXYZ(i, shade.r, shade.g, shade.b);
            }
          }
          colors.needsUpdate = true;
        });
        if (opts.femaleTeacher) {
          guest.rig.root.scale.set(0.88, 0.94, 0.88);
          guest.rig.root.add(buildFemaleTeacherAccessories());
        }
        guest.rig.root.position.set(x, y, z);
        guest.rig.root.rotation.y = yaw;
        guest.rig.setAnimation(anim);
        for (let i = 0; i < 6; i++) guest.rig.mixer.update(0.05);
        this.group.add(guest.rig.root);
        this.actors.push({guest, isTeacher: anim === 'Wave'});
      };

      // 1. Female VR Teacher behind the mahogany desk: wavy brown hair, glasses, grey cardigan, blue jeans, blue tablet
      addPerson(80, FRONT_WALL_X - 1.15, FLOOR_Y + 0.22, midZ, -Math.PI / 2, 0xcfd3d8, 0x53769c, 'Wave', {
        hairHex: 0x52362a,
        socksHex: 0xb8bcc2,
        femaleTeacher: true,
      });

      // 2. 12 Seated students studying the VR lesson across the tiered lecture desks
      for (const [idx, seat] of this.studentSeats.entries()) {
        addPerson(
          81 + idx,
          seat.x,
          seat.y,
          seat.z,
          Math.PI / 2 + ((idx % 3) - 1) * 0.08,
          STUDENT_SHIRTS[idx % STUDENT_SHIRTS.length],
          STUDENT_PANTS[idx % STUDENT_PANTS.length],
          'Sit'
        );
      }

      this.actorsLoaded = true;
    } catch (error) {
      console.warn('A11 VR classroom actors could not load.', error);
      this.retryAt = performance.now() + 15000;
    } finally {
      this.loadingActors = false;
    }
  }

  containsPoint(worldPoint) {
    this._localPos.copy(worldPoint);
    this.group.worldToLocal(this._localPos);
    return (
      this._localPos.x <= FRONT_WALL_X + 0.25 &&
      this._localPos.x >= BACK_WALL_X - 0.25 &&
      this._localPos.z <= -0.05 &&
      this._localPos.z >= RIGHT_WALL_Z - 0.25 &&
      this._localPos.y >= -0.5 &&
      this._localPos.y <= CEIL_Y + 0.6
    );
  }

  update(time, dt, player, active) {
    this.isInside = this.containsPoint(player);
    this._localPos.copy(player);
    this.group.worldToLocal(this._localPos);
    const doorDist = Math.hypot(this._localPos.x, this._localPos.z);

    if ((this.isInside || doorDist < 55) && !this.actorsLoaded && time >= this.retryAt) {
      this._loadClassActors();
    }

    const visible = this.isInside || doorDist < 24;
    for (const actor of this.actors) actor.guest.rig.root.visible = visible;
    if (!active || !visible || !this.actors.length) return;

    this.actorElapsed += dt;
    const interval = this.isInside ? 1 / 20 : 1 / 10;
    if (this.actorElapsed < interval) return;
    const step = Math.min(this.actorElapsed, 0.12);
    this.actorElapsed = 0;
    for (const actor of this.actors) {
      actor.guest.rig.mixer.update(step * (actor.isTeacher ? 0.55 : 0.25));
    }
  }
}
