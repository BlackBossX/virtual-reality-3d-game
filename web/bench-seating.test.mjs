import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {findBenchSeats,findAvailableBench} from './bench-seating.mjs';

async function loadUntexturedCampus() {
  const raw=await readFile(new URL('../kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.glb',import.meta.url));
  const length=raw.readUInt32LE(12),json=JSON.parse(raw.subarray(20,20+length));
  delete json.images;delete json.textures;delete json.materials;
  for(const mesh of json.meshes)for(const primitive of mesh.primitives)delete primitive.material;
  const text=Buffer.from(JSON.stringify(json)),padded=Buffer.alloc(Math.ceil(text.length/4)*4,32);text.copy(padded);
  const bin=raw.subarray(20+length),glb=Buffer.alloc(20+padded.length+bin.length);
  raw.copy(glb,0,0,12);glb.writeUInt32LE(glb.length,8);glb.writeUInt32LE(padded.length,12);
  glb.writeUInt32LE(0x4e4f534a,16);padded.copy(glb,20);bin.copy(glb,20+padded.length);
  return new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),'');
}

test('bench seats are found from the exported furniture and proximity selects only nearby seats',async()=>{
  const campus=await loadUntexturedCampus();
  const seats=findBenchSeats(campus.scene,()=>0);
  assert.equal(seats.length,12);
  assert.equal(new Set(seats.map(seat=>seat.benchId)).size,6);
  assert.ok(seats.every(seat=>seats.filter(other=>other.benchId===seat.benchId).length===2));
  assert.ok(seats.every(seat=>seat.position.y===0&&seat.yaw===Math.PI));
  assert.equal(findAvailableBench(seats,seats[0].position),seats[0]);
  const otherSeat=seats.find(seat=>seat.benchId===seats[0].benchId&&seat!==seats[0]);
  const pose=seat=>({x:seat.position.x,y:seat.position.y,z:seat.position.z,animation:'Sit'});
  const seatedPlayer={id:'other',connected:false,pose:pose(seats[0])};
  assert.equal(findAvailableBench(seats,seats[0].position,[seatedPlayer],'self'),otherSeat);
  const fullBench=[seatedPlayer,{id:'second',pose:pose(otherSeat)}];
  assert.equal(findAvailableBench(seats,seats[0].position,fullBench,'self'),null);
  assert.equal(findAvailableBench(seats,seats[0].position,[seatedPlayer],'other'),seats[0]);
  assert.equal(findAvailableBench(seats,{x:1000,z:1000}),null);
});
