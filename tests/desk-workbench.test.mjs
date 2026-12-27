import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {movePage,visiblePages,activatePage,stashPage,pageIndicatorKey} from '../prototype/desk-pages.js';
import {ledger,units,decimal,instrument,paperBook,ticketCode} from '../prototype/desk-paper.js';
import {study,average,rsi,parameters,sample,sampleWindow,eventSummary,canResumeStudy} from '../prototype/desk-study.js';
import {archiveContext,summarize,screen,runQuant} from '../prototype/desk-quant.js';
import {shareFor,indices} from '../prototype/cn-market.js';

const group=(name,n)=>Array.from({length:4},(_,i)=>({assetId:name+i,timeframe:n?'1h':'1d',comparisons:[]}));
const makeState=()=>({workspace:'global',layout:4,global:group('A',1),active:3,sync:true,
  customWorkspaces:[{id:'b',name:'B',layout:2,active:1,global:group('B'),localStudies:true},{id:'c',name:'C',global:group('C'),active:0,layout:1}]});
test('a comparison cannot erase slot four or leak its chart into a page',()=>{
  const s=makeState();
  assert(activatePage(s,'b',{panels:{ai:false}}));
  assert.equal(s.active,1);s.global[1].timeframe='5m';s.sync=false;
  stashPage(s,{panels:{ai:true}});
  s.active=0;s.workspace='compare';
  stashPage(s);activatePage(s,null);
  assert.equal(s.active,3);assert.equal(s.global[3].assetId,'A3');assert.equal(s.sync,true);
  assert.equal(s.builtinGlobal.panels.panels.ai,false);
  activatePage(s,'b');assert.equal(s.active,1);assert.equal(s.global[1].timeframe,'5m');
  assert.equal(s.sync,false);s.global[1].timeframe='15m';assert.equal(s.customWorkspaces[0].global[1].timeframe,'5m');
});
test('new local studies use device keys, legacy and comparison use their own policy',()=>{
  const s=makeState();
  assert.equal(pageIndicatorKey(s,1,'id:auto'),'id:auto');
  activatePage(s,'b');assert.equal(pageIndicatorKey(s,1,'id:auto'),'device-page/b/1/id:auto');
  s.workspace='compare';assert.equal(pageIndicatorKey(s,0,'id:auto'),'id:auto');
});
test('pinning, filtering, sorting and reopening preserve the same page identity',()=>{
  const s=makeState(),[b,c]=s.customWorkspaces;
  b.group='Asia';c.group='Other';s.pageGroup='Asia';c.pinned=true;
  assert.deepEqual(visiblePages(s),[c,b]);assert.equal(movePage(s,'b','c'),false);
  c.pinned=false;assert.deepEqual(visiblePages(s),[b]);assert(movePage(s,'c','b'));
  c.closed=123;assert(activatePage(s,'c'));assert.equal(c.closed,undefined);assert.equal(s.pageGroup,'Other');
  assert(!activatePage(s,'missing'));assert.equal(s.customWorkspace,'c');
});

