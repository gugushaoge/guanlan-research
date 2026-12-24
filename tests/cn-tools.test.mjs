import {plot,palette} from '../prototype/cn-plot.js';
import {replayFrame} from '../prototype/cn-replay.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {indices,shareFor,snapshot,matchingBars,minuteLandmarks} from '../prototype/cn-market.js';
import {compareMinutes,displayOptions,formatAmount,inGroup,measurement,measureText,minuteWindow,
 quoteMetrics,quotePage,rankRows,relativeAt,relativeText} from '../prototype/cn-tools.js';
import {freezeAttachment,readAttachment,attachmentBars} from '../prototype/cn-snapshot.js';
import {fetchEastmoney} from '../market-data/eastmoney.mjs';

const time=(stamp,day='2026-12-23')=>Date.parse(day+'T'+stamp+':00+08:00')/1000;
const stock=shareFor('000001'),index=indices[1],other=indices[0];
const zh=(z,e)=>z;
const finish=time('16:01'),at=time('16:05'),start=time('09:30'),noon=time('13:00');
const bar=(time,close)=>({time,open:close,high:close+.1,low:close-.1,close,volume:1});
function series(asset,tf='1m',last=102,stamp=finish){
 const bars=tf==='1d'?[bar(start-86400,100),bar(start,last)]:
   Array.from({length:240},(_,i)=>bar((i<120?start:noon)+(i%120)*60,last));
 return {asset:asset.id,source:{id:'eastmoney',symbol:asset.symbol,priceBasis:{mode:asset.share?'raw':'not_applicable',verified:true,events:[]}},
   bars,quote:{price:last,change:last-100,changePercent:last-100,time:stamp,timeMeaning:'source_update'},timeframe:tf,ok:true,fetchedAt:stamp};
}
const daily=(asset=stock,last=102,stamp=finish,now=at)=>snapshot(asset,series(asset,'1d',last,stamp),now);
const one=series(stock),two=series(index,'1m',99),left=daily(),right=daily(index,99);
const windowOf=(s,r,now=at)=>minuteWindow(s,r,now);
const compare=(a=one,b=two)=>compareMinutes(windowOf(left,a),windowOf(right,b),at);
const main=compare();
test('six digit twins keep exchange, external link, group and ranking identity',()=>{
 assert.equal(index.code,stock.code);assert.notEqual(quotePage(index),quotePage(stock));
 assert.equal(quotePage({symbol:'1.000001?x=1'}),null);
 assert.equal(inGroup(stock,3,'share'),true);assert.equal(inGroup(index,3,'share'),false);
 assert.equal(inGroup(stock,2,'watch'),true);assert.equal(inGroup(stock,2,'core'),false);
 const choices=[index,other,indices[2],stock],snaps=new Map([[other.id,daily(other,101)],[index.id,right],[stock.id,left]]);
 const order=mode=>rankRows(choices,snaps,a=>a===index?3:0,mode,left.day);
 assert.deepEqual(order('rise'),[other,index,indices[2],stock]);
 assert.deepEqual(order('fall'),choices);assert.deepEqual(order('priority'),choices);
 snaps.get(other.id).day='2026-12-22';assert.equal(order('rise')[0],index);
});
test('display defaults, averages and fields are bounded and copied',()=>{
 const d=displayOptions();
 assert.deepEqual(d.averages,[5,20]);assert.ok(d.volume&&d.ma);
 for(const averages of [[NaN,44],[1,15],[2,61],[5,4],[2,3.5],[10,10],null,'MA']){
   assert.deepEqual(displayOptions({averages,fields:['other'],layout:'no',column:'other',order:'none'}),d);
 }
 assert.deepEqual(displayOptions({averages:[8,60],fields:['swing','swing','other']}).fields,['swing']);
});
test('raw stock metrics are distinct from a volume guess or an index amount',()=>{
 const day=series(stock,'1d');
 const turnover={symbol:stock.symbol,day:left.day,value:1534567890,currency:'CNY',source:'eastmoney',fields:'f48+f57'};
 const amount=delta=>snapshot(stock,{...day,quote:{...day.quote,turnover:{...turnover,...delta}}},at).amount;
 assert.equal(amount({}),turnover.value);
 for(const delta of [{currency:'JPY'},{source:'unknown'},{symbol:index.symbol},{day:'2026-12-22'},{value:NaN},{value:-4},{fields:'f47'}])assert.equal(amount(delta),null);
 assert.equal(formatAmount(amount({}),false),'15.35亿');
 assert.equal(formatAmount(amount({}),true),'¥1.53B');
 assert.equal(quoteMetrics({...right,amount:99}).amount,null);
 assert.equal(quoteMetrics({...left,last:{close:102,open:103,high:105,low:100}}).swing,5);
 assert.equal(quoteMetrics({...left,last:{close:102,open:102,high:102,low:102}}).position,null);
 assert.deepEqual(quoteMetrics({...left,valid:false}),{});
});
test('no interpolation across missing, unfinished, mismatched or lunch bars',()=>{
 const gap={...two,bars:two.bars.filter((_,i)=>i!==118)};
 const value=compare(one,gap);
 assert.equal(value.points.length,239);
 assert.equal(relativeAt(one.bars[118],100,value),null);
 assert.match(relativeText(one.bars[118],100,value,zh),/缺柱/);
 assert.equal(relativeAt(one.bars[120],100,value).difference.toFixed(2),'3.00');
 assert.equal(relativeAt(one.bars.at(-1),100,{...value,until:time('14:59')}),null);
 assert.throws(()=>compareMinutes(windowOf(left,one),windowOf(left,one),at));
 assert.throws(()=>compare(one,{...two,source:{...two.source,symbol:stock.symbol}}));
});
test('untrusted observations do not appear as relative performance',()=>{
 for(const delta of [{stale:true},{asset:stock.id},{timeframe:'1d'},{delay:{status:'delayed'}},
   {fetchedAt:at+20},{quote:{...two.quote,time:finish-86400}},{source:{...two.source,proxy:true}},
   {source:{...two.source,priceBasis:{verified:false,mode:'not_applicable'}}},{quote:{...two.quote,price:80}}]){
   assert.throws(()=>compare(one,{...two,...delta}));
 }
 for(const delta of [{valid:false},{verified:false},{delayed:true},{day:'2026-12-22'}])assert.throws(()=>windowOf({...left,...delta},one));
 assert.throws(()=>windowOf(left,one,at+86400));
 assert.equal(windowOf(left,one,time('08:20','2026-12-24')).completed.length,240);
});
test('live window is capped by quote, fetch and bar end, with stale cutoff',()=>{
 const now=time('10:05')+20,q=now-55;
 const s=daily(stock,102,q,now),r=series(stock,'1m',102,q);
 r.bars=r.bars.slice(0,36);
 assert.equal(windowOf(s,r,now).completed.at(-1).time,time('10:03'));
 assert.equal(windowOf(s,{...r,fetchedAt:q-60},now).completed.at(-1).time,time('10:02'));
 assert.throws(()=>windowOf(s,r,now+181));
 assert.throws(()=>windowOf(s,{...r,quote:{...r.quote,time:now-181}},now));
});
test('two closes and inclusive extremes report missing slots without counting the break',()=>{
 const bars=one.bars.map(b=>({...b}));
 bars[118].high=107;bars[121].low=88;bars[121].close=101;
 const times=[bars[118].time,bars[121].time],m=measurement(bars,'1m',times);
 assert.deepEqual([m.high,m.low,m.observed,m.expected,m.delta],[107,88,4,4,-1]);
 assert.equal(m.change.toFixed(2),'-0.98');
 const missing=measurement(bars.filter((_,i)=>i!==119),'1m',times);
 assert.match(measureText(missing,'1m',zh),/3\/4.*极值/);
 assert.equal(measurement(bars.filter((_,i)=>i!==121),'1m',times),null);
 assert.equal(measurement(bars,'1m',times.reverse()),null);
 const friday=time('09:30','2026-12-18'),monday=friday+3*86400;
 assert.equal(measurement([bar(friday,95),bar(monday,100)],'1d',[friday,monday]).expected,2);
});
const settings={bars:one.bars,tf:'1m',width:740,volume:true,ma:true,light:false,inverted:false,averages:[7,41],times:[start,noon],compare:main};
const chart=freezeAttachment({...left,amount:7},settings,at);
test('V2 reopens the original evidence without carrying private data',()=>{
 assert.equal(chart.version,2);
 const copy=readAttachment({...chart,tools:{...chart.tools,extra:'private',compare:{...main,extra:'secret'}}},stock.symbol);
 assert.deepEqual(copy,chart);assert.notEqual(copy.tools.compare.points[0],main.points[0]);
 assert.deepEqual(attachmentBars(copy),settings.bars);
 assert.equal(copy.tools.amount,7);assert.deepEqual(copy.tools.times,[start,noon]);
 const {tools,...record}=chart;
 const v1={...record,version:1};assert.deepEqual(readAttachment(v1,stock.symbol),v1);
});
test('mismatched secondary evidence and invalid dates or options are rejected',()=>{
 const valid=v=>readAttachment({...chart,tools:{...chart.tools,...v}},stock.symbol);
 for(const delta of [{symbol:stock.symbol},{previous:-1},{last:92},{quote:finish-86400},{until:at+9},
    {points:[main.points[14],main.points[0]]},{points:[[time('12:10'),100]]},{points:[[start,0]]},
    {points:[...main.points.slice(0,-1),[main.points.at(-1)[0],98]]}]){
   assert.equal(valid({compare:{...main,...delta}}),null);
 }
 for(const change of [{amount:-1},{times:[start]},{times:[start-86400,noon]},{averages:[7,4]}])assert.equal(valid(change),null);
});
test('a 60 period average saves enough warmup on small and large displays',()=>{
 const bars=Array.from({length:154},(_,i)=>bar(start-(153-i)*86400,102));
 for(const width of [390,1200]){
   const image=freezeAttachment(left,{...settings,bars,width,tf:'1d',compare:null,times:[],averages:[6,60]},at);
   assert.equal(image.rows.length,image.count+59);
 }
});
test('daily turnover requires matching exchange, bar, name, close, previous and amount',async()=>{
 const q={f43:12,f44:13,f45:11,f46:11.5,f48:1893245.2,f57:'000001',f58:'A',f60:11.8,f86:finish,f107:0,f169:.2,f170:1.69};
 const get=async delta=>{
   const request=async url=>{
     const d=String(url).includes('/kline/')?{market:0,code:'000001',name:'A',klines:['2026-12-22,11.3,11.8,12,11.2,189,134567','2026-12-23,11.5,12,13,11,227,1893245.20']}:{...q,...delta};
     return new Response(JSON.stringify({rc:0,data:d}));
   };
   return (await fetchEastmoney({mapping:{symbol:stock.symbol},timeframe:'1d',limit:2,request})).quote;
 };
 assert.equal((await get({})).turnover.value,q.f48);
 assert.equal(await get({f107:1}),null);
 for(const ch of [{f58:'Other'},{f60:12},{f48:100},{f48:'-'},{f107:null},{f86:finish-86400},{f45:10.9}]){
   assert.equal((await get(ch)).turnover,undefined);
 }
});
test('closed-session replay never passes later prices, volume or index points to the renderer',()=>{
 const bars=one.bars.map(b=>({...b}));
 bars[120].high=9000;bars[120].volume=1e6;bars[120].close=8999;
 const full={...main,points:main.points.map((point,i)=>i===120?[point[0],8000]:point)};
 const before=replayFrame(bars,119,100,full),after=replayFrame(bars,120,100,full);
 assert.equal(before.rows.length,120);assert.equal(before.last.time,time('11:29'));
 assert.equal(before.compare.points.length,120);assert.equal(before.compare.until,time('11:30'));
 assert.ok(!('last' in before.compare));assert.equal(before.high,102.1);
 assert.equal(before.rows.some(x=>x.volume>1),false);
 assert.equal(after.last.time,time('13:00'));assert.equal(after.high,9000);
 assert.equal(after.compare.points.at(-1)[1],8000);
 for(const i of [-1,240,1.5,null])assert.equal(replayFrame(bars,i,100),null);
});
test('cached chart history cannot replace a minute removed by the new response',()=>{
 const response={...one,observedMinutes:one.bars.map(b=>b.time).filter(x=>x!==time('10:00'))};
 const bars=matchingBars(stock,left,response,'1m');
 assert.equal(bars.length,239);
 assert.equal(minuteLandmarks(left,bars),null);
 assert.equal(measurement(bars,'1m',[start,noon]).observed,120);
 assert.equal(matchingBars(stock,left,one,'1m').length,240);
});
test('a minute extreme, intraday close and measurement have explicit, distinct meanings',()=>{
 const b=one.bars[0];assert.match(relativeText(b,100,main,zh),/分钟收盘/);
 const stats=measurement(one.bars,'1m',[b.time,noon]);
 assert.match(measureText(stats,'1m',zh),/^分钟收盘/);
 assert.match(measureText(stats,'1d',zh),/^日收盘/);
});

test('an unchecked daily baseline leaves minute prices visible without inferred percentage labels',()=>{
 const seen=[],boxes=[];
 const context=new Proxy({
  fillText(str){seen.push(String(str));},fillRect(x,y,w,h){if(h===20)boxes.push(this.fillStyle);},
  createLinearGradient:()=>({addColorStop(){}})
 },{get:(t,k)=>k in t?t[k]:()=>{}});
 const canvas={getContext:()=>context},p=palette(false);
 const render=previous=>{
   seen.length=boxes.length=0;
   plot(canvas,{bars:one.bars,tf:'1m',p,previous,pinned:{index:20,field:'close'}},780,415);
 };
 render(null);
 assert.ok(seen.includes('昨收待核')&&seen.includes('102.00'));
 assert.ok(!seen.some(x=>/%|Infinity|NaN/.test(x)));
 assert.deepEqual(boxes,[p.label]);
 render(100);
 assert.ok(seen.includes('+2.00%'));
 assert.deepEqual(boxes,[p.up]);
 render(102);
 assert.deepEqual(boxes,[p.label]);
});
