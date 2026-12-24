// Optional, display-only reader. The stock server has no archive path or network fallback.
import {createHash} from 'node:crypto';
import {cnTime,dayOf,indices,priorSession,tradingDay} from '../prototype/cn-market.js';

const products=new Map([...indices.map(a=>[a.code,a.symbol]),['510300','1.510300']]);
const vendor={'api.tushare.pro':'tushare','hq.sinajs.cn':'sina'};
function stamp(text){
 if(typeof text!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+08:00$/.test(text))return null;
 const ts=Date.parse(text)/1000;
 return Number.isSafeInteger(ts)&&cnTime(ts)===text.slice(0,19)?ts:null;
}
function check(ok){if(!ok)throw Error('UNVERIFIED_CLOSE');}
export function verifiedCloses(bytes,receipt,day,now){
 check(tradingDay(day)===true&&day<=dayOf(now)&&Buffer.isBuffer(bytes)&&bytes.length<=2_000_000);
 const signed=stamp(receipt?.verified_at);
 const entries=receipt?.files?.filter(f=>f.name==='original.json');
 check(receipt?.report_id==='grok-finance/'+day+'/premarket/r1'&&signed&&signed<=now&&entries?.length===1&&
    entries[0].bytes===bytes.length&&createHash('sha256').update(bytes).digest('hex')===entries[0].sha256);
 const paper=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 const t=stamp(paper.report_time),cutoff=stamp(paper.data_cutoff);
 check(paper.schema_version==='v2'&&paper.report_kind==='live'&&paper.execution_mode==='research_only'&&
    t&&dayOf(t)===day&&t<=signed&&cutoff&&cutoff<=t&&Array.isArray(paper.sources)&&Array.isArray(paper.facts)&&
    paper.sources.length<=500&&paper.facts.length<=2000);
 const previous=priorSession(day),sources=new Map(),used=new Map();
 for(const r of paper.sources){
  check(typeof r?.id==='string'&&!sources.has(r.id));
  let url;try{url=new URL(r.url);}catch{}
  const type=url&&url.protocol==='https:'&&!url.port&&!url.password&&!url.username&&
   Object.hasOwn(vendor,url.hostname)&&r.type==='data_vendor'?vendor[url.hostname]:null;
  sources.set(r.id,{type,time:stamp(r.fetched_at)});
 }
 for(const item of paper.facts){
  if(!products.has(item?.code)||item.status!=='observed'||!Array.isArray(item.source_ids))continue;
  const etf=item.code==='510300',pct=item.metric==='return.index_daily_pct',history=item.metric==='price.daily_session_close';
  if(etf?item.method!=='fund_daily'||item.metric!=='price.close_vendor':
    item.method!=='index_daily'||(!pct&&!history&&item.metric!=='price.index_close_vendor'))continue;
  const refs=item.source_ids.map(k=>sources.get(k));
  if(!refs.some(r=>r?.type==='tushare'))continue;
  const at=stamp(item.as_of),price=item.value;
  check(at&&cnTime(at).endsWith('T15:00:00')&&dayOf(at)<=previous&&tradingDay(dayOf(at))===true&&
     refs.length>=1&&refs.length<=2&&new Set(refs.map(r=>r?.type)).size===refs.length&&
     refs.every(r=>r?.type&&r.time>=at&&r.time<=cutoff)&&item.unit===(etf?'CNY':pct?'percent':'index_point')&&
     Number.isFinite(price)&&(pct?Math.abs(price)<=100:price>0&&price<1e8));
  if(!history&&dayOf(at)!==previous)continue;
  const symbol=products.get(item.code),key=symbol+'-'+dayOf(at);
  if(!used.has(key))used.set(key,{symbol,day:dayOf(at)});
  const row=used.get(key),field=pct?'pct':'close';
  // No averaging. Reject contradictions even inside one signed-off report.
  check(row[field]==null||row[field]===price);
  row[field]=price;
  if(!pct){
   row.joint=!!row.joint||refs.some(r=>r.type==='sina');
   row.fetched=Math.max(row.fetched||0,refs.find(r=>r.type==='tushare').time);
  }
 }
 const points=Array.from(used.values()).filter(r=>Number.isFinite(r.close)).sort((a,b)=>a.day.localeCompare(b.day));
 check(points.length&&points.length<=180&&points.some(r=>r.day===previous));
 return {provider:'tushare',reportDay:day,day:previous,verified:signed,points};
}

let reader=null;
export function bindMorningCloses(fn){
 if(reader||typeof fn!=='function')throw Error('READER');
 reader=fn;
}
export async function readCloses(now){
 if(!reader)return null;
 const today=dayOf(now);
 const candidates=tradingDay(today)===true?[today,priorSession(today)]:[priorSession(today)];
 for(const day of candidates.filter(Boolean)){
  const result=await reader(day);
  if(result)return verifiedCloses(result.bytes,result.receipt,day,now);
 }
 return null;
}
