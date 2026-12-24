import {average,rsi,sample,parameters,study} from './desk-study.js';
import {eventQuant} from './cn-recording.js';

// A caller supplies a saved, single-instrument daily file. No token is required.
// Both the list-of-records and API fields/items shapes are accepted.
function tushareFile(request){
  const api=request.api||request.api_name;
  if(!['daily','fund_daily','index_daily'].includes(api)||request.version!==1||request.closed!==true)throw Error('INPUT');
  if(request.code!==undefined&&request.code!==0)throw Error('INPUT');
  let records=request.rows;
  if(!records&&Array.isArray(request.data?.items)&&Array.isArray(request.data.fields)){
    const fields=request.data.fields;
    const columns=['ts_code','trade_date','close'].map(field=>fields.indexOf(field));
    if(new Set(fields).size!==fields.length||columns.includes(-1))throw Error('INPUT');
    records=request.data.items.map(row=>{
      if(!Array.isArray(row)||row.length!==fields.length)throw Error('INPUT');
      return {ts_code:row[columns[0]],trade_date:row[columns[1]],close:row[columns[2]]};
    });
  }
  if(!Array.isArray(records)||records.length<2||records.length>1000)throw Error('INPUT');
  const symbol=records[0]?.ts_code;
  if(!/^\d{6}\.(SH|SZ|BJ)$/.test(symbol))throw Error('INPUT');
  const bars=records.map(row=>{
    if(row?.ts_code!==symbol||!/^\d{8}$/.test(row.trade_date))throw Error('IDENTITY');
    const key=String(row.trade_date),day=key.slice(0,4)+'-'+key.slice(4,6)+'-'+key.slice(6);
    const date=new Date(day+'T15:00:00+08:00');
    if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==day||[0,6].includes(date.getUTCDay()))throw Error('IDENTITY');
    return {time:date.getTime()/1000,close:row.close};
  }).sort((a,b)=>a.time-b.time);
  return {version:1,symbol,interval:'1d',parameters:request.parameters,bars,closed:true,api};
}

// Versioned local interface. No URLs, executable rules or personal account data.
export function runQuant(request,now=Math.floor(Date.now()/1000)){
  if(request?.source==='event')return eventQuant(request,now);
  const imported=request?.source==='tushare';
  if(imported)request=tushareFile(request);
  else if(request?.source&&request.source!=='local')throw Error('SOURCE');
  if(request?.version!==1||!Array.isArray(request.bars)||request.bars.length<2||request.bars.length>1000||
     request.closed!==true||typeof request.symbol!=='string'||!/^[A-Z0-9][A-Z0-9.:_-]{0,39}$/.test(request.symbol)||
     !['1m','5m','15m','30m','1h','4h','1d','1w'].includes(request.interval))throw Error('INPUT');
  const {symbol,interval}=request,p=parameters(request.parameters);
  const bars=request.bars.map(b=>({time:b?.time,close:b?.close}));
  const snapshot={assetId:symbol,timeframe:interval,source:{id:'local'},closed:true,bars};
  const result=study({asset:{id:symbol},tf:interval,snapshot},p,now);
  const summary={version:1,symbol,interval,source:imported?'tushare-file':'local',...(imported?{api:request.api}:{}),through:bars.at(-1).time,count:bars.length,parameters:p};
  return result.required?{...summary,required:result.required,events:[],groups:[]}:
    {...summary,events:result.events,groups:result.groups};
}

export function summarize(context,now){
  const bars=sample(context,now);
  if(bars.length<2)throw Error('SHORT');
  const prices=bars.map(b=>b.close),close=prices.at(-1);
  const mean=n=>average(prices,n).at(-1);
  const value=n=>prices.length>n?100*(close/prices.at(-1-n)-1):null;
  // Explicit daily ratios. Never substitute turnover for share volume.
  const ratio=key=>{
    const points=bars.slice(-6).map(b=>b[key]);
    if(points.length!==6||points.some(v=>!Number.isFinite(v)||v<0))return null;
    const base=points.slice(0,-1).reduce((s,v)=>s+v,0);
    return base>0?points.at(-1)*5/base:null;
  };
  const drawdown=prices.length>=20?100*(close/Math.max(...prices.slice(-20))-1):null;
  return {time:bars.at(-1).time,source:context.snapshot.source.id,tf:context.tf,
    volume5:ratio('volume'),amount5:ratio('amount'),drawdown,
    close,move:value(1),week:value(5),rsi:rsi(prices,14).at(-1),short:mean(5),long:mean(20),prices:prices.slice(-32)};
}
export function screen(rows,opts={}){
  const {query='',market='all',focus=0,trend='all',metric='move',direction=-1,threshold=null,comparison='gte'}=opts;
  const q=query.trim().toUpperCase();
  return rows.filter(r=>{
    if(market!=='all'&&r.market!==market||r.level<focus)return false;
    if(q&&!r.search.toUpperCase().includes(q))return false;
    if(trend==='up'&&!(r.long!==null&&r.close>r.short&&r.short>r.long))return false;
    if(trend==='down'&&!(r.long!==null&&r.close<r.short&&r.short<r.long))return false;
    for(const rule of [{metric,threshold,comparison},...(opts.extra||[])]){
      if(rule.threshold==null)continue;
      const x=r[rule.metric];
      if(!Number.isFinite(x)||!Number.isFinite(rule.threshold))return false;
      if(rule.comparison==='gte'?x<rule.threshold:x>rule.threshold)return false;
    }
    return true;
  }).sort((a,b)=>{
    const x=a[metric],y=b[metric];
    if(!Number.isFinite(x)||!Number.isFinite(y))return Number.isFinite(x)?-1:Number.isFinite(y)?1:0;
    return (x-y)*direction;
  });
}
export function archiveContext(asset,daily,allowHistory=false){
  if(daily?.fallback||!daily?.bars?.length||daily.gaps.some(g=>!g.stopped))throw Error('STALE');
  if(daily.stale&&(!allowHistory||!daily.until||daily.bars.at(-1).day!==daily.until))throw Error('STALE');
  return {asset,tf:'1d',source:'sparkdata',historical:!!daily.stale,through:daily.until,snapshot:{assetId:asset.id,timeframe:'1d',source:{id:'sparkdata',symbol:asset.symbol},
    closed:true,bars:daily.bars.map(b=>({time:Date.parse(b.day+'T15:00:00+08:00')/1000,close:b.close,amount:b.amount,volume:b.volume}))}};
}
