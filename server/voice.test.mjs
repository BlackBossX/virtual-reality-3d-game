import {test} from 'node:test';
import assert from 'node:assert/strict';
import {VoiceChat} from '../web/voice.js';

function browserGlobals(t,getUserMedia){
  const names=['window','navigator','CustomEvent'];const previous=new Map(names.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
  Object.defineProperty(globalThis,'window',{value:{isSecureContext:true},configurable:true});
  Object.defineProperty(globalThis,'navigator',{value:{mediaDevices:{getUserMedia}},configurable:true});
  if(!globalThis.CustomEvent)Object.defineProperty(globalThis,'CustomEvent',{value:class extends Event{constructor(type,options){super(type);this.detail=options.detail;}},configurable:true});
  t.after(()=>{for(const name of names){const descriptor=previous.get(name);if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}});
}
function network(){const bus=new EventTarget();bus.send=()=>{};return bus;}
test('late microphone permission cannot reacquire capture after leaving',async t=>{
  let resolveCapture;browserGlobals(t,()=>new Promise(resolve=>resolveCapture=resolve));
  const voice=new VoiceChat(network());const pending=voice.toggle();voice.leave();let stopped=false;
  const track={enabled:true,readyState:'live',stop(){stopped=true;this.readyState='ended';}};
  resolveCapture({getTracks:()=>[track],getAudioTracks:()=>[track]});await pending;
  assert.equal(stopped,true);assert.equal(voice.enabled,false);assert.equal(voice.stream,null);
});
test('autoplay recovery remains blocked until a successful explicit retry',async t=>{
  browserGlobals(t,async()=>{});const voice=new VoiceChat(network());let rejectPlayback=true;
  voice.peers.set('friend',{pc:{connectionState:'connected'},audio:{srcObject:{},play:async()=>{if(rejectPlayback)throw new Error('autoplay blocked');}}});
  await voice.unlock();assert.equal(voice.soundBlocked,true);
  let detail;voice.addEventListener('change',event=>detail=event.detail);voice.emit();assert.equal(detail.soundBlocked,true);
  rejectPlayback=false;await voice.unlock();assert.equal(voice.soundBlocked,false);
});
