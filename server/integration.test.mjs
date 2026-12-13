import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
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
  a.send('cricket',{event:{k:'bowl',r:'b',s:1,p:[0,1.6,-9.7],v:[0,1,21]}});
  assert.equal((await b.waitFor(m=>m.type==='cricket')).event.k,'bowl');
  const c=await peer(url,origin);clients.push(c);const rejected=await c.request('join',{code:room.code,name:'Late',character:0});assert.equal(rejected.ok,false);
  await a.request('leave');const updated=await b.waitFor(m=>m.type==='room'&&m.room.players.length===1&&m.room.hostId===b.id);assert.equal(updated.room.phase,'playing');
});
test('WebSocket rejects unapproved cross-origin connections',async t=>{
  const game=createGameServer();await new Promise(resolve=>game.server.listen(0,'127.0.0.1',resolve));t.after(()=>game.close());
  const port=game.server.address().port;
  await assert.rejects(peer(`ws://127.0.0.1:${port}/room-websocket`,'https://unapproved.example'),/403/);
});

test('static MP4 responses use video MIME and support byte-range playback',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'campus-mp4-'));
  const bytes=Buffer.from('0123456789abcdef');
  await writeFile(path.join(root,'sample.mp4'),bytes);
  const game=createGameServer({root});
  await new Promise(resolve=>game.server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${game.server.address().port}`;
  t.after(async()=>{await game.close();await rm(root,{recursive:true,force:true});});

  const response=await fetch(`${origin}/sample.mp4`,{headers:{Range:'bytes=4-9'}});
  assert.equal(response.status,206);
  assert.equal(response.headers.get('content-type'),'video/mp4');
  assert.equal(response.headers.get('accept-ranges'),'bytes');
  assert.equal(response.headers.get('content-range'),`bytes 4-9/${bytes.length}`);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes.subarray(4,10));

  const suffix=await fetch(`${origin}/sample.mp4`,{headers:{Range:'bytes=-4'}});
  assert.equal(suffix.status,206);
  assert.deepEqual(Buffer.from(await suffix.arrayBuffer()),bytes.subarray(-4));
  const unsatisfiable=await fetch(`${origin}/sample.mp4`,{headers:{Range:'bytes=40-50'}});
  assert.equal(unsatisfiable.status,416);
});

test('real socket disconnect and refresh restore the same active room and reject token reuse',async t=>{
  const game=createGameServer();await new Promise(resolve=>game.server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${game.server.address().port}`,url=origin.replace('http:','ws:')+'/room-websocket';
  const clients=[];t.after(async()=>{for(const c of clients)c.socket.terminate();await game.close();});
  const a=await peer(url,origin),b=await peer(url,origin);clients.push(a,b);
  const joined=await a.request('create',{name:'Refresh test',character:3});
  const room=(await a.waitFor(m=>m.type==='room')).room;
  await b.request('join',{name:'Teammate',character:0,code:room.code});
  await a.request('ready',{ready:true});await b.request('ready',{ready:true});await a.request('loaded');await b.request('loaded');
  await a.waitFor(m=>m.type==='room'&&m.room.phase==='playing');
  a.send('pose',{pose:{x:18,y:0,z:12,yaw:1.25,animation:'Jump'}});
  await b.waitFor(m=>m.type==='pose'&&m.pose.x===18);
  a.socket.close();await b.waitFor(m=>m.type==='room'&&m.room.players.some(p=>p.id===a.id&&p.connected===false));
  const refreshed=await peer(url,origin);clients.push(refreshed);
  const resume=await refreshed.request('resume',{token:joined.resumeToken});assert.equal(resume.ok,true);
  const restored=(await refreshed.waitFor(m=>m.type==='room')).room;
  assert.equal(restored.code,room.code);assert.equal(restored.phase,'playing');
  const player=restored.players.find(p=>p.id===refreshed.id);assert.equal(player.character,3);assert.equal(player.pose.x,18);assert.equal(player.pose.yaw,1.25);
  assert.equal((await refreshed.request('loaded')).ok,true);
  assert.notEqual(resume.resumeToken,joined.resumeToken);
  const other=await peer(url,origin);clients.push(other);assert.equal((await other.request('resume',{token:joined.resumeToken})).ok,false);
});
