import {publicAsset} from './market-symbols.js';
export const indices=Object.freeze([
  ['1.000300','沪深300','CSI 300','hs300'],['1.000001','上证指数','SSE Composite','szzs'],
  ['0.399001','深证成指','SZSE Component','szcz'],['0.399006','创业板指','ChiNext','cybz'],
  ['1.000688','科创50','STAR 50','kc50'],['1.000905','中证500','CSI 500','zz500'],
  ['1.000852','中证1000','CSI 1000','zz1000'],['1.000016','上证50','SSE 50','sz50']
].map(([symbol,name,en,alias])=>Object.freeze({symbol,name,en,alias,code:symbol.slice(2),id:symbol==='1.000300'?'sh':publicAsset('eastmoney',symbol).id})));
export const cnTime=seconds=>new Date(seconds*1000+28800000).toISOString().slice(0,19);
export const dayOf=seconds=>cnTime(seconds).slice(0,10);
const clock=s=>cnTime(s).slice(11,16);
// Confirmed SSE and SZSE notices only. Unknown future calendars cannot arm alerts.
const closures={
 2026:[[101,103],[215,223],[404,406],[501,505],[619,621],[925,927],[1001,1007]],
 2027:[[101,103],[205,213],[403,405],[501,505],[609,609],[915,915],[1001,1007]]
};
export function tradingDay(day){
 const dt=new Date(day+'T00:00:00Z');
 if(!Number.isFinite(+dt)||dt.toISOString().slice(0,10)!==day)return null;
 if([0,6].includes(dt.getUTCDay()))return false;
 const calendar=closures[dt.getUTCFullYear()];
 if(!calendar)return null;
 const date=(dt.getUTCMonth()+1)*100+dt.getUTCDate();
 return !calendar.some(([l,r])=>l<=date&&date<=r);
}
function adjacentSession(day,direction){
 if(tradingDay(day)===null)return null;
 let date=Date.parse(day+'T00:00:00Z');
 for(let i=0;i<20&&Number.isFinite(date);i++){
  date+=direction*86400000;
  const d=new Date(date).toISOString().slice(0,10),state=tradingDay(d);
  if(state===null)return null;
  if(state)return d;
 }
 return null;
}
export const priorSession=day=>adjacentSession(day,-1);
export const nextSession=day=>adjacentSession(day,1);
export function phase(now=Date.now()/1000){
 const today=tradingDay(dayOf(now)),hm=clock(now);
 if(today===null)return 'unverified';
 if(!today)return 'holiday';
 return hm<'09:15'?'before':hm<'09:25'?'auction':hm<'09:30'?'gap':hm<'11:30'?'morning':
     hm<'13:00'?'lunch':hm<'14:57'?'afternoon':hm<'15:00'?'closing':'closed';
}
// Minute bars carry the START of each bucket. Missing bars keep a gap. Never interpolate lunch.
export function slot(time){
 const local=cnTime(time),hm=Number(local.slice(11,13))*60+Number(local.slice(14,16));
 if(local.slice(-2)!=='00')return null;
 return hm>=570&&hm<690?hm-570:hm>=780&&hm<900?hm-780+120:null;
}
export function thresholdFor(level,custom){
 return ![2,3].includes(level)?null:Number.isFinite(custom)&&custom>=.1&&custom<=30?custom:level===3?.5:1;
}
// A six-digit code may be both a share and an index. The provider market is required.
export const funds=Object.freeze([
 ['1.518880','黄金ETF华安','Huaan Gold ETF'],['1.510300','沪深300ETF华泰柏瑞','Huatai-PB CSI 300 ETF'],
 ['0.159915','创业板ETF易方达','E Fund ChiNext ETF'],['1.588000','科创50ETF华夏','ChinaAMC STAR 50 ETF']
].map(([symbol,name,en])=>Object.freeze({symbol,name,en,code:symbol.slice(2)})));
export const tickSize=a=>a?.etf ? .001 : .01;
export const precision=a=>a?.etf?3:2;
export function shareFor(value){
 const key=String(value||'').trim().toUpperCase();
 const m=/^(?:(SH|SZ|[01](?=\.))\.?)?(\d{6})$/.exec(key);
 if(!m)return null;
 const code=m[2],fund=funds.find(a=>a.code===code);
 if(fund){
   const prefix=fund.symbol[0]==='1'?'SH':'SZ';
   if(m[1]&&m[1]!==prefix&&m[1]!==fund.symbol[0])return null;
   return Object.freeze({...fund,id:publicAsset('eastmoney',fund.symbol).id,alias:prefix.toLowerCase()+code,share:true,etf:true});
 }
 const isSH=/^(600|601|603|605|688)\d{3}$/.test(code),isSZ=/^(000|001|002|003|300|301)\d{3}$/.test(code);
 if(!isSH&&!isSZ||m[1]&&!(isSH?['SH','1']:['SZ','0']).includes(m[1]))return null;
 const prefix=isSH?'SH':'SZ',symbol=(isSH?'1.':'0.')+code;
 return Object.freeze({id:publicAsset('eastmoney',symbol).id,code,symbol,name:prefix+code,en:prefix+code,alias:prefix.toLowerCase()+code,share:true});
}
const fundAliases=Object.freeze({'1.518880':'华安黄金ETF','1.510300':'华泰柏瑞沪深300ETF',
 '0.159915':'易方达创业板ETF','1.588000':'华夏科创50ETF'});
