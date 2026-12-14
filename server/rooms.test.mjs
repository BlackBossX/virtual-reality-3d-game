import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RoomService} from './rooms.mjs';

function fixture(options={}){
  const messages=new Map();
  const service=new RoomService({reconnectTimeout:0,...options,send:(id,data)=>{if(!messages.has(id))messages.set(id,[]);messages.get(id).push(data);}});
  const connect=id=>service.connect(id);
  const act=(client,type,data={})=>{service.handle(client,{type,requestId:Math.random(),...data});return messages.get(client.id)?.at(-1);};
  return {service,connect,act,messages};
}
const profile={name:'Explorer',character:0};
test('eight-player capacity, unique slots, unique characters per player, and room-code normalization',()=>{
  const f=fixture(),players=Array.from({length:9},(_,i)=>f.connect('p'+i));
  f.act(players[0],'create',profile);const code=players[0].room;
  for(let i=1;i<8;i++)f.act(players[i],'join',{...profile,code:code.toLowerCase()});
  const members=[...f.service.rooms.get(code).players.values()];
  assert.equal(members.length,8);
  assert.equal(new Set(members.map(p=>p.slot)).size,8);
  assert.equal(new Set(members.map(p=>p.character)).size,8);
  const result=f.act(players[8],'join',{...profile,code});assert.equal(result.ok,false);assert.match(result.error,/full/);assert.equal(players[8].room,null);f.service.close();
});
test('players can select unique characters in the waiting room and taken characters are rejected',()=>{
  const f=fixture(),a=f.connect('a'),b=f.connect('b');
  f.act(a,'create',{name:'Alice',character:0});const code=a.room;
  f.act(b,'join',{name:'Bob',character:0,code});
  const room=f.service.rooms.get(code);
  assert.equal(room.players.get('a').character,0);
  assert.notEqual(room.players.get('b').character,0);
  assert.equal(f.act(b,'character',{character:0}).ok,false);
  f.act(b,'ready',{ready:true});
  assert.equal(f.act(b,'character',{character:4}).ok,true);
  assert.equal(room.players.get('b').character,4);
  assert.equal(room.players.get('b').ready,false);
  assert.equal(f.act(a,'character',{character:4}).ok,false);
  f.act(a,'ready',{ready:true});f.act(b,'ready',{ready:true});
  assert.equal(room.phase,'loading');
  assert.equal(f.act(a,'character',{character:5}).ok,false);
  f.service.close();
});
test('all ready begins loading; all loaded begins play with eight distinct spawns',()=>{
  const f=fixture(),players=Array.from({length:8},(_,i)=>f.connect('p'+i));f.act(players[0],'create',profile);const code=players[0].room;
  for(let i=1;i<8;i++)f.act(players[i],'join',{...profile,code});
  const room=f.service.rooms.get(code);
  for(let i=0;i<7;i++)f.act(players[i],'ready',{ready:true});assert.equal(room.phase,'waiting');
  f.act(players[7],'ready',{ready:true});assert.equal(room.phase,'loading');
  for(let i=0;i<7;i++)f.act(players[i],'loaded');assert.equal(room.phase,'loading');
  f.act(players[7],'loaded');assert.equal(room.phase,'playing');
  assert.equal(new Set(f.service.snapshot(room).players.map(p=>JSON.stringify(p.spawn))).size,8);f.service.close();
});
test('one player cannot start; a new join invalidates previous ready votes',()=>{
  const f=fixture(),a=f.connect('a'),b=f.connect('b');f.act(a,'create',profile);f.act(a,'ready',{ready:true});const room=f.service.rooms.get(a.room);assert.equal(room.phase,'waiting');
  f.act(b,'join',{...profile,code:a.room});assert.ok([...room.players.values()].every(p=>!p.ready));f.service.close();
});
test('invalid characters and absent codes are rejected without creating membership',()=>{
  const f=fixture(),a=f.connect('a');assert.equal(f.act(a,'create',{...profile,character:99}).ok,false);
  assert.equal(f.service.rooms.size,0);assert.equal(f.act(a,'join',{...profile,code:'ABC234'}).ok,false);f.service.close();
});
test('voice signals remain inside the room and cannot impersonate their sender',()=>{
  const f=fixture(),a=f.connect('a'),b=f.connect('b'),c=f.connect('c');f.act(a,'create',profile);f.act(b,'join',{...profile,code:a.room});f.act(c,'create',profile);
  const signal={description:{type:'offer',sdp:'test'}};const before=f.messages.get('c').length;
  f.act(a,'signal',{to:'c',from:'b',signal});assert.equal(f.messages.get('c').length,before);
  f.act(a,'signal',{to:'b',from:'c',signal});assert.equal(f.messages.get('b').at(-1).from,'a');f.service.close();
});
test('loading failure resets ready state, host migrates, and empty rooms are cleaned',()=>{
  const f=fixture(),a=f.connect('a'),b=f.connect('b');f.act(a,'create',profile);f.act(b,'join',{...profile,code:a.room});const room=f.service.rooms.get(a.room);
  f.act(a,'ready',{ready:true});f.act(b,'ready',{ready:true});f.act(a,'load-failed');assert.equal(room.phase,'waiting');assert.ok([...room.players.values()].every(p=>!p.ready&&!p.loaded));
  f.service.disconnect(a);assert.equal(room.hostId,'b');f.service.disconnect(b);assert.equal(f.service.rooms.size,0);f.service.close();
});
test('name sanitization and finite pose validation',()=>{
  const f=fixture(),a=f.connect('a'),b=f.connect('b');f.act(a,'create',{character:0,name:'<Bad>\u0000 name'});f.act(b,'join',{...profile,code:a.room});const room=f.service.rooms.get(a.room);assert.equal(room.players.get('a').name,'Bad name');
  f.act(a,'ready',{ready:true});f.act(b,'ready',{ready:true});f.act(a,'loaded');f.act(b,'loaded');
  const before=room.players.get('a').pose;f.act(a,'pose',{pose:{x:NaN,y:0,z:0,yaw:0}});assert.equal(room.players.get('a').pose,before);
  f.act(a,'pose',{pose:{x:25,y:0,z:1,yaw:0,animation:'Ride'}});assert.equal(f.messages.get('b').at(-1).pose.animation,'Ride');f.act(a,'pose',{pose:{x:25,y:0,z:1,yaw:0,animation:'Walk'}});assert.equal(f.messages.get('b').at(-1).pose.animation,'Walk');f.service.close();
});

