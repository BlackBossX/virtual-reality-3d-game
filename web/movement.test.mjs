import {test} from 'node:test';
import assert from 'node:assert/strict';
import {movement,clampPitch,JumpMotion} from './movement.mjs';
test('forward follows head heading and backward reverses it',()=>{const forward=movement(1,0,Math.PI/2,2,1);assert.ok(Math.abs(forward.x+2)<1e-9);const backward=movement(-1,0,Math.PI/2,2,1);assert.ok(Math.abs(backward.x-2)<1e-9);});
test('diagonal movement has the same speed as forward',()=>{const m=movement(1,1,0,2,1);assert.ok(Math.abs(Math.hypot(m.x,m.z)-2)<1e-9);});
test('pitch cannot flip the camera',()=>{assert.ok(clampPitch(100)<Math.PI/2);assert.ok(clampPitch(-100)>-Math.PI/2);});

import {BoxGeometry,Mesh,MeshBasicMaterial,Vector3} from 'three';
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