// Human-facing search only. Data and stored records use strict exchange-qualified identifiers.
export function shareQuery(value){
 const code=shareFor(value);
 if(code)return code;
 const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s-]+/g,'');
 const key=normalize(value);
 if(key.length<2||/^\d/.test(key))return null;
 const matches=funds.filter(f=>[f.name,f.en,fundAliases[f.symbol]].some(name=>normalize(name).includes(key)));
 return matches.length===1?shareFor(matches[0].symbol):null;
}
export function matchingBars(a,s,reply,tf){
 let data=checkSeries(a,reply,tf);
 if(tf==='1m'){
   const received=reply.observedMinutes?new Set(reply.observedMinutes):null;
   data=data.filter(b=>dayOf(b.time)===s.day&&slot(b.time)!==null&&(!received||received.has(b.time)));
   if(data.length>240)throw Error('SERIES');
 }
 if(!data.length)throw Error('SERIES');
 const last=data.at(-1),date=dayOf(last.time),end=new Date(s.day+'T00:00:00Z');
 if(tf==='1w')end.setUTCDate(end.getUTCDate()-((end.getUTCDay()+6)%7));
 const expected=tf==='1mo'?s.day.slice(0,7)+'-01':end.toISOString().slice(0,10);
 if(date!==expected)throw Error('SERIES');
 if(s.closed&&(Math.abs(s.last.close-last.close)>tickSize(a)*.51||tf==='1m'&&slot(last.time)!==239))throw Error('SERIES');
 return data;
}
function positive(v){return Number.isFinite(v)&&v>0;}
function barOK(b){return b&&[b.open,b.high,b.low,b.close,b.time].every(positive)&&b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close);}
export function checkSeries(asset,response,tf){
 const src=response?.source,bars=response?.bars;
 if(!asset||!(asset.share?shareFor(asset.symbol)?.id===asset.id:indices.some(i=>i.id===asset.id&&i.symbol===asset.symbol))||
    response?.ok===false||src?.id!=='eastmoney'||src.symbol!==asset.symbol||src.proxy||
    response.error||response.stale||response.timeframe!==tf||response.assetId&&response.assetId!==asset.id||
    response.asset&&response.asset!==asset.id||
    (asset.share?src.priceBasis?.mode!=='raw':src.priceBasis?.verified!==true||src.priceBasis.mode!=='not_applicable')||
    !Array.isArray(bars)||!bars.length||
    !bars.every((b,i)=>barOK(b)&&(!i||b.time>bars[i-1].time)))throw Error('IDENTITY');
 return bars;
}
export function snapshot(asset,response,now=Date.now()/1000){
 const bars=checkSeries(asset,response,'1d'),last=bars.at(-1),previous=bars.at(-2),q=response.quote;
 const day=dayOf(last.time);
 if(day>dayOf(now)||last.time>now+5||!previous||dayOf(previous.time)>=day)throw Error('INCOMPLETE');
 const pct=(last.close/previous.close-1)*100;
 const basis=response.source.priceBasis;
 const verified=basis.verified===true&&(!asset.share||Array.isArray(basis.events)&&
   !basis.events.some(e=>e.date>dayOf(previous.time)&&e.date<=day));
 const fresh=verified&&q?.timeMeaning==='source_update'&&positive(q?.time)&&q.time<=now+5&&dayOf(q.time)===day&&positive(q.price)&&Math.abs(q.price-last.close)<tickSize(asset)*.501&&
   (!q.provider||q.provider==='eastmoney')&&Number.isFinite(q.changePercent)&&Math.abs(q.changePercent-pct)<.02&&
   Number.isFinite(q.change)&&Math.abs(q.change-(last.close-previous.close))<(asset.etf ? .000501:.015);
 const valid=!!fresh&&tradingDay(day)===true&&priorSession(day)===dayOf(previous.time);
 const closed=valid&&clock(q.time)>='15:00'&&now>=Date.parse(day+'T15:05:00+08:00')/1000;
 const delayed=response.delay?.status==='delayed';
 const value=q?.turnover;
 const amount=valid&&asset.share&&value?.symbol===asset.symbol&&value.day===day&&value.source==='eastmoney'&&
   value.currency==='CNY'&&value.fields==='f48+f57'&&Number.isFinite(value.value)&&value.value>=0&&value.value<=1e15?value.value:null;
 const actions=Array.isArray(basis.events)?basis.events.map(e=>e.date):[];
 return {asset,day,bars,last,actions,previous:previous.close,pct,valid,closed,amount,quoteTime:q?.time,delayed,verified,delay:response.delay?.label||''};
}
export function identifyMove(s,level,custom,kind='live',now=Date.now()/1000){
 const threshold=thresholdFor(level,custom);
 if(!threshold||!s?.valid||!Number.isFinite(s.pct)||!['live','close'].includes(kind))return null;
 if(kind==='live'){
  if(s.delayed||!positive(s.quoteTime)||s.day!==dayOf(now)||s.quoteTime>now||now-s.quoteTime>180||
    !['morning','afternoon','closing'].includes(phase(now))||
    phase(now)!==phase(s.quoteTime))return null;
 }else if(!s.closed||Date.parse(s.day+'T15:05:00+08:00')>now*1000||Math.floor(now*1000)-Date.parse(s.day+'T15:00:00+08:00')>864000000)return null;
 if(Math.abs(s.pct)+1e-10<threshold)return null;
 const direction=s.pct<0?'down':'up';
 return {key:[s.day,s.asset.symbol,kind,direction].join('/'),level,threshold,direction,kind,day:s.day,price:s.last.close,pct:s.pct,quoteTime:s.quoteTime};
}
export function corePacket(s,level,custom,now){
 const move=identifyMove(s,level,custom,'close',now);
 if(!move||level!==3||s.asset.share)return null;
 const {open,high,low,close}=s.last;
 return {provider:'eastmoney',day:s.day,symbol:s.asset.symbol,open,high,low,close,previous:s.previous,pct:s.pct,threshold:move.threshold,level};
}
export function trackMove(state,move){
 if(!move||state.some(m=>m.key===move.key))return state;
 return [move,...state].slice(0,80);
}
export function price(f,asset){const digits=precision(asset);return Number.isFinite(f)?f.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits}):'—';}
export function percent(f){
 if(!Number.isFinite(f))return '—';
 const abs=Math.abs(f),sign=f>0?'+':f<0?'-':'';
 if(abs>0&&abs<.0005)return sign+'<0.001%';
 return sign+abs.toFixed(abs>0&&abs<.005?3:2)+'%';
}


