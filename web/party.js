import * as THREE from 'three';
import {characters,loadCharacter,createCharacter} from './characters.js';

const $=id=>document.getElementById(id);
const STAGE_SPOTS=[
  {x:-1.7,z:.45,rot:.25},
  {x:1.7,z:.45,rot:-.25},
  {x:-3.05,z:-.55,rot:.42},
  {x:3.05,z:-.55,rot:-.42},
  {x:-1.15,z:-1.35,rot:.12},
  {x:1.15,z:-1.35,rot:-.12},
  {x:0,z:-2.15,rot:0},
];

export class PartyUI {
  constructor({network,voice,lobby,prepare,onStart,onLeave}){
    this.network=network;this.voice=voice;this.lobby=lobby;this.prepare=prepare;this.onStart=onStart;this.onLeave=onLeave;
    this.visible=false;this.loading=false;this.token=0;this.slots=new Map();this.current=null;this.busy=false;this.micBusy=false;this.characterBusy=false;
    this.elapsed=0;this.selfSpin=0;this.drag=null;this.projectVec=new THREE.Vector3();
    this.initStage();
    $('multiplayer').onclick=()=>this.openSetup();
    $('close-team-setup').onclick=()=>this.closeSetup();
    $('create-team').onclick=()=>this.enter('create');
    $('join-team-form').onsubmit=event=>{event.preventDefault();this.enter('join');};
    $('team-ready').onclick=()=>this.network.request('ready',{ready:!this.self()?.ready}).catch(error=>this.message(error.message));
    $('leave-team').onclick=()=>this.leave();$('leave-game-team').onclick=()=>this.leave();
    $('party-prev-character').onclick=()=>this.swapCharacter(-1);
    $('party-next-character').onclick=()=>this.swapCharacter(1);
    $('copy-code').onclick=async()=>{
      if(!this.current)return;const link=new URL(location.href);link.search='';link.searchParams.set('room',this.current.code);
      try{await navigator.clipboard.writeText(link.href);this.message('Invite link copied. Send it to your friends.');}catch{this.message(`Share this code: ${this.current.code}`);}
    };
    for(const button of document.querySelectorAll('[data-mic]'))button.onclick=()=>this.toggleMic();
    $('enable-sound').onclick=()=>voice.unlock();
    const canvas=$('world');
    canvas.addEventListener('pointerdown',event=>{
      if(!this.visible||!$('team-setup').hidden||!event.isPrimary||event.button!==0)return;
      this.drag={id:event.pointerId,x:event.clientX};
    });
    window.addEventListener('pointermove',event=>{
      if(!this.drag||this.drag.id!==event.pointerId)return;
      this.selfSpin+=(event.clientX-this.drag.x)*.012;
      this.drag.x=event.clientX;
    });
    const endDrag=()=>{this.drag=null;};
    window.addEventListener('pointerup',endDrag);window.addEventListener('pointercancel',endDrag);window.addEventListener('blur',endDrag);
    network.addEventListener('room',event=>this.update(event.detail));
    network.addEventListener('reconnecting',()=>{if(!this.recovering){this.recovering=true;this.reset();this.openSetup();this.busy=true;$('create-team').disabled=true;$('join-team').disabled=true;}$('team-setup-status').textContent='Reconnecting to your team… Your place is reserved for five minutes.';});
    network.addEventListener('disconnected',()=>{this.recovering=false;this.busy=false;$('create-team').disabled=false;$('join-team').disabled=false;});
    network.addEventListener('disconnected',event=>{this.reset();this.openSetup();$('team-setup-status').textContent=event.detail;});
    voice.addEventListener('change',event=>this.updateVoice(event.detail));
    window.addEventListener('keydown',event=>{
      if(event.ctrlKey||event.metaKey||event.altKey)return;
      if(!$('team-setup').hidden){
        if(event.code==='Escape')this.closeSetup();
        if(event.code==='Tab'){const buttons=[...$('team-setup').querySelectorAll('button:not(:disabled),input')];const first=buttons[0],last=buttons.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
        return;
      }
      if(event.target.matches('input,textarea,select'))return;
      if(this.visible&&this.current?.phase==='waiting'&&(event.code==='ArrowLeft'||event.code==='ArrowRight')){
        event.preventDefault();this.swapCharacter(event.code==='ArrowLeft'?-1:1);return;
      }
      if(event.code==='KeyM'&&!event.repeat){event.preventDefault();this.toggleMic();}
    });
    let saved='';try{saved=localStorage.getItem('campus-name')||'';}catch{}$('player-name').value=saved;
    const invited=new URL(location.href).searchParams.get('room');
    if(invited){$('team-code-input').value=invited.toUpperCase().slice(0,6);this.openSetup();}
    this.updateVoice({enabled:false,message:''});
  }
  initStage(){
    this.scene=new THREE.Scene();
    this.scene.background=new THREE.Color('#00738a');
    this.scene.fog=new THREE.Fog('#00738a',16,42);
    this.camera=new THREE.PerspectiveCamera(36,1,.1,90);
    this.scene.add(new THREE.HemisphereLight(0xd9ffff,0x1d7060,2.8));
    const sun=new THREE.DirectionalLight(0xffe09e,3.6);sun.position.set(-4,8,6);this.scene.add(sun);
    const rim=new THREE.DirectionalLight(0x4ef0f2,2.2);rim.position.set(5,4,-4);this.scene.add(rim);
    const mat=color=>new THREE.MeshStandardMaterial({color,roughness:.88,flatShading:true});
    const addMesh=(geo,color,parent=this.scene)=>{const mesh=new THREE.Mesh(geo,mat(color));parent.add(mesh);return mesh;};
    this.stage=new THREE.Group();this.stage.scale.setScalar(1.08);this.scene.add(this.stage);
    const base=addMesh(new THREE.CylinderGeometry(4.5,4.85,.42,16),'#145c5c',this.stage);base.position.y=-.27;
    const lip=addMesh(new THREE.CylinderGeometry(4.58,4.58,.12,16),'#8ce0bc',this.stage);lip.position.y=-.06;
    const moss=addMesh(new THREE.CylinderGeometry(4.3,4.45,.08,16),'#1fb884',this.stage);moss.position.y=.01;
    const heroPad=addMesh(new THREE.CylinderGeometry(1.02,1.12,.09,12),'#32d19b',this.stage);heroPad.position.set(0,.03,1.35);
    const landscape=new THREE.Group();this.scene.add(landscape);
    for(let i=0;i<9;i++){
      const hill=addMesh(new THREE.IcosahedronGeometry(2.6,0),i%2?'#008fa3':'#007e91',landscape);
      hill.position.set((i-4)*3.4,-3,-8-(i%3)*2.5);hill.scale.set(1.6,1.2+(i%3)*.4,1);hill.rotation.z=i*.7;
    }
    const palm=(x,z,scale)=>{
      const g=new THREE.Group();landscape.add(g);g.position.set(x,-.4,z);g.scale.setScalar(scale);
      const trunk=addMesh(new THREE.CylinderGeometry(.08,.13,2.4,5),'#2f9687',g);trunk.position.y=1;
      for(let k=0;k<7;k++){
        const leaf=addMesh(new THREE.ConeGeometry(.35,1.6,3),'#00b89c',g);
        leaf.position.set(Math.cos(k*.9)*.55,2.3,Math.sin(k*.9)*.55);leaf.rotation.set(Math.sin(k*.9)*1.1,0,-Math.cos(k*.9)*1.1);
      }
    };
    palm(-6.2,-6.5,1.35);palm(6.4,-6,1.45);palm(-5.4,-1.5,.75);palm(5.6,-1.2,.8);
    const pts=[];for(let i=0;i<70;i++)pts.push(Math.sin(i*73)*18,1+((i*17)%71)/10,-5-((i*13)%18));
    this.particles=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(pts,3)),new THREE.PointsMaterial({color:0x87e8dc,size:.04,transparent:true,opacity:.55}));
    this.scene.add(this.particles);
    this.castGroup=new THREE.Group();this.stage.add(this.castGroup);
  }
  self(){return this.current?.players.find(player=>player.id===this.network.id);}
  message(text){$('party-status').textContent=text;}
  openSetup(){
    if(this.current){this.visible=true;document.body.classList.add('in-party');$('party').hidden=false;return;}
    $('team-setup').hidden=false;
    for(const child of $('lobby').children)child.inert=true;
    $('player-name').focus();
  }
  closeSetup(){if(this.recovering){this.recovering=false;this.busy=false;this.network.cancelRecovery();$('create-team').disabled=false;$('join-team').disabled=false;}if(this.busy)return;$('team-setup').hidden=true;for(const child of $('lobby').children)child.inert=false;$('multiplayer').focus();}
  async enter(type){
    if(this.busy)return;
    const name=$('player-name').value.trim();if(!name){$('team-setup-status').textContent='Enter your name first.';$('player-name').focus();return;}
    const code=$('team-code-input').value.trim().toUpperCase();
    if(type==='join'&&!/^[A-Z2-9]{6}$/.test(code)){$('team-setup-status').textContent='Enter a six-character room code.';return;}
    this.busy=true;$('create-team').disabled=true;$('join-team').disabled=true;$('team-setup-status').textContent='Connecting to the room server…';
    try{
      await this.network.request(type,{name,code,character:this.lobby.selected,mic:this.voice.enabled});
      try{localStorage.setItem('campus-name',name);sessionStorage.removeItem('campus-solo');}catch{}
      this.busy=false;this.closeSetup();
    }catch(error){$('team-setup-status').textContent=error.message;}
    finally{this.busy=false;$('create-team').disabled=false;$('join-team').disabled=false;}
  }
  update(room){
    const previous=this.current?.phase;this.current=room;
    if(this.recovering){this.recovering=false;this.busy=false;$('create-team').disabled=false;$('join-team').disabled=false;this.closeSetup();}
    try{this.voice.sync(room.players);}catch{this.message('This browser does not support voice chat. You can still play.');}
    $('team-room-code').textContent=room.code;$('team-count').textContent=`${room.players.length} / 8 players`;
    $('game-team-code').textContent=`Team ${room.code} · ${room.players.length}/8`;$('game-team').hidden=false;
    if(room.phase!=='playing'){
      this.visible=true;document.body.classList.add('in-party');$('party').hidden=false;
      if(previous==='playing')this.onLeave();
    }
    this.renderSlots(room);
    this.renderCharacterSwapper(room);
    const self=this.self();$('team-ready').disabled=room.phase!=='waiting';
    $('team-ready').textContent=self?.ready?'Not ready':'I’m ready';$('team-ready').setAttribute('aria-pressed',String(!!self?.ready));
    $('party-heading').textContent=room.phase==='loading'?'Next stop: campus.':'The whole crew, together.';
    this.message(room.error||(room.phase==='loading'?'Loading everyone’s map. Voice stays connected.':room.players.length<2?'Share your code. At least two players are needed to start.':'Swap your character on stage, then press I’m ready.'));
    if(room.phase==='loading'&&!this.loading){
      this.loading=true;const token=++this.token;
      this.prepare(self.character,self.spawn,text=>{if(token===this.token)this.message(text);},()=>token===this.token&&this.current?.phase==='loading').then(async()=>{
        if(token!==this.token||this.current?.phase!=='loading')return;
        this.message('Your map is ready. Waiting for the team…');await this.network.request('loaded');
      }).catch(error=>{if(token===this.token){this.message(`Could not load campus: ${error.message}`);this.network.request('load-failed').catch(()=>{});}});
    }
    if(room.phase==='waiting'&&previous==='loading'){this.loading=false;this.token++;}
    if(room.phase==='playing'&&previous!=='playing'){
      const begin=()=>{this.loading=false;this.visible=false;document.body.classList.remove('in-party');$('party').hidden=true;this.lobby.hide();this.onStart(this.current);};
      if(previous==='loading'&&this.loading)begin();
      else {
        this.visible=true;this.loading=true;document.body.classList.add('in-party');$('party').hidden=false;
        const token=++this.token;this.message('Restoring your character and campus…');
        this.prepare(self.character,self.pose,text=>this.message(text),()=>token===this.token).then(async()=>{
          if(token!==this.token)return;
          await this.network.request('loaded');if(token===this.token)begin();
        }).catch(error=>{if(token===this.token){this.message(`Could not restore game: ${error.message}. Reconnect to retry.`);this.loading=false;this.network.socket?.close();}});
      }
    }
  }
  renderSlots(room){
    const alive=new Set(room.players.map(player=>player.id));
    for(const [id,slot] of this.slots){
      if(!alive.has(id)){
        if(slot.rig){slot.anchor.remove(slot.rig.root);slot.rig.dispose();}
        this.castGroup.remove(slot.anchor);
        slot.label?.remove();
        this.slots.delete(id);
      }
    }
    const labels=$('party-stage-labels');
    labels.replaceChildren();
    const others=room.players.filter(p=>p.id!==this.network.id).sort((a,b)=>a.slot-b.slot);
    const ordered=[];
    const selfPlayer=this.self();
    if(selfPlayer)ordered.push({player:selfPlayer,isSelf:true,spot:{x:0,z:1.35,rot:0}});
    others.forEach((player,i)=>ordered.push({player,isSelf:false,spot:STAGE_SPOTS[i]||STAGE_SPOTS[STAGE_SPOTS.length-1]}));

    for(const {player,isSelf,spot} of ordered){
      const stateText=player.connected===false?'Reconnecting…':room.phase==='loading'?(player.loaded?'Loaded':'Loading…'):(player.ready?'Ready':'Not ready');

      const label=document.createElement('div');
      label.className='stage-label';
      label.dataset.self=String(isSelf);
      label.dataset.ready=String(Boolean(player.ready||player.loaded));
      const lName=document.createElement('strong');lName.textContent=`${player.name}${isSelf?' (you)':''}`;
      const lState=document.createElement('span');lState.textContent=`${stateText}${player.mic?' · Mic':''}`;
      label.append(lName,lState);
      labels.append(label);

      let slot=this.slots.get(player.id);
      const loadSlotCharacter=(target,characterIndex)=>{
        const token=++target.loadToken;
        if(target.rig){target.anchor.remove(target.rig.root);target.rig.dispose();target.rig=null;}
        target.character=characterIndex;
        loadCharacter(characterIndex).then(gltf=>{
          if(this.slots.get(player.id)!==target||target.loadToken!==token)return;
          target.rig=createCharacter(gltf);
          target.anchor.add(target.rig.root);
        }).catch(()=>{});
      };
      if(!slot){
        const anchor=new THREE.Group();
        this.castGroup.add(anchor);
        slot={anchor,rig:null,character:-1,loadToken:0,isSelf,baseRot:spot.rot,label};
        this.slots.set(player.id,slot);
        loadSlotCharacter(slot,player.character);
      }else if(slot.character!==player.character){
        loadSlotCharacter(slot,player.character);
      }
      slot.isSelf=isSelf;
      slot.baseRot=spot.rot;
      slot.label=label;
      slot.anchor.position.set(spot.x,isSelf?.08:.05,spot.z);
      slot.anchor.scale.setScalar(isSelf?1.16:1.0);
    }
  }
  renderCharacterSwapper(room){
    const self=this.self();
    const charInfo=self?characters[self.character]:characters[0];
    const takenByOthers=new Set(room.players.filter(p=>p.id!==this.network.id).map(p=>p.character));
    const availableCount=characters.length-takenByOthers.size;
    const canSwap=Boolean(self)&&room.phase==='waiting'&&!this.characterBusy&&availableCount>1;
    $('party-prev-character').disabled=!canSwap;
    $('party-next-character').disabled=!canSwap;
    if(charInfo&&self){
      const dot=$('party-character-dot');
      dot.textContent=self.character===9?'0':String(self.character+1);
      dot.style.setProperty('--character-color',charInfo.color);
      $('party-character-name').textContent=charInfo.name;
      $('party-character-meta').textContent=`${availableCount} available · Drag stage to turn`;
    }
  }
  swapCharacter(delta){
    if(this.characterBusy||!this.current||this.current.phase!=='waiting')return;
    const self=this.self();
    if(!self)return;
    const takenByOthers=new Set(this.current.players.filter(p=>p.id!==this.network.id).map(p=>p.character));
    for(let step=1;step<characters.length;step++){
      const candidate=(self.character+step*delta+characters.length)%characters.length;
      if(!takenByOthers.has(candidate)){
        this.selfSpin=0;
        this.chooseCharacter(candidate);
        return;
      }
    }
  }
  async chooseCharacter(index){
    if(this.characterBusy||!this.current||this.current.phase!=='waiting')return;
    this.characterBusy=true;
    this.renderCharacterSwapper(this.current);
    try{await this.network.request('character',{character:index});}
    catch(error){this.message(error.message);}
    finally{this.characterBusy=false;if(this.current)this.renderCharacterSwapper(this.current);}
  }
  updateVoice({enabled,message,peers=[],soundBlocked=this.voice.soundBlocked}){
    if(!message&&this.current){
      const connected=peers.filter(peer=>peer.state==='connected').length;
      message=peers.length?`Voice: ${connected}/${peers.length} connected · ${enabled?'Mic on':'Mic off'}`:'Voice ready. Waiting for teammates.';
    }
    for(const button of document.querySelectorAll('[data-mic]')){button.textContent=button.dataset.micCompact==='true'?(enabled?'Mic on':'Mic off'):(enabled?'Mute mic · M':'Enable mic · M');button.setAttribute('aria-pressed',String(enabled));}
    $('voice-status').textContent=message||'';$('team-voice-status').textContent=message||'';$('game-voice-status').textContent=message||'';
    if($('mic-state'))$('mic-state').textContent=enabled?'Mic on':'Mic off';
    $('enable-sound').hidden=!soundBlocked;
  }
  async toggleMic(){
    if(this.micBusy)return;this.micBusy=true;
    for(const button of document.querySelectorAll('[data-mic]'))button.disabled=true;
    try{await this.voice.toggle();}
    catch(error){this.updateVoice({enabled:this.voice.enabled,message:error.name==='NotAllowedError'?'Microphone permission was denied. Allow it in browser settings, or continue muted.':error.name==='NotFoundError'?'No microphone found. Connect one and try again.':error.message});}
    finally{this.micBusy=false;for(const button of document.querySelectorAll('[data-mic]'))button.disabled=false;}
  }
  async leave(){try{await this.network.leave();}catch{}this.reset();}
  reset(){
    this.token++;this.loading=false;this.current=null;this.visible=false;this.selfSpin=0;this.drag=null;
    this.voice.leave();
    for(const slot of this.slots.values()){
      if(slot.rig){slot.anchor.remove(slot.rig.root);slot.rig.dispose();}
      this.castGroup.remove(slot.anchor);
      slot.label?.remove();
    }
    this.slots.clear();
    $('party-stage-labels')?.replaceChildren();
    document.body.classList.remove('in-party');$('party').hidden=true;$('game-team').hidden=true;this.onLeave();this.lobby.show();
  }
  render(renderer,dt){
    this.elapsed+=dt;
    const w=innerWidth,h=innerHeight;
    const portrait=w<650;
    this.camera.aspect=w/Math.max(1,h);
    this.camera.position.set(0,portrait?2.65:2.5,portrait?9.6:7.7);
    this.camera.lookAt(0,portrait?.82:1.0,0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.particles.rotation.y=Math.sin(this.elapsed*.08)*.05;
    for(const slot of this.slots.values()){
      slot.rig?.mixer.update(dt);
      const targetRot=slot.isSelf?this.selfSpin:slot.baseRot;
      slot.anchor.rotation.y=slot.isSelf&&this.drag?targetRot:THREE.MathUtils.damp(slot.anchor.rotation.y,targetRot,6,dt);
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0,0,w,h);
    renderer.render(this.scene,this.camera);
    for(const slot of this.slots.values()){
      if(!slot.label)continue;
      this.projectVec.set(slot.anchor.position.x,slot.anchor.position.y+(slot.isSelf?2.25:2.05),slot.anchor.position.z).project(this.camera);
      const x=(this.projectVec.x+1)*w/2;
      const y=(1-this.projectVec.y)*h/2;
      const inView=this.projectVec.z>=-1&&this.projectVec.z<=1&&x>-40&&x<w+40&&y>56&&y<h-90;
      slot.label.hidden=!inView;
      if(inView){slot.label.style.left=`${x}px`;slot.label.style.top=`${y}px`;}
    }
  }
}
