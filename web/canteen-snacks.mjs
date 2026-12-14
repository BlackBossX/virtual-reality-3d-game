import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const SNACK_BOOST_DURATION = 30.0;

export const SNACK_ITEMS = Object.freeze({
  snack: {
    id: 'snack',
    label: 'Eat burger',
    key: 'U',
    emote: '🍔',
    boostEmote: '⚡',
    color: 0xffc83d,
    duration: 2.8,
    boostDuration: SNACK_BOOST_DURATION,
    speedMultiplier: 2.0,
    eatingMessage: 'Eating burger snack… power charging!',
    message: 'Energized! 30s 200% speed power active!',
  },
  water: {
    id: 'water',
    label: 'Drink water',
    key: 'O',
    emote: '💧',
    boostEmote: '⚡',
    color: 0x00c8ff,
    duration: 2.4,
    boostDuration: SNACK_BOOST_DURATION,
    speedMultiplier: 2.0,
    eatingMessage: 'Drinking chilled water…',
    message: 'Hydrated! 30s 200% speed power active!',
  },
  juice: {
    id: 'juice',
    label: 'Drink juice',
    key: 'P',
    emote: '🧃',
    boostEmote: '⚡',
    color: 0xff9b1a,
    duration: 2.6,
    boostDuration: SNACK_BOOST_DURATION,
    speedMultiplier: 2.0,
    eatingMessage: 'Drinking fresh orange juice… power charging!',
    message: 'Fresh orange juice! 30s 200% speed power active!',
  },
});

// Local coordinates inside Base Canteen room (CampusCarrom.root)
const CORNER_CENTER = new THREE.Vector3(5.3, 0, -9.1);
const CORNER_INTERACT_BOUNDS = {minX: 2.9, maxX: 7.2, minZ: -10.8, maxZ: -6.6};
const SPARK_COUNT = 10;

function coloredPart(geometry, hexColor, matrix) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  geometry.dispose();
  if (matrix) g.applyMatrix4(matrix);
  g.deleteAttribute('uv');
  const count = g.attributes.position.count;
  const color = new THREE.Color(hexColor);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function makeTransform(pos, rot = null, scale = null) {
  const m = new THREE.Matrix4();
  const q = rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)) : new THREE.Quaternion();
  const s = scale ? new THREE.Vector3(...scale) : new THREE.Vector3(1, 1, 1);
  return m.compose(new THREE.Vector3(...pos), q, s);
}

function addBurgerParts(parts, origin = [0, 0, 0], scale = 1) {
  const parent = makeTransform(origin, null, [scale, scale, scale]);
  const push = (geo, hex, pos, rot = null, sc = null) => {
    const m = parent.clone().multiply(makeTransform(pos, rot, sc));
    parts.push(coloredPart(geo, hex, m));
  };
  push(new THREE.CylinderGeometry(0.115, 0.105, 0.045, 10), 0xe68432, [0, 0.022, 0]);
  push(new THREE.CylinderGeometry(0.128, 0.122, 0.024, 10), 0x62b830, [0, 0.056, 0]);
  push(new THREE.CylinderGeometry(0.118, 0.118, 0.044, 10), 0x6b2f24, [0, 0.088, 0]);
  push(new THREE.BoxGeometry(0.20, 0.014, 0.20), 0xffc428, [0, 0.114, 0], [0, Math.PI / 4, 0]);
  for (const [tx, tz] of [[-0.032, 0.025], [0.042, -0.025]]) {
    push(new THREE.CylinderGeometry(0.068, 0.068, 0.018, 8), 0xe32b24, [tx, 0.128, tz]);
  }
  push(new THREE.SphereGeometry(0.12, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55), 0xe68432, [0, 0.132, 0], null, [1, 0.78, 1]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.072 : 0.042;
    const sy = 0.132 + Math.sqrt(Math.max(0.001, 0.12 * 0.12 - r * r)) * 0.78;
    push(new THREE.BoxGeometry(0.018, 0.008, 0.011), 0xfff4d6, [Math.cos(a) * r, sy, Math.sin(a) * r], [0, -a, 0]);
  }
}

