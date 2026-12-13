import * as THREE from 'three';

export const AUDITORIUM_DOOR_ORIGIN = new THREE.Vector3(-41.72566, 0, 121.80658);
export const AUDITORIUM_DOOR_YAW = Math.atan2(0.814, -0.58);

export function findAvailableTheatreSeat(seats, position, players = [], selfId = null, radius = 2.2) {
  let nearest = null, distance = radius;
  for (const seat of seats) {
    const current = Math.hypot(position.x - seat.position.x, position.z - seat.position.z);
    const occupied = players.some(player => {
      if (player.id === selfId || player.pose?.animation !== 'Sit') return false;
      return Math.hypot(player.pose.x - seat.position.x, player.pose.z - seat.position.z) < 0.4;
    });
    if (!occupied && current <= distance) {
      nearest = seat;
      distance = current;
    }
  }
  return nearest;
}

const DOOR_HALF_WIDTH = 1.12;
const DOOR_BOTTOM = 0.18;
const DOOR_TOP = 2.72;
const ROOM_HALF_WIDTH = 6.4;
const ROOM_FRONT = -0.08;
const ROOM_BACK = -14.25;
const ROOM_FLOOR = 0.18;
const ROOM_CEILING = 5.85;
const clamp = THREE.MathUtils.clamp;

function readVertex(geometry, index, matrix) {
  const attributes = {};
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    attributes[name] = Array.from({length: attribute.itemSize}, (_, component) =>
      attribute.getComponent(index, component));
  }
  const p = attributes.position;
  const local = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(matrix);
  return {attributes, local};
}

function interpolateVertex(a, b, t) {
  const attributes = {};
  for (const name of Object.keys(a.attributes)) {
    attributes[name] = a.attributes[name].map((value, i) => value + (b.attributes[name][i] - value) * t);
  }
  return {
    attributes,
    local: a.local.clone().lerp(b.local, t),
  };
}

function clipPolygon(polygon, axis, bound, keepGreater) {
  if (!polygon.length) return polygon;
  const result = [];
  let previous = polygon[polygon.length - 1];
  let previousInside = keepGreater ? previous.local[axis] >= bound : previous.local[axis] <= bound;
  for (const current of polygon) {
    const currentInside = keepGreater ? current.local[axis] >= bound : current.local[axis] <= bound;
    if (currentInside !== previousInside) {
      const t = (bound - previous.local[axis]) / (current.local[axis] - previous.local[axis]);
      result.push(interpolateVertex(previous, current, t));
    }
    if (currentInside) result.push(current);
    previous = current;
    previousInside = currentInside;
  }
  return result;
}

function clipToRectangle(polygon, rectangle) {
  return clipPolygon(
    clipPolygon(
      clipPolygon(
        clipPolygon(polygon, 'x', rectangle.minX, true),
        'x', rectangle.maxX, false),
      'y', rectangle.minY, true),
    'y', rectangle.maxY, false);
}

function triangleMaterialIndex(groups, elementOffset) {
  const group = groups.find(item => elementOffset >= item.start && elementOffset < item.start + item.count);
  return group?.materialIndex ?? 0;
}

