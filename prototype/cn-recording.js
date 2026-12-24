import {shareFor,dayOf,slot,snapshot} from './cn-market.js';
import {minuteWindow} from './cn-tools.js';
import {cleanEvent,eventStudy,minuteReaction} from './cn-events.js';

// This particular replay has a named button in the A-share desk. A different
// instrument must never appear behind that label, even in a well-formed file.
export function readExample(data,now=Date.now()/1000){
 const asset=shareFor('1.518880'),at=data?.minutes?.fetchedAt;
 if(data?.symbol!==asset.symbol||!Number.isSafeInteger(at)||at>now||
    !Number.isSafeInteger(data?.daily?.fetchedAt)||data.daily.fetchedAt>now||
    Math.abs(data.daily.fetchedAt-at)>600||data.ok===false||data.article?.source!=='east'||
    (data.article.symbol!=null&&data.article.symbol!==asset.symbol))throw Error('ARCHIVE');
 const s=snapshot(asset,data.daily,at),win=minuteWindow(s,data.minutes,at);
 const item=cleanEvent(data.article,at),event=eventStudy(item,win);
 if(!s.closed||!event||!event.results.every(r=>r.available)||win.completed.length!==240||
    !win.completed.every((b,i)=>Number.isSafeInteger(b.time)&&slot(b.time)===i&&
      (b.volume==null||Number.isFinite(b.volume)&&b.volume>=0)))throw Error('EVIDENCE');
 return {asset,s,win,item,event};
}

// Match the stored, unadjusted ETF close at its actual CNY tick. This gates
// only the marker. It cannot supply a price for any other part of the desk.
export function matchRecording(a,bars,{asset,s,item}){
 const day=s.day;
 if(a?.id!==asset.id||a.symbol!==asset.symbol||a.symbol!=='1.518880'||
    !s.verified||!s.closed||item.source!=='east'||day!==dayOf(item.time))return {reason:'IDENTITY'};
 const close=bars.find(b=>b.day===day)?.close,wire=s.last.close;
 const tick=v=>Number.isFinite(v)&&v>0&&Math.abs(v*1000-Math.round(v*1000))<1e-6?Math.round(v*1000):null;
 const reason=close==null?'DAY':tick(close)==null||tick(close)!==tick(wire)?'CLOSE':null;
 return {reason,day,close,wire};
}

// Export only the observation window. No headlines, URLs, account information,
// annotations, private holdings, or other market history are part of the file.
export function eventInput({asset,event,item,win}){
 const start=event.start;
 const bars=win.completed.filter(b=>b.time>=start-300&&b.time<start+900)
  .map(({time,close,volume})=>({time,close,...(Number.isFinite(volume)?{volume}:{})}));
 return {version:1,source:'event',symbol:asset.alias.toUpperCase(),interval:'1m',
   closed:true,publishedAt:item.time,bars};
}

// A separate, local input. Closed minutes are labelled by their start time.
// Never fill a gap or treat a missing window as a zero return.
export function eventQuant(request,now=Math.floor(Date.now()/1000)){
 const {symbol,publishedAt:time,bars}=request;
 const asset=typeof symbol==='string'&&shareFor(symbol);
 if(request.version!==1||request.source!=='event'||request.closed!==true||request.interval!=='1m'||
    !asset||asset.alias.toUpperCase()!==symbol||!Number.isSafeInteger(time)||time<1577808000||time>now||
    !Array.isArray(bars)||bars.length<2||bars.length>240)throw Error('INPUT');
 const day=dayOf(time);
 const start=Math.floor(time/60)*60;
 if(!bars.every((b,i)=>Number.isSafeInteger(b?.time)&&b.time>0&&b.time+60<=now&&
    (i===0||b.time>bars[i-1].time)&&dayOf(b.time)===day&&slot(b.time)!==null&&
    (b.symbol===undefined||b.symbol===symbol)&&Number.isFinite(b.close)&&b.close>0&&b.close<1e8&&
    (b.volume===undefined||Number.isFinite(b.volume)&&b.volume>=0&&b.volume<1e16)))throw Error('IDENTITY');
 const observed=minuteReaction({time},day,bars,bars.at(-1).time+60);
 if(!observed||!observed.results[0].available)throw Error('INPUT');
 const windows=observed.results.map(({size,end,available,price,change,volumeRatio})=>
    available?{size,end,available,price,change,volumeRatio}:{size,end,available});
 return {version:1,source:'local-event',symbol,interval:'1m',publishedAt:time,
   baseTime:start-60,base:observed.base,windows};
}
