import test from 'node:test';
import assert from 'node:assert/strict';
import {parseDelayed,parseFive,parseBasket,supplement} from '../market-data/cn-supplements.mjs';
import {researchData} from '../market-data/cn-news.mjs';
import {validSeries} from '../prototype/cn-source-study.js';
import {minuteReaction,eventStudy,publicBrief} from '../prototype/cn-events.js';
import {shareFor,indices,identifyMove} from '../prototype/cn-market.js';
import {positionValue,triggerPosition} from '../prototype/cn-position.js';

const day='2026-12-24',prior='2026-12-23',older='2026-12-22',a=shareFor('518880');
const at=(time,date=day)=>Date.parse(date+'T'+time+'+08:00')/1000;
const now=at('15:10');
const meta={symbol:'518880.SS',exchangeName:'SHH',exchangeTimezoneName:'Asia/Shanghai',gmtoffset:28800,currency:'CNY',
 dataGranularity:'1m',instrumentType:'EQUITY',longName:'Huaan Yifu Gold Exchange Traded Fund',regularMarketTime:at('15:00')};
function delayed(times=[at('10:00'),at('10:01')],changes={},values=times.map(()=>7.125)){
 const columns=Object.fromEntries(['open','high','low','close'].map(k=>[k,values.slice()]));
 return {chart:{error:null,result:[{meta:{...meta,...changes},timestamp:times,indicators:{quote:[columns]}}]}};
}
const sina=(time,d=day,close='7.125')=>({day:d+' '+time+':00',open:close,high:close,low:close,close});
const ref={provider:'tencent',symbol:a.symbol,bars:[older,prior].map(day=>({day,close:7.125}))};
const five=[sina('15:00',older),sina('15:00',prior),sina('09:35'),sina('09:40')];