// Link to the *first* one-minute bar that printed a daily extreme. The source
// labels the bar by start time, so this is never presented as an exact trade time.
export function minuteLandmarks(s,bars){
 if(!s?.valid||!s.closed||!Array.isArray(bars)||bars.length!==240||
     bars.some((b,i)=>!barOK(b)||dayOf(b.time)!==s.day||slot(b.time)!==i))return null;
 const high=Math.max(...bars.map(b=>b.high)),low=Math.min(...bars.map(b=>b.low));
 const daily={open:bars[0].open,high,low,close:bars.at(-1).close};
 if(!Object.entries(daily).every(([field,value])=>Math.abs(value-s.last[field])<tickSize(s.asset)*.501))return null;
 return {open:0,high:bars.findIndex(b=>b.high===high),low:bars.findIndex(b=>b.low===low),noon:119};
}

export function movingEvidence(s){
 if(!s?.closed||s.bars.length<20||s.asset.share)return null;
 const tail=s.bars.slice(-20);
 if(tail.some((b,i)=>i&&dayOf(tail[i-1].time)!==priorSession(dayOf(b.time))))return null;
 return tail.map(b=>[dayOf(b.time),b.close]);
}
export function compactNumber(n){
 if(!Number.isFinite(n)||n<0)return '—';
 const [factor,suffix]=n>=1e8?[1e8,'亿']:n>=1e4?[1e4,'万']:[1,''];
 return (n/factor).toLocaleString('zh-CN',{maximumFractionDigits:2})+suffix;
}
export function minuteMean(bars){
 let sum=0;
 return bars.map((b,i)=>{
  if(slot(b.time)!==i)sum=NaN;
  sum+=b.close;
  return Number.isFinite(sum)?sum/(i+1):null;
 });
}

export function mainlandAsset(asset){
 if(!asset)return false;
 if(asset.id==='sh'||indices.some(a=>a.id===asset.id))return true;
 return !!asset.id&&asset.id===shareFor(asset.symbol)?.id;
}
