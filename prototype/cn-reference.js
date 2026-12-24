import {dailySpec} from './cn-daily.js';
import {cnTime,precision,tickSize,dayOf,indices,percent,phase,price,priorSession,shareFor,tradingDay} from './cn-market.js';
import {tvSymbol} from './cn-market-lens.js';
import {showSourceTable} from './cn-source-table.js';
import {showSupplement} from './cn-source-study.js';
import {loadPublic} from './cn-wire.js';
import {action,field,fundPicker,grid,hint,labelInput,line,link,miniTrace,node,subtitle} from './cn-research-view.js';

// Price-only trace. Each point retains the provider's minute label. The index
// compresses the noon recess, while the path below breaks at missing timestamps.
export function referenceTrace(r,asset,t,embedded=false){
 const {points,day,stamp,afterHours}=r.intraday;
 const box=node('section','cn-ref-trace'),value=node('output'),canvas=node('canvas'),axis=node('div','cn-ref-axis');
 const first=points[0],last=points.at(-1);
 const clock=p=>cnTime(p.time).slice(11,16);
 const selectedTime=node('span','cn-ref-mark');
 const pointer=node('span','cn-ref-level');
 const latest=action(t('回最新','Latest'),()=>show(points.length-1),'cn-secondary',embedded?'standby-latest':'ref-latest');
 let selected=points.length-1,level=null;
 canvas.width=840;canvas.height=260;canvas.tabIndex=0;
 canvas.setAttribute('role','slider');
 canvas.setAttribute('aria-label',t('腾讯分时价格，左右选点，上下选价','Tencent minute prices. Left/right for point, up/down for price.'));
 canvas.setAttribute('aria-valuemin','1');canvas.setAttribute('aria-valuemax',String(points.length));
 const low=Math.min(...points.map(p=>p.value)),high=Math.max(...points.map(p=>p.value));
 const edge=24,x=p=>edge+(canvas.width-2*edge)*(p.index-first.index)/Math.max(1,last.index-first.index);
 const span=Math.max(high-low,4*tickSize(asset)),base=(high+low-span)/2;
 const y=v=>canvas.height-30-(v-base)/span*(canvas.height-60);
 const at=y=>Math.max(tickSize(asset),base+(canvas.height-30-y)/(canvas.height-60)*span);
 const bounded=v=>Number(Math.max(at(canvas.height-4),Math.min(at(4),v)).toFixed(precision(asset)));
 const c=canvas.getContext('2d');
 function show(i,mark=null){
  level=mark;
  selected=Math.max(0,Math.min(points.length-1,i));
  const chosen=points[selected],change=(chosen.value/r.previous-1)*100;
  const atEnd=selected===points.length-1;
  latest.disabled=atEnd&&level==null;
  pointer.textContent=level==null?'':t('指针 ','Pointer ')+price(level,asset);
  pointer.hidden=level==null;
  selectedTime.textContent=clock(chosen);
  selectedTime.hidden=selected===0||atEnd;
  selectedTime.style.left=Math.max(19,Math.min(81,x(chosen)*100/canvas.width))+'%';
  value.textContent=(atEnd?t('末点 ','Last '):t('选点 ','Point '))+clock(chosen)+'   '+price(chosen.value,asset)+'   '+percent(change);
  value.dataset.move=change>0?'up':change<0?'down':'';
  canvas.setAttribute('aria-valuenow',String(selected+1));canvas.setAttribute('aria-valuetext',value.textContent+' '+pointer.textContent);
  c.clearRect(0,0,canvas.width,canvas.height);
  c.lineWidth=2;c.strokeStyle='#849dc443';
  c.beginPath();
  for(const y of [30,130,230]){c.moveTo(0,y);c.lineTo(canvas.width,y);}
  c.stroke();
  c.strokeStyle='#558fe5';c.lineWidth=3.4;c.lineJoin='round';
  c.beginPath();
  points.forEach((p,j)=>{
   if(j&&p.time-points[j-1].time===60)c.lineTo(x(p),y(p.value));
   else c.moveTo(x(p),y(p.value));
  });
  c.stroke();c.fillStyle='#558fe5';
  points.forEach((p,j)=>{
   if(j&&p.time-points[j-1].time===60&&j<points.length-1&&points[j+1].time-p.time===60)return;
   c.beginPath();c.arc(x(p),y(p.value),4,0,Math.PI*2);c.fill();
  });
  c.strokeStyle='#92a6c5';c.lineWidth=2;c.setLineDash([6,6]);
  c.beginPath();c.moveTo(x(chosen),0);c.lineTo(x(chosen),canvas.height);
  c.moveTo(0,y(level??chosen.value));c.lineTo(canvas.width,y(level??chosen.value));c.stroke();c.setLineDash([]);
  c.fillStyle='#357bf1';c.strokeStyle='#fff';c.lineWidth=3;
  c.beginPath();c.arc(x(chosen),y(chosen.value),8,0,Math.PI*2);c.fill();c.stroke();
 }
 function select(e){
  const rect=canvas.getBoundingClientRect();
  const pos=(e.clientX-rect.left)*canvas.width/rect.width;
  let i=0;
  for(let j=1;j<points.length;j++)if(Math.abs(x(points[j])-pos)<Math.abs(x(points[i])-pos))i=j;
  const mark=bounded(at((e.clientY-rect.top)*canvas.height/rect.height));
  if(i!==selected||mark!==level)show(i,mark);
 }
 canvas.onpointerdown=e=>{if(e.isPrimary){canvas.setPointerCapture(e.pointerId);select(e);}};
 canvas.onpointermove=e=>{if(e.pointerType==='mouse'||canvas.hasPointerCapture(e.pointerId))select(e);};
 canvas.onkeydown=e=>{
  if(['ArrowUp','ArrowDown'].includes(e.key)){
   e.preventDefault();e.stopPropagation();
   show(selected,bounded((level??points[selected].value)+(e.key==='ArrowUp'?1:-1)*tickSize(asset)));return;
  }
  const keys={Home:0,End:points.length-1,ArrowLeft:selected-1,ArrowRight:selected+1};
  if(!Object.hasOwn(keys,e.key))return;
  e.preventDefault();e.stopPropagation();show(keys[e.key]);
 };
 axis.append(node('span','',clock(first)),selectedTime,node('span','',clock(last)));
 box.append(line(subtitle(t('分时参考','Intraday')),value,pointer,latest),canvas,axis,
   hint(day+' · '+points.length+t(' 点 · 较昨收',' pts · vs prior close')+
    (afterHours?'':t(' · 分时源 ',' · Trace ')+cnTime(stamp).slice(11))));
 if(afterHours)box.append(hint(t('盘后记录至 ','After-hours through ')+cnTime(afterHours.last).slice(11,16)+
   t(' · 未计入日内曲线',' · Excluded from chart')));
 show(selected);
 return box;
}

