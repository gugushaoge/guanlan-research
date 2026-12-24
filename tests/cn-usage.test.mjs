import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reserve,guarded,meterText,remaining} from '../prototype/cn-usage.js';
const tag=(z,e)=>e;
const info=n=>({readings:{'gemini-4-neon':n,'claude-opus-5-5':.76},usage:true,guardLevel:.05,checkedAt:'2026-12-24T09:01:02Z'});
test('A local group meter must declare the current threshold',()=>{
 assert.equal(reserve,.05);
 assert(guarded(info(.1)));
 assert(!guarded({usage:true,guardLevel:.1}));
 assert.throws(()=>meterText({guardLevel:.1},tag));
 for(const n of [.04999,.05,0])assert.match(meterText(info(n),tag),/Gemini [^·]+ paused · Claude\/GPT 76%/);
 assert.match(meterText(info(.050001),tag),/Gemini >5% ·/);
 for(const n of [NaN,null,undefined,'0.54',-1,Infinity,1.01]){
  assert.equal(remaining({x:n},'x'),null);
  assert.match(meterText(info(n),tag),/Gemini Unknown, paused/);
 }
});
