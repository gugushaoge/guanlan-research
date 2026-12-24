import test from 'node:test';
import assert from 'node:assert/strict';
import {matrixTitle,observation} from '../prototype/cn-source-table.js';
import {indices,shareFor} from '../prototype/cn-market.js';
const d='2026-12-24',prior='2026-12-23',a=shareFor('518880'),at=time=>Date.parse(d+'T'+time+':00+08:00')/1000,now=at('14:00');
test('Reference time is the last actual point, never the later quote or fetch',()=>{
 const point={time:at('13:55'),value:7};
 const r={provider:'tencent',symbol:a.symbol,stamp:now,match:true,intraday:{day:d,stamp:now,points:[point]}};
 const read=(r2,asset=a)=>observation('reference',{reference:r2},asset,d,now);
 assert.deepEqual(read(r),{value:7,date:d+' 13:55'});
 for(const mod of [{symbol:'0.518880'},{match:false},{stamp:NaN},{provider:'other'}])assert.throws(()=>read({...r,...mod}));
 for(const p of [{value:0},{time:now+60},{time:at('12:30')},{time:at('10:01')+1}])assert.throws(()=>read({...r,intraday:{...r.intraday,points:[{...point,...p}]}}));
});
test('Intraday bars identify the end of the actual period and reject later or wrong-market data',()=>{
 const bar={time:at('13:45'),open:7,high:8,low:6,close:7.25};
 const series={provider:'yahoo',seconds:60,source:now,checked:now,symbol:a.symbol,day:d,bars:[bar]};
 const read=(mode,s)=>observation(mode,{series:s},a,d,now);
 assert.equal(read('delayed',series).date,d+' 13:46');
 assert.equal(read('five',{...series,provider:'sina',seconds:300,compared:[prior,'2026-12-22']}).date,d+' 13:50');
 assert.throws(()=>read('delayed',{...series,source:bar.time}));
 assert.throws(()=>read('delayed',{...series,symbol:'0.518880'}));
});
test('Reported NAV uses the prior date and cannot appear on another instrument',()=>{
 const basket={provider:'huaan',symbol:a.symbol,day:d,navDay:prior,basket:'Au9999',units:100,unitNav:700,nav:7,estimated:0};
 const read=(x,b=a)=>observation('pcf',{basket:x},b,d,now);
 assert.deepEqual(read(basket),{date:prior,value:7});
 assert.throws(()=>read({...basket,navDay:d}));assert.throws(()=>read(basket,indices[0]));
});
test('Uncovered symbols stay blank, even for a matching six-digit code on the other exchange',()=>{
 const a=indices[1],last={symbol:a.symbol,day:prior,close:1,joint:true,fetched:now-10};
 const archive={provider:'tushare',verified:now,reportDay:d,day:prior,points:[last]};
 const read=b=>observation('archive',{archive},b,d,now);
 assert.equal(read(a).joint,true);assert.equal(read(shareFor('SZ000001')),null);
 assert.equal(read(shareFor('518880')),null);
});
test('after-close label belongs to today and never marks an earlier view or the auction',()=>{
 const zh=a=>a,en=(a,b)=>b;
 assert.equal(matrixTitle(d,at('14:59'),zh),d+' · 北京时间');
 assert.equal(matrixTitle(d,at('15:00'),zh),d+' · 盘后 · 北京时间');
 assert.equal(matrixTitle(d,at('15:30'),en),d+' · After close · Beijing time');
 assert.equal(matrixTitle(prior,at('15:10'),en),prior+' · Beijing time');
});