test('disconnect while loading cancels the start and late loaded messages cannot restart it',()=>{
  const f=fixture(),a=f.connect('a'),b=f.connect('b');f.act(a,'create',profile);f.act(b,'join',{...profile,code:a.room});const room=f.service.rooms.get(a.room);
  f.act(a,'ready',{ready:true});f.act(b,'ready',{ready:true});f.act(a,'loaded');f.service.disconnect(b);
  assert.equal(room.phase,'waiting');assert.equal(room.players.get('a').ready,false);assert.equal(f.act(a,'loaded').ok,false);f.service.close();
});

test('all registered characters can join while invalid roster indices are rejected',async()=>{
  const {characters}=await import('../web/character-catalog.mjs');
  for(let index=0;index<characters.length;index++){
    const f=fixture(),a=f.connect('a');f.act(a,'create',{name:'Explorer',character:index});
    assert.equal(f.service.rooms.get(a.room)?.players.get('a').character,index);f.service.close();
  }
  const f=fixture(),a=f.connect('a');assert.equal(f.act(a,'create',{name:'Invalid',character:characters.length}).ok,false);f.service.close();
});

test('refresh resumes the same game, character, slot and pose with a private rotating token',()=>{
  const f=fixture({reconnectTimeout:300000}),a=f.connect('a'),b=f.connect('b');
  f.act(a,'create',{name:'Alice',character:2});const code=a.room;
  const token=a.resumeToken;f.act(b,'join',{...profile,code});
  const room=f.service.rooms.get(code);
  for(const p of [a,b])f.act(p,'ready',{ready:true});for(const p of [a,b])f.act(p,'loaded');
  f.act(a,'pose',{pose:{x:12,y:0,z:8,yaw:1,animation:'Walk'}});
  const slot=room.players.get('a').slot;f.service.disconnect(a);
  assert.equal(room.players.get('a').connected,false);assert.equal(room.phase,'playing');
  const c=f.connect('c');f.act(c,'resume',{token});const restored=room.players.get('c');
  assert.equal(restored.character,2);assert.equal(restored.slot,slot);assert.equal(restored.pose.x,12);
  assert.equal(room.hostId,'c');assert.equal(room.players.size,2);assert.equal(restored.connected,true);
  assert.notEqual(c.resumeToken,token);assert.ok(!JSON.stringify(f.service.snapshot(room)).includes(c.resumeToken));
  assert.equal(f.act(c,'loaded').ok,true);const intruder=f.connect('d');assert.equal(f.act(intruder,'resume',{token}).ok,false);
  f.service.close();
});
test('explicit leave invalidates recovery and reserved slots count toward capacity',()=>{
  const f=fixture({reconnectTimeout:300000}),a=f.connect('a');f.act(a,'create',profile);const code=a.room,token=a.resumeToken;
  f.service.disconnect(a);
  for(let i=0;i<7;i++)f.act(f.connect('b'+i),'join',{...profile,code});
  assert.equal(f.act(f.connect('full'),'join',{...profile,code}).ok,false);
  const restored=f.connect('restored');f.act(restored,'resume',{token});const currentToken=restored.resumeToken;
  f.act(restored,'leave');assert.equal(f.act(f.connect('nope'),'resume',{token:currentToken}).ok,false);f.service.close();
});
test('reserved game expires after the reconnect window',async()=>{
  const f=fixture({reconnectTimeout:10}),a=f.connect('a');f.act(a,'create',profile);const token=a.resumeToken;
  f.service.disconnect(a);await new Promise(resolve=>setTimeout(resolve,25));
  assert.equal(f.service.rooms.size,0);assert.equal(f.act(f.connect('late'),'resume',{token}).ok,false);f.service.close();
});
test('disconnected loading players cannot accidentally start the game',()=>{
  const f=fixture({reconnectTimeout:300000}),a=f.connect('a'),b=f.connect('b');
  f.act(a,'create',profile);f.act(b,'join',{...profile,code:a.room});const room=f.service.rooms.get(a.room);
  f.act(a,'ready',{ready:true});f.act(b,'ready',{ready:true});const token=b.resumeToken;
  f.service.disconnect(b);f.act(a,'loaded');assert.equal(room.phase,'loading');
  const c=f.connect('c');f.act(c,'resume',{token});f.act(c,'loaded');assert.equal(room.phase,'playing');f.service.close();
});

