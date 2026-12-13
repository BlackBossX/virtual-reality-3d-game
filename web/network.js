export class RoomClient extends EventTarget {
  constructor(){super();this.id=null;this.room=null;this.socket=null;this.pending=new Map();this.sequence=0;this.iceServers=[];}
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
        let message;try{message=JSON.parse(event.data);}catch{return;}
        if(message.type==='hello'){greeted=true;clearTimeout(timeout);this.id=message.id;this.iceServers=message.iceServers;resolve();}
        if(message.type==='reply'){const pending=this.pending.get(message.requestId);if(pending){clearTimeout(pending.timeout);this.pending.delete(message.requestId);message.ok?pending.resolve(message):pending.reject(new Error(message.error));}}
        if(message.type==='room'){this.room=message.room;this.emit('room',message.room);}
        if(message.type==='pose')this.emit('pose',message);
        if(message.type==='signal')this.emit('signal',message);
      });
      socket.addEventListener('close',()=>{
        clearTimeout(timeout);this.socket=null;this.id=null;const hadRoom=!!this.room;this.room=null;
        for(const pending of this.pending.values()){clearTimeout(pending.timeout);pending.reject(new Error('Disconnected from room server.'));}this.pending.clear();
        if(!greeted)reject(new Error('Cannot connect to the room server. For Vercel, configure MULTIPLAYER_SERVER_URL and redeploy.'));
        if(hadRoom)this.emit('disconnected','Connection lost. Your room was left. Rejoin with its code to continue.');
      });
      socket.addEventListener('error',()=>{if(!greeted){clearTimeout(timeout);reject(new Error('Room server unavailable. Check your connection and server configuration.'));}});
    });
  }
  send(type,data={}){if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify({type,...data}));}
  async request(type,data={}){
    await this.connect();const requestId=++this.sequence;
    return new Promise((resolve,reject)=>{const timeout=setTimeout(()=>{this.pending.delete(requestId);reject(new Error('Room action timed out. Try again.'));},12000);this.pending.set(requestId,{resolve,reject,timeout});this.send(type,{...data,requestId});});
  }
  async leave(){if(this.room)try{await this.request('leave');}finally{this.room=null;this.emit('left');}}
}
