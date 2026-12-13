import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';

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
  for(const name of ['Idle','Walk','Run','Jump']){
    const clip=gltf.animations.find(clip=>clip.name.split('|').at(-1)===name);
    if(clip)actions[name]=mixer.clipAction(clip);
  }
  actions.Idle?.play();mixer.update(0);model.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(model), size=box.getSize(new THREE.Vector3());
  const scale=1.8/Math.max(size.y,.001);
  model.scale.multiplyScalar(scale);
  model.position.set(-(box.min.x+box.max.x)*scale/2,-box.min.y*scale,-(box.min.z+box.max.z)*scale/2);
  const root=new THREE.Group();root.add(model);
  let current='Idle',elapsed=0;
  const baseY=model.position.y;
  const animator={update(dt){mixer.update(dt);if(!actions.Idle&&!actions.Walk&&!actions.Run){elapsed+=dt;const moving=current!=='Idle';model.position.y=baseY+(moving?Math.abs(Math.sin(elapsed*(current==='Run'?12:8)))*.06:0);model.rotation.z=moving?Math.sin(elapsed*8)*.025:0;}}};
  return {root,mixer:animator,setAnimation(name){if(name===current)return;const next=actions[name]||actions.Idle;const previous=actions[current];if(next){next.reset().fadeIn(.18).play();previous?.fadeOut(.18);}current=name;},dispose(){mixer.stopAllAction();mixer.uncacheRoot(model);}};
}
