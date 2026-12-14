import {Box3} from 'three';

// Keep original textured shells at every distance; only added fine geometry
// switches off far away. Decorative geometry never enters collision raycasts.
export class CampusDetails {
  constructor(){this.entries=[];this.elapsed=0;}
  add(object){
    const distance=Number(object.userData.detail_distance_m)||45;
    this.entries.push({object,bounds:new Box3().setFromObject(object),distance,visible:true});
  }
  update(position,dt,stereo=false,scale=1){
    this.elapsed+=dt;if(this.elapsed<.15)return;this.elapsed=0;
    for(const entry of this.entries){
      const limit=entry.distance*scale*(stereo?.85:1);
      // Hysteresis avoids rapidly toggling while standing near the cutoff.
      entry.visible=entry.bounds.distanceToPoint(position)<limit+(entry.visible?4:0);
      entry.object.visible=entry.visible;
    }
  }
}
