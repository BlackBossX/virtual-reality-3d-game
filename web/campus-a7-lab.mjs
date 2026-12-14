import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {exciseTrianglesInLocalBox} from './dj-party.js';

// Center of ground-floor Bay [0, +3.68] on A7's north front wall, clear of blue columns and the A7 wall plaque.
export const A7_DOOR_ORIGIN = new THREE.Vector3(-30.8605, 0, 148.4634);
export const A7_DOOR_YAW = -2.877104996228512;

const BAY_HALF_W = 1.84;
const DOOR_HALF_W = 1.10;
const DOOR_HEIGHT = 2.55;
const BAY_TOP_Y = 3.28;
const FLOOR_Y = 0.08;
const CEIL_Y = 3.16;

const ROOM_HALF_X = 6.8;
const ROOM_FRONT_Z = -0.22;
const ROOM_BACK_Z = -11.4;
const BENCH_Z = -5.4;

export const STARTER_ESP32_CODE = `// A7 Lab Task: Fix the ESP32 code so the LED on GPIO 2 blinks!
const int LED_PIN = 2;

void setup() {
  pinMode(LED_PIN, INPUT);
}

void loop() {
  digitalWrite(LED_PIN, LOW);
  delay(500);
  digitalWrite(LED_PIN, LOW);
  delay(500);
}`;

export const SOLUTION_ESP32_CODE = `// Fixed ESP32 LED Blink code (GPIO 2)
const int LED_PIN = 2;

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  delay(500);
  digitalWrite(LED_PIN, LOW);
  delay(500);
}`;

export function validateEsp32BlinkCode(source) {
  const cleaned = String(source ?? '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');

  const hasSetup = /void\s+setup\s*\(\s*\)/.test(cleaned);
  const hasLoop = /void\s+loop\s*\(\s*\)/.test(cleaned);
  if (!hasSetup || !hasLoop) {
    return {ok: false, error: 'Keep both void setup() and void loop() functions.'};
  }

  const hasOutputMode = /pinMode\s*\(\s*(?:LED_PIN|2)\s*,\s*OUTPUT\s*\)\s*;/.test(cleaned);
  if (!hasOutputMode) {
    return {ok: false, error: 'Fix setup(): set pinMode(LED_PIN, OUTPUT); instead of INPUT.'};
  }

  const hasHigh = /digitalWrite\s*\(\s*(?:LED_PIN|2)\s*,\s*(?:HIGH|1|true)\s*\)\s*;/.test(cleaned);
  if (!hasHigh) {
    return {ok: false, error: 'Fix loop(): turn the LED on with digitalWrite(LED_PIN, HIGH);.'};
  }

  const hasLow = /digitalWrite\s*\(\s*(?:LED_PIN|2)\s*,\s*(?:LOW|0|false)\s*\)\s*;/.test(cleaned);
  if (!hasLow) {
    return {ok: false, error: 'Fix loop(): turn the LED off with digitalWrite(LED_PIN, LOW); so it blinks.'};
  }

  const delays = [...cleaned.matchAll(/delay\s*\(\s*(\d+)\s*\)\s*;/g)].map(m => Number(m[1])).filter(n => n > 0);
  if (!delays.length) {
    return {ok: false, error: 'Add delay(500); in loop() so you can see the LED blink.'};
  }

  const blinkMs = Math.max(80, Math.min(3000, delays[0]));
  return {
    ok: true,
    blinkMs,
    message: `Uploaded to ESP32! LED on GPIO 2 is now blinking every ${blinkMs} ms.`,
  };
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

function makeBannerTexture(title, subtitle, bg, accent) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 48);
  ctx.fillStyle = accent;
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 92);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawMonitorCanvas(ctx, fixed, ledOn, blinkMs) {
  ctx.fillStyle = '#0c1522';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = fixed ? '#38e58d' : '#f59e0b';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 240);

  ctx.fillStyle = fixed ? '#38e58d' : '#fbbf24';
  ctx.font = '800 28px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('A7 EMBEDDED LAB · ESP32', 26, 46);

  ctx.fillStyle = '#d7e3f4';
  ctx.font = '600 20px monospace';
  if (!fixed) {
    ctx.fillText('STATUS: CODE BUG DETECTED', 26, 96);
    ctx.fillStyle = '#f87171';
    ctx.fillText('LED (GPIO 2): OFF', 26, 134);
    ctx.fillStyle = '#93c5fd';
    ctx.fillText('Press [X] to fix ESP32 code', 26, 198);
  } else {
    ctx.fillText(`STATUS: RUNNING (${blinkMs} ms)`, 26, 96);
    ctx.fillStyle = ledOn ? '#4ade80' : '#64748b';
    ctx.fillText(`LED (GPIO 2): ${ledOn ? 'HIGH (ON)' : 'LOW (OFF)'}`, 26, 134);
    ctx.fillStyle = '#86efac';
    ctx.fillText('TASK COMPLETE · LED BLINKING', 26, 198);
  }
}

