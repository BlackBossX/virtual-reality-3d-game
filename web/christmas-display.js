import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

function coloredBatch(parts, material) {
  const geometries = parts.map(([geometry, shade]) => {
    const color = new THREE.Color(shade);
    const values = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < values.length; i += 3) color.toArray(values, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
    return geometry;
  });
  const combined = mergeGeometries(geometries);
  for (const geometry of geometries) geometry.dispose();
  return new THREE.Mesh(combined, material);
}

function bellLoop(context) {
  // First phrase of Jingle Bells, played as quiet, short bell tones.
  const notes = [76, 76, 76, 0, 76, 76, 76, 0, 76, 79, 72, 74, 76];
  const rate = 16000;
  const step = .36;
  const buffer = context.createBuffer(1, rate * 10, rate);
  const samples = buffer.getChannelData(0);
  for (const [beat, note] of notes.entries()) {
    if (!note) continue;
    const offset = Math.round(beat * step * rate);
    const frequency = 440 * 2 ** ((note - 69) / 12);
    for (let i = 0; i < rate * .85; i++) {
      const t = i / rate;
      const phase = Math.PI * 2 * frequency * t;
      const attack = Math.min(1, t * 180);
      samples[offset + i] += attack * (
        .40 * Math.sin(phase) * Math.exp(-7 * t) +
        .12 * Math.sin(phase * 2.01) * Math.exp(-14 * t) +
        .05 * Math.sin(phase * 3.52) * Math.exp(-22 * t)
      );
    }
  }
  return buffer;
}

export class ChristmasDisplay {
  constructor() {
    this.effects = new THREE.Group();
    this.elapsed = 0;
  }