export function cutWallOpening(mesh, worldToDoor, {halfWidth, bottom, top, minZ = -0.16, maxZ = 0.16, required = true} = {}) {
  if (![halfWidth, bottom, top, minZ, maxZ].every(Number.isFinite)
    || halfWidth <= 0 || bottom < 0 || top <= bottom || maxZ <= minZ) {
    throw new Error('Wall opening dimensions must be finite and positive');
  }
  const cutRegions = [
    {minX: -1e4, maxX: -halfWidth, minY: -1e4, maxY: 1e4},
    {minX: halfWidth, maxX: 1e4, minY: -1e4, maxY: 1e4},
    {minX: -halfWidth, maxX: halfWidth, minY: top, maxY: 1e4},
    {minX: -halfWidth, maxX: halfWidth, minY: -1e4, maxY: bottom},
  ];
  const source = mesh.geometry;
  const position = source.attributes.position;
  if (!position || position.itemSize < 3) throw new Error(`Missing positions on ${mesh.name}`);
  mesh.updateWorldMatrix(true, false);
  const localFromMesh = new THREE.Matrix4().multiplyMatrices(worldToDoor, mesh.matrixWorld);
  const indices = source.index?.array ?? Array.from({length: position.count}, (_, index) => index);
  const output = Object.fromEntries(Object.entries(source.attributes).map(([name]) => [name, []]));
  const outputMaterials = [];
  let removed = 0;

  const addTriangle = (a, b, c, materialIndex) => {
    for (const vertex of [a, b, c]) {
      for (const [name, values] of Object.entries(vertex.attributes)) output[name].push(...values);
    }
    outputMaterials.push(materialIndex);
  };

  for (let offset = 0; offset < indices.length; offset += 3) {
    const vertices = [
      readVertex(source, indices[offset], localFromMesh),
      readVertex(source, indices[offset + 1], localFromMesh),
      readVertex(source, indices[offset + 2], localFromMesh),
    ];
    const [a, b, c] = vertices.map(vertex => vertex.local);
    const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const minX = Math.min(a.x, b.x, c.x), maxX = Math.max(a.x, b.x, c.x);
    const minY = Math.min(a.y, b.y, c.y), maxY = Math.max(a.y, b.y, c.y);
    const minFaceZ = Math.min(a.z, b.z, c.z), maxFaceZ = Math.max(a.z, b.z, c.z);
    const intersectsOpening =
      maxX > -halfWidth && minX < halfWidth &&
      maxY > bottom && minY < top;
    const materialIndex = triangleMaterialIndex(source.groups, offset);

    if (Math.abs(normal.z) > 0.98 && minFaceZ >= minZ && maxFaceZ <= maxZ && intersectsOpening) {
      removed++;
      for (const region of cutRegions) {
        const polygon = clipToRectangle(vertices, region);
        for (let i = 1; i < polygon.length - 1; i++) {
          addTriangle(polygon[0], polygon[i], polygon[i + 1], materialIndex);
        }
      }
    } else {
      addTriangle(vertices[0], vertices[1], vertices[2], materialIndex);
    }
  }

  if (!removed && required) throw new Error(`Could not find auditorium doorway faces in ${mesh.name}`);
  if (!removed) return 0;
  const result = new THREE.BufferGeometry();
  for (const [name, values] of Object.entries(output)) {
    const attribute = source.attributes[name];
    result.setAttribute(name, new THREE.BufferAttribute(
      new attribute.array.constructor(values),
      attribute.itemSize,
      attribute.normalized,
    ));
  }
  if (source.groups.length) {
    let start = 0, materialIndex = outputMaterials[0] ?? 0;
    for (let i = 1; i <= outputMaterials.length; i++) {
      if (i < outputMaterials.length && outputMaterials[i] === materialIndex) continue;
      result.addGroup(start * 3, (i - start) * 3, materialIndex);
      start = i;
      materialIndex = outputMaterials[i] ?? 0;
    }
  }
  result.name = `${source.name || mesh.name}__doorway`;
  result.computeBoundingBox();
  result.computeBoundingSphere();
  mesh.geometry = result;
  return removed;
}

export function cutAuditoriumDoorway(mesh, worldToDoor, options = {}) {
  return cutWallOpening(mesh, worldToDoor, {
    halfWidth: DOOR_HALF_WIDTH,
    bottom: DOOR_BOTTOM,
    top: DOOR_TOP,
    ...options,
  });
}

