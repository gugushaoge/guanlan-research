import test from 'node:test';
import assert from 'node:assert/strict';
import {readPlans} from '../prototype/cn-plan.js';
import {minuteLandmarks,cnTime,indices} from '../prototype/cn-market.js';

const todo={text:'Verify the close',symbol:'1.000300',done:false};
const saved={checks:['before','before','after','unknown'],tasks:[{...todo,unrelated:'ignored'}]};
test('personal plan restores valid data and counts each stage once',()=>{
 const input=JSON.stringify([['2026-12-23',saved],['2026-12-24',{checks:[],tasks:[]}]]);
 const plans=readPlans(input);
 assert.deepEqual(plans.get('2026-12-23'),{checks:['before','after'],tasks:[todo]});
 assert.deepEqual(plans.get('2026-12-24'),{checks:[],tasks:[]});
});
test('plan ignores damaged records, impossible dates, malformed ids and oversize notes',()=>{
 for(const value of ['{',null,'{}','[null,0]'])assert.equal(readPlans(value).size,0);
 const invalid=[null,{},'abc',{...todo,text:'\n'},{...todo,text:'a'.repeat(161)},{...todo,done:'true'},{...todo,symbol:'000300'}];
 const plans=readPlans(JSON.stringify([['2026-02-30',saved],['2026-03-01',{checks:[],tasks:[...invalid,todo]}],['2026-03-02',{}]]));
 assert.deepEqual([...plans],[['2026-03-01',{checks:[],tasks:[todo]}]]);
});

const day='2026-12-23',time=value=>Date.parse(day+'T'+value+':00+08:00')/1000;
const sample={asset:indices[0],valid:true,closed:true,day,last:{open:100,high:102,low:97,close:100}};
function minuteBars(){
 return Array.from({length:240},(_,i)=>({
  time:i<120?time('09:30')+i*60:time('13:00')+(i-120)*60,
  open:100,high:i===40||i===41?102:101,low:i===122?97:99,close:i===119?99:100
 }));
}
test('intraday links use first matching extrema and the last morning minute',()=>{
 const bars=minuteBars(),points=minuteLandmarks(sample,bars);
 assert.deepEqual(points,{high:40,low:122,noon:119,open:0});
 assert.equal(cnTime(bars[points.noon].time).slice(11,16),'11:29');
 assert.equal(cnTime(bars[points.low].time).slice(11,16),'13:02');
});
test('session links stay off for gaps, different days, duplicate minutes or mismatched OHLC',()=>{
 const bars=minuteBars();
 for(const b of [bars.slice(1),[bars[0],...bars.slice(0,239)],bars.map(x=>({...x,time:x.time-86400}))])
   assert.equal(minuteLandmarks(sample,b),null);
 for(const key of ['open','high','low','close'])
   assert.equal(minuteLandmarks({...sample,last:{...sample.last,[key]:104}},bars),null);
 for(const key of ['closed','valid'])assert.equal(minuteLandmarks({...sample,[key]:false},bars),null);
});
