import * as THREE from 'three';
import {loadCharacter,createCharacter} from './characters.js';
import {createBicycleMesh} from './campus-bicycles.mjs';

export class RemotePlayers {
  constructor(scene){this.scene=scene;this.players=new Map();}
  sync(room,selfId){
    const alive=new Set(room.players.filter(player=>player.id!==selfId&&player.connected!==false).map(p=>p.id));
    for(const id of this.players.keys())if(!alive.has(id))this.remove(id);
    for(const player of room.players){
      if(player.id===selfId||player.connected===false)continue;
      if(this.players.has(player.id))continue;
      const root=new THREE.Group();root.rotation.order='YXZ';this.scene.add(root);
      const data={root,rig:null,bike:null,target:new THREE.Vector3(player.pose.x,player.pose.y,player.pose.z),yaw:player.pose.yaw,animation:player.pose.animation};
      root.position.copy(data.target);root.rotation.y=data.yaw;this.players.set(player.id,data);
      const canvas=document.createElement('canvas');canvas.width=512;canvas.height=80;
      const context=canvas.getContext('2d');context.fillStyle='#103f47';context.fillRect(0,0,512,80);context.fillStyle='#fff3d5';context.textAlign='center';context.font='600 32px system-ui';context.fillText(player.name,256,51,480);
      const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
      const label=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:false,toneMapped:false}));label.position.y=2.2;label.scale.set(2.3,.36,1);root.add(label);data.label=label;
      loadCharacter(player.character).then(gltf=>{if(this.players.get(player.id)!==data)return;data.rig=createCharacter(gltf);root.add(data.rig.root);}).catch(()=>{});
    }
  }
  pose({id,pose}){const player=this.players.get(id);if(!player)return;player.target.set(pose.x,pose.y,pose.z);player.yaw=pose.yaw;player.animation=pose.animation;player.received=performance.now();}
  update(dt,syncedBikes=null){
    const bikeByRider=new Map();
    if(syncedBikes)for(const b of syncedBikes)if(b.riderId)bikeByRider.set(b.riderId,b);
    for(const [id,player] of this.players.entries()){
      const prevX=player.root.position.x,prevZ=player.root.position.z;
      const sharedBike=bikeByRider.get(id)||null;
      const anim=performance.now()-(player.received||0)>600?(player.animation==='Ride'?'Ride':'Idle'):player.animation;
      player.rig?.setAnimation(anim);player.rig?.mixer.update(dt);
      if(sharedBike&&anim==='Ride'){
        if(player.bike)player.bike.group.visible=false;
        sharedBike.syncRider(player.root);
        continue;
      }
      if(player.root.rotation.x!==0||player.root.rotation.z!==0)player.root.rotation.set(0,player.root.rotation.y,0);
      player.root.position.lerp(player.target,1-Math.exp(-12*dt));
      const angle=Math.atan2(Math.sin(player.yaw-player.root.rotation.y),Math.cos(player.yaw-player.root.rotation.y));player.root.rotation.y+=angle*(1-Math.exp(-12*dt));
      if(anim==='Ride'){
        if(!player.bike){player.bike=createBicycleMesh();player.bike.kickstand.visible=false;player.root.add(player.bike.group);}
        player.bike.group.visible=true;
        const moved=Math.hypot(player.root.position.x-prevX,player.root.position.z-prevZ);
        if(moved>1e-4)player.bike.spin(moved);
      }else if(player.bike){player.bike.group.visible=false;}
    }
  }
  remove(id){const player=this.players.get(id);if(!player)return;this.scene.remove(player.root);player.rig?.dispose();player.bike?.dispose();player.label.material.map.dispose();player.label.material.dispose();this.players.delete(id);}
  clear(){for(const id of this.players.keys())this.remove(id);}
}