  place(tree, lighting) {
    // Positions are in metres. Keep the gifts and snow independent of tree scale.
    this.effects.scale.setScalar(1 / tree.scale.x);
    tree.add(this.effects);
    this.center = tree.getWorldPosition(new THREE.Vector3());
    const bulbPalette = [0xff6a46, 0xffd67a, 0x91dcff, 0x91f1bc];
    const bulbs = [];
    const ray = new THREE.Raycaster(undefined, undefined, 0, 2.8);
    const outward = new THREE.Vector3();
    for (let level = 0; level < 7; level++) {
      const count = 10 - level;
      for (let i = 0; i < count; i++) {
        const angle = i * Math.PI * 2 / count + level * .63;
        outward.set(Math.cos(angle), 0, Math.sin(angle));
        ray.ray.origin.copy(this.center).addScaledVector(outward, 2.8);
        ray.ray.origin.y += 1.26 + level * .69;
        ray.ray.direction.copy(outward).negate();
        const hit = ray.intersectObject(tree, true)[0];
        if (!hit) continue;
        const point = hit.point.sub(this.center).addScaledVector(outward, .06);
        const geometry = new THREE.OctahedronGeometry(.10).translate(point.x, point.y, point.z);
        bulbs.push([geometry, bulbPalette[(i + level) % bulbPalette.length]]);
        lighting.bulb(point.clone().add(this.center).toArray(),bulbPalette[(i+level)%4],.07);
      }
    }
    this.lampMaterial = new THREE.MeshBasicMaterial({vertexColors: true, toneMapped: false});
    if (bulbs.length) this.effects.add(coloredBatch(bulbs, this.lampMaterial));

    lighting.source(this.center.clone().add(new THREE.Vector3(0,3.5,0)).toArray());
    lighting.bulb(this.center.clone().add(new THREE.Vector3(0,6.25,0)).toArray(),0xffe39b,.20);
    const gifts = [];
    const packages = [
      [-1.04, 1.22, .57, .47, 0xad253b, 0xffd66e, .23],
      [-.32, 1.56, .44, .36, 0x245e96, 0xffedac, -.29],
      [.38, 1.47, .59, .54, 0x237c64, 0xf6a6b6, .13],
      [1.08, 1.11, .49, .37, 0xb02e53, 0xffe499, -.34],
      [1.37, -.17, .55, .51, 0x495eaa, 0xede7ba, .28],
      [-1.35, .37, .39, .31, 0xc9732e, 0xffeed0, -.22],
    ];
    for (const [x, z, width, height, paper, ribbon, yaw] of packages) {
      const add = (w, h, d, y, color) => gifts.push([
        new THREE.BoxGeometry(w, h, d).rotateY(yaw).translate(x, y, z), color,
      ]);
      add(width, height, width, height / 2 + .035, paper);
      add(width / 6, height + .012, width + .012, height / 2 + .035, ribbon);
      add(width + .014, height + .014, width / 6, height / 2 + .035, ribbon);
    }
    this.effects.add(coloredBatch(gifts, new THREE.MeshStandardMaterial({vertexColors: true, roughness: .94})));

    const snow = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
    const positions = snow.attributes.position;
    for (let i = 1; i < positions.count; i++) {
      const extent = 1 + .07 * Math.sin(i * 1.4) + .05 * Math.cos(i * .77);
      positions.setXYZ(i, positions.getX(i) * 2.15 * extent, 0, positions.getZ(i) * 2.05 * extent);
    }
    snow.computeBoundingSphere();
    const patch = new THREE.Mesh(snow, new THREE.MeshStandardMaterial({color: 0xebf5ff, roughness: 1}));
    patch.position.y = .019;
    this.effects.add(patch);

    this.flakes = new Float32Array(36 * 3);
    for (let i = 0; i < this.flakes.length; i += 3) {
      const angle = i * 2.39996;
      const radius = 1.45 + .72 * ((i * 17 % 53) / 53);
      this.flakes.set([Math.cos(angle) * radius, (i * 19 % 83) / 83 * 7, Math.sin(angle) * radius], i);
    }
    const flakeGeometry = new THREE.BufferGeometry();
    flakeGeometry.setAttribute('position', new THREE.BufferAttribute(this.flakes, 3));
    flakeGeometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3.5, 0), 4.2);
    this.snowfall = new THREE.Points(flakeGeometry, new THREE.PointsMaterial({
      color: 0xf5faff, size: 2, sizeAttenuation: false,
    }));
    this.effects.add(this.snowfall);
  }

  silence() {
    if (this.gain) this.gain.gain.setTargetAtTime(0, this.context.currentTime, .12);
  }

  update(time, dt, player, active, context, reducedMotion) {
    if (!this.center) return;
    this.lampMaterial.color.setScalar(reducedMotion ? 1 : .84 + .16 * Math.sin(time / 950));
    this.snowfall.visible = !reducedMotion;
    if (this.snowfall.visible) {
      for (let i = 1; i < this.flakes.length; i += 3) {
        this.flakes[i] = (this.flakes[i] + 7 - dt * (.52 + i % 5 * .07)) % 7;
      }
      this.snowfall.geometry.attributes.position.needsUpdate = true;
    }
    this.elapsed += dt;
    if (this.elapsed < .15) return;
    this.elapsed = 0;
    const distance = this.center.distanceTo(player);
    if (!active || distance >= 14 || context?.state !== 'running') {
      this.silence();
      if (this.source && distance >= 16) {
        this.source.stop();
        this.source.disconnect();
        this.source = null;
      }
      return;
    }
    if (!this.gain) {
      this.context = context;
      this.gain = context.createGain();
      this.gain.gain.value = 0;
      this.gain.connect(context.destination);
      this.buffer = bellLoop(context);
    }
    if (!this.source) {
      this.source = context.createBufferSource();
      this.source.buffer = this.buffer;
      this.source.loop = true;
      this.source.connect(this.gain);
      this.source.start();
    }
    this.gain.gain.setTargetAtTime(.16 * (1 - distance / 14) ** 2, context.currentTime, .16);
  }
}