// Separate view and data object. No writes to the main chart, holdings or alert state.
export async function showReference(get,t,asset,signal,navigate,{mode='reference',date,colors,archive,main,daily}={}){
 const go=(next,page=mode,when=day)=>navigate(next,page==='pcf'&&next.symbol!=='1.518880'?'reference':page,when);
 const body=get('study-body'),now=()=>Math.floor(Date.now()/1000),today=dayOf(now());
 const prior=priorSession(today);
 const day=(date===prior||date===today&&tradingDay(date))?date:tradingDay(today)?today:prior;
 const key=(asset.symbol[0]==='1'?'SH':'SZ')+asset.code;
 const series=mode==='delayed'||mode==='five';
 const source=mode==='matrix'?t('同屏对照','Compare'):mode==='pcf'?t('华安清单','HuaAn basket'):mode==='delayed'?'Yahoo':mode==='five'?t('新浪','Sina'):t('腾讯','Tencent');
 get('study-code').textContent=key+'   ·   '+source+'   ·   '+t('独立参考','Reference')+(series?'   ·   '+day:'');
 get('study-name').textContent=t(asset.name,asset.en);
 const choose=node('nav','cn-source-strip');
 choose.setAttribute('aria-label',t('切换独立数据来源','Switch reference source'));
 const tabs=[['reference',t('腾讯','Tencent'),t('分时','Intraday')],['delayed','Yahoo',day===today?t('1分K · 延时','1m bars · Lag'):t('历史 1分K','Past 1m')],
   ['five',t('新浪','Sina'),t('对照 5 分','5m check')]];
 if(asset.symbol==='1.518880')tabs.push(['pcf',t('华安','HuaAn'),t('申赎清单','Basket')]);
 for(const [page,label,text] of tabs){
   const btn=action(label,()=>go(asset,page),'','use-'+page);
   btn.setAttribute('aria-pressed',String(mode===page));btn.append(node('small','',text));choose.append(btn);
 }
 const section=node('div','cn-reference'),footer=node('div','cn-reference-links');
 const lookup=node('form','cn-reference-form');
 const input=labelInput({id:'ref-query',label:t('切换参考品种 · 主图不变','Change reference only'),tip:t('沪深代码或 SH / SZ 前缀','Code or SH / SZ prefix')});
 const send=action(t('查询','Lookup'),null,'cn-secondary');send.type='submit';
 const error=hint('');error.hidden=true;
 lookup.append(input,send);
 lookup.onsubmit=e=>{
   e.preventDefault();const value=get('ref-query').value.toUpperCase().trim();
   const asset=shareFor(value);
   const index=indices.find(i=>i.code===value||(i.symbol[0]==='1'?'SH':'SZ')+i.code===value);
   if(/^\d{6}$/.test(value)&&asset&&index){error.textContent=t('同码，请加 SH 或 SZ 前缀。','Ambiguous code. Add SH or SZ.');error.hidden=false;return;}
   if(!asset&&!index){error.textContent=t('未识别，请核对代码。','Unrecognized code.');error.hidden=false;return;}
   go(index||asset);
 };
 const menu=line();
 for(const a of indices.slice(0,4))menu.append(action(t(a.name,a.en),()=>go(a)));
 footer.append(lookup,error,menu,fundPicker(t,symbol=>go(shareFor(symbol))));
 const policy=line(hint(t('仅供查看，不参与盈亏、提醒或 AI。','View only. Excluded from P/L, alerts and AI.')),action(t('查 Tushare 收录','Tushare coverage'),()=>archive(asset),'','reference-archive'),link(t('TradingView 查图','TradingView chart'),tvSymbol(asset)));
 if(mode!=='matrix')policy.prepend(action(t('同屏对照','Compare sources'),()=>go(asset,'matrix'),'','use-matrix'));
 if(daily&&dailySpec(asset))policy.prepend(action(t('SparkData 日 K','SparkData daily'),()=>daily(asset),'cn-secondary','use-daily'));
 policy.classList.add('cn-source-notice');
 body.append(choose,policy,section,footer);
 if(mode==='matrix')return showSourceTable({section,asset,t,signal,go,archive,main});
 if(mode!=='reference'){
   section.classList.add('cn-supplement');
   return showSupplement({section,asset,t,signal,go,mode,day,colors});
 }
 section.append(hint(t('正在读取腾讯公开行情…','Reading Tencent data…')));
 try{
   const {reference:r}=await loadPublic('reference',asset,day,signal);
   if(signal.aborted||!section.isConnected)return;
   if(!r||r.provider!=='tencent'||r.symbol!==asset.symbol||!r.bars?.length||!Number.isInteger(r.stamp))throw Error('SOURCE');
   get('study-name').textContent=r.name;
   const last=r.bars.at(-1),first=r.bars[0],origin=first.close;
   const values=r.bars.map(b=>(b.close/origin-1)*100);
   const live=node('div','cn-ref-live');
   const top=line(hint(t('报价时间 ','Quote as of ')+cnTime(r.stamp).replace('T',' ')),action(t('刷新','Refresh'),()=>go(asset)));
   section.replaceChildren(top,live,subtitle(t('已收日线','Completed daily bars')),
    hint(first.day+'  →  '+last.day+t(' · 原始日线',' · Raw daily')),
    grid(field(t('收盘','Close'),price(last.close,asset)),field(t('区间变化','Change'),percent(values.at(-1)),values.at(-1))),
    miniTrace(values,false,t),hint(last.day+'   '+t('开 ','O ')+price(last.open,asset)+t('   高 ','   H ')+price(last.high,asset)+t('   低 ','   L ')+price(last.low,asset)));
   if(r.intraday?.points?.length)live.after(referenceTrace(r,asset,t));
   if(!r.match&&r.quotePrevious!=null)section.append(hint(t('前收口径待核 · 快照 ','Previous close unconfirmed · snapshot ')+price(r.quotePrevious,asset)+t(' · 前日日线 ',' · prior daily ')+price(r.previous,asset)));
   function paint(){
    const time=now(),p=phase(time),valid=r.match&&r.current>0&&dayOf(time)===dayOf(r.stamp)&&time>=r.stamp&&time-r.stamp<=180&&
      ['morning','afternoon'].includes(p)&&p===phase(r.stamp);
    live.replaceChildren();
    if(!valid){
     const pre=['before','auction','gap'].includes(p);
     if(p==='closed'&&dayOf(r.stamp)===dayOf(time)){
      live.append(hint(t('盘后 · 盘口已隐藏，报价时间不代表成交。','After close · Depth hidden. Quote time is not trade time.')));
      return;
     }
     live.append(hint(pre?t('盘前仅展示已收日线，报价时间不代表成交。','Before open, only closed daily bars are shown. Quote time is not a trade.'):
      t('当前无可核实的连续交易报价，盘口已隐藏。','No verified continuous-session quote. Depth is hidden.')));
     return;
    }
    const change=(r.current/r.previous-1)*100;
    live.append(grid(field(t('盘中参考','Reference'),price(r.current,asset),change),field(t('较昨收','Day change'),percent(change),change)));
    if(r.depth){
     live.append(subtitle(t('五档参考','Five-level snapshot')));
     const table=node('div','cn-study-table');
     for(const col of [t('档位','Level'),t('买价','Bid'),t('卖价','Ask'),t('价差','Spread')])table.append(node('small','',col));
     r.depth.bid.forEach((bid,i)=>{
      const ask=r.depth.ask[i];
      const quote=level=>{const b=node('strong','',price(level.price,asset));b.dataset.move=level.price>r.previous?'up':level.price<r.previous?'down':'';return b;};
      table.append(node('span','',String(i+1)),quote(bid),quote(ask),node('span','',price(ask.price-bid.price,asset)));
     });
     live.append(table,hint(t('数量单位未核，暂只显示各档价格与同档价差。延迟未知。非 Level-2。','Prices and spread per level. Size units and delay unknown. No Level 2.')));
    }
   }
   paint();
   if(r.current){
    const expires=r.stamp+181;
    const cutoff=Date.parse(dayOf(r.stamp)+(phase(r.stamp)==='morning'?'T11:30:00+08:00':'T14:57:00+08:00'))/1000;
    const updateTimer=setTimeout(paint,Math.max(1,(Math.min(expires,cutoff)-now())*1000+100));
    signal.addEventListener('abort',()=>clearTimeout(updateTimer),{once:true});
   }
 }catch{
  if(!signal.aborted)section.replaceChildren(hint(t('腾讯行情暂不可核实，请稍后重试。','Reference unavailable or unchecked. Retry later.')),action(t('重试','Retry'),()=>go(asset)));
 }
}
