import {cnTime,dayOf,indices,phase,price,priorSession,slot,tradingDay} from './cn-market.js';
import {readMorning} from './cn-market-lens.js';
import {validSeries,checkedBasket} from './cn-source-study.js';
import {loadPublic} from './cn-wire.js';
import {node,action,hint,line} from './cn-research-view.js';

// The sources describe distinct observations. Never compute a composite quote,
// a spread across times, or an alert in this view.
export function observation(mode,data,a,day,at){
 if(tradingDay(day)!==true||day>dayOf(at))throw Error('DAY');
 if(mode==='archive'){
  const row=readMorning(data.archive,at).find(r=>r.a.symbol===a.symbol&&r.a.id===a.id);
  return row?{value:row.last.close,date:row.last.day,joint:row.last.joint}:null;
 }
 if(mode==='pcf'){
  const b=data.basket;
  if(a.symbol!=='1.518880'||!a.etf)throw Error('ETF');
  checkedBasket(b,at);
  return {value:b.nav,date:b.navDay};
 }
 if(mode==='reference'){
  const r=data.reference,s=r?.intraday;
  if(r?.provider!=='tencent'||r.symbol!==a.symbol||r.match!==true||s?.day!==day||!Array.isArray(s.points)||
    !s.points.length||s.points.length>240||![r.stamp,s.stamp].every(x=>Number.isSafeInteger(x)&&x<=at+5&&dayOf(x)===day)||
    !s.points.every((p,i,all)=>Number.isSafeInteger(p.time)&&p.time%60===0&&p.time<=Math.min(at,s.stamp)&&dayOf(p.time)===day&&
     slot(p.time-60)!==null&&(!i||p.time>all[i-1].time)&&Number.isFinite(p.value)&&p.value>0))throw Error('TRACE');
  const {time,value}=s.points.at(-1);
  return {value,date:cnTime(time).slice(0,16).replace('T',' ')};
 }
 if(!validSeries(data.series,a,day,mode,at))throw Error('SERIES');
 const last=data.series.bars.at(-1);
 return {value:last.close,date:cnTime(last.time+data.series.seconds).slice(0,16).replace('T',' ')};
}

export function matrixTitle(day,at,t){
 const closed=dayOf(at)===day&&phase(at)==='closed';
 return day+(closed?t(' · 盘后 · 北京时间',' · After close · Beijing time'):t(' · 北京时间',' · Beijing time'));
}

export async function showSourceTable({section,asset:a,t,signal,go,archive,main}){
 const now=()=>Math.floor(Date.now()/1000),today=dayOf(now()),day=tradingDay(today)===true?today:priorSession(today);
 const modes=[
  ['reference',t('腾讯','Tencent'),t('分时末点','Last point'),t('延迟未核','Lag unknown')],
  ['five',t('新浪','Sina'),t('5 分钟柱末价','5m bar close'),t('仅供对照','Reference')],
  ['delayed','Yahoo',t('1 分钟柱末价','1m bar close'),t('延迟行情','Delayed')]
 ];
 if(a.symbol==='1.518880')modes.push(['pcf',t('华安基金','HuaAn'),t('每份净值','Unit NAV'),t('基金披露','Fund filing')]);
 modes.push(['archive','Tushare',t('日收盘','Daily close'),t('本机归档','Local report')]);
 const box=node('section','cn-matrix'),title=node('strong','',matrixTitle(day,now(),t));
 const header=line(title,action(t('刷新对照','Refresh'),()=>go(a,'matrix'),'cn-secondary','matrix-refresh'));
 const head=node('div','cn-matrix-labels');
 for(const name of [t('来源','Source'),a.share?t('数值 / 元','CNY'):t('指数 / 点','Points'),t('截至','As of'),t('用途','Use')])head.append(node('span','',name));
 box.setAttribute('aria-label',t('分来源对照','Source comparison'));box.setAttribute('aria-busy','true');
 box.append(head);
 section.append(header,box,hint(t('分钟柱标注结束时间。不同日期和口径请分开看。点一行可查看原图或归档。','Bar times mark the end. Values at different times or on different bases cannot be subtracted. Open a row for detail.')));
 if(main)section.append(hint(t('主图 · 东方财富 · ','Chart · Eastmoney · ')+main));
 const jobs=modes.map(async([mode,source,kind,use])=>{
  const row=action('',()=>mode==='archive'?archive(a):go(a,mode,day),'cn-matrix-row','compare-'+mode);
  const name=node('span','',source),value=node('strong','','…'),time=node('span','',t('核对中','Loading')),note=node('span','',use);
  name.append(node('small','',kind));row.append(name,value,time,note);box.append(row);
  const connected=()=>!signal.aborted&&box.isConnected;
  try{
   const dto=await loadPublic(mode,mode==='archive'?indices[0]:a,day,signal);
   if(!connected())return;
   const item=observation(mode,dto,a,day,now());
   if(!item){
    row.dataset.result='absent';value.textContent='—';time.textContent=t('未收录','No record');return;
   }
   row.dataset.result='ok';
   value.textContent=mode==='pcf'||mode==='archive'&&!a.share?item.value.toFixed(4):price(item.value,a);
   const [date,clock]=item.date.split(' ');
   time.textContent=clock||date; if(clock)time.append(node('small','',date));
   if(item.joint)note.textContent=t('与新浪联列','With Sina');
  }catch{
   if(!connected())return;
   row.dataset.result='error';value.textContent='—';time.textContent=t('未核实','Unavailable');
  }
 });
 await Promise.all(jobs);
 if(!signal.aborted&&box.isConnected)box.setAttribute('aria-busy','false');
}
