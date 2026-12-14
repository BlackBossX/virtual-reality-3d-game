import * as THREE from 'three';
import {characters,loadCharacter,createCharacter} from './characters.js';

const $=id=>document.getElementById(id);
export class PartyUI {
  constructor({network,voice,lobby,prepare,onStart,onLeave}){
    this.network=network;this.voice=voice;this.lobby=lobby;this.prepare=prepare;this.onStart=onStart;this.onLeave=onLeave;
    this.visible=false;this.loading=false;this.token=0;this.slots=new Map();this.current=null;this.busy=false;this.micBusy=false;
    this.background=new THREE.Color('#073e47');
    $('multiplayer').onclick=()=>this.openSetup();
    $('close-team-setup').onclick=()=>this.closeSetup();
    $('create-team').onclick=()=>this.enter('create');
    $('join-team-form').onsubmit=event=>{event.preventDefault();this.enter('join');};
    $('team-ready').onclick=()=>this.network.request('ready',{ready:!this.self()?.ready}).catch(error=>this.message(error.message));
    $('leave-team').onclick=()=>this.leave();$('leave-game-team').onclick=()=>this.leave();
    $('copy-code').onclick=async()=>{
      if(!this.current)return;const link=new URL(location.href);link.search='';link.searchParams.set('room',this.current.code);
      try{await navigator.clipboard.writeText(link.href);this.message('Invite link copied. Send it to your friends.');}catch{this.message(`Share this code: ${this.current.code}`);}
    };
    for(const button of document.querySelectorAll('[data-mic]'))button.onclick=()=>this.toggleMic();
    $('enable-sound').onclick=()=>voice.unlock();
    network.addEventListener('room',event=>this.update(event.detail));
    network.addEventListener('reconnecting',()=>{if(!this.recovering){this.recovering=true;this.reset();this.openSetup();this.busy=true;$('create-team').disabled=true;$('join-team').disabled=true;}$('team-setup-status').textContent='Reconnecting to your team… Your place is reserved for five minutes.';});
    network.addEventListener('disconnected',event=>{this.recovering=false;this.busy=false;$('create-team').disabled=false;$('join-team').disabled=false;});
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
      if(event.code==='KeyM'&&!event.repeat){event.preventDefault();this.toggleMic();}
    });
    let saved='';try{saved=localStorage.getItem('campus-name')||'';}catch{}$('player-name').value=saved;
    const invited=new URL(location.href).searchParams.get('room');
    if(invited){$('team-code-input').value=invited.toUpperCase().slice(0,6);this.openSetup();}
    this.updateVoice({enabled:false,message:'Enable your mic here before joining, or join muted.'});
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
    const self=this.self();$('team-ready').disabled=room.phase!=='waiting';
    $('team-ready').textContent=self?.ready?'Not ready':'I’m ready';$('team-ready').setAttribute('aria-pressed',String(!!self?.ready));
    $('party-heading').textContent=room.phase==='loading'?'Next stop: campus.':'The whole crew, together.';
    this.message(room.error||(room.phase==='loading'?'Loading everyone’s map. Voice stays connected.':room.players.length<2?'Share your code. At least two players are needed to start.':'Talk with your team. The map opens when everyone is ready.'));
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
    for(const [id,slot] of this.slots)if(!alive.has(id)){slot.rig?.dispose();this.slots.delete(id);}
    $('team-slots').replaceChildren();
    for(let i=0;i<8;i++){
      const player=room.players.find(p=>p.slot===i),card=document.createElement('article');card.className='team-player';
      const preview=document.createElement('div');preview.className='team-preview';preview.setAttribute('aria-hidden','true');card.append(preview);
      const name=document.createElement('h2');name.textContent=player?`${player.name}${player.id===this.network.id?' (you)':''}`:'Open spot';card.append(name);
      const character=document.createElement('p');character.className='team-character';character.textContent=player?characters[player.character].name:'Invite a friend';card.append(character);
      const state=document.createElement('p');state.className='team-player-state';
      state.textContent=player?.connected===false?'Reconnecting… · Spot reserved':player?`${room.phase==='loading'?(player.loaded?'Map loaded':'Loading map…'):(player.ready?'Ready':'Not ready')} · ${player.mic?'Mic on':'Mic off'}`:'Waiting to join';
      if(player?.ready||player?.loaded)state.dataset.ready='true';card.append(state);$('team-slots').append(card);
      if(!player){preview.classList.add('empty-preview');preview.textContent='?';continue;}
      let slot=this.slots.get(player.id);
      if(!slot){
        const scene=new THREE.Scene();scene.background=new THREE.Color('#125560');
        scene.add(new THREE.HemisphereLight(0xe8ffff,0x36544b,2.8));const sun=new THREE.DirectionalLight(0xffe0b4,3);sun.position.set(-2,4,4);scene.add(sun);
        const camera=new THREE.PerspectiveCamera(35,1,.1,30);camera.position.set(0,1.4,4.7);camera.lookAt(0,.9,0);
        const podium=new THREE.Mesh(new THREE.CylinderGeometry(.85,.75,.12,8),new THREE.MeshStandardMaterial({color:'#5d9484',flatShading:true}));podium.position.y=-.1;scene.add(podium);
        slot={scene,camera,preview,rig:null};this.slots.set(player.id,slot);
        loadCharacter(player.character).then(gltf=>{if(this.slots.get(player.id)!==slot)return;slot.rig=createCharacter(gltf);slot.rig.root.rotation.y=-.2;scene.add(slot.rig.root);}).catch(()=>{preview.textContent='Preview unavailable';});
      }
      slot.preview=preview;
    }
  }
  updateVoice({enabled,message,peers=[],soundBlocked=this.voice.soundBlocked}){
    if(!message&&this.current){
      const connected=peers.filter(peer=>peer.state==='connected').length;
      message=peers.length?`Voice: ${connected}/${peers.length} connected · ${enabled?'Mic on':'Mic off'}`:'Voice ready. Waiting for teammates.';
    }
    for(const button of document.querySelectorAll('[data-mic]')){button.textContent=enabled?'Mute mic · M':'Enable mic · M';button.setAttribute('aria-pressed',String(enabled));}
    if(message){$('voice-status').textContent=message;$('team-voice-status').textContent=message;$('game-voice-status').textContent=message;}
    $('mic-state').textContent=enabled?'Mic on':'Mic off';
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
    this.token++;this.loading=false;this.current=null;this.visible=false;
    this.voice.leave();for(const slot of this.slots.values())slot.rig?.dispose();this.slots.clear();
    document.body.classList.remove('in-party');$('party').hidden=true;$('game-team').hidden=true;this.onLeave();this.lobby.show();
  }
  render(renderer,dt){
    renderer.setScissorTest(false);renderer.setViewport(0,0,innerWidth,innerHeight);renderer.setClearColor(this.background);renderer.clear();
    renderer.setScissorTest(true);
    for(const slot of this.slots.values()){
      const rect=slot.preview.getBoundingClientRect();if(rect.width<=0||rect.height<=0||rect.bottom<0||rect.top>innerHeight)continue;
      slot.rig?.mixer.update(dt);slot.camera.aspect=rect.width/rect.height;slot.camera.updateProjectionMatrix();
      renderer.setViewport(rect.left,innerHeight-rect.bottom,rect.width,rect.height);renderer.setScissor(Math.max(0,rect.left),Math.max(0,innerHeight-rect.bottom),rect.width,Math.min(rect.height,innerHeight-rect.top));
      renderer.render(slot.scene,slot.camera);
    }
    renderer.setScissorTest(false);
  }
}
