export class RoomClient extends EventTarget {
  constructor(){super();this.id=null;this.room=null;this.socket=null;this.pending=new Map();this.sequence=0;this.iceServers=[];this.retryTimer=null;this.retries=0;this.restoring=false;this.resumeToken=null;try{this.resumeToken=sessionStorage.getItem('campus-session');}catch{}}
  emit(type,detail){this.dispatchEvent(new CustomEvent(type,{detail}));}
  async connect(){
    if(this.socket?.readyState===WebSocket.OPEN)return;
    if(this.connecting)return this.connecting;
    this.connecting=this.open().finally(()=>this.connecting=null);return this.connecting;
  }
  async open(){
    let endpoint='';
    try{const response=await fetch('./web/runtime-config.json',{cache:'no-store'});if(response.ok)endpoint=(await response.json()).multiplayerServerUrl||'';}catch{}
    endpoint=String(endpoint).trim();
    if(!endpoint&&location.hostname.endsWith('.vercel.app')){
      throw new Error('Multiplayer is not configured on this deployment. Deploy the Node room server, set MULTIPLAYER_SERVER_URL in Vercel to its HTTPS URL, then redeploy.');
    }
    const url=new URL(endpoint||location.origin);
    if(location.protocol==='https:'&&['http:','ws:'].includes(url.protocol)){
      throw new Error('The room server must use HTTPS or WSS when the game uses HTTPS. Update MULTIPLAYER_SERVER_URL and redeploy.');
    }
    url.protocol=url.protocol==='https:'||url.protocol==='wss:'?'wss:':'ws:';url.pathname='/room-websocket';url.search='';url.hash='';
    await new Promise((resolve,reject)=>{
      const socket=new WebSocket(url);this.socket=socket;let greeted=false;
      const timeout=setTimeout(()=>{socket.close();reject(new Error('Room server did not respond. Check its URL and try again.'));},20000);
      socket.addEventListener('message',event=>{
        if(this.socket!==socket)return;
        let message;try{message=JSON.parse(event.data);}catch{return;}
        if(message.type==='hello'){greeted=true;clearTimeout(timeout);this.id=message.id;this.iceServers=message.iceServers;resolve();}
        if(message.type==='replaced'){this.saveToken(null);this.room=null;this.socket?.close();this.emit('disconnected','This session was opened in another connection.');}
        if(message.type==='reply'){if(message.ok&&message.resumeToken)this.saveToken(message.resumeToken);const pending=this.pending.get(message.requestId);if(pending){clearTimeout(pending.timeout);this.pending.delete(message.requestId);message.ok?pending.resolve(message):pending.reject(new Error(message.error));}}
        if(message.type==='room'){this.room=message.room;this.emit('room',message.room);}
        if(message.type==='pose'||message.type==='emote'||message.type==='cricket'||message.type==='carrom'||message.type==='world')this.emit(message.type,message);
        if(message.type==='signal')this.emit('signal',message);
      });
      socket.addEventListener('close',()=>{
        clearTimeout(timeout);if(this.socket!==socket)return;this.socket=null;this.id=null;const hadRoom=!!this.room;this.room=null;
        for(const pending of this.pending.values()){clearTimeout(pending.timeout);pending.reject(new Error('Disconnected from room server.'));}this.pending.clear();
        if(!greeted)reject(new Error('Cannot connect to the room server. For Vercel, configure MULTIPLAYER_SERVER_URL and redeploy.'));
        if(this.resumeToken){if(hadRoom)this.emit('reconnecting');this.scheduleResume();}else if(hadRoom)this.emit('disconnected','You left the room.');
      });
      socket.addEventListener('error',()=>{if(!greeted){clearTimeout(timeout);reject(new Error('Room server unavailable. Check your connection and server configuration.'));}});
    });
  }
  cancelRecovery(){
    this.saveToken(null);clearTimeout(this.retryTimer);this.retryTimer=null;
    const socket=this.socket;this.socket=null;this.room=null;this.id=null;
    for(const pending of this.pending.values()){clearTimeout(pending.timeout);pending.reject(new Error('Recovery cancelled.'));}this.pending.clear();socket?.close();
  }
  saveToken(token){this.resumeToken=token;try{if(token)sessionStorage.setItem('campus-session',token);else sessionStorage.removeItem('campus-session');}catch{}}
  scheduleResume(){
    if(this.retryTimer||!this.resumeToken)return;
    this.retryTimer=setTimeout(()=>{this.retryTimer=null;this.restore();},Math.min(1000*2**this.retries++,15000));
  }
  async restore(){
    if(!this.resumeToken||this.restoring)return;
    clearTimeout(this.retryTimer);this.retryTimer=null;this.restoring=true;
    this.emit('reconnecting');
    try{
      const token=this.resumeToken;await this.connect();
      if(this.resumeToken!==token)return;
      await this.request('resume',{token});this.retries=0;clearTimeout(this.retryTimer);this.retryTimer=null;
    }catch(error){
      if(/expired|restarted/.test(error.message)){this.saveToken(null);this.emit('disconnected',error.message);}
      else this.scheduleResume();
    }finally{this.restoring=false;}
  }
  send(type,data={}){if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify({type,...data}));}
  async request(type,data={}){
    await this.connect();const requestId=++this.sequence;
    return new Promise((resolve,reject)=>{const timeout=setTimeout(()=>{this.pending.delete(requestId);reject(new Error('Room action timed out. Try again.'));},12000);this.pending.set(requestId,{resolve,reject,timeout});this.send(type,{...data,requestId});});
  }
  async leave(){this.saveToken(null);clearTimeout(this.retryTimer);this.retryTimer=null;if(this.room)try{await this.request('leave');}finally{this.room=null;this.emit('left');}}
}
