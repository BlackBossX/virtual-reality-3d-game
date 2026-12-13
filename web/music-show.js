import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const songUrl = new URL('./sudu-araliya-mala.mp3', import.meta.url);

function mesh(parts, material) {
  const geometries = parts.map(([x, y, z, w, h, d, shade]) => {
    const geometry = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const color = new THREE.Color(shade);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geometry;
  });
  const result = new THREE.Mesh(mergeGeometries(geometries), material);
  for (const geometry of geometries) geometry.dispose();
  return result;
}

function person(x, y, z, shirt, skin, facing, scale = 1) {
  return [
    [-.115, .30, 0, .17, .60, .22, 0x30364b],
    [.115, .30, 0, .17, .60, .22, 0x30364b],
    [0, .87, 0, .44, .57, .27, shirt],
    [-.28, .86, facing * .08, .12, .46, .15, shirt],
    [.28, .86, facing * .08, .12, .46, .15, shirt],
    [0, 1.30, 0, .26, .28, .24, skin],
    [0, 1.46, -facing * .025, .28, .09, .25, 0x31292c],
    [-.115, .065, facing * .05, .18, .13, .28, 0x272632],
    [.115, .065, facing * .05, .18, .13, .28, 0x272632],
  ].map(([px, py, pz, w, h, d, color]) =>
    [x + px * scale, y + py * scale, z + pz * scale, w * scale, h * scale, d * scale, color]);
}

export class MusicShow {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.enabled = true;
    this.nextUpdate = 0;
    this.retrySongAt = 0;
  }

  place(scene, stage) {
    new THREE.Box3().setFromObject(stage).getCenter(this.group.position);
    this.group.position.y = 0;
    this.group.position.z -= .03;
    const clothes = new THREE.MeshStandardMaterial({vertexColors: true, roughness: .9});
    this.performers = [
      mesh(person(-1.05, .58, .6, 0xe88c4e, 0x9a5941, 1), clothes),
      mesh(person(1.05, .58, .6, 0x9a68c0, 0xd99666, 1, 1.05), clothes),
    ];
    const audience = mesh([
      ...person(-2.7, 0, 4.9, 0x40899c, 0xce8d5d, -1),
      ...person(-1.55, 0, 5.45, 0xbf6759, 0x835039, -1, .94),
      ...person(2.05, 0, 4.5, 0x60924b, 0xb97c54, -1, 1.03),
      ...person(3.0, 0, 5.2, 0x496bab, 0xe6ab85, -1, .97),
    ], clothes);
    this.lights = new THREE.MeshBasicMaterial({vertexColors: true, toneMapped: false});
    const fixtures = mesh([
      [-2.7, 3.39, 2.09, .34, .17, .17, 0xff77ab],
      [-.9, 3.39, 2.09, .34, .17, .17, 0x70dfff],
      [.9, 3.39, 2.09, .34, .17, .17, 0xffc36a],
      [2.7, 3.39, 2.09, .34, .17, .17, 0xbf8bff],
      [-3.58, 1.96, -1.68, .07, 2.36, .05, 0xff77ab],
      [3.58, 1.96, -1.68, .07, 2.36, .05, 0x70dfff],
    ], this.lights);
    this.group.add(...this.performers, audience, fixtures);
    scene.add(this.group);
  }

  async unlock() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!this.enabled || !AudioContext || this.context?.state === 'running') return;
    try {
      if (!this.context) {
        this.context = new AudioContext();
        this.gain = this.context.createGain();
        this.gain.gain.value = 0;
        this.gain.connect(this.context.destination);
      }
      await this.context.resume();
    } catch {
      // The next gameplay gesture can retry browser audio activation.
    }
  }

  silence() {
    if (this.gain) this.gain.gain.setTargetAtTime(0, this.context.currentTime, .04);
  }

  async loadSong(time) {
    if (this.loadingSong || time < this.retrySongAt) return;
    this.loadingSong = true;
    try {
      const response = await fetch(songUrl);
      if (!response.ok) throw new Error('Stage music could not load');
      this.buffer = await this.context.decodeAudioData(await response.arrayBuffer());
    } catch {
      this.retrySongAt = performance.now() + 15000;
    } finally {
      this.loadingSong = false;
    }
  }

  update(time, player, active, stereo) {
    if (!this.performers || time < this.nextUpdate) return;
    this.nextUpdate = time + 50;
    const distance = this.group.position.distanceTo(player);
    this.group.visible = distance < (stereo ? 28 : 36);
    if (this.group.visible) {
      const phase = time / 600 * Math.PI * 2;
      this.performers[0].position.y = .04 * (1 + Math.sin(phase));
      this.performers[1].position.y = .035 * (1 + Math.cos(phase));
      this.lights.color.setScalar(.8 + .2 * Math.sin(phase / 2));
    }
    if (!this.enabled || !active || distance >= 24) {
      this.silence();
      if (this.source && distance >= 25) {
        this.source.stop();
        this.source.disconnect();
        this.source = null;
      }
      return;
    }
    if (this.context?.state !== 'running') return;
    if (!this.source) {
      if (!this.buffer) {
        this.loadSong(time);
        return;
      }
      this.source = this.context.createBufferSource();
      this.source.buffer = this.buffer;
      this.source.loop = true;
      this.source.connect(this.gain);
      this.source.start();
    }
    this.gain.gain.setTargetAtTime(.42 * (1 - distance / 24) ** 2, this.context.currentTime, .08);
  }
}
