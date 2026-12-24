import {cnTime,dayOf,percent,price,priorSession,slot,tradingDay} from './cn-market.js';

// Only public display fields cross the boundary. Article text is always plain text.
export const publicSources=Object.freeze({
 east:['东方财富快讯','Eastmoney wire'],sina:['新浪财经','Sina Finance'],notice:['东方财富公告','Eastmoney disclosures']
});
export const eventMinute=time=>Math.floor(time/60)*60;
const knownUrl={
 east:/^https:\/\/finance\.eastmoney\.com\/a\/\d{18}\.html$/,
 sina:/^https:\/\/finance\.sina\.cn\/7x24\/\d{4}-\d\d-\d\d\/detail-[a-z0-9]{10,30}\.d\.html$/,
 notice:/^https:\/\/data\.eastmoney\.com\/notices\/detail\/\d{6}\/AN\d{18}\.html$/
};
export function cleanEvent(item,now=Date.now()/1000){
 const {source,time,title,url,symbol}=item||{};
 if(!Object.hasOwn(knownUrl,source)||!Number.isSafeInteger(time)||time<1577808000||time>now||
    typeof title!=='string'||title.length<3||title.length>120||/[\p{C}<>]/u.test(title)||
    typeof url!=='string'||!knownUrl[source].test(url))return null;
 const day=dayOf(time);
 if(source==='sina'&&!url.includes('/'+day+'/')||source==='east'&&!url.includes('/'+day.replaceAll('-',''))||
    source==='notice'&&(!/^[01]\.\d{6}$/.test(symbol)||!url.includes('/'+symbol.slice(2)+'/')))return null;
 return {source,time,title,url,...(source==='notice'?{symbol}:{})};
}
export function relation(item,asset,name=''){
 if(item.source==='notice')return item.symbol===asset.symbol?'issuer':null;
 const text=item.title;
 if(text.includes(asset.code)||name.length>=3&&!name.includes(asset.code)&&text.includes(name))return 'mention';
 if(asset.code==='518880'&&/黄金|金价|贵金属|沪金|纽约金|金交所|现货金/.test(text))return 'topic';
 return /沪深|上证|沪指|深成指|创业板|大盘|两市|沪市|科创|A股|股指|人民币|央行|美联储|交易所|证监会|经济数据|国家统计局|PMI|CPI|PPI|利率|美债|ETF/.test(text)?'market':'other';
}
export function prepareEvents(data,asset,name,now=Date.now()/1000){
 const seen=new Set(),rows=[];
 for(const raw of Array.isArray(data)?data.slice(0,600):[]){
   const item=cleanEvent(raw,now);
   if(!item||seen.has(item.url)||now-item.time>86400*370)continue;
   const group=relation(item,asset,name);
   if(!group)continue;
   seen.add(item.url);rows.push({...item,group});
 }
 return rows.sort((a,b)=>b.time-a.time);
}
export function anchorEvent(item,bars,tf){
 if(!item||!['1m','1d'].includes(tf))return -1;
 const minute=eventMinute(item.time);
 return tf==='1d'?bars.findIndex(b=>dayOf(b.time)===dayOf(minute)):
  slot(minute)===null?-1:bars.findIndex(b=>b.time===minute);
}
export function eventStudy(item,window,compare=null){
 if(!window?.s?.valid||!window.s.verified||!Number.isSafeInteger(item?.time))return null;
 return minuteReaction(item,window.s.day,window.completed,window.end,compare);
}
// Independent chart observations never create a verified primary snapshot or a public handoff.
export function minuteReaction(item,session,completed,until,compare=null){
 if(!Number.isSafeInteger(item?.time)||!Array.isArray(completed)||!Number.isFinite(until))return null;
 const start=eventMinute(item.time),day=dayOf(start);
 if(day!==session||slot(start)===null||tradingDay(day)!==true)return null;
 const rows=new Map(completed.filter(b=>b.time+60<=until&&dayOf(b.time)===day&&
   slot(b.time)!==null&&Number.isFinite(b.close)&&b.close>0).map(b=>[b.time,b]));
 // No bridging a midday break, pad, future bar, prior session, or missing minute.
 const base=rows.get(start-60);
 if(!base)return null;
 const refs=new Map(compare?.points||[]);
 const before=Array.from({length:5},(_,i)=>rows.get(start-60*(i+1))?.volume);
 const mean=before.every(x=>Number.isFinite(x)&&x>=0)?before.reduce((a,b)=>a+b,0)/5:null;
 const results=[1,5,15].map(size=>{
   const end=start+size*60;
   const times=Array.from({length:size},(_,i)=>start+i*60);
   if(times.some(t=>!rows.has(t)))return {size,end,available:false};
   const bar=rows.get(end-60),change=(bar.close/base.close-1)*100;
   const paired=compare&&end<=compare.until&&[start-60,...times].every(t=>Number.isFinite(refs.get(t))&&refs.get(t)>0);
   const excess=paired?change-(refs.get(bar.time)/refs.get(start-60)-1)*100:null;
   const vols=times.map(t=>rows.get(t).volume);
   const volumeRatio=mean>0&&vols.every(x=>Number.isFinite(x)&&x>=0)?vols.reduce((x,y)=>x+y,0)/size/mean:null;
   return {size,end,available:true,price:bar.close,change,excess,volumeRatio};
 });
 const trace=[];
 for(let i=-5;i<15;i++){
   const bar=rows.get(start+i*60);
   trace.push(bar?{time:bar.time,change:(bar.close/base.close-1)*100}:null);
 }
 return {start,base:base.close,results,trace};
}
// Build the text from the verified wire item and the public minute window.
// Do not serialize a chart, a note, a watch object, account settings, or an AI payload.
export function publicBrief(item,window,t){
 const clean=cleanEvent(item);
 if(!clean)throw Error('INVALID_ARTICLE');
 const lines=[t('公开资讯 · 供核对','Public news for review'),clean.title,
  t(...publicSources[clean.source])+' · '+cnTime(clean.time).replace('T',' ')+' UTC+8',clean.url];
 const study=eventStudy(clean,window);
 if(study?.results.some(x=>x.available)){
   const a=window.s.asset;
   if(!/^[01]\.\d{6}$/.test(a.symbol)||clean.symbol&&a.symbol!==clean.symbol)throw Error('SYMBOL');
   lines.push(t('东方财富 · ','Eastmoney · ')+(a.symbol[0]==='1'?'SH':'SZ')+a.symbol.slice(2)+
     t(' · 发布前一分钟收盘 ',' · Prior minute close ')+price(study.base,a));
   lines.push(t('含发布分钟，按完整分钟柱计算','Complete bars including the publication minute')+' · '+
     study.results.filter(r=>r.available).map(r=>r.size+t(' 柱 ',' bars ')+percent(r.change)).join(' / '));
 }
 lines.push(t('按来源发布时间对齐。时间相近不能证明因果。','Aligned by publication time. Timing cannot establish causation.'));
 return lines.join('\n');
}

