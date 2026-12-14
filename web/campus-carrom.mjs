import * as THREE from 'three';
import {cutWallOpening} from './campus-theatre.mjs?v=carrom-board-view-4';

export const CANTEEN_DOOR_ORIGIN = new THREE.Vector3(-73.52, -1.28, 56);
export const CANTEEN_DOOR_YAW = Math.atan2(0.9927002168558038, -0.12060795767460816);
export const CARROM_TABLE_CENTER = new THREE.Vector3(-78.68, -0.425, 56.63);
export const CANTEEN_FLOOR_Y = -1.28;

const DOOR_HALF_WIDTH = 1.12;
const DOOR_TOP = 2.45;
const ROOM_HALF_WIDTH = 7.25;
const ROOM_BACK = -10.8;
const TABLE_LOCAL = new THREE.Vector3(0, 0, -5.2);
const BOARD_HALF = 1.08;
const TOKEN_RADIUS = 0.067;
const STRIKER_RADIUS = 0.085;
const POCKET_RADIUS = 0.13;
const FIXED_STEP = 1 / 60;
const clamp = THREE.MathUtils.clamp;

function makeTokens() {
  const tokens = [{x: 0, z: 0.73, vx: 0, vz: 0, pocketed: false}];
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    tokens.push({
      x: Math.cos(angle) * 0.22,
      z: Math.sin(angle) * 0.22,
      vx: 0,
      vz: 0,
      pocketed: false,
    });
  }
  tokens.push({x: 0, z: 0, vx: 0, vz: 0, pocketed: false});
  return tokens;
}

function sideFor(mode, index) {
  return mode === 2 ? index * 2 : index;
}

function defaultAim(mode, index) {
  switch (sideFor(mode, index)) {
    case 0: return -Math.PI / 2;
    case 1: return 0;
    case 2: return Math.PI / 2;
    default: return Math.PI;
  }
}

function strikerStart(state, index = state.turn) {
  switch (sideFor(state.mode, index)) {
    case 0: return {x: 0, z: BOARD_HALF * 0.7};
    case 1: return {x: -BOARD_HALF * 0.7, z: 0};
    case 2: return {x: 0, z: -BOARD_HALF * 0.7};
    default: return {x: BOARD_HALF * 0.7, z: 0};
  }
}

function allStopped(tokens) {
  return tokens.every(token => token.pocketed || Math.hypot(token.vx, token.vz) < 0.025);
}

function pocketedAt(token) {
  return [-1, 1].some(x => [-1, 1].some(z =>
    Math.hypot(token.x - x * 0.93, token.z - z * 0.93) < POCKET_RADIUS));
}