const prices=[12,11,10,10,11,12,14,13,9,8,10,15,14,12,11,10,9,8,10,12];
const bars=prices.map((close,i)=>({time:1700000000+i*60,close}));
function context(values=bars){
  return {asset:{id:'A'},tf:'1m',snapshot:{assetId:'A',timeframe:'1m',source:{id:'binance'},bars:values}};
}
test('chart links use the exact completed screen range or stop the calculation',()=>{
  const small=context(bars.slice(4,-2)),full=context(),settings={fast:2,slow:5,horizon:3};
  const window=sampleWindow(small);
  assert.deepEqual(study({...full,window},settings),study(small,settings));
  for(const change of [{source:'yahoo'},{tf:'1d'},{assetId:'B'},{count:1},{through:window.through+2}]){
    assert.throws(()=>sample({...full,window:{...window,...change}}),/WINDOW/);
  }
  assert.throws(()=>sample({...context(bars.filter((_,i)=>i!==8)),window}),/WINDOW/);
  assert.throws(()=>sample({...context(bars.slice(6)),window}),/WINDOW/);
});
test('screener filters may intersect. Turnover and volume ratios stay distinct',()=>{
  const candles=[...bars,{time:bars.at(-1).time+60,close:100}].map((b,i)=>({...b,volume:i===19?500:100,amount:i===19?240:200}));
  const row=summarize(context(candles));
  assert.equal(row.volume5,5);assert.equal(row.amount5,1.2);assert(row.drawdown<0);
  assert.equal(summarize(context()).volume5,null);assert.equal(summarize(context()).drawdown,null);
  const opts={metric:'volume5',threshold:2,extra:[{metric:'amount5',threshold:1.3,comparison:'lte'}]};
  assert.deepEqual(screen([row,{...row,amount5:null},{...row,amount5:2}],opts),[row]);
});
test('historical daily samples require an explicit review and exact endpoint',()=>{
  const a=indices[0],daily={stale:true,until:'2025-01-03',bars:[{day:'2025-01-03',close:10}],gaps:[]};
  assert.throws(()=>archiveContext(a,daily),/STALE/);
  assert.equal(archiveContext(a,daily,true).historical,true);
  for(const changes of [{until:'2025-01-06'},{fallback:'RATE'},{gaps:[{stopped:false}]}]){
    assert.throws(()=>archiveContext(a,{...daily,...changes},true),/STALE/);
  }
});
test('event summaries distinguish a rising price from a profit, ignoring incomplete windows',()=>{
  const events=[0,2,4,-2,null].map(change=>({side:-1,change}));
  assert.deepEqual(eventSummary(events,-1),{side:-1,count:4,mean:1,median:1,positivePct:50});
  assert.deepEqual(eventSummary(events,1),{side:1,count:0,mean:null,median:null,positivePct:null});
  assert.equal(eventSummary(events.slice(1),-1).median,2);
});
test('no peek at a still forming last bar or the next replay bar',()=>{
  const config={fast:2,slow:4,horizon:2};
  const before=study(context(),config);
  const changed=study(context([...bars.slice(0,-1),{...bars.at(-1),close:999}]),config);
  assert.deepEqual(before,changed);assert.equal(before.bars.at(-1).time,bars.at(-2).time);
  for(const e of before.events){
    assert.equal(e.change,e.i+2>=bars.length-1?null:100*(prices[e.i+2]/prices[e.i]-1));
  }
  assert(before.events.length>=3);
});
test('RSI uses a simple seed and Wilder smoothing, never a value for an unchanged series',()=>{
  assert.deepEqual(average([1,2,3,4],3),[null,null,2,3]);
  assert.deepEqual(rsi([1,1,1,1],2),[null,null,null,null]);
  assert.deepEqual(rsi([1,2,3,2],2),[null,null,100,50]);
  assert.equal(rsi([4,3,2],2).at(-1),0);
  const r=study(context(),{kind:'rsi',period:3,horizon:2});
  assert(r.events.some(e=>e.side===1)&&r.events.some(e=>e.side===-1));
});
test('a breakout uses preceding closes, with no repeated event while the trend continues',()=>{
  const r=study(context(),{kind:'channel',period:3});
  assert.equal(r.a[4],11);assert.equal(r.events[0].i,5);assert.equal(r.events[0].side,1);
  assert(!r.events.some(e=>e.i===6));
  assert.throws(()=>parameters({fast:20,slow:10}),/PARAM/);
  assert.equal(study(context(),{slow:90}).required,91);
});
test('display-only, missing, duplicate, stale and mixed-source bars are ineligible',()=>{
  for(const patch of [{stale:true},{assetId:'B'},{timeframe:'1d'},{source:{id:'tradingview'}},
    {source:{id:'binance',proxy:true}},{source:{id:'binance',priceBasis:{verified:false}}},
    {bars:[bars[0],bars[0]]},{bars:[{time:1,close:0}]},{bars:[]}]){
    const c=context();Object.assign(c.snapshot,patch);assert.throws(()=>sample(c));
  }
  assert.throws(()=>sample({...context(),source:'yahoo'}),/IDENTITY/);
  assert.throws(()=>sample(context(),1000),/IDENTITY/);
});
test('screening distinguishes missing columns from zero and keeps sort independent of threshold',()=>{
  const a=summarize(context()),b={...a,rsi:null};
  const rows=[a,b].map((r,i)=>({...r,market:'us',level:2,search:'ABC'+i}));
  assert.equal(screen(rows,{metric:'rsi',threshold:0}).length,1);
  assert.equal(screen(rows,{metric:'rsi',direction:1}).at(-1).rsi,null);
  assert.equal(screen(rows,{market:'cn'}).length,0);assert.equal(screen(rows,{query:'abc1'}).length,1);
  assert.equal(screen(rows,{focus:3}).length,0);assert.equal(screen(rows,{trend:'up'}).length,0);
});
test('a verified archive has its own cutoff, with gaps and fallback records rejected',()=>{
  const a=shareFor('SH518880'),d={bars:[{day:'2026-01-05',close:1},{day:'2026-01-06',close:2}],gaps:[]};
  assert.equal(summarize(archiveContext(a,d),1800000000).move,100);
  for(const change of [{gaps:[{stopped:false}]},{stale:true},{fallback:'old'}])
    assert.throws(()=>archiveContext(a,{...d,...change}),/STALE/);
});
test('stdin and JS use the same closed-bar contract and do not echo unknown private fields',()=>{
  const input={version:1,closed:true,interval:'1m',symbol:'SH518880',parameters:{fast:2,slow:4},bars,private:'not-for-export'};
  const result=runQuant(input);
  assert(!JSON.stringify(result).includes(input.private));assert.equal(result.count,bars.length);
  const cli=execFileSync(process.execPath,['scripts/quant.mjs'],{input:JSON.stringify(input)});
  assert.deepEqual(JSON.parse(cli.toString()),result);
  for(const patch of [{closed:false},{symbol:'<x>'},{bars:[{time:1,close:2}]},{bars:bars.toReversed()}])
    assert.throws(()=>runQuant({...input,...patch}));
});

