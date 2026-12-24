import {cnView} from '../prototype/cn-view.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readPlans} from '../prototype/cn-plan.js';
import {indices,shareFor} from '../prototype/cn-market.js';
import {attachmentBars,readAttachment,freezeAttachment,attachmentFits,attachmentBudget} from '../prototype/cn-snapshot.js';

const day='2026-12-23',time=hm=>Date.parse(day+'T'+hm+':00+08:00')/1000;
const now=time('16:02'),b=i=>({time:time(i<120?'09:30':'13:00')+i%120*60,open:100,high:102,low:99,close:101,volume:140});
const s={asset:indices[1],day,verified:true,valid:true,closed:true,delayed:false,previous:100,quoteTime:time('16:00'),last:b(239)};
const options={tf:'1m',bars:Array.from({length:240},(_,i)=>b(i)),width:1340,ma:true,volume:true,light:false,inverted:true,pinned:{key:'high',index:82,field:'high'}};
const freeze=(values={},overrides={})=>freezeAttachment({...s,...values},{...options,...overrides},now);
const chart=freeze(),other=shareFor('000001');
const task={symbol:s.asset.symbol,done:false,text:'Check this move',chart};
const entry=task=>[['2026-12-24',{checks:[],tasks:[task]}]];
test('an optional local chart preserves the minute grid, selected point and snapshot rather than a new quote',()=>{
 assert.notEqual(task.symbol,other.symbol);
 assert.deepEqual(chart.pin,{index:82,field:'high'});
 assert.equal(chart.count,240);
 assert.equal(chart.captured,now);
 const copy=attachmentBars(chart);
 assert.deepEqual(copy,options.bars);
 copy[0].close=77;
 assert.equal(attachmentBars(chart)[0].close,101);
 const plans=readPlans(JSON.stringify(entry(task)));
 assert.deepEqual([...plans],entry(task));
 assert.equal(plans.get('2026-12-24').tasks[0].chart.day,'2026-12-23');
});
test('saved chart excludes unknown values and private text, even when declining an invalid attachment',()=>{
 const extra={...chart,account:'injected',question:task.text};
 assert.deepEqual(readAttachment(extra,task.symbol),chart);
 assert.ok(!JSON.stringify(chart).includes(task.text));
 const stored=readPlans(JSON.stringify(entry({...task,chart:{...chart,symbol:other.symbol}})));
 const {chart:bad,...rest}=task;
 assert.deepEqual([...stored],entry(rest));
});
test('rejects market, version, date, session, basis, view and instrument conflicts',()=>{
 for(const f of [null,'',0,[],{},{...chart,rows:[null]}])assert.equal(readAttachment(f,task.symbol),null);
 for(const delta of [{version:3},{version:2,tools:null},{basis:'raw'},{symbol:other.symbol},{assetId:other.id},{provider:'other'},
   {quote:now+9},{quote:Number.MAX_SAFE_INTEGER},{captured:time('10:00')},{day:'2026-12-24'},
   {tf:'1h'},{tf:'hour'},{count:44},{volume:1},{pin:{index:241,field:'open'}},{pin:{index:0,field:'other'}},
   {closed:false},{last:98},{previous:0},{rows:[...chart.rows,b(1)]}]){
   assert.equal(readAttachment({...chart,...delta},task.symbol),null);
 }
 for(const delta of [{valid:false},{verified:false},{asset:{...s.asset,id:other.id}}])assert.equal(freeze(delta),null);
 const stock=freeze({asset:other});
 assert.equal(stock.basis,'raw');assert.equal(stock.symbol,'0.000001');
});
test('no fabricated points or mismatched quote dates enter a stored chart',()=>{
 assert.equal(freeze({}, {bars:[]}),null);
 for(const row of [{time:time('11:30')},{time:b(10).time},{high:90},{low:109},{volume:-50},{close:Infinity},{close:NaN},{time:2**48}]){
   const bars=options.bars.slice();bars[12]={...bars[12],...row};assert.equal(freeze({},{bars}),null);
 }
 const bars=options.bars.filter((_,i)=>i!==13);
 assert.equal(freeze({},{bars}).rows.length,239);
 assert.equal(freeze({},{bars:bars.slice(0,-1)}),null);
});
test('only visible daily bars and MA20 warm-up survive, regardless of the replay window',()=>{
 const bars=Array.from({length:360},(_,i)=>({...b(0),time:time('09:30')-(359-i)*86400}));
 for(const [width,ma,count] of [[390,true,44],[390,false,44],[1350,true,88],[1350,false,88]]){
   const image=freeze({},{bars,width,tf:'1d',pinned:null,ma});
   assert.equal(image.count,count);
   assert.equal(image.rows.length,count+(ma?19:0));assert.deepEqual(attachmentBars(image),bars.slice(-image.rows.length));
 }
});
test('attachment budget counts the pending removal until undo is no longer possible',()=>{
 const n=Math.floor(attachmentBudget/new TextEncoder().encode(JSON.stringify(chart)).length);
 const plans=new Map([[day,{tasks:Array(n-1).fill(task)}]]);
 assert.equal(attachmentFits(plans,null,chart),true);
 assert.equal(attachmentFits(plans,{task},chart),false);
 assert.equal(attachmentFits(plans,{task},null),true);
 assert.equal(plans.get(day).tasks.length,n-1);
});


test('the task chart and AI result have separate controls in both languages',()=>{
 for(const t of [(z,e)=>z,(z,e)=>e]){
   const markup=cnView(t),ids=[...markup.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
   assert.ok(ids.includes('cn-evidence')&&ids.includes('cn-saved-dialog'));
   assert.equal(new Set(ids).size,ids.length);
 }
});
