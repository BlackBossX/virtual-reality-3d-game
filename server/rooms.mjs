import {randomInt, randomUUID} from 'node:crypto';
import {bodyActions,emotes} from '../web/social-catalog.mjs';
import {characters} from '../web/character-catalog.mjs';

export const MAX_ROOM_PLAYERS = 8;
export const SPAWNS = [
  {x:25,y:.06,z:0}, {x:5,y:.06,z:70},
  {x:-70,y:.06,z:10}, {x:55,y:.06,z:105},
  {x:38,y:.06,z:-2}, {x:2,y:.06,z:32},
  {x:-18,y:.06,z:-25}, {x:24,y:.06,z:131},
];
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const safeName = value => String(value ?? '').replace(/[\p{C}<>]/gu,'').trim().slice(0,24) || 'Explorer';

export class RoomService {
  constructor({send, maxRooms=100, loadTimeout=90000, reconnectTimeout=300000}) {
    this.send=send; this.maxRooms=maxRooms; this.loadTimeout=loadTimeout; this.reconnectTimeout=reconnectTimeout; this.resumeSessions=new Map();
    this.rooms=new Map(); this.sessions=new Map();
  }
  connect(id=randomUUID()) {
    const session={id,room:null,resumeToken:null,expiry:null}; this.sessions.set(id,session); return session;
  }
  snapshot(room) {
    return {code:room.code,phase:room.phase,hostId:room.hostId,error:room.error,
      players:[...room.players.values()].map(p=>({...p,spawn:SPAWNS[p.slot]}))};
  }
  broadcast(room,message,except) {
    for(const id of room.players.keys())if(id!==except)this.send(id,message);
  }
  publish(room) { this.broadcast(room,{type:'room',room:this.snapshot(room)}); }
  handle(session,message) {
    const reply=data=>this.send(session.id,{type:'reply',requestId:message.requestId,...data});
    try {
      let room=this.rooms.get(session.room), player=room?.players.get(session.id);
      if(message.type==='resume') {
        if(room)throw new Error('Leave your current room first.');
        const old=this.resumeSessions.get(message.token);
        room=old&&this.rooms.get(old.room);player=room?.players.get(old.id);
        if(!room||!player)throw new Error('Your saved session expired or the server restarted. Join a new team.');
        clearTimeout(old.expiry);this.resumeSessions.delete(old.resumeToken);
        room.players.delete(old.id);if(room.hostId===old.id)room.hostId=session.id;
        this.send(old.id,{type:'replaced'});old.room=null;old.resumeToken=null;
        this.sessions.delete(old.id);
        player.id=session.id;player.connected=true;player.loaded=false;player.mic=false;
        room.players.set(session.id,player);session.room=room.code;
        session.resumeToken=randomUUID();this.resumeSessions.set(session.resumeToken,session);
        reply({ok:true,resumeToken:session.resumeToken});this.publish(room);return;
      }
      if(message.type==='create'||message.type==='join') {
        if(room)throw new Error('Leave your current room first.');
        if(!Number.isInteger(message.character)||message.character<0||message.character>=characters.length)throw new Error('Choose a valid character first.');
        if(message.type==='create') {
          if(this.rooms.size>=this.maxRooms)throw new Error('The server is full. Try again later.');
          let code;do {code=Array.from({length:6},()=>ALPHABET[randomInt(ALPHABET.length)]).join('');}while(this.rooms.has(code));
          room={code,hostId:session.id,phase:'waiting',players:new Map(),timer:null,error:null,carrom:null};
          this.rooms.set(code,room);
        }else {
          const code=String(message.code??'').trim().toUpperCase();
          room=this.rooms.get(code);
          if(!room)throw new Error('Room not found. Check the six-character code.');
          if(room.phase!=='waiting')throw new Error('This team has already started. Ask them to create a new room.');
          if(room.players.size>=MAX_ROOM_PLAYERS)throw new Error('This room is full. Eight players maximum.');
        }
        const slot=SPAWNS.findIndex((_,slot)=>![...room.players.values()].some(p=>p.slot===slot));
        player={id:session.id,name:safeName(message.name),character:message.character,slot,connected:true,ready:false,loaded:false,mic:message.mic===true,
          pose:{...SPAWNS[slot],yaw:Math.PI,animation:'Idle'}};
        room.players.set(session.id,player);session.room=room.code;room.error=null;
        // Membership changes invalidate earlier ready votes.
        for(const p of room.players.values())p.ready=false;
        session.resumeToken=randomUUID();this.resumeSessions.set(session.resumeToken,session);
        reply({ok:true,resumeToken:session.resumeToken});this.publish(room);return;
      }
      if(message.type==='leave'){this.leave(session);reply({ok:true});return;}
      if(!room||!player)throw new Error('Join a room first.');
      if(message.type==='ready') {
        if(room.phase!=='waiting')throw new Error('The team is already loading.');
        player.ready=message.ready===true;room.error=null;
        if(room.players.size>=2&&[...room.players.values()].every(p=>p.ready&&p.connected!==false)) {
          room.phase='loading';for(const p of room.players.values())p.loaded=false;
          room.timer=setTimeout(()=>this.abortLoad(room,'A player could not finish loading. Check your connection, then ready up again.'),this.loadTimeout);
          room.timer.unref?.();
        }
        this.publish(room);reply({ok:true});return;
      }
      if(message.type==='loaded') {
        if(!['loading','playing'].includes(room.phase))throw new Error('The team is not loading yet.');
        player.loaded=true;this.finishLoad(room);this.publish(room);reply({ok:true});return;
      }
      if(message.type==='load-failed') {
        if(room.phase==='loading')this.abortLoad(room,`${player.name} could not load the map. Ready up to try again.`);
        reply({ok:true});return;
      }
      if(message.type==='mic') {player.mic=message.enabled===true;this.publish(room);return;}
      if(message.type==='pose') {
        if(room.phase!=='playing')return;
        const p=message.pose;
        if(!p||!['x','y','z','yaw'].every(k=>Number.isFinite(p[k])))return;
        if(p.x < -130||p.x>100||p.y < -6||p.y>35||p.z < -115||p.z>200)return;
        player.pose={x:p.x,y:p.y,z:p.z,yaw:p.yaw%(Math.PI*2),animation:['Idle','Walk','Run','Jump','Sit','Ride','Limp',...bodyActions].includes(p.animation)?p.animation:'Idle'};
        this.broadcast(room,{type:'pose',id:session.id,pose:player.pose},session.id);return;
      }
      if(message.type==='emote') {
        if(room.phase!=='playing'||!emotes.includes(message.emote))return;
        const now=Date.now();if(now-(player.lastEmoteAt||0)<500)return;
        player.lastEmoteAt=now;this.broadcast(room,{type:'emote',id:session.id,emote:message.emote},session.id);return;
      }
      if(message.type==='slap') {
        if(room.phase!=='playing')return;
        const target=room.players.get(message.to);
        if(!target||target.id===session.id||target.connected===false)return;
        const now=Date.now();if(now-(player.lastSlapAt||0)<1500)return;
        const dx=(player.pose?.x??0)-(target.pose?.x??0),dy=(player.pose?.y??0)-(target.pose?.y??0),dz=(player.pose?.z??0)-(target.pose?.z??0);
        if(Math.hypot(dx,dz)>3.2||Math.abs(dy)>2.2)return;
        player.lastSlapAt=now;
        this.broadcast(room,{type:'slap',from:session.id,fromName:player.name,to:target.id,toName:target.name,durationMs:5000});return;
      }
      if(message.type==='carrom') {
        if(room.phase!=='playing')return;
        const event=message.event;
        if(!event||typeof event!=='object'||Array.isArray(event))return;
        const keys=Object.keys(event);
        const atCanteen=player.pose.x>=-92&&player.pose.x<=-71&&player.pose.z>=47&&player.pose.z<=68;
        const sendEvent=payload=>this.broadcast(room,{type:'carrom',id:session.id,event:payload},session.id);
        if(event.k==='open') {
          if(keys.length!==2||!keys.includes('k')||!keys.includes('m')||![2,4].includes(event.m)
            ||!atCanteen||room.carrom)return;
          room.carrom={mode:event.m,host:session.id,players:[session.id],turn:0,moving:false,lastSyncAt:0};
          sendEvent({k:'open',m:event.m,host:session.id,players:[session.id]});return;
        }
        const game=room.carrom;
        if(!game)return;
        if(event.k==='join') {
          if(keys.length!==1||!atCanteen||game.players.includes(session.id)
            ||game.players.length>=game.mode)return;
          game.players.push(session.id);
          sendEvent({k:'join',players:[...game.players],started:game.players.length===game.mode});return;
        }
        if(event.k==='shot') {
          if(keys.length!==5||!['k','x','z','a','p'].every(key=>keys.includes(key))||!atCanteen
            ||!game.players.length||game.players[game.turn]!==session.id
            ||!Array.isArray(game.players)||game.players.length!==game.mode||game.moving)return;
          const index=game.turn;
          const side=game.mode===2?index*2:index;
          const expected=side===0?[0,0.756]:side===1?[-0.756,0]:side===2?[0,-0.756]:[0.756,0];
          if(![event.x,event.z,event.a,event.p].every(Number.isFinite)
            ||Math.abs(event.x-expected[0])>0.02||Math.abs(event.z-expected[1])>0.02
            ||Math.abs(event.a)>Math.PI||event.p<0.25||event.p>0.9)return;
          game.turn=(game.turn+1)%game.mode;game.moving=true;
          sendEvent({k:'shot',x:event.x,z:event.z,a:event.a,p:event.p,turn:game.turn});return;
        }
        if(event.k==='sync') {
          if(keys.length!==4||!['k','b','s','m'].every(key=>keys.includes(key))||!atCanteen
            ||session.id!==game.host||!game.players.length||game.players.length!==game.mode
            ||!Array.isArray(event.b)||event.b.length!==10
            ||event.b.some(token=>!Array.isArray(token)||token.length!==5
              ||!token.every(Number.isFinite)||Math.abs(token[0])>1.3||Math.abs(token[1])>1.3
              ||Math.abs(token[2])>15||Math.abs(token[3])>15||![0,1].includes(token[4]))
            ||!Array.isArray(event.s)||event.s.length!==4
            ||event.s.some(score=>!Number.isSafeInteger(score)||score<0||score>9)
            ||typeof event.m!=='boolean'||JSON.stringify(event).length>1800)return;
          const now=Date.now();
          if(now-(game.lastSyncAt||0)<80)return;
          game.lastSyncAt=now;game.moving=event.m;
          sendEvent(event);return;
        }
        if(event.k==='leave') {
          if(keys.length!==1||!game.players.includes(session.id))return;
          room.carrom=null;
          this.broadcast(room,{type:'carrom',id:session.id,event:{k:'reset'}},session.id);
          return;
        }
        if(event.k==='close') {
          if(keys.length!==1||session.id!==game.host)return;
          room.carrom=null;this.broadcast(room,{type:'carrom',id:session.id,event:{k:'reset'}},session.id);return;
        }
        return;
      }
      if(message.type==='cricket') {
        if(room.phase!=='playing')return;
        const event=message.event;
        if(!event||typeof event!=='object'||Array.isArray(event))return;
        const keys=Object.keys(event);
        if(!['bowl','hit','swing','run','catch','sync'].includes(event.k))return;
        const fields={
          bowl:['k','p','v','r','s'],hit:['k','p','v','r','s'],swing:['k','r','s','h'],
          run:['k','p','v','r','s'],catch:['k','p','v','r','s'],sync:['k','p','v','r','s','a','n','w','b','c'],
        }[event.k];
        if(keys.length!==fields.length||keys.some(key=>!fields.includes(key)))return;
        if(!['b','h','f','s'].includes(event.r)||!Number.isSafeInteger(event.s)||event.s<1||event.s>2147483647)return;
        const vectorsValid=Array.isArray(event.p)&&event.p.length===3&&event.p.every(Number.isFinite)
          &&Math.abs(event.p[0])<=32&&event.p[1]>=-2&&event.p[1]<=20&&Math.abs(event.p[2])<=40
          &&Array.isArray(event.v)&&event.v.length===3&&event.v.every(value=>Number.isFinite(value)&&Math.abs(value)<=60);
        if(['bowl','hit','run','catch','sync'].includes(event.k)&&!vectorsValid)return;
        const roleForEvent={bowl:'b',hit:'h',swing:'h',run:'h',catch:'f',sync:'s'}[event.k];
        if(event.r!==roleForEvent)return;
        if(event.k==='swing'&&(!Number.isFinite(event.h)||Math.abs(event.h)>Math.PI))return;
        if(event.k==='sync'&&(!['idle','bowling','hit','resetting'].includes(event.a)
          ||![event.n,event.w,event.b].every(value=>Number.isSafeInteger(value)&&value>=0&&value<=999)
          ||!Number.isSafeInteger(event.c)||event.c<0||event.c>6))return;
        if(JSON.stringify(event).length>512)return;
        const now=Date.now();
        if(now-(player.lastCricketAt||0)<35)return;
        player.lastCricketAt=now;
        this.broadcast(room,{type:'cricket',id:session.id,event},session.id);return;
      }
      if(message.type==='signal') {
        if(message.to===session.id||!room.players.has(message.to))return;
        const signal=message.signal;
        if(!signal||typeof signal!=='object'||JSON.stringify(signal).length>14000)return;
        if(!signal.description&&!signal.candidate)return;
        this.send(message.to,{type:'signal',from:session.id,signal});return;
      }
      throw new Error('Unknown room action.');
    }catch(error){reply({ok:false,error:error.message});}
  }
  finishLoad(room) {
    if(room.phase==='loading'&&room.players.size&&[...room.players.values()].every(p=>p.loaded&&p.connected!==false)){
      clearTimeout(room.timer);room.timer=null;room.phase='playing';
    }
  }
  abortLoad(room,error) {
    if(!this.rooms.has(room.code)||room.phase!=='loading')return;
    clearTimeout(room.timer);room.timer=null;room.phase='waiting';room.error=error;
    for(const p of room.players.values()){p.loaded=false;p.ready=false;}
    this.publish(room);
  }
  leave(session) {
    clearTimeout(session.expiry);this.resumeSessions.delete(session.resumeToken);session.resumeToken=null;
    const room=this.rooms.get(session.room);session.room=null;
    if(!room)return;
    if(room.carrom) {
      room.carrom=null;
      this.broadcast(room,{type:'carrom',id:session.id,event:{k:'reset'}},session.id);
    }
    room.players.delete(session.id);
    if(!room.players.size){clearTimeout(room.timer);this.rooms.delete(room.code);return;}
    if(room.hostId===session.id)room.hostId=room.players.keys().next().value;
    if(room.phase==='loading'&&room.players.size<2)this.abortLoad(room,'A player left. Invite a teammate before starting again.');
    if(room.phase==='waiting')for(const p of room.players.values())p.ready=false;
    this.finishLoad(room);this.publish(room);
  }
  disconnect(session) {
    this.sessions.delete(session.id);
    const room=this.rooms.get(session.room),player=room?.players.get(session.id);
    if(!player)return;
    if(room.carrom) {
      room.carrom=null;
      this.broadcast(room,{type:'carrom',id:session.id,event:{k:'reset'}},session.id);
    }
    if(!this.reconnectTimeout){this.leave(session);return;}
    player.connected=false;player.mic=false;
    if(room.phase!=='playing'){player.loaded=false;player.ready=false;}
    session.expiry=setTimeout(()=>this.leave(session),this.reconnectTimeout);session.expiry.unref?.();
    this.publish(room);
  }
  close() {for(const session of this.resumeSessions.values())clearTimeout(session.expiry);this.resumeSessions.clear();for(const room of this.rooms.values())clearTimeout(room.timer);this.rooms.clear();this.sessions.clear();}
}