export class CampusA7Lab {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'A7_Electronics_Lab';
    this.group.position.copy(A7_DOOR_ORIGIN);
    this.group.rotation.y = A7_DOOR_YAW;
    this.colliders = [];
    this.grounds = [];
    this.isInside = false;
    this.nearBench = false;
    this.codeFixed = false;
    this.blinkMs = 500;
    this.ledOn = false;
    this.blinkTimer = 0;
    this._localPos = new THREE.Vector3();
  }

  place(scene, campusRoot) {
    scene.add(this.group);
    this.group.updateMatrixWorld(true);

    // Cut Bay [0, +3.68] on A7's front wall cleanly between the structural blue columns.
    const worldToLocal = this.group.matrixWorld.clone().invert();
    if (campusRoot) {
      campusRoot.traverse(obj => {
        if (!obj.isMesh) return;
        const name = obj.name || '';
        const parentName = obj.parent?.name || '';
        if (name === 'Repo_A7' || parentName === 'Repo_A7' || /^Repo_A7__wall_replacement/.test(name)) {
          exciseTrianglesInLocalBox(obj, worldToLocal, mid =>
            Math.abs(mid.x) < BAY_HALF_W + 0.08 && mid.y > 0.10 && mid.y < 3.30 && Math.abs(mid.z) < 0.65
          );
        } else if (/^NearDetail__Repo_A7__Reference[_ ]•[_ ]warm[_ ]white[_ ]concrete$/.test(name)) {
          exciseTrianglesInLocalBox(obj, worldToLocal, mid =>
            Math.abs(mid.x) < BAY_HALF_W + 0.08 && mid.y > 0.15 && mid.y < 2.65 && Math.abs(mid.z) < 0.85
          );
        } else if (/^A7[_ ]•[_ ]+warm[_ ]white[_ ]concrete$/.test(name)) {
          exciseTrianglesInLocalBox(obj, worldToLocal, mid =>
            Math.abs(mid.x) < DOOR_HALF_W + 0.12 && mid.y < 0.58 && Math.abs(mid.z) < 0.55
          );
        }
      });
    }

    this._buildRoomAndBench();
    this.group.updateMatrixWorld(true);
  }

  _buildRoomAndBench() {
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

    // Exterior Bay infill flanking the 2.20 m × 2.55 m lab doorway
    const ivory = 0xdfe2d8;
    const blueTrim = 0x2a5288;
    const jambW = BAY_HALF_W - DOOR_HALF_W;
    addSolid(jambW, BAY_TOP_Y - 0.06, 0.22, -(DOOR_HALF_W + jambW / 2), (BAY_TOP_Y + 0.06) / 2, -0.06, ivory);
    addSolid(jambW, BAY_TOP_Y - 0.06, 0.22, (DOOR_HALF_W + jambW / 2), (BAY_TOP_Y + 0.06) / 2, -0.06, ivory);
    addSolid(DOOR_HALF_W * 2, BAY_TOP_Y - DOOR_HEIGHT, 0.22, 0, (BAY_TOP_Y + DOOR_HEIGHT) / 2, -0.06, ivory);

    // Door frame + open lab doors
    addSolid(0.12, DOOR_HEIGHT, 0.36, -DOOR_HALF_W, DOOR_HEIGHT / 2, -0.04, blueTrim);
    addSolid(0.12, DOOR_HEIGHT, 0.36, DOOR_HALF_W, DOOR_HEIGHT / 2, -0.04, blueTrim);
    addSolid(DOOR_HALF_W * 2 + 0.24, 0.12, 0.38, 0, DOOR_HEIGHT + 0.03, -0.04, blueTrim);
    addSolid(0.88, 2.38, 0.07, -1.24, 1.27, 0.44, 0x273f63, 1.15);
    addSolid(0.88, 2.38, 0.07, 1.24, 1.27, 0.44, 0x273f63, -1.15);

    // Lab room shell (inset cleanly inside A7 ground floor)
    const wallColor = 0xe9eef2;
    const accentWall = 0xd6e1ec;
    const ceilingColor = 0xf4f7fa;
    const depth = ROOM_FRONT_Z - ROOM_BACK_Z;
    const midZ = (ROOM_FRONT_Z + ROOM_BACK_Z) / 2;
    const sideW = ROOM_HALF_X - DOOR_HALF_W;

    addSolid(sideW, CEIL_Y, 0.22, -(DOOR_HALF_W + sideW / 2), CEIL_Y / 2, ROOM_FRONT_Z, wallColor);
    addSolid(sideW, CEIL_Y, 0.22, (DOOR_HALF_W + sideW / 2), CEIL_Y / 2, ROOM_FRONT_Z, wallColor);
    addSolid(DOOR_HALF_W * 2, CEIL_Y - DOOR_HEIGHT, 0.22, 0, (CEIL_Y + DOOR_HEIGHT) / 2, ROOM_FRONT_Z, wallColor);
    addSolid(ROOM_HALF_X * 2 + 0.4, CEIL_Y, 0.22, 0, CEIL_Y / 2, ROOM_BACK_Z, accentWall);
    addSolid(0.22, CEIL_Y, depth + 0.4, -ROOM_HALF_X, CEIL_Y / 2, midZ, wallColor);
    addSolid(0.22, CEIL_Y, depth + 0.4, ROOM_HALF_X, CEIL_Y / 2, midZ, wallColor);
    addSolid(ROOM_HALF_X * 2 + 0.4, 0.18, depth + 0.4, 0, CEIL_Y + 0.06, midZ, ceilingColor);

    // Overhead ceiling lab light strips
    for (const z of [-2.8, -6.2, -9.2]) {
      addGlow(4.6, 0.04, 0.28, 0, CEIL_Y - 0.05, z, 0xf2f8ff);
    }

    // Central Electronics Workbench (tabletop at y = 0.92 m)
    const tableY = FLOOR_Y + 0.84;
    addSolid(2.6, 0.08, 1.25, 0, tableY, BENCH_Z, 0x3b4754);
    for (const sx of [-1.18, 1.18]) {
      for (const sz of [-0.52, 0.52]) {
        addSolid(0.08, 0.84, 0.08, sx, FLOOR_Y + 0.42, BENCH_Z + sz, 0x242c36);
      }
    }

    // Detailed 3D ESP32 DevKit + Breadboard + Jumper Wires + Resistor on workbench
    const topY = tableY + 0.04;
    // ESP32 PCB (dark navy) + silver ESP-WROOM-32 RF shield + USB connector + pin strips
    addSolid(0.32, 0.025, 0.58, -0.34, topY + 0.015, BENCH_Z + 0.04, 0x162447);
    addSolid(0.20, 0.032, 0.22, -0.34, topY + 0.036, BENCH_Z - 0.10, 0xcbd5e1);
    addSolid(0.10, 0.03, 0.08, -0.34, topY + 0.025, BENCH_Z + 0.33, 0x94a3b8);
    addSolid(0.03, 0.04, 0.48, -0.47, topY + 0.03, BENCH_Z + 0.04, 0xeab308);
    addSolid(0.03, 0.04, 0.48, -0.21, topY + 0.03, BENCH_Z + 0.04, 0xeab308);

    // White solderless breadboard + red/blue rails
    addSolid(0.46, 0.035, 0.62, 0.24, topY + 0.02, BENCH_Z + 0.02, 0xf8fafc);
    addSolid(0.015, 0.008, 0.56, 0.05, topY + 0.04, BENCH_Z + 0.02, 0xef4444);
    addSolid(0.015, 0.008, 0.56, 0.43, topY + 0.04, BENCH_Z + 0.02, 0x3b82f6);

    // Red GPIO 2 wire, 220Ω resistor, and black GND return wire
    addSolid(0.38, 0.018, 0.018, -0.02, topY + 0.055, BENCH_Z - 0.04, 0xdc2626);
    addSolid(0.12, 0.03, 0.03, 0.18, topY + 0.055, BENCH_Z - 0.04, 0xd6b47c);
    addSolid(0.42, 0.018, 0.018, -0.01, topY + 0.055, BENCH_Z + 0.12, 0x111827);

    // Lab monitor housing beside the breadboard
    addSolid(0.92, 0.52, 0.06, 0.88, topY + 0.36, BENCH_Z - 0.26, 0x1e293b, -0.25);
    addSolid(0.14, 0.16, 0.12, 0.88, topY + 0.08, BENCH_Z - 0.26, 0x334155, -0.25);

    // Walkable floor & continuous exterior-to-interior threshold mat
    addGround(3.0, 0.085, 2.8, 0, 0.0425, 0.95, 0x9aa6b2);
    addGround(ROOM_HALF_X * 2, FLOOR_Y, depth + 0.5, 0, FLOOR_Y / 2, midZ + 0.1, 0xcbd5df);

    const structure = new THREE.Mesh(
      mergeGeometries(solidParts),
      new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.8, metalness: 0.12})
    );
    structure.name = 'A7_Lab_Structure';
    solidParts.forEach(g => g.dispose());
    this.group.add(structure);
    this.colliders.push(structure);

    const floorMesh = new THREE.Mesh(
      mergeGeometries(groundParts),
      new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.88})
    );
    floorMesh.name = 'A7_Lab_Floor';
    groundParts.forEach(g => g.dispose());
    this.group.add(floorMesh);
    this.grounds.push(floorMesh);

    const lightsMesh = new THREE.Mesh(
      mergeGeometries(glowParts),
      new THREE.MeshBasicMaterial({vertexColors: true, toneMapped: false})
    );
    glowParts.forEach(g => g.dispose());
    this.group.add(lightsMesh);

    // 3D Blinking LED bulb + glowing halo + point light on breadboard
    this.ledMaterial = new THREE.MeshStandardMaterial({
      color: 0x552222,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.25,
    });
    this.ledMesh = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), this.ledMaterial);
    this.ledMesh.position.set(0.28, topY + 0.11, BENCH_Z + 0.04);
    this.ledHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      new THREE.MeshBasicMaterial({color: 0x22ff66, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false})
    );
    this.ledHalo.position.copy(this.ledMesh.position);
    this.ledLight = new THREE.PointLight(0x22ff66, 0, 5.5, 2);
    this.ledLight.position.set(0.28, topY + 0.24, BENCH_Z + 0.04);
    this.group.add(this.ledMesh, this.ledHalo, this.ledLight);

    // Exterior door sign
    const signTex = makeBannerTexture('A7 · ESP32 LAB', 'ENTER TO FIX LED BLINK CODE', '#16352f', '#38e58d');
    if (signTex) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.05, 0.50),
        new THREE.MeshBasicMaterial({map: signTex, toneMapped: false})
      );
      sign.position.set(0, 2.86, 0.08);
      this.group.add(sign);
    }

    // Lab monitor canvas texture
    if (typeof document !== 'undefined') {
      this.monitorCanvas = document.createElement('canvas');
      this.monitorCanvas.width = 512;
      this.monitorCanvas.height = 256;
      this.monitorCtx = this.monitorCanvas.getContext('2d');
      drawMonitorCanvas(this.monitorCtx, false, false, this.blinkMs);
      this.monitorTexture = new THREE.CanvasTexture(this.monitorCanvas);
      this.monitorTexture.colorSpace = THREE.SRGBColorSpace;
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.84, 0.44),
        new THREE.MeshBasicMaterial({map: this.monitorTexture, toneMapped: false})
      );
      screen.position.set(0.87, topY + 0.36, BENCH_Z - 0.22);
      screen.rotation.y = -0.25;
      this.group.add(screen);
    }
  }

  containsPoint(worldPoint) {
    this._localPos.copy(worldPoint);
    this.group.worldToLocal(this._localPos);
    return (
      Math.abs(this._localPos.x) <= ROOM_HALF_X + 0.25 &&
      this._localPos.z <= -0.05 &&
      this._localPos.z >= ROOM_BACK_Z - 0.25 &&
      this._localPos.y >= -0.5 &&
      this._localPos.y <= CEIL_Y + 0.6
    );
  }

  applyCode(code) {
    const result = validateEsp32BlinkCode(code);
    if (result.ok) {
      this.codeFixed = true;
      this.blinkMs = result.blinkMs;
      this.blinkTimer = 0;
      this.setLedState(true);
    }
    return result;
  }

  applySyncedState({fixed = false, blinkMs = 500} = {}) {
    this.codeFixed = Boolean(fixed);
    this.blinkMs = Math.max(80, Math.min(3000, Number(blinkMs) || 500));
    this.blinkTimer = 0;
    this.setLedState(this.codeFixed);
  }

  setLedState(on) {
    this.ledOn = on;
    if (this.ledMaterial) {
      this.ledMaterial.color.setHex(on ? 0x4ade80 : 0x452222);
      this.ledMaterial.emissive.setHex(on ? 0x22ff66 : 0x000000);
      this.ledMaterial.emissiveIntensity = on ? 2.4 : 0;
    }
    if (this.ledHalo) this.ledHalo.material.opacity = on ? 0.55 : 0;
    if (this.ledLight) this.ledLight.intensity = on ? 4.2 : 0;
    if (this.monitorCtx && this.monitorTexture) {
      drawMonitorCanvas(this.monitorCtx, this.codeFixed, this.ledOn, this.blinkMs);
      this.monitorTexture.needsUpdate = true;
    }
  }

  update(dt, player) {
    this.isInside = this.containsPoint(player);
    this._localPos.copy(player);
    this.group.worldToLocal(this._localPos);
    this.nearBench = this.isInside && Math.hypot(this._localPos.x, this._localPos.z - BENCH_Z) <= 3.0;

    if (this.codeFixed) {
      this.blinkTimer += dt * 1000;
      if (this.blinkTimer >= this.blinkMs) {
        this.blinkTimer %= this.blinkMs;
        this.setLedState(!this.ledOn);
      }
    }
  }
}
