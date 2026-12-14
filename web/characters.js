import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';

import {bodyActions} from './social-catalog.mjs';
import {characters} from './character-catalog.mjs';
export {characters};
const loader = new GLTFLoader(), cache = new Map();
export function loadCharacter(index){
  if(!characters[index])return Promise.reject(new Error('Unknown character'));
  if(!cache.has(index))cache.set(index,loader.loadAsync(`./characters/${encodeURIComponent(characters[index].file)}`).then(gltf=>({...gltf,character:characters[index]})).catch(error=>{cache.delete(index);throw error;}));
  return cache.get(index);
}
export function createCharacter(gltf){
  const model=clone(gltf.scene);
  model.rotation.y+=gltf.character?.rotationY||0;
  model.traverse(node=>{if(/sword|pistol|weapon|trident|rifle/i.test(node.name))node.visible=false;if(node.isMesh){node.castShadow=true;node.frustumCulled=false;}});
  // Evaluate a neutral pose before measuring skinned geometry.
  const mixer=new THREE.AnimationMixer(model), actions={};
  for(const name of ['Idle','Idle_Neutral','Standing','Walk','Run','Jump']){
    const clip=gltf.animations.find(clip=>clip.name.split('|').at(-1).replace(/^Man_/,'')===name);
    if(clip)actions[name]=mixer.clipAction(clip);
  }
  actions.Idle?.play();mixer.update(0);model.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(model), size=box.getSize(new THREE.Vector3());
  const scale=1.8/Math.max(size.y,.001);
  model.scale.multiplyScalar(scale);
  model.position.set(-(box.min.x+box.max.x)*scale/2,-box.min.y*scale,-(box.min.z+box.max.z)*scale/2);
  const root=new THREE.Group();root.add(model);
  let current='Idle',elapsed=0,actionBlend=0;
  const baseY=model.position.y,baseX=model.position.x;
  const bones={};
  const boneKey=name=>name.replace(/[^a-z0-9]/gi,'');
  model.traverse(node=>{if(node.isBone||/end$/i.test(node.name))bones[boneKey(node.name)]=node;});
  model.updateWorldMatrix(true,true);
  const hipReference=new THREE.Vector3();
  bones.UpperLegL?.getWorldPosition(hipReference);
  const baseHipHeight=hipReference.y;
  const restored=new Map(),restoredPositions=new Map();
  const worldRotation=new THREE.Quaternion(),parentRotation=new THREE.Quaternion();
  const modelRotation=new THREE.Quaternion(),delta=new THREE.Quaternion();
  const from=new THREE.Vector3(),to=new THREE.Vector3(),origin=new THREE.Vector3();
  const identity=new THREE.Quaternion(),swing=new THREE.Quaternion();
  function remember(bone){if(!restored.has(bone))restored.set(bone,bone.quaternion.clone());}
  // Aim in the model's facing frame, rather than assuming mirrored joints share
  // local axes. Use each actual child joint as the bone's longitudinal axis.
  function aimWorld(bone,child,target,weight=actionBlend){
    if(!bone||!child)return;
    bone.updateWorldMatrix(true,true);
    bone.getWorldPosition(origin);child.getWorldPosition(from);from.sub(origin).normalize();
    swing.setFromUnitVectors(from,target);delta.slerpQuaternions(identity,swing,weight);
    bone.getWorldQuaternion(worldRotation);worldRotation.premultiply(delta);
    bone.parent.getWorldQuaternion(parentRotation).invert();
    remember(bone);bone.quaternion.copy(parentRotation.multiply(worldRotation));
    bone.updateWorldMatrix(false,true);
  }
  function aim(name,childName,x,y,z){
    const bone=bones[boneKey(name)],child=bones[boneKey(childName)]||bone?.children.find(node=>node.isBone);
    model.getWorldQuaternion(modelRotation);
    to.set(x,y,z).normalize().applyQuaternion(modelRotation);
    aimWorld(bone,child,to);
  }
  const legData=['L','R'].map(side=>({
    upper:bones['UpperLeg'+side],lower:bones['LowerLeg'+side],
    end:bones['LowerLeg'+side+'end'],foot:bones['Foot'+side],
    ankle:new THREE.Vector3(),hip:new THREE.Vector3(),knee:new THREE.Vector3(),
    footRotation:new THREE.Quaternion(),upperLength:0,lowerLength:0,
  })).filter(leg=>leg.upper&&leg.lower&&leg.end&&leg.foot);
  const forward=new THREE.Vector3(),up=new THREE.Vector3(0,1,0),legAxis=new THREE.Vector3(),bend=new THREE.Vector3();
  const desiredKnee=new THREE.Vector3(),legDirection=new THREE.Vector3(),offset=new THREE.Vector3();
  const rootRotation=new THREE.Quaternion(),rootScale=new THREE.Vector3(),rootPosition=new THREE.Vector3();
  function animateLegs(t){
    // Quaternius uses independent foot control bones. Solve the two leg bones
    // toward that control, then place the foot at the same ankle with its
    // original orientation, so taps never pull the shoe away from the shin.
    model.updateWorldMatrix(true,true);
    root.getWorldQuaternion(rootRotation);root.getWorldScale(rootScale);root.getWorldPosition(rootPosition);
    model.getWorldQuaternion(modelRotation);
    forward.set(0,0,1).applyQuaternion(modelRotation);
    for(const leg of legData){
      leg.upper.getWorldPosition(leg.hip);leg.lower.getWorldPosition(leg.knee);
      leg.foot.getWorldPosition(leg.ankle);leg.foot.getWorldQuaternion(leg.footRotation);
      leg.upperLength=leg.hip.distanceTo(leg.knee);
      leg.end.getWorldPosition(origin);leg.lowerLength=leg.knee.distanceTo(origin);
    }
    const beat=.5+.5*Math.cos(t*2);
    const sitting=current==='Sit'||current==='Ride';
    const limping=current==='Limp';
    const drop=sitting?0:limping?.07:{Wave:.015,Clap:.035,Cheer:.06,DanceGroove:.045,DanceDisco:.05,DanceSway:.03}[current];
    model.position.y-=drop*(.45+.55*beat)*actionBlend;
    if(current.startsWith('Dance'))model.position.x+=Math.sin(t)*.018*actionBlend;
    model.updateWorldMatrix(true,true);
    legData.forEach((leg,i)=>{
      const phase=t+i*Math.PI,pulse=Math.max(0,Math.sin(phase));
      const lift=limping?(i===1?.12:.04*pulse):({Wave:.015,Clap:.018,Cheer:.025,DanceGroove:.05,DanceDisco:.075,DanceSway:.025}[current])*pulse;
      const sideways=current==='DanceSway'?(i===0?1:-1)*.045*pulse:limping?(i===1?-.06:0):0;
      const step=current==='DanceDisco'?.06*pulse:current==='DanceGroove'?.035*pulse:limping?(i===1?-.08:.05*pulse):0;
      if(sitting){
        const reach=leg.upperLength+leg.lowerLength-.00001;
        const pedal=current==='Ride'?Math.sin(t*2+i*Math.PI):0;
        const pedalFwd=current==='Ride'?Math.cos(t*2+i*Math.PI)*.12:0;
        const verticalDrop=Math.min(Math.max(0,leg.hip.y-rootPosition.y-(current==='Ride'?.30+pedal*.11:.08)),reach*.78);
        const forwardReach=Math.min(.42,Math.sqrt(Math.max(0,reach*reach-verticalDrop*verticalDrop))*.62)+pedalFwd;
        leg.ankle.copy(leg.hip)
          .addScaledVector(forward,forwardReach*rootScale.y*actionBlend)
          .addScaledVector(up,-verticalDrop*rootScale.y*actionBlend);
      }else{
        offset.set(sideways,lift,step)
          .multiplyScalar(actionBlend*rootScale.y).applyQuaternion(rootRotation);
        leg.ankle.add(offset);
      }
      leg.upper.getWorldPosition(leg.hip);
      legAxis.copy(leg.ankle).sub(leg.hip);
      const maxReach=leg.upperLength+leg.lowerLength-.00001;
      const reach=legAxis.length();
      if(reach>maxReach)leg.ankle.copy(leg.hip).addScaledVector(legAxis,maxReach/reach);
      const distance=THREE.MathUtils.clamp(reach,.001,maxReach);
      legAxis.normalize();
      const along=(leg.upperLength**2-leg.lowerLength**2+distance**2)/(2*distance);
      const height=Math.sqrt(Math.max(0,leg.upperLength**2-along**2));
      bend.copy(forward).addScaledVector(legAxis,-forward.dot(legAxis)).normalize();
      desiredKnee.copy(leg.hip).addScaledVector(legAxis,along).addScaledVector(bend,height);
      legDirection.copy(desiredKnee).sub(leg.hip).normalize();aimWorld(leg.upper,leg.lower,legDirection,1);
      leg.lower.getWorldPosition(origin);legDirection.copy(leg.ankle).sub(origin).normalize();
      aimWorld(leg.lower,leg.end,legDirection,1);
      remember(leg.foot);restoredPositions.set(leg.foot,leg.foot.position.clone());
      leg.foot.position.copy(leg.foot.parent.worldToLocal(offset.copy(leg.ankle)));
      leg.foot.parent.getWorldQuaternion(parentRotation).invert();
      leg.foot.quaternion.copy(parentRotation.multiply(leg.footRotation));
      leg.foot.updateWorldMatrix(false,true);
    });
  }
  function arms(side,upper,lower){
    aim('UpperArm.'+side,'LowerArm.'+side,...upper);
    aim('LowerArm.'+side,'Wrist.'+side,...lower);
  }
  const animator={update(dt){
    for(const [bone,q] of restored)bone.quaternion.copy(q);
    restored.clear();
    for(const [bone,position] of restoredPositions)bone.position.copy(position);
    restoredPositions.clear();
    mixer.update(dt);elapsed+=dt;
    model.position.y=baseY;model.position.x=baseX;model.rotation.z=0;model.rotation.x=0;
    if(bodyActions.includes(current)||current==='Sit'||current==='Ride'||current==='Limp'){
      actionBlend=Math.min(1,actionBlend+dt/.2);
      const t=elapsed*4,s=Math.sin(t),c=Math.cos(t);
      if(current==='Sit'){
        model.position.y=baseY+(.78-baseHipHeight)*actionBlend;
        arms('L',[.62,-.25,.25],[.38,-.55,.65]);
        arms('R',[-.62,-.25,.25],[-.38,-.55,.65]);
        animateLegs(t);
        return;
      }else if(current==='Ride'){
        model.position.y=baseY+(.92-baseHipHeight)*actionBlend;
        arms('L',[.22,-.28,.86],[.10,-.14,.96]);
        arms('R',[-.22,-.28,.86],[-.10,-.14,.96]);
        animateLegs(t);
        return;
      }else if(current==='Limp'){
        const hobble=Math.max(0,Math.sin(t*.85));
        model.rotation.z=(.12+.08*hobble)*actionBlend;
        model.rotation.x=(.09+.05*hobble)*actionBlend;
        arms('L',[.55,-.35,.3],[.25,-.2,.6]);
        arms('R',[-.15,-.85,.35],[.1,-.9,.45]);
        animateLegs(t*.85);
        return;
      }else if(current==='Wave'){
        arms('R',[-.65,.55,.12],[.18+s*.3,1,.12]);
      }else if(current==='Clap'){
        for(const [side,sign] of [['L',1],['R',-1]])
          arms(side,[sign*.15,-.45,.8],[-sign*(.35+.22*(1+c)),.2,.65]);
      }else if(current==='Cheer'){
        arms('L',[.5,.8,.12],[.12,1,.15]);
        arms('R',[-.5,.8,.12],[-.12,1,.15]);
      }else if(current==='DanceGroove'){
        arms('L',[.45,-.65,.25+s*.18],[-.15,.3,.8]);
        arms('R',[-.45,-.65,.25-s*.18],[.15,.3,.8]);
      }else if(current==='DanceDisco'){
        arms('R',[-.65,.65,.2],[-.25+s*.18,.9,.2]);
        arms('L',[.4,-.7,.2],[-.2,.15,.8]);
      }else if(current==='DanceSway'){
        arms('L',[.8,-.15+s*.15,.2],[.25,.65,.45]);
        arms('R',[-.8,-.15-s*.15,.2],[-.25,.65,.45]);
      }
      animateLegs(t);
      return;
    }
    actionBlend=0;
    if(!actions.Idle&&!actions.Walk&&!actions.Run){
      const moving=current!=='Idle';
      model.position.y=baseY+(moving?Math.abs(Math.sin(elapsed*(current==='Run'?12:8)))*.06:0);
      model.rotation.z=moving?Math.sin(elapsed*8)*.025:0;
    }
  }};
  const actionFor=name=>bodyActions.includes(name)?(actions.Idle_Neutral||actions.Idle):(actions[name]||actions.Idle);
  return {root,mixer:animator,setAnimation(name){
    if(name===current)return;
    const next=actionFor(name),previous=actionFor(current);
    if(next!==previous){next?.reset().fadeIn(.18).play();previous?.fadeOut(.18);}
    if(next)next.paused=bodyActions.includes(name);
    if(bodyActions.includes(name)||name==='Sit'||name==='Ride'||name==='Limp'){elapsed=0;actionBlend=0;}
    current=name;
  },dispose(){mixer.stopAllAction();mixer.uncacheRoot(model);}};
}