function findProjectionUvMap(mesh, worldToDoor) {
  const geometry = mesh.geometry;
  const positions = geometry.attributes.position;
  const uvs = geometry.attributes.uv;
  if (!uvs || positions.count < 4) return null;
  mesh.updateWorldMatrix(true, false);
  const corners = [];
  for (let i = 0; i < positions.count; i++) {
    const local = new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(worldToDoor);
    corners.push({
      x: local.x,
      y: local.y,
      u: uvs.getX(i),
      v: uvs.getY(i),
    });
  }
  const minX = Math.min(...corners.map(p => p.x)), maxX = Math.max(...corners.map(p => p.x));
  const minY = Math.min(...corners.map(p => p.y)), maxY = Math.max(...corners.map(p => p.y));
  const cornerAt = (x, y) => corners.find(p => Math.abs(p.x - x) < 1e-4 && Math.abs(p.y - y) < 1e-4);
  const bl = cornerAt(minX, minY), br = cornerAt(maxX, minY);
  const tl = cornerAt(minX, maxY), tr = cornerAt(maxX, maxY);
  if (!bl || !br || !tl || !tr) return null;
  return (x, y) => {
    const tx = clamp((x - minX) / (maxX - minX), 0, 1);
    const ty = clamp((y - minY) / (maxY - minY), 0, 1);
    const bottomU = THREE.MathUtils.lerp(bl.u, br.u, tx);
    const topU = THREE.MathUtils.lerp(tl.u, tr.u, tx);
    const bottomV = THREE.MathUtils.lerp(bl.v, br.v, tx);
    const topV = THREE.MathUtils.lerp(tl.v, tr.v, tx);
    return [THREE.MathUtils.lerp(bottomU, topU, ty), THREE.MathUtils.lerp(bottomV, topV, ty)];
  };
}

function createCinemaTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const context = canvas.getContext('2d', {alpha: false});
  if (!context) throw new Error('The auditorium screen could not create its 2D drawing surface');
  drawCinemaFrame(context, canvas.width, canvas.height, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 1;
  return texture;
}

function drawCinemaFrame(context, width, height, timeSeconds) {
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#9cc5d0');
  sky.addColorStop(0.64, '#d7d1b3');
  sky.addColorStop(1, '#526b5b');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);

  context.fillStyle = '#f2d89a';
  context.beginPath();
  context.arc(width * 0.76, height * 0.25, height * 0.09, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = '#71877d';
  context.beginPath();
  context.moveTo(0, height * 0.67);
  for (let x = 0; x <= width; x += 8) {
    const y = height * (0.48 + 0.1 * Math.sin(x * 0.013) + 0.035 * Math.sin(x * 0.037 + 1.4));
    context.lineTo(x, y);
  }
  context.lineTo(width, height);
  context.lineTo(0, height);
  context.closePath();
  context.fill();

  const flow = (timeSeconds * 22) % (width * 0.32);
  context.fillStyle = '#597f80';
  context.beginPath();
  context.moveTo(width * 0.4, height);
  context.bezierCurveTo(width * 0.32, height * 0.78, width * 0.57, height * 0.67, width * 0.47, height * 0.55);
  context.bezierCurveTo(width * 0.59, height * 0.71, width * 0.45, height * 0.82, width * 0.63, height);
  context.closePath();
  context.fill();
  context.strokeStyle = '#a4c4b8';
  context.globalAlpha = 0.46;
  context.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const x = (i * 97 + flow) % width;
    context.beginPath();
    context.moveTo(x, height * (0.7 + i * 0.032));
    context.lineTo(x + 24 + i * 3, height * (0.7 + i * 0.032));
    context.stroke();
  }
  context.globalAlpha = 1;

  context.fillStyle = 'rgba(24, 49, 42, .76)';
  context.fillRect(0, height - 38, width, 38);
  context.fillStyle = '#f3edda';
  context.font = '600 16px system-ui, sans-serif';
  context.fillText('CAMPUS CINEMA  ·  A QUIET MOMENT', 20, height - 14);
}

function setInstance(mesh, index, position, scale = new THREE.Vector3(1, 1, 1)) {
  const transform = new THREE.Object3D();
  transform.position.copy(position);
  transform.scale.copy(scale);
  transform.updateMatrix();
  mesh.setMatrixAt(index, transform.matrix);
}