const place=(id,qty,side='buy',limit='8',code='SH518880')=>({kind:'place',id,code,qty,limit,side,time:1000});
const fill=(id,price,fee='0')=>({kind:'fill',id,price,fee,time:2000});
const buy=[place('b','100'),fill('b','7.375','1.1')];
test('ledger stores micro-units and includes fees in the average and realized cost',()=>{
  const {positions:[p]}=ledger([...buy,place('s','30','sell','7.5'),fill('s','7.6','0.5'),
    {kind:'mark',code:'SH518880',price:'7.8',time:3000}]);
  assert.equal(decimal(p.average),'7.386');assert.equal(decimal(p.realized),'5.92');
  assert.equal(decimal(p.floating),'28.98');assert.equal(decimal(p.cost),'517.02');
  assert.equal(p.quantity,units(70));
});
test('pending sales reserve quantity, cancel releases it and fill honors both limits',()=>{
  const s=place('s',70,'sell'),p=ledger([...buy,s]).positions[0];
  assert.equal(p.reserved,units(70));
  assert.throws(()=>ledger([...buy,s,place('z',31,'sell')]),/AVAILABLE/);
  assert.equal(ledger([...buy,s,{kind:'cancel',id:'s',time:2222}]).positions[0].reserved,0n);
  assert.throws(()=>ledger([...buy,s,fill('s','7.9')]),/LIMIT/);
  assert.throws(()=>ledger([place('n',1),fill('n','8.000001')]),/LIMIT/);
  assert.throws(()=>ledger([...buy,fill('b','7')]),/ORDER/);
  assert.throws(()=>ledger([place('s',1,'sell')]),/AVAILABLE/);
});
test('portfolio never nets currencies, never assumes a price or merges with the personal book',()=>{
  const r=ledger([...buy,place('u','2','buy','100','NYSE:IBM'),fill('u',80),place('h','2','buy','100','HK:00700'),fill('h',60)]);
  assert.deepEqual(r.totals.map(t=>t.currency),['CNY','USD','HKD']);assert(r.totals.every(t=>t.floating===null));
  assert.equal(ticketCode(indices[1]),'');assert.equal(ticketCode(shareFor('SZ000001')),'SZ000001');
  assert.equal(instrument('1.518880').code,'SH518880');assert.throws(()=>instrument('SPX'),/SYMBOL/);
  assert.throws(()=>ledger([place('b','0.5')]),/PRECISION/);assert.throws(()=>units('1e4'));
});
test('a paper ledger cannot be reused after account switch or silently overwrite damaged storage',async()=>{
  let owner={},raw=null,savedKey;
  const options={session:()=>owner,storage:{getItem:()=>raw,setItem:(k,v)=>{savedKey=k;raw=v;}},flush:async()=>{}};
  const b=paperBook(options);await b.record({...place('o','10'),note:'do not store'});
  assert.equal(savedKey,'guanlan.lab.paper.v1');assert(!raw.includes('do not store'));
  assert.equal(paperBook(options).read().orders.length,1);owner={};
  assert.throws(()=>b.read(),/LOCKED/);await assert.rejects(()=>b.record(place('n',1)),/LOCKED/);
  raw='broken';const damaged=paperBook(options);assert.throws(()=>damaged.read(),/FORMAT/);
  await assert.rejects(()=>damaged.record(place('o',1)),/FORMAT/);assert.equal(raw,'broken');
});
test('storage errors cannot create a second order or claim successful persistence',async()=>{
  const owner={},b=paperBook({session:()=>owner,storage:{getItem:()=>null,setItem(){}},flush:async()=>{throw Error('io');}});
  await assert.rejects(b.record(place('p',1)),/SAVE/);assert.throws(()=>b.read(),/FORMAT/);
  b.destroy();assert.throws(()=>b.read(),/LOCKED/);
})

