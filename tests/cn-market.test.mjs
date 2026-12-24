import test from 'node:test';
import assert from 'node:assert/strict';
import {indices,phase,dayOf,cnTime,shareFor,mainlandAsset,tradingDay,priorSession,nextSession,slot,matchingBars,
  snapshot,checkSeries,minuteMean,thresholdFor,identifyMove,corePacket,trackMove,movingEvidence,price,percent,compactNumber} from '../prototype/cn-market.js';
import {palette,average} from '../prototype/cn-plot.js';

const asset=indices[0],day='2026-12-23';
const at=(hm,d=day)=>Date.parse(d+'T'+hm+'+08:00')/1000;
const bar=(time,c=100)=>({time,open:c,high:c+1,low:c-1,close:c,volume:100});
function fixture(a=asset,hm='15:00:00',close=99.5){
 const bars=[bar(at('09:30','2026-12-22')),bar(at('09:30'),close)];
 return {ok:true,asset:a.id,assetId:a.id,timeframe:'1d',source:{id:'eastmoney',symbol:a.symbol,proxy:false,
   priceBasis:{mode:a.share?'raw':'not_applicable',verified:true,events:[]}},bars,
   quote:{time:at(hm),timeMeaning:'source_update',price:close,change:close-100,changePercent:close-100}};
}
const snap=(hm='15:00',now='15:05')=>snapshot(asset,fixture(asset,hm),at(now));
test('calendar uses exchange-local dates, weekends and announced closures',()=>{
 assert.equal(dayOf(at('00:01')),day);
 assert.equal(cnTime(at('23:59:59')),'2026-12-23T23:59:59');
 for(const d of ['2026-01-01','2026-02-16','2026-02-23','2026-04-06','2026-05-05','2026-06-19','2026-09-25','2026-10-07','2026-05-09']){
  assert.equal(tradingDay(d),false,d);assert.equal(phase(at('10:00',d)),'holiday');
 }
 assert.equal(priorSession('2026-10-08'),'2026-09-30');
 assert.equal(priorSession('2026-02-24'),'2026-02-13');
 assert.equal(tradingDay('2026-02-30'),null);
 assert.equal(phase(at('10:00','2099-06-01')),'unverified');
});
test('opening and closing calls, lunch and boundaries do not depend on the system time zone',()=>{
 for(const [hm,stage] of Object.entries({'09:14':'before','09:15':'auction','09:25':'gap','09:30':'morning','11:29':'morning','11:30':'lunch','12:59':'lunch','13:00':'afternoon','14:56':'afternoon','14:57':'closing','15:00':'closed'}))assert.equal(phase(at(hm)),stage);
});
test('minute keys are interval starts and leave lunch empty',()=>{
 const slots=Array.from({length:1440},(_,i)=>slot(at('00:00')+60*i)).filter(v=>v!=null);
 assert.deepEqual(slots,Array.from({length:240},(_,i)=>i));
 assert.equal(slot(at('11:29')),119);assert.equal(slot(at('13:00')),120);
 for(const hm of ['09:15','11:30','12:45','15:00','09:30:01'])assert.equal(slot(at(hm)),null);
 const bars=[bar(at('09:30'),100),bar(at('09:31'),102),bar(at('09:33'),110)];
 assert.deepEqual(minuteMean(bars),[100,101,null]);
 assert.deepEqual(minuteMean(bars.slice(1)),[null,null]);
});
test('Shanghai index and Shenzhen stock with code 000001 have separate identities',()=>{
 const a=indices[1],b=shareFor('SZ000001');
 assert.equal(a.symbol,'1.000001');assert.equal(b.symbol,'0.000001');assert.notEqual(a.id,b.id);
 assert.equal(mainlandAsset(a),true);assert.equal(mainlandAsset(b),true);assert.equal(mainlandAsset({id:'spx'}),false);
 assert.equal(shareFor('SH000001'),null);assert.equal(shareFor('1.000001'),null);
 assert.equal(shareFor('SZ600519'),null);assert.equal(shareFor('SH600519').symbol,'1.600519');
 assert.equal(shareFor('300750').symbol,'0.300750');assert.equal(shareFor('688001').symbol,'1.688001');
 assert.equal(shareFor('0000010'),null);assert.equal(shareFor('javascript:0'),null);
 assert.equal(new Set(indices.map(a=>a.id)).size,8);
 assert.throws(()=>snapshot(a,fixture(b),at('16:00')));
});
test('bad identity, proxy, missing data, stale prices and malformed OHLC do not pass',()=>{
 const modify=[
   f=>f.source.symbol='0.000300',f=>f.source.id='other',f=>f.source.proxy=true,f=>f.assetId='btc',
   f=>f.asset='btc',f=>f.stale=true,f=>f.ok=false,f=>f.source.priceBasis.mode='split',f=>f.source.priceBasis.verified=false,
   f=>f.bars[1].low=103,f=>f.bars[1].high=90,f=>f.bars[1].close=NaN,f=>f.bars.reverse(),f=>f.bars.pop(),f=>f.bars=[]
 ];
 for(const fn of modify){const f=fixture();fn(f);assert.throws(()=>snapshot(asset,f,at('16:00')));}
 assert.throws(()=>checkSeries(asset,fixture(),'1m'));
 assert.throws(()=>snapshot(asset,fixture(),at('16:00','2026-12-21')));
});
test('quotation must match the source timestamp, quote, daily change and previous trading date',()=>{
 for(const fn of [
  f=>f.quote=null,f=>f.quote.price=98,f=>f.quote.changePercent=2,f=>f.quote.change=1,f=>f.quote.time=at('12:00','2026-12-22'),
  f=>f.quote.provider='other',f=>f.quote.timeMeaning='bar_open',f=>f.quote.time=at('17:35'),
  f=>f.bars[0].time=at('09:30','2026-12-21')
 ]){
  const f=fixture();fn(f);
  const s=snapshot(asset,f,at('16:05'));
  assert.equal(s.valid,false);assert.equal(corePacket(s,3,null,at('16:05')),null);
 }
});
test('share repricing or unavailable adjustment history disables moves and archive sharing',()=>{
 const a=shareFor('000001'),f=fixture(a);
 const ok=snapshot(a,f,at('15:05'));
 assert.ok(identifyMove(ok,3,null,'close',at('15:05')));
 assert.equal(corePacket(ok,3,null,at('15:05')),null);
 f.source.priceBasis.verified=false;
 assert.equal(snapshot(a,f,at('15:05')).valid,false);
 f.source.priceBasis.verified=true;f.source.priceBasis.events=[{date:day}];
 assert.equal(snapshot(a,f,at('15:05')).valid,false);
});
test('core and key thresholds differ and the absolute cutoff includes an exact hit',()=>{
 assert.deepEqual([0,1,2,3,4,undefined].map(n=>thresholdFor(n)),[null,null,1,.5,null,null]);
 assert.equal(thresholdFor(2,.2),.2);assert.equal(thresholdFor(3,31),.5);
 for(const close of [99.5,100.5]){
  const s=snapshot(asset,fixture(asset,'15:00',close),at('15:05'));
  assert.equal(identifyMove(s,3,null,'close',at('15:05')).direction,close>=100?'up':'down');
  assert.equal(identifyMove(s,2,null,'close',at('15:05')),null);
  assert.equal(identifyMove(s,3,1,'close',at('15:05')),null);
  assert.equal(corePacket(s,2,.5,at('15:05')),null);
  assert.ok(corePacket(s,3,.5,at('15:05')));
 }
});
test('live signal blocks off-hours, stale, future, previous-session and known delayed quotes',()=>{
 const s=snap('09:35','09:38');
 assert.ok(identifyMove(s,3,null,'live',at('09:38')));
 for(const hm of ['09:34','09:38:01','11:31','13:00','15:00'])assert.equal(identifyMove(s,3,null,'live',at(hm)),null);
 assert.equal(identifyMove({...s,delayed:true},3,null,'live',at('09:36')),null);
 assert.equal(identifyMove(s,3,null,'live',at('09:36','2026-12-24')),null);
 assert.equal(identifyMove(s,3,null,'close',at('15:05')),null);
 assert.equal(identifyMove(snap('12:59','13:01'),3,null,'live',at('13:01')),null);
});
test('five-minute close guard and explicit replay do not turn historical bars into a live signal',()=>{
 const s=snap();
 assert.equal(snap('15:00','15:04:59').closed,false);
 assert.equal(snap('14:59','15:05').closed,false);
 assert.equal(corePacket(s,3,null,at('15:04:59')),null);
 assert.equal(corePacket(s,3,null,at('15:05')).symbol,asset.symbol);
 assert.equal(identifyMove(s,3,null,'live',at('15:05')),null);
 assert.equal(identifyMove(s,3,null,'close',at('15:05','2027-01-04')),null);
});
test('per-direction deduplication keeps replay separate and bounds history',()=>{
 const event=identifyMove(snap(),3,null,'close',at('16:00'));
 const a=trackMove([],event);
 assert.equal(trackMove(a,{...event,threshold:.4}),a);
 assert.equal(trackMove(a,null),a);
 const b=trackMove(a,identifyMove(snap('14:58','14:59'),3,null,'live',at('14:59')));
 assert.equal(b.length,2);
 let h=b;
 for(let i=0;i<130;i++)h=trackMove(h,{...event,key:String(i)});
 assert.equal(h.length,80);assert.equal(h[0].key,'129');
});
test('a missing minute stays missing and mismatched final prices cannot silently change series',()=>{
 const s=snap(),f=fixture();f.timeframe='1m';f.bars=[bar(at('09:30')),bar(at('12:00')),bar(at('14:59'),99.5)];
 assert.equal(matchingBars(asset,s,f,'1m').length,2);
 f.bars.at(-1).close=100;
 assert.throws(()=>matchingBars(asset,s,f,'1m'));
 f.bars.pop();assert.throws(()=>matchingBars(asset,s,f,'1m'));
});
test('moving average evidence requires consecutive verified sessions',()=>{
 const s=snap();
 for(let i=0;i<18;i++)s.bars.unshift(bar(at('09:30',priorSession(dayOf(s.bars[0].time)))));
 assert.equal(movingEvidence(s).length,20);
 assert.equal(average(s.bars,19,5),99.9);assert.equal(average(s.bars,1,5),null);
 s.bars.splice(10,1);assert.equal(movingEvidence(s),null);
});
test('color inversion is independent of theme and numerical labels encode direction',()=>{
 for(const light of [true,false]){
   const normal=palette(light),reverse=palette(light,true);
   assert.equal(normal.up,reverse.down);assert.equal(normal.down,reverse.up);
   assert.notEqual(normal.line,normal.down);
 }
 assert.equal(price(1234.12),'1,234.12');assert.equal(percent(1.27),'+1.27%');assert.equal(percent(-.678),'-0.68%');
 assert.equal(compactNumber(121000000),'1.21亿');assert.equal(compactNumber(null),'—');
});