test('delayed chart requires precise identity, exchange, timezone, currency and granularity',()=>{
 const sample=parseDelayed(delayed(),a,day,now);
 assert.equal(sample.bars.length,2);
 assert(validSeries(sample,a,day,'delayed',now));
 for(const change of [{currency:'USD'},{symbol:'518880.SZ'},{exchangeName:'SHZ'},{exchangeTimezoneName:'GMT'},{gmtoffset:0},
  {instrumentType:'INDEX'},{longName:'Unverified fund'},{dataGranularity:'1d'},{regularMarketTime:now+1},
  {regularMarketTime:at('15:00',prior)}])assert.throws(()=>parseDelayed(delayed(undefined,change),a,day,now));
 const sh=indices.find(x=>x.code==='000001'),sz=shareFor('000001');
 const data=delayed(undefined,{symbol:'000001.SS',instrumentType:'INDEX',longName:'SSE Composite'});
 assert(parseDelayed(data,sh,day,now));
 assert.throws(()=>parseDelayed(data,sz,day,now));
 const equity=delayed(undefined,{symbol:'000001.SZ',exchangeName:'SHZ',longName:'Ping An Bank'},[10,10]);
 assert(parseDelayed(equity,sz,day,now));assert.throws(()=>parseDelayed(equity,sh,day,now));
});
test('last quote, future labels, lunch padding and disputed boundaries do not create candles',()=>{
 const times=['09:29','09:30','11:28','11:29','11:30','12:30','13:00','14:56','14:57','15:00'].map(x=>at(x));
 const b=parseDelayed(delayed(times),a,day,now);
 assert.deepEqual(b.bars.map(x=>x.time),['09:30','11:28','13:00','14:56'].map(x=>at(x)));
 const cutoff=at('10:01:37');
 const c=parseDelayed(delayed([at('10:00'),at('10:01'),cutoff,at('10:02')],{regularMarketTime:cutoff}),a,day,now);
 assert.deepEqual(c.bars.map(x=>x.time),[at('10:00')]);
 const mixed=parseDelayed(delayed([at('10:00',prior),at('10:00')]),a,prior,now);
 assert.equal(mixed.bars.length,1);assert.equal(mixed.bars[0].time,at('10:00',prior));
});
test('invalid OHLC and blank rows stay missing, never replaced from a different source',()=>{
 const t=Array.from({length:5},(_,i)=>at('10:00')+i*60);
 const d=delayed(t,{},[null,7.414999961853027,7.22,-1,7.1234]);
 d.chart.result[0].indicators.quote[0].low[2]=7.9;
 const s=parseDelayed(d,a,day,now);
 assert.equal(s.bars.length,1);assert.equal(s.bars[0].close,7.415);
 assert.throws(()=>parseDelayed(delayed([t[0],t[0]]),a,day,now));
 assert.throws(()=>parseDelayed(delayed(t.reverse()),a,day,now));
 const malformed=delayed();malformed.chart.result[0].indicators.quote[0].close=[];
 assert.throws(()=>parseDelayed(malformed,a,day,now));
});
test('Sina end labels require two previous closes, current source confirmation and a strict session',()=>{
 const s=parseFive(five,a,day,at('09:37'),ref);
 assert.equal(s.bars.length,1);assert.equal(s.bars[0].time,at('09:30'));
 assert.deepEqual(s.compared,[prior,older]);assert(validSeries(s,a,day,'five',now));
 assert.throws(()=>parseFive(five,a,day,at('09:34'),ref));
 assert.throws(()=>parseFive(five,a,day,now,{...ref,symbol:'0.159915'}));
 assert.throws(()=>parseFive(five,a,day,now,{...ref,bars:[ref.bars[0]]}));
 assert.throws(()=>parseFive(five,a,day,now,{...ref,bars:[ref.bars[0],{day:prior,close:7.126}]}));
 for(const t of ['09:40','09:41','11:35','12:00','15:05'])assert.throws(()=>parseFive([...five,sina(t)],a,day,now,ref));
 assert.equal(parseFive([...five,sina('15:00')],a,day,now,ref).bars.at(-1).time,at('14:55'));
});
test('user interface rejects wrong providers, missing bars, future completions and altered timing',()=>{
 const s=parseDelayed(delayed(),a,day,now);
 for(const change of [{symbol:'0.000001'},{day:prior},{provider:'eastmoney'},{source:at('10:01')},{seconds:300},
  {bars:[]},{bars:[s.bars[0],s.bars[0]]},{bars:[{...s.bars[0],high:2}]},{bars:[{...s.bars[0],time:at('11:29')}]}]){
   assert.equal(validSeries({...s,...change},a,day,'delayed',now),false);
 }
 assert.equal(validSeries(s,a,day,'five',now),false);
 const b=parseFive(five,a,day,now,ref);
 assert(!validSeries({...b,compared:[prior,prior]},a,day,'five',now));
});
test('single-source minute windows count the publication minute and fail independently at a gap',()=>{
 const start=at('10:02'),t=Array.from({length:16},(_,i)=>start-60+60*i);
 const values=t.map((_,i)=>7+i*.01);
 const series=parseDelayed(delayed(t,{},values),a,day,now);
 const item={time:start+37};
 const study=rows=>minuteReaction(item,day,rows,series.source);
 const complete=study(series.bars);
 assert.deepEqual(complete.results.map(r=>r.price),[7.01,7.05,7.15]);
 assert(complete.results.every(r=>r.volumeRatio===null&&r.excess===null));
 assert.equal(study(series.bars.slice(1)),null);
 assert.deepEqual(study(series.bars.filter((_,i)=>i!==4)).results.map(r=>r.available),[true,false,false]);
 assert.deepEqual(minuteReaction(item,day,series.bars,start+300).results.map(x=>x.available),[true,true,false]);
 assert.equal(minuteReaction({time:at('13:00')},day,[{time:at('11:28'),close:7},{time:at('13:00'),close:8}],now),null);
});
test('reference data cannot create a primary alert, P/L, event or primary news handoff',()=>{
 for(const s of [parseDelayed(delayed(),a,day,now),parseFive(five,a,day,now,ref)]){
  assert.equal(positionValue(s,{cost:1}),null);
  assert.equal(triggerPosition(s,{upper:1},at('10:05')),null);
  assert.equal(eventStudy({time:at('10:01')},s),null);
  const item={title:'公开市场信息',source:'east',time:at('10:01','2025-01-02'),url:'https://finance.eastmoney.com/a/202501021111111111.html'};
  assert(!publicBrief(item,s,(z,e)=>e).includes('Eastmoney · '));
 }
});
const doc='最新公告日期 20261224 基金名称 华安易富黄金交易型基金 基金管理公司名称 华安基金管理有限公司 基金代码 518880 '+
 '20261223 信息内容 现金差额(单位:元) ￥ -10,010.46 最小申购、赎回单位资产净值(单位:元) ￥ 725,000.16 基金份额净值(单位:元) ￥ 7.2500 '+
 '20261224 信息内容 预估现金部分(单位:元) ￥ -10,010.46 现金替代比例上限 100% 最小申购、赎回单位(单位:份) 100,000.00 申购、赎回的允许情况 Au9999 黄金9999';
