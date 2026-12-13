import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {addFacultyChristmas} from './faculty-christmas.js';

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
  const [response,texture]=await Promise.all([
    fetch('./Assets/models/building-signs.json'),
    new THREE.TextureLoader().loadAsync('./Assets/textures/building-signs.jpg?v=green-plaques-1'),
  ]);
  if(!response.ok)throw new Error('Building sign locations could not load.');
  const signs=await response.json();texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  const parts=[],labels=[],christmasMounts=[];
  for(const sign of signs){
    const y=groundAt(new THREE.Vector3(sign.x,.06,sign.z));
    if(y===null)throw new Error(`No ground below ${sign.name} plaque.`);
    const position=new THREE.Vector3(sign.x,y,sign.z).addScaledVector(new THREE.Vector3(Math.sin(sign.yaw),0,Math.cos(sign.yaw)),sign.mountForward||0);
    const matrix=new THREE.Matrix4().compose(position,new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),sign.yaw),new THREE.Vector3(1,1,1));
    const height=sign.height||3.15;
    christmasMounts.push({position,yaw:sign.yaw,signHeight:height});
    const backing=new THREE.BoxGeometry(3.22,.91,.085);backing.translate(0,height,0);backing.applyMatrix4(matrix);parts.push(backing);
    const plane=new THREE.PlaneGeometry(3.08,.77),uv=plane.getAttribute('uv');
    for(let i=0;i<uv.count;i++)uv.setXY(i,((sign.tile%4)+(uv.getX(i)*.984+.008))/4,(3-Math.floor(sign.tile/4)+(uv.getY(i)*.94+.03))/4);
    plane.translate(0,height,.048);plane.applyMatrix4(matrix);labels.push(plane);
  }
  const frameGeometry=mergeGeometries(parts),labelGeometry=mergeGeometries(labels);
  if(!frameGeometry||!labelGeometry)throw new Error('Building sign geometry could not be combined.');
  const frame=new THREE.Mesh(frameGeometry,new THREE.MeshStandardMaterial({color:'#142920',roughness:.65}));frame.name='Building_sign_frames';
  const plates=new THREE.Mesh(labelGeometry,new THREE.MeshBasicMaterial({map:texture,toneMapped:false}));plates.name='Building_sign_names';
  addFacultyChristmas(scene,christmasMounts,colliders,groundAt,renderer);
  scene.add(frame,plates);colliders.push(frame);
  for(const geometry of [...parts,...labels])geometry.dispose();
  return {count:signs.length,triangles:(frameGeometry.index.count+labelGeometry.index.count)/3};
}