test('social actions are accepted and emotes are validated, rate limited and room scoped',()=>{
  const f=fixture(),a=f.connect('a'),b=f.connect('b'),c=f.connect('c');
  f.act(a,'create',profile);f.act(b,'join',{...profile,code:a.room});f.act(c,'create',profile);
  const room=f.service.rooms.get(a.room);let count=f.messages.get('b').length;
  f.act(a,'emote',{emote:'❤️'});assert.equal(f.messages.get('b').length,count);
  f.act(a,'ready',{ready:true});f.act(b,'ready',{ready:true});f.act(a,'loaded');f.act(b,'loaded');
  for(const animation of ['DanceGroove','DanceDisco','DanceSway','Wave','Clap','Cheer']){
    f.act(a,'pose',{pose:{x:25,y:0,z:0,yaw:0,animation}});assert.equal(f.messages.get('b').at(-1).pose.animation,animation);
  }
  f.act(a,'pose',{pose:{x:25,y:0,z:0,yaw:0,animation:'Sit'}});assert.equal(f.messages.get('b').at(-1).pose.animation,'Sit');
  const outside=f.messages.get('c').length;
  f.act(a,'emote',{id:'c',emote:'❤️'});assert.deepEqual(f.messages.get('b').at(-1),{type:'emote',id:'a',emote:'❤️'});assert.equal(f.messages.get('c').length,outside);
  count=f.messages.get('b').length;f.act(a,'emote',{emote:'🔥'});f.act(a,'emote',{emote:'untrusted'});assert.equal(f.messages.get('b').length,count);
  assert.equal(room.players.get('a').pose.animation,'Sit');f.service.close();
});