function stepPhysics(state, dt) {
  if (!state?.started || !state.tokens?.some(token => Math.hypot(token.vx, token.vz) > 0)) return false;
  const stepCount = Math.max(1, Math.ceil(dt / FIXED_STEP));
  const step = dt / stepCount;
  let changed = false;
  for (let frame = 0; frame < stepCount; frame++) {
    for (let i = 0; i < state.tokens.length; i++) {
      const token = state.tokens[i];
      if (token.pocketed) continue;
      token.x += token.vx * step;
      token.z += token.vz * step;
      token.vx *= Math.pow(0.984, step * 60);
      token.vz *= Math.pow(0.984, step * 60);
      if (Math.hypot(token.vx, token.vz) < 0.025) token.vx = token.vz = 0;
      if (i > 0 && pocketedAt(token)) {
        token.pocketed = true;
        token.vx = token.vz = 0;
        const scoreSlot = state.mode === 4 ? state.lastShooter % 2 : state.lastShooter;
        state.scores[scoreSlot] = Math.min(9, state.scores[scoreSlot] + 1);
        changed = true;
        continue;
      }
      const limit = BOARD_HALF - (i === 0 ? STRIKER_RADIUS : TOKEN_RADIUS);
      if (token.x < -limit || token.x > limit) {
        token.x = clamp(token.x, -limit, limit);
        token.vx *= -0.82;
      }
      if (token.z < -limit || token.z > limit) {
        token.z = clamp(token.z, -limit, limit);
        token.vz *= -0.82;
      }
    }

    for (let a = 0; a < state.tokens.length; a++) {
      const first = state.tokens[a];
      if (first.pocketed) continue;
      for (let b = a + 1; b < state.tokens.length; b++) {
        const second = state.tokens[b];
        if (second.pocketed) continue;
        let dx = second.x - first.x, dz = second.z - first.z;
        const distance = Math.hypot(dx, dz);
        const minimum = (a === 0 ? STRIKER_RADIUS : TOKEN_RADIUS) +
          (b === 0 ? STRIKER_RADIUS : TOKEN_RADIUS);
        if (distance >= minimum) continue;
        if (distance < 1e-5) {
          dx = minimum;
          dz = 0;
        }
        const normalX = dx / Math.max(distance, 1e-5);
        const normalZ = dz / Math.max(distance, 1e-5);
        const overlap = minimum - distance;
        first.x -= normalX * overlap / 2;
        first.z -= normalZ * overlap / 2;
        second.x += normalX * overlap / 2;
        second.z += normalZ * overlap / 2;
        const relative = (second.vx - first.vx) * normalX + (second.vz - first.vz) * normalZ;
        if (relative < 0) {
          first.vx += relative * normalX;
          first.vz += relative * normalZ;
          second.vx -= relative * normalX;
          second.vz -= relative * normalZ;
        }
      }
    }
  }
  if (allStopped(state.tokens)) {
    const start = strikerStart(state);
    Object.assign(state.tokens[0], start, {vx: 0, vz: 0, pocketed: false});
    state.moving = false;
  } else {
    state.moving = true;
  }
  return changed || state.moving;
}

export class CampusCarrom {
  constructor() {
    this.root = null;
    this.canteenMeshes = [];
    this.collisionMeshes = [];
    this.meshList = null;
    this.scene = null;
    this._sceneVisibility = null;
    this._rootVisibility = null;
    this.grounds = [];
    this.state = null;
    this.viewCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
    this.nearby = false;
    this.inside = false;
    this.isBoardView = false;
    this._boardViewVisibility = null;
    this._boardViewBackground = null;
    this._boardViewFog = null;
    this._boardViewTarget = new THREE.Vector3();
    this._boardViewCenter = new THREE.Vector3();
    this.viewCameraLeft = this.viewCamera.clone();
    this.viewCameraRight = this.viewCamera.clone();
    this.angle = -Math.PI / 2;
    this.power = 0.58;
    this._timeSinceSync = 0;
    this._wasMoving = false;
  }

  place(scene, campusRoot, meshes, grounds) {
    const canteenMeshes = [];
    campusRoot.traverse(object => {
      if (!object.isMesh || !/canteen/i.test(object.name)) return;
      const bounds = new THREE.Box3().setFromObject(object);
      if (bounds.max.x < -95 || bounds.min.x > -68 || bounds.max.z < 44 || bounds.min.z > 70) return;
      canteenMeshes.push(object);
    });
    if (!canteenMeshes.length) throw new Error('The base canteen facade was not found in the campus model');

    const entry = new THREE.Group();
    entry.position.copy(CANTEEN_DOOR_ORIGIN);
    entry.rotation.y = CANTEEN_DOOR_YAW;
    campusRoot.add(entry);
    entry.updateWorldMatrix(true, true);
    const worldToDoor = entry.matrixWorld.clone().invert();
    const entryWorldMatrix = entry.matrixWorld.clone();
    entry.removeFromParent();
    scene.add(entry);
    entryWorldMatrix.decompose(entry.position, entry.quaternion, entry.scale);
    entry.updateWorldMatrix(true, true);
    let removed = 0;
    for (const mesh of canteenMeshes) {
      const bounds = new THREE.Box3().setFromObject(mesh);
      if (bounds.max.x < -74.2 || bounds.min.x > -72.8
        || bounds.max.z < 53.1 || bounds.min.z > 58.9
        || bounds.max.y < CANTEEN_FLOOR_Y - 0.1 || bounds.min.y > CANTEEN_FLOOR_Y + DOOR_TOP) continue;
      removed += cutWallOpening(mesh, worldToDoor, {
        halfWidth: DOOR_HALF_WIDTH,
        bottom: 0.08,
        top: DOOR_TOP,
        minZ: -0.2,
        maxZ: 0.2,
        required: false,
      });
    }
    if (!removed) throw new Error('Could not cut a walk-in opening in the base canteen facade');

    this.canteenMeshes = canteenMeshes;
    this.meshList = meshes;
    this.scene = scene;
    this.root = entry;
    this.grounds = grounds;
    this.createRoom(entry);
    this.createDoorFrame(entry);
    for (const mesh of this.collisionMeshes) meshes.push(mesh);
    return this;
  }