export class CampusTheatre {
  constructor({screenTexture = null, videoUrl = null} = {}) {
    this.fallbackTexture = screenTexture ?? createCinemaTexture();
    this.screenTexture = this.fallbackTexture;
    this.videoUrl = videoUrl;
    this.video = null;
    this.videoTexture = null;
    this.videoRequested = false;
    this.lastVideoFrame = 0;
    this.animateScreen = screenTexture === null;
    this.group = null;
    this.interior = null;
    this.isInside = false;
    this.doorOpen = true;
    this.lastScreenFrame = 0;
    this.meshes = null;
    this.grounds = null;
    this.shellMeshes = [];
    this.shellColliderMeshes = new Set();
    this.shellVisibility = new Map();
    this.doorwayShellMeshes = new Set();
    this.interiorColliders = [];
    this.doorMeshes = [];
    this.localPoint = new THREE.Vector3();
    this.worldToLocal = new THREE.Matrix4();
    this.leftHinge = null;
    this.rightHinge = null;
    this.screen = null;
    this.seats = [];
    this.videoAudioBlocked = false;
    this.videoSoundEnabled = true;
  }

  place(scene, campusRoot, meshes, grounds) {
    if (this.group) throw new Error('The auditorium theatre is already placed');
    this.meshes = meshes;
    this.grounds = grounds;
    const doorFrame = new THREE.Group();
    doorFrame.position.copy(AUDITORIUM_DOOR_ORIGIN);
    doorFrame.rotation.y = AUDITORIUM_DOOR_YAW;
    scene.add(doorFrame);
    doorFrame.updateMatrixWorld(true);
    this.worldToLocal.copy(doorFrame.matrixWorld).invert();

    const shell = [];
    campusRoot.traverse(object => {
      if (!object.isMesh) return;
      let node = object;
      let inAuditoriumRoot = false;
      while (node && node !== campusRoot) {
        if (node.name === 'Repo_auditorium') {
          inAuditoriumRoot = true;
          break;
        }
        node = node.parent;
      }
      if (inAuditoriumRoot || /auditorium/i.test(object.name)) shell.push(object);
    });
    const wall = shell.find(object => object.name === 'Repo_auditorium__wall_replacement');
    const projection = shell.find(object => object.name.includes('entry_projection'));
    if (!wall || !projection) throw new Error('The auditorium wall or entrance projection is missing from the campus GLB');
    const uvAt = findProjectionUvMap(projection, this.worldToLocal);
    if (!uvAt) throw new Error('The auditorium entrance projection does not have a rectangular UV map');

    cutAuditoriumDoorway(wall, this.worldToLocal);
    cutAuditoriumDoorway(projection, this.worldToLocal);
    for (const mesh of shell) {
      if (mesh !== wall && mesh !== projection) {
        cutAuditoriumDoorway(mesh, this.worldToLocal, {required: false});
      }
    }
    this.shellMeshes = shell;
    this.shellColliderMeshes = new Set(this.meshes.filter(mesh => shell.includes(mesh)));
    this.doorwayShellMeshes.add(wall);
    this.doorwayShellMeshes.add(projection);

    const entry = new THREE.Group();
    const interior = new THREE.Group();
    doorFrame.add(entry, interior);
    this.group = doorFrame;
    this.interior = interior;
    this.createDoor(entry, projection.material, uvAt);
    this.createInterior(interior);
    doorFrame.updateMatrixWorld(true);
    for (const seat of this.seats) seat.position.applyMatrix4(doorFrame.matrixWorld);
    this.interior.visible = false;
    this.grounds.push(...this.interiorGrounds);
    this.meshes.push(...this.doorMeshes);
    return this;
  }

  createDoor(entry, sourceMaterial, uvAt) {
    const frameMaterial = new THREE.MeshStandardMaterial({color: 0xb9a98c, roughness: 0.86});
    const backingMaterial = new THREE.MeshStandardMaterial({color: 0x242522, roughness: 0.9});
    const width = DOOR_HALF_WIDTH * 2;
    const height = DOOR_TOP - DOOR_BOTTOM;
    const postGeometry = new THREE.BoxGeometry(0.12, height + 0.08, 0.12);
    for (const x of [-DOOR_HALF_WIDTH - 0.06, DOOR_HALF_WIDTH + 0.06]) {
      const post = new THREE.Mesh(postGeometry, frameMaterial);
      post.position.set(x, DOOR_BOTTOM + height / 2, 0.05);
      post.name = 'Auditorium doorway frame';
      entry.add(post);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.12, 0.12), frameMaterial);
    lintel.position.set(0, DOOR_TOP + 0.02, 0.05);
    lintel.name = 'Auditorium doorway lintel';
    entry.add(lintel);

