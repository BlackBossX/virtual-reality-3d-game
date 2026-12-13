import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const BIKE_PARK_POSITION={x:-16,z:116};
const DETAIL_DISTANCE=50;

function floorAt(groundAt,position){
  const floor=groundAt(position);
  return Number.isFinite(floor)?floor:-.02;
}

function transformed(geometry,position,quaternion=new THREE.Quaternion()){
  const result=geometry.clone();
  result.applyMatrix4(new THREE.Matrix4().compose(position,quaternion,new THREE.Vector3(1,1,1)));
  return result;
}

function addRod(parts,a,b,radius){
  const direction=new THREE.Vector3().subVectors(b,a);
  const geometry=new THREE.CylinderGeometry(radius,radius,direction.length(),4,1,true);
  const rotation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
  parts.push(transformed(geometry,new THREE.Vector3().addVectors(a,b).multiplyScalar(.5),rotation));
}

function addBike(frameParts,darkParts,x){
  const rear=new THREE.Vector3(x,.36,.55);
  const front=new THREE.Vector3(x,.36,-.55);
  const crank=new THREE.Vector3(x,.34,.02);
  const seat=new THREE.Vector3(x,.94,.27);
  const steering=new THREE.Vector3(x,.82,-.39);
  for(const [a,b] of [[rear,crank],[crank,seat],[seat,rear],[seat,steering],[steering,front],[crank,steering]]){
    addRod(frameParts,a,b,.027);
  }
  const wheel=new THREE.TorusGeometry(.34,.025,2,8);
  const wheelRotation=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI/2);
  darkParts.push(transformed(wheel,rear,wheelRotation),transformed(wheel,front,wheelRotation));
  const seatGeometry=new THREE.BoxGeometry(.34,.07,.12);
  darkParts.push(transformed(seatGeometry,new THREE.Vector3(x,.99,.27)));
  addRod(frameParts,new THREE.Vector3(x,.82,-.39),new THREE.Vector3(x,.96,-.48),.024);
  addRod(frameParts,new THREE.Vector3(x-.24,.96,-.48),new THREE.Vector3(x+.24,.96,-.48),.024);
}

function mergedMesh(name,parts,material){
  const geometry=mergeGeometries(parts,false);
  for(const part of parts)part.dispose();
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;
  mesh.userData.mobile_detail=true;
  mesh.userData.detail_distance_m=DETAIL_DISTANCE;
  mesh.castShadow=false;
  mesh.receiveShadow=false;
  return mesh;
}

export function createCampusBikePark(groundAt){
  const root=new THREE.Group();
  root.name='Campus_bike_park';
  root.userData.bikeCount=2;

  const frameParts=[],darkParts=[];
  addBike(frameParts,darkParts,-.72);
  addBike(frameParts,darkParts,.72);
  for(const x of [-.72,.72]){
    const left=new THREE.Vector3(x-.23,.06,-.55);
    const right=new THREE.Vector3(x+.23,.06,-.55);
    const topLeft=new THREE.Vector3(x-.23,.51,-.55);
    const topRight=new THREE.Vector3(x+.23,.51,-.55);
    addRod(frameParts,left,topLeft,.025);
    addRod(frameParts,topLeft,topRight,.025);
    addRod(frameParts,topRight,right,.025);
  }
  const frameMaterial=new THREE.MeshStandardMaterial({color:0x344442,roughness:.72,metalness:.18});
  const darkMaterial=new THREE.MeshStandardMaterial({color:0x252b29,roughness:.88});
  const bikePark=new THREE.Group();
  bikePark.name='Campus_bike_rack';
  bikePark.userData.mobile_detail=true;
  bikePark.userData.detail_distance_m=DETAIL_DISTANCE;
  bikePark.position.set(BIKE_PARK_POSITION.x,floorAt(groundAt,BIKE_PARK_POSITION),BIKE_PARK_POSITION.z);
  bikePark.add(
    mergedMesh('Campus_bike_frames_and_rack',frameParts,frameMaterial),
    mergedMesh('Campus_bike_wheels_and_seats',darkParts,darkMaterial),
  );
  root.add(bikePark);
  return root;
}