test('cricket events relay only inside the playing room and reject malformed or flooding payloads',()=>{
  const f=fixture(),[a,b,c]=['a','b','c'].map(id=>f.connect(id));
  f.act(a,'create',profile);f.act(b,'join',{...profile,code:a.room});f.act(c,'create',profile);
  const room=f.service.rooms.get(a.room);room.phase='playing';f.service.rooms.get(c.room).phase='playing';
  const count=id=>(f.messages.get(id)||[]).filter(m=>m.type==='cricket').length;
  f.service.handle(a,{type:'cricket',event:{k:'bowl',p:[0,1.6,-9.7],v:[0,1,21],r:'b',s:1}});
  assert.equal(count('b'),1);assert.equal(count('c'),0);assert.equal(count('a'),0);
  assert.equal(f.messages.get('b').at(-1).id,'a');
  f.service.handle(a,{type:'cricket',event:{k:'hit',s:1}});assert.equal(count('b'),1,'rate limited');
  room.players.get('a').lastCricketAt=0;
  f.service.handle(a,{type:'cricket',event:{k:'teleport',s:1}});
  f.service.handle(a,{type:'cricket',event:{k:'hit',p:[1,2,'x']}});
  f.service.handle(a,{type:'cricket',event:{k:'hit',t:'x'.repeat(900)}});
  assert.equal(count('b'),1,'unknown kinds and malformed payloads dropped');
  room.players.get('a').lastCricketAt=0;
  f.service.handle(a,{type:'cricket',event:{k:'swing',r:'h',s:2,h:0.25}});
  assert.equal(count('b'),2,'batting actions relay to teammates');
  room.players.get('a').lastCricketAt=0;
  f.service.handle(a,{type:'cricket',event:{k:'catch',r:'f',s:3,p:[0,1,-2],v:[0,0,0]}});
  assert.equal(count('b'),3,'fielder actions relay to teammates');
  room.players.get('a').lastCricketAt=0;
  f.service.handle(a,{type:'cricket',event:{k:'sync',r:'s',s:4,p:[0,1,2],v:[0,0,0],a:'hit',n:2,w:0,b:3,c:1}});
  assert.equal(count('b'),4,'host ball and score snapshots relay to teammates');
  room.players.get('a').lastCricketAt=0;
  f.service.handle(a,{type:'cricket',event:{k:'sync',r:'s',s:5,p:[0,1,2],v:[0,0,0],a:'hit',n:2,w:0,b:3,c:7}});
  assert.equal(count('b'),4,'invalid match snapshots are rejected');
  assert.equal(count('c'),0,'cricket events stay inside their room');
  f.service.close();
});

