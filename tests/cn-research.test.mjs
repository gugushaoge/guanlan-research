import test from 'node:test';
import assert from 'node:assert/strict';
import {shareFor,shareQuery,indices,snapshot,price,slot,dayOf,tradingDay,matchingBars,funds,corePacket} from '../prototype/cn-market.js';
import {screenEvents,cleanEvent,anchorEvent,prepareEvents,eventStudy,publicBrief,factorStudy} from '../prototype/cn-events.js';
import {coordinate} from '../prototype/cn-crosshair.js';
import {readExample} from '../prototype/cn-example.js';
import {parseReference,parseLine} from '../market-data/cn-reference.mjs';
import {parseGoldNav,parseWire,researchData} from '../market-data/cn-news.mjs';
import {privateBook,triggerPosition,positionValue,holding} from '../prototype/cn-position.js';

const day='2026-12-23',at=(h,date=day)=>Date.parse(date+'T'+h+'+08:00')/1000;
const a=shareFor('518880');
const b=(time,v=10,volume=100)=>({time,open:v,close:v,low:v,high:v,volume});
const bars=Array.from({length:240},(_,i)=>b(at('09:30')+60*(i+(i>=120?90:0)),(10000+i)/1000,i===50?200:100));
const s={day,valid:true,closed:false,verified:true,quoteTime:at('10:59:20'),asset:a,previous:10,last:b(at('09:30'),10.1)};
const win={s,completed:bars,end:at('15:00')};
const article={time:at('10:20:45'),source:'east',title:'黄金市场快讯',url:'https://finance.eastmoney.com/a/202612231234567890.html'};
const t=z=>z;
const source={id:'eastmoney',symbol:a.symbol,priceBasis:{mode:'raw',verified:true,events:[]}};
const reply={ok:true,timeframe:'1d',source,bars:[b(at('09:30','2026-12-22'),7.380),b(at('09:30'),7.375)],
 quote:{timeMeaning:'source_update',time:at('15:03'),price:7.375,change:-.005,changePercent:-.07}};
