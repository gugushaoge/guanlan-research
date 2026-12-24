import {cnTime,percent,price,shareFor,snapshot,slot} from './cn-market.js';
import {minuteWindow} from './cn-tools.js';
import {publicSources,publicBrief,cleanEvent,eventStudy} from './cn-events.js';
import {coordinate,drawGuide} from './cn-crosshair.js';
import {plot} from './cn-plot.js';
import {action,hint,link,node,subtitle,line,grid,field} from './cn-research-view.js';

export function readExample(data,now=Date.now()/1000){
 const asset=shareFor(data?.symbol),at=data?.minutes?.fetchedAt;
 if(!asset||asset.symbol!==data.symbol||!Number.isSafeInteger(at)||at>now||!Number.isSafeInteger(data?.daily?.fetchedAt)||
    data.daily.fetchedAt>now||
    Math.abs(data.daily.fetchedAt-at)>600)throw Error('ARCHIVE');
 const s=snapshot(asset,data.daily,at),win=minuteWindow(s,data.minutes,at);
 const item=cleanEvent(data.article,at),event=eventStudy(item,win);
 if(!s.closed||!event||!event.results.every(r=>r.available)||win.completed.length!==240||
    item?.symbol&&item.symbol!==asset.symbol)throw Error('EVIDENCE');
 return {asset,s,win,item,event};
}
// Optional, read-only companion supplied by an authorized local host.
// A recorded session cannot change the active symbol or register a live event.
export async function loadRecording(signal){
 const response=await fetch('/api/desktop-chart/event-example',{method:'POST',headers:{'content-type':'application/json'},body:'{}',signal,redirect:'error'});
 if(!response.ok)throw Error('READ');
 const data=await response.json();
 return {data,...readExample(data)};
}
export async function showExample(get,t,signal,colors,goBack,fromDaily=false){
 const body=get('study-body');
 const slotBox=node('div','cn-example');
 body.replaceChildren(line(action(fromDaily?t('‹ 返回历史日线','‹ Back to daily history'):t('‹ 返回资讯','‹ Back to news'),goBack)),slotBox);
 slotBox.append(hint(t('正在读取本机留存的样本…','Loading a local recording…')));
 try{
  const {data,asset,s,win,item,event}=await loadRecording(signal);
  if(signal.aborted||!slotBox.isConnected)return;
  get('study-name').textContent=t(asset.name,asset.en);
  get('study-code').textContent=t('历史案例 · ','Recorded · ')+asset.code+' · '+s.day;
  const chart=node('canvas','cn-recorded-chart');
  chart.setAttribute('aria-label',t('历史分时与新闻所在分钟','Recorded session with the event minute'));
  chart.tabIndex=0;chart.setAttribute('role','slider');
  const navigate=node('div','cn-record-navigation');
  slotBox.replaceChildren(hint(t('本机留存 · 历史分时，不触发提醒','Recorded data. No alerts.')),
   node('h3','cn-headline',item.title),hint(t(...publicSources[item.source])+' · '+cnTime(item.time).replace('T',' ')+' UTC+8'),chart,
   navigate,
   subtitle(t('同期变化','Event window')),hint(t('基准 · ','Baseline · ')+cnTime(event.start-60).slice(11,16)+t(' 分钟柱收盘 ',' bar close ')+price(event.base,asset)),
   hint(t('第 1 根为发布所在的 ','Bar 1 is the release bar at ')+cnTime(event.start).slice(11,16)+t(' 分钟柱。','.')));
  for(const r of event.results){
    const label=r.size+t(' 根 · ',' bar'+(r.size===1?'':'s')+' · ')+cnTime(r.end-60).slice(11,16)+t(' 柱',' bar');
    slotBox.append(grid(field(label,percent(r.change),r.change),
      field(t('均量倍数','Relative volume'),Number.isFinite(r.volumeRatio)?r.volumeRatio.toFixed(2)+'×':'—')));
  }
  const brief=node('textarea');brief.readOnly=true;brief.hidden=true;brief.id='cn-example-text';
  brief.value=publicBrief(item,win,t);brief.setAttribute('aria-label',t('公开样本摘要','Public brief'));
  slotBox.append(hint(t('首根含发布分钟。均量与发布前 5 根相比。同期变化不能证明因果。','Includes the release minute. Volume vs prior five bars. Timing cannot establish causation.')),
   line(link(t('原文','Article'),item.url),action(t('公开摘要','Public brief'),()=>{
     brief.hidden=!brief.hidden;
     if(!brief.hidden){brief.focus();brief.select();brief.scrollIntoView({block:'nearest'});}
   },'cn-secondary','show-example')),brief,hint(t('东方财富 · 分时数据留存于 ','Eastmoney · Recorded ')+cnTime(data.minutes.fetchedAt).replace('T',' ')+' UTC+8'));
  recordedPlot({chart,asset,win,event,s,t,colors,signal,navigate});
 }catch{if(!signal.aborted)slotBox.replaceChildren(hint(t('留存样本不可核实。','Recorded example unavailable.')));}
}

