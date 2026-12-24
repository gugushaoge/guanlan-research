import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {mkdtemp,writeFile,symlink,rename,link,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {shareFor} from '../prototype/cn-market.js';
import {eventInput,readExample,matchRecording} from '../prototype/cn-recording.js';
import {runQuant} from '../prototype/desk-quant.js';
import {dailyReader,eventFile,normalizeRecording} from '../desktop/daily-pack.mjs';

const day='2026-12-23',asset=shareFor('1.518880');
const at=(t,date=day)=>Date.parse(date+'T'+t+'+08:00')/1000;
const now=at('15:15');
const bar=(time,close=10)=>({time,open:close,high:close,low:close,close,volume:100});
function fixture(){
  const frame={ok:true,assetId:asset.id,fetchedAt:at('15:10'),timeframe:'1d',
    source:{id:'eastmoney',symbol:asset.symbol,priceBasis:{mode:'raw',verified:true,events:[]}},
    quote:{timeMeaning:'source_update',time:at('15:03'),price:10,change:0,changePercent:0}};
  const bars=Array.from({length:240},(_,i)=>bar(at('09:30')+(i+(i<120?0:90))*60));
  bars[50]=bar(at('10:20'),10.1);bars[50].volume=200;
  return {version:1,record:{symbol:asset.symbol,daily:{...frame,bars:[bar(at('09:30','2026-12-22')),bar(at('09:30'))]},
    minutes:{...frame,timeframe:'1m',bars},article:{time:at('10:20:45'),source:'east',
      title:'公开测试标题',url:'https://finance.eastmoney.com/a/202612231234567890.html'}}};
}

test('a news marker requires the same instrument, session and ETF tick',()=>{
  const sample=readExample(fixture().record,now);
  const pair=(close,date=day)=>matchRecording(asset,[{day:date,close}],sample);
  assert.equal(pair(10).reason,null);
  assert.equal(pair(10.001).reason,'CLOSE');
  assert.equal(pair(9.999).reason,'CLOSE');
  assert.equal(pair(10.0002).reason,'CLOSE');
  assert.equal(pair(10,'2026-12-22').reason,'DAY');
  assert.equal(matchRecording(shareFor('510300'),[{day,close:10}],sample).reason,'IDENTITY');
  assert.equal(matchRecording(asset,[{day,close:10}],{...sample,item:{...sample.item,source:'sina'}}).reason,'IDENTITY');
});

test('the event file exposes only public fields after the original record passes validation',()=>{
  const f=fixture();
  for(const row of [f.record,f.record.article,f.record.minutes,f.record.daily.quote,f.record.daily.source,f.record.minutes.bars[5]])row.note='excluded';
  const safe=normalizeRecording(f,now);
  assert(!JSON.stringify(safe).includes('excluded'));
  assert.equal(readExample(safe,now).win.completed.length,240);
  for(const edit of [s=>s.symbol='1.510300',s=>s.article.symbol='1.510300',s=>s.article.source='sina',
    s=>s.article.url='https://example.com/',s=>s.minutes.source.id='other',s=>s.minutes.bars.pop(),
    s=>s.minutes.bars[200].time++,s=>s.minutes.bars[8].volume=-1,s=>s.minutes.stale=true,
    s=>s.daily.source.priceBasis.verified=false,s=>s.daily.fetchedAt=now+10,s=>s.minutes.assetId='other']){
    const f=fixture();edit(f.record);assert.throws(()=>normalizeRecording(f,now));
  }
});

test('the local interface reproduces the chart and omits article, URL and other minutes',()=>{
  const sample=readExample(fixture().record,now);
  const input=eventInput(sample);
  assert.equal(input.bars.length,20);
  assert.equal(input.bars[0].time,at('10:15'));assert.equal(input.bars.at(-1).time,at('10:34'));
  assert.deepEqual(Object.keys(input).sort(),['bars','closed','interval','publishedAt','source','symbol','version']);
  assert.deepEqual(Object.keys(input.bars[0]).sort(),['close','time','volume']);
  const study=runQuant({...input,note:'excluded'},now);
  assert.equal(study.base,10);assert.equal(study.baseTime,at('10:19'));
  assert.equal(study.publishedAt,at('10:20:45'));
  assert(!JSON.stringify(study).includes('excluded'));
  for(const [i,w] of study.windows.entries()){
    assert.equal(w.size,[1,5,15][i]);
    assert.equal(w.change,sample.event.results[i].change);
    assert.equal(w.volumeRatio,sample.event.results[i].volumeRatio);
  }
  assert.equal(study.windows[0].volumeRatio,2);
  assert(Math.abs(study.windows[0].change-1)<1e-6);
});

test('missing minutes, missing volume and the midday break are never filled',()=>{
  const input=eventInput(readExample(fixture().record,now));
  const gap=structuredClone(input);gap.bars.splice(7,1);
  const r=runQuant(gap,now);
  assert.deepEqual(r.windows.map(w=>w.available),[true,false,false]);
  assert(!Object.hasOwn(r.windows[1],'change'));
  const novol=structuredClone(input);delete novol.bars[0].volume;
  assert.equal(runQuant(novol,now).windows[0].volumeRatio,null);
  const mid={...input,publishedAt:at('11:29:30'),bars:[bar(at('11:28')),bar(at('11:29')),bar(at('13:00'))]};
  assert.deepEqual(runQuant(mid,now).windows.map(w=>w.available),[true,false,false]);
  for(const edit of [s=>s.closed=false,s=>s.publishedAt=at('12:01'),s=>s.symbol='SZ518880',
    s=>s.bars[0].volume=-100,s=>s.bars.reverse(),s=>s.bars[1].symbol='SH510300',
    s=>s.bars[1].time=s.bars[0].time,s=>s.bars[0].time=at('09:30','2026-12-22'),
    s=>s.bars.splice(4,1),s=>s.bars.splice(5,1)]){
     const changed=structuredClone(input);edit(changed);assert.throws(()=>runQuant(changed,now));
  }
  assert.throws(()=>runQuant(input,at('10:34:10')));
});

test('desktop discovery, lock checks, replacement and link rejection apply independently to recorded news',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'news-test-')),file=join(dir,eventFile);
  t.after(()=>rm(dir,{force:true,recursive:true}));
  const user={};
  let active=user,reads=0;
  const serve=dailyReader({accounts:{session(){reads++;return active;}},send:(res,status,body)=>Object.assign(res,{status,body})},dir);
  const request=async(route,params={})=>{
    const req=Readable.from([Buffer.from(JSON.stringify(params))]),res={};
    req.method='POST';await serve(req,res,route,user,'test');return res;
  };
  assert.equal((await request('models')).body.eventExample,false);
  assert.equal((await request('event-example')).status,404);
  await writeFile(file,JSON.stringify(fixture()));
  const caps=(await request('models')).body;
  assert.equal(caps.daily,false);assert.equal(caps.eventExample,true);
  const first=await request('event-example');assert.equal(first.status,200);
  assert.equal((await request('event-example',{symbol:'1.518880'})).status,400);
  reads=0;const pending=request('event-example');active=null;
  assert.equal((await pending).status,401);assert.equal(reads,2);
  assert.equal((await request('event-example')).status,401);
  active=user;
  const other=fixture();other.record.article.time=at('10:21:30');
  await writeFile(file+'.next',JSON.stringify(other));await rename(file+'.next',file);
  assert.equal((await request('event-example')).body.article.time,at('10:21:30'));
  assert.equal(first.body.article.time,at('10:20:45'));
  await rename(file,file+'.old');await symlink(file+'.old',file);
  assert.equal((await request('models')).body.eventExample,false);
  await rm(file);await link(file+'.old',file);
  assert.equal((await request('event-example')).status,404);
  await rm(file);await writeFile(file,' '.repeat(131073));
  assert.equal((await request('models')).body.eventExample,false);
});