test('basket disclosure separates the effective date and NAV date and checks the per-unit amount',()=>{
 const r=parseBasket(doc,now);
 assert.equal(r.nav,7.25);assert.equal(r.units,100000);assert.equal(r.estimated,-10010.46);
 assert.equal(r.navDay,prior);assert.equal(r.day,day);
 for(const [before,after] of [['518880','518881'],['20261223','20261221'],['725,000.16','755,000.16'],['100,000.00','10,000.00'],
   ['7.2500','7.2498'],['Au9999','Fake'],['10,010.46 现金替代','10,0,10.46 现金替代']])assert.throws(()=>parseBasket(doc.replace(before,after),now));
 assert.throws(()=>parseBasket(doc+doc,now));
 assert.throws(()=>parseBasket(doc,at('15:00',prior)));
});
test('strict source allowlist never accepts a custom URL or transmits independent account fields',async()=>{
 for(const query of [{mode:'five',symbol:a.symbol,day,quantity:'12'},{mode:'delayed',symbol:a.symbol,day,url:'https://example.org'},
  {mode:'pcf',symbol:'1.600519',day},{mode:'pcf',symbol:'518880',day},{mode:'five',symbol:'1.518880/abc',day},
  {mode:'delayed',symbol:a.symbol,day:older},{mode:'unrecognized',symbol:a.symbol,day}]){
  assert.equal(await researchData(new URLSearchParams(query),now),null);
 }
 const urls=[];
 const raw=async url=>{urls.push(url);return url.includes('yahoo.com')?JSON.stringify(delayed()):url.includes('sina.com')?JSON.stringify(five):doc;};
 const input={...a,note:'private',cost:6,quantity:20};
 for(const mode of ['delayed','five','pcf'])await supplement(mode,input,day,now,raw,async()=>ref);
 assert.deepEqual(urls.map(s=>new URL(s).hostname),['query1.finance.yahoo.com','money.finance.sina.com.cn','www.huaan.com.cn']);
 assert(!urls.some(s=>/private|cost|quantity/.test(s)));
});

test('an afternoon quote cannot arm either kind of alert in the closing auction',()=>{
 const now=at('14:57:01'),s={day,asset:a,last:{close:7},pct:1,verified:true,valid:true,quoteTime:now-2};
 assert.equal(triggerPosition(s,{upper:6},now),null);
 assert.equal(identifyMove(s,3,null,'live',now),null);
 assert(triggerPosition({...s,quoteTime:now},{upper:6},now));
 assert(identifyMove({...s,quoteTime:now},3,null,'live',now));
});
