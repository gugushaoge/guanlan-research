import {accountStorage,flushAccountStorage} from './account-storage.js';
import {vaultSession} from './vault-session.js';
import {dayOf,indices,phase,precision,shareFor} from './cn-market.js';

const storageKey='research.cn.private.v1';
const days=new Set(['morning','afternoon','closing']);
const assetFor=symbol=>indices.find(a=>a.symbol===symbol)||shareFor(symbol);
function number(value,digits,max){
 if(value==null||value==='')return null;
 const text=String(value).trim();
 const n=Number(text);
 if(!/^\d+(\.\d+)?$/.test(text)||(text.split('.')[1]||'').length>digits||!Number.isFinite(n)||n<=0||n>max)throw Error('RANGE');
 return n;
}
export function holding(asset,row={}){
 if(!asset||assetFor(asset.symbol)?.id!==asset.id)throw Error('ASSET');
 const cost=number(row.cost,6,1e7),quantity=number(row.quantity,0,1e10);
 if(!asset.share&&(cost||quantity)||quantity&&!cost)throw Error('COST');
 const upper=number(row.upper,precision(asset),1e7),lower=number(row.lower,precision(asset),1e7);
 if(upper&&lower&&upper<=lower)throw Error('ORDER');
 const note=String(row.note||'').trim();
 if(note.length>320)throw Error('NOTE');
 const hits={};
 for(const direction of ['upper','lower']){
  const hit=row.hits?.[direction],mark=direction==='upper'?upper:lower;
  if(!mark||hit?.mark!==mark||!Number.isSafeInteger(hit.time)||hit.time<1||hit.time>253402214399||
     !Number.isFinite(hit.price)||hit.price<=0||(direction==='upper'?hit.price<mark:hit.price>mark))continue;
  hits[direction]={mark,time:hit.time,price:hit.price};
 }
 return {cost,quantity,upper,lower,note,hits};
}
export function positionValue(s,row){
 if(!s?.valid||!s.verified||!s.asset.share||!row?.cost||!Number.isFinite(s.last?.close))return null;
 const diff=s.last.close-row.cost;
 return {diff,pct:diff/row.cost*100,total:row.quantity?diff*row.quantity:null};
}
export function triggerPosition(s,row,now=Math.floor(Date.now()/1000)){
 if(!row||!s?.valid||!s.verified||s.closed||s.delayed||!Number.isSafeInteger(s.quoteTime)||
   s.quoteTime>now||now-s.quoteTime>180||s.day!==dayOf(now)||s.day!==dayOf(s.quoteTime)||
   !days.has(phase(now))||phase(now)!==phase(s.quoteTime)||!Number.isFinite(s.last?.close)||s.last.close<=0)return null;
 const price=s.last.close;
 const side=row.upper&&price>=row.upper?'upper':row.lower&&price<=row.lower?'lower':null;
 if(!side)return null;
 const last=row.hits?.[side];
 if(last?.mark===row[side]&&dayOf(last.time)===s.day)return null;
 const hit={mark:row[side],time:s.quoteTime,price};
 return {side,hit,record:holding(s.asset,{...row,hits:{...row.hits,[side]:hit}})};
}
// This key is never a synchronized drawing, priority, instrument, or /api/alerts record.
// Do not open the plaintext fallback when there is no unlocked vault.
export function privateBook({session=vaultSession,storage=accountStorage,flush=flushAccountStorage}={}){
 const owner=session(),records=new Map();
 let disposed=false,broken=false;
 const active=()=>!disposed&&!!owner&&owner===session();
 if(active()){
   try{
     const raw=JSON.parse(storage.getItem(storageKey)||'{}');
     if(!raw||Array.isArray(raw)||typeof raw!=='object')throw Error('INVALID');
     for(const [key,r] of Object.entries(raw)){
       const a=assetFor(key);
       if(!a||a.symbol!==key||!r||typeof r!=='object'||Array.isArray(r))throw Error('RECORD');
       records.set(key,holding(a,r));
     }
   }catch{broken=true;records.clear();}
 }
 function get(a){return active()?records.get(a?.symbol):undefined;}
 function commit(a,row){
   if(!active()||broken)throw Error('LOCKED');
   const value=holding(a,row);
   if(value.cost||value.upper||value.lower||value.note)records.set(a.symbol,value);
   else records.delete(a.symbol);
   storage.setItem(storageKey,JSON.stringify(Object.fromEntries(records)));
 }
 return {
   active:()=>active()&&!broken,
   get,entries:()=>active()?[...records.entries()]:[],
   async save(a,row){
     commit(a,{...row,hits:get(a)?.hits});
     await flush();
     if(!active())throw Error('LOCKED');
   },
   async check(s,now){
     if(!active()||broken)return null;
     const result=triggerPosition(s,get(s?.asset),now);
     if(!result)return null;
     commit(s.asset,result.record);
     await flush();
     return active()?result:null;
   },
   destroy(){disposed=true;records.clear();}
 };
}
