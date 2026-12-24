// Selected public feeds only. No account data, redirects, cookies, arbitrary URLs or article bodies.
import {cnTime,dayOf,indices,priorSession,shareFor,tradingDay} from '../prototype/cn-market.js';
import {supplement} from './cn-supplements.mjs';
import {referenceData} from './cn-reference.mjs';
import {cleanEvent} from '../prototype/cn-events.js';
const cache=new Map();
const rawTime=s=>{
 if(typeof s!=='string'||!/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(s))return 0;
 const time=Date.parse(s.replace(' ','T')+'+08:00')/1000;
 return Number.isFinite(time)&&cnTime(time).replace('T',' ')===s?time:0;
};
const plain=s=>typeof s==='string'?s.replace(/<[^>]{1,500}>/g,' ').replace(/&(?:amp;)*nbsp;|&#160;|\s+/g,' ').replace(/&amp;/g,'&').trim():'';
export function parseWire(source,data,asset,now){
 const output=[];
 const keep=(title,date,url)=>{
  const row=cleanEvent({source,title:plain(title),time:rawTime(date),url,...(source==='notice'?{symbol:asset.symbol}:{})},now);
  if(row)output.push(row);
 };
 if(source==='east'){
  const list=data?.data?.fastNewsList;
  if(!Array.isArray(list))throw Error('WIRE');
  for(const n of list.slice(0,100)){
   if(!/^\d{18}$/.test(n?.code))continue;
   keep(n.title,n.showTime,'https://finance.eastmoney.com/a/'+n.code+'.html');
  }
 }else if(source==='sina'){
  const list=data?.result?.data?.feed?.list;
  if(!Array.isArray(list))throw Error('WIRE');
  for(const n of list.slice(0,100)){
   const title=plain(n?.rich_text).match(/^【([^】]{3,100})】/u)?.[1];
   if(!title||typeof n.docurl!=='string'||n.update_time&&n.update_time!==n.create_time)continue;
   keep(title,n.create_time,n.docurl.split('?')[0]);
  }
 }else if(source==='notice'){
  const list=data?.data?.list;
  if(!Array.isArray(list)||!asset?.share||asset.etf)throw Error('NOTICE');
  for(const n of list.slice(0,12)){
   if(!Array.isArray(n?.codes)||!n.codes.some(c=>c?.stock_code===asset.code&&String(c.market_code)===asset.symbol[0])||
     !/^AN\d{18}$/.test(n.art_code)||typeof n.display_time!=='string')continue;
   keep(n.title,n.display_time.replace(/:\d{3}$/,''),'https://data.eastmoney.com/notices/detail/'+asset.code+'/'+n.art_code+'.html');
  }
 }
 return output;
}
export function parseGoldNav(html,now){
 const dates=[...new Set([...html.matchAll(/\bfundDate\s*=\s*"(\d{4}-\d\d-\d\d)"/g)].map(m=>m[1]))];
 const codes=[...new Set([...html.matchAll(/\bfundCode\s*=\s*"(\d{6})"/g)].map(m=>m[1]))];
 const items=[...html.matchAll(/最新净值（(\d\d-\d\d)）\s*<b>(\d{1,5}\.\d{4})<\/b>/g)];
 // Allocation charts on this page have their own independent quarter-end fundDate.
 const pair=html.match(/>日期<\/span>\s*<br\s*\/?>\s*<span>(\d{4}-\d\d-\d\d)<\/span>\s*<\/li>\s*<li[^>]*>\s*<span[^>]*>单位净值<\/span>\s*<br\s*\/?>\s*<span>(\d{1,5}\.\d{4})<\/span>/);
 const day=pair?.[1],val=Number(pair?.[2]);
 if(codes.length!==1||codes[0]!=='518880'||!dates.includes(day)||day>dayOf(now)||tradingDay(day)!==true||
    !items.length||items.some(m=>m[1]!==day.slice(5)||Number(m[2])!==val)||!(val>0))throw Error('NAV');
 return {symbol:'1.518880',day,value:val,source:'huaan'};
}
async function read(url,encoding='utf-8'){
 const r=await fetch(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(6500),headers:{'User-Agent':'Mozilla/5.0'}});
 if(!r.ok||!r.body)throw Error('SOURCE');
 const reader=r.body.getReader(),data=[];
 let bytes=0;
 while(true){
  const {done,value}=await reader.read();
  if(done)break;
  bytes+=value.length;
  if(bytes>1800000){await reader.cancel();throw Error('LIMIT');}
  data.push(value);
 }
 return new TextDecoder(encoding,{fatal:true}).decode(Buffer.concat(data));
}
async function cached(url,ttl,parse,encoding){
 const now=Date.now(),prev=cache.get(url);
 if(prev&&prev.until>now)return prev.result;
 if(cache.size>=96)cache.delete(cache.keys().next().value);
 const entry={until:now+ttl,result:read(url,encoding).then(parse)};
 cache.set(url,entry);
 try{return await entry.result;}catch(error){entry.until=now+20000;throw error;}
}
const east='https://np-listapi.eastmoney.com/comm/web/getFastNewsList?client=web&biz=web_724&fastColumn=102&pageSize=100&sortEnd=';
const sina='https://zhibo.sina.com.cn/api/zhibo/feed?zhibo_id=152&page=1&page_size=100';
const notices='https://np-anotice-stock.eastmoney.com/api/security/ann?sr=-1&page_size=12&page_index=1&ann_type=A&stock_list=';
const gold='https://www.huaan.com.cn/funds/518880/index.shtml';
export async function researchData(params,now=Math.floor(Date.now()/1000)){
 const symbol=params.get('symbol'),day=params.get('day'),mode=params.get('mode');
 const asset=indices.find(a=>a.symbol===symbol)||shareFor(symbol),today=dayOf(now);
 if(!asset||asset.symbol!==symbol||params.size!==3||!['news','nav','reference','delayed','five','pcf','archive'].includes(mode)||
    !/^\d{4}-\d\d-\d\d$/.test(day)||tradingDay(day)!==true||![today,priorSession(today)].includes(day))return null;
 if(mode==='archive'){
  if(symbol!=='1.000300'||day!==(tradingDay(today)?today:priorSession(today)))return null;
  const {readCloses}=await import('./cn-archive.mjs');
  const archive=await readCloses(now);
  return archive?{ok:true,day,symbol,archive}:{ok:false};
 }
 if(['delayed','five','pcf'].includes(mode)){
  const raw=(url,ttl,enc)=>cached(url,ttl,text=>text,enc);
  const verifyDaily=()=>referenceData(asset,now,(url,enc)=>raw(url,25000,enc),false);
  const data=await supplement(mode,asset,day,now,raw,verifyDaily);
  return data?{ok:true,day,symbol,...data}:null;
 }
 if(mode==='reference'){
  const reference=await referenceData(asset,now,(url,enc)=>cached(url,25000,text=>text,enc));
  return {ok:true,symbol,day,reference};
 }
 if(mode==='nav'){
  if(symbol!=='1.518880')return null;
  const nav=await cached(gold,300000,s=>parseGoldNav(s,now));
  return {ok:true,day,symbol,nav,checked:now};
 }
 const feeds=[];
 const push=(source,url,ttl=60000)=>feeds.push({source,request:cached(url,ttl,s=>parseWire(source,JSON.parse(s),asset,now))});
 push('east',east+'&req_trace=');
 push('sina',sina);
 if(asset.share&&!asset.etf)push('notice',notices+asset.code,180000);
 // Bounded independent samples around the two continuous sessions. Never claim full coverage.
 for(const stop of ['10:00','11:30','13:45','15:00']){
  const end=Date.parse(day+'T'+stop+':00+08:00');
  if(end<=now*1000)push('east',east+end*1000+'&req_trace=',1800000);
 }
 const sets=await Promise.allSettled(feeds.map(f=>f.request));
 const rows=new Map(),missing=new Set();
 sets.forEach((result,i)=>{
   if(result.status==='rejected'){missing.add(feeds[i].source);return;}
   for(const row of result.value)rows.set(row.url,row);
 });
 return {ok:sets.some(r=>r.status==='fulfilled'),day,symbol,checked:now,missing:[...missing],items:[...rows.values()].slice(0,600)};
}
