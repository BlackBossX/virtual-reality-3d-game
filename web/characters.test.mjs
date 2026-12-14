import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {characters,createCharacter} from './characters.js';
import {prepareStageMan,createStageGuest,crowdProfile} from './stage-crowd.js';
import {bodyActions} from './social-catalog.mjs';

// Keep the real skeleton, mesh bounds and animation clips; texture decoding is
// irrelevant to joint direction and is unavailable in the Node test runner.
async function loadRig(character,{asGLTF=false,keepMaterials=false}={}){
  const raw=await readFile(new URL('../characters/'+encodeURIComponent(character.file),import.meta.url));
  const length=raw.readUInt32LE(12),json=JSON.parse(raw.subarray(20,20+length));
  delete json.images;delete json.textures;if(!keepMaterials)delete json.materials;
  if(!keepMaterials)for(const mesh of json.meshes)for(const primitive of mesh.primitives)delete primitive.material;
  const text=Buffer.from(JSON.stringify(json)),padded=Buffer.alloc(Math.ceil(text.length/4)*4,32);text.copy(padded);
  const bin=raw.subarray(20+length),glb=Buffer.alloc(20+padded.length+bin.length);
  raw.copy(glb,0,0,12);glb.writeUInt32LE(glb.length,8);glb.writeUInt32LE(padded.length,12);glb.writeUInt32LE(0x4e4f534a,16);padded.copy(glb,20);bin.copy(glb,20+padded.length);
  const gltf=await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),'');
  return asGLTF?gltf:createCharacter({...gltf,character});
}

