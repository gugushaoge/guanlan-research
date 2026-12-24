import test from 'node:test';
import assert from 'node:assert/strict';
import {indices,shareFor,tradingDay} from '../prototype/cn-market.js';
import {compareClose,dailyCutoff,dailySeries,dailySpec} from '../prototype/cn-daily.js';

const index=indices[0],fund=shareFor('SH518880'),share=shareFor('SZ000001');
const epoch=at=>Date.parse('2026-12-24T'+at+'+08:00')/1000;
const row=(a,d)=>{
 const k=dailySpec(a).kind;
 return {tradingday:d,[k+'name']:a.name,[k+'code']:a.code,ifsuspend:a.etf?'未停牌':a.share?'否':undefined,
  openprice:10,highprice:11,lowprice:9,closeprice:10.12,prevcloseprice:10,changepct:1.2,turnovervalue:22300};
};
const sample=(a=index)=>({...dailySpec(a),source:'SparkData',symbol:a.symbol,from:'2026-10-24',until:'2026-12-23',
 checked:'2026-12-24T14:00:00+08:00',rows:[row(a,'2026-12-23'),row(a,'2026-12-22')]});
const parse=(data,a=index)=>dailySeries(data,a,epoch('15:29:59'));
test('Check the exchange, kind, symbol and canonical price basis before using a row',()=>{
 assert.equal(dailySpec(indices[1]).provider,'000001.SH');
 assert.equal(dailySpec(share).provider,'000001.SZ');
 assert.equal(dailySpec(fund).provider,'518880.OF');
 assert.equal(dailySpec(shareFor('SZ000002')),null);
 assert.equal(dailySpec({...fund,etf:false}),null);
 for(const patch of [{source:'other'},{kind:'stock'},{operation:'FundIntradayDailyQuote'},{symbol:'0.000001'},{provider:'000300.SZ'},{adjustment:'前复权'},{amountUnit:'万元'}])
  assert.throws(()=>parse({...sample(),...patch}),/IDENTITY/);
 assert.throws(()=>parse(sample(share),indices[1]),/IDENTITY/);
 assert.throws(()=>parse({...sample(),rows:[row(indices[1],'2026-12-23')]}),/IDENTITY/);
});
test('Require a complete trading date. Reject unfinished, duplicate and future bars',()=>{
 assert.equal(dailyCutoff(epoch('15:29:59')),'2026-12-23');
 assert.equal(dailyCutoff(epoch('15:30:00')),'2026-12-24');
 assert.equal(dailyCutoff(Date.parse('2026-12-27T10:00:00+08:00')/1000),'2026-12-25');
 for(const d of ['2026-12-24','2026-12-23','2026-12-20','2026-09-30']){
  const s=sample();s.rows[1].tradingday=d;assert.throws(()=>parse(s),/DAY/);
 }
 assert.throws(()=>parse({...sample(),until:'2026-12-24',from:'2026-10-25'}),/DAY/);
 assert.throws(()=>parse({...sample(),checked:'2026-12-25T10:00:00+08:00'}),/DAY/);
 assert(dailySeries({...sample(),cached:true,fallback:'RATE'},index,epoch('15:30:10')).stale);
});
test('Units and ETF price precision are independent of other feeds',()=>{
 for(const a of [index,share,fund]){
  const s=sample(a);s.rows[0].turnoverrate=null;s.rows[1].turnovervalue=null;
  const {bars}=parse(s,a);assert.equal(bars[1].amount,a===index?22300:2.23);assert.equal(bars[0].amount,null);
 }
 for(const change of [{lowprice:12},{highprice:9},{turnovervalue:-4},{closeprice:10.123},{prevcloseprice:0},{changepct:'1.2'}]){
  const s=sample();Object.assign(s.rows[0],change);assert.throws(()=>parse(s),/VALUE/);
 }
 const s=sample(fund);s.rows[0].closeprice=10.123;
 assert.equal(parse(s,fund).bars.at(-1).close,10.123);
});
test('Never fill missing dates. Report confirmed halts separately. No fabricated resumption',()=>{
 const s=sample(share);s.halts=[{stockcode:'000001',stockname:'A',haltdate:'2026-12-15',resumedate:'2026-12-18'}];
 const series=parse(s,share);
 assert.deepEqual(series.gaps.filter(g=>g.stopped).map(g=>g.day),['2026-12-15','2026-12-16','2026-12-17']);
 assert(!series.gaps.find(g=>g.day==='2026-12-18').stopped);
 s.halts[0].resumedate=null;assert(!parse(s,share).gaps.some(g=>g.stopped));
 s.halts[0].stockcode='000002';assert.throws(()=>parse(s,share),/IDENTITY/);
 s.halts=null;assert(!parse(s,share).haltsKnown);
 s.rows[0].ifsuspend='是';assert(parse(s,share).stale);assert.equal(parse(s,share).bars.length,1);
});
test('Unknown gaps invalidate the moving window and are not interpolated',()=>{
 const s=sample();s.rows=[];
 for(let k=1;k<=23;k++){
  const day='2026-12-'+String(k).padStart(2,'0');if(tradingDay(day))s.rows.push(row(index,day));
 }
 assert.equal(parse(s).bars.at(-1).ma5,10.12);assert.equal(parse(s).bars.at(-1).ma20,null);
 s.rows.splice(-3,1);assert.equal(parse(s).bars.at(-1).ma5,null);
});
test('Compare the same asset and same session at display precision, retaining the original',()=>{
 const a=[{a:index,data:[{day:'2026-12-23',close:3929.449}]}];
 const bar={day:'2026-12-23',close:3929.45};
 assert.deepEqual(compareClose(a,index,bar),{value:3929.449,match:true,places:2});
 assert(!compareClose(a,index,{...bar,close:3929.44}).match);
 assert.equal(compareClose(a,index,{...bar,day:'2026-12-22'}),null);
 assert.equal(compareClose(a,share,bar),null);
});
