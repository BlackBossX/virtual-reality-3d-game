import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const palette=[0xffd38a,0xff7354,0xffe8b0,0xa8dcff];
export class FestiveLighting {
  constructor(scene,hemi,sun){this.scene=scene;this.hemi=hemi;this.sun=sun;this.night=false;this.level=0;this.indoor=0;this.bulbs=[];this.cores=[];this.coreColors=[];this.halos=[];this.wires=[];this.nextSelection=0;this.sources=[];this.glow=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});this.pool=Array.from({length:4},()=>{const l=new THREE.PointLight(0xffc477,0,15,2);scene.add(l);return l;});}
  bulb(point,color=0xffd38a,radius=.075){
    this.halos.push(...point);
    const c=new THREE.Color(color);
    if(radius<=.12){this.cores.push(...point);c.toArray(this.coreColors,this.coreColors.length);return;}
    const g=new THREE.OctahedronGeometry(radius);g.translate(...point);const v=new Float32Array(g.attributes.position.count*3);for(let i=0;i<v.length;i+=3)c.toArray(v,i);g.setAttribute('color',new THREE.BufferAttribute(v,3));this.bulbs.push(g);
  }
  string(a,b,sag=.6,count=22){const points=[];for(let i=0;i<=count;i++){const t=i/count,p=new THREE.Vector3().fromArray(a).lerp(new THREE.Vector3().fromArray(b),t);p.y-=4*sag*t*(1-t);points.push(p);if(i>0&&i<count)this.bulb(p.toArray(),palette[i%4]);}this.wires.push(...points.flatMap((p,i)=>i?[...points[i-1].toArray(),...p.toArray()]:[]));}
  source(p){this.sources.push(new THREE.Vector3(...p));}
  placeCampus(){
    // Same anchors as build_mobile_campus.py, converted from Blender Z-up.
    for(const [x,z] of [[5,17],[22,11],[40,5],[61,-8],[-50,104],[-89,67],[67,123],[70,-60]]){this.bulb([x,4.28,z],0xffe3a0,.18);this.source([x,4.1,z]);}
    // Surveyed runtime trunk centres, converted from the deployed GLB.
    const palms=[[3.41,6,8.18],[15.43,6,5.34],[1.21,6,-1.22],[30.45,6,3.56],[45.03,6,-1.24],[57.99,6,-3.19],[55.87,6,-16.14],[48.96,6,-13.72],[38.08,6,-10.47],[25,6,-7.06],[13.32,6,-4.89]];
    for(const [a,b] of [[0,1],[1,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[9,10],[10,2],[0,2],[1,10],[3,9]])this.string(palms[a],palms[b],.7,24);
  }
  build(){
    if(this.cores.length){const c=document.createElement('canvas');c.width=c.height=32;const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.beginPath();ctx.arc(16,16,15,0,Math.PI*2);ctx.fill();const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.cores,3));g.setAttribute('color',new THREE.Float32BufferAttribute(this.coreColors,3));const m=new THREE.PointsMaterial({map:new THREE.CanvasTexture(c),size:.15,vertexColors:true,alphaTest:.3,toneMapped:false});this.scene.add(new THREE.Points(g,m));this.cores=[];this.coreColors=[];}

    if(this.halos.length){
      const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),gradient=ctx.createRadialGradient(32,32,0,32,32,32);gradient.addColorStop(0,'rgba(255,230,160,1)');gradient.addColorStop(.15,'rgba(255,200,90,.55)');gradient.addColorStop(1,'rgba(255,180,50,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.halos,3));this.haloMaterial=new THREE.PointsMaterial({map:new THREE.CanvasTexture(c),size:.7,transparent:true,opacity:.6,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});this.scene.add(new THREE.Points(g,this.haloMaterial));this.halos=[];
    }
if(this.bulbs.length){const g=mergeGeometries(this.bulbs);this.scene.add(new THREE.Mesh(g,this.glow));this.bulbs.forEach(g=>g.dispose());this.bulbs=[];}if(this.wires.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.wires,3));this.scene.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x44362a})));this.wires=[];}}
  update(dt,player,indoorTarget=0){this.level=THREE.MathUtils.damp(this.level,this.night?1:0,3,dt);this.indoor=THREE.MathUtils.damp(this.indoor,indoorTarget,6,dt);const n=this.level,d=this.indoor;this.scene.background.set('#b4d4dc').lerp(new THREE.Color('#071225'),n).lerp(new THREE.Color('#05030c'),d);this.scene.fog.color.copy(this.scene.background);this.hemi.color.set(0xe2f4ff).lerp(new THREE.Color(0x5a6cff),d);this.hemi.groundColor.set(0x727c4d).lerp(new THREE.Color(0x130b24),d);this.hemi.intensity=(2.3-1.7*n)*(1-.9*d);this.sun.intensity=(2.7-2.48*n)*(1-.96*d);this.sun.color.set('#fff0d5').lerp(new THREE.Color('#9ab9ff'),n);this.glow.color.setScalar(.5+.5*n);if(this.haloMaterial)this.haloMaterial.opacity=(.15+.55*n)*(1-d);this.nextSelection-=dt;if(this.nextSelection<=0){this.nextSelection=.2;this.sources.sort((a,b)=>a.distanceToSquared(player)-b.distanceToSquared(player));}this.pool.forEach((l,i)=>{if(this.sources[i])l.position.copy(this.sources[i]);l.intensity=this.sources[i]&&this.sources[i].distanceToSquared(player)<900?32*n*(1-d):0;});}
}
