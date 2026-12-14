// WebRTC mesh: at most three remote audio connections per player.
// Transceivers exist even while muted, so listeners do not need mic permission.
export class VoiceChat extends EventTarget {
  constructor(network){
    super();this.network=network;this.stream=null;this.enabled=false;this.outputMuted=false;this.peers=new Map();this.ids=[];this.iceServers=[];this.joined=false;this.generation=0;this.soundBlocked=false;
    network.addEventListener('signal',event=>this.receive(event.detail));
  }
  emit(message=''){this.dispatchEvent(new CustomEvent('change',{detail:{enabled:this.enabled,message,soundBlocked:this.soundBlocked,peers:[...this.peers].map(([id,p])=>({id,state:p.pc.connectionState}))}}));}
  async toggle(){
    const generation=this.generation;
    if(this.enabled){this.enabled=false;for(const track of this.stream?.getAudioTracks()||[])track.enabled=false;}
    else{
      if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw new Error('Microphone access needs HTTPS (or localhost) and a supported browser.');
      if(!this.stream||this.stream.getAudioTracks().every(track=>track.readyState==='ended')){
        let acquired;
        try{acquired=await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});}
        catch(error){if(generation!==this.generation)return;throw error;}
        if(generation!==this.generation){for(const track of acquired.getTracks())track.stop();return;}
        this.stream=acquired;
        for(const track of this.stream.getAudioTracks())track.onended=()=>{this.enabled=false;this.network.send('mic',{enabled:false});this.emit('Microphone disconnected. Enable it again to choose an available input.');};
      }
      this.enabled=true;for(const track of this.stream.getAudioTracks())track.enabled=true;
    }
    const track=this.stream?.getAudioTracks()[0]||null;
    for(const peer of this.peers.values())await peer.sender.replaceTrack(track);
    if(generation!==this.generation)return;
    this.network.send('mic',{enabled:this.enabled});
    await this.unlock();
    if(generation!==this.generation)return;this.emit(this.enabled?(this.joined?'Microphone on. Your team can hear you.':'Microphone ready. Audio is shared only after you join a room.'):'Microphone muted.');
  }
  sync(players){
    this.joined=true;this.ids=players.filter(p=>p.id!==this.network.id&&p.connected!==false).map(p=>p.id);this.iceServers=this.network.iceServers;
    for(const [id,peer] of this.peers)if(!this.ids.includes(id)){peer.pc.close();peer.audio.remove();this.peers.delete(id);}
    for(const id of this.ids)this.ensure(id);this.emit();
  }
  ensure(id){
    if(this.peers.has(id))return this.peers.get(id);
    const pc=new RTCPeerConnection({iceServers:this.iceServers});
    const audio=document.createElement('audio');audio.autoplay=true;audio.muted=this.outputMuted;audio.setAttribute('playsinline','');audio.dataset.peer=id;document.getElementById('remote-audio').append(audio);
    const transceiver=pc.addTransceiver('audio',{direction:'sendrecv'});
    const peer={pc,audio,sender:transceiver.sender,makingOffer:false,ignoreOffer:false,settingAnswer:false,polite:this.network.id.localeCompare(id)>0,candidates:[],restarted:false};
    this.peers.set(id,peer);
    if(this.stream?.getAudioTracks()[0])peer.sender.replaceTrack(this.stream.getAudioTracks()[0]).catch(()=>this.emit('Microphone could not connect. Toggle it to retry.'));
    pc.ontrack=event=>{audio.srcObject=event.streams[0]||new MediaStream([event.track]);audio.play().catch(()=>{if(this.peers.get(id)===peer){this.soundBlocked=true;this.emit('Tap Enable sound to hear your team.');}});};
    pc.onicecandidate=({candidate})=>{if(candidate)this.network.send('signal',{to:id,signal:{candidate:candidate.toJSON()}});};
    pc.onnegotiationneeded=async()=>{
      try{peer.makingOffer=true;await pc.setLocalDescription();this.network.send('signal',{to:id,signal:{description:pc.localDescription.toJSON()}});}
      catch{this.emit('Voice negotiation failed. Leave and rejoin the room to retry.');}finally{peer.makingOffer=false;}
    };
    pc.onconnectionstatechange=()=>{
      if(pc.connectionState==='failed'){
        if(!peer.restarted){peer.restarted=true;pc.restartIce();}
        this.emit('A voice connection failed. Different networks may require TURN on the room server.');
      }else this.emit();
    };
    return peer;
  }
  async receive({from,signal}){
    if(!this.ids.includes(from))return;
    const peer=this.ensure(from),pc=peer.pc;
    try{
      if(signal.description){
        const description=signal.description;
        const ready=!peer.makingOffer&&(pc.signalingState==='stable'||peer.settingAnswer);
        const collision=description.type==='offer'&&!ready;
        peer.ignoreOffer=!peer.polite&&collision;if(peer.ignoreOffer)return;
        peer.settingAnswer=description.type==='answer';
        try{await pc.setRemoteDescription(description);}finally{peer.settingAnswer=false;}
        for(const candidate of peer.candidates.splice(0))await pc.addIceCandidate(candidate);
        if(description.type==='offer'){await pc.setLocalDescription();this.network.send('signal',{to:from,signal:{description:pc.localDescription.toJSON()}});}
      }else if(signal.candidate&&!peer.ignoreOffer){
        if(pc.remoteDescription)await pc.addIceCandidate(signal.candidate);else peer.candidates.push(signal.candidate);
      }
    }catch{if(!peer.ignoreOffer)this.emit('Voice could not connect to a teammate. Leave and rejoin to retry.');}
  }
  setOutputMuted(muted){
    this.outputMuted=Boolean(muted);
    for(const peer of this.peers.values())peer.audio.muted=this.outputMuted;
  }
  async unlock(){
    const generation=this.generation;let blocked=false;
    for(const peer of this.peers.values())if(peer.audio.srcObject)try{await peer.audio.play();}catch{blocked=true;}
    if(generation!==this.generation)return;this.soundBlocked=blocked;
    this.emit(blocked?'Sound is blocked. Tap Enable sound to retry.':'');
  }
  leave(){
    this.generation++;this.soundBlocked=false;this.joined=false;this.ids=[];
    for(const peer of this.peers.values()){peer.pc.close();peer.audio.srcObject=null;peer.audio.remove();}this.peers.clear();
    for(const track of this.stream?.getTracks()||[]){track.onended=null;track.stop();}this.stream=null;this.enabled=false;this.emit('');
  }
}
