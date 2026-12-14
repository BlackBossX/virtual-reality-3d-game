import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,DoubleSide,Raycaster,Vector3} from 'three';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createCampusBikePark} from './campus-bike-park.mjs';

async function loadUntexturedCampus(){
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

test('campus bike park adds only a compact two-bike rack as distance-culled geometry',()=>{
  const floors=[];
  const park=createCampusBikePark(point=>{floors.push(point);return -.02;});
  const bounds=new Box3().setFromObject(park);
  let triangles=0,meshes=0;
  park.traverse(object=>{
    if(!object.isMesh)return;
    meshes++;
    triangles+=object.geometry.index
      ?object.geometry.index.count/3
      :object.geometry.attributes.position.count/3;
    assert.equal(object.userData.mobile_detail,true);
    assert.equal(object.userData.detail_distance_m,50);
  });

  assert.equal(park.userData.bikeCount,2);
  assert.equal(floors.length,1);
  assert.equal(meshes,2);
  assert.ok(triangles<400,`expected a mobile-sized addition, got ${triangles} triangles`);
  assert.ok(bounds.min.x>-18&&bounds.max.x<-14);
  assert.ok(bounds.min.y>=-.1&&bounds.max.y<1.1);
  assert.ok(bounds.min.z>115&&bounds.max.z<117);
});

test('bike park uses the level ground fallback when a ground ray misses',()=>{
  const park=createCampusBikePark(()=>null);
  const bounds=new Box3().setFromObject(park);
  assert.ok(bounds.min.y>=-.1);
  assert.ok(bounds.max.y<1.1);
});

test('complete bike-rack footprint stays on lawn, clear of roads',async()=>{
  const campus=await loadUntexturedCampus();
  campus.scene.updateMatrixWorld(true);
  const grounds=[];
  campus.scene.traverse(object=>{
    if(!object.isMesh||!/ground|paths|promenade|stairs|side_banks|music[ _]stage/i.test(object.name))return;
    grounds.push(object);
    for(const material of Array.isArray(object.material)?object.material:[object.material]){
      if(material)material.side=DoubleSide;
    }
  });
  const ray=new Raycaster();
  ray.far=30;
  const points=[
    [-17.3,115],[-14.7,115],[-17.3,117],[-14.7,117],
  ];
  for(const [x,z] of points){
    ray.set(new Vector3(x,8,z),new Vector3(0,-1,0));
    const hit=ray.intersectObjects(grounds,false)[0];
    assert.equal(hit?.object.name,'Campus_ground_with_field_cutout',`expected lawn at (${x}, ${z})`);
  }
});