test('social poses face forward, move the legs safely and keep feet connected on every character',async()=>{
  for(const character of [...characters,{name:'Stage Man',file:'Man by Quaternius - HMnuH5geEG.glb'}]){
    const rig=await loadRig(character),bone=name=>rig.root.getObjectByName(name);
    for(const action of bodyActions){
      rig.setAnimation(character.name==='Stage Man'?'Idle':'Idle_Neutral');rig.mixer.update(.3);
      const legs=['UpperLegL','UpperLegR','LowerLegL','LowerLegR','FootL','FootR'].map(name=>[name,bone(name).quaternion.clone()]);
      const footStart=bone('FootL').getWorldPosition(new THREE.Vector3());
      let maxLegMovement=0,maxFootLift=0;
      const neutralArm=bone('UpperArmR').quaternion.clone();
      rig.setAnimation(action);
      for(let frame=0;frame<60;frame++){
        rig.mixer.update(1/30);rig.root.updateMatrixWorld(true);
        for(const [name,q] of legs){const angle=bone(name).quaternion.angleTo(q);maxLegMovement=Math.max(maxLegMovement,angle);assert.ok(angle<1.3,`${character.name} ${action}: ${name} twisted`);}
        for(const side of ['L','R']){
          const foot=bone('Foot'+side).getWorldPosition(new THREE.Vector3());
          const ankle=bone('LowerLeg'+side+'_end').getWorldPosition(new THREE.Vector3());
          assert.ok(foot.distanceTo(ankle)<.025,`${character.name} ${action}: foot detached from shin`);
          assert.ok(foot.y>=footStart.y-.025&&foot.y<footStart.y+.13,`${character.name} ${action}: foot height out of bounds ${foot.y} / ${footStart.y} frame ${frame}`);
          maxFootLift=Math.max(maxFootLift,foot.y-footStart.y);
        }
        for(const side of action==='Wave'?['R']:['L','R']){
          const wrist=(bone('Wrist'+side)||bone('Middle1'+side)||bone('Palm'+side)).getWorldPosition(new THREE.Vector3());
          const shoulder=bone('UpperArm'+side).getWorldPosition(new THREE.Vector3());
          assert.ok(wrist.z>=shoulder.z-.1,`${character.name} ${action}: hand moved behind shoulder`);
          assert.ok(Number.isFinite(wrist.length()),'pose must stay finite');
        }
      }
      assert.ok(maxLegMovement>.025,`${character.name} ${action}: legs did not move`);
      assert.ok(maxFootLift>.005,`${character.name} ${action}: feet did not tap`);
      assert.ok(neutralArm.angleTo(bone('UpperArmR').quaternion)>.1,`${character.name} ${action}: arm did not move`);
      if(action==='Cheer'||action==='Wave'){const hand=bone('WristR')||bone('Middle1R')||bone('PalmR');assert.ok(hand.getWorldPosition(new THREE.Vector3()).y>bone('UpperArmR').getWorldPosition(new THREE.Vector3()).y+.1,`${character.name} ${action}: hand must rise above shoulder`);}
    }
    rig.setAnimation('Idle');rig.mixer.update(.3);
    const standingLeg=bone('UpperLegL').quaternion.clone();
    rig.setAnimation('Sit');for(let frame=0;frame<30;frame++)rig.mixer.update(1/30);
    rig.root.updateMatrixWorld(true);
    assert.ok(standingLeg.angleTo(bone('UpperLegL').quaternion)>.1,`${character.name}: sitting pose bends the legs`);
    const modelForward=new THREE.Vector3(0,0,1).applyQuaternion(rig.root.children[0].getWorldQuaternion(new THREE.Quaternion()));
    const rootPosition=rig.root.getWorldPosition(new THREE.Vector3());
    for(const side of ['L','R']){
      const hip=bone('UpperLeg'+side).getWorldPosition(new THREE.Vector3());
      const knee=bone('LowerLeg'+side).getWorldPosition(new THREE.Vector3());
      const foot=bone('Foot'+side).getWorldPosition(new THREE.Vector3());
      const ankle=bone('LowerLeg'+side+'_end').getWorldPosition(new THREE.Vector3());
      assert.ok(foot.distanceTo(ankle)<.025,`${character.name}: seated foot remains connected to shin (${foot.distanceTo(ankle)})`);
      assert.ok(knee.clone().sub(hip).dot(modelForward)>.08,`${character.name}: seated knees point forward`);
      assert.ok(foot.y<hip.y-.25,`${character.name}: seated lower legs drop below the hips`);
      assert.ok(foot.y>=rootPosition.y-.08,`${character.name}: seated foot does not clip below the ground`);
    }
    for(const yaw of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
      rig.root.rotation.y=yaw;rig.mixer.update(1/30);rig.root.updateMatrixWorld(true);
      const forward=new THREE.Vector3(0,0,1).applyQuaternion(rig.root.children[0].getWorldQuaternion(new THREE.Quaternion()));
      for(const side of ['L','R']){
        const hip=bone('UpperLeg'+side).getWorldPosition(new THREE.Vector3());
        const knee=bone('LowerLeg'+side).getWorldPosition(new THREE.Vector3());
        assert.ok(knee.sub(hip).dot(forward)>.08,`${character.name}: seated pose faces the right way at yaw ${yaw}`);
      }
    }
    rig.setAnimation('Walk');for(let i=0;i<20;i++)rig.mixer.update(.02);
    const walk=bone('LowerLegL').quaternion.clone();rig.mixer.update(.2);
    assert.ok(walk.angleTo(bone('LowerLegL').quaternion)>.01,`${character.name}: walk did not resume`);
    rig.dispose();
  }
});


test('stage guests use one mesh each, varied dances and isolated clothing colours',async()=>{
  const gltf=prepareStageMan(await loadRig({file:'Man by Quaternius - HMnuH5geEG.glb'},{asGLTF:true,keepMaterials:true}));
  const original=[];gltf.scene.traverse(n=>{if(n.isSkinnedMesh)original.push(n);});
  assert.equal(original.length,1);
  const sourceColors=original[0].geometry.attributes.color.array.slice();
  const guests=Array.from({length:10},(_,i)=>createStageGuest(gltf,i));
  assert.equal(new Set(guests.map(g=>g.profile.action)).size,3);
  assert.ok(new Set(guests.map(g=>g.profile.shirt)).size>=5);
  assert.deepEqual(crowdProfile(4),crowdProfile(4));
  for(const guest of guests){
    const meshes=[];guest.rig.root.traverse(n=>{if(n.isSkinnedMesh)meshes.push(n);});
    assert.equal(meshes.length,1);assert.notEqual(meshes[0].geometry.attributes.color.array,sourceColors);
    assert.ok(meshes[0].skeleton.bones.length>0);
    const skin=gltf.clothingRanges.find(range=>range.material==='Skin');
    for(let i=skin.start*3;i<(skin.start+skin.count)*3;i++)assert.equal(meshes[0].geometry.attributes.color.array[i],sourceColors[i]);
    guest.dispose();
  }
  assert.deepEqual(original[0].geometry.attributes.color.array,sourceColors);
});
