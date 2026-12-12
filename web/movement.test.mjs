import {test} from 'node:test';
import assert from 'node:assert/strict';
import {movement,clampPitch} from './movement.mjs';
test('forward follows head heading and backward reverses it',()=>{const forward=movement(1,0,Math.PI/2,2,1);assert.ok(Math.abs(forward.x+2)<1e-9);const backward=movement(-1,0,Math.PI/2,2,1);assert.ok(Math.abs(backward.x-2)<1e-9);});
test('diagonal movement has the same speed as forward',()=>{const m=movement(1,1,0,2,1);assert.ok(Math.abs(Math.hypot(m.x,m.z)-2)<1e-9);});
test('pitch cannot flip the camera',()=>{assert.ok(clampPitch(100)<Math.PI/2);assert.ok(clampPitch(-100)>-Math.PI/2);});