function addWaterGlassParts(opaqueParts, glassParts, origin = [0, 0, 0], scale = 1) {
  const parent = makeTransform(origin, null, [scale, scale, scale]);
  opaqueParts.push(coloredPart(new THREE.CylinderGeometry(0.082, 0.064, 0.165, 10), 0x00ccff,
    parent.clone().multiply(makeTransform([0, 0.092, 0]))));
  opaqueParts.push(coloredPart(new THREE.TorusGeometry(0.095, 0.005, 5, 12), 0xd8e6f0,
    parent.clone().multiply(makeTransform([0, 0.22, 0], [Math.PI / 2, 0, 0]))));
  const tumbler = new THREE.CylinderGeometry(0.095, 0.072, 0.22, 10, 1, true);
  tumbler.applyMatrix4(parent.clone().multiply(makeTransform([0, 0.11, 0])));
  glassParts.push(tumbler.index ? tumbler.toNonIndexed() : tumbler);
}

function addOrangeJuiceGlassParts(opaqueParts, glassParts, origin = [0, 0, 0], scale = 1) {
  const parent = makeTransform(origin, null, [scale, scale, scale]);
  opaqueParts.push(coloredPart(new THREE.CylinderGeometry(0.087, 0.064, 0.155, 10), 0xffa41b,
    parent.clone().multiply(makeTransform([0, 0.088, 0]))));
  const sliceBase = parent.clone().multiply(makeTransform([0.072, 0.225, 0.01], [Math.PI / 2, 0.25, -0.35]));
  opaqueParts.push(coloredPart(new THREE.CylinderGeometry(0.068, 0.068, 0.014, 10), 0xf47b16, sliceBase));
  opaqueParts.push(coloredPart(new THREE.CylinderGeometry(0.058, 0.058, 0.017, 10), 0xfff3dc, sliceBase));
  opaqueParts.push(coloredPart(new THREE.CylinderGeometry(0.049, 0.049, 0.019, 10), 0xffa822, sliceBase));
  const tumbler = new THREE.CylinderGeometry(0.10, 0.072, 0.22, 10, 1, true);
  tumbler.applyMatrix4(parent.clone().multiply(makeTransform([0, 0.11, 0])));
  glassParts.push(tumbler.index ? tumbler.toNonIndexed() : tumbler);
}