function ema(list,length){
 const k=2/(length+1);
 let last=list[0];
 return list.map(v=>last+=k*(v-last));
}
// Daily factors use completed consecutive sessions. Today's partial candle is excluded.
export function factorStudy(s){
 if(!s?.verified||!s.valid||!Array.isArray(s.bars))return null;
 const bars=s.closed?s.bars:s.bars.slice(0,-1);
 const tail=[];
 for(let i=bars.length-1;i>=0&&tail.length<120;i--){
   const b=bars[i],day=dayOf(b.time);
   if(tradingDay(day)!==true||tail.length&&day!==priorSession(dayOf(tail[0].time))||!Number.isFinite(b.close)||b.close<=0)break;
   if(tail.length===0&&day!==(s.closed?s.day:priorSession(s.day)))break;
   if(s.asset.share&&s.actions?.some(d=>d>day&&d<=dayOf(bars.at(-1).time)))break;
   tail.unshift(b);
 }
 if(tail.length<5)return null;
 const c=tail.map(b=>b.close),last=c.at(-1);
 const periods=[5,20,60].map(n=>{
   const a=c.slice(-n);
   if(a.length<n)return {n};
   const peak=Math.max(...a);
   return {n,ma:a.reduce((s,v)=>s+v,0)/n,change:c.length>n?(last/c.at(-n-1)-1)*100:null,belowPeak:(last/peak-1)*100};
 });
 const [a,b,d]=periods.map(p=>p.ma);
 const alignment=d==null?null:a>b&&b>d?'up':a<b&&b<d?'down':'mixed';
 let macd=null;
 if(c.length>=60){
   const fast=ema(c,12),slow=ema(c,26),diff=fast.map((v,i)=>v-slow[i]),signal=ema(diff,9),hist=diff.map((v,i)=>2*(v-signal[i]));
   const cross=hist.at(-1)>0&&hist.at(-2)<=0?'up':hist.at(-1)<0&&hist.at(-2)>=0?'down':null;
   macd={diff:diff.at(-1),signal:signal.at(-1),hist:hist.at(-1),cross};
 }
 return {day:dayOf(tail.at(-1).time),periods,macd,alignment,count:c.length,closes:c.slice(-61)};
}

// The screen counts unique event minutes. Multiple headlines in one minute are
// retained as references, never counted as independent observations.
export function screenEvents(rows,win,compare,rule){
 const {size,move,minVolume,direction}=rule||{};
 if(![1,5,15].includes(size)||!Number.isFinite(move)||move<0||move>100||
    !Number.isFinite(minVolume)||minVolume<0||minVolume>1000||!['both','up','down'].includes(direction))throw Error('RULE');
 const unique=new Map();
 if(win?.s?.day)for(const item of rows){
   if(!Number.isSafeInteger(item.time)||dayOf(item.time)!==win.s.day)continue;
   const minute=eventMinute(item.time);
   if(slot(minute)===null)continue;
   if(!unique.has(minute))unique.set(minute,[]);
   unique.get(minute).push(item);
 }
 const hits=[];
 let evaluated=0;
 for(const [minute,items] of unique){
   const study=eventStudy(items[0],win,compare);
   const result=study?.results.find(r=>r.size===size);
   if(!result?.available||minVolume>0&&!Number.isFinite(result.volumeRatio))continue;
   evaluated++;
   if(Math.abs(result.change)+1e-9<move||minVolume>0&&result.volumeRatio<minVolume||
     direction==='up'&&result.change<=0||direction==='down'&&result.change>=0)continue;
   hits.push({minute,items,result});
 }
 hits.sort((a,b)=>Math.abs(b.result.change)-Math.abs(a.result.change)||b.minute-a.minute);
 return {sample:unique.size,evaluated,hits};
}
