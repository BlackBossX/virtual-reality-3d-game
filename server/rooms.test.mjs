import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RoomService} from './rooms.mjs';

function fixture(){
  const messages=new Map();
  const service=new RoomService({send:(id,data)=>{if(!messages.has(id))messages.set(id,[]);messages.get(id).push(data);}});
  const connect=id=>service.connect(id);
  const act=(client,type,data={})=>{service.handle(client,{type,requestId:Math.random(),...data});return messages.get(client.id)?.at(-1);};
  return {service,connect,act,messages};
}
const profile={name:'Explorer',character:0};
test('four-player capacity, unique slots, same character allowed, and room-code normalization',()=>{
  const f=fixture(),players=Array.from({length:5},(_,i)=>f.connect('p'+i));
  f.act(players[0],'create',profile);const code=players[0].room;
  for(let i=1;i<4;i++)f.act(players[i],'join',{...profile,code:code.toLowerCase()});
  assert.equal(f.service.rooms.get(code).players.size,4);
  assert.equal(new Set([...f.service.rooms.get(code).players.values()].map(p=>p.slot)).size,4);
  const result=f.act(players[4],'join',{...profile,code});assert.equal(result.ok,false);assert.match(result.error,/full/);assert.equal(players[4].room,null);f.service.close();
});
test('all ready begins loading; all loaded begins play with four distinct spawns',()=>{
  const f=fixture(),players=Array.from({length:4},(_,i)=>f.connect('p'+i));f.act(players[0],'create',profile);const code=players[0].room;
  for(let i=1;i<4;i++)f.act(players[i],'join',{...profile,code});
  const room=f.service.rooms.get(code);
  for(let i=0;i<3;i++)f.act(players[i],'ready',{ready:true});assert.equal(room.phase,'waiting');
  f.act(players[3],'ready',{ready:true});assert.equal(room.phase,'loading');
  for(let i=0;i<3;i++)f.act(players[i],'loaded');assert.equal(room.phase,'loading');
  f.act(players[3],'loaded');assert.equal(room.phase,'playing');
  assert.equal(new Set(f.service.snapshot(room).players.map(p=>JSON.stringify(p.spawn))).size,4);f.service.close();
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
  f.act(a,'pose',{pose:{x:25,y:0,z:1,yaw:0,animation:'Walk'}});assert.equal(f.messages.get('b').at(-1).pose.animation,'Walk');f.service.close();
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
