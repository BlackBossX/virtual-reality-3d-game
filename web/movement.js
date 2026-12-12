export function movement(forward, sideways, yaw, speed, dt) {
  const length = Math.max(1, Math.hypot(forward, sideways));
  return {x: (sideways * Math.cos(yaw) - forward * Math.sin(yaw)) / length * speed * dt,
    z: (-sideways * Math.sin(yaw) - forward * Math.cos(yaw)) / length * speed * dt};
}
export const clampPitch = value => Math.max(-Math.PI * .46, Math.min(Math.PI * .46, value));