test('fund identities require the listed exchange, exact prices and raw checked data',()=>{
 assert.deepEqual(funds.map(f=>shareFor(f.symbol).symbol),['1.518880','1.510300','0.159915','1.588000']);
 assert(!shareFor('0.518880'));assert(!shareFor('1.159915'));assert(!shareFor('SZ510300'));assert(!shareFor('518881'));
 assert.equal(price(7.375,a),'7.375');assert.equal(price(7.37,a),'7.370');assert.equal(price(7.37,indices[1]),'7.37');
 const q=snapshot(a,reply,at('15:07'));assert(q.valid);assert(!corePacket(q,3,.1,at('15:08')));
 for(const change of [{price:7.376},{change:-.004}]){
  assert(!snapshot(a,{...reply,quote:{...reply.quote,...change}},at('15:07')).valid);
 }
 assert.throws(()=>matchingBars(a,q,{...reply,timeframe:'1m',bars:[b(at('14:59'),7.374)]},'1m'));
});
test('crosshair selects arbitrary levels and keeps the lunch break outside the time axis',()=>{
 const g={count:240,l:10,unit:3,min:7.3,max:7.4,top:10,bottom:110,start:0},state={asset:a,s,tf:'1m',bars};
 const one=coordinate(state,g,369,25),two=coordinate(state,g,369,90);
 assert.equal(one.time,two.time);assert.equal(one.time,at('11:29'));assert.equal(one.value,7.385);
 assert.equal(two.value,7.32);assert.equal(coordinate(state,g,370,32).time,at('13:00'));
 assert.equal(coordinate(state,g,1000,200).time,at('14:59'));
 assert.equal(coordinate({...state,tf:'1d'},{...g,start:1,count:1},19,32).time,bars[1].time);
});
test('positions validate cost, quantity and tick size independently for each instrument',()=>{
 const row=holding(a,{cost:'9.753647',quantity:'316',upper:'10.101',lower:'9.952',note:'  my note  '});
 assert.equal(row.note,'my note');assert(Math.abs(positionValue(s,row).total-(10.1-9.753647)*316)<1e-8);
 assert.equal(positionValue({...s,valid:false},row),null);
 for(const ui of [{cost:0},{quantity:3},{upper:'10.1234'},{lower:10,upper:10},{cost:2,quantity:4.1},{cost:'1e5'},{cost:NaN},{cost:Infinity},{note:'z'.repeat(321)}]){
  assert.throws(()=>holding(a,ui));
 }
 assert.throws(()=>holding(indices[0],{cost:1}));
 assert.throws(()=>holding(shareFor('600519'),{lower:'2.452'}));
 assert.equal(positionValue(s,holding(a,{cost:9})).total,null);
});
test('price alert stays in this account and requires a current verified execution window',()=>{
 const now=at('11:00'),row=holding(a,{upper:10.1,lower:9.2});
 const hit=triggerPosition(s,row,now);assert.equal(hit.side,'upper');
 assert.equal(triggerPosition(s,hit.record,now),null);
 assert.equal(triggerPosition({...s,last:{close:9}},hit.record,now).side,'lower');
 for(const change of [{valid:false},{verified:false},{closed:true},{delayed:true},{quoteTime:now-181},{quoteTime:now+1},{day:'2026-12-22'}]){
  assert.equal(triggerPosition({...s,...change},row,now),null);
 }
 for(const moment of ['09:21','11:31','12:59','15:01']){
  assert.equal(triggerPosition({...s,quoteTime:at(moment)},row,at(moment)),null);
 }
 const next={...s,day:'2026-12-24',quoteTime:now+86400};
 assert(triggerPosition(next,hit.record,now+86400));
});
test('locked accounts cannot read, persist or accept a prior completion',async()=>{
 let owner=null,writes=0,reads=0,release;
 const db=new Map();
 const opts={session:()=>owner,storage:{getItem:k=>{reads++;return db.get(k);},setItem:(k,v)=>{writes++;db.set(k,v);}},
  flush:()=>new Promise(res=>{release=res;})};
 const locked=privateBook(opts);assert.equal(reads,0);await assert.rejects(locked.save(a,{cost:8}));assert.equal(writes,0);
 owner={};const active=privateBook(opts);
 const pending=active.save(a,{cost:9,upper:10});
 assert.equal(writes,1);assert.equal(active.get(a).cost,9);
 owner={};release();await assert.rejects(pending);
 assert(!active.get(a));assert.equal(await active.check(s,at('11:00')),null);assert.equal(writes,1);
 const corrupt=privateBook({...opts,storage:{getItem:()=>'{'}});
 assert(!corrupt.active());await assert.rejects(corrupt.save(a,{cost:9}));
 active.destroy();await assert.rejects(active.save(a,{cost:9}));
});
test('wire parsers validate source, calendar time, exact URL and security identity',()=>{
 const now=at('15:00');
 assert.deepEqual(cleanEvent({...article,private:'test'},now),article);
 for(const change of [{source:'constructor'},{url:'javascript:1'},{url:article.url+'?x=1'},{time:now+1},{title:'<img>'},{time:at('10:20','2026-12-22')}]){
  assert(!cleanEvent({...article,...change},now));
 }
 const e={data:{fastNewsList:[{code:'202612231234567890',showTime:'2026-12-23 10:20:45',title:'黄金市场快讯'}]}};
 assert.deepEqual(parseWire('east',e,a,now),[article]);
 const si={result:{data:{feed:{list:[{create_time:'2026-12-23 10:30:00',rich_text:'【交易所快讯】',docurl:'https://finance.sina.cn/7x24/2026-12-23/detail-aaaaabbbbb1234567.d.html?foo=1'}]}}}};
 assert.equal(parseWire('sina',si,a,now).length,1);
 si.result.data.feed.list[0].update_time='2026-12-23 10:40:00';assert.equal(parseWire('sina',si,a,now).length,0);
 const stock=shareFor('600519'),n={stock_code:'600519',market_code:'1'};
 const disclosure={data:{list:[{codes:[n],title:'公司公告',art_code:'AN202612231234567890',notice_date:'2026-12-24 00:00:00',display_time:'2026-12-23 13:13:13:437'}]}};
 const good=parseWire('notice',disclosure,stock,now);
 assert.equal(good[0].time,at('13:13:13'));
 n.market_code='0';assert.deepEqual(parseWire('notice',disclosure,stock,now),[]);
 assert.deepEqual(prepareEvents([...good,article,article],a,'',now).map(i=>i.group),['topic']);
});
test('reject unlisted parameters, invalid asset and off-date sources before network I/O',async()=>{
 for(const fields of [{symbol:'0.518880'},{mode:'article'},{day:'2025-12-24'},{url:'https://example.com/'},{cost:'100'},{symbol:'1.000001',mode:'nav'}]){
  assert.equal(await researchData(new URLSearchParams({day,symbol:a.symbol,mode:'news',...fields}),at('15:00')),null);
 }
});
test('official gold NAV must match code, date and both displayed values despite a separate portfolio as-of date',()=>{
 const html='fundCode = "518880";fundDate = "2026-12-23";var fundDate = "2026-09-30";最新净值（12-23）<b>7.3930</b><li><span>日期</span><br><span>2026-12-23</span></li><li><span>单位净值</span><br><span>7.3930</span></li>';
 assert.deepEqual(parseGoldNav(html,at('19:00')),{day,symbol:a.symbol,value:7.393,source:'huaan'});
 for(const body of [html.replace('518880','518881'),html.replace('7.3930','7.3920'),html.replace('12-23）','12-22）')])assert.throws(()=>parseGoldNav(body,at('19:00')));
});
test('event study uses prior close and includes the release bar with explicit end times and matched excess',()=>{
 const c={symbol:indices[0].symbol,until:win.end,points:bars.map(b=>[b.time,4000])};
 const study=eventStudy(article,win,c);
 assert.equal(anchorEvent(article,bars,'1m'),50);assert.equal(anchorEvent(article,reply.bars,'1d'),1);
 assert.equal(study.base,bars[49].close);assert.deepEqual(study.results.map(r=>r.end),[at('10:21'),at('10:25'),at('10:35')]);
 assert.equal(study.results[0].volumeRatio,2);assert.equal(study.results[1].volumeRatio,1.2);
 assert.equal(study.results[1].change,study.results[1].excess);
 c.points.splice(51,1);assert.equal(eventStudy(article,win,c).results[1].excess,null);
});
test('no overnight, midday jump, fabricated pre-open marker, skipped minute or look-ahead',()=>{
 const study=time=>eventStudy({...article,time:at(time)},win);
 for(const hm of ['09:30','12:15','13:00','15:01'])assert(!study(hm));
 assert.equal(study('11:28').results[0].available,true);
 assert.equal(study('11:28').results[1].available,false);
 assert.equal(study('14:50').results[2].available,false);
 assert.equal(eventStudy(article,{...win,end:at('10:24')}).results[1].available,false);
 assert.equal(eventStudy(article,{...win,completed:bars.filter((_,i)=>i!==53)}).results[1].available,false);
 assert(!eventStudy(article,{...win,s:{...s,verified:false}}));
 assert.equal(anchorEvent({...article,time:at('12:10')},bars,'1m'),-1);
});
test('public text is allowlisted even if unrelated local fields exist in its inputs',()=>{
 const publicText=publicBrief({...article,quantity:37953426,notes:'private'},{...win,s:{...s,threshold:1.57234,cost:9.879}},t);
 assert(publicText.includes(article.url));assert(!/37953426|private|1\.57234|9\.879/.test(publicText));
});
test('MA, MACD and rolling performance use consecutive completed sessions only',()=>{
 const data=[];
 for(let time=at('09:30');data.length<95;time-=86400){
   if(tradingDay(dayOf(time)))data.unshift(b(time,100-data.length));
 }
 const set={...s,bars:data,actions:[]};
 const result=factorStudy(set);
 assert.equal(result.day,'2026-12-22');assert.equal(result.alignment,'up');assert.equal(result.periods[0].ma,97);
 assert(Number.isFinite(result.macd.hist));assert.equal(factorStudy({...set,closed:true}).periods[0].ma,98);
 assert.equal(factorStudy({...set,actions:['2026-12-21']}),null);
 data.splice(-5,1);assert.equal(factorStudy(set),null);
});


