import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
export function decorateStage(group,lighting){
  const wood=new THREE.MeshStandardMaterial({color:0x79502e,roughness:.95});
  const parts=[],leaves=[],colliders=[];
  const box=(x,y,z,w,h,d)=>{const g=new THREE.BoxGeometry(w,h,d).translate(x,y,z);parts.push(g);return g;};
  box(0,.25,0,8,.5,4.2);box(0,.1,2.35,2.6,.2,.5);box(0,.3,2.15,2.6,.2,.3);
  for(const x of [-3.75,3.75])for(const z of [-1.8,1.8])box(x,2.15,z,.19,3.3,.19);
  for(const z of [-1.8,1.8])box(0,3.85,z,8,.22,.18);
  for(const x of [-3.75,3.75])box(x,3.85,0,.18,.22,3.8);
  for(let x=-3.5;x<=3.5;x+=.5)box(x,3.96,0,.065,.09,3.9);
  // Open timber lattice and a narrow sign fascia preserve the courtyard view.
  for(let x=-3.5;x<=3.5;x+=.5){const g=new THREE.BoxGeometry(.045,.9,.045);g.rotateZ(.65);g.translate(x,3.5,1.83);parts.push(g);const h=g.clone();h.translate(-x,-3.5,-1.83);h.rotateZ(-1.3);h.translate(x,3.5,1.83);parts.push(h);}
  const world=p=>group.localToWorld(new THREE.Vector3(...p)).toArray();
  const string=(a,b,sag,count)=>lighting.string(world(a),world(b),sag,count);
  const anchors=[[-5.4,5.2,-2.8],[5.4,5.2,-2.8],[-5.5,5.2,6.5],[5.5,5.2,6.5]];
  for(const [x,y,z] of anchors){
    const trunk=new THREE.CylinderGeometry(.12,.24,5.2,6).translate(x,2.6,z);parts.push(trunk);
    for(let i=0;i<3;i++){const g=new THREE.IcosahedronGeometry(1.5,0).scale(1.15,.65,1);g.translate(x+Math.sin(i*2.1)*.8,y+.4+i*.3,z+Math.cos(i*2.1)*.8);leaves.push(g);}
    string([Math.sign(x)*3.75,4,1.8],[x,y,z],.55,18);
  }
  string(anchors[2],anchors[3],.9,30);string(anchors[0],anchors[1],.5,26);
  for(const x of [-3,0,3])string([x,3.85,-1.8],[x,3.85,1.8],.35,12);
  // Rear wall fixings sit on the existing New IT Centre facade.
  for(const x of [-3.5,3.5])string([x,3.85,-1.8],[x,4.8,-6],.5,14);
  for(let i=0;i<9;i++){const x=-3.15+i*.78,y=1.5+(i*7%5)*.28,z=-1.65;string([x,3.85,z],[x,y,z],0,2);box(x,y,.0+z,.13,.25,.13);lighting.bulb(world([x,y,z+.09]),0xffd06b,.12);}
  lighting.source(world([0,3,0]));lighting.source(world([0,4,5]));
  const structure=new THREE.Mesh(mergeGeometries(parts),wood);group.add(structure);parts.forEach(g=>g.dispose());colliders.push(structure);
  const foliage=new THREE.Mesh(mergeGeometries(leaves),new THREE.MeshStandardMaterial({color:0x365b35,roughness:1}));group.add(foliage);leaves.forEach(g=>g.dispose());
  // Trailing greenery across the frame, batched separately from tree crowns.
  const vines=[];for(let i=0;i<36;i++){const x=-3.9+i*.22;vines.push(new THREE.OctahedronGeometry(.19).scale(1,.7,1).translate(x,4.05+Math.sin(i)*.1,1.85));}const vine=new THREE.Mesh(mergeGeometries(vines),foliage.material);group.add(vine);vines.forEach(g=>g.dispose());
  const map=new THREE.TextureLoader().load(new URL('./madura-yamaya.svg',import.meta.url).href);map.colorSpace=THREE.SRGBColorSpace;
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(5.9,1.475),new THREE.MeshBasicMaterial({map,transparent:true,toneMapped:false,side:THREE.DoubleSide}));sign.position.set(0,3.65,1.98);group.add(sign);
  group.updateMatrixWorld(true);return colliders;
}
