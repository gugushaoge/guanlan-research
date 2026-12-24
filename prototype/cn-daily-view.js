import {cnTime,dayOf,indices,percent,price,precision,tradingDay,priorSession} from './cn-market.js';
import {action,field,grid,hint,line,link,node,subtitle} from './cn-research-view.js';
import {dailySpec,loadDaily,compareClose} from './cn-daily.js';
import {dailyPlot} from './cn-daily-plot.js';
import {loadRecording} from './cn-example.js';
import {matchRecording} from './cn-recording.js';
import {checkedBasket} from './cn-source-study.js';
import {readMorning,tvSymbol} from './cn-market-lens.js';
import {loadPublic} from './cn-wire.js';
import {estimatePosition} from './cn-scenario.js';

const fmt=(v,n=2)=>Number.isFinite(v)?v.toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n}):'—';
export async function showDaily(get,t,a,signal,{book,colors,back,retry,scenario,other,toEvent,initial}){
 const body=get('study-body'),spec=dailySpec(a),digits=precision(a),px=v=>price(v,a);
 const key=(a.symbol.startsWith('1.')?'SH':'SZ')+a.code;
 get('study-name').textContent=t(a.name,a.en);
 get('study-code').textContent=key+'  ·  SparkData  ·  '+t('盘后日 K','Daily review');
 const top=line(action(t('‹ 同屏对照','‹ Compare'),back,'cn-secondary','daily-back'),
   hint(other?t('异品种参考 · 主图不变','Different symbol · Main chart unchanged'):t('独立日线 · 不触发提醒','Independent history · No alerts')),
   link('TradingView',tvSymbol(a)));
 top.classList.add('cn-daily-nav');body.append(top);
 if(!spec){body.append(hint(t('此处仅接入 8 个指数、4 只 ETF 和 4 只股票。可返回对照其他来源。','Daily review supports 8 indices, 4 ETFs and 4 stocks. Return to compare other sources.')));return;}
 const resume=ts=>ts>Date.now()/1000?t(' 来源限频，最早可在 ',' Rate limited. Earliest retry ')+cnTime(ts).replace('T',' ')+t('（北京时间）再查。',' Beijing.'):'';
 const busy=hint(t('正在核对日线和交易日…','Checking bars and trading dates…'));busy.role='status';body.append(busy);
 let series;
 try{series=await loadDaily(a,signal);}
 catch(e){
  if(signal.aborted)return;
  const msg={
   BUSY:t('另一份日线读取中。','A daily request is in progress.'),
   RATE:t('来源限频，已暂停。没有可用的本机记录。','Source rate limit. Paused. No local history available.'),
   KEYCHAIN:t('本机授权不可用。','Local authorization unavailable.'),
   NO_ROWS:t('来源未返回此品种日线。','No daily bars for this symbol.'),
   LOCKED:t('请重新解锁账户。','Unlock this account again.'),
   IDENTITY:t('品种或口径无法核实。','Symbol or units could not be verified.'),
   DAY:t('日期、重复行或收盘状态异常。','Invalid day, duplicate bar or unfinished session.'),
   VALUE:t('行情字段校验失败。','Invalid daily prices.')
  }[e.message];
  busy.textContent=(msg||t('日线暂不可用。','Daily source unavailable.'))+t(' 其他来源不会补入这张图。',' No other price feed will be substituted.');
  if(e.message==='RATE')busy.textContent+=resume(e.retryAt);
  if(e.message!=='RATE')body.append(action(t('重新读取','Retry'),retry,'','daily-retry'));return;
 }
 if(signal.aborted)return;
 const {bars,stamp,kind,until,halts,haltsKnown,gaps}=series,last=bars.at(-1);
 const stops=gaps.filter(g=>g.stopped),missing=gaps.filter(g=>!g.stopped);
 const revision=kind==='stock'?t('不复权','Unadjusted'):t('原始日行情','As reported');
 const status=series.fallback==='RATE'?t('来源限频 · 本机存档','Rate limited · Local archive'):
  series.fallback?t('更新未成功 · 本机存档','Refresh failed · Local archive'):series.cached?t('本机存档','Local archive'):t('已读取','Retrieved');
 busy.classList.add('cn-daily-source');
 busy.textContent=[status,revision,cnTime(stamp).replace('T',' ')+t(' 读取 · 北京时间',' fetched · Beijing'),t('查询截至 ','Through ')+until].join('  ·  ');
 if(series.retryAt)busy.textContent+=resume(series.retryAt);
 if(series.stale||missing.length){
  const warn=hint([series.stale?t('仅供历史回看','Historical only'):'',last?t('最后一根 ','Last bar ')+last.day:t('无可用日线','No daily bars'),
   missing.length?t('未核实 ','Unknown ')+missing.length+t(' 个交易日',' sessions'):''].filter(Boolean).join(' · '));
  warn.classList.add('cn-daily-warning');body.append(warn);
 }
 function history(){
  if(kind==='stock'){
   const info=hint(!haltsKnown?t('停复牌未能核实','Trading halts unverified'):!halts.length?t('查询期未返回停复牌记录','No halt record returned for this period'):
     halts.map(h=>t('停牌 ','Halted ')+h.start+' · '+(h.end?t('复牌 ','Resumed ')+h.end:t('复牌日未核实','Resumption unverified'))).join(' / '));
   info.id='cn-daily-halts';body.append(info);
  }
  if(gaps.length){
   const dl=node('details','cn-daily-gaps');
   dl.append(node('summary','',t('查看缺口','Review gaps')+' · '+stops.length+t(' 日停牌',' halted')+' · '+missing.length+t(' 日待核',' unknown')));
   for(const [rows,title] of [[stops,t('停牌','Halted')],[missing,t('未核实','Unverified')]])if(rows.length)dl.append(hint(title+'  '+rows.map(g=>g.day.slice(5)).join('、')));
   body.append(dl);
  }
 }
 if(!last){history();return;}
 if(kind==='stock')get('study-name').textContent=t(last.name,a.en);
 const wrap=node('div','cn-daily-layout'),main=node('section','cn-daily-main'),rail=node('aside','cn-daily-side');
 const date=node('span'),amount=node('strong'),move=node('span'),at=node('span','cn-daily-pointer');
 const line1=line(date,amount,move,at);line1.classList.add('cn-daily-quote');line1.id='cn-daily-quote';
 const ma5=node('span'),ma20=node('span'),turn=node('span');
 const legend=line(ma5,ma20,turn);legend.classList.add('cn-daily-legend');
 const canvas=node('canvas','cn-daily-plot');canvas.id='cn-daily-plot';
 const stats=node('div','cn-daily-stats'),cross=node('div','cn-daily-compare');
 const reset=action(t('回末根','Last bar'),()=>plot.reset(),'cn-secondary','daily-reset');
 const privateLine=action(t('我的参考线','My levels'),toggle,'cn-secondary','daily-levels');
 privateLine.setAttribute('aria-pressed','false');
 const forecast=action(t('用 '+a.code+' 收盘价试算','Use '+a.code+' close'),()=>{if(chosen?.close)scenario({symbol:a.symbol,day:chosen.day,close:chosen.close});},'cn-secondary','daily-sim');
 const actions=line(reset,privateLine);if(a.share)actions.append(forecast);
 const privateArea=node('section','cn-daily-private');privateArea.hidden=true;
 const cap=hint(t('拖动选日、选价。左右换日，上下选价。指针价是假设值。','Drag to explore. Left/right for date, up/down for price. Pointer prices are hypothetical.'));
 main.append(line1,legend,canvas,actions,cap);
 if(a.share)main.append(hint(t('试算只预填 '+key+' 所选日的收盘价。可手动填成本，主图不变。','Only the '+key+' close is prefilled. Enter a cost manually. Main chart stays unchanged.')));
 main.append(privateArea);
 const navPanel=node('div','cn-daily-nav-check');
 let basket=null;
 const seek=action(t('核对华安净值','Check HuaAn NAV'),async()=>{
  seek.disabled=true;
  navPanel.replaceChildren(hint(t('正在核对申赎清单…','Checking fund filing…')));
  try{
   const at=Math.floor(Date.now()/1000),d=dayOf(at);
   const dto=await loadPublic('pcf',a,tradingDay(d)?d:priorSession(d),signal);
   if(signal.aborted)return;
   checkedBasket(dto.basket,at);basket=dto.basket;
   navDetails();
  }catch{
   if(!signal.aborted)navPanel.replaceChildren(hint(t('华安清单暂不可核实。','HuaAn filing unavailable.')));
  }finally{seek.disabled=!!basket;}
 },'cn-secondary','daily-nav');
 function navDetails(){
  if(!basket)return;
  const paired=chosen?.day===basket.navDay&&chosen.close>0;
  const nav=field(t('华安净值 ','HuaAn NAV ')+basket.navDay,fmt(basket.nav,4));
  navPanel.replaceChildren(nav);
  if(paired){
   const gap=(chosen.close/basket.nav-1)*100;
   navPanel.append(field(t('收盘相对同日净值','Close vs same-day NAV'),percent(gap),gap));
  }
  navPanel.append(hint(paired?t('按收盘价与同日净值计算，和来源公布的折溢价分列。','Calculated from the close and same-day NAV. Source premium is shown separately.'):
   t('交易日期不一致或无行情，不计算差额。','Different dates or no price. No comparison.')));
 }
 const heading=subtitle(t('当日行情','Session details'));
 rail.append(heading,stats);
 if(kind==='fund')rail.append(hint(t('折溢价为 SparkData 日指标，口径未核实。盘中 IOPV 未接入。','Daily premium from SparkData. Basis unconfirmed. No live IOPV.')));
 if(a.symbol==='1.518880')rail.append(seek,navPanel);
 rail.append(subtitle(t('同日收盘核对','Same-day close check')),cross);
 wrap.append(main,rail);body.append(wrap);
 history();
 const sourceUnit=series.amountUnit==='亿元'?t('成交额单位为亿元。','Turnover is in CNY 100M.'):t('成交额由万元换算为亿元。','Turnover is converted from CNY 10K to CNY 100M.');
 body.append(hint(t('北京时间 15:30 后才查询当日。','Today is queried after 15:30 Beijing. ')+sourceUnit+
   t('均线以完整收盘价计算。历史数据不进入实时盈亏或 AI。',' Moving averages use completed closes. This history is excluded from live P/L and AI.')));
 let shown=false,archive=null,checking=true,chosen=null,outside=[],record=null,levels=[];
 function toggle(){
  shown=!shown;privateLine.setAttribute('aria-pressed',String(shown));privateArea.hidden=!shown;
  privateArea.replaceChildren();record=shown?book.get(a):null;
  levels=record?[[t('成本','Cost'),record.cost,colors.line],[t('下限','Lower'),record.lower,colors.down],[t('上限','Upper'),record.upper,colors.up]]
   .filter(([,p])=>p).map(([label,price,color])=>({label,price,color})):[];
  plot.levels(levels);
 }
 function levelsText(){
  if(!shown)return;
  privateArea.replaceChildren();
  if(!levels.length){privateArea.append(hint(t('本机尚无该品种的成本或提醒线。','No cost or alert levels saved for this symbol.')));return;}
  const row=line();
  for(const level of levels){
   const item=node('span','',level.label+' '+(level.price===record.cost?String(level.price):px(level.price))+
    (chosen?.close?' · '+percent((level.price/chosen.close-1)*100):'')+(outside.includes(level)?t('（图外）',' (off chart)'):''));
   item.style.color=level.color;row.append(item);
  }
  privateArea.append(row);
  if(record.cost&&chosen?.close){
   try{
    const x=estimatePosition(a,{cost:record.cost,quote:chosen.close.toFixed(digits),quantity:record.quantity});
    privateArea.append(hint(t('距成本回本价 ','Break-even ')+px(x.current.even)+' · '+(x.current.needed>0?t('还需上涨 ','rise required ')+percent(x.current.needed):t('已达到','reached'))));
   }catch{privateArea.append(hint(t('无法完成回本试算。','Break-even unavailable.')));}
  }
  privateArea.append(hint(t('当前本机设置与历史收盘对照，未计卖出费用。不会保存或触发。','Current local levels vs historical close. No exit fees, changes or triggers.')));
 }
 function compare(){
  if(!chosen?.close){cross.replaceChildren(hint(t('无收盘价','No close')));return;}
  const paired=compareClose(archive,a,chosen);
  if(!paired){
   cross.replaceChildren(hint(checking?t('读取本机归档…','Reading archive…'):archive?t('Tushare 归档没有该日该品种。','No matching Tushare close.'):t('Tushare 归档未核实。','Tushare archive unavailable.')));return;
  }
  const msg=paired.match?t('四舍五入到 '+paired.places+' 位小数一致','Agree rounded to '+paired.places+' decimals'):t('读数有差异，保留各自原值','Values differ. Both retained.');
  cross.replaceChildren(line(field('SparkData',px(chosen.close)),field('Tushare',fmt(paired.value,4))),hint(msg+' · '+chosen.day));
 }
 function select(b,pointer,end,off){
  heading.textContent=b.day+' · '+t('历史行情','History');
  chosen=b;outside=off;reset.disabled=end;forecast.disabled=!b.close;
  date.textContent=b.day;amount.textContent=b.close?px(b.close):b.stopped?t('停牌','Halted'):t('未核实','Unknown');
  move.textContent=b.close?percent(b.move):'';
  line1.dataset.move=b.move>0?'up':b.move<0?'down':'';
  at.textContent=pointer==null?'':t('指针 ','Pointer ')+px(pointer);
  ma5.textContent='MA5 '+px(b.ma5);ma20.textContent='MA20 '+px(b.ma20);
  turn.textContent=t('成交额 ','Value ')+(b.amount==null?'—':fmt(b.amount)+t(' 亿',' × 100M'));
  stats.replaceChildren();
  if(b.close){
   const p=(zh,en,val)=>field(t(zh,en),px(val),val-b.previous);
   const table=grid(p('开','Open',b.open),p('高','High',b.high),p('低','Low',b.low),p('昨收','Prior',b.previous),
     field(t('成交额（亿）','Value (100M)'),fmt(b.amount)),field(t('换手率','Turnover'),b.turnover==null?'—':fmt(b.turnover)+'%'));
   if(kind==='fund')table.append(field(t('折溢价 · 来源值','Reported premium'),percent(b.premium),b.premium));
   stats.append(table);
  }else stats.append(hint(t('当天没有可核实的交易柱。','No verified bar for this date.')));
  levelsText();compare();navDetails();
 }
 const plot=dailyPlot(canvas,series,a,colors,t,signal,select,initial);
 if(toEvent&&a.symbol==='1.518880'){
  void loadRecording(signal).then(record=>{
   if(signal.aborted||!actions.isConnected)return;
   const {s,item,event}=record,match=matchRecording(a,bars,record);
   if(match.reason==='IDENTITY')return;
   const open=()=>toEvent(chosen?.day||s.day,record);
   if(match.reason){
    const message=match.reason==='DAY'?t('日线未覆盖该日','Date missing from daily bars'):
      t('收盘不同','Closes differ')+' · SparkData '+px(match.close);
    const note=hint(s.day+' · '+message+t(' · 东方财富 ',' · Eastmoney ')+px(match.wire)+t('。未标记。',' · No marker.'));
    note.id='cn-event-mismatch';
    actions.after(line(action(t('独立回放快讯','Open separate replay'),open,'cn-secondary','separate-event'),note));
    return;
   }
   const eventButton=action(t('快讯回放','Replay news')+' · '+cnTime(item.time).slice(5).replace('T',' '),open,'cn-secondary','daily-event');
   eventButton.title=item.title;
   const news=line(eventButton,hint(t('两源收盘相符 · 同期变化，不能据此归因','Closes agree · Timing alone does not establish cause')));
   news.classList.add('cn-daily-event');
   const note=hint(item.title+' · '+event.results.filter(r=>r.available).map(r=>r.size+t(' 根 ',' bars ')+percent(r.change)).join('  /  '));
   note.classList.add('cn-daily-event-text');actions.after(news,note);
   plot.news(s.day,open);
  }).catch(()=>{/* No recording means no marker. */});
 }
 try{
  const now=Math.floor(Date.now()/1000),day=dayOf(now);
  const r=await loadPublic('archive',indices[0],tradingDay(day)?day:priorSession(day),signal);
  if(signal.aborted)return;
  archive=readMorning(r.archive,now);
 }catch{/* This independently verified archive is optional. */}
 if(!signal.aborted){checking=false;compare();}
}
