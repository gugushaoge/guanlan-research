import test from 'node:test';
import assert from 'node:assert/strict';
import {estimatePosition,eligibleReference,markable} from '../prototype/cn-scenario.js';
import {shareFor,indices,percent} from '../prototype/cn-market.js';
import {triggerPosition} from '../prototype/cn-position.js';

test('a non-zero move cannot look flat or undo its sign',()=>{
 assert.deepEqual([0,-0,.00325,-.001,.00001,-.00001,1.29,null].map(percent),
 ['0.00%','0.00%','+0.003%','-0.001%','+<0.001%','-<0.001%','+1.29%','—']);
});
const stock=shareFor('600519'),etf=shareFor('518880');
const sample={cost:'10',quantity:'1000',quote:'8'};
const sim=(overrides={},asset=stock)=>estimatePosition(asset,{...sample,...overrides});
test('a separate lot sale has its own exit fee, independent of the initial and combined alternative',()=>{
 const values={cost:'10.01',sellFee:'8',extra:'1000',buy:'6',buyFee:'6',lotFee:'4',lower:'7.6',upper:'8.8'};
 const pair=sim(values,etf);
 assert.equal(pair.short.even,6.01);assert.equal(pair.short.pnl,1990);
 assert.equal(pair.current.pnl,-2018);assert.equal(pair.after.pnl,-24);
 assert.equal(pair.after.even,8.012);assert.equal(pair.lower.short,1590);assert.equal(pair.upper.short,2790);
 const other=sim({...values,lotFee:'22.01'},etf);
 assert.equal(other.short.even,6.029);assert.equal(other.short.pnl,1971.99);
 assert.deepEqual(other.current,pair.current);assert.deepEqual(other.after,pair.after);
 assert.throws(()=>sim({lotFee:'3'}),/LOT/);assert.throws(()=>sim({...values,lotFee:'1.999'}),/INPUT/);
});
test('a 20% loss needs a 25% recovery, with amount separate from per-unit prices',()=>{
 const m=sim();assert.equal(m.rawMove,-20);assert.equal(m.current.pnl,-2000);
 assert.equal(m.current.needed,25);assert.equal(m.current.even,10);
 assert.equal(sim({quantity:''}).current.pnl,-2);assert.equal(sim({quantity:''}).perUnit,true);
 assert.equal(sim({quote:'10'}).current.needed,0);assert.equal(sim({quote:'12'}).current.pnl,2000);
});
test('entry and exit charges are counted once. Break-even rounds upwards, never down',()=>{
 const v=sim({cost:'10.01',sellFee:'8',buyFee:'6',buy:'6',extra:'1000'});
 assert.equal(v.current.pnl,-2018);assert.equal(v.current.even,10.02);assert.equal(v.after.even,8.02);
 assert.equal(v.after.capital,16016);assert.equal(v.after.basis,8.008);
 assert.equal(v.after.exposure,2*v.current.exposure);assert.equal(v.after.pnl,-24);
 assert.equal(sim({cost:'7.372957',quote:'7.373'},etf).current.even,7.373);
 assert.equal(sim({cost:'10.000001'}).current.even,10.01);
 assert.equal(sim({cost:'10.000001'},etf).current.even,10.001);
});
test('price levels show signed distance and separate net exposure, even after a breach',()=>{
 const row=sim({upper:'10.4',lower:'7.6',extra:'100',buy:'7.9'});
 assert.equal(row.lower.move,-5);assert.equal(row.lower.pnl,-2400);assert.equal(row.lower.after,-2430);
 assert.equal(row.upper.move,30);assert.equal(row.upper.pnl,400);assert.equal(row.lower.met,false);
 assert.equal(sim({lower:'9'}).lower.met,true);assert.equal(sim({upper:'8'}).upper.met,true);
 assert.equal(sim({upper:'10'}).lower,null);
});
test('percentage uses scenario price. Both levels round outwards to valid ticks',()=>{
 assert.equal(sim({mode:'percent',lower:'5'}).lower.price,7.60);
 const s=sim({mode:'percent',quote:'7.375',upper:'0.5',lower:'0.5'},etf);
 assert.equal(s.lower.price,7.338);assert.equal(s.upper.price,7.412);
 assert.equal(sim({mode:'percent',lower:'0.5',upper:'1'}).upper.price,8.08);
 assert.equal(sim({mode:'percent',quote:'11.22',lower:'0.0001',upper:'0.0001'}).lower.price,11.21);
});
test('invalid or partial fields do not produce financial figures or alert inputs',()=>{
 for(const bad of [{cost:''},{quantity:'1.2'},{cost:'0'},{quote:'1e2'},{quote:'1,000'},{quote:'2.125'},
  {quote:Infinity},{buy:'7.1'},{extra:'100'},{buyFee:'1'},{sellFee:'-1'},{sellFee:'.1'},
  {sellFee:'0.0101'},{quantity:'',sellFee:1},{quantity:'',buy:8,extra:1},{lower:'10',upper:'9'},
  {lower:'10',upper:'10'},{lower:'0'},{mode:'percent',lower:100},{mode:'percent',lower:'-10'}])assert.throws(()=>sim(bad));
 for(const a of [indices[0],{...etf,etf:false},{...stock,id:etf.id},null])assert.throws(()=>sim({},a));
});
test('P/L uses a dated preceding close before opening, never a stale live, delayed or mismatched mark',()=>{
 const at=(h,d='2026-12-24')=>Date.parse(d+'T'+h+':00+08:00')/1000;
 const s={asset:etf,verified:true,valid:true,closed:true,day:'2026-12-23',quoteTime:at('15:06','2026-12-23'),last:{close:7}};
 assert.equal(markable(s,etf,at('09:12')),s);
 assert.equal(markable(s,etf,at('09:30')),null);
 assert.equal(markable(s,stock,at('09:12')),null);
 assert.equal(markable({...s,delayed:true},etf,at('09:12')),null);
 assert.equal(markable({...s,day:'2026-12-24',quoteTime:at('11:10')},etf,at('15:09')),null);
 const live={...s,closed:false,day:'2026-12-24',quoteTime:at('10:20')};
 assert.equal(markable(live,etf,at('10:23')),live);
 assert.equal(markable(live,etf,at('10:23')+1),null);
 assert.equal(markable(live,etf,at('13:00')),null);
});
test('manual estimates never qualify for alerts. Only a fresh same-session quote may fill the input',()=>{
 const now=Date.parse('2026-12-24T13:01:00+08:00')/1000;
 const snapshot={asset:stock,verified:true,valid:true,quoteTime:now-1,day:'2026-12-24',last:{close:8}};
 assert(eligibleReference(snapshot,stock,now));
 for(const v of [{valid:false},{closed:true},{asset:etf},{delayed:true},{quoteTime:now-181},{quoteTime:now-120},{quoteTime:now+1}])
  assert(!eligibleReference({...snapshot,...v},stock,now));
 assert.equal(triggerPosition(sim(),{lower:9},now),null);
});
