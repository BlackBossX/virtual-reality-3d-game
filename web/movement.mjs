export function movement(forward, sideways, yaw, speed, dt) {
  const length = Math.max(1, Math.hypot(forward, sideways));
  return {x: (sideways * Math.cos(yaw) - forward * Math.sin(yaw)) / length * speed * dt,
    z: (-sideways * Math.sin(yaw) - forward * Math.cos(yaw)) / length * speed * dt};
}
export const clampPitch = value => Math.max(-Math.PI * .46, Math.min(Math.PI * .46, value));

const WALKABLE_GROUND_PATTERN = /ground|paths|promenade|stairs|terrace|side_banks|music[ _]stage/i;

export function isWalkableGround(object) {
  if (!object?.isMesh) return false;
  return WALKABLE_GROUND_PATTERN.test(object.name || '') ||
    WALKABLE_GROUND_PATTERN.test(object.parent?.name || '');
}

export class RunCameraMotion {
  constructor() { this.reset(); }

  reset() {
    this.phase = 0;
    this.amount = 0;
  }

  update(dt, running, stereo) {
    const target = running ? 1 : 0;
    this.amount += (target - this.amount) * (1 - Math.exp(-12 * dt));
    if (this.amount < .001) {
      this.reset();
      return 0;
    }
    this.phase = (this.phase + dt * 2.8) % 1;
    return Math.sin(this.phase * Math.PI * 2) * this.amount * (stereo ? .012 : .038);
  }
}

// Feet-based ballistic motion; jump presses are consumed once, never auto-repeat.
export class JumpMotion {
  constructor(){this.velocity=0;this.grounded=true;}
  reset(){this.velocity=0;this.grounded=true;}
  step(y,floor,dt,jump=false,ceiling=Infinity){
    if(this.grounded&&jump){this.velocity=5.8;this.grounded=false;}
    if(floor!==null&&y>floor+.04)this.grounded=false;
    if(!this.grounded){
      this.velocity-=16*dt;y+=this.velocity*dt;
      if(y>ceiling){y=ceiling;this.velocity=Math.min(0,this.velocity);}
    }
    if(floor!==null&&y<=floor&&this.velocity<=0){y=floor;this.reset();}
    return y;
  }
}