function createBatchedProp(name, builder) {
  const opaqueParts = [];
  const glassParts = [];
  builder(opaqueParts, glassParts);
  const opaqueGeo = mergeGeometries(opaqueParts, false);
  for (const p of opaqueParts) p.dispose();
  const mesh = new THREE.Mesh(opaqueGeo, new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.45}));
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  if (glassParts.length) {
    const glassGeo = mergeGeometries(glassParts, false);
    for (const p of glassParts) p.dispose();
    const glassMesh = new THREE.Mesh(glassGeo, new THREE.MeshStandardMaterial({
      color: 0xeaf6ff,
      roughness: 0.15,
      metalness: 0.08,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    glassMesh.name = `${name}_glass`;
    mesh.add(glassMesh);
  }
  return mesh;
}

function createMenuTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const drawBoard = (logoImage = null) => {
    ctx.fillStyle = '#18332c';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#e6c77e';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 236);

    ctx.fillStyle = '#ffe4ac';
    ctx.font = 'bold 25px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('BASE CANTEEN · SNACK MENU', 284, 48);

    if (logoImage) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(64, 52, 28, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(logoImage, 36, 24, 56, 56);
      ctx.restore();
      ctx.strokeStyle = '#ffe4ac';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(64, 52, 28, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = '#e6c77e88';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(106, 64);
    ctx.lineTo(478, 64);
    ctx.stroke();

    const rows = [
      ['BURGER', 'Cheese Burger · Rolls · Samosa', '#f7d58b'],
      ['WATER', 'Chilled Drinking Water Glass', '#9ce0ff'],
      ['JUICE', 'Fresh Orange · Lime · Woodapple', '#ffb26b'],
    ];
    ctx.textAlign = 'left';
    rows.forEach(([title, desc, color], index) => {
      const y = 108 + index * 46;
      ctx.fillStyle = color;
      ctx.font = 'bold 20px Inter, sans-serif';
      ctx.fillText(title, 36, y);
      ctx.fillStyle = '#f2f6ef';
      ctx.font = '18px Inter, sans-serif';
      ctx.fillText(desc, 144, y);
    });

    ctx.fillStyle = '#c9e0d3';
    ctx.font = '15px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Eat here for 30s 200% Speed: U Burger · O Water · P Juice', 256, 234);
  };

  drawBoard(null);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.onload = () => {
      drawBoard(img);
      texture.needsUpdate = true;
    };
    img.src = './web/burger-logo.jpg';
  }
  return texture;
}

export class CanteenSnacks {
  constructor() {
    this.root = null;
    this.canteenRoot = null;
    this.collisionMeshes = [];
    this.nearby = false;
    this.activeItem = null;
    this.pendingBoostItem = null;
    this.effectRemaining = 0;
    this.boostRemaining = 0;
    this.speedMultiplier = 1;
    this.statusMessage = 'Eat a burger or drink water/juice for 30s 200% speed power';
    this.effectGroup = null;
    this.auraGroup = null;
    this.auraRing = null;
    this.surgeRing = null;
    this.sparkMesh = null;
    this.heldMeshes = {};
    this._localPos = new THREE.Vector3();
    this._sparkDummy = new THREE.Object3D();
    this._effectTime = 0;
    this._boostTime = 0;
    this._boostColor = SNACK_ITEMS.snack.color;
    this._boostLabel = '200% Speed';
  }

  place(canteenRoot, meshes, avatar) {
    if (!canteenRoot) return this;
    this.canteenRoot = canteenRoot;
    const corner = new THREE.Group();
    corner.name = 'Base_canteen_snack_corner';
    canteenRoot.add(corner);
    this.root = corner;

    const opaqueParts = [];
    const glassParts = [];
    const pushBox = (size, pos, hex) => {
      opaqueParts.push(coloredPart(new THREE.BoxGeometry(...size), hex, makeTransform(pos)));
    };

    // L-shaped snack counter + trim + menu frame + snack tray + dispenser merged into 1 draw call
    pushBox([3.0, 0.96, 0.72], [5.5, 0.48, -10.22], 0x5c3a23);
    pushBox([3.12, 0.08, 0.82], [5.5, 1.0, -10.22], 0xd9cbb4);
    pushBox([0.72, 0.96, 1.9], [6.64, 0.48, -8.92], 0x5c3a23);
    pushBox([0.82, 0.08, 2.02], [6.64, 1.0, -8.92], 0xd9cbb4);
    pushBox([2.96, 0.22, 0.08], [5.5, 0.11, -9.84], 0x2b4d42);
    pushBox([2.36, 1.18, 0.08], [5.4, 1.92, -10.66], 0x5c3a23);
    pushBox([0.86, 0.04, 0.48], [4.65, 1.06, -10.18], 0x434a47);
    opaqueParts.push(coloredPart(new THREE.CylinderGeometry(0.16, 0.16, 0.38, 10), 0xf48a2a, makeTransform([6.55, 1.23, -9.25])));

    for (const dx of [-0.22, 0.16]) addBurgerParts(opaqueParts, [4.65 + dx, 1.08, -10.18], 0.82);
    for (const dx of [-0.18, 0.04]) addWaterGlassParts(opaqueParts, glassParts, [5.55 + dx, 1.04, -10.20], 0.92);
    for (const dz of [0.34, 0.58]) addOrangeJuiceGlassParts(opaqueParts, glassParts, [6.52, 1.04, -9.25 + dz], 0.92);

    const staticOpaqueGeo = mergeGeometries(opaqueParts, false);
    for (const p of opaqueParts) p.dispose();
    const staticOpaque = new THREE.Mesh(
      staticOpaqueGeo,
      new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.65}),
    );
    staticOpaque.name = 'Canteen_snack_counter_and_props';
    staticOpaque.castShadow = false;
    staticOpaque.receiveShadow = false;
    corner.add(staticOpaque);

    const staticGlassGeo = mergeGeometries(glassParts, false);
    for (const p of glassParts) p.dispose();
    const staticGlass = new THREE.Mesh(staticGlassGeo, new THREE.MeshStandardMaterial({
      color: 0xeaf6ff,
      roughness: 0.15,
      metalness: 0.08,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    staticGlass.name = 'Canteen_snack_glassware';
    corner.add(staticGlass);

    // Wall-mounted Snack Menu Board above the rear counter (1 draw call)
    const menuTexture = createMenuTexture();
    const menuMaterial = menuTexture
      ? new THREE.MeshBasicMaterial({map: menuTexture})
      : new THREE.MeshStandardMaterial({color: 0x18332c, roughness: 0.9});
    const menuBoard = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.04), menuMaterial);
    menuBoard.position.set(5.4, 1.92, -10.61);
    menuBoard.name = 'Canteen snack menu board';
    corner.add(menuBoard);

    // Minimal 2-box invisible collision proxies (24 triangles total)
    const colliderMaterial = new THREE.MeshBasicMaterial({visible: false});
    for (const [name, size, pos] of [
      ['Canteen snack counter back collider', [3.0, 0.96, 0.72], [5.5, 0.48, -10.22]],
      ['Canteen snack counter side collider', [0.72, 0.96, 1.9], [6.64, 0.48, -8.92]],
    ]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(...size), colliderMaterial);
      box.position.set(...pos);
      box.name = name;
      corner.add(box);
      this.collisionMeshes.push(box);
      if (meshes) meshes.push(box);
    }

    if (avatar) this.attachAvatarEffects(avatar);
    return this;
  }

  attachAvatarEffects(avatar) {
    const group = new THREE.Group();
    group.name = 'Player_canteen_refreshment_fx';
    group.visible = false;
    avatar.add(group);
    this.effectGroup = group;

    // Each overhead prop is batched into 1 mesh (+ optional 1 glass tumbler)
    const burgerMesh = createBatchedProp('Overhead_burger_fx', parts => addBurgerParts(parts, [0, 0, 0], 1));
    burgerMesh.position.set(0, 2.22, 0);
    burgerMesh.scale.setScalar(1.55);
    burgerMesh.visible = false;
    group.add(burgerMesh);

    const waterMesh = createBatchedProp('Overhead_water_fx', (op, gl) => addWaterGlassParts(op, gl, [0, 0, 0], 1));
    waterMesh.position.set(0, 2.22, 0);
    waterMesh.scale.setScalar(1.55);
    waterMesh.visible = false;
    group.add(waterMesh);

    const juiceMesh = createBatchedProp('Overhead_juice_fx', (op, gl) => addOrangeJuiceGlassParts(op, gl, [0, 0, 0], 1));
    juiceMesh.position.set(0, 2.22, 0);
    juiceMesh.scale.setScalar(1.55);
    juiceMesh.visible = false;
    group.add(juiceMesh);

    this.heldMeshes = {snack: burgerMesh, water: waterMesh, juice: juiceMesh};

    // Instanced tall energise aura (3 draw calls total only while energized, 0 when idle)
    const auraGroup = new THREE.Group();
    auraGroup.name = 'Player_energise_aura';
    auraGroup.visible = false;
    avatar.add(auraGroup);
    this.auraGroup = auraGroup;

    const auraRingMat = new THREE.MeshBasicMaterial({
      color: SNACK_ITEMS.snack.color,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 18), auraRingMat);
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.08;
    auraRing.name = 'Player_energise_ring';
    auraGroup.add(auraRing);
    this.auraRing = auraRing;

    const surgeRingMat = new THREE.MeshBasicMaterial({
      color: 0xfff0a8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const surgeRing = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.50, 18), surgeRingMat);
    surgeRing.rotation.x = -Math.PI / 2;
    surgeRing.position.y = 0.12;
    surgeRing.name = 'Player_energise_surge_ring';
    auraGroup.add(surgeRing);
    this.surgeRing = surgeRing;

    const sparkGeo = new THREE.OctahedronGeometry(0.062, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: SNACK_ITEMS.snack.color,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_COUNT);
    sparkMesh.name = 'Player_energise_sparks';
    sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    auraGroup.add(sparkMesh);
    this.sparkMesh = sparkMesh;
  }

  isInCorner(position) {
    if (!this.canteenRoot || !position) return false;
    this._localPos.copy(position);
    this.canteenRoot.worldToLocal(this._localPos);
    return this._localPos.x >= CORNER_INTERACT_BOUNDS.minX
      && this._localPos.x <= CORNER_INTERACT_BOUNDS.maxX
      && this._localPos.z >= CORNER_INTERACT_BOUNDS.minZ
      && this._localPos.z <= CORNER_INTERACT_BOUNDS.maxZ
      && this._localPos.y >= -0.35
      && this._localPos.y <= 2.4;
  }

  consume(itemId) {
    const item = SNACK_ITEMS[itemId];
    if (!item || !this.nearby) return null;
    this.activeItem = item;
    this.pendingBoostItem = item;
    this.effectRemaining = item.duration;
    this.statusMessage = item.eatingMessage;
    this._effectTime = 0;
    if (this.effectGroup) {
      this.effectGroup.visible = true;
      for (const [key, mesh] of Object.entries(this.heldMeshes)) {
        mesh.visible = key === item.id;
      }
    }
    return item;
  }

  _activateBoost(item) {
    this.boostRemaining = item.boostDuration;
    this.speedMultiplier = item.speedMultiplier;
    this.statusMessage = item.message;
    this._boostTime = 0;
    this._boostColor = item.color;
    this._boostLabel = item.id === 'water' ? '200% Hydrated' : '200% Speed';
    if (this.auraGroup) {
      this.auraGroup.visible = true;
      this.auraRing?.material.color.setHex(item.color);
      this.surgeRing?.material.color.setHex(item.color);
      this.sparkMesh?.material.color.setHex(item.color);
    }
  }

  update(position, dt, reducedMotion = false, canteenInside = true) {
    if (this.root) this.root.visible = !!canteenInside;
    this.nearby = canteenInside ? this.isInCorner(position) : false;
    let activatedBoost = null;

    if (this.effectRemaining > 0) {
      this.effectRemaining = Math.max(0, this.effectRemaining - dt);
      this._effectTime += dt;
      if (this.effectGroup) {
        const held = this.activeItem ? this.heldMeshes[this.activeItem.id] : null;
        if (held) {
          const bob = reducedMotion ? 0 : Math.sin(this._effectTime * 5.2) * 0.16;
          held.position.y = 2.38 + bob;
          held.rotation.y = reducedMotion ? 0 : this._effectTime * 2.4;
          const pulse = reducedMotion ? 1 : 1 + Math.sin(this._effectTime * 7.0) * 0.08;
          held.scale.setScalar(1.55 * pulse);
        }
      }
      if (this.effectRemaining === 0) {
        const finished = this.pendingBoostItem;
        this.activeItem = null;
        this.pendingBoostItem = null;
        if (this.effectGroup) this.effectGroup.visible = false;
        if (finished) {
          this._activateBoost(finished);
          activatedBoost = finished;
        }
      }
    }

    if (this.boostRemaining > 0) {
      if (!activatedBoost) {
        this.boostRemaining = Math.max(0, this.boostRemaining - dt);
        this._boostTime += dt;
      }
      if (this.auraGroup) {
        const surgeProgress = Math.min(1, this._boostTime / 1.3);
        const fade = Math.min(1, this.boostRemaining / 2.0);
        if (this.auraRing) {
          const pulse = reducedMotion ? 1 : 1 + Math.sin(this._boostTime * 5.2) * 0.12;
          this.auraRing.scale.setScalar(pulse);
          this.auraRing.material.opacity = fade * 0.65;
        }
        if (this.surgeRing) {
          if (surgeProgress < 1 && !reducedMotion) {
            this.surgeRing.visible = true;
            this.surgeRing.scale.setScalar(1 + surgeProgress * 2.4);
            this.surgeRing.position.y = 0.15 + surgeProgress * 2.55;
            this.surgeRing.material.opacity = (1 - surgeProgress) * 0.9;
          } else {
            this.surgeRing.visible = false;
          }
        }
        if (this.sparkMesh) {
          this.sparkMesh.material.opacity = fade * 0.85;
          const dummy = this._sparkDummy;
          for (let i = 0; i < SPARK_COUNT; i++) {
            const phase = (i / SPARK_COUNT) * Math.PI * 2;
            const radius = 0.42 + (i % 3) * 0.16;
            const angle = phase + (reducedMotion ? 0 : this._boostTime * 2.2);
            const lift = ((this._boostTime * 0.68 + i / SPARK_COUNT) % 1);
            dummy.position.set(Math.cos(angle) * radius, 0.55 + lift * 2.7, Math.sin(angle) * radius);
            dummy.scale.setScalar(Math.max(0.25, 1.15 - lift * 0.75));
            dummy.updateMatrix();
            this.sparkMesh.setMatrixAt(i, dummy.matrix);
          }
          this.sparkMesh.instanceMatrix.needsUpdate = true;
        }
      }
      if (this.boostRemaining === 0) {
        this.speedMultiplier = 1;
        if (this.auraGroup) this.auraGroup.visible = false;
      }
    }

    return {activatedBoost};
  }

  getBoostState() {
    const seconds = Math.ceil(this.boostRemaining);
    const mins = Math.floor(seconds / 60);
    const secs = String(seconds % 60).padStart(2, '0');
    return {
      active: this.boostRemaining > 0,
      remainingSeconds: seconds,
      speedMultiplier: this.speedMultiplier,
      text: `⚡ ${this._boostLabel} · ${mins}:${secs}`,
    };
  }

  getPromptState() {
    const boost = this.getBoostState();
    return {
      visible: this.nearby,
      activeItem: this.activeItem?.id ?? null,
      boosted: boost.active,
      status: this.effectRemaining > 0
        ? this.statusMessage
        : boost.active
          ? `${boost.text} · Eat or drink again to refresh`
          : 'Eat a burger or drink water/juice for 30s 200% speed power',
    };
  }
}

export {CORNER_CENTER as SNACK_CORNER_LOCAL};
