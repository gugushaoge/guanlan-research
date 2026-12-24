import {cnTime,dayOf,percent,price,priorSession,slot,tradingDay} from './cn-market.js';
import {minuteReaction,eventMinute,prepareEvents,publicSources} from './cn-events.js';
import {loadPublic} from './cn-wire.js';
import {sourceChart} from './cn-source-chart.js';
import {node,action,link,line,subtitle,grid,field,hint} from './cn-research-view.js';

const hhmm=time=>cnTime(time).slice(11,16);
const now=()=>Math.floor(Date.now()/1000);
const number=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});

export function checkedBasket(b,at){
 if(b?.provider!=='huaan'||b.symbol!=='1.518880'||priorSession(b.day)!==b.navDay||
   tradingDay(b.day)!==true||b.day>dayOf(at)||b.basket!=='Au9999'||
   ![b.units,b.nav,b.unitNav].every(x=>Number.isFinite(x)&&x>0)||!Number.isFinite(b.estimated)||
   Math.abs(b.unitNav/b.units-b.nav)>.00005001)throw Error('BASKET');
}
function basketView(b,t){
 checkedBasket(b,now());
 const div=node('div','cn-basket');
 div.append(subtitle(t('申购赎回清单','Creation and redemption basket')),
   hint(t('华安基金 · 清单日 ','HuaAn filing · ')+b.day+t('，非盘中 IOPV',' · No live IOPV')),
   node('strong','cn-filing-day',t('上一交易日净值 · ','Prior session · ')+b.navDay),
   grid(field(t('每份净值','NAV per unit'),'¥ '+b.nav.toFixed(4)),
    field(t('最小单位资产净值','Basket NAV'),'¥ '+number(b.unitNav))),
   node('strong','cn-filing-day',t('清单参数 · ','Basket · ')+b.day),
   grid(field(t('最小申赎单位','Minimum basket'),b.units.toLocaleString('en-US')+t(' 份',' units')),
    field(t('每单位预估现金','Estimated cash'),'¥ '+number(b.estimated))),
   subtitle(t('清单成分','Basket component')),node('strong','','Au9999  ·  '+t('黄金9999','Gold 9999')),
   hint(t('预估现金按一个最小申赎单位列示。清单不代表基金实时持仓、当日资金净流入或盘中 IOPV。',
    'Estimated cash is per minimum basket. The file does not measure live holdings, net flows or intraday IOPV.')));
 return div;
}

export function validSeries(s,a,day,mode,at){
 const yahoo=mode==='delayed',period=yahoo?60:300;
 if(!['delayed','five'].includes(mode)||!s||s.provider!==(yahoo?'yahoo':'sina')||s.seconds!==period||s.day!==day||s.symbol!==a.symbol||
    !Number.isSafeInteger(s.checked)||s.checked>at+5||!Array.isArray(s.bars)||!s.bars.length||s.bars.length>14400/period||
    tradingDay(day)!==true)return false;
 const prior=priorSession(day);
 if(yahoo?(!Number.isSafeInteger(s.source)||s.source>s.checked):
    (s.compared?.length!==2||s.compared[0]!==prior||s.compared[1]!==priorSession(prior)))return false;
 return s.bars.every((b,i)=>{
   if(!Number.isSafeInteger(b?.time)||b.time<=0||b.time+period>Math.min(s.checked,at)||
      (i>0&&s.bars[i-1].time>=b.time)||dayOf(b.time)!==day)return false;
   const k=slot(b.time);
   return k!==null&&(yahoo?k!==119&&k<237&&b.time+period<=s.source:k%5===0)&&
     [b.open,b.close,b.high,b.low].every(v=>Number.isFinite(v)&&v>0&&v<1e9)&&
     b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close);
 });
}

