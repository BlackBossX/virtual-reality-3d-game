import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {movement,clampPitch,isWalkableGround,JumpMotion} from './movement.mjs';
test('forward follows head heading and backward reverses it',()=>{const forward=movement(1,0,Math.PI/2,2,1);assert.ok(Math.abs(forward.x+2)<1e-9);const backward=movement(-1,0,Math.PI/2,2,1);assert.ok(Math.abs(backward.x-2)<1e-9);});
test('diagonal movement has the same speed as forward',()=>{const m=movement(1,1,0,2,1);assert.ok(Math.abs(Math.hypot(m.x,m.z)-2)<1e-9);});
test('pitch cannot flip the camera',()=>{assert.ok(clampPitch(100)<Math.PI/2);assert.ok(clampPitch(-100)>-Math.PI/2);});

import {Box3,BoxGeometry,Group,Mesh,MeshBasicMaterial,Raycaster,Vector2,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CampusDetails} from './campus-details.mjs';
test('fine campus geometry hides at distance and returns near the player',()=>{
  const mesh=new Mesh(new BoxGeometry(2,2,2),new MeshBasicMaterial());mesh.userData.detail_distance_m=45;
  mesh.updateMatrixWorld();const details=new CampusDetails();details.add(mesh);
  details.update(new Vector3(100,0,0),1);assert.equal(mesh.visible,false);
  details.update(new Vector3(10,0,0),1);assert.equal(mesh.visible,true);
  details.update(new Vector3(47,0,0),1);assert.equal(mesh.visible,true);
  details.update(new Vector3(60,0,0),1);assert.equal(mesh.visible,false);
  mesh.geometry.dispose();mesh.material.dispose();
});
test('stereo uses a shorter fine-detail distance than normal viewing',()=>{
  const mesh=new Mesh(new BoxGeometry(2,2,2),new MeshBasicMaterial());mesh.userData.detail_distance_m=45;mesh.updateMatrixWorld();
  const details=new CampusDetails();details.add(mesh);details.update(new Vector3(46,0,0),1,false);assert.equal(mesh.visible,true);
  details.update(new Vector3(46,0,0),1,true);assert.equal(mesh.visible,false);
  mesh.geometry.dispose();mesh.material.dispose();
});

test('jump rises, rejects extra airborne jumps and lands on the floor',()=>{
  const jump=new JumpMotion();let y=jump.step(0,0,1/60,true),peak=y;
  assert.ok(y>0);const velocity=jump.velocity;jump.step(y,0,1/60,true);assert.ok(jump.velocity<velocity);
  for(let i=0;i<120;i++){y=jump.step(y,0,1/60);peak=Math.max(peak,y);}
  assert.ok(peak> .9&&peak<1.2);assert.equal(y,0);assert.equal(jump.grounded,true);
});
test('jump stops at a low ceiling and lands on a lower terrace',()=>{
  const jump=new JumpMotion();let y=0;
  for(let i=0;i<30;i++){y=jump.step(y,0,1/60,i===0,.3);assert.ok(y<=.3);}
  for(let i=0;i<120;i++)y=jump.step(y,-1,1/60);
  assert.equal(y,-1);assert.equal(jump.grounded,true);
});

async function loadCampusWithMaterialSides(){
  const raw=await readFile(new URL('../kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.glb',import.meta.url));
  const length=raw.readUInt32LE(12),json=JSON.parse(raw.subarray(20,20+length));
  delete json.images;delete json.textures;
  for(const material of json.materials||[]){
    if(material.pbrMetallicRoughness){
      delete material.pbrMetallicRoughness.baseColorTexture;
      delete material.pbrMetallicRoughness.metallicRoughnessTexture;
    }
    delete material.normalTexture;delete material.occlusionTexture;delete material.emissiveTexture;
  }
  const text=Buffer.from(JSON.stringify(json)),padded=Buffer.alloc(Math.ceil(text.length/4)*4,32);text.copy(padded);
  const bin=raw.subarray(20+length),glb=Buffer.alloc(20+padded.length+bin.length);
  raw.copy(glb,0,0,12);glb.writeUInt32LE(glb.length,8);glb.writeUInt32LE(padded.length,12);
  glb.writeUInt32LE(0x4e4f534a,16);padded.copy(glb,20);bin.copy(glb,20+padded.length);
  return new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),'');
}