test('event screen counts distinct minutes, checks direction, volume threshold and incomplete windows',()=>{
 const sameMinute={...article,time:article.time+7,source:'sina'};
 const late={...article,time:at('14:57:45')},rows=[article,sameMinute,late];
 const rule={size:5,move:0,direction:'both',minVolume:1.2};
 const result=screenEvents(rows,win,null,rule);
 assert.equal(result.hits.length,1);assert.equal(result.sample,2);assert.equal(result.evaluated,1);
 assert.equal(result.hits[0].items.length,2);
 assert.equal(screenEvents(rows,win,null,{...rule,direction:'down'}).hits.length,0);
 assert.equal(screenEvents(rows,win,null,{...rule,minVolume:1.21}).hits.length,0);
 assert.throws(()=>screenEvents(rows,win,null,{...rule,size:10}));
});
function referenceFixture(){
 const q=new Array(70).fill('');
 q[0]='1';q[1]='黄金ETF华安';q[2]='518880';q[3]='7.375';q[4]='7.375';q[5]='7.380';q[30]='20261224093540';
 q[33]='7.390';q[34]='7.350';q[61]='ETF';
 for(let i=0;i<5;i++){
  q[9+2*i]=(7.375-i/1000).toFixed(3);q[10+2*i]='240';
  q[19+2*i]=(7.376+i/1000).toFixed(3);q[20+2*i]='430';
 }
 const history=[['2026-12-22','7.390','7.380','7.393','7.372'],['2026-12-23','7.388','7.375','7.411','7.360']];
 const data={qt:{sh518880:q},day:history};
 return {q,history,input:{code:0,data:{sh518880:data}}};
}
test('secondary reference refuses the wrong exchange, security type, adjusted-only rows, timestamps and dates',()=>{
 const now=at('09:36','2026-12-24');
 for(const mutate of [v=>v.q[0]='51',v=>v.q[61]='ZS',v=>v.q[2]='000001',v=>v.q[30]='20261224095000',
  v=>v.q[30]='bad',v=>v.history.reverse(),v=>v.history[1][3]='0',v=>v.history[1][0]='2026-12-27',
  v=>{v.input.data.sh518880.qfqday=v.history;delete v.input.data.sh518880.day;}]){
  const v=referenceFixture();mutate(v);assert.throws(()=>parseReference(v.input,a,now));
 }
});
test('secondary quote never labels pre-open, stale or inconsistent data as a live trade or an alert',()=>{
 const {input,q,history}=referenceFixture();
 const now=at('09:36','2026-12-24'),pre=at('09:19','2026-12-24');
 q[30]='20261224091830';history.push(['2026-12-24','0','7.370','0','0']);
 const result=parseReference(input,a,pre);
 assert.equal(result.current,null);assert.equal(result.depth,null);assert.equal(result.previous,7.375);
 assert.equal(result.bars.at(-1).day,day);
 assert.equal(triggerPosition(result,{upper:.1},pre),null);
 assert.equal(parseReference(input,a,now).current,null);
 q[30]='20261224093540';q[4]='7.374';
 const conflict=parseReference(input,a,now);assert(!conflict.match);assert.equal(conflict.current,null);
 q[4]='7.375';
 const good=parseReference(input,a,now);assert.equal(good.current,7.375);
 assert.equal(good.depth.bid.length,5);assert.equal(good.depth.ask[0].price,7.376);
 assert.equal(triggerPosition(good,{upper:.1},now),null);
 q[9]='7.377';assert.equal(parseReference(input,a,now).depth,null);
});

