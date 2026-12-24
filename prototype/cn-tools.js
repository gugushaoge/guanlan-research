import {cnTime,dayOf,indices,matchingBars,percent,phase,price,tickSize,priorSession,slot,tradingDay} from './cn-market.js';

export const benchmarks=indices.slice(0,4);
export const validAverages=a=>Array.isArray(a)&&a.length===2&&a.every(Number.isInteger)&&a[0]>=2&&a[0]<a[1]&&a[1]<=60;
export const quoteFields=['gap','swing','position','amount','fromHigh','fromLow'];
export function displayOptions(v){
 const select=(k,values)=>values.includes(v?.[k])?v[k]:values[0];
 const fields=quoteFields.filter(k=>Array.isArray(v?.fields)&&v.fields.includes(k));
 return {
   layout:select('layout',['broker','focus']),group:select('group',['all','watch','core','share']),
   order:select('order',['default','priority','rise','fall','swing']),
   column:select('column',['trend','swing','time','previous','amount']),
   averages:validAverages(v?.averages)?v.averages.slice():[5,20],
   fields:fields.length?fields:quoteFields.slice(0,4),
   ma:v?.ma!==false,volume:v?.volume!==false
 };
}

export function quoteMetrics(s){
 if(!s?.valid||!(s.previous>0))return {};
 const {open,close,high,low}=s.last;
 const range=high-low;
 return {
   gap:100*(open/s.previous-1),swing:range*100/s.previous,
   position:range>0?100*(close-low)/range:null,
   fromHigh:100*(close/high-1),fromLow:100*(close/low-1),
   amount:s.asset.share?s.amount:null
 };
}
export function formatAmount(value,en){
 if(!Number.isFinite(value)||value<0)return '—';
 const [scale,unit]=en?(value>=1e9?[1e9,'B']:value>=1e6?[1e6,'M']:[1,'']):
   value>=1e8?[1e8,'亿']:value>=1e4?[1e4,'万']:[1,''];
 return (en?'¥':'')+(value/scale).toFixed(2)+unit;
}
export function inGroup(a,level,mode){
 return mode==='share'?!!a.share:mode==='watch'?level>=1:mode==='core'?level===3:true;
}
// The DOM and keyboard order must agree. Preserve stable positions on ties
// and keep other sessions and unchecked values out of the ranking.
export function rankRows(items,snaps,level,order,day){
 const score=a=>{
   if(order==='default')return 0;
   if(order==='priority')return -level(a);
   const s=snaps.get(a.id);
   if(!s?.valid||s.day!==day)return Infinity;
   return order==='swing'?-quoteMetrics(s).swing:order==='fall'?s.pct:-s.pct;
 };
 return [...items].sort((a,b)=>Number(!!a.share)-Number(!!b.share)||score(a)-score(b));
}
export function quotePage(a){
 if(!/^[01]\.\d{6}$/.test(a?.symbol))return null;
 return 'https://quote.eastmoney.com/'+(a.symbol[0]==='1'?'sh':'sz')+a.symbol.slice(2)+'.html';
}