test('walkable ground detection includes multi-primitive seating terraces and excludes handrails',()=>{
  const group=new Group();group.name='Stone_seating_and_access_stairs';
  const child=new Mesh(new BoxGeometry(1,1,1),new MeshBasicMaterial());child.name='Seating_terrace_01';
  group.add(child);
  const handrail=new Mesh(new BoxGeometry(1,1,1),new MeshBasicMaterial());handrail.name='Access_stair_handrails';
  assert.equal(isWalkableGround(child),true);
  assert.equal(isWalkableGround(handrail),false);
  child.geometry.dispose();child.material.dispose();
  handrail.geometry.dispose();handrail.material.dispose();
});

test('players can walk from the palm fence down the seating terraces and access stairs to the playing field and back up',async()=>{
  const campus=await loadCampusWithMaterialSides();
  campus.scene.updateMatrixWorld(true);
  const corridorBounds=new Box3(new Vector3(-5,-5,-12),new Vector3(72,5,30));
  const meshes=[],grounds=[];
  campus.scene.traverse(object=>{
    if(!object.isMesh)return;
    if(object.userData.mobile_detail){
      if(String(object.userData.detail_building).startsWith('furniture_')&&new Box3().setFromObject(object).intersectsBox(corridorBounds))meshes.push(object);
      return;
    }
    if(!new Box3().setFromObject(object).intersectsBox(corridorBounds))return;
    meshes.push(object);
    if(isWalkableGround(object))grounds.push(object);
  });
  assert.ok(grounds.some(object=>object.parent?.name==='Stone_seating_and_access_stairs'),'seating terraces and access stairs must be registered as walkable ground');

  const A=new Vector2(0,15),B=new Vector2(64,-2);
  const axis=B.clone().sub(A).normalize(),normal=new Vector2(17,64).normalize();
  const ray=new Raycaster(),down=new Vector3(0,-1,0);
  const groundAt=point=>{ray.set(new Vector3(point.x,point.y+1.2,point.z),down);ray.far=50;return ray.intersectObjects(grounds,false)[0]?.point.y??null;};

  function walkCorridor(u,vStart,vEnd){
    const direction=Math.sign(vEnd-vStart);
    const stepSize=.12;
    const steps=Math.ceil(Math.abs(vEnd-vStart)/stepSize);
    const stepVec=new Vector3(normal.x*direction,0,normal.y*direction).multiplyScalar(stepSize);
    const player=new Vector3(A.x+axis.x*u+normal.x*vStart,0,A.y+axis.y*u+normal.y*vStart);
    const initialFloor=groundAt(player);
    assert.notEqual(initialFloor,null,`expected starting ground at u=${u}, v=${vStart}`);
    player.y=initialFloor;
    for(let i=0;i<steps;i++){
      const next=player.clone().add(stepVec);
      ray.set(player.clone().add(new Vector3(0,.85,0)),stepVec.clone().normalize());
      ray.far=stepSize+.3;
      const blocked=ray.intersectObjects(meshes,false).length>0;
      const floor=groundAt(next);
      assert.equal(blocked,false,`unexpected obstacle along u=${u} at step ${i}`);
      assert.notEqual(floor,null,`missing walkable ground along u=${u} at step ${i}`);
      assert.ok(Math.abs(floor-player.y)<.5,`step height ${Math.abs(floor-player.y)} exceeded 0.5m along u=${u} at step ${i}`);
      player.copy(next);
      player.y=floor;
    }
    return player.y;
  }

  for(const u of [1.4,20,40,58]){
    const fieldY=walkCorridor(u,-10,9);
    assert.ok(Math.abs(fieldY-(-2.72))<.05,`expected player to reach lowered playing field at u=${u}, got y=${fieldY}`);
    const upperY=walkCorridor(u,9,-10);
    assert.ok(upperY>-.05,`expected player to climb back to palm avenue at u=${u}, got y=${upperY}`);
  }
});
