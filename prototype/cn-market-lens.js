import {indices,dayOf,tradingDay,priorSession,cnTime,shareFor,percent,price} from './cn-market.js';
import {loadPublic} from './cn-wire.js';
import {action,field,grid,hint,line,link,miniTrace,node,subtitle} from './cn-research-view.js';

// Translate only known transport states. Never echo remote error text into the UI.
export function primaryFailure(error,t){
 const details=Array.isArray(error?.attempts)?error.attempts.find(x=>x?.source==='eastmoney'):null;
 switch(details?.code||error?.code||error?.name){
  case 'EASTMONEY_CONNECTION_CLOSED':return t('行情连接中断','Connection closed');
  case 'EASTMONEY_COOLDOWN':return t('刚才请求失败，暂缓重试','Temporarily paused after a failed request');
  case 'EASTMONEY_BUSY':return t('等待请求队列恢复','Request queue busy');
  case 'RATE_LIMIT':return t('请求频率受限','Request rate limited');
  case 'TimeoutError':case 'EASTMONEY_TIMEOUT':return t('行情请求超时','Request timed out');
  case 'EASTMONEY_NO_DATA':return t('缺少匹配的日线','Matching daily bars missing');
  case 'EASTMONEY_NETWORK':return t('行情网络暂不可用','Network unavailable');
  default:return error?.message==='IDENTITY'||error?.message==='INCOMPLETE'?
    t('品种或交易日未核实','Symbol or session unverified'):t('未取得可用报价','No usable quote');
 }
}
const at=()=>Math.floor(Date.now()/1000);
const tradingDate=()=>{const d=dayOf(at());return tradingDay(d)===true?d:priorSession(d);};
export function tvSymbol(a){
 const ref=indices.find(i=>i.symbol===a?.symbol)||shareFor(a?.symbol);
 if(!ref||ref.id!==a?.id||ref.code!==a.code||!!ref.share!==!!a.share||!!ref.etf!==!!a.etf)throw Error('REFERENCE_SYMBOL');
 return 'https://www.tradingview.com/symbols/'+(a.symbol.startsWith('1.')?'SSE-':'SZSE-')+a.code+'/';
}
const registry=[...indices,shareFor('510300')];
export function readMorning(x,now){
 if(x?.provider!=='tushare'||tradingDay(x.reportDay)!==true||x.reportDay>dayOf(now)||!x.day||
  x.day!==priorSession(x.reportDay)||!Number.isSafeInteger(x.verified)||x.verified>now||dayOf(x.verified)<x.reportDay||
  !Array.isArray(x.points)||!x.points.length||x.points.length>180)throw Error('ARCHIVE');
 const seen=new Set(),result=[];
 for(const a of registry){
  const data=x.points.filter(row=>row?.symbol===a.symbol).sort((a,b)=>String(a.day).localeCompare(String(b.day)));
  for(const r of data){
    const identity=a.symbol+'/'+r.day;
    if(seen.has(identity)||typeof r.day!=='string'||tradingDay(r.day)!==true||r.day>x.day||
      !Number.isFinite(r.close)||r.close<=0||r.close>=1e8||typeof r.joint!=='boolean'||
      !Number.isSafeInteger(r.fetched)||r.fetched>x.verified||
      r.fetched<Date.parse(r.day+'T15:00:00+08:00')/1000||
      r.pct!=null&&(!Number.isFinite(r.pct)||Math.abs(r.pct)>100))throw Error('POINT');
    seen.add(identity);
  }
  if(data.at(-1)?.day===x.day)result.push({a,data,last:data.at(-1)});
 }
 if(seen.size!==x.points.length||!result.length)throw Error('ROWS');
 return result;
}

