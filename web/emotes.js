import * as THREE from 'three';
import {emotes,emoteDuration} from './social-catalog.mjs';
export class HeadEmotes {
  constructor(){this.items=new Map();this.textures=new Map();}
  show(root,emoji,time=performance.now()){
    if(!emotes.includes(emoji))return;
    this.remove(root);
    let map=this.textures.get(emoji);
    if(!map){const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');ctx.font='88px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(emoji,64,66);map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;this.textures.set(emoji,map);}
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,toneMapped:false}));sprite.position.y=2.8;sprite.scale.setScalar(.85);root.add(sprite);this.items.set(root,{sprite,time});
  }
  remove(root){const item=this.items.get(root);if(item){root.remove(item.sprite);item.sprite.material.dispose();this.items.delete(root);}}
  update(time,reduced=false){for(const [root,item] of this.items){const t=(time-item.time)/emoteDuration;if(t>=1){this.remove(root);continue;}item.sprite.position.y=2.8+(reduced?0:t*.35);item.sprite.material.opacity=Math.min(1,(1-t)*6);}}
}