test('2027 holiday breaks and working weekends follow the mainland schedule',()=>{
 const edges=[
  ['2026-12-31','2027-01-04'],['2027-02-04','2027-02-15'],['2027-04-02','2027-04-06'],
  ['2027-04-30','2027-05-06'],['2027-06-08','2027-06-10'],['2027-09-14','2027-09-16'],
  ['2027-09-30','2027-10-08']
 ];
 for(const [before,after] of edges){
  assert.equal(nextSession(before),after);assert.equal(priorSession(after),before);
  assert.equal(tradingDay(before),true);assert.equal(tradingDay(after),true);
  for(let ms=Date.parse(before)+86400000;ms<Date.parse(after);ms+=86400000){
   const date=new Date(ms).toISOString().slice(0,10);
   assert.equal(tradingDay(date),false,date);
   assert.equal(phase(at('10:30',date)),'holiday');
  }
 }
 for(const day of ['2027-01-31','2027-02-14','2027-05-08','2027-09-26','2027-10-09'])assert.equal(tradingDay(day),false,day);
 assert.equal(nextSession('2027-12-31'),null);
 assert.equal(nextSession('2027-02-30'),null);
 assert.equal(priorSession('2028-01-03'),null);
});
test('two annual mainland calendars contain the expected number of potential sessions',()=>{
 for(const [year,expected] of [[2026,242],[2027,243]]){
   let count=0;
   for(let ms=Date.UTC(year,0,1);ms<Date.UTC(year+1,0,1);ms+=86400000){
    if(tradingDay(new Date(ms).toISOString().slice(0,10)))count++;
   }
   assert.equal(count,expected);
 }
});