test('carrom games stay room-scoped, require canteen players, enforce turns and accept only host syncs',()=>{
  const f=fixture(),players=Array.from({length:5},(_,i)=>f.connect('carrom'+i));
  f.act(players[0],'create',profile);const code=players[0].room;
  for(let i=1;i<4;i++)f.act(players[i],'join',{...profile,code});
  f.act(players[4],'create',profile);
  const room=f.service.rooms.get(code),otherRoom=f.service.rooms.get(players[4].room);
  room.phase='playing';otherRoom.phase='playing';
  for(const client of players.slice(0,4))f.act(client,'pose',{pose:{x:-79,y:-1,z:56,yaw:0,animation:'Idle'}});
  const count=id=>(f.messages.get(id)||[]).filter(message=>message.type==='carrom').length;
  f.act(players[0],'carrom',{event:{k:'open',m:2}});
  assert.equal(room.carrom.mode,2);
  assert.equal(room.carrom.players.length,1);
  assert.equal(count('carrom1'),1);
  assert.equal(count('carrom4'),0);
  f.act(players[1],'carrom',{event:{k:'join'}});
  assert.deepEqual(room.carrom.players,['carrom0','carrom1']);
  assert.equal(f.messages.get('carrom0').at(-1).event.started,true);
  f.act(players[2],'carrom',{event:{k:'join'}});
  assert.equal(room.carrom.players.length,2,'a full two-player game rejects another participant');
  f.act(players[0],'carrom',{event:{k:'shot',x:0,z:0.756,a:-Math.PI/2,p:0.6}});
  assert.equal(room.carrom.turn,1);
  assert.equal(room.carrom.moving,true);
  f.act(players[1],'carrom',{event:{k:'shot',x:0,z:-0.756,a:Math.PI/2,p:0.6}});
  assert.equal(room.carrom.turn,1,'another strike is blocked until the host reports settled coins');
  const snapshot={k:'sync',b:Array.from({length:10},()=>[0,0,0,0,0]),s:[1,0,0,0],m:false};
  f.act(players[1],'carrom',{event:snapshot});
  assert.equal(count('carrom1'),2,'non-host snapshots are ignored');
  room.carrom.lastSyncAt=0;
  f.act(players[0],'carrom',{event:snapshot});
  assert.equal(room.carrom.moving,false);
  f.act(players[1],'carrom',{event:{k:'shot',x:0,z:-0.756,a:Math.PI/2,p:0.6}});
  assert.equal(room.carrom.turn,0);
  f.act(players[1],'carrom',{event:{k:'open',m:4}});
  assert.equal(room.carrom.mode,2,'an active game cannot be replaced');
  f.service.close();
});

test('carrom open and join events are rejected outside the canteen bounds',()=>{
  const f=fixture(),a=f.connect('carrom-outside'),b=f.connect('carrom-inside');
  f.act(a,'create',profile);f.act(b,'join',{...profile,code:a.room});
  const room=f.service.rooms.get(a.room);room.phase='playing';
  f.act(a,'pose',{pose:{x:0,y:0,z:0,yaw:0,animation:'Idle'}});
  f.act(a,'carrom',{event:{k:'open',m:4}});
  assert.equal(room.carrom,null);
  f.act(a,'pose',{pose:{x:-79,y:-1,z:56,yaw:0,animation:'Idle'}});
  f.act(a,'carrom',{event:{k:'open',m:4}});
  f.act(b,'pose',{pose:{x:0,y:0,z:0,yaw:0,animation:'Idle'}});
  f.act(b,'carrom',{event:{k:'join'}});
  assert.deepEqual(room.carrom.players,[a.id]);
  f.service.close();
});

test('four-player carrom rotates between validated board sides',()=>{
  const f=fixture(),players=Array.from({length:4},(_,i)=>f.connect('carrom-side'+i));
  f.act(players[0],'create',profile);const code=players[0].room;
  for(let i=1;i<4;i++)f.act(players[i],'join',{...profile,code});
  const room=f.service.rooms.get(code);room.phase='playing';
  for(const client of players)f.act(client,'pose',{pose:{x:-79,y:-1,z:56,yaw:0,animation:'Idle'}});
  f.act(players[0],'carrom',{event:{k:'open',m:4}});
  for(const client of players.slice(1))f.act(client,'carrom',{event:{k:'join'}});
  assert.equal(room.carrom.players.length,4);
  f.act(players[0],'carrom',{event:{k:'shot',x:0,z:0.756,a:-Math.PI/2,p:0.6}});
  assert.equal(room.carrom.turn,1);
  room.carrom.lastSyncAt=0;
  f.act(players[0],'carrom',{event:{k:'sync',b:Array.from({length:10},()=>[0,0,0,0,0]),s:[0,0,0,0],m:false}});
  f.act(players[1],'carrom',{event:{k:'shot',x:0,z:0,a:0,p:0.6}});
  assert.equal(room.carrom.turn,1,'a player cannot shoot from another seat');
  f.act(players[1],'carrom',{event:{k:'shot',x:-0.756,z:0,a:0,p:0.6}});
  assert.equal(room.carrom.turn,2);
  f.service.close();
});