const active=new Set(['morning','afternoon','closing']);
function checkedWindow(s,now){
 if(!s?.valid||!s.verified||s.delayed||!Number.isSafeInteger(s.quoteTime)||s.quoteTime>now+5||
    dayOf(s.quoteTime)!==s.day)return false;
 const p=phase(now),today=dayOf(now);
 if(s.closed){
   return s.day===today||(['before','auction','gap','holiday'].includes(p)&&s.day===priorSession(today));
 }
 if(s.day!==today)return false;
 if(active.has(p))return now-s.quoteTime<=180;
 return p==='lunch'&&cnTime(s.quoteTime).slice(11)>='11:30';
}
// Quote and bar endpoints may have different delays. A minute starts at its
// timestamp and cannot be compared before its end on BOTH instruments.
export function minuteWindow(s,reply,now=Math.floor(Date.now()/1000)){
 const bars=matchingBars(s.asset,s,reply,'1m'),q=reply.quote;
 if(!checkedWindow(s,now)||!reply.source.priceBasis.verified||reply.delay?.status==='delayed'||
    q?.timeMeaning!=='source_update'||!Number.isSafeInteger(q.time)||q.time<=0||q.time>now+5||
    dayOf(q.time)!==s.day||q.provider&&q.provider!=='eastmoney'||!Number.isFinite(q.price)||q.price<=0||
    s.closed&&Math.abs(q.price-s.last.close)>tickSize(s.asset)*.501)throw Error('TIME');
 const at=reply.fetchedAt??Math.floor((reply.receivedAt??now*1000)/1000);
 if(!Number.isSafeInteger(at)||at<=0||at>now+5)throw Error('TIME');
 const end=Math.min(now,at,q.time,s.quoteTime);
 if(!s.closed&&active.has(phase(now))&&now-end>180)throw Error('TIME');
 const completed=bars.filter(b=>b.time+60<=end);
 if(!completed.length||s.closed&&slot(completed.at(-1).time)!==239)throw Error('TIME');
 return {s,end,completed};
}
export function compareMinutes(a,b,now=Math.floor(Date.now()/1000)){
 const left=a?.s,right=b?.s;
 if(!checkedWindow(left,now)||!checkedWindow(right,now)||left.day!==right.day||left.closed!==right.closed||
    left.asset.symbol===right.asset.symbol||!benchmarks.some(x=>x.id===right.asset.id&&x.symbol===right.asset.symbol))throw Error('PAIR');
 const until=Math.min(a.end,b.end,now);
 const points=b.completed.filter(x=>x.time+60<=until).map(x=>[x.time,x.close]);
 const actual=new Set(a.completed.map(row=>row.time));
 if(!points.some(([time])=>actual.has(time)))throw Error('EMPTY');
 return {symbol:right.asset.symbol,previous:right.previous,quote:right.quoteTime,until,last:right.last.close,points};
}
export function relativeAt(bar,previous,compare){
 if(!bar||!compare||bar.time+60>compare.until)return null;
 const right=compare.points.find(([time])=>time===bar.time);
 if(!right)return null;
 const primary=(bar.close/previous-1)*100,benchmark=(right[1]/compare.previous-1)*100;
 return {primary,benchmark,difference:primary-benchmark};
}
export function relativeText(bar,previous,compare,t){
 if(!compare)return '';
 const a=benchmarks.find(x=>x.symbol===compare.symbol);
 const label=t(a.name,a.en);
 const d=relativeAt(bar,previous,compare);
 if(!d)return label+'  ·  '+t('该分钟缺柱或未收齐','Missing or unfinished minute');
 const n=Number(d.difference.toFixed(2));
 return cnTime(bar.time).slice(11,16)+'   '+t('分钟收盘 ','1m close ')+percent(d.primary)+'   '+label+' '+percent(d.benchmark)+
   '   '+t('差 ','Gap ')+(n>0?'+':'')+n.toFixed(2)+t(' 个百分点',' pp');
}

function expectedDaily(start,end){
 const diff=(end-start)/86400;
 if(!Number.isInteger(diff)||diff<1||diff>730)return null;
 let count=0;
 for(let i=0;i<=diff;i++){
   const open=tradingDay(dayOf(start+i*86400));
   if(open===null)return null;
   if(open)count++;
 }
 return count;
}
// Endpoints are closes. Extrema include both endpoint bars. Never label a
// sample as complete if trading-day coverage cannot be established.
export function measurement(bars,tf,times){
 if(!['1m','1d'].includes(tf)||times?.length!==2)return null;
 const [a,b]=times;
 const i=bars.findIndex(x=>x.time===a),j=bars.findIndex(x=>x.time===b);
 if(i<0||j<=i||tf==='1m'&&dayOf(a)!==dayOf(b))return null;
 const rows=bars.slice(i,j+1),start=rows[0].close,end=rows.at(-1).close;
 if(tf==='1m'&&rows.some(r=>slot(r.time)==null))return null;
 const expected=tf==='1m'?slot(b)-slot(a)+1:expectedDaily(a,b);
 const high=Math.max(...rows.map(r=>r.high)),low=Math.min(...rows.map(r=>r.low));
 return {a,b,start,end,high,low,change:(end/start-1)*100,delta:end-start,observed:rows.length,expected};
}
export function measureText(m,tf,t,asset){
 if(!m)return '';
 const stamp=time=>tf==='1m'?cnTime(time).slice(11,16):dayOf(time);
 const observed=m.observed+'/'+(m.expected??'?')+t(' 根',' bars');
 const basis=tf==='1m'?t('分钟收盘 ','1m closes '):t('日收盘 ','Daily closes ');
 return basis+stamp(m.a)+' → '+stamp(m.b)+'    '+price(m.start,asset)+' → '+price(m.end,asset)+'    '+percent(m.change)+
   '    '+t('高 ','H ')+price(m.high,asset)+'    '+t('低 ','L ')+price(m.low,asset)+'    '+observed+
   (m.expected===m.observed?'':t(' · 极值仅含已有柱',' · observed values only'));
}