test('only search accepts ETF names, exact exchange identities are still required for data',()=>{
 for(const query of ['黄金ETF','华安黄金ETF','Huaan Gold','518880','SH518880','1.518880'])assert.equal(shareQuery(query).symbol,a.symbol);
 for(const query of ['ETF','5','000','SZ518880','华夏黄金','沪深300ETF华夏'])assert.equal(shareQuery(query),null);
 assert.equal(shareFor('黄金ETF'),null);assert.equal(shareQuery('沪深300ETF').symbol,'1.510300');
});
test('secondary price trace omits the auction print, missing rows and the next minute in progress',()=>{
 const {input,q}=referenceFixture(),now=at('09:36','2026-12-24');
 const ref=parseReference(input,a,now);
 const lines=['0930 7.380 40 100.00','0931 7.371 80 210.00','0933 7.370 110 240','0935 7.375 220 510.00','0936 7.379 260 700.00'];
 const make=rows=>({code:0,data:{sh518880:{qt:{sh518880:q},data:{date:'20261224',data:rows}}}});
 const trace=parseLine(make(lines),a,ref,now);
 assert.deepEqual(trace.points.map(p=>p.index),[0,2,4]);assert.equal(trace.points.at(-1).value,7.375);
 assert(!('open' in trace.points[0]));assert(!('volume' in trace.points[0]));
 for(const rows of [[],lines.slice(0,1),lines.slice().reverse(),[...lines,lines.at(-1)],['0931 7.3715 70 20'],['0931 8.372 5 10'],['0960 7.370 50 30']]){
  assert.throws(()=>parseLine(make(rows),a,ref,now));
 }
 q[30]='20261224130103';
 const noon=parseLine(make(['1130 7.380 30 70','1200 7.388 35 90','1300 7.382 40 100','1301 7.375 45 110']),a,ref,at('13:02','2026-12-24'));
 assert.deepEqual(noon.points.map(p=>p.index),[119,120]);
 assert.throws(()=>parseLine(make(lines),a,{...ref,match:false},now));
 q[30]='20261224093540';q[2]='000001';
 assert.throws(()=>parseLine(make(lines),a,ref,now));
});
test('a complete synthetic recording requires matching identities, timestamps, 240 observed minutes and a real publication slot',()=>{
 const fetchedAt=at('15:10'),now=fetchedAt+60;
 const daily={...reply,fetchedAt};
 const minutes={...reply,fetchedAt,timeframe:'1m',bars:bars.map((v,i)=>b(v.time,i===239?7.375:7.38))};
 const rec={symbol:a.symbol,daily,minutes,article};
 const valid=readExample(rec,now);assert.equal(valid.event.base,7.38);assert.equal(valid.win.completed.length,240);
 for(const change of [{daily:{...daily,fetchedAt:now+1}},{minutes:{...minutes,bars:minutes.bars.slice(1)}},
   {symbol:'1.510300'},{article:{...article,time:at('12:04')}},{article:{...article,url:'https://example.com/'}}]){
   assert.throws(()=>readExample({...rec,...change},now));
 }
});
test('separate after-hours rows from all 240 regular labels, including a minute still in progress',()=>{
 const {input,q}=referenceFixture(),now=at('15:31','2026-12-24');
 q[30]='20261224153000';
 const ref=parseReference(input,a,now);
 const regular=Array.from({length:240},(_,i)=>{
  const t=571+i+(i>=120?90:0);
  return String(100*Math.floor(t/60)+t%60).padStart(4,'0')+' 7.375 5 10';
 });
 const rows=Array.from({length:26},(_,i)=>(1505+i)+' 7.375 10 15');
 const parse=(tail,base=regular,view=ref)=>parseLine({code:0,data:{sh518880:{qt:{sh518880:q},
  data:{date:'20261224',data:[...base,...tail]}}}},a,view,now);
 const full=parse(rows,['0930 7.380 4 10',...regular]);
 assert.deepEqual(full.points,parse([]).points);
 assert.equal(full.points.length,240);
 assert.equal(full.points.at(-1).time,at('15:00','2026-12-24'));
 assert.deepEqual(full.afterHours,{count:26,last:at('15:30','2026-12-24')});
 assert.equal(ref.current,null);assert.equal(ref.depth,null);
 for(const bad of ['1504 7.375 5 10','1531 7.375 5 10','1506 7.374 5 10','1520 7.3751 5 10']){
  assert.throws(()=>parse([bad]));
 }
 assert.throws(()=>parse([rows[0],rows[0]]));
 assert.throws(()=>parse(rows,regular.slice(0,-1)));
 assert.throws(()=>parse(rows,regular,{...ref,bars:[...ref.bars,{day:'2026-12-24',close:7.376}]}));
 q[30]='20261224150645';
 assert.deepEqual(parse(rows.slice(1,3)).afterHours,{count:1,last:at('15:06','2026-12-24')});
 assert.equal(parse([rows[2]]).afterHours,undefined);
 assert.throws(()=>parse(rows));
 q[30]='20261224150000';
 assert.throws(()=>parse([rows[0]]));
});
