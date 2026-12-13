export function movement(forward, sideways, yaw, speed, dt) {
  const length = Math.max(1, Math.hypot(forward, sideways));
  return {x: (sideways * Math.cos(yaw) - forward * Math.sin(yaw)) / length * speed * dt,
    z: (-sideways * Math.sin(yaw) - forward * Math.cos(yaw)) / length * speed * dt};
}
export const clampPitch = value => Math.max(-Math.PI * .46, Math.min(Math.PI * .46, value));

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
