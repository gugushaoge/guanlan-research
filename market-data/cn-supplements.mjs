// These readers never produce a tradable quote, an Eastmoney bar or a portfolio event.
import {cnTime,dayOf,priorSession,slot,tickSize,tradingDay} from '../prototype/cn-market.js';

const valid=x=>Number.isFinite(x)&&x>0&&x<1e9;
const stamp=(day,clock='00:00:00')=>Date.parse(day+'T'+clock+'+08:00')/1000;
const matchDay=(day,time)=>Number.isSafeInteger(time)&&dayOf(time)===day;
const yahooId=a=>a.code+(a.symbol[0]==='1'?'.SS':'.SZ');
const sinaId=a=>(a.symbol[0]==='1'?'sh':'sz')+a.code;
const fundNames={
 '1.518880':/huaan.*gold.*(?:exchange traded fund|etf)/i,
 '1.510300':/huatai.*pinebridge.*300.*etf/i,
 '0.159915':/e fund.*chinext.*etf/i,
 '1.588000':/china amc.*(?:innovation board|star).*50.*etf/i
};
function bounded(asset,n){
 if(!valid(n))return null;
 if(!asset.share)return Number(n.toFixed(4));
 const step=tickSize(asset),v=Math.round(n/step)*step;
 // Yahoo encodes mainland prices as binary floats. Reject changes beyond float roundoff.
 if(Math.abs(v-n)>Math.min(step*.15,Math.max(n*1e-7,1e-7)))return null;
 return Number(v.toFixed(3));
}
function candle(a,time,open,high,low,close){
 const prices=[open,high,low,close].map(v=>bounded(a,v));
 const [o,h,l,c]=prices;
 if(!prices.every(valid)||h<Math.max(o,c)||l>Math.min(o,c))return null;
 return {time,open:o,high:h,low:l,close:c};
}
export function parseDelayed(data,a,day,now){
 const result=data?.chart?.result,raw=result?.[0],m=raw?.meta;
 const isFund=a.etf&&fundNames[a.symbol]?.test(m?.longName||'');
 if(!a||!Array.isArray(result)||result.length!==1||data.chart.error||!m||m.symbol!==yahooId(a)||
    m.exchangeName!==(a.symbol[0]==='1'?'SHH':'SHZ')||m.currency!=='CNY'||m.exchangeTimezoneName!=='Asia/Shanghai'||
    m.gmtoffset!==28800||m.dataGranularity!=='1m'||tradingDay(day)!==true||day>dayOf(now)||
    (a.etf?(!isFund||!['ETF','EQUITY'].includes(m.instrumentType)):m.instrumentType!==(a.share?'EQUITY':'INDEX')))throw Error('IDENTITY');
 const times=raw.timestamp,q=raw.indicators?.quote?.[0],source=m.regularMarketTime;
 if(!Number.isSafeInteger(source)||source>now||source<stamp(day)||!Array.isArray(times)||!times.length||times.length>4000||
    !['open','high','low','close'].every(k=>Array.isArray(q?.[k])&&q[k].length===times.length))throw Error('SHAPE');
 // This is the provider's one-minute OHLC, never adjusted closes or an inferred raw quotation.
 const bars=[];
 let prev=0,ignored=0;
 for(let i=0;i<times.length;i++){
   const time=times[i];
   if(!Number.isSafeInteger(time)||time<=prev||time>now+86400)throw Error('ORDER');
   prev=time;
   if(!matchDay(day,time))continue;
   const index=slot(time);
   // A 11:30 vendor print may differ from the 11:29 bar. Keep that boundary and the closing auction out.
   if(index===null||index===119||index>=237||time+60>source||time+60>now){ignored++;continue;}
   const bar=candle(a,time,q.open[i],q.high[i],q.low[i],q.close[i]);
   if(!bar){ignored++;continue;}
   bars.push(bar);
 }
 if(!bars.length)throw Error('EMPTY');
 return {provider:'yahoo',symbol:a.symbol,day,checked:now,source,seconds:60,bars,ignored};
}
const number=s=>typeof s==='string'&&/^\d+(?:\.\d+)?$/.test(s)?Number(s):null;
export function parseFive(rows,a,day,now,ref){
 if(!a||!Array.isArray(rows)||rows.length<3||rows.length>240||ref?.provider!=='tencent'||
    ref.symbol!==a.symbol||!Array.isArray(ref.bars)||tradingDay(day)!==true||day>dayOf(now))throw Error('IDENTITY');
 const bars=[],closes=new Map();
 let last=0,ignored=0;
 for(let i=0;i<rows.length;i++){
   const r=rows[i],label=r?.day;
   if(typeof label!=='string'||!/^\d{4}-\d\d-\d\d \d\d:\d\d:00$/.test(label))throw Error('TIME');
   const end=stamp(label.slice(0,10),label.slice(11));
   if(!Number.isSafeInteger(end)||cnTime(end).replace('T',' ')!==label||end<=last||tradingDay(dayOf(end))!==true||
      dayOf(end)>dayOf(now))throw Error('ORDER');
   last=end;
   const time=end-300,index=slot(time);
   if(index===null||index%5!==0)throw Error('SLOT');
   const bar=candle(a,time,number(r.open),number(r.high),number(r.low),number(r.close));
   if(bar&&index===235&&dayOf(time)<day)closes.set(dayOf(time),bar.close);
   if(!matchDay(day,time))continue;
   // Require an observed subsequent interval or wait until after the end of this session.
   const final=index===235&&now>=end+300;
   if(!bar||end>now||i===rows.length-1&&!final&&!(index===115&&now>=end+300)){ignored++;continue;}
   bars.push(bar);
 }
 // Sina rows do not echo the instrument. Compare two prior closing labels only.
 // No prices from this independent check are substituted into the series.
 const days=[priorSession(day),priorSession(priorSession(day))];
 if(!days.every(d=>{
   const c=closes.get(d),daily=ref.bars.find(b=>b.day===d)?.close;
   return valid(c)&&valid(daily)&&Math.abs(c-daily)<tickSize(a)*.501;
 }))throw Error('UNCONFIRMED');
 if(!bars.length)throw Error('EMPTY');
 return {provider:'sina',symbol:a.symbol,day,checked:now,seconds:300,bars,ignored,compared:days};
}
const ymd=d=>d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6);
export function parseBasket(html,now){
 if(typeof html!=='string'||html.length>600000)throw Error('SIZE');
 const s=html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ')
  .replace(/&nbsp;|&#160;|\s/g,'').replace(/[：]/g,':');
 const one=re=>{
   const all=[...s.matchAll(re)];
   if(all.length!==1)throw Error('BASKET');
   return all[0][1];
 };
 const day=ymd(one(/最新公告日期(\d{8})基金名称/g)),navDay=ymd(one(/(\d{8})信息内容现金差额/g));
 const manager=one(/基金管理公司名称(.{2,30}?)基金代码/g);
 if(manager!=='华安基金管理有限公司'||one(/基金代码(\d{6})(?=\d{8}信息内容)/g)!=='518880'||
    !s.includes('基金名称华安易富黄金交易型基金')||tradingDay(day)!==true||day>dayOf(now)||
    priorSession(day)!==navDay||ymd(one(/(\d{8})信息内容预估现金部分/g))!==day)throw Error('BASKET_DAY');
 const money=re=>{
   const num=one(re);
   if(!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(num))throw Error('AMOUNT');
   return Number(num.replaceAll(',',''));
 };
 const nav=money(/基金份额净值\(单位:元\)[￥¥](\d+\.\d{4})(?=\d{8}信息内容)/g);
 const unitNav=money(/最小申购、赎回单位资产净值\(单位:元\)[￥¥]([\d,]+\.\d{2})基金份额净值/g);
 const units=money(/最小申购、赎回单位\(单位:份\)([\d,]+(?:\.00)?)申购、赎回的允许情况/g);
 const estimated=money(/预估现金部分\(单位:元\)[￥¥](-?[\d,]+\.\d{2})现金替代比例上限/g);
 const basket=one(/(Au9999)黄金9999/g);
 if(!valid(nav)||!valid(units)||!Number.isInteger(units)||!Number.isFinite(estimated)||!valid(unitNav)||
    Math.abs(unitNav/units-nav)>.00005001)throw Error('BASKET_VALUE');
 return {provider:'huaan',symbol:'1.518880',day,navDay,units,unitNav,nav,estimated,basket,checked:now};
}
export async function supplement(mode,a,day,now,raw,verifyDaily){
 if(mode==='pcf'){
   if(a.symbol!=='1.518880')return null;
   const doc=await raw('https://www.huaan.com.cn/etf/518880/sgshqd.jsp',300000,'gb18030');
   return {basket:parseBasket(doc,now)};
 }
 if(mode==='delayed'){
   const url='https://query1.finance.yahoo.com/v8/finance/chart/'+yahooId(a)+'?interval=1m&range=5d';
   return {series:parseDelayed(JSON.parse(await raw(url,60000)),a,day,now)};
 }
 if(mode==='five'){
   const url='https://money.finance.sina.com.cn/quotes_service/api/json_v2.php/CN_MarketData.getKLineData?symbol='+sinaId(a)+'&scale=5&ma=no&datalen=215';
   const [body,ref]=await Promise.all([raw(url,60000,'gb18030'),verifyDaily()]);
   return {series:parseFive(JSON.parse(body),a,day,now,ref)};
 }
 return null;
}
