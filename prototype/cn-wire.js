import {cnTime,dayOf,priorSession,tradingDay,slot,price,percent} from './cn-market.js';
import {anchorEvent,eventStudy,screenEvents,prepareEvents,publicBrief,publicSources} from './cn-events.js';
import {action,link,node,labelInput,field,subtitle,hint,line,grid,miniTrace} from './cn-research-view.js';

export async function loadPublic(mode,asset,day,signal){
 const query=new URLSearchParams({mode,symbol:asset.symbol,day});
 const response=await fetch('/api/cn-research?'+query,{
  redirect:'error',cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])
 });
 if(!response.ok)throw Error('PUBLIC_DATA');
 const dto=await response.json();
 if(!dto?.ok||dto.symbol!==asset.symbol||dto.day!==day)throw Error('MISMATCH');
 return dto;
}
const related=new Set(['issuer','topic','mention']);
const strength={issuer:0,mention:1,topic:2,market:3,other:4};
const groups={
 issuer:['证券公告','Disclosure'],mention:['提及品种','Mention'],topic:['黄金主题','Gold topic'],
 market:['市场','Market'],other:['综合','Wire']
};
export function mountWire(get,t,{state,open,close,report,draw,locate,active}){
 const defaults=()=>({size:5,move:.05,minVolume:0,direction:'both'});
 let rule=defaults();
 const marks=get('marks'),body=get('study-body');
 let feed=[],missing=[],checked=0,identity='',task=null,error=false,filter='focus',enabled=false,selected=null;
 let count=18,lastMarks='',lastSelected=null,search='';
 const stamp=row=>cnTime(row.time).replace('T',' ');
 const title=row=>t(...groups[row.group])+' · '+t(...publicSources[row.source]);
 const format=n=>Number.isFinite(n)?n.toFixed(2)+'×':'—';
 function clear(){
   task?.abort();task=null;identity='';feed=[];missing=[];checked=0;error=false;selected=null;
   lastMarks='';lastSelected=null;marks.replaceChildren();search='';count=18;filter='focus';
   get('event-chip').hidden=true;
 }
 function matches(){
   const {s,tf,bars}=state();
   return feed.filter(i=>filter==='focus'?i.group!=='other':filter==='local'?related.has(i.group):
    filter==='chart'?s&&anchorEvent(i,bars,tf)>=0:filter==='notice'?i.source==='notice':true)
    .filter(i=>!search||i.title.toLowerCase().includes(search.toLowerCase()));
 }
 function copyPanel(item,win){
   const box=node('div','cn-brief'),pre=node('textarea');
   pre.id='cn-brief-text';pre.readOnly=true;pre.value=publicBrief(item,win,t);
   pre.setAttribute('aria-label',t('公开摘要预览','Public brief preview'));
   const status=hint(t('仅复制公开字段。在目标对话粘贴后由你发送。','Copy public fields only. Paste and send in the destination chat.'));
   box.append(subtitle(t('转到金融对话','Share with a finance chat')),pre,
    line(action(t('复制公开摘要','Copy public brief'),async()=>{
      try{
       await navigator.clipboard.writeText(pre.value);
       if(pre.isConnected)status.textContent=t('已复制。切换到金融对话，粘贴后确认发送。','Copied. Review in the finance chat before sending.');
      }catch{pre.focus();pre.select();status.textContent=t('已选中文字，请手动复制。','Selected for manual copying.');}
    },'cn-strong','copy-brief'),action(t('收起','Collapse'),()=>box.remove())),status);
   return box;
 }
 function view(item){
   if(!active('news')||!feed.includes(item))return;
   selected=item;
   const {s,tf,bars,win,compare,asset}=state();
   const study=eventStudy(item,win,compare);
   const index=anchorEvent(item,bars,tf);
   const linked=index>=0&&s&&['1m','1d'].includes(tf);
   const exact=dayOf(item.time)===s?.day&&slot(Math.floor(item.time/60)*60)!==null;
   const info=node('div','cn-event');
   info.append(line(action(t('‹ 返回资讯','‹ Back to news'),()=>render()),link(t('查看原文','Source'),item.url)),
     node('small','cn-wire-stamp',title(item)),node('h3','cn-headline',item.title),
     hint(stamp(item)+t(' 北京时间 · 来源展示时间',' UTC+8 · Source timestamp')));
   if(linked){
    info.append(action(tf==='1m'?t('定位到分时图','Show on intraday chart'):t('定位到日 K','Show on daily chart'),()=>{
      enabled=true;get('open-news').setAttribute('aria-pressed','true');lastSelected=item;close();locate(index);draw();
    },'cn-strong','locate-news'));
   }else if(exact&&tf!=='1m'){
    info.append(action(t('切到当日分时','Open intraday'),()=>{enabled=true;get('open-news').setAttribute('aria-pressed','true');lastSelected=item;close();locate(null,'1m');},'cn-strong','news-minute'));
   }
   if(study){
    info.append(subtitle(t('同期变化 · 分钟柱','Event window · 1m')),hint(t('基准 · ','Baseline · ')+cnTime(study.start-60).slice(11,16)+t(' 分钟柱收盘 ',' bar close ')+price(study.base,asset)));
    info.append(miniTrace(study.trace.map(v=>v?.change),true,t));
    info.append(hint(t('橙点为基准，蓝点为第 1、5、15 根收盘。','Orange marks the baseline. Blue marks closes 1, 5 and 15.')));
    const table=node('div','cn-study-table');
    const add=(v,cls='')=>table.append(node('span',cls,v));
    for(const label of [t('根数 · 截至','Bars · End'),t('涨跌','Return'),t('均量倍数','Rel. vol.'),t('超额','Excess')])add(label,'cn-minor');
    for(const r of study.results){
     add(r.size+t(' 根',' bars')+(r.available?' · '+cnTime(r.end).slice(11,16):''));
     const v=node('strong','',percent(r.change));v.dataset.move=r.change>0?'up':r.change<0?'down':'';table.append(v);
     add(format(r.volumeRatio));
     add(Number.isFinite(r.excess)?(r.excess>0?'+':'')+r.excess.toFixed(2)+' pp':'—');
    }
    info.append(table,hint(t('首根包含发布分钟，表中时间为柱结束时刻。均量与发布前 5 根相比。超额为相对所选指数的百分点差。缺柱、午休或尚未收完的窗口留空。','Includes the release minute. Volume uses the prior five bars. Excess is the difference from the selected index in percentage points. Gaps, breaks and unfinished windows are blank.')));
   }else{
    info.append(hint(!exact?t('该条不在当前分时交易段内，保留原始时间。','Outside the selected trading session. Original timestamp preserved.'):
     t('需同日已核实分时，且发布前须有完整分钟柱。','Requires verified same-day minutes and a complete prior bar.')));
   }
   info.append(hint(t('快讯时间可能晚于事件发生时间。仅作同期观察，不能证明因果或识别高频交易。','The event may predate the wire. Timing cannot establish causation or identify high-frequency trading.')));
   const share=action(t('预览公开摘要','Preview public brief'),()=>{
     const panel=copyPanel(item,win);
     share.replaceWith(panel);panel.scrollIntoView({block:'nearest'});
   },'cn-secondary','brief');
   info.append(share);body.replaceChildren(info);body.scrollTop=0;
 }
 function list(container){
   const subset=matches();container.replaceChildren();
   if(!subset.length)container.append(hint(task?t('正在读取公开资讯…','Fetching public news…'):error?t('来源暂不可用，可稍后刷新。','Feed unavailable. Refresh later.'):t('样本内没有匹配的资讯。','No matching items in this sample.')));
   for(const item of subset.slice(0,count)){
     const b=action('',()=>view(item),'cn-wire-item');
     b.dataset.source=item.source;
     b.append(node('small','',stamp(item).slice(5)+'  ·  '+title(item)),node('span','',item.title));
     container.append(b);
   }
   if(count<subset.length)container.append(action(t('加载更多','Load more')+' · '+(subset.length-count),()=>{count+=24;list(container);},'cn-secondary'));
 }
 function strategy(){
   if(!active('news'))return;
   const {win,compare,tf}=state();
   if(!win){
    body.replaceChildren(line(action(t('‹ 返回资讯','‹ Back to news'),()=>render())),subtitle(t('事件筛选','Event screen')),
     hint(t('请先打开当日分时。需已核实的完整分钟，缺口和午休不能跨越。','Open the intraday chart first. Only verified complete bars are eligible.')));
    if(tf!=='1m')body.append(action(t('切到分时','Open intraday'),()=>{close();locate(null,'1m');},'cn-strong'));
    return;
   }
   const form=node('form','cn-filter-form'),results=node('div','cn-scan-results');
   const fields=grid();
   const pick=(k,label,values)=>{
    const wrapper=node('label','cn-study-label',label),select=node('select');
    select.id='cn-scan-'+k;
    for(const [value,text] of values)select.append(new Option(text,value));
    select.value=String(rule[k]);wrapper.append(select);fields.append(wrapper);
   };
   pick('size',t('窗口（含发布柱）','Bars incl. event'),[1,5,15].map(x=>[x,x+t(' 根',' bars')]));
   pick('direction',t('方向','Direction'),[['both',t('双向','Both')],['up',t('上涨','Up')],['down',t('下跌','Down')]]);
   fields.append(labelInput({id:'scan-move',label:t('绝对变化 ≥ %','Abs. move ≥ %'),value:rule.move,limit:8}),
    labelInput({id:'scan-volume',label:t('均量倍数 ≥','Volume ratio ≥'),value:rule.minVolume,limit:8}));
   const submit=action(t('应用筛选','Apply screen'),null,'cn-strong','scan-go');submit.type='submit';
   form.append(fields,line(submit,action(t('重置','Reset'),()=>{rule=defaults();strategy();})));
   body.replaceChildren(line(action(t('‹ 返回资讯','‹ Back to news'),()=>render())),subtitle(t('事件筛选','Event screen')),form,
     hint(t('沿用当前资讯分类和搜索词。按同一分钟合并，按绝对涨跌排序。均量倍数填 0 即不限。仅作历史筛选，不下单。','Uses the current category and search. Groups by minute and sorts by absolute return. Set volume to 0 to ignore it. Historical screen only.')),results);
   body.scrollTop=0;
   function calculate(){
    const read=k=>{
      const s=get('scan-'+k).value.trim();
      return /^\d+(\.\d+)?$/.test(s)?Number(s):NaN;
    };
    try{
     const next={size:read('size'),direction:get('scan-direction').value,move:read('move'),minVolume:read('volume')};
     const scanned=screenEvents(matches(),win,compare,next);
     rule=next;
     results.replaceChildren(grid(field(t('命中分钟','Hits'),String(scanned.hits.length)),
      field(t('可核 / 样本分钟','Eligible / sampled'),scanned.evaluated+' / '+scanned.sample)));
     if(!scanned.hits.length)results.append(hint(t('无符合条件的完整窗口。','No matching complete windows.')));
     for(const hit of scanned.hits){
      const container=node('div','cn-match'),{change,volumeRatio}=hit.result;
      const text=node('strong','',percent(change));
      text.dataset.move=change>0?'up':change<0?'down':'';
      container.append(line(node('span','',cnTime(hit.minute).slice(11,16)),text,hint(format(volumeRatio))));
      for(const item of hit.items)container.append(action(item.title,()=>view(item),'cn-wire-item'));
      results.append(container);
     }
    }catch{results.replaceChildren(hint(t('变化范围 0 至 100，均量倍数 0 至 1000。','Use 0 to 100 for move and 0 to 1000 for volume.')));}
   }
   form.onsubmit=e=>{e.preventDefault();calculate();};calculate();
 }

 function render(){
   if(!active('news'))return;
   selected=null;
   const {s,asset,tf}=state();
   const head=node('div','cn-wire-top'),switcher=line(),box=node('div','cn-wire-list');
   const toggle=action(enabled?t('隐藏事件标记','Hide markers'):t('在图上标记','Mark chart'),()=>{
     enabled=!enabled;
     get('open-news').setAttribute('aria-pressed',String(enabled));
     if(enabled&&['1m','1d'].includes(tf)){close();draw();return;}
     if(enabled){close();locate(null,'1d');return;}
     close();draw();
   },'cn-secondary','markers');
   toggle.disabled=!feed.length||!s;toggle.setAttribute('aria-pressed',String(enabled));
   const update=action(task?t('读取中…','Loading…'):t('刷新','Refresh'),()=>void load(true),'','update-news');
   update.disabled=!!task;
   const screen=action(t('事件筛选','Screen'),strategy,'cn-secondary','scan');
   screen.disabled=!!task||!feed.length;
   head.append(line(toggle,screen,update));
   if(get('last').dataset.example==='true'){
    head.append(action(t('历史案例 · 518880 快讯与分时','Recorded · 518880 news on chart'),()=>open('example'),'cn-wire-example','example'));
   }
   head.append(hint((checked?cnTime(checked).slice(11,16)+' · ':'')+t('市场快讯抽样 · 北京时间 · 同期 ≠ 因果','Sampled wires · UTC+8 · Timing ≠ cause')));
   if(error&&feed.length)head.append(hint(t('本次刷新失败，保留上次快讯。','Refresh failed. Showing the prior sample.')));
   if(missing.length)head.append(hint(t('部分未取到 · ','Unavailable · ')+missing.filter(k=>Object.hasOwn(publicSources,k)).map(k=>t(...publicSources[k])).join(' / ')));
   const labels=[['focus','要闻','Highlights'],['chart','图内','On chart'],['local','相关','Related'],['all','全部','All']];
   if(asset.share&&!asset.etf)labels.splice(3,0,['notice','公告','Filings']);
   for(const [id,z,e]of labels){
     const b=action(t(z,e),()=>{filter=id;count=18;render();draw();});
     b.setAttribute('aria-pressed',String(filter===id));b.dataset.filter=id;switcher.append(b);
   }
   const input=node('input');input.type='search';input.placeholder=t('筛选标题','Filter headlines');input.value=search;
   input.setAttribute('aria-label',input.placeholder);input.id='cn-wire-search';
   input.oninput=()=>{count=18;search=input.value.trim();list(box);draw();};
   head.append(switcher,input);
   if(!s)head.append(hint(t('主行情缺失，可阅读资讯，暂停事件统计。','Quotes unavailable. News is readable without event statistics.')));
   body.replaceChildren(head,box);list(box);body.scrollTop=0;
 }
 async function load(force=false){
   const {asset,s,name}=state();
   const today=dayOf(Date.now()/1000);
   const day=s?.day||(tradingDay(today)?today:priorSession(today));
   if(!day)return render();
   const id=asset.symbol+'/'+day;
   if(identity!==id){clear();identity=id;}
   if(task||!force&&checked&&Date.now()/1000-checked<120)return render();
   const job=task=new AbortController();error=false;
   if(!selected)render();
   try{
    const data=await loadPublic('news',asset,day,job.signal);
    if(task!==job||state().asset!==asset||state().s?.day!==s?.day)return;
    feed=prepareEvents(data.items,asset,name);
    checked=data.checked;missing=data.missing||[];
    if(lastSelected)lastSelected=feed.find(i=>i.url===lastSelected.url)||null;
   }catch{if(job===task)error=true;}
   finally{
    if(job===task){
     task=null;
     if(!selected)render();
     lastMarks='';draw();
    }
   }
 }
 function paint(g){
  const {bars,tf,s}=state(),chip=get('event-chip');
  const id=s?.asset.symbol+'/'+s?.day;
  if(!enabled||!g||!['1m','1d'].includes(tf)||identity!==id){
   marks.replaceChildren();lastMarks='';chip.hidden=true;return;
  }
  const key=[id,g.start,g.count,g.l,g.unit,g.bottom,bars.at(-1)?.time,tf,checked,lastSelected?.url,filter,search].join('/');
  if(key===lastMarks)return;
  lastMarks=key;marks.replaceChildren();
  const points=[];
  for(const row of matches()){
   const i=anchorEvent(row,bars,tf);
   if(i<0)continue;
   const n=tf==='1m'?slot(bars[i].time):i-g.start;
   if(n<0||n>=g.count)continue;
   points.push({row,x:g.l+(n+.5)*g.unit,i});
  }
  const showing=lastSelected&&points.some(a=>a.row.url===lastSelected.url);
  points.sort((a,b)=>Number(b.row===lastSelected)-Number(a.row===lastSelected)||strength[a.row.group]-strength[b.row.group]||b.row.time-a.row.time);
  const placed=[];
  for(const {row,x,i} of points){
   if(placed.some(v=>Math.abs(v-x)<32))continue;
   const dot=action('',()=>{lastSelected=row;locate(i);open('news',row);},'cn-news-dot');
   dot.dataset.selected=String(row===lastSelected);dot.dataset.related=String(related.has(row.group));
   dot.style.left=x+'px';dot.style.top=(g.bottom-6)+'px';
   dot.title=stamp(row)+' · '+row.title;dot.setAttribute('aria-label',dot.title);
   marks.append(dot);placed.push(x);
  }
  chip.hidden=false;
  chip.textContent=showing?stamp(lastSelected).slice(11)+'  '+lastSelected.title:
   t('资讯 ','News ')+placed.length+' / '+points.length+t('  ·  点标记看同期变化','  ·  Select a marker to inspect');
  chip.onclick=()=>showing?open('news',lastSelected):open('news');
 }
 return {
  show(item){if(item&&feed.includes(item)){view(item);return;}selected=null;render();void load();},
  reset(){enabled=false;clear();get('open-news').setAttribute('aria-pressed','false');},
  ready(){
   const st=state();
   if(st.s&&identity!==st.asset.symbol+'/'+st.s.day)clear();
   if(enabled&&!selected)void load();
  },
  leave(){selected=null;},
  paint,
  resetPaint(){lastMarks='';},
  current:()=>lastSelected
 };
}
