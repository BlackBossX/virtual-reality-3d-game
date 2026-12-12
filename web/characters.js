import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';

export const characters = [
  {id:'hoodie',name:'Hoodie',description:'Keep it casual. Take the scenic route.',color:'#efae62',file:'Hoodie Character by Quaternius - gKLBoRsyKe.glb'},
  {id:'adventurer',name:'Adventurer',description:'A new path. A familiar sense of adventure.',color:'#a6cfa0',file:'Hooded Adventurer by Quaternius - y9KWOVG21R.glb'},
  {id:'astronaut',name:'Astronaut',description:'One small step onto campus.',color:'#d5e9ef',file:'Astronaut by Quaternius - 0D54W8yfrA.glb'},
  {id:'punk',name:'Punk',description:'Your campus. Your own kind of cool.',color:'#ee9bba',file:'Punk by Quaternius - BTALZymknF.glb'},
];
const loader = new GLTFLoader(), cache = new Map();
export function loadCharacter(index){
  if(!cache.has(index))cache.set(index,loader.loadAsync(`./characters/${encodeURIComponent(characters[index].file)}`).catch(error=>{cache.delete(index);throw error;}));
  return cache.get(index);
}
export function createCharacter(gltf){
  const model=clone(gltf.scene);
  model.traverse(node=>{if(/sword|pistol|weapon/i.test(node.name))node.visible=false;if(node.isMesh){node.castShadow=true;node.frustumCulled=false;}});
  // Evaluate a neutral pose before measuring skinned geometry.
  const mixer=new THREE.AnimationMixer(model), actions={};
  for(const name of ['Idle','Walk','Run']){
    const clip=gltf.animations.find(clip=>clip.name.split('|').at(-1)===name);
    if(clip)actions[name]=mixer.clipAction(clip);
  }
  actions.Idle?.play();mixer.update(0);model.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(model), size=box.getSize(new THREE.Vector3());
  const scale=1.8/Math.max(size.y,.001);
  model.scale.multiplyScalar(scale);
  model.position.set(-(box.min.x+box.max.x)*scale/2,-box.min.y*scale,-(box.min.z+box.max.z)*scale/2);
  const root=new THREE.Group();root.add(model);
  let current='Idle';
  return {root,mixer,setAnimation(name){if(name===current)return;const next=actions[name]||actions.Idle;const previous=actions[current];if(next){next.reset().fadeIn(.18).play();previous?.fadeOut(.18);}current=name;},dispose(){mixer.stopAllAction();mixer.uncacheRoot(model);}};
}
