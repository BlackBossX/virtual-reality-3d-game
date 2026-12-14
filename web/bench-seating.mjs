import {Vector3} from 'three';

const SEAT_SURFACE_MIN = 0.48;
const SEAT_SURFACE_MAX = 0.85;
const BENCH_NAME = /Campus_furniture__Warm_timber/i;

export function findBenchSeats(root, groundAt) {
  root.updateMatrixWorld(true);
  const surfaces = [];
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const normal = new Vector3(), center = new Vector3(), edgeA = new Vector3(), edgeB = new Vector3();

  root.traverse(object => {
    if (!object.isMesh || !BENCH_NAME.test(object.name)) return;
    const {geometry} = object;
    const positions = geometry.attributes.position;
    const index = geometry.index;
    const count = index ? index.count : positions.count;
    for (let i = 0; i < count; i += 3) {
      const ia = index ? index.getX(i) : i;
      const ib = index ? index.getX(i + 1) : i + 1;
      const ic = index ? index.getX(i + 2) : i + 2;
      a.fromBufferAttribute(positions, ia).applyMatrix4(object.matrixWorld);
      b.fromBufferAttribute(positions, ib).applyMatrix4(object.matrixWorld);
      c.fromBufferAttribute(positions, ic).applyMatrix4(object.matrixWorld);
      edgeA.subVectors(b, a);
      edgeB.subVectors(c, a);
      normal.crossVectors(edgeA, edgeB).normalize();
      if (normal.y < 0.98) continue;
      center.copy(a).add(b).add(c).multiplyScalar(1 / 3);
      if (center.y >= SEAT_SURFACE_MIN && center.y <= SEAT_SURFACE_MAX) {
        surfaces.push({center: center.clone(), vertices: [a.clone(), b.clone(), c.clone()]});
      }
    }
  });

  const groups = [];
  for (const point of surfaces) {
    let group = groups.find(candidate => candidate.some(member =>
      Math.hypot(member.center.x - point.center.x, member.center.z - point.center.z) <= 1.5));
    if (!group) groups.push(group = []);
    group.push(point);
  }

  let benchId = 0;
  return groups.flatMap(group => {
    if (group.length < 2) return [];
    const vertices = group.flatMap(face => face.vertices);
    const minX = Math.min(...vertices.map(point => point.x));
    const maxX = Math.max(...vertices.map(point => point.x));
    const minZ = Math.min(...vertices.map(point => point.z));
    const maxZ = Math.max(...vertices.map(point => point.z));
    const length = Math.max(maxX - minX, maxZ - minZ);
    const width = Math.min(maxX - minX, maxZ - minZ);
    if (length < 1.2 || length > 3.2 || width > 1.4) return [];

    const centerX = (minX + maxX) / 2;
    const centerZ = (minZ + maxZ) / 2;
    const lateralX = maxX - minX >= maxZ - minZ ? 1 : 0;
    const floor = groundAt(new Vector3(centerX, SEAT_SURFACE_MIN, centerZ + 0.65));
    if (floor === null) return [];
    const id = benchId++;
    return [-1, 1].map(side => ({
      benchId: id,
      position: new Vector3(centerX + lateralX * side * 0.43, floor, centerZ + 0.65),
      yaw: Math.PI,
    }));
  });
}

export function findAvailableBench(seats, position, players = [], selfId = null, radius = 1.65) {
  let nearest = null, distance = radius;
  for (const seat of seats) {
    const current = Math.hypot(position.x - seat.position.x, position.z - seat.position.z);
    const occupied = players.some(player => {
      if (player.id === selfId || player.pose?.animation !== 'Sit') return false;
      return Math.hypot(player.pose.x - seat.position.x, player.pose.z - seat.position.z) < 0.34;
    });
    if (!occupied && current <= distance) {
      nearest = seat;
      distance = current;
    }
  }
  return nearest;
}
