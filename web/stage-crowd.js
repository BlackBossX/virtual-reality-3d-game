import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createCharacter} from './characters.js';

const manUrl=new URL('../characters/Man by Quaternius - HMnuH5geEG.glb',import.meta.url);
const shirts=[0xd48447,0x458f91,0x9e5e83,0x8c80bf,0xb85f58,0x7e975c,0x4f78b4,0xe2c48b];
const trousers=[0x253a50,0x41354d,0x3f4a38,0x705943,0x303238];
const dances=['DanceGroove','DanceDisco','DanceSway'];
// A stable shuffle gives the crowd variety without changing outfits on reload
// or making every teammate see different clothing.
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
export function crowdProfile(index){
  const r=random(72149+index*7919);
  return {shirt:shirts[(index+Math.floor(r()*3))%shirts.length],pants:trousers[Math.floor(r()*trousers.length)],action:dances[index%3],speed:.78+r()*.42,phase:r()*5,scale:.94+r()*.1};
}
let assetPromise;
export function loadStageMan(){
  if(!assetPromise)assetPromise=new GLTFLoader().loadAsync(manUrl.href).then(prepareStageMan).catch(error=>{assetPromise=null;throw error;});
  return assetPromise;
}
export function prepareStageMan(gltf){
    const skins=[];gltf.scene.traverse(node=>{if(node.isSkinnedMesh)skins.push(node);});
    if(!skins.length)throw new Error('The Man character has no skinned mesh');
    const pieces=[],ranges=[];let start=0;
    for(const skin of skins){
      const geometry=skin.geometry.clone(),color=skin.material.color;
      const colors=new Float32Array(geometry.attributes.position.count*3);
      for(let i=0;i<colors.length;i+=3)color.toArray(colors,i);
      geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
      ranges.push({start,count:geometry.attributes.position.count,material:skin.material.name});
      start+=geometry.attributes.position.count;pieces.push(geometry);
    }
    const geometry=mergeGeometries(pieces),source=skins[0],parent=source.parent;
    pieces.forEach(part=>part.dispose());
    const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,metalness:0});
    const combined=new THREE.SkinnedMesh(geometry,material);combined.name='Festival Man';
    combined.bindMode=source.bindMode;combined.bind(source.skeleton,source.bindMatrix);
    combined.position.copy(source.position);combined.quaternion.copy(source.quaternion);combined.scale.copy(source.scale);
    for(const skin of skins)skin.removeFromParent();parent.add(combined);
    return {...gltf,clothingRanges:ranges};
}

export function createStageGuest(gltf,index){
  const profile=crowdProfile(index),rig=createCharacter(gltf),owned=[];
  rig.root.traverse(node=>{
    if(!node.isSkinnedMesh)return;
    const original=node.geometry,geometry=new THREE.BufferGeometry();
    geometry.setIndex(original.index);for(const [name,attribute] of Object.entries(original.attributes))geometry.setAttribute(name,attribute);
    const colors=original.attributes.color.clone();geometry.setAttribute('color',colors);
    for(const range of gltf.clothingRanges){
      const shade=range.material==='Shirt'?profile.shirt:range.material==='Pants'?profile.pants:null;
      if(shade===null)continue;const color=new THREE.Color(shade);
      for(let i=range.start;i<range.start+range.count;i++)colors.setXYZ(i,color.r,color.g,color.b);
    }
    node.geometry=geometry;owned.push(geometry);
  });
  rig.root.scale.setScalar(profile.scale);rig.setAnimation(profile.action);
  // Settle the action blend before advancing to its independent dance phase.
  for(let i=0;i<8;i++)rig.mixer.update(.05);rig.mixer.update(profile.phase);
  return {rig,profile,dispose(){rig.dispose();for(const geometry of owned)geometry.dispose();}};
}

const placements=[
  [-1.05,.5,.25,0],[1.05,.5,.25,0],
  [-2.7,0,4.9,Math.PI],[-1.55,0,5.5,Math.PI],
  [2.1,0,4.8,Math.PI],[3.25,0,5.8,Math.PI],
  [-3.15,0,7.2,Math.PI],[-1.75,0,8.1,Math.PI],
  [1.7,0,7.3,Math.PI],[3,0,8.3,Math.PI],
];
export class StageCrowd {
  constructor(parent){this.parent=parent;this.guests=[];this.loading=false;this.retryAt=0;this.elapsed=0;}
  async load(){
    if(this.loading||this.guests.length)return;
    this.loading=true;
    try{
      const gltf=await loadStageMan();
      for(const [index,[x,y,z,yaw]] of placements.entries()){
        const guest=createStageGuest(gltf,index);guest.rig.root.position.set(x,y,z);guest.rig.root.rotation.y=yaw;
        this.parent.add(guest.rig.root);this.guests.push(guest);
      }
    }catch(error){console.warn('Madura Yamaya guests could not load.',error);this.retryAt=performance.now()+15000;}
    finally{this.loading=false;}
  }
  update(time,dt,distance,active){
    const visible=distance<52;
    if(visible&&!this.guests.length&&time>=this.retryAt)this.load();
    for(const guest of this.guests)guest.rig.root.visible=visible;
    if(!active||!visible){this.elapsed=0;return;}
    this.elapsed+=dt;
    const interval=distance<22?1/24:1/12;
    if(this.elapsed<interval)return;
    const step=Math.min(this.elapsed,.15);this.elapsed=0;
    for(const guest of this.guests)guest.rig.mixer.update(step*guest.profile.speed);
  }
}