export async function showMorning(get,t,signal,open,focus){
 const body=get('study-body');
 get('study-code').textContent=t('已签收的盘前稿 · 本机只读','Local morning report · Read only');
 get('study-name').textContent=t('Tushare 盘后数据','Tushare closes');
 body.append(hint(t('核对来源和收件记录…','Checking report and sources…')));
 try{
  const {archive:x}=await loadPublic('archive',indices[0],tradingDate(),signal);
  if(signal.aborted)return;
  const rows=readMorning(x,at());
  const group=node('div','cn-archive-rows');
  const covered=rows.some(r=>r.a.symbol===focus.symbol);
  const code=(focus.symbol[0]==='1'?'SH':'SZ')+focus.code;
  const context=hint(code+(covered?t(' · 本次收录',' · In this report'):
    t(' · 本次未收录，不能据此判断接口权限。',' · Absent from this report. API access is unknown.')));
  context.id='cn-morning-context';context.dataset.covered=String(covered);
  const related=action(t('查看 ','View ')+code+t(' 独立行情',' reference'),()=>open(focus),'cn-secondary','morning-ref');
  rows.sort((a,b)=>Number(b.a.symbol===focus.symbol)-Number(a.a.symbol===focus.symbol));
  body.replaceChildren(subtitle(x.day+t(' 收盘',' close')),hint(x.reportDay+t(' 盘前稿 · ',' morning report · ')+
    t('本机核验 ','Verified ')+cnTime(x.verified).replace('T',' ')+t('。只读已收盘数据，不参与提醒或盈亏。',' · Excluded from alerts and P/L.')),context,related,group);
  for(const {a,data,last} of rows){
    const item=node('div','cn-archive-row');
    const b=action('',()=>open(a),'','arch-'+a.code);
    const label=node('span','',t(a.name,a.en));
    label.append(node('small','',(a.symbol[0]==='1'?'SH':'SZ')+a.code+(a.etf?' · ETF':'')));
    const value=node('strong','',a.etf?'¥ '+price(last.close,a):last.close.toFixed(4));
    const tag=node('strong','',last.pct==null?t('收盘','Close'):percent(last.pct));
    if(last.pct)tag.dataset.move=last.pct>0?'up':'down';
    b.append(label,value,tag);
    b.title=t('另看腾讯，同一品种','Open Tencent separately');
    item.append(b);
    const source=(last.joint?t('Tushare + 新浪','Tushare + Sina'):'Tushare')+' · '+(a.etf?'fund_daily':'index_daily');
    const desc=node('small','',last.day.slice(5)+t(' 收盘 · ',' close · ')+source);
    desc.title=t('盘前稿取数时间 ','Report source time ')+cnTime(last.fetched).replace('T',' ');
    if(data.length>1&&data.slice(1).every((r,i)=>data[i].day===priorSession(r.day))){
     const view=node('details'),delta=100*(last.close/data[0].close-1);
     view.append(node('summary','',data.length+t(' 个收盘点 · 区间 ',' closes · Change ')+percent(delta)),
       miniTrace(data.map(r=>(r.close/data[0].close-1)*100),false,t));
     for(const r of data)view.append(line(node('span','',r.day),node('strong','',r.close.toFixed(4))));
     item.append(desc,view);
    }else item.append(desc);
    group.append(item);
  }
  body.append(hint(t('仅列已核实的品种。日线记录不能确认实时分钟权限。','Only verified instruments appear here. Daily records do not establish real-time access.')),
   hint(t('指数单位为点，ETF 为元。点选行打开同品种的腾讯独立参考。联合来源沿用原件，未将两源平均。','Indices in points, ETF in CNY. Select a row for Tencent. Joint attribution follows the report. No averaging.')),
   line(link(t('Tushare 指数日线','Index daily'),'https://tushare.pro/document/2?doc_id=95'),
        link(t('ETF 日线','ETF daily'),'https://tushare.pro/document/2?doc_id=127'),
        link(t('分钟权限','Minute permissions'),'https://tushare.pro/document/1?doc_id=234')));
 }catch{
  if(signal.aborted)return;
  body.replaceChildren(hint(t('没有可核实的本机盘前收件。此处不会使用其他来源填补。','No verified local morning report. No source was substituted.')),
    link(t('查看 Tushare 权限说明','Tushare coverage'),'https://tushare.pro/document/1?doc_id=108'));
 }
}

// The pane never writes to the primary series, the alert evaluator, saved charts or a private record.
// Only the selected public index is fetched automatically. Shares need a separate click.
export function standbyChart(get,t,trace){
 let controller=null;
 const pane=get('standby');
 function clear(){
  controller?.abort();controller=null;pane.hidden=true;pane.replaceChildren();
 }
 async function show(a,frame){
  clear();
  if(a.share||!['1m','1d'].includes(frame)||!indices.some(i=>i.symbol===a.symbol&&i.id===a.id))return;
  const signal=(controller=new AbortController()).signal;
  try{
    const today=tradingDate(),r=(await loadPublic('reference',a,today,signal)).reference;
    if(signal.aborted||!pane.isConnected||today!==tradingDate())return;
    if(r?.provider!=='tencent'||r.symbol!==a.symbol||!r.bars?.length||!Number.isSafeInteger(r.stamp)||r.stamp>at()+5)return;
    const intraday=frame==='1m'&&r.match&&r.intraday?.day===today&&r.intraday.points?.length;
    const header=node('div','cn-standby-title');
    header.append(node('strong','',t(a.name,a.en)+' · '+t('腾讯独立参考','Tencent reference')),
      node('small','',t('仅展示 · 延迟未核','Display only · Delay unknown')));
    if(intraday){
      if(!r.intraday.points.every((p,i,all)=>Number.isFinite(p.value)&&p.value>0&&p.time<=at()&&
        dayOf(p.time)===today&&(!i||p.time>all[i-1].time)))return;
      pane.replaceChildren(header,trace(r,a,t,true));
    }else{
      const last=r.bars.at(-1),first=r.bars[0];
      if(!Number.isFinite(first.close)||!Number.isFinite(last.close)||first.close<=0||last.close<=0||last.day>today)return;
      header.append(node('span','',last.day+t(' 已收日线 ',' Daily close ')+price(last.close,a)));
      pane.replaceChildren(header,miniTrace(r.bars.map(b=>100*(b.close/first.close-1)),false,t),
       hint(first.day+' → '+last.day+t(' · 区间日线，非盘中报价',' · Daily, not intraday')));
    }
    pane.hidden=false;
  }catch{if(!signal.aborted)clear();}
 }
 return {clear,show};
}
