import {Vector3} from 'three';

export const TREE_CLIMB_RADIUS = 2.15;
export const TREE_CLIMB_SPEED = 2.4;
export const TREE_SLOW_DURATION_S = 10;
export const TREE_SLOW_MULTIPLIER = 0.45;

const TRUNK_NAME = /trunk/i;

export function findClimbableTrees(campusRoot, groundAt) {
  campusRoot.updateMatrixWorld(true);
  const clusters = [];
  const v = new Vector3();

  campusRoot.traverse(object => {
    if (!object.isMesh || !TRUNK_NAME.test(object.name)) return;
    const pos = object.geometry?.attributes?.position;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(object.matrixWorld);
      let cluster = clusters.find(c => Math.hypot(c.cx - v.x, c.cz - v.z) <= 1.35);
      if (!cluster) {
        cluster = {sumX: 0, sumZ: 0, count: 0, cx: v.x, cz: v.z, minY: v.y, maxY: v.y, minX: v.x, maxX: v.x, minZ: v.z, maxZ: v.z};
        clusters.push(cluster);
      }
      cluster.sumX += v.x;
      cluster.sumZ += v.z;
      cluster.count++;
      cluster.cx = cluster.sumX / cluster.count;
      cluster.cz = cluster.sumZ / cluster.count;
      if (v.y < cluster.minY) cluster.minY = v.y;
      if (v.y > cluster.maxY) cluster.maxY = v.y;
      if (v.x < cluster.minX) cluster.minX = v.x;
      if (v.x > cluster.maxX) cluster.maxX = v.x;
      if (v.z < cluster.minZ) cluster.minZ = v.z;
      if (v.z > cluster.maxZ) cluster.maxZ = v.z;
    }
  });

  const trees = [];
  let id = 0;
  for (const c of clusters) {
    const height = c.maxY - c.minY;
    if (height < 2.4) continue;
    const sample = groundAt ? groundAt(new Vector3(c.cx + 0.9, c.minY + 0.5, c.cz)) : null;
    const baseY = Number.isFinite(sample) ? sample : c.minY;
    const radius = Math.max(0.32, Math.min(0.65, Math.max(c.maxX - c.minX, c.maxZ - c.minZ) * 0.5 + 0.16));
    const topY = Math.max(baseY + 2.4, Math.min(c.maxY - 0.55, baseY + 6.4));
    trees.push({id: id++, x: c.cx, z: c.cz, baseY, topY, radius});
  }
  return trees;
}

export class TreeClimber {
  constructor() {
    this.trees = [];
    this.activeTree = null;
    this.sideAngle = 0;
    this.jumpedFromTree = false;
    this.jumpVelocityXZ = new Vector3();
    this.slowRemaining = 0;
  }

  setTrees(trees) {
    this.trees = trees || [];
    this.reset();
  }

  findNearest(position, radius = TREE_CLIMB_RADIUS) {
    if (this.activeTree) return this.activeTree;
    let best = null;
    let bestDist = radius;
    for (const tree of this.trees) {
      if (Math.abs(position.y - tree.baseY) > 1.8) continue;
      const dist = Math.hypot(position.x - tree.x, position.z - tree.z);
      if (dist <= bestDist) {
        bestDist = dist;
        best = tree;
      }
    }
    return best;
  }

  startClimb(tree, playerPos) {
    if (!tree || this.activeTree) return false;
    this.activeTree = tree;
    this.jumpedFromTree = false;
    this.jumpVelocityXZ.set(0, 0, 0);
    // Attach on the side the player approached from, facing the trunk.
    this.sideAngle = Math.atan2(playerPos.x - tree.x, playerPos.z - tree.z);
    const r = tree.radius + 0.28;
    playerPos.x = tree.x + Math.sin(this.sideAngle) * r;
    playerPos.z = tree.z + Math.cos(this.sideAngle) * r;
    playerPos.y = Math.max(playerPos.y, tree.baseY + 0.35);
    return true;
  }

  // Only upward climbing is allowed — downward movement is blocked; player must jump off.
  stepClimb(playerPos, forwardInput, dt) {
    if (!this.activeTree) return false;
    const tree = this.activeTree;
    const r = tree.radius + 0.28;
    playerPos.x = tree.x + Math.sin(this.sideAngle) * r;
    playerPos.z = tree.z + Math.cos(this.sideAngle) * r;
    if (forwardInput > 0 && playerPos.y < tree.topY) {
      playerPos.y = Math.min(tree.topY, playerPos.y + TREE_CLIMB_SPEED * dt);
      return true;
    }
    return false;
  }

  jumpOff(heading) {
    if (!this.activeTree) return false;
    const tree = this.activeTree;
    // Push cleanly outward away from the trunk so the player clears the trunk while falling.
    const outX = Math.sin(this.sideAngle);
    const outZ = Math.cos(this.sideAngle);
    const lookX = -Math.sin(heading);
    const lookZ = -Math.cos(heading);
    const dx = outX * 0.65 + lookX * 0.35;
    const dz = outZ * 0.65 + lookZ * 0.35;
    const len = Math.hypot(dx, dz) || 1;
    this.jumpVelocityXZ.set((dx / len) * 3.2, 0, (dz / len) * 3.2);
    this.activeTree = null;
    this.jumpedFromTree = true;
    return tree;
  }

  onLanded() {
    if (!this.jumpedFromTree) return false;
    this.jumpedFromTree = false;
    this.jumpVelocityXZ.set(0, 0, 0);
    this.slowRemaining = TREE_SLOW_DURATION_S;
    return true;
  }

  updateSlow(dt) {
    if (this.slowRemaining > 0) {
      this.slowRemaining = Math.max(0, this.slowRemaining - dt);
    }
  }

  getSpeedMultiplier() {
    return this.slowRemaining > 0 ? TREE_SLOW_MULTIPLIER : 1;
  }

  reset() {
    this.activeTree = null;
    this.jumpedFromTree = false;
    this.jumpVelocityXZ.set(0, 0, 0);
    this.slowRemaining = 0;
  }
}