// This page reads neither the personal book nor the active primary snapshot.
// A selected minute stays local even when no news item exists.
export function rankObservations(rows,day,bars,until){
 const moments=new Map();
 for(const row of rows){
  const time=eventMinute(row.time);
  if(moments.has(time))continue;
  const result=minuteReaction(row,day,bars,until)?.results.find(r=>r.size===5);
  moments.set(time,result?.available?result:null);
 }
 return moments;
}
function observation({a,t,day,series,chart,signal}){
 const box=node('div','cn-source-observe'),summary=node('div','cn-source-window'),items=node('div','cn-source-news');
 const {bars}=series,byTime=new Set(bars.map(b=>b.time)),until=bars.at(-1).time+60;
 let picked=null;
 function choose(row){
   picked=row.url||null;
   if(!row.url)for(const el of items.querySelectorAll('button[aria-pressed]'))el.setAttribute('aria-pressed','false');
   const start=eventMinute(row.time);
   if(!byTime.has(start))return;
   const study=minuteReaction(row,day,bars,until);
   chart.point(start,start);
   const headline=row.url?link(row.title,row.url):node('strong','',t('自选时点','Selected minute')+'  '+hhmm(start));
   summary.replaceChildren(line(action(t('回起点','To start'),()=>{
     chart.point(start,start);for(const el of summary.querySelectorAll('button[aria-pressed]'))el.setAttribute('aria-pressed','false');
   },'','source-origin'),headline));
   if(row.url)summary.append(hint(t(...publicSources[row.source])+' · '+cnTime(row.time).slice(11)+' UTC+8'));
   if(!study){
     summary.append(hint(t('缺少紧邻的前一分钟收盘，无法建立基准。','No immediately preceding minute close.')));
     return;
   }
   const buttons=node('div','cn-source-returns');
   summary.append(hint(t('基准 ','Base ')+hhmm(start-60)+'  '+price(study.base,a)+t(' · 含选中分钟',' · Includes selected minute')),buttons);
   for(const r of study.results){
     const b=action('',()=>{
       chart.point(r.end-60,start);
       for(const el of buttons.children)el.setAttribute('aria-pressed',String(b===el));
     },'','source-result-'+r.size);
     const label=r.available?hhmm(r.end-60):t('缺柱','Gap');
     b.append(node('small','',r.size+t(' 根',r.size===1?' bar':' bars')+' · '+label),node('strong','',r.available?percent(r.change):'—'));
     b.disabled=!r.available;
     if(r.available)b.lastChild.dataset.move=r.change>0?'up':r.change<0?'down':'';
     buttons.append(b);
   }
   summary.append(hint(row.url?t('首根可能含发布前成交。同期变化不能证明因果。','The first minute includes earlier trades. Timing alone cannot prove cause.'):
     t('按选中分钟前一根收盘计算。跨缺口的窗口留空。','Changes use the preceding close. Windows with gaps remain blank.')));
 }
 const set=action(t('以选中分钟为起点','Use selected minute'),()=>choose({time:chart.selected().time}),'cn-secondary','source-pin');
 const show=action(t('找这天的新闻','Find news'),async()=>{
   show.disabled=true;if(picked){summary.replaceChildren();picked=null;chart.point(chart.selected().time,null);}
   items.replaceChildren(hint(t('正在匹配公开快讯…','Matching public news…')));
   try{
     const feed=await loadPublic('news',a,day,signal);
     if(signal.aborted||!items.isConnected)return;
     const rows=prepareEvents(feed.items,a,a.name).filter(r=>byTime.has(eventMinute(r.time)));
     const relevant=rows.filter(r=>r.group!=='other');
     const sourceHint=feed.missing?.length?t('部分来源缺失。','Some sources unavailable. '):'';
     items.replaceChildren(hint(sourceHint+rows.length+t(' 条与已收分钟匹配 · 仅为抽样',' matching headlines · sample only')));
     if(!rows.length)return;
     const field=node('input');field.type='search';field.placeholder=t('搜标题或时间，如 14:06','Search title or time, e.g. 14:06');
     field.setAttribute('aria-label',field.placeholder);field.id='cn-source-find';field.autocomplete='off';field.maxLength=50;
     const list=node('div','cn-matched-list'),legend=hint(''),buttons=line();
     let group=relevant.length?'focus':'all',matched=[],offset=0;
     const ranked=rankObservations(rows,day,bars,until);
     const groups=[['focus',t('相关','Related')],['all',t('全部','All')],['move',t('5 根波动','5-bar move')]];
     const more=action(t('更多','More'),()=>appendPage(),'cn-secondary','source-more');
     for(const [name,label] of groups){
       const button=action(label,()=>{group=name;render();},'','source-tab-'+name);
       button.dataset.group=name;buttons.append(button);
     }
     function appendPage(){
       const page=matched.slice(offset,offset+40);offset+=page.length;
       for(const {row,result} of page){
         const item=action('',()=>{
           choose(row);
           for(const b of list.children)b.setAttribute('aria-pressed',String(b===item));
           chart.box.scrollIntoView({block:'nearest'});
         });
         item.setAttribute('aria-pressed',String(picked===row.url));
         const stamp=node('small','',hhmm(row.time));
         if(result){
           const amount=node('strong','',percent(result.change));amount.title=a.code+t(' 同期变化',' concurrent move');
           stamp.append(amount);item.classList.add('cn-rank-move');
         }
         item.append(stamp,node('span','',row.title));list.append(item);
       }
       more.hidden=offset>=matched.length;
       more.textContent=t('再看 ','Next ')+Math.min(40,matched.length-offset)+t(' 条','');
       legend.textContent=(group==='move'?a.code+t(' 同期 5 根涨跌幅，按绝对值排序。与快讯的因果关系未证实。',' · Absolute 5-bar move, displayed with sign. No causal link established. '):'')+
         t(' 显示 ',' Showing ')+offset+' / '+matched.length;
     }
     function render(){
       for(const b of buttons.children)b.setAttribute('aria-pressed',String(b.dataset.group===group));
       const query=field.value.toLowerCase().trim();
       const hits=rows.filter(r=>(group!=='focus'||r.group!=='other')&&
          (!query||(hhmm(r.time)+' '+r.title).toLowerCase().includes(query)));
       matched=hits.map(row=>({row,result:group==='move'?ranked.get(eventMinute(row.time)):null}));
       if(group==='move')matched=matched.filter(m=>m.result).sort((a,b)=>Math.abs(b.result.change)-Math.abs(a.result.change)||b.row.time-a.row.time);
       list.replaceChildren();list.scrollTop=0;offset=0;
       if(!matched.length)list.append(hint(t('当前筛选没有匹配项，请试全部。','No matches in this filter. Try All.')));
       appendPage();
     }
     field.oninput=()=>{if(field.value&&group==='focus')group='all';render();};
     field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();list.querySelector('button')?.click();}};
     items.append(field,buttons,legend,list,more);render();

     if(!summary.firstChild){
       const pick=relevant[0]||rows[0];choose(pick);
       list.firstElementChild?.setAttribute('aria-pressed','true');
     }
   }catch{
     if(!signal.aborted)items.replaceChildren(hint(t('资讯暂不可用，可手选起点。','News unavailable. Select a minute instead.')));
   }finally{
     if(!signal.aborted){show.disabled=false;show.textContent=t('刷新新闻','Reload news');show.classList.add('cn-quiet-reload');}
   }
 },'cn-secondary','source-news');
 box.append(line(set,show),summary,items);
 return box;
}
export async function showSupplement({section,asset:a,t,signal,go,mode,day,colors}){
 const gold=mode==='pcf',yahoo=mode==='delayed',today=dayOf(now()),prior=priorSession(today);
 const result=node('div','cn-source-wide-grid'),refs=line(),tools=line(),reload=action(t('刷新','Reload'),()=>go(a,mode,day),'','source-refresh');
 if(!gold){
   for(const date of [today,prior]){
     if(tradingDay(date)!==true)continue;
     const b=action(date===today?t('今天','Today'):t('上个交易日','Prior session'),()=>go(a,mode,date),'',date===today?'source-today':'source-prior');
     b.setAttribute('aria-pressed',String(day===date));tools.append(b);
   }
   const badge=node('small',day===today?'':'cn-date-warning',day);
   const dates=node('div','cn-date-pick');dates.append(...tools.children);
   tools.append(dates,badge);
 }
 tools.classList.add('cn-source-tools');
 if(!gold)tools.append(reload);
 section.append(tools,result);
 if(gold)refs.append(link(t('华安清单','HuaAn file'),'https://www.huaan.com.cn/etf/518880/sgshqd.jsp'),
   link(t('上交所清单','SSE file'),'https://www.sse.com.cn/disclosure/fund/etflist/detail.shtml?fundid=518880'));
 else if(yahoo)refs.append(link('Yahoo Finance','https://finance.yahoo.com/quote/'+a.code+(a.symbol[0]==='1'?'.SS/':'.SZ/')),
   link(t('延迟说明','Delay policy'),'https://help.yahoo.com/kb/SLN2310.html'));
 else refs.append(link(t('新浪财经','Sina Finance'),a.etf?'https://finance.sina.com.cn/fund/quotes/'+a.code+'/bc.shtml':
   'https://finance.sina.com.cn/realstock/company/'+(a.symbol[0]==='1'?'sh':'sz')+a.code+'/nc.shtml'));
 section.append(refs);
 result.append(hint(t('正在读取独立来源…','Reading selected source…')));
 try{
   const data=await loadPublic(mode,a,day,signal);
   if(signal.aborted||!section.isConnected)return;
   if(gold){
     const info=basketView(data.basket,t);
     info.firstElementChild.append(reload);result.replaceChildren(info);return;
   }
   const s=data.series;
   if(!validSeries(s,a,day,mode,now()))throw Error('SERIES');
   const end=s.bars.at(-1).time+s.seconds;
   const header=node('div','cn-source-status');
   header.append(node('strong','',day!==today?t('历史分钟','Historical'):yahoo?t('延迟行情','Delayed'):t('仅供对照','Reference')),
    node('span','',s.bars.length+t(' 根 · 截至 ',' bars · through ')+hhmm(end)),
    node('small','',t('核对 ','Checked ')+cnTime(s.checked).slice(5).replace('T',' ')));
   if(yahoo&&dayOf(s.source)===s.day)header.append(node('small','',t('来源时间 ','Feed time ')+cnTime(s.source).slice(11)));
   const chart=sourceChart({a,t,signal,series:s,colors});
   result.replaceChildren(header,chart.box);
   if(yahoo)result.append(observation({a,t,day,series:s,chart,signal}),
    hint(t('Yahoo 一分钟线按起点标记。源内不补缺柱，排除 11:29 和 14:57 起的竞价时段。','Yahoo bars use start times. Gaps, 11:29 and the closing auction from 14:57 are excluded.')));
   else result.append(hint(t('按请求代码展示。新浪未回传代码，已与腾讯核对前两个交易日收盘价。柱末时标已换为起止时间。不可用于事件统计。',
    'Sina does not echo the code. Two prior closes matched Tencent. End labels are shown as intervals. Excluded from event studies.')));
 }catch{
   if(signal.aborted||!result.isConnected)return;
   result.replaceChildren(hint(gold?t('清单暂未核实，请查原文。','Basket unavailable or could not be verified. See the filing.'):
    yahoo?t('暂无可核对的一分钟线，可选上个交易日或其他来源。','No verified minute bars. Try a different session or source.'):
    t('未取得可对照的五分钟线，可能缺少前两日收盘或尚未收柱。','Five-minute bars unavailable. Two matching prior closes and completed intervals are required.')),
    action(t('重试','Retry'),()=>go(a,mode,day),'cn-secondary','retry-source'));
 }
}
