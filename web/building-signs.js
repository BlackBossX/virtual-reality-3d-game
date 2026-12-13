import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Keep the texture budget unchanged; sharpen oblique surfaces using hardware filtering.
export function improveTextures(root,renderer){
  const anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  const seen=new Set();root.traverse(object=>{
    for(const material of Array.isArray(object.material)?object.material:[object.material]){
      if(!material)continue;
      for(const key of ['map','normalMap','roughnessMap']){
        const texture=material[key];if(!texture||seen.has(texture))continue;
        seen.add(texture);texture.anisotropy=anisotropy;
        texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
        texture.generateMipmaps=true;texture.needsUpdate=true;
      }
    }
  });
}
export async function addBuildingSigns(scene,renderer,colliders,groundAt){
  const [gltf,response,texture]=await Promise.all([
    new GLTFLoader().loadAsync('./Assets/models/board-mobile.glb'),
    fetch('./Assets/models/building-signs.json'),
    new THREE.TextureLoader().loadAsync('./Assets/textures/building-signs.jpg'),
  ]);
  if(!response.ok)throw new Error('Building sign locations could not load.');
  const signs=await response.json();texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  const parts=[],labels=[];gltf.scene.updateMatrixWorld(true);
  for(const sign of signs){
    const y=groundAt(new THREE.Vector3(sign.x,.06,sign.z));
    if(y===null)throw new Error(`No ground below ${sign.name} sign.`);
    const matrix=new THREE.Matrix4().compose(new THREE.Vector3(sign.x,y,sign.z),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),sign.yaw),new THREE.Vector3(1,1,1));
    gltf.scene.traverse(object=>{
      if(!object.isMesh)return;
      const geometry=object.geometry.clone().applyMatrix4(object.matrixWorld).applyMatrix4(matrix);
      // Uniform attributes allow all of the supplied posts and backing plates to share one draw.
      geometry.deleteAttribute('tangent');geometry.deleteAttribute('color');
      parts.push(geometry);
    });
    for(const rear of [false,true]){
      const plane=new THREE.PlaneGeometry(2.85,1.075);
      const uv=plane.getAttribute('uv');
      for(let i=0;i<uv.count;i++)uv.setXY(i,((sign.tile%4)+(uv.getX(i)*.984+.008))/4,(3-Math.floor(sign.tile/4)+(uv.getY(i)*.97+.015))/4);
      if(rear)plane.rotateY(Math.PI);
      plane.translate(0,2.016,rear?.072:.162);plane.applyMatrix4(matrix);labels.push(plane);
    }
  }
  const frameGeometry=mergeGeometries(parts),labelGeometry=mergeGeometries(labels);
  if(!frameGeometry||!labelGeometry)throw new Error('Building sign geometry could not be combined.');
  const frame=new THREE.Mesh(frameGeometry,new THREE.MeshStandardMaterial({color:'#33443c',roughness:.65}));frame.name='Building_sign_frames';
  const plates=new THREE.Mesh(labelGeometry,new THREE.MeshBasicMaterial({map:texture,toneMapped:false}));plates.name='Building_sign_names';
  scene.add(frame,plates);colliders.push(frame);
  for(const geometry of [...parts,...labels])geometry.dispose();
  gltf.scene.traverse(object=>{if(object.isMesh){object.geometry.dispose();for(const material of Array.isArray(object.material)?object.material:[object.material])material.dispose();}});
  return {count:signs.length,triangles:(frameGeometry.index.count+labelGeometry.index.count)/3};
}
