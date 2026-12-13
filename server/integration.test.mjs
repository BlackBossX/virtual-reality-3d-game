import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {WebSocket} from 'ws';
import {createGameServer} from './index.mjs';

async function peer(url,origin){
  const socket=new WebSocket(url,{origin}),messages=[],waiters=[];let sequence=0;
  function waitFor(predicate){
    const found=messages.find(predicate);if(found)return Promise.resolve(found);
    return new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('Timed out waiting for server message')),4000);waiters.push({predicate,resolve:value=>{clearTimeout(timeout);resolve(value);}});});
  }
  socket.on('message',data=>{const message=JSON.parse(data);messages.push(message);for(let i=waiters.length-1;i>=0;i--)if(waiters[i].predicate(message)){waiters[i].resolve(message);waiters.splice(i,1);}});
  await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});const hello=await waitFor(m=>m.type==='hello');
  return {socket,id:hello.id,messages,waitFor,send(type,data={}){socket.send(JSON.stringify({type,...data}));},async request(type,data={}){const requestId=++sequence;socket.send(JSON.stringify({type,requestId,...data}));return waitFor(m=>m.type==='reply'&&m.requestId===requestId);}};
}
test('real HTTP/WebSocket room lifecycle and synchronized start',async t=>{
  const game=createGameServer({root:process.cwd()+'/dist'});await new Promise(resolve=>game.server.listen(0,'127.0.0.1',resolve));
  const port=game.server.address().port,origin=`http://127.0.0.1:${port}`,url=`ws://127.0.0.1:${port}/room-websocket`;
  const clients=[];t.after(async()=>{for(const client of clients)client.socket.terminate();await game.close();});
  assert.equal((await fetch(origin+'/health')).status,200);assert.equal((await fetch(origin+'/.git/config')).status,404);
  const a=await peer(url,origin),b=await peer(url,origin);clients.push(a,b);
  assert.equal((await a.request('create',{name:'Alice',character:1})).ok,true);
  const room=(await a.waitFor(m=>m.type==='room')).room;
  assert.equal((await b.request('join',{code:room.code,name:'Bob',character:2})).ok,true);
  await a.waitFor(m=>m.type==='room'&&m.room.players.length===2);
  a.send('signal',{to:b.id,signal:{description:{type:'offer',sdp:'voice-signal'}}});assert.equal((await b.waitFor(m=>m.type==='signal')).from,a.id);
  await a.request('ready',{ready:true});await b.request('ready',{ready:true});await a.waitFor(m=>m.type==='room'&&m.room.phase==='loading');
  await a.request('loaded');assert.ok(!a.messages.some(m=>m.type==='room'&&m.room.phase==='playing'));
  await b.request('loaded');await a.waitFor(m=>m.type==='room'&&m.room.phase==='playing');await b.waitFor(m=>m.type==='room'&&m.room.phase==='playing');
  a.send('pose',{pose:{x:26,y:.06,z:0,yaw:1,animation:'Walk'}});assert.equal((await b.waitFor(m=>m.type==='pose')).pose.x,26);
  const c=await peer(url,origin);clients.push(c);const rejected=await c.request('join',{code:room.code,name:'Late',character:0});assert.equal(rejected.ok,false);
  await a.request('leave');const updated=await b.waitFor(m=>m.type==='room'&&m.room.players.length===1&&m.room.hostId===b.id);assert.equal(updated.room.phase,'playing');
});
test('WebSocket rejects unapproved cross-origin connections',async t=>{
  const game=createGameServer();await new Promise(resolve=>game.server.listen(0,'127.0.0.1',resolve));t.after(()=>game.close());
  const port=game.server.address().port;
  await assert.rejects(peer(`ws://127.0.0.1:${port}/room-websocket`,'https://unapproved.example'),/403/);
});
test('GLB files skip browser caching in dev mode and cache in production',async t=>{
  const root=path.resolve('kelaniya_3d_map/mobile_campus'),glbPath='/kelaniya_science_mobile.glb';
  const devGame=createGameServer({root,dev:true});await new Promise(resolve=>devGame.server.listen(0,'127.0.0.1',resolve));t.after(()=>devGame.close());
  const prodGame=createGameServer({root});await new Promise(resolve=>prodGame.server.listen(0,'127.0.0.1',resolve));t.after(()=>prodGame.close());
  const devRes=await fetch(`http://127.0.0.1:${devGame.server.address().port}${glbPath}`,{method:'HEAD'});
  const prodRes=await fetch(`http://127.0.0.1:${prodGame.server.address().port}${glbPath}`,{method:'HEAD'});
  assert.equal(devRes.status,200);assert.equal(devRes.headers.get('cache-control'),'no-cache');
  assert.equal(prodRes.status,200);assert.equal(prodRes.headers.get('cache-control'),'public, max-age=3600');
});