test('Tushare imports are local, sorted and never splice securities or return credentials',()=>{
  const rows=[{ts_code:'518880.SH',trade_date:'20250103',close:6},{ts_code:'518880.SH',trade_date:'20250102',close:5}];
  const file={version:1,source:'tushare',api:'fund_daily',closed:true,rows};
  const r=runQuant(file);
  assert.equal(r.source,'tushare-file');assert.equal(r.through,Date.parse('2025-01-03T07:00Z')/1000);
  const alt={...file,rows:undefined,data:{fields:['close','ts_code','trade_date'],items:rows.map(b=>[b.close,b.ts_code,b.trade_date])}};
  assert.deepEqual(runQuant(alt),r);
  for(const patch of [{ts_code:'510300.SH'},{trade_date:'20250230'},{trade_date:'20250103'},{close:0}]){
    assert.throws(()=>runQuant({...file,rows:[rows[0],{...rows[1],...patch}]}),/IDENTITY/);
  }
  assert.throws(()=>runQuant({...file,source:'tradingview'}),/SOURCE/);
});

test('canResumeStudy accepts a later bar snapshot only while page scope and asset stay intact',()=>{
  const cfg={deskStrategy:parameters()},win={assetId:'A',tf:'1m',source:'binance',from:1,through:2,count:2};
  const base={...context(bars.slice(0,2)),config:cfg,source:'auto',replay:false,window:win};
  const ready={...base,snapshot:{...base.snapshot,bars}};
  assert.equal(canResumeStudy(base,ready),true);
  assert.equal(canResumeStudy(base,base),false);
  assert.equal(canResumeStudy({...base,asset:null},{...ready,asset:null}),false);
  for(const diff of [{config:{}},{asset:{id:'B'}},{tf:'5m'},{source:'binance'},{replay:true},{window:null},{snapshot:{...ready.snapshot,bars:[]}}]){
    assert.equal(canResumeStudy(base,{...ready,...diff}),false);
  }
});
