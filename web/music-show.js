import * as THREE from 'three';
import {StageCrowd} from './stage-crowd.js';

const songUrl = new URL('./sudu-araliya-mala.mp3', import.meta.url);
const hearingDistance = 35;
import {decorateStage} from './madura-stage.js';

export class MusicShow {
  constructor() {
    this.group = new THREE.Group();
    this.enabled = true;
    this.nextUpdate = 0;
    this.retrySongAt = 0;
  }

  place(scene, stage, renderer, lighting) {
    new THREE.Box3().setFromObject(stage).getCenter(this.group.position);
    this.group.position.y = 0;
    this.group.rotation.y = stage.userData.show_yaw ?? 0;
    stage.visible=false;
    scene.add(this.group);this.group.updateMatrixWorld(true);
    this.colliders=decorateStage(this.group,lighting);
    this.crowd=new StageCrowd(this.group);
  }

  async unlock() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext || this.context?.state === 'running') return;
    try {
      if (!this.context) {
        this.context = new AudioContext();
        this.gain = this.context.createGain();
        this.gain.gain.value = 0;
        this.gain.connect(this.context.destination);
      }
      await this.context.resume();
      if (this.enabled && !this.buffer) this.loadSong(performance.now());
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

  update(time, player, active, dt=1/60) {
    if(!this.crowd)return;
    const distance = this.group.position.distanceTo(player);
    this.crowd.update(time,dt,distance,active);
    if (time < this.nextUpdate) return;
    this.nextUpdate = time + 50;
    if (!this.enabled || !active) {
      this.silence();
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
    const volume = .42 * Math.max(0, 1 - distance / hearingDistance);
    this.gain.gain.setTargetAtTime(volume, this.context.currentTime, .08);
  }
}