  createRoom(entry) {
    const wall = new THREE.MeshStandardMaterial({color: 0x7d6654, roughness: 0.94});
    const trim = new THREE.MeshStandardMaterial({color: 0xc98d5d, roughness: 0.82});
    const floorMaterial = new THREE.MeshStandardMaterial({color: 0x927c66, roughness: 0.96});
    const tableWood = new THREE.MeshStandardMaterial({color: 0x613b24, roughness: 0.74});
    const boardMaterial = new THREE.MeshStandardMaterial({color: 0x8f603d, roughness: 0.84});
    const ink = new THREE.MeshStandardMaterial({color: 0x9b402e, roughness: 0.8});
    const darkCoin = new THREE.MeshStandardMaterial({color: 0x39251d, roughness: 0.45});
    const lightCoin = new THREE.MeshBasicMaterial({color: 0xfffdf5});
    const strikerMaterial = new THREE.MeshBasicMaterial({color: 0xf5a623});
    const addBox = (name, dimensions, position, material, {collider = true} = {}) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...dimensions), material);
      mesh.position.set(...position);
      mesh.name = name;
      entry.add(mesh);
      if (collider) this.collisionMeshes.push(mesh);
      return mesh;
    };

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HALF_WIDTH * 2, -ROOM_BACK),
      floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.012, ROOM_BACK / 2);
    floor.name = 'Base canteen carrom room floor';
    entry.add(floor);
    this.grounds.push(floor);

    const wallHeight = 2.8;
    for (const x of [-ROOM_HALF_WIDTH, ROOM_HALF_WIDTH]) {
      addBox('Base canteen carrom room side wall', [0.18, wallHeight, -ROOM_BACK],
        [x, wallHeight / 2, ROOM_BACK / 2], wall);
    }
    addBox('Base canteen carrom room rear wall', [ROOM_HALF_WIDTH * 2, wallHeight, 0.18],
      [0, wallHeight / 2, ROOM_BACK], wall);
    for (const x of [-ROOM_HALF_WIDTH / 2 - DOOR_HALF_WIDTH / 2,
      ROOM_HALF_WIDTH / 2 + DOOR_HALF_WIDTH / 2]) {
      addBox('Base canteen carrom room entrance return',
        [ROOM_HALF_WIDTH - DOOR_HALF_WIDTH, wallHeight, 0.18],
        [x, wallHeight / 2, -0.08], wall);
    }
    addBox('Base canteen carrom room entrance lintel', [DOOR_HALF_WIDTH * 2, 0.34, 0.18],
      [0, DOOR_TOP + 0.17, -0.08], wall);
    addBox('Base canteen carrom room ceiling', [ROOM_HALF_WIDTH * 2, 0.16, -ROOM_BACK],
      [0, wallHeight, ROOM_BACK / 2], wall);

    addBox('Carrom table base', [2.28, 0.68, 2.28],
      [TABLE_LOCAL.x, 0.4, TABLE_LOCAL.z], tableWood);
    this.boardSurface = addBox('Carrom board playing surface', [2.48, 0.1, 2.48],
      [TABLE_LOCAL.x, 0.79, TABLE_LOCAL.z], boardMaterial);
    this.pocketMeshes = [];
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        const pocket = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.012, 16), darkCoin);
        pocket.position.set(TABLE_LOCAL.x + x * 0.94, 0.847, TABLE_LOCAL.z + z * 0.94);
        pocket.name = 'Carrom pocket';
        entry.add(pocket);
        this.pocketMeshes.push(pocket);
      }
    }
    this.centerMark = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.38, 32), ink);
    this.centerMark.rotation.x = -Math.PI / 2;
    this.centerMark.position.set(TABLE_LOCAL.x, 0.846, TABLE_LOCAL.z);
    this.centerMark.name = 'Carrom board centre marking';
    entry.add(this.centerMark);

    const chairMaterial = new THREE.MeshStandardMaterial({color: 0x496a5c, roughness: 0.9});
    for (const [x, z] of [[0, 2.45], [-2.45, 0], [0, -2.45], [2.45, 0]]) {
      const outwardX = Math.sign(x), outwardZ = Math.sign(z);
      const backDimensions = outwardX
        ? [0.12, 0.88, 0.75]
        : [0.75, 0.88, 0.12];
      addBox('Carrom chair seat', [0.75, 0.16, 0.75],
        [TABLE_LOCAL.x + x, 0.48, TABLE_LOCAL.z + z], chairMaterial);
      addBox('Carrom chair back', backDimensions,
        [TABLE_LOCAL.x + x + outwardX * 0.34, 0.95, TABLE_LOCAL.z + z + outwardZ * 0.34],
        chairMaterial);
    }
    this.tokenMeshes = [];
    for (let i = 0; i < 10; i++) {
      const material = i === 0 ? strikerMaterial : i % 2 ? lightCoin : darkCoin;
      const radius = i === 0 ? STRIKER_RADIUS : TOKEN_RADIUS;
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.035, 24), material);
      mesh.name = i === 0 ? 'Carrom striker' : `Carrom coin ${i}`;
      mesh.renderOrder = 25;
      mesh.material.depthTest = false;
      mesh.material.depthWrite = false;
      entry.add(mesh);
      this.tokenMeshes.push(mesh);
    }
    this.aimLineGeometry = new THREE.BufferGeometry();
    this.aimLineGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3));
    this.aimLineGeometry.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(TABLE_LOCAL.x, 0.87, TABLE_LOCAL.z),
      1.7,
    );
    this.aimLine = new THREE.LineSegments(this.aimLineGeometry, new THREE.LineBasicMaterial({
      color: 0xff8a35,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }));
    this.aimLine.name = 'Carrom predicted shot axis';
    this.aimLine.renderOrder = 20;
    entry.add(this.aimLine);
    this.tableTop = 0.84;
    this.trimMaterial = trim;
    this.resetTokenMeshes();
  }

  createDoorFrame(entry) {
    for (const x of [-DOOR_HALF_WIDTH - 0.06, DOOR_HALF_WIDTH + 0.06]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, DOOR_TOP, 0.14), this.trimMaterial);
      post.position.set(x, DOOR_TOP / 2, 0.08);
      post.name = 'Base canteen carrom entrance frame';
      entry.add(post);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(DOOR_HALF_WIDTH * 2 + 0.24, 0.14, 0.14), this.trimMaterial);
    lintel.position.set(0, DOOR_TOP + 0.07, 0.08);
    lintel.name = 'Base canteen carrom entrance lintel';
    entry.add(lintel);
  }

  isNear(position) {
    const local = this.root ? position.clone().applyMatrix4(this.root.matrixWorld.clone().invert()) : null;
    return !!local && Math.abs(local.x) <= ROOM_HALF_WIDTH
      && local.z <= 1.8 && local.z >= ROOM_BACK - 2.2;
  }

  isInRoom(position) {
    const local = position.clone().applyMatrix4(this.root.matrixWorld.clone().invert());
    return Math.abs(local.x) < ROOM_HALF_WIDTH - 0.45
      && local.z < -0.12 && local.z > ROOM_BACK + 0.35;
  }

  createState(mode, hostId) {
    this.state = {
      mode,
      host: hostId,
      players: [hostId],
      started: false,
      turn: 0,
      tokens: makeTokens(),
      scores: Array(4).fill(0),
      moving: false,
      lastShooter: 0,
    };
    this.angle = defaultAim(mode, 0);
    return this.state;
  }

  open(mode, playerId, send) {
    if (![2, 4].includes(mode)) throw new Error('Choose a two- or four-player carrom game');
    this.createState(mode, playerId);
    send({k: 'open', m: mode});
  }

  join(playerId, send) {
    if (!this.state || this.state.started || this.state.players.includes(playerId)
      || this.state.players.length >= this.state.mode) return false;
    this.state.players.push(playerId);
    this.state.started = this.state.players.length === this.state.mode;
    send({k: 'join'});
    return true;
  }

  leaveGame(playerId, send) {
    if (!this.state?.players.includes(playerId)) return false;
    send({k: 'leave'});
    this.receive({k: 'reset'}, null);
    return true;
  }

  shoot(playerId, send) {
    const state = this.state;
    if (!state?.started || state.players[state.turn] !== playerId || state.moving) return false;
    const start = strikerStart(state);
    const angle = this.angle;
    const power = this.power;
    this.applyShot({x: start.x, z: start.z, a: angle, p: power});
    state.turn = (state.turn + 1) % state.players.length;
    this.angle = defaultAim(state.mode, state.turn);
    send({k: 'shot', x: start.x, z: start.z, a: angle, p: power});
    return true;
  }

  adjustAim(amount) {
    if (this.state?.started && Number.isFinite(amount)) {
      this.angle = clamp(this.angle + amount, -Math.PI, Math.PI);
    }
  }

  adjustPower(amount) {
    if (this.state?.started && Number.isFinite(amount)) {
      this.power = clamp(this.power + amount, 0.25, 0.9);
    }
  }

  applyShot(event, senderId = null) {
    const state = this.state;
    if (!state?.started || state.moving) return false;
    const striker = state.tokens[0];
    striker.x = event.x;
    striker.z = event.z;
    striker.vx = Math.cos(event.a) * event.p * 3.2;
    striker.vz = Math.sin(event.a) * event.p * 3.2;
    striker.pocketed = false;
    state.lastShooter = senderId ? Math.max(0, state.players.indexOf(senderId)) : state.turn;
    state.moving = true;
    this.angle = event.a;
    return true;
  }

  receive(event, senderId) {
    if (!event || !this.state) {
      if (event?.k === 'open' && [2, 4].includes(event.m) && Array.isArray(event.players)
        && event.players.length === 1 && typeof event.host === 'string') {
        this.createState(event.m, event.host);
        this.state.players = [...event.players];
      }
      return;
    }
    const state = this.state;
    if (event.k === 'reset') {
      this.state = null;
      this.resetTokenMeshes();
    } else if (event.k === 'join' && Array.isArray(event.players)
      && event.players.length <= state.mode && event.players.every(id => typeof id === 'string')) {
      state.players = [...event.players];
      state.started = event.started === true;
      state.turn = Math.min(state.turn, Math.max(0, state.players.length - 1));
    } else if (event.k === 'shot' && state.players.includes(senderId)
      && [event.x, event.z, event.a, event.p].every(Number.isFinite)) {
      this.applyShot(event, senderId);
      if (Number.isInteger(event.turn)) {
        state.turn = event.turn;
        this.angle = defaultAim(state.mode, event.turn);
      }
    } else if (event.k === 'sync' && senderId === state.host
      && Array.isArray(event.b) && event.b.length === state.tokens.length
      && Array.isArray(event.s) && event.s.length === 4) {
      for (let i = 0; i < state.tokens.length; i++) {
        const values = event.b[i];
        if (!Array.isArray(values) || values.length !== 5) return;
        Object.assign(state.tokens[i], {
          x: values[0], z: values[1], vx: values[2], vz: values[3], pocketed: values[4] === 1,
        });
      }
      state.scores = [...event.s];
      state.moving = event.m === true;
    }
  }

  snapshot() {
    if (!this.state) return null;
    return {
      k: 'sync',
      b: this.state.tokens.map(token => [token.x, token.z, token.vx, token.vz, token.pocketed ? 1 : 0]),
      s: [...this.state.scores],
      m: this.state.moving,
    };
  }

  resetTokenMeshes() {
    if (!this.tokenMeshes) return;
    const tokens = makeTokens();
    for (let i = 0; i < this.tokenMeshes.length; i++) {
      const token = tokens[i], mesh = this.tokenMeshes[i];
      mesh.visible = true;
      mesh.position.set(TABLE_LOCAL.x + token.x, this.tableTop + 0.0175, TABLE_LOCAL.z + token.z);
    }
  }

  setBoardView(scene, enabled) {
    if (enabled === this.isBoardView) return;
    this.isBoardView = enabled;
    if (enabled) {
      const boardObjects = [
        this.boardSurface,
        ...this.pocketMeshes,
        this.centerMark,
        ...this.tokenMeshes,
        this.aimLine,
      ];
      const boardSet = new Set(boardObjects);
      this._sceneVisibility = new Map();
      for (const object of scene.children) {
        if (object === this.root || object.isLight) continue;
        this._sceneVisibility.set(object, object.visible);
        object.visible = false;
      }
      this._rootVisibility = new Map();
      for (const object of this.root.children) {
        this._rootVisibility.set(object, object.visible);
        object.visible = boardSet.has(object);
      }
      this._boardViewBackground = scene.background;
      this._boardViewFog = scene.fog;
      scene.background = new THREE.Color('#17130e');
      scene.fog = null;
      return;
    }

    for (const [object, visible] of this._sceneVisibility || []) object.visible = visible;
    for (const [object, visible] of this._rootVisibility || []) object.visible = visible;
    scene.background = this._boardViewBackground;
    scene.fog = this._boardViewFog;
    this._sceneVisibility = null;
    this._rootVisibility = null;
    this._boardViewBackground = null;
    this._boardViewFog = null;
  }

  updateBoardCamera(camera, aspect) {
    if (!this.isBoardView || !this.boardSurface) return;
    const ratio = Math.max(0.1, aspect);
    const viewHeight = 2.9 * Math.max(1, 1 / ratio);
    const viewWidth = viewHeight * ratio;
    camera.left = -viewWidth / 2;
    camera.right = viewWidth / 2;
    camera.top = viewHeight / 2;
    camera.bottom = -viewHeight / 2;
    camera.near = 0.1;
    camera.far = 30;
    camera.up.set(0, 0, -1);
    this.boardSurface.getWorldPosition(this._boardViewCenter);
    camera.position.copy(this._boardViewCenter);
    camera.position.y += 8;
    this._boardViewTarget.copy(this._boardViewCenter);
    camera.lookAt(this._boardViewTarget);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  updateBoardStereoCameras(eyeSeparation) {
    this.viewCameraLeft.copy(this.viewCamera);
    this.viewCameraRight.copy(this.viewCamera);
    this.viewCameraLeft.position.x -= eyeSeparation / 2;
    this.viewCameraRight.position.x += eyeSeparation / 2;
    this.viewCameraLeft.updateMatrixWorld();
    this.viewCameraRight.updateMatrixWorld();
  }

  updateAimLine() {
    const state = this.state;
    if (!state?.started) {
      this.aimLine.visible = false;
      return;
    }
    this.aimLine.visible = true;
    const striker = strikerStart(state);
    const dx = Math.cos(this.angle), dz = Math.sin(this.angle);
    const limit = BOARD_HALF - STRIKER_RADIUS;
    const edgeX = Math.abs(dx) < 1e-5 ? Infinity : (Math.sign(dx) * limit - striker.x) / dx;
    const edgeZ = Math.abs(dz) < 1e-5 ? Infinity : (Math.sign(dz) * limit - striker.z) / dz;
    const edgeDistance = Math.min(edgeX > 0 ? edgeX : Infinity, edgeZ > 0 ? edgeZ : Infinity);
    const distance = edgeDistance * clamp(this.power / 0.9, 0.12, 1);
    const startX = TABLE_LOCAL.x + striker.x;
    const startZ = TABLE_LOCAL.z + striker.z;
    const endX = startX + dx * distance;
    const endZ = startZ + dz * distance;
    const headLength = Math.min(0.13, distance * 0.28);
    const headWidth = headLength * 0.55;
    const baseX = endX - dx * headLength;
    const baseZ = endZ - dz * headLength;
    const perpendicularX = -dz * headWidth;
    const perpendicularZ = dx * headWidth;
    const y = 0.87;
    const positions = this.aimLineGeometry.attributes.position;
    positions.setXYZ(0, startX, y, startZ);
    positions.setXYZ(1, endX, y, endZ);
    positions.setXYZ(2, endX, y, endZ);
    positions.setXYZ(3, baseX + perpendicularX, y, baseZ + perpendicularZ);
    positions.setXYZ(4, endX, y, endZ);
    positions.setXYZ(5, baseX - perpendicularX, y, baseZ - perpendicularZ);
    positions.needsUpdate = true;
  }

  update(position, dt, playerId, send) {
    if (!this.root) return;
    const inRoom = this.isInRoom(position);
    if (inRoom !== this.inside) {
      this.inside = inRoom;
      for (const mesh of this.canteenMeshes) {
        mesh.visible = !inRoom;
        const index = this.meshList.indexOf(mesh);
        if (inRoom && index >= 0) this.meshList.splice(index, 1);
        if (!inRoom && index < 0) this.meshList.push(mesh);
      }
    }
    this.nearby = this.isNear(position);
    this.updateAimLine();
    if (!this.state?.started) return;
    const changed = stepPhysics(this.state, Math.min(dt, 0.05));
    if (this.state.host !== playerId) return;
    this._timeSinceSync += dt;
    if (this._timeSinceSync >= 0.15 || (this._wasMoving && !this.state.moving)) {
      this._timeSinceSync = 0;
      this._wasMoving = this.state.moving;
      send(this.snapshot());
    }
    if (!changed && this.state.moving) this.state.moving = false;
  }

  syncTokenMeshes() {
    if (!this.state || !this.tokenMeshes) return;
    const tableX = TABLE_LOCAL.x;
    const tableZ = TABLE_LOCAL.z;
    for (let i = 0; i < this.tokenMeshes.length; i++) {
      const token = this.state.tokens[i];
      const mesh = this.tokenMeshes[i];
      mesh.visible = !token.pocketed;
      mesh.position.set(tableX + token.x, this.tableTop + 0.0175, tableZ + token.z);
    }
  }

  getPromptState(room, playerId) {
    if (!this.nearby) return {visible: false};
    if (!room || room.phase !== 'playing') {
      return {visible: true, mode: 'unavailable', detail: 'Join a multiplayer room to play carrom.'};
    }
    if (!this.state) return {visible: true, mode: 'open', detail: 'Start a two- or four-player game.'};
    const playerIndex = this.state.players.indexOf(playerId);
    if (playerIndex < 0 && !this.state.started && this.state.players.length < this.state.mode) {
      return {visible: true, mode: 'join', detail: `Join the ${this.state.mode}-player game (${this.state.players.length}/${this.state.mode}).`};
    }
    if (!this.state.started) {
      return {visible: true, mode: 'waiting', detail: `Waiting for ${this.state.mode - this.state.players.length} more player${this.state.mode - this.state.players.length === 1 ? '' : 's'}.`};
    }
    const isTurn = this.state.players[this.state.turn] === playerId;
    return {
      visible: true,
      mode: 'playing',
      turn: isTurn,
      detail: isTurn
        ? this.state.moving ? 'Coins are moving…' : 'Your turn · aim, set power and strike.'
        : `${this.state.players[this.state.turn] || 'Player'} is up · ${this.state.scores.slice(0, this.state.players.length).join(' – ')}`,
    };
  }
}

export function simulateCarromStep(state, dt) {
  return stepPhysics(state, dt);
}