function recordedPlot({chart,asset,win,event,s,t,colors,signal,navigate}){
 const bars=win.completed,st={s,asset,bars,colors,tf:'1m'};
 const origin=slot(event.start),read=node('output'),row=line();
 let index=origin,point=null,geometry=null,frame=0;
 chart.setAttribute('aria-valuemin','1');chart.setAttribute('aria-valuemax',String(bars.length));
 const targets=[0,1,5,15];
 for(const n of targets){
  const label=n===0?t('基准','Base'):n===1?t('发布','News'):n+t(' 根',' bars');
  const btn=action(label,()=>select(origin+n-1),'','jump-'+n);
  btn.title=cnTime(bars[origin+n-1].time).slice(11,16)+t(' 分钟柱收盘',' bar close');
  row.append(btn);
 }
 navigate.append(read,row,hint(t('蓝点标记发布分钟。拖动后，空心圈和轴标显示自选价。','Blue marks the release. Drag to choose a price. The ring and axis labels show that level.')));
 function draw(){
  frame=0;
  if(signal.aborted||!chart.isConnected||!chart.clientWidth)return;
  geometry=plot(chart,{asset,bars,tf:'1m',previous:s.previous,p:colors,ma:false,volume:true,english:t(false,true),
   times:[event.start],pinned:null,free:point||{time:bars[index].time}},chart.clientWidth,250,Math.min(devicePixelRatio||1,3));
  const bar=bars[index];
  drawGuide(chart,st,geometry,point||{time:bar.time,value:bar.close});
  read.textContent=cnTime(bar.time).slice(11,16)+t('  收盘 ','  Close ')+price(bar.close,asset)+
    (point?t('   ·   自选价 ','   ·   Level ')+price(point.value,asset):'   ·   '+percent((bar.close/event.base-1)*100)+t(' 较基准',' vs base'));
  chart.setAttribute('aria-valuenow',String(index+1));chart.setAttribute('aria-valuetext',read.textContent);
  targets.forEach((n,i)=>row.children[i].setAttribute('aria-pressed',String(!point&&index===origin+n-1)));
 }
 function select(n,p=null){
  index=Math.max(0,Math.min(bars.length-1,n));point=p;
  if(!frame)frame=requestAnimationFrame(draw);
 }
 function move(e){
  if(!e.isPrimary||!geometry)return;
  const r=chart.getBoundingClientRect(),p=coordinate(st,geometry,e.clientX-r.left,e.clientY-r.top);
  if(p)select(slot(p.time),p);
 }
 chart.onpointerdown=e=>{if(e.isPrimary){chart.setPointerCapture(e.pointerId);move(e);}};
 chart.onpointermove=e=>{if(chart.hasPointerCapture(e.pointerId))move(e);};
 chart.onkeydown=e=>{
  const steps={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:239,Enter:origin,ArrowUp:index+1,ArrowDown:index-1};
  if(!Object.hasOwn(steps,e.key))return;
  e.preventDefault();e.stopPropagation();select(steps[e.key]);
 };
 const resize=new ResizeObserver(draw);
 resize.observe(chart);signal.addEventListener('abort',()=>{resize.disconnect();cancelAnimationFrame(frame);},{once:true});
}
