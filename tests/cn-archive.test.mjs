import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifiedCloses,readCloses} from '../market-data/cn-archive.mjs';
import {researchData} from '../market-data/cn-news.mjs';
import {readMorning,tvSymbol,primaryFailure} from '../prototype/cn-market-lens.js';
import {indices,shareFor} from '../prototype/cn-market.js';
import {rankObservations} from '../prototype/cn-source-study.js';
test('the primary feed diagnostic distinguishes transport, cooldown, stale data and unknown causes',()=>{
 const en=(_,label)=>label;
 const wrap=code=>({code:'ALL_SOURCES_FAILED',attempts:[{source:'eastmoney',code,message:'ignore this'}]});
 assert.equal(primaryFailure(wrap('EASTMONEY_CONNECTION_CLOSED'),en),'Connection closed');
 assert.match(primaryFailure(wrap('EASTMONEY_COOLDOWN'),en),/Temporarily/);
 assert.equal(primaryFailure(Error('IDENTITY'),en),'Symbol or session unverified');
 assert.equal(primaryFailure(wrap('OTHER'),en),'No usable quote');
 assert.equal(primaryFailure({attempts:[{source:'not-primary',code:'RATE_LIMIT'}]},en),'No usable quote');
});
const d='2026-12-24',prior='2026-12-23',clock=(s,day=d)=>day+'T'+s+':00+08:00';
const sec=hm=>Date.parse(clock(hm))/1000,now=sec('10:00');
const sample={report_kind:'live',schema_version:'v2',execution_mode:'research_only',report_time:clock('08:36'),data_cutoff:clock('08:36'),
 sources:[{id:'a',type:'data_vendor',url:'https://api.tushare.pro',fetched_at:clock('08:32')},
  {id:'s',type:'data_vendor',url:'https://hq.sinajs.cn',fetched_at:clock('08:32')}],
 facts:[{metric:'price.index_close_vendor',code:'000001',value:3300.4567,method:'index_daily',unit:'index_point',as_of:clock('15:00',prior),source_ids:['a','s'],status:'observed'},
 {metric:'return.index_daily_pct',code:'000001',value:-1.15,method:'index_daily',unit:'percent',as_of:clock('15:00',prior),source_ids:['a'],status:'observed'},
 {metric:'price.close_vendor',code:'510300',value:4.01,method:'fund_daily',unit:'CNY',as_of:clock('15:00',prior),source_ids:['a'],status:'observed'}],
 position_notes:'ignore-test-note',secretExample:'not-an-actual-key'};
function pair(x=sample){
 const bytes=Buffer.from(JSON.stringify(x));
 return [bytes,{verified_at:clock('08:41'),report_id:'grok-finance/'+d+'/premarket/r1',
  files:[{name:'original.json',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}]}];
}
const run=x=>verifiedCloses(...pair(x),d,now);
test('close evidence keeps joint attribution, no private report fields or original URLs',()=>{
 const r=run(),text=JSON.stringify(r);
 assert.equal(r.points.length,2);assert.equal(r.points[0].symbol,'1.000001');assert(r.points[0].joint);
 assert.equal(r.points[0].pct,-1.15);assert.equal(r.points[1].symbol,'1.510300');assert(!r.points[1].joint);
 assert(!/ignore-test-note|not-an-actual-key|https|secretExample|source_ids/.test(text));
 const result=readMorning(r,now);assert.equal(result.length,2);assert(!result[0].a.share);assert(result[1].a.etf);
});
test('unverified bytes, timestamps, price units and conflicting close values fail closed',()=>{
 const [raw,receipt]=pair();
 for(const change of [{report_id:'other'},{verified_at:clock('10:05')},{files:[]},{files:[...receipt.files,...receipt.files]}])
   assert.throws(()=>verifiedCloses(raw,{...receipt,...change},d,now));
 assert.throws(()=>verifiedCloses(Buffer.concat([raw,Buffer.from(' ')]),receipt,d,now));
 for(const patch of [x=>x.facts[0].value=-1,x=>x.sources[0].url='https://api.tushare.pro.example.org',
  x=>x.sources[0].fetched_at=clock('10:01'),x=>x.facts[0].unit='CNY',x=>x.report_time=clock('08:44'),
  x=>x.facts.push({...x.facts[0],value:3400}),x=>x.facts[0].as_of=clock('14:59',prior),x=>x.facts[0].source_ids.push('zzz')]){
  const x=structuredClone(sample);patch(x);assert.throws(()=>run(x));
 }
});
test('the UI rechecks the date, code, duplicates, source and close values',()=>{
 for(const patch of [x=>x.points[0].symbol='0.000001',x=>x.points[0].fetched=now+5,x=>x.points.push(x.points[0]),
   x=>x.day=d,x=>x.provider='other',x=>x.points[0].close=NaN,x=>x.points[0].joint=0]){
  const x=run();patch(x);assert.throws(()=>readMorning(x,now));
 }
});
test('stock server has no private loader. The archive route never accepts custom paths or a holding',async()=>{
 assert.equal(await readCloses(now),null);
 const route='mode=archive&symbol=1.000300&day='+d;
 assert.deepEqual(await researchData(new URLSearchParams(route),now),{ok:false});
 for(const bad of [route+'&path=other',route.replace('1.000300','0.000001'),route.replace(d,prior)])
  assert.equal(await researchData(new URLSearchParams(bad),now),null);
});
test('14 independent chart links have explicit exchange, plain code and no account or referral data',()=>{
 const symbols=[...indices,...['518880','510300','159915','588000','600519','SZ000001'].map(shareFor)];
 const urls=symbols.map(tvSymbol);assert.equal(new Set(urls).size,14);
 assert(urls.every(x=>/^https:\/\/www\.tradingview\.com\/symbols\/(?:SSE|SZSE)-\d{6}\/$/.test(x)));
 assert(urls[1].endsWith('SSE-000001/'));assert(urls.at(-1).endsWith('SZSE-000001/'));
 assert.throws(()=>tvSymbol({...indices[0],code:'600519'}));
});
test('five-bar ranks require the previous bar and five complete adjacent bars. Duplicate minutes count once',()=>{
 const start=sec('10:00');
 const bars=Array.from({length:7},(_,i)=>({time:start+i*60,close:100+i}));
 const rows=[1,1,2,3].map((i,j)=>({time:start+60*i+j}));
 const result=rankObservations(rows,d,bars,start+420);
 assert.equal(result.size,3);assert(Math.abs(result.get(start+60).change-5)<1e-7);
 assert.equal(result.get(start+180),null);
 assert.equal(rankObservations(rows,d,bars.filter((_,i)=>i!==4),start+420).get(start+60),null);
 assert.equal(rankObservations(rows,d,bars,start+300).get(start+60),null);
});