test('a carrom participant can leave the board game without leaving the multiplayer room',()=>{
  const f=fixture(),a=f.connect('carrom-leave-a'),b=f.connect('carrom-leave-b');
  f.act(a,'create',profile);f.act(b,'join',{...profile,code:a.room});
  const room=f.service.rooms.get(a.room);room.phase='playing';
  for(const client of [a,b])f.act(client,'pose',{pose:{x:-79,y:-1,z:56,yaw:0,animation:'Idle'}});
  f.act(a,'carrom',{event:{k:'open',m:2}});
  f.act(b,'carrom',{event:{k:'join'}});
  f.act(b,'carrom',{event:{k:'leave'}});
  assert.equal(room.carrom,null);
  assert.equal(room.players.size,2);
  assert.deepEqual(f.messages.get('carrom-leave-a').at(-1).event,{k:'reset'});
  f.service.close();
});

test('retired slap messages cannot affect teammates',()=>{
  const f=fixture(),a=f.connect('a'),b=f.connect('b');
  f.act(a,'create',{name:'Alice',character:0});
  f.act(b,'join',{name:'Bob',character:1,code:a.room});
  const room=f.service.rooms.get(a.room);room.phase='playing';
  f.act(a,'pose',{pose:{x:25,y:0,z:0,yaw:0,animation:'Idle'}});
  f.act(b,'pose',{pose:{x:26,y:0,z:0,yaw:0,animation:'Idle'}});
  const before=f.messages.get('b').length;
  const pose={...room.players.get('b').pose};
  f.act(a,'slap',{to:'b'});
  assert.equal(f.messages.get('b').length,before);
  assert.deepEqual(room.players.get('b').pose,pose);
  f.service.close();
});

test('multiplayer world sync relays bikes (with wheelie), ESP32 task, night mode, and releases bikes on disconnect',()=>{
  const f=fixture(),a=f.connect('a'),b=f.connect('b');
  f.act(a,'create',{name:'Alice',character:0});
  f.act(b,'join',{name:'Bob',character:1,code:a.room});
  const room=f.service.rooms.get(a.room);room.phase='playing';

  f.act(a,'world',{event:{k:'bike-mount',bikeId:0}});
  assert.equal(room.world.bikes[0].riderId,'a');
  assert.deepEqual(f.messages.get('b').at(-1),{type:'world',id:'a',event:{k:'bike-mount',bikeId:0,riderId:'a'}});

  // Another player cannot steal an already-ridden bike
  f.act(b,'world',{event:{k:'bike-mount',bikeId:0}});
  assert.equal(room.world.bikes[0].riderId,'a');

  // Bike pose + wheelie relays to teammates
  f.act(a,'world',{event:{k:'bike-pose',bikeId:0,x:28,y:0.06,z:2,yaw:1.1,w:0.85,s:0.2}});
  assert.equal(room.world.bikes[0].wheelie,0.85);
  assert.equal(f.messages.get('b').at(-1).event.w,0.85);

  // ESP32 task syncs to room world and broadcasts
  f.act(b,'world',{event:{k:'esp32',fixed:true,blinkMs:400}});
  assert.equal(room.world.esp32.fixed,true);
  assert.equal(room.world.esp32.blinkMs,400);
  assert.equal(f.messages.get('a').at(-1).event.k,'esp32');

  // Night mode syncs to room world
  f.act(a,'world',{event:{k:'night',enabled:true}});
  assert.equal(room.world.night,true);
  assert.equal(f.messages.get('b').at(-1).event.enabled,true);

  // Disconnecting releases the rider's bike
  f.service.disconnect(a);
  assert.equal(room.world.bikes[0].riderId,null);
  assert.equal(room.world.bikes[0].wheelie,0);
  f.service.close();
});
