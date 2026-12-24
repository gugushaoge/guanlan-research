// A standalone public reference. Nothing here is a fallback bar for a primary feed.
import {cnTime,dayOf,phase,priorSession,slot,tickSize,tradingDay} from '../prototype/cn-market.js';

const marketCode=asset=>(asset.symbol[0]==='1'?'sh':'sz')+asset.code;
const positive=s=>typeof s==='string'&&/^\d+(\.\d+)?$/.test(s)&&+s>0&&+s<1e9?+s:null;
const quoteTime=s=>{
 if(!/^\d{14}$/.test(s))return null;
 const date=s.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/,'$1-$2-$3T$4:$5:$6');
 const t=Date.parse(date+'+08:00')/1000;
 return Number.isFinite(t)&&cnTime(t)===date?t:null;
};
function levels(row,a){
 const side=(first,sign)=>{
  const out=[];
  for(let i=first;i<first+10;i+=2){
    const price=positive(row[i]),size=positive(row[i+1]);
    if(!price||!size||!Number.isInteger(size)||Math.abs(Math.round(price/tickSize(a))*tickSize(a)-price)>.000001||
        out.length&&sign*(price-out.at(-1).price)<=0)return null;
    out.push({price,size});
  }
  return out;
 };
 const bid=side(9,-1),ask=side(19,1);
 return bid&&ask&&bid[0].price<ask[0].price?{bid,ask}:null;
}
export function parseReference(input,a,now){
 const key=marketCode(a),data=input?.data?.[key],q=data?.qt?.[key];
 const type=a.etf?'ETF':a.share?'GP-A':'ZS';
 if(input?.code!==0||!Array.isArray(data?.day)||!data.day.length||data.day.length>160||!Array.isArray(q)||
    q[0]!==(key.startsWith('sh')?'1':'51')||q[2]!==a.code||q[61]!==type||
    typeof q[1]!=='string'||!/^[^<>\p{C}]{1,36}$/u.test(q[1]))throw Error('IDENTITY');
 const today=dayOf(now),stamp=quoteTime(q[30]);
 if(!stamp||stamp>now+5||tradingDay(today)==null)throw Error('TIME');
 const previousDay=priorSession(today);
 const closed=today===dayOf(stamp)&&tradingDay(today)&&cnTime(now).slice(11)>='15:05'&&cnTime(stamp).slice(11)>='15:00';
 const bars=[];
 let last='';
 for(const row of data.day){
  const day=row?.[0];
  if(!Array.isArray(row)||typeof day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day)||day<=last||day>today||tradingDay(day)!==true)throw Error('DAY');
  last=day;
  if(day===today&&!closed)continue;
  const [open,close,high,low]=row.slice(1,5).map(positive);
  if(!open||!close||!high||!low||low>Math.min(open,close)||high<Math.max(open,close))throw Error('BARS');
  bars.push({day,open,close,high,low});
 }
 if(!bars.length)throw Error('EMPTY');
 const prior=bars.find(b=>b.day===previousDay),prev=positive(q[4]);
 const match=!!(dayOf(stamp)===today&&prior&&prev&&Math.abs(prev-prior.close)<tickSize(a)*.501);
 const active=['morning','afternoon'];
 const live=match&&active.includes(phase(now))&&phase(now)===phase(stamp)&&now>=stamp&&now-stamp<=180;
 const lastPrice=positive(q[3]),open=positive(q[5]),high=positive(q[33]),low=positive(q[34]);
 const current=live&&open&&lastPrice&&low&&high&&low<=Math.min(open,lastPrice)&&high>=Math.max(open,lastPrice)?lastPrice:null;
 return {provider:'tencent',symbol:a.symbol,name:q[1],stamp,checked:now,match,previousDay,previous:prior?.close??null,
   quotePrevious:dayOf(stamp)===today?prev:null,current,depth:current&&a.share?levels(q,a):null,bars:bars.slice(-61)};
}
// The minute endpoint includes a 09:30 opening print and can label the unfinished
// observation with the next minute. Keep source times, never infer OHLC or volume.
export function parseLine(input,asset,reference,now){
 const key=marketCode(asset),entry=input?.data?.[key],q=entry?.qt?.[key];
 const records=entry?.data?.data,day=dayOf(now);
 if(!reference?.match||reference.symbol!==asset.symbol||reference.provider!=='tencent'||
    input?.code!==0||!Array.isArray(records)||!records.length||records.length>(asset.share?271:245)||
    entry.data.date!==day.replaceAll('-','')||tradingDay(day)!==true||
    !Array.isArray(q)||q[0]!==(key.startsWith('sh')?'1':'51')||q[2]!==asset.code||
    q[1]!==reference.name||q[61]!==(asset.etf?'ETF':asset.share?'GP-A':'ZS')||
    !positive(q[4])||Math.abs(positive(q[4])-reference.previous)>tickSize(asset)*.501)throw Error('TRACE_ID');
 const stamp=quoteTime(q[30]),low=positive(q[34]),high=positive(q[33]);
 if(!stamp||stamp>now+5||dayOf(stamp)!==day||!low||!high||high<low)throw Error('TRACE_STAMP');
 const midnight=Date.parse(day+'T00:00:00+08:00')/1000,points=[];
 // The provider appends fixed-price observations for shares and ETFs.
 // Report only completed labels, never extend the regular-session series.
 const close=midnight+15*3600,through=Math.min(now,stamp);
 const dayBar=reference.bars?.find(b=>b.day===day);
 let last=0,afterHours=null;
 for(const row of records){
  const m=typeof row==='string'&&row.match(/^(\d\d)(\d\d) (\d+(?:\.\d+)?)(?: [0-9.]+){1,4}$/);
  if(!m||Number(m[2])>=60)throw Error('TRACE_FORMAT');
  const time=midnight+Number(m[1])*3600+Number(m[2])*60;
  const value=positive(m[3]),index=slot(time-60);
  if(time<=last||!value)throw Error('TRACE_ORDER');
  last=time;
  if(time>close){
   if(!asset.share||through<close+300||time<close+300||time>close+1800||time>through+60)throw Error('TRACE_SESSION');
   if(time>through)continue;
   const final=points.at(-1);
   if(final?.time!==close||value!==final.value||dayBar&&dayBar.close!==value)throw Error('TRACE_CLOSE');
   afterHours={count:(afterHours?.count??0)+1,last:time};
   continue;
  }
  if(index===null||time>through)continue;
  if(value<low-.00001||value>high+.00001||
     Math.abs(value-Math.round(value/tickSize(asset))*tickSize(asset))>1e-6)throw Error('TRACE_VALUE');
  points.push({time,value,index});
 }
 if(!points.length)throw Error('TRACE_EMPTY');
 return {stamp,day,points,...(afterHours&&{afterHours})};
}
export async function referenceData(asset,now,read,withTrace=true){
 const url='https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param='+marketCode(asset)+',day,,,100,';
 const active=withTrace&&tradingDay(dayOf(now))===true&&cnTime(now).slice(11)>='09:31';
 const path='https://web.ifzq.gtimg.cn/appstock/app/minute/query?code='+marketCode(asset);
 const [bytes,trace]=await Promise.all([read(url,'gb18030'),active?read(path,'gb18030').catch(()=>null):null]);
 const reference=parseReference(JSON.parse(bytes),asset,now);
 if(trace)try{reference.intraday=parseLine(JSON.parse(trace),asset,reference,now);}catch{/* Independent optional trace. Keep the valid daily data. */}
 return reference;
}
