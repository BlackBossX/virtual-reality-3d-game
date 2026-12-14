import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {loadStageMan, createStageGuest} from './stage-crowd.js';

export const BOWLER_ZONE_Z = -10.6;
export const BATTER_ZONE_Z = 8.85;
export const ZONE_RADIUS = 3.7;
export const SCORECARD_DISTANCE = 22;
export const CRICKET_SOUND_RADIUS = 42;
const STUMP_Z = 10.06;
const GRAVITY = 9.8;

export function cricketSoundVolume(distance) {
  return THREE.MathUtils.clamp(1 - distance / CRICKET_SOUND_RADIUS, 0, 1);
}

export function shouldShowScorecard(match, player, {active, onRoad, indoors = false}) {
  return active && !onRoad && !indoors && match.isNearby(player, SCORECARD_DISTANCE);
}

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

function playCricketSound(context, kind, volume = 1) {
  if (!context || context.state !== 'running' || volume <= 0) return;
  try {
    const now = context.currentTime;
    if (kind === 'bat') {
      // Crisp wooden bat-on-ball crack
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(135, now + 0.075);
      gain.gain.setValueAtTime(0.32 * volume, now);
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
      gain.gain.setValueAtTime(0.16 * volume, now);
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
        gain.gain.setValueAtTime(0.15 * volume, now + delay);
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
      gain.gain.setValueAtTime(0.09 * volume, now);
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

// [id, homeX, homeZ, yaw, shirtHex, pantsHex, hasBat]
const ROSTER = [
  ['bowler', 0.15, -11.45, 0, 0x1d5bbf, 0xf2f5f8, false],
  ['striker', 0.34, 8.85, Math.PI - 0.14, 0x1f8a65, 0xf2f5f8, true],
  ['nonStriker', -1.25, -8.95, 0.12, 0x1f8a65, 0xf2f5f8, true],
  ['keeper', 0.0, 12.05, Math.PI, 0x1d5bbf, 0xf2f5f8, false],
  ['umpire', 0.0, -13.15, 0, 0xf7f5eb, 0x1f2633, false],
  ['midOff', -9.4, -5.2, 1.05, 0x1d5bbf, 0xf2f5f8, false],
  ['cover', -14.2, 4.6, 1.85, 0x1d5bbf, 0xf2f5f8, false],
  ['midOn', 9.8, -4.8, -1.08, 0x1d5bbf, 0xf2f5f8, false],
  ['squareLeg', 13.8, 7.6, -1.72, 0x1d5bbf, 0xf2f5f8, false],
];

export class CricketMatch {
  constructor() {
    this.pitch = new THREE.Group();
    this.pitch.name = 'Cricket pitch';
    this.role = null; // 'bowler' | 'batter' | null
    this.runs = 0;
    this.wickets = 0;
    this.balls = 0;
    this.commentary = 'Live campus match · step into a crease to play';
    this.state = 'idle'; // 'idle' | 'windup' | 'bowling' | 'hit' | 'resetting'
    this.stateTimer = 1.4;
    this.ballPos = new THREE.Vector3(0.15, 1.45, -10.4);
    this.ballVel = new THREE.Vector3();
    this.bounced = false;
    this.swingQueued = 0;
    this.playerBatTimer = 0;
    this.playerThrowTimer = 0;
    this.bailFlyTimer = 0;
    this.actors = new Map();
    this.bails = [];
    this.loadingActors = false;
    this.actorsLoaded = false;
    this.retryAt = 0;
    this.actorElapsed = 0;
    this._localPlayer = new THREE.Vector3();
    this._seed = 40219;
    this.multiplayer = false;
    this.isHost = true;
    this.sendEvent = null;
    this.networkSequence = 0;
    this.lastSyncAt = 0;
    this.pendingRuns = 0;
    this.pendingRemoteHeading = null;
    this.hitIsWicket = false;
    this.networkBallTarget = new THREE.Vector3();
    this.hasNetworkState = false;
    this.soundVolume = 0;
  }

  _playSound(context, kind) {
    playCricketSound(context, kind, this.soundVolume);
  }

  setMultiplayer(room, playerId, sendEvent) {
    let connected = 0;
    for (const player of room?.players || []) if (player.connected !== false) connected++;
    const enabled = room?.phase === 'playing' && connected > 1;
    if (enabled !== this.multiplayer) {
      this.state = 'idle';
      this.stateTimer = 0.2;
      this.pendingRuns = 0;
      this.pendingRemoteHeading = null;
      this.lastSyncAt = 0;
      this.hasNetworkState = false;
    }
    this.multiplayer = enabled;
    this.isHost = !enabled || room.hostId === playerId;
    this.sendEvent = enabled ? sendEvent : null;
  }

  _sendNetworkEvent(kind, role, extras = {}) {
    if (!this.multiplayer || this.isHost || !this.sendEvent) return;
    this.sendEvent({k: kind, r: role, s: ++this.networkSequence, ...extras});
  }

  receiveNetworkEvent(event, senderId, hostId) {
    if (!this.multiplayer || !event) return;
    if (event.k === 'sync') {
      if (senderId !== hostId || this.isHost) return;
      this.networkBallTarget.fromArray(event.p);
      if (!this.hasNetworkState) this.ballPos.copy(this.networkBallTarget);
      this.hasNetworkState = true;
      this.ballVel.fromArray(event.v);
      this.state = event.a;
      this.runs = event.n;
      this.wickets = event.w;
      this.balls = event.b;
      this.pendingRuns = event.c;
      this._syncBallVisual();
      return;
    }
    if (!this.isHost) return;
    if (event.k === 'bowl' && event.r === 'b' && this.state !== 'bowling') {
      this._resetBails();
      this.ballPos.fromArray(event.p);
      this.ballVel.fromArray(event.v);
      this.bounced = false;
      this.deliverySource = 'player';
      this.state = 'bowling';
      this.stateTimer = 3.2;
      this.commentary = 'Steaming in — ball delivered down the pitch!';
    } else if (event.k === 'swing' && event.r === 'h' && this.state === 'bowling') {
      this.pendingRemoteHeading = event.h;
      this.swingQueued = 1.15;
    } else if (event.k === 'hit' && event.r === 'h' && this.state === 'bowling') {
      this.ballPos.fromArray(event.p);
      this.ballVel.fromArray(event.v);
      this.state = 'hit';
      this.stateTimer = 2.1;
      this.pendingRuns = 0;
      this.hitIsWicket = false;
      this.commentary = 'The batter has put the ball into play!';
    } else if (event.k === 'run' && event.r === 'h' && this.state === 'hit') {
      this.pendingRuns = Math.min(6, this.pendingRuns + 1);
      this.commentary = `${this.pendingRuns} run${this.pendingRuns === 1 ? '' : 's'} in progress`;
    } else if (event.k === 'catch' && event.r === 'f' && this.state === 'hit'
      && this.ballPos.distanceTo(new THREE.Vector3().fromArray(event.p)) <= 4.5) {
      this.ballPos.fromArray(event.p);
      this.ballVel.set(0, 0, 0);
      this._recordBall(0, true, 'CAUGHT! The fielder takes the catch!', null, null);
      this._setFielderReaction('Cheer');
      this.state = 'resetting';
      this.stateTimer = 1.2;
      this.hitIsWicket = true;
    }
    this._syncBallVisual();
  }

  _rand() {
    this._seed = (Math.imul(this._seed, 1664525) + 1013904223) >>> 0;
    return this._seed / 4294967296;
  }

  place(campus, renderer, colliders, playerAvatar = null) {
    const field = campus.getObjectByName('Main_ground_lowered_2_7m');
    if (!field) return false;
    this.playerAvatar = playerAvatar;
    this.pitch.position.copy(fieldCenter(field));

    // 1. Textured 23m pitch strip
    const map = pitchTexture(renderer);
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(3.05, 23),
      new THREE.MeshStandardMaterial({
        ...(map ? {map} : {color: 0xc8ab75}),
        roughness: 1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      }),
    );
    strip.rotation.x = -Math.PI / 2;
    this.pitch.add(strip);

    // 2. Stumps collider + dynamic removable bails at batting & bowling ends
    const timber = [];
    for (const z of [-STUMP_Z, STUMP_Z]) {
      for (const x of [-.096, 0, .096]) {
        timber.push(new THREE.BoxGeometry(.038, .71, .038).translate(x, .355, z));
      }
    }
    const stumpMat = new THREE.MeshStandardMaterial({color: 0xf4d897, roughness: 0.75});
    const wickets = new THREE.Mesh(mergeGeometries(timber), stumpMat);
    for (const piece of timber) piece.dispose();
    this.pitch.add(wickets);
    colliders.push(wickets);

    const bailGeom = new THREE.BoxGeometry(0.098, 0.026, 0.03);
    for (const end of [-1, 1]) {
      for (const side of [-1, 1]) {
        const bail = new THREE.Mesh(bailGeom, stumpMat);
        const home = new THREE.Vector3(side * 0.05, 0.723, end * STUMP_Z);
        bail.position.copy(home);
        this.pitch.add(bail);
        this.bails.push({mesh: bail, home, end, side, vel: new THREE.Vector3()});
      }
    }

    // 3. Classic white/red oval boundary rope around the lowered turf
    const ropeParts = [];
    const ropeSegments = 44;
    for (let i = 0; i < ropeSegments; i++) {
      const a0 = (i / ropeSegments) * Math.PI * 2;
      const a1 = ((i + 1) / ropeSegments) * Math.PI * 2;
      const x0 = Math.cos(a0) * 21.5, z0 = Math.sin(a0) * 24.5;
      const x1 = Math.cos(a1) * 21.5, z1 = Math.sin(a1) * 24.5;
      const len = Math.hypot(x1 - x0, z1 - z0);
      const seg = new THREE.BoxGeometry(0.09, 0.07, len);
      seg.rotateY(Math.atan2(x1 - x0, z1 - z0));
      seg.translate((x0 + x1) / 2, 0.038, (z0 + z1) / 2);
      ropeParts.push(paintGeom(seg, i % 2 === 0 ? 0xf7f8f2 : 0xd63636));
    }
    const boundaryRope = new THREE.Mesh(
      mergeGeometries(ropeParts),
      new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.85})
    );
    ropeParts.forEach(g => g.dispose());
    boundaryRope.name = 'Cricket_Boundary_Rope';
    this.pitch.add(boundaryRope);

    // 4. Visual Bowler & Batter interactive zone rings + flat turf signs
    this.bowlerRing = new THREE.Mesh(
      new THREE.RingGeometry(ZONE_RADIUS - 0.16, ZONE_RADIUS, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({color: 0x63e6ff, transparent: true, opacity: 0.65, side: THREE.DoubleSide, toneMapped: false})
    );
    this.bowlerRing.position.set(0, 0.025, BOWLER_ZONE_Z);
    this.pitch.add(this.bowlerRing);

    this.batterRing = new THREE.Mesh(
      new THREE.RingGeometry(ZONE_RADIUS - 0.16, ZONE_RADIUS, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({color: 0xffcf5c, transparent: true, opacity: 0.65, side: THREE.DoubleSide, toneMapped: false})
    );
    this.batterRing.position.set(0, 0.025, BATTER_ZONE_Z);
    this.pitch.add(this.batterRing);

    const bowlTex = zoneLabelTexture('BOWLER SPOT', 'Step inside & press B to throw ball', '#63e6ff');
    if (bowlTex) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.5, 0.62).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({map: bowlTex, transparent: true, toneMapped: false})
      );
      sign.position.set(0, 0.028, BOWLER_ZONE_Z - 2.1);
      this.pitch.add(sign);
    }
    const batTex = zoneLabelTexture('BATTER SPOT', 'Step inside & press B to bat', '#ffcf5c');
    if (batTex) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.5, 0.62).rotateX(-Math.PI / 2).rotateY(Math.PI),
        new THREE.MeshBasicMaterial({map: batTex, transparent: true, toneMapped: false})
      );
      sign.position.set(0, 0.028, BATTER_ZONE_Z + 2.1);
      this.pitch.add(sign);
    }

    // 5. Red leather cricket ball + subtle white seam & highlight ring so it reads clearly down the pitch
    this.ballGroup = new THREE.Group();
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.082, 14, 10),
      new THREE.MeshStandardMaterial({color: 0xc81d25, roughness: 0.38, metalness: 0.08})
    );
    const seamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.084, 0.084, 0.016, 14),
      new THREE.MeshBasicMaterial({color: 0xfff8e7, toneMapped: false})
    );
    seamMesh.rotation.z = Math.PI / 2;
    this.ballHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.11, 0.16, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({color: 0xffe599, transparent: true, opacity: 0.45, side: THREE.DoubleSide, toneMapped: false})
    );
    this.ballGroup.add(ballMesh, seamMesh);
    this.pitch.add(this.ballGroup, this.ballHalo);
    this._syncBallVisual();

    // 6. Player-held cricket bat (shown automatically while standing in the Batter Zone)
    if (this.playerAvatar) {
      this.playerBatPivot = new THREE.Group();
      this.playerBatPivot.position.set(-0.28, 0.92, -0.32);
      this.playerBatPivot.rotation.set(0.45, 0, -0.22);
      this.playerBatPivot.visible = false;
      this.playerBatPivot.add(createBatMesh());
      this.playerAvatar.add(this.playerBatPivot);
    }

    campus.add(this.pitch);
    this.pitch.updateWorldMatrix(true, true);
    this.placed = true;
    return true;
  }

  async _loadFielders() {
    if (this.loadingActors || this.actorsLoaded) return;
    this.loadingActors = true;
    try {
      const manGltf = await loadStageMan();
      for (const [idx, [id, x, z, yaw, shirtHex, pantsHex, hasBat]] of ROSTER.entries()) {
        const guest = createStageGuest(manGltf, idx + 50);
        const shirt = new THREE.Color(shirtHex);
        const pants = new THREE.Color(pantsHex);
        guest.rig.root.traverse(node => {
          if (!node.isSkinnedMesh) return;
          const colors = node.geometry.attributes.color;
          for (const range of manGltf.clothingRanges) {
            const shade = range.material === 'Shirt' ? shirt : range.material === 'Pants' ? pants : null;
            if (!shade) continue;
            for (let i = range.start; i < range.start + range.count; i++) {
              colors.setXYZ(i, shade.r, shade.g, shade.b);
            }
          }
          colors.needsUpdate = true;
        });
        guest.rig.root.scale.setScalar(1.0);
        guest.rig.setAnimation('Idle');
        guest.rig.mixer.update(idx * 0.37);
        guest.rig.root.position.set(x, 0, z);
        guest.rig.root.rotation.y = yaw;

        let batPivot = null;
        if (hasBat) {
          batPivot = new THREE.Group();
          batPivot.position.set(0.26, 0.92, 0.30);
          batPivot.rotation.set(-0.42, 0, 0.22);
          batPivot.add(createBatMesh());
          guest.rig.root.add(batPivot);
        }
        this.pitch.add(guest.rig.root);
        this.actors.set(id, {guest, homeX: x, homeZ: z, homeYaw: yaw, batPivot, swingTimer: 0});
      }
      this.actorsLoaded = true;
    } catch (error) {
      console.warn('Cricket match players could not load.', error);
      this.retryAt = performance.now() + 15000;
    } finally {
      this.loadingActors = false;
    }
  }

  _resetBails() {
    this.bailFlyTimer = 0;
    for (const b of this.bails) {
      b.mesh.position.copy(b.home);
      b.mesh.rotation.set(0, 0, 0);
      b.vel.set(0, 0, 0);
    }
  }

  _knockBails(end = 1) {
    this.bailFlyTimer = 1.4;
    for (const b of this.bails) {
      if (b.end !== end) continue;
      b.vel.set(b.side * (1.4 + this._rand() * 1.4), 3.6 + this._rand() * 1.8, end * (2.2 + this._rand() * 1.6));
    }
  }

  _setFielderReaction(actionName) {
    for (const [id, actor] of this.actors) {
      if (id === 'umpire') {
        actor.guest.rig.setAnimation(actionName === 'Cheer' ? 'Wave' : 'Idle');
      } else if (!['striker', 'nonStriker'].includes(id)) {
        actor.guest.rig.setAnimation(actionName);
      }
    }
  }

  _recordBall(runsAdded, wicketFell, text, context, sfx) {
    this.balls++;
    this.runs += runsAdded;
    if (wicketFell) this.wickets++;
    this.commentary = text;
    if (sfx) this._playSound(context, sfx);
  }

  _syncBallVisual() {
    if (!this.ballGroup) return;
    this.ballGroup.position.copy(this.ballPos);
    this.ballGroup.rotation.x += 0.25;
    if (this.ballHalo) {
      this.ballHalo.position.set(this.ballPos.x, 0.03, this.ballPos.z);
      const scale = Math.max(0.45, 1.35 - this.ballPos.y * 0.22);
      this.ballHalo.scale.setScalar(scale);
    }
  }

  getScoreText() {
    const overs = `${Math.floor(this.balls / 6)}.${this.balls % 6}`;
    return `Campus XI ${this.runs}/${this.wickets} (${overs} ov)`;
  }

  getScorecardState() {
    return {
      runs: this.runs,
      wickets: this.wickets,
      overs: `${Math.floor(this.balls / 6)}.${this.balls % 6}`,
      detail: this.commentary,
    };
  }

  isNearby(worldPoint, distance = SCORECARD_DISTANCE) {
    return this.placed && this.pitch.position.distanceTo(worldPoint) <= distance;
  }

  getZoneForPoint(worldPoint) {
    if (!this.placed) return null;
    this._localPlayer.copy(worldPoint);
    this.pitch.worldToLocal(this._localPlayer);
    if (Math.abs(this._localPlayer.y) > 2.6) return null;
    const dBowl = Math.hypot(this._localPlayer.x, this._localPlayer.z - BOWLER_ZONE_Z);
    if (dBowl <= ZONE_RADIUS) return 'bowler';
    const dBat = Math.hypot(this._localPlayer.x, this._localPlayer.z - BATTER_ZONE_Z);
    if (dBat <= ZONE_RADIUS) return 'batter';
    if (this.multiplayer && this.state === 'hit' && this.ballPos.distanceTo(this._localPlayer) <= 3.8) return 'fielder';
    return null;
  }

  getPromptState() {
    if (!this.role) return {visible: false};
    if (this.role === 'fielder') {
      return {
        visible: true,
        role: 'fielder',
        key: 'B',
        actionLabel: 'Catch · B',
        ready: this.ballPos.distanceTo(this._localPlayer) <= 2.6,
        score: this.getScoreText(),
        detail: 'Get close to the ball and press B to catch!',
      };
    }
    if (this.role === 'bowler') {
      const readyToBowl = this.state === 'idle' || this.state === 'resetting';
      return {
        visible: true,
        role: 'bowler',
        key: 'B',
        actionLabel: readyToBowl ? 'Throw ball · Bowl' : 'Delivery in play…',
        ready: readyToBowl,
        score: this.getScoreText(),
        detail: this.commentary,
      };
    }
    if (this.multiplayer) {
      const incoming = this.state === 'bowling';
      const running = this.state === 'hit';
      return {
        visible: true,
        role: 'batter',
        key: 'B',
        actionLabel: running ? 'Run · B' : 'Bat · B',
        ready: incoming || running,
        score: this.getScoreText(),
        detail: running ? `${this.pendingRuns} run${this.pendingRuns === 1 ? '' : 's'} · press B to run`
          : incoming ? 'Ball incoming — press B to swing!'
            : 'Waiting for the other player to bowl.',
      };
    }
    const incoming = this.state === 'bowling';
    return {
      visible: true,
      role: 'batter',
      key: 'B',
      actionLabel: incoming ? 'NOW! Bat the ball' : 'Bat for next ball',
      ready: true,
      score: this.getScoreText(),
      detail: incoming ? 'Ball incoming — press B to swing!' : this.commentary,
    };
  }

  // Triggered when the player presses 'B' (or taps the popup button) inside Bowler or Batter zone
  triggerAction(heading = 0, context = null) {
    if (!this.placed || !this.role) return false;

    if (this.role === 'bowler') {
      if (this.state === 'bowling' || this.state === 'windup') return false;
      this._resetBails();
      this._setFielderReaction('Idle');
      this.playerThrowTimer = 0.55;

      // Bowl from the player's current x offset inside the bowling crease toward the batting stumps,
      // influenced subtly by the player's camera heading for line variation!
      const startX = THREE.MathUtils.clamp(this._localPlayer.x, -1.25, 1.25);
      const aimX = THREE.MathUtils.clamp(-Math.sin(heading) * 1.35 + (this._rand() - 0.5) * 0.22, -0.85, 0.85);
      const speedZ = 21.5 + this._rand() * 3.5; // brisk match pace (~80-90 km/h scaled for clear visual tracking)
      const flightToPitch = 14.5 / speedZ;
      const vy = (0.085 - 1.62 + 0.5 * GRAVITY * flightToPitch * flightToPitch) / flightToPitch;

      this.ballPos.set(startX, 1.62, BOWLER_ZONE_Z + 0.9);
      this.ballVel.set((aimX - startX) / ((BATTER_ZONE_Z - BOWLER_ZONE_Z) / speedZ), vy, speedZ);
      this.bounced = false;
      this.deliverySource = 'player';
      this.aiBatAttempted = false;
      this.state = 'bowling';
      this.stateTimer = 3.2;
      this.commentary = 'Steaming in — ball delivered down the pitch!';
      this._playSound(context, 'bowl');
      if (this.multiplayer) this._sendNetworkEvent('bowl', 'b', {p: this.ballPos.toArray(), v: this.ballVel.toArray()});
      return true;
    }

    if (this.role === 'batter') {
      this.playerBatTimer = 0.45;
      if (this.multiplayer) {
        if (this.state === 'hit') {
          if (this.isHost) {
            this.pendingRuns = Math.min(6, this.pendingRuns + 1);
            this.commentary = `${this.pendingRuns} run${this.pendingRuns === 1 ? '' : 's'} in progress`;
          } else {
            this._sendNetworkEvent('run', 'h', {p: this.ballPos.toArray(), v: this.ballVel.toArray()});
          }
          return true;
        }
        if (this.state !== 'bowling') return false;
        if (this.isHost) {
          if (this.ballPos.z >= -3.5 && this.ballPos.z <= STUMP_Z + 0.6) this._resolvePlayerBatSwing(heading, context);
          else this.pendingRemoteHeading = heading;
        } else {
          this._sendNetworkEvent('swing', 'h', {h: heading});
        }
        return true;
      }
      // If bowler hasn't released yet, immediately trigger delivery + queue a buffered swing window
      if (this.state === 'idle' || this.state === 'resetting' || this.state === 'windup') {
        this._startAiBowl(context, true);
        this.swingQueued = 1.15;
        return true;
      }
      if (this.state === 'bowling') {
        if (this.ballPos.z >= -3.5 && this.ballPos.z <= STUMP_Z + 0.6) {
          this._resolvePlayerBatSwing(heading, context);
        } else {
          // Ball just left bowler's hand — buffer swing until it reaches hitting zone
          this.swingQueued = 0.85;
        }
        return true;
      }
    }
    if (this.role === 'fielder' && this.state === 'hit' && this.ballPos.distanceTo(this._localPlayer) <= 2.6) {
      if (this.isHost) {
        this._recordBall(0, true, 'CAUGHT! The fielder takes the catch!', context, 'wicket');
        this._setFielderReaction('Cheer');
        this.state = 'resetting';
        this.stateTimer = 1.2;
      } else {
        this._sendNetworkEvent('catch', 'f', {p: this.ballPos.toArray(), v: this.ballVel.toArray()});
      }
      return true;
    }
    return false;
  }

  _startAiBowl(context = null, immediate = false) {
    this._resetBails();
    this._setFielderReaction('Idle');
    const bowler = this.actors.get('bowler');
    if (!immediate && this.state !== 'windup') {
      this.state = 'windup';
      this.stateTimer = 0.55;
      if (bowler) bowler.guest.rig.setAnimation('Cheer');
      return;
    }
    if (bowler) bowler.guest.rig.setAnimation('Wave');
    const startX = 0.18 + (this._rand() - 0.5) * 0.35;
    const targetX = (this._rand() - 0.5) * 0.34;
    const speedZ = this.role === 'batter' ? 18.8 + this._rand() * 2.4 : 20.5 + this._rand() * 2.5;
    const pitchDist = 13.8 + this._rand() * 2.2;
    const tPitch = pitchDist / speedZ;
    const vy = (0.085 - 1.65 + 0.5 * GRAVITY * tPitch * tPitch) / tPitch;

    this.ballPos.set(startX, 1.65, -9.85);
    this.ballVel.set((targetX - startX) / (19.9 / speedZ), vy, speedZ);
    this.bounced = false;
    this.deliverySource = 'ai';
    this.aiBatAttempted = false;
    this.state = 'bowling';
    this.stateTimer = 3.5;
    if (this.role === 'batter') {
      this.commentary = 'Ball on its way — press B to bat!';
    }
    this._playSound(context, 'bowl');
  }

  _resolvePlayerBatSwing(heading = 0, context = null) {
    this.swingQueued = 0;
    const distFromSweetSpot = Math.abs(this.ballPos.z - (BATTER_ZONE_Z - 0.45));
    // Aim shot horizontally toward where the player is looking (defaulting back down the ground)
    const lookX = -Math.sin(heading);
    const lookZ = -Math.cos(heading);
    const aimDirX = Math.abs(lookX) > 0.15 ? lookX : (this._rand() - 0.5) * 1.1;
    const aimDirZ = lookZ < 0.2 ? -Math.max(0.45, Math.abs(lookZ)) : -0.75;
    const norm = Math.hypot(aimDirX, aimDirZ) || 1;
    const dx = aimDirX / norm;
    const dz = aimDirZ / norm;

    this.ballPos.y = Math.max(0.42, this.ballPos.y);
    if (distFromSweetSpot < 2.3) {
      const isSix = distFromSweetSpot < 1.05 || this._rand() > 0.45;
      const speedH = isSix ? 22 + this._rand() * 4 : 18 + this._rand() * 3;
      this.ballVel.set(dx * speedH, isSix ? 11.8 + this._rand() * 2.2 : 3.2 + this._rand() * 1.6, dz * speedH);
      if (this.multiplayer) {
        this.pendingRuns = 0;
        this.commentary = 'Big hit! Run between the wickets or field the catch.';
        this._playSound(context, 'bat');
      } else {
        this._recordBall(
          isSix ? 6 : 4,
          false,
          isSix ? 'SIX RUNS! Launched high over the boundary!' : 'FOUR RUNS! Cracked cleanly across the turf!',
          context,
          'bat'
        );
      }
      this._setFielderReaction('Cheer');
    } else {
      const runs = distFromSweetSpot < 4.5 ? 2 : 1;
      const speedH = 12 + this._rand() * 3.5;
      this.ballVel.set(dx * speedH, 2.4 + this._rand() * 1.5, dz * speedH);
      if (this.multiplayer) {
        this.pendingRuns = 0;
        this.commentary = 'Worked into the outfield — press B to run.';
        this._playSound(context, 'bat');
      } else {
        this._recordBall(runs, false, `${runs} run${runs > 1 ? 's' : ''}! Worked into the outfield gap.`, context, 'bat');
      }
      this._setFielderReaction('Clap');
    }
    this.state = 'hit';
    this.stateTimer = 2.1;
    this.hitIsWicket = false;
  }

  _resolveAiBatAttempt(context = null) {
    this.aiBatAttempted = true;
    const striker = this.actors.get('striker');
    if (striker) {
      striker.swingTimer = 0.45;
      striker.guest.rig.setAnimation('DanceDisco');
    }

    const onStumps = Math.abs(this.ballPos.x) < 0.24 && this.ballPos.y < 0.78;
    const roll = this._rand();
    // Reward accurate player bowling on the stumps with dramatic clean-bowled wickets!
    if (onStumps && roll < (this.deliverySource === 'player' ? 0.46 : 0.18)) {
      return; // Striker beaten — ball continues into the stumps!
    }
    if (!onStumps && Math.abs(this.ballPos.x) > 0.68 && roll < 0.55) {
      return; // Left alone / swing and miss outside off
    }

    const angle = (this._rand() - 0.5) * 1.9;
    const dx = Math.sin(angle);
    const dz = -Math.cos(angle);
    if (roll > 0.76) {
      const six = roll > 0.9;
      const speedH = six ? 21.5 : 17.5;
      this.ballVel.set(dx * speedH, six ? 11.2 : 2.9, dz * speedH);
      this._recordBall(six ? 6 : 4, false, six ? 'Batter smashes a SIX!' : 'Driven for FOUR past cover!', context, 'bat');
      this._setFielderReaction('Clap');
    } else {
      const runs = roll > 0.44 ? 1 : 0;
      const speedH = 8.5 + this._rand() * 4;
      this.ballVel.set(dx * speedH, 1.8, dz * speedH);
      this._recordBall(runs, false, runs ? 'Quick single pushed to mid-off.' : 'Solid defensive block — dot ball!', context, 'bat');
    }
    this.state = 'hit';
    this.stateTimer = 2.0;
  }

  update(time, dt, player, active, heading = 0, context = null, soundEnabled = true, reducedMotion = false) {
    if (!this.placed) return;
    const distance = this.pitch.position.distanceTo(player);
    this.soundVolume = soundEnabled && active ? cricketSoundVolume(distance) : 0;
    const audioCtx = this.soundVolume > 0 ? context : null;

    // Load fielders on demand when approaching the playing field
    if (distance < 96 && !this.actorsLoaded && time >= this.retryAt) {
      this._loadFielders();
    }

    const visible = distance < 105;
    for (const actor of this.actors.values()) actor.guest.rig.root.visible = visible;
    if (this.ballGroup) this.ballGroup.visible = visible;
    if (this.ballHalo) this.ballHalo.visible = visible;

    const previousRole = this.role;
    this.role = active ? this.getZoneForPoint(player) : null;
    if (this.role !== previousRole) {
      this.swingQueued = 0;
      if (this.multiplayer) {
        if (this.role === 'bowler') this.commentary = 'You are bowling. Press B to deliver the ball.';
        else if (this.role === 'batter') this.commentary = 'You are batting. Wait for the delivery.';
      } else if (this.role === 'bowler') {
        this.state = 'idle';
        this.stateTimer = 0.2;
        this.ballPos.set(this._localPlayer.x, 1.25, BOWLER_ZONE_Z + 0.6);
        this._syncBallVisual();
        this.commentary = 'You have the ball! Press B to bowl at the stumps.';
      } else if (this.role === 'batter') {
        this.state = 'idle';
        this.stateTimer = 0.65;
        this.commentary = 'Taking guard at the crease — press B to bat!';
      }
    }

    // Pulse interactive zone rings gently and step NPC counterpart aside when player takes their spot
    if (!reducedMotion && visible) {
      const pulse = 0.55 + 0.25 * Math.sin(time * 0.0045);
      this.bowlerRing.material.opacity = this.role === 'bowler' ? 0.92 : pulse;
      this.batterRing.material.opacity = this.role === 'batter' ? 0.92 : pulse;
    }

    const bowlerActor = this.actors.get('bowler');
    if (bowlerActor) {
      const targetX = this.role === 'bowler' ? -2.45 : bowlerActor.homeX;
      bowlerActor.guest.rig.root.position.x = THREE.MathUtils.damp(bowlerActor.guest.rig.root.position.x, targetX, 7, dt);
    }
    const strikerActor = this.actors.get('striker');
    if (strikerActor) {
      const targetX = this.role === 'batter' ? 2.65 : strikerActor.homeX;
      strikerActor.guest.rig.root.position.x = THREE.MathUtils.damp(strikerActor.guest.rig.root.position.x, targetX, 7, dt);
      if (strikerActor.swingTimer > 0) {
        strikerActor.swingTimer = Math.max(0, strikerActor.swingTimer - dt);
        if (strikerActor.batPivot) {
          const swing = Math.sin((1 - strikerActor.swingTimer / 0.45) * Math.PI);
          strikerActor.batPivot.rotation.x = -0.42 - swing * 1.45;
        }
        if (strikerActor.swingTimer === 0) strikerActor.guest.rig.setAnimation('Idle');
      } else if (strikerActor.batPivot) {
        strikerActor.batPivot.rotation.x = -0.42;
      }
    }

    // Animate player's own held cricket bat when standing in the Batter Zone
    if (this.playerBatPivot) {
      this.playerBatPivot.visible = this.role === 'batter';
      if (this.playerBatTimer > 0) {
        this.playerBatTimer = Math.max(0, this.playerBatTimer - dt);
        const swing = Math.sin((1 - this.playerBatTimer / 0.45) * Math.PI);
        this.playerBatPivot.rotation.set(0.45 + swing * 1.55, swing * 0.45, -0.22 - swing * 0.35);
      } else {
        this.playerBatPivot.rotation.set(0.45, 0, -0.22);
      }
    }
    if (this.playerThrowTimer > 0) this.playerThrowTimer = Math.max(0, this.playerThrowTimer - dt);

    // Animate flying bails after a wicket
    if (this.bailFlyTimer > 0) {
      this.bailFlyTimer = Math.max(0, this.bailFlyTimer - dt);
      for (const b of this.bails) {
        if (b.vel.lengthSq() === 0) continue;
        b.vel.y -= GRAVITY * dt;
        b.mesh.position.addScaledVector(b.vel, dt);
        b.mesh.rotation.x += dt * 9;
        b.mesh.rotation.z += dt * 7 * b.side;
        if (b.mesh.position.y < 0.02) {
          b.mesh.position.y = 0.02;
          b.vel.multiplyScalar(0.35);
          b.vel.y = Math.abs(b.vel.y) * 0.3;
        }
      }
    }

    if ((!active && !this.multiplayer) || (!visible && !this.multiplayer)) return;
    if (this.multiplayer && !this.isHost) {
      if (this.hasNetworkState) this.ballPos.lerp(this.networkBallTarget, 1 - Math.exp(-18 * dt));
      this._syncBallVisual();
      return;
    }

    // Match state machine
    if (this.swingQueued > 0) this.swingQueued = Math.max(0, this.swingQueued - dt);

    if (this.state === 'idle' || this.state === 'resetting') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        if (this.multiplayer) {
          this.state = 'idle';
          this.stateTimer = 0.2;
          if (this.role === 'bowler') {
            this.ballPos.set(THREE.MathUtils.clamp(this._localPlayer.x, -1.2, 1.2), 1.25, BOWLER_ZONE_Z + 0.6);
            this._syncBallVisual();
          }
        } else if (this.role === 'bowler') {
          // Wait for the human bowler to press B! Keep ball ready at bowling crease.
          this.state = 'idle';
          this.ballPos.set(THREE.MathUtils.clamp(this._localPlayer.x, -1.2, 1.2), 1.25, BOWLER_ZONE_Z + 0.6);
          this._syncBallVisual();
        } else {
          // AI bowler bowls to either the human batter or the AI striker
          this._startAiBowl(audioCtx, false);
        }
      }
    } else if (this.state === 'windup') {
      this.stateTimer -= dt;
      this.ballPos.set(0.22, 1.55, -10.8 + (0.55 - this.stateTimer) * 1.8);
      this._syncBallVisual();
      if (this.stateTimer <= 0) this._startAiBowl(audioCtx, true);
    } else if (this.state === 'bowling') {
      this.stateTimer -= dt;
      this.ballVel.y -= GRAVITY * dt;
      this.ballPos.addScaledVector(this.ballVel, dt);
      if (this.ballPos.y <= 0.085) {
        this.ballPos.y = 0.085;
        this.ballVel.y = Math.abs(this.ballVel.y) * 0.58;
        if (!this.bounced) {
          this.bounced = true;
          this._playSound(audioCtx, 'bounce');
        }
      }
      this._syncBallVisual();

      // Check buffered player bat swing or AI batter swing at the popping crease
      if (this.multiplayer) {
        if (this.pendingRemoteHeading !== null && this.ballPos.z >= BATTER_ZONE_Z - 1.35) {
          const swingHeading = this.pendingRemoteHeading;
          this.pendingRemoteHeading = null;
          this._resolvePlayerBatSwing(swingHeading, audioCtx);
        }
      } else if (this.role === 'batter') {
        if (this.swingQueued > 0 && this.ballPos.z >= BATTER_ZONE_Z - 1.35) {
          this._resolvePlayerBatSwing(heading, audioCtx);
        }
      } else if (!this.aiBatAttempted && this.ballPos.z >= BATTER_ZONE_Z - 0.55) {
        this._resolveAiBatAttempt(audioCtx);
      }

      // Check if unhit ball crashes into the batting stumps or reaches the wicketkeeper
      if (this.state === 'bowling' && this.ballPos.z >= STUMP_Z) {
        if (Math.abs(this.ballPos.x) <= 0.23 && this.ballPos.y <= 0.76) {
          this._knockBails(1);
          this.ballVel.set((this._rand() - 0.5) * 3, 2.2, 3.5);
          this._recordBall(
            0,
            true,
            this.role === 'bowler' ? 'BOWLED HIM! WICKET! Timber flying!' : 'CLEAN BOWLED! Middle stump knocked back!',
            audioCtx,
            'wicket'
          );
          this._setFielderReaction('Cheer');
          this.state = 'hit';
          this.stateTimer = 2.0;
          this.hitIsWicket = true;
        } else if (this.ballPos.z >= 12.1 || this.stateTimer <= 0) {
          this.ballPos.set(0, 0.95, 11.85);
          this._syncBallVisual();
          this._recordBall(0, false, 'Collected cleanly by the wicketkeeper — dot ball.', audioCtx, null);
          this.state = 'resetting';
          this.stateTimer = this.role === 'batter' ? 1.5 : 2.2;
        }
      }
    } else if (this.state === 'hit') {
      this.stateTimer -= dt;
      this.ballVel.y -= GRAVITY * dt;
      this.ballPos.addScaledVector(this.ballVel, dt);
      if (this.ballPos.y <= 0.085) {
        this.ballPos.y = 0.085;
        this.ballVel.y = Math.abs(this.ballVel.y) * 0.45;
        this.ballVel.x *= Math.max(0, 1 - dt * 1.8);
        this.ballVel.z *= Math.max(0, 1 - dt * 1.8);
      }
      this._syncBallVisual();
      if (this.stateTimer <= 0) {
        if (this.multiplayer && !this.hitIsWicket) {
          const runs = this.pendingRuns;
          this._recordBall(runs, false, runs ? `${runs} run${runs === 1 ? '' : 's'} completed.` : 'Fielded — dot ball.', audioCtx, null);
          this.pendingRuns = 0;
        }
        this._setFielderReaction('Idle');
        this._resetBails();
        this.state = 'resetting';
        this.stateTimer = this.role === 'batter' ? 1.2 : (this.role === 'bowler' ? 0.2 : 2.4);
        this.hitIsWicket = false;
      }
    }

    if (this.multiplayer && this.isHost && time - this.lastSyncAt >= 50) {
      this.lastSyncAt = time;
      this.sendEvent?.({
        k: 'sync', r: 's', s: ++this.networkSequence, p: this.ballPos.toArray(), v: this.ballVel.toArray(),
        a: this.state, n: this.runs, w: this.wickets, b: this.balls, c: this.pendingRuns,
      });
    }

    // Throttle fielder skeletal animation updates (20 Hz near pitch, 10 Hz far)
    if (this.actors.size) {
      this.actorElapsed += dt;
      const interval = distance < 38 ? 1 / 20 : 1 / 10;
      if (this.actorElapsed >= interval) {
        const step = Math.min(this.actorElapsed, 0.12);
        this.actorElapsed = 0;
        for (const actor of this.actors.values()) {
          actor.guest.rig.mixer.update(step);
        }
      }
    }
  }
}

export function addCricketPitch(campus, renderer, colliders, playerAvatar = null) {
  const match = new CricketMatch();
  match.place(campus, renderer, colliders, playerAvatar);
  return match;
}
