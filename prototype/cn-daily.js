import {cnTime,dayOf,indices,precision,shareFor,tradingDay,priorSession,nextSession} from './cn-market.js';

// A daily history never supplies live pricing or alerts. The request has no position fields.
export const dailySymbols=Object.freeze([...indices.map(a=>a.symbol),'1.518880','1.510300','0.159915','1.588000','1.600519','0.000001','1.600000','1.600180']);
const universe=new Set(dailySymbols);
const types={index:'IndexDailyQuote',stock:'StockDailyQuote',fund:'FundIntradayDailyQuote'};
export function dailySpec(asset){
 if(!universe.has(asset?.symbol))return null;
 const a=indices.find(i=>i.symbol===asset.symbol)||shareFor(asset.symbol);
 if(!a||a.id!==asset.id||a.code!==asset.code||!!a.share!==!!asset.share||!!a.etf!==!!asset.etf)return null;
 const kind=a.etf?'fund':a.share?'stock':'index';
 return {kind,operation:types[kind],provider:a.code+(a.etf?'.OF':a.symbol[0]==='1'?'.SH':'.SZ'),
   amountUnit:kind==='index'?'亿元':'万元',adjustment:kind==='stock'?'不复权':'原始日行情'};
}
export function dailyCutoff(now){
 const day=dayOf(now);
 return tradingDay(day)&&cnTime(now).slice(11,16)>='15:30'?day:priorSession(day);
}
const retryTime=ms=>Number.isSafeInteger(ms)&&ms>0&&ms<253402214400000?ms/1000:null;
const positive=n=>Number.isFinite(n)&&n>0&&n<1e8;
const optional=n=>n==null||Number.isFinite(n);
const isDay=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&tradingDay(s)===true;
function verified(name){return typeof name==='string'&&name.trim()&&name.length<=44&&!/[\u0000-\u001f\u007f<>\u202a-\u202e\u2066-\u2069]/.test(name);}
export function dailySeries(data,a,now=Math.floor(Date.now()/1000)){
 const spec=dailySpec(a),stamp=Date.parse(data?.checked)/1000;
 if(!spec||data?.source!=='SparkData'||data.symbol!==a.symbol||Object.keys(spec).some(k=>spec[k]!==data[k]))throw Error('IDENTITY');
 const {until,from,kind,rows}=data;
 if(!Number.isInteger(stamp)||stamp>now||!isDay(until)||until!==dailyCutoff(stamp)||until>dailyCutoff(now)||
  typeof from!=='string'||!/^\d{4}-\d\d-\d\d$/.test(from)||Date.parse(until)-Date.parse(from)!==60*86400000||
  !Array.isArray(rows)||rows.length>61)throw Error('DAY');
 const byDate=new Map(),halts=[],noTrade=new Set();
 const check=row=>{
  if(row?.[kind+'code']!==a.code||!verified(row[kind+'name']))throw Error('IDENTITY');
 };
 if(kind==='stock'&&data.halts!=null){
  if(!Array.isArray(data.halts)||data.halts.length>65)throw Error('HALT');
  for(const r of data.halts){
   check(r);
   if(!isDay(r.haltdate)||r.haltdate>until||r.resumedate!=null&&(!isDay(r.resumedate)||r.resumedate<r.haltdate||r.resumedate>until))throw Error('HALT');
   halts.push({start:r.haltdate,end:r.resumedate||null});
  }
 }
 for(const r of rows){
  check(r);
  const d=r.tradingday;
  if(!isDay(d)||d<from||d>until||byDate.has(d)||noTrade.has(d))throw Error('DAY');
  if(['是','停牌'].includes(r.ifsuspend)){noTrade.add(d);continue;}
  if(kind==='fund'&&r.ifsuspend!=='未停牌'||kind==='stock'&&r.ifsuspend!=='否')throw Error('HALT');
  const {openprice:open,highprice:high,lowprice:low,closeprice:close,prevcloseprice:previous,
    turnovervalue:raw,turnovervolume:volume,changepct:move,premiumrate:premium,turnoverrate:turnover}=r;
  if(![open,high,low,close,previous].every(positive)||low>Math.min(open,close)||high<Math.max(open,close)||
   ![raw,move,premium,turnover,volume].every(optional)||raw<0||volume<0||turnover<0||
   !Number.isSafeInteger(Math.round(close*1e6))||Math.abs(Number(close.toFixed(precision(a)))-close)>1e-7)throw Error('VALUE');
  byDate.set(d,{day:d,name:r[kind+'name'],open,high,low,close,previous,
   move:move??(close/previous-1)*100,premium:kind==='fund'?premium:null,turnover,
   volume:volume??null,amount:raw==null?null:raw/(kind==='index'?1:10000)});
 }
 const bars=[...byDate.values()].sort((x,y)=>x.day.localeCompare(y.day));
 const gaps=[];
 for(let d=from,n=0;d&&d<=until&&n++<62;d=nextSession(d)){
  if(!tradingDay(d)||byDate.has(d))continue;
  // A halt without a known resumption cannot fill a missing range.
  const stopped=noTrade.has(d)||halts.some(h=>d>=h.start&&h.end&&d<h.end);
  gaps.push({day:d,stopped});
 }
 for(const [i,b] of bars.entries()){
  b.gap=i>0&&nextSession(bars[i-1].day)!==b.day;
  for(const n of [5,20]){
   const slice=bars.slice(Math.max(i-n+1,0),i+1);
   b['ma'+n]=slice.length===n&&!gaps.some(g=>!g.stopped&&g.day>slice[0].day&&g.day<b.day)?
    slice.reduce((sum,r)=>sum+r.close,0)/n:null;
  }
 }
 return {bars,stamp,halts,haltsKnown:Array.isArray(data.halts),gaps,until,from,kind,amountUnit:spec.amountUnit,
   stale:until!==dailyCutoff(now)||bars.at(-1)?.day!==until,cached:data.cached===true,fallback:data.fallback||null,retryAt:retryTime(data.retryAt)};
}
export function compareClose(archive,a,bar){
 const point=archive?.find(r=>r.a.symbol===a.symbol&&r.a.id===a.id)?.data.find(r=>r.day===bar.day);
 if(!point||!positive(point.close))return null;
 const places=precision(a);
 return {value:point.close,match:point.close.toFixed(places)===bar.close.toFixed(places),places};
}
export async function loadDaily(asset,signal){
 if(!dailySpec(asset))throw Error('SYMBOL');
 const response=await fetch('/api/desktop-chart/daily',{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({symbol:asset.symbol}),signal:AbortSignal.any([signal,AbortSignal.timeout(39000)]),cache:'no-store',redirect:'error'});
 const item=await response.json();
 if(!response.ok||!item?.ok)throw Object.assign(Error(item?.error?.code||'DAILY'),{retryAt:retryTime(item?.retryAt)});
 return dailySeries(item,asset);
}