    const doorMaterial = sourceMaterial.clone();
    doorMaterial.side = THREE.DoubleSide;
    this.leftHinge = new THREE.Group();
    this.rightHinge = new THREE.Group();
    this.leftHinge.position.set(-DOOR_HALF_WIDTH, DOOR_BOTTOM, 0.04);
    this.rightHinge.position.set(DOOR_HALF_WIDTH, DOOR_BOTTOM, 0.04);
    entry.add(this.leftHinge, this.rightHinge);

    for (const [hinge, side, centerX] of [
      [this.leftHinge, 'left', DOOR_HALF_WIDTH / 2],
      [this.rightHinge, 'right', -DOOR_HALF_WIDTH / 2],
    ]) {
      const backing = new THREE.Mesh(
        new THREE.BoxGeometry(DOOR_HALF_WIDTH, height, 0.075),
        backingMaterial,
      );
      backing.position.set(centerX, height / 2, 0);
      backing.name = `Auditorium ${side} door backing`;
      hinge.add(backing);
      const leafGeometry = new THREE.PlaneGeometry(DOOR_HALF_WIDTH, height);
      const position = leafGeometry.attributes.position;
      const uv = leafGeometry.attributes.uv;
      for (let i = 0; i < position.count; i++) {
        const x = hinge.position.x + centerX + position.getX(i);
        const y = DOOR_BOTTOM + height / 2 + position.getY(i);
        const [u, v] = uvAt(x, y);
        uv.setXY(i, u, v);
      }
      uv.needsUpdate = true;
      const face = new THREE.Mesh(leafGeometry, doorMaterial);
      face.position.set(centerX, height / 2, 0.045);
      face.name = `Auditorium ${side} door face`;
      hinge.add(face);
      this.doorMeshes.push(backing);
    }
    this.leftHinge.rotation.y = Math.PI / 2;
    this.rightHinge.rotation.y = -Math.PI / 2;
  }

  createInterior(interior) {
    this.interiorGrounds = [];
    this.interiorColliders = [];
    const wallMaterial = new THREE.MeshStandardMaterial({color: 0x292b2d, roughness: 0.96});
    const backWallMaterial = new THREE.MeshStandardMaterial({color: 0x343338, roughness: 0.92});
    const floorMaterial = new THREE.MeshStandardMaterial({color: 0x464344, roughness: 0.94});
    const seatMaterial = new THREE.MeshStandardMaterial({color: 0x852d37, roughness: 0.82});
    const seatBackMaterial = new THREE.MeshStandardMaterial({color: 0x64252e, roughness: 0.86});
    const supportMaterial = new THREE.MeshStandardMaterial({color: 0x292b2c, roughness: 0.9});

    const addBox = (name, dimensions, position, material, {collider = true, ground = false} = {}) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...dimensions), material);
      mesh.position.set(...position);
      mesh.name = name;
      interior.add(mesh);
      if (collider) this.interiorColliders.push(mesh);
      if (ground) this.interiorGrounds.push(mesh);
      return mesh;
    };

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HALF_WIDTH * 2, ROOM_BACK * -1), floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, ROOM_FLOOR, ROOM_BACK / 2);
    floor.name = 'Auditorium theatre floor';
    interior.add(floor);
    this.interiorGrounds.push(floor);

    const roomDepth = Math.abs(ROOM_BACK - ROOM_FRONT);
    const wallHeight = ROOM_CEILING - ROOM_FLOOR;
    for (const x of [-ROOM_HALF_WIDTH, ROOM_HALF_WIDTH]) {
      addBox('Auditorium theatre side wall', [0.2, wallHeight, roomDepth],
        [x, ROOM_FLOOR + wallHeight / 2, (ROOM_FRONT + ROOM_BACK) / 2], wallMaterial);
    }
    addBox('Auditorium theatre rear wall', [ROOM_HALF_WIDTH * 2, wallHeight, 0.2],
      [0, ROOM_FLOOR + wallHeight / 2, ROOM_BACK], backWallMaterial);
    addBox('Auditorium theatre entrance lintel', [DOOR_HALF_WIDTH * 2, ROOM_CEILING - DOOR_TOP, 0.2],
      [0, (ROOM_CEILING + DOOR_TOP) / 2, ROOM_FRONT], wallMaterial);
    addBox('Auditorium theatre ceiling', [ROOM_HALF_WIDTH * 2, 0.18, roomDepth],
      [0, ROOM_CEILING, (ROOM_FRONT + ROOM_BACK) / 2], wallMaterial);

    const aisle = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.025, roomDepth - 0.2),
      new THREE.MeshStandardMaterial({color: 0x522d35, roughness: 0.9}),
    );
    aisle.position.set(0, ROOM_FLOOR + 0.012, (ROOM_FRONT + ROOM_BACK) / 2);
    aisle.name = 'Auditorium theatre centre aisle';
    interior.add(aisle);

    const stepHeight = 0.18;
    const stepDepth = 0.86;
    const risers = new THREE.InstancedMesh(
      new THREE.BoxGeometry(5.35, stepHeight, stepDepth),
      floorMaterial,
      16,
    );
    risers.name = 'Auditorium theatre seating tiers';
    let riserIndex = 0;
    for (let row = 0; row < 8; row++) {
      const z = -10.1 + row * 0.92;
      const top = ROOM_FLOOR + (row + 1) * stepHeight;
      for (const x of [-3.3, 3.3]) {
        setInstance(risers, riserIndex++, new THREE.Vector3(x, top - stepHeight / 2, z));
      }
    }
    interior.add(risers);
    risers.instanceMatrix.needsUpdate = true;
    this.interiorGrounds.push(risers);

    const seats = new THREE.InstancedMesh(new THREE.BoxGeometry(0.58, 0.12, 0.54), seatMaterial, 96);
    const backs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.58, 0.68, 0.12), seatBackMaterial, 96);
    const legs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.4, 0.08), supportMaterial, 192);
    seats.name = 'Auditorium theatre seats';
    backs.name = 'Auditorium theatre seat backs';
    legs.name = 'Auditorium theatre seat frames';
    let seatIndex = 0, legIndex = 0;
    for (let row = 0; row < 8; row++) {
      const z = -10.1 + row * 0.92;
      const top = ROOM_FLOOR + (row + 1) * stepHeight;
      for (const side of [-1, 1]) {
        for (let column = 0; column < 6; column++) {
          const x = side * (1.35 + column * 0.82);
          setInstance(seats, seatIndex, new THREE.Vector3(x, top + 0.48, z));
          setInstance(backs, seatIndex, new THREE.Vector3(x, top + 0.86, z + 0.28));
          seatIndex++;
          for (const supportX of [-0.24, 0.24]) {
            setInstance(legs, legIndex++, new THREE.Vector3(x + supportX, top + 0.22, z));
          }
        }
      }
    }
    for (const mesh of [seats, backs, legs]) {
      mesh.instanceMatrix.needsUpdate = true;
      interior.add(mesh);
    }

    const screenFrame = new THREE.Mesh(
      new THREE.BoxGeometry(8.05, 4.25, 0.2),
      new THREE.MeshStandardMaterial({color: 0x131416, roughness: 0.88}),
    );
    screenFrame.position.set(0, 3.45, ROOM_BACK + 0.18);
    screenFrame.name = 'Auditorium theatre screen frame';
    interior.add(screenFrame);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(7.75, 4.02),
      new THREE.MeshBasicMaterial({map: this.screenTexture, toneMapped: false}),
    );
    screen.position.set(0, 3.45, ROOM_BACK + 0.29);
    screen.name = 'Auditorium theatre animated screen';
    interior.add(screen);
    this.screen = screen;
    for (let row = 0; row < 8; row++) {
      const z = -10.1 + row * 0.92;
      const y = ROOM_FLOOR + (row + 1) * 0.18;
      for (const side of [-1, 1]) {
        for (let column = 0; column < 6; column++) {
          const x = side * (1.35 + column * 0.82);
          this.seats.push({position: new THREE.Vector3(x, y, z), yaw: AUDITORIUM_DOOR_YAW});
        }
      }
    }
  }

  findAvailableSeat(position, players = [], selfId = null) {
    return findAvailableTheatreSeat(this.seats, position, players, selfId);
  }

  toLocal(point) {
    return this.localPoint.copy(point).applyMatrix4(this.worldToLocal);
  }

  containsPoint(point) {
    if (!this.group) return false;
    const local = this.toLocal(point);
    return Math.abs(local.x) < ROOM_HALF_WIDTH - 0.12 &&
      local.z < ROOM_FRONT - 0.02 && local.z > ROOM_BACK + 0.16 &&
      local.y > -0.5 && local.y < ROOM_CEILING;
  }

  startVideo() {
    if (!this.videoUrl || this.videoRequested || this.videoFailed) return;
    this.videoRequested = true;
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.loop = true;
    this.video.playsInline = true;
    this.video.preload = 'metadata';
    this.video.setAttribute('aria-hidden', 'true');
    Object.assign(this.video.style, {
      position: 'fixed',
      width: '1px',
      height: '1px',
      opacity: '0',
      pointerEvents: 'none',
    });
    document.body.append(this.video);
    this.videoCanvas = document.createElement('canvas');
    this.videoCanvas.width = 640;
    this.videoCanvas.height = 360;
    this.videoCanvasContext = this.videoCanvas.getContext('2d', {alpha: false});
    if (!this.videoCanvasContext) {
      this.useGeneratedScreen(new Error('The auditorium video canvas could not be created.'));
      return;
    }
    this.videoTexture = new THREE.CanvasTexture(this.videoCanvas);
    this.videoTexture.colorSpace = THREE.SRGBColorSpace;
    this.videoTexture.generateMipmaps = false;
    this.videoTexture.minFilter = THREE.LinearFilter;
    this.videoTexture.magFilter = THREE.LinearFilter;
    this.video.addEventListener('loadeddata', () => {
      this.showVideoFrame();
    }, {once: true});
    this.video.addEventListener('playing', () => this.showVideoFrame());
    this.video.addEventListener('error', () => this.useGeneratedScreen(new Error('The local MP4 is missing or uses an unsupported codec.')), {once: true});
    this.video.src = this.videoUrl;
    this.video.load();
  }

  drawVideoFrame() {
    if (!this.video || !this.videoCanvasContext || this.video.readyState < 2 ||
      this.video.videoWidth === 0 || this.video.videoHeight === 0) return false;
    const context = this.videoCanvasContext;
    const width = this.videoCanvas.width, height = this.videoCanvas.height;
    const scale = Math.min(width / this.video.videoWidth, height / this.video.videoHeight);
    const drawWidth = this.video.videoWidth * scale, drawHeight = this.video.videoHeight * scale;
    context.fillStyle = '#08090b';
    context.fillRect(0, 0, width, height);
    context.drawImage(this.video, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
    this.videoTexture.needsUpdate = true;
    return true;
  }

  showVideoFrame() {
    if (!this.screen || !this.videoTexture || !this.drawVideoFrame()) return false;
    this.screen.material.map = this.videoTexture;
    this.screen.material.needsUpdate = true;
    return true;
  }

  useGeneratedScreen(error = null) {
    if (this.videoFailed) return;
    this.videoFailed = true;
    if (error) console.warn('The auditorium video could not start; using the generated screen instead.', error);
    if (this.screen) {
      this.screen.material.map = this.fallbackTexture;
      this.screen.material.needsUpdate = true;
    }
    this.videoTexture?.dispose();
    this.videoTexture = null;
    if (this.video) {
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.load();
      this.video.remove();
      this.video = null;
    }
    this.videoCanvas = null;
    this.videoCanvasContext = null;
  }

  requestVideoPlayback(retryMuted = true) {
    if (!this.video || this.videoPlayPending) return;
    this.videoPlayPending = true;
    this.video.play().then(
      () => { this.videoPlayPending = false; },
      error => {
        this.videoPlayPending = false;
        if (!this.video) return;
        if (!this.video.muted && retryMuted) {
          this.videoAudioBlocked = true;
          this.video.muted = true;
          this.requestVideoPlayback(false);
          return;
        }
        if (!this.video.muted) {
          this.video.muted = true;
          console.warn('Auditorium video sound is waiting for a user gesture.', error);
          return;
        }
        this.useGeneratedScreen(error);
      },
    );
  }

  unlockVideoAudio() {
    if (!this.video || !this.videoSoundEnabled || !this.isInside) return;
    this.videoAudioBlocked = false;
    this.video.muted = false;
    if (this.video.paused) this.requestVideoPlayback(false);
  }

  updateVideo(active, inside, soundEnabled) {
    if (!this.videoUrl || this.videoFailed) return;
    this.videoSoundEnabled = soundEnabled;
    if (!active || !inside) {
      if (this.video) {
        this.video.muted = true;
        if (!this.video.paused) this.video.pause();
      }
      return;
    }
    this.startVideo();
    if (!this.video) return;
    this.video.muted = !soundEnabled || this.videoAudioBlocked;
    if (this.video.paused) this.requestVideoPlayback();
  }

  silence() {
    if (this.video) this.video.muted = true;
  }

  update(timeMs, point, active, reducedMotion = false, soundEnabled = true) {
    if (!this.group) return false;
    const inside = this.containsPoint(point);
    const screenVisible = inside || this.doorOpen;
    this.interior.visible = screenVisible;
    if (inside !== this.isInside) {
      this.isInside = inside;
      for (const mesh of this.shellMeshes) {
        const keepDoorway = this.doorwayShellMeshes.has(mesh);
        if (inside) {
          this.shellVisibility.set(mesh, mesh.visible);
          if (!keepDoorway) {
            mesh.visible = false;
            const index = this.meshes.indexOf(mesh);
            if (index >= 0) this.meshes.splice(index, 1);
          }
        } else {
          mesh.visible = this.shellVisibility.get(mesh) ?? true;
          this.shellVisibility.delete(mesh);
          if (this.shellColliderMeshes.has(mesh) && mesh.visible && !this.meshes.includes(mesh)) {
            this.meshes.push(mesh);
          }
        }
      }
    }
    if (inside) {
      for (const mesh of this.shellMeshes) {
        if (!this.doorwayShellMeshes.has(mesh)) mesh.visible = false;
      }
    }

    const collidersActive = inside || this.doorOpen;
    for (const collider of this.interiorColliders) {
      const index = this.meshes.indexOf(collider);
      if (collidersActive && index < 0) this.meshes.push(collider);
      else if (!collidersActive && index >= 0) this.meshes.splice(index, 1);
    }
    this.updateVideo(active, inside, soundEnabled);
    if (this.video && active && inside && !this.video.paused && timeMs - this.lastVideoFrame >= 83) {
      this.showVideoFrame();
      this.lastVideoFrame = timeMs;
    }
    if (this.animateScreen && (!this.videoUrl || this.videoFailed) &&
      active && screenVisible && !reducedMotion && timeMs - this.lastScreenFrame >= 125) {
      const canvas = this.screenTexture.image;
      const context = canvas.getContext('2d', {alpha: false});
      if (!context) throw new Error('The auditorium screen drawing surface is unavailable');
      drawCinemaFrame(context, canvas.width, canvas.height, timeMs / 1000);
      this.screenTexture.needsUpdate = true;
      this.lastScreenFrame = timeMs;
    }
    return this.isInside;
  }
}
