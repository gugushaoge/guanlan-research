import {tvSymbol,standbyChart,primaryFailure} from './cn-market-lens.js';
import {referenceTrace} from './cn-reference.js';
import {mountResearch} from './cn-research.js';
import {mountReplay} from './cn-replay.js';
import {mountAnalysis,mountDisplay} from './cn-terminal.js';
import {displayOptions,inGroup,rankRows} from './cn-tools.js';
import {freezeAttachment} from './cn-snapshot.js';
import {mountPlan} from './cn-plan.js';
import {accountStorage,flushAccountStorage} from './account-storage.js';
import {uiLanguage} from './i18n.js';
import {indices,slot,shareFor,shareQuery,matchingBars,compactNumber,minuteLandmarks,phase,price,percent,snapshot,thresholdFor,identifyMove,trackMove,cnTime,corePacket} from './cn-market.js';
import {palette,plot,captureChart} from './cn-plot.js';
import {cnView,icon,levels,phases,extraPeriods} from './cn-view.js';
import {mountReview} from './cn-review.js';

const storageKey='research.terminal.cn.v1';
function restore(){
 let config;
 try{config=JSON.parse(accountStorage.getItem(storageKey));}catch{}
 const shares=Array.isArray(config?.shares)?[...new Set(config.shares)].map(shareFor).filter(Boolean):[];
 return {
  screen:displayOptions(config?.screen),
  shares:shares.map(a=>a.symbol),
  inverted:config?.inverted===true,paused:config?.paused===true,
  limits:Object.fromEntries([...indices,...shares].filter(a=>Number.isFinite(config?.limits?.[a.id])).map(a=>[a.id,config.limits[a.id]])),
  moves:Array.isArray(config?.moves)?config.moves.filter(m=>typeof m?.key==='string'&&Number.isFinite(m.pct)&&Number.isFinite(m.price)).slice(0,80):[]
 };
}

function sparkline(canvas,s,p){
 const ctx=canvas.getContext('2d'),w=canvas.width=140,h=canvas.height=56;
 if(!s)return;
 const a=s.bars.slice(-22).map(b=>b.close),lo=Math.min(...a),hi=Math.max(...a);
 ctx.strokeStyle=s.valid&&s.pct!==0?s.pct>0?p.up:p.down:p.label;ctx.lineWidth=2.5;
 ctx.beginPath();a.forEach((v,i)=>{
   const x=2+i*(w-4)/(a.length-1),y=h-5-(v-lo)*(h-10)/(hi-lo||1);
   if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
 });
 ctx.stroke();
}
const paint=(el,v)=>{el.dataset.move=Number.isFinite(v)?(v>0?'up':v<0?'down':''):'';};
export function mountChinaDesk(dialog,{priorities,setLevel,fetchBars,toggleTheme,openFull,search,notify,onColors}){
 const english=uiLanguage()==='en',t=(z,e)=>english?e:z;
 dialog.setAttribute('aria-label',t('A 股研究','A-share research'));
 dialog.innerHTML=cnView(t);
 const get=k=>dialog.querySelector('#cn-'+k),put=(k,v)=>{get(k).textContent=v;};
 const prefs=restore(),snaps=new Map(),failures=new Map();
 const items=[...indices,...prefs.shares.map(shareFor)],labels=new Map();
 const light=()=>document.documentElement.dataset.theme==='light',colors=()=>palette(light(),prefs.inverted);
 const deskBreakpoint=matchMedia('(max-width: 860px)');
 const narrow=()=>deskBreakpoint.matches;
 const adjustDesk=()=>{if(dialog.open){panel(!narrow());draw();}};
 deskBreakpoint.addEventListener('change',adjustDesk);
 const config=prefs.screen;
 let navigation=[],lastGeometry=null;
 let asset=indices[0],tf='1m',bars=[],ma=config.ma,volume=config.volume,cursor=null,pinned=null,suspended=false,tab='index';
 let opening=null,plotted=null;
 let drawId=0,run=0,chartRun=0,checkedAt=0,busy=false,toastId=0;
 const current=()=>snaps.get(asset.id),level=(a=asset)=>priorities.get(a.id)||0,cut=(a=asset)=>prefs.limits[a.id];
 const name=a=>a.share&&!(a.etf&&english)?labels.get(a.id)||a.name:english?a.en:a.name;
 const code=a=>a.share?(a.symbol.startsWith('0.')?'SZ':'SH')+a.code:a.code;
 const displayPct=s=>s?.valid?s.pct:null;
 const review=mountReview(get,t,()=>dialog.open&&!suspended&&!!corePacket(current(),level(),cut()));
 const stage=dialog.querySelector('.cn-stage'),canvas=get('chart'),shell=dialog.querySelector('.cn-shell');
 const display=mountDisplay(get,t,config,save,renderRows,draw);
 const activePeriod=()=>dialog.querySelector('[data-period="'+tf+'"]')||get('more').selectedOptions[0];
 function note(value){
  if(suspended)return;
  if(!dialog.open){notify(value);return;}
  put('note',value);get('note').hidden=false;clearTimeout(toastId);
  toastId=setTimeout(()=>get('note').hidden=true,3000);
 }
 function save(){
  if(suspended)return;
  accountStorage.setItem(storageKey,JSON.stringify(prefs));
  void flushAccountStorage().catch(()=>note(t('未保存，本次更改仅在内存中','Could not save settings')));
 }
 function applyTheme(){
  const p=colors();onColors(p);
  for(const [k,v] of Object.entries(p))dialog.style.setProperty('--cn-'+k,v);
  dialog.dataset.light=String(light());
  get('theme').innerHTML=icon(light()?'moon':'sun');
  put('invert',prefs.inverted?t('绿涨红跌','Green up'):t('红涨绿跌','Red up'));
  get('invert').setAttribute('aria-pressed',String(prefs.inverted));
  get('invert').dataset.short=prefs.inverted?t('绿涨','G↑'):t('红涨','R↑');
  get('invert').title=get('invert').textContent+t(' · 仅切换中国市场配色',' · Change mainland colors only');
  renderRows();draw();
 }
 function draw(){
   cancelAnimationFrame(drawId);
   drawId=requestAnimationFrame(()=>{
     const s=current(),{width,height}=stage.getBoundingClientRect();
     if(!dialog.open||!s||!bars.length||width<150||height<125)return;
     const free=research.guide.active();
     const x=free?research.guide.x(lastGeometry):cursor;
     const r=lastGeometry=plot(canvas,{asset,free,...analysis.options(),averages:config.averages,bars,tf,previous:s.valid?s.previous:null,p:colors(),ma,volume,cursor:x,pinned:free?null:pinned,english},width,height,Math.min(devicePixelRatio||1,3));
     const b=r?.bar||(x==null?bars.at(-1):null);
     analysis.draw(r,b);research.paint(r);
     const stamp=b?cnTime(b.time).slice(0,['1d','1w','1mo'].includes(tf)?10:16).replace('T',' '):'';
     const readout=get('readout');
     readout.replaceChildren();
     if(b){
       const time=document.createElement('span');time.textContent=stamp;
       if(stamp.length===16){
         const year=document.createElement('span');year.className='cn-stamp-year';year.textContent=stamp.slice(0,5);
         time.replaceChildren(year,stamp.slice(5));time.title=stamp;
       }
       readout.append(time);
       const highlight=cursor==null&&tf==='1m'&&pinned?.field!=='close'?pinned?.field:null;
       for(const [k,n] of [['O',b.open],['H',b.high],['L',b.low],['C',b.close],['V',b.volume]]){
         if(k==='V'&&(!volume||!Number.isFinite(n)))continue;
         const field=document.createElement('span');field.textContent=(english?k:{O:'开',H:'高',L:'低',C:'收',V:'量'}[k])+' '+(k==='V'?(english?n.toLocaleString('en-US'):compactNumber(n)):price(n,asset));
         if(s.valid&&k!=='V'&&tf==='1m')paint(field,n-s.previous);
         if(s.valid&&highlight&&k===highlight[0].toUpperCase()){
           field.className='cn-selected-value';field.textContent+='  '+percent((n/s.previous-1)*100);
         }
         readout.append(field);
       }
     }else put('readout',t('该位置无数据','No bar here'));
     canvas.setAttribute('aria-label',name(asset)+' '+activePeriod().textContent+(s.valid?' ':t(' 报价待核 ',' Quote unchecked '))+[...readout.children].map(el=>el.textContent).join(' '));
   });
 }
 const observer=new ResizeObserver(draw);
 observer.observe(stage);
 onColors(colors());
 const themeWatcher=new MutationObserver(()=>{if(dialog.open)applyTheme();else onColors(colors());});
 themeWatcher.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','data-type-size']});
 function renderRows(){
   const p=colors(),filter=get('search').value.trim().replace(/\s/g,'').toLowerCase();
   let visible=0,rise=0,fall=0,total=0;
   const day=[...snaps.values()].map(s=>s.day).sort().at(-1);
   display.groups(filter);
   const candidate=shareQuery(get('search').value);
   navigation=[];
   let indexRow=0,stockRow=0;
   for(const a of rankRows(items,snaps,level,config.order,day)){
     const i=items.indexOf(a);
     const row=get('row-'+i),s=snaps.get(a.id);
     const parent=get(a.share?'stocks':'list'),pos=a.share?stockRow++:indexRow++;
     if(parent.children[pos]!==row)parent.insertBefore(row,parent.children[pos]||null);
     row.hidden=filter?candidate?.symbol!==a.symbol&&![name(a),a.name,a.en,a.code,a.symbol,a.alias].some(n=>n.toLowerCase().replace(/\s/g,'').includes(filter)):!inGroup(a,level(a),config.group);
     if(!row.hidden){visible++;navigation.push(a);}
     row.setAttribute('aria-pressed',String(asset===a));
     row.title=name(a)+' · '+code(a);
     row.querySelector('.cn-row-name').textContent=name(a);
     row.querySelector('small').textContent=code(a)+(level(a)?'  ·  '+t(...levels[level(a)]):'');
     row.querySelector('strong').textContent=s?price(s.last.close,a):failures.has(a.id)?t('不可用','N/A'):'…';
     const pct=row.querySelector('em');
     pct.textContent=s?(s.day===day?(s.valid?percent(s.pct):t('待核','Check')):s.day):'';
     paint(pct,s?.day===day?displayPct(s):null);
     display.field(row,s);
     if(config.column==='trend')sparkline(row.querySelector('canvas'),s,p);
     if(!a.share&&s?.day===day&&s?.valid){total++;if(s.pct>0)rise++;if(s.pct<0)fall++;}
   }
   get('etfs').hidden=!!filter||config.group!=='all';
   get('share').hidden=!candidate||items.some(a=>a.id===candidate.id);
   get('reference-share').hidden=!candidate;
   get('local-share').hidden=!candidate||opening!=null;
   if(candidate)put('local-share',t('本机记录 · ','Local record · ')+code(candidate));
   if(candidate)put('reference-share',t('多源行情 · ','Sources · ')+code(candidate));
   if(!get('share').hidden)put('share',opening?t('正在核对代码…','Checking…'):(candidate.etf?t('打开 ETF ','Open ETF '):t('打开股票 ','Open share '))+code(candidate)+'  +');
   get('no-match').hidden=visible>0||!get('share').hidden;
   get('hide').hidden=!asset.share;
   put('basis',t('小图为近 22 根日线。','Sparklines show 22 daily bars.'));
   const hasShare=items.some((a,i)=>a.share&&!get('row-'+i).hidden);
   get('stocks').hidden=!hasShare;get('share-title').hidden=!hasShare;
   get('breadth').hidden=!!filter||config.group!=='all';
   get('basis').hidden=!!filter||config.column!=='trend'||config.group==='share';
   get('list').hidden=!navigation.some(a=>!a.share);
   get('index-heading').hidden=get('list').hidden||!hasShare;
   if(hasShare)navigation=navigation.filter(a=>a.share).concat(navigation.filter(a=>!a.share));
   get('hide').hidden=!asset.share||!hasShare||get('row-'+items.indexOf(asset))?.hidden;
   if(asset.share)put('hide',t('移除 ','Remove ')+code(asset));

   put('breadth',total?t('已核 '+total+' 项指数   ·   '+rise+' 涨   '+fall+' 跌   '+(total-rise-fall)+' 平',total+' checked   ·   '+rise+' up   '+fall+' down   '+(total-rise-fall)+' flat'):failures.size?t('部分行情不可用，可手动刷新。','Some quotes unavailable. Try refreshing.'):t('正在核对指数报价','Checking index quotes'));
 }
 function log(s){
  if(!s||prefs.paused||suspended)return;
  const m=identifyMove(s,level(s.asset),cut(s.asset),s.closed?'close':'live');
  const next=trackMove(prefs.moves,m);
  if(next===prefs.moves)return;
  prefs.moves=next;
  if(m.kind==='live')note(name(s.asset)+' '+percent(m.pct)+' · '+t('盘中异动','Intraday move'));
  save();
 }
 function quick(){
   for(const page of ['index','plan','log'])get('quick-'+page).setAttribute('aria-pressed',String(tab===page&&shell.dataset.panel==='true'));
   get('quick-priority').setAttribute('aria-pressed',String(level()>=1));
 }
 function renderEvents(){
   if(get(tab+'-tab').getAttribute('aria-pressed')!=='true')dialog.querySelector('.cn-side').scrollTop=0;
   quick();
   for(const page of ['index','log','plan'])get(page+'-tab').setAttribute('aria-pressed',String(page===tab));
   get('indices').hidden=tab!=='index';get('history').hidden=tab!=='log';get('plan').hidden=tab!=='plan';
   put('count',prefs.moves.length||'');
   const armed=items.filter(a=>level(a)>=2);
   const triggered=armed.filter(a=>{const s=snaps.get(a.id);return identifyMove(s,level(a),cut(a),s?.closed?'close':'live');});
   const replays=triggered.filter(a=>snaps.get(a.id)?.closed).length;
   put('armed',t('已设 ','Set ')+armed.length+t('  ·  盘中 ','  ·  Live ')+(triggered.length-replays)+
     t('  ·  回放 ','  ·  Replay ')+replays+'\n'+armed.map(a=>name(a)+'  ·  '+t(...levels[level(a)])+'  ≥ '+thresholdFor(level(a),cut(a)).toFixed(2)+'%').join('\n'));
   put('pause',prefs.paused?t('恢复本机提醒','Resume local alerts'):t('暂停本机提醒','Pause local alerts'));
   get('pause').setAttribute('aria-pressed',String(prefs.paused));
   const box=get('events');box.replaceChildren();
   for(const m of prefs.moves){
    const key=m.key.split('/')[1],a=items.find(v=>v.symbol===key)||shareFor(key);if(!a)continue;
    const item=document.createElement('button');
    const title=document.createElement('strong'),line=document.createElement('small');
    title.textContent=name(a)+'  '+price(m.price,a)+'   '+percent(m.pct);paint(title,m.pct);
    const intraday=m.kind==='live',stamp=intraday&&Number.isFinite(m.quoteTime)?' '+cnTime(m.quoteTime).slice(11):'';
    line.textContent=m.day+stamp+' · '+(intraday?t('盘中','Intraday'):t('收盘回放','Close replay'))+' · ≥ '+m.threshold+'%';
    item.append(title,line);
    item.disabled=!items.includes(a);
    item.onclick=()=>{tab='index';renderEvents();choose(a);note(t('已定位到最新行情，历史记录保留原值。','Showing the latest series. The event retains the original value.'));};
    box.append(item);
   }
   if(!box.childElementCount)box.textContent=t('还没有匹配的异动。','No matching moves yet.');
 }
 function rule(){
   const s=current(),n=level(),limit=thresholdFor(n,cut()),move=identifyMove(s,n,cut(),s?.closed?'close':'live');
   for(const b of dialog.querySelectorAll('[data-level]'))b.setAttribute('aria-pressed',String(n===Number(b.dataset.level)));
   get('condition').hidden=limit===null;
   if(document.activeElement!==get('cut'))get('cut').value=limit?.toFixed(2)||'';
   get('default').disabled=cut()===undefined;
   const title=!s?t('等待行情','Waiting for quotes'):!s.valid?t('行情待核对','Quote unverified'):
      n===0?t('未设提醒','No alert'):n===1?t('仅观察','Watch only'):
      (s.closed?t('收盘异动检查','Close check'):t('盘中异动检查','Intraday check'))+
      '  ·  '+(move?t('达到条件','Threshold met'):Math.abs(s.pct)>=limit?t('时段或时效不符','Outside valid window'):t('未达条件','Below threshold'));
   const numbers=limit&&s?.valid?'   '+Math.abs(s.pct).toFixed(2)+'% '+(Math.abs(s.pct)+1e-10>=limit?'≥':'<')+' '+limit.toFixed(2)+'%':'';
   put('signal-title',title+numbers+(prefs.paused?'  ·  '+t('记录已暂停','Paused'):''));
   put('why',s&&!s.valid?t('报价、前收或交易日未核实，已停用提醒和 AI 复盘。','Price or calendar unchecked. Alerts and AI paused.'):
     asset.share?(limit?t('仅检查报价和复权事件均已核实的品种。','Quotes and corporate actions must be verified.'):t('设为重点或核心后，可按日涨跌幅记录异动。','Use Key or Core to track daily moves.')):
     !limit?t('重点、核心可记录异动。核心达到条件后可按日线复盘。','Key and Core record moves. Core also enables a close review.'):
     move&&n===3&&s.closed?t('仅截日线。可先核对截图，再决定是否交给 AI。','Daily chart only. Preview before sharing with AI.'):
     t('仅前台刷新时检查，盘中同日同向提醒一次。','Foreground refresh only. One intraday alert per direction per day.'));
   get('review').hidden=!corePacket(s,n,cut())||!!opening;
   get('share-review').hidden=!asset.share;
   renderEvents();
 }
 function pin(next){
   if(next&&research.guide.active())research.guide.reset();
   pinned=next;cursor=null;
   for(const b of get('range').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.point===next?.key));
   draw();
 }
 function displayRange(){
   const s=current(),range=get('range');range.replaceChildren();
   if(!s)return;
   const points=tf==='1m'?minuteLandmarks(s,bars):null;
   const fields=[['previous',t('昨收','Prev'),s.valid?s.previous:null],['open',t('开盘','Open'),s.last.open],
     ['high',t('最高','High'),s.last.high],['low',t('最低','Low'),s.last.low]];
   if(points)fields.push(['noon',t('午收','Noon'),bars[points.noon].close]);
   for(const [key,title,value] of fields){
     const index=points?.[key],linked=Number.isInteger(index);
     const n=document.createElement(linked?'button':'span');
     const val=document.createElement('strong');val.textContent=price(value,asset);
     if(s.valid&&key!=='previous')paint(val,value-s.previous);
     n.append(title+'  ',val);
     const pct=s.valid&&key!=='previous'?percent(100*(value/s.previous-1)):'';
     n.title=pct;
     if(linked){
       const minute=cnTime(bars[index].time).slice(11,16);
       const time=document.createElement('small');time.textContent=minute;n.append(time);
       n.type='button';n.dataset.point=key;
       n.title=t('定位首个对应分钟柱，按起始时间标记','First matching bar, shown by start time')+' · '+minute+' · '+pct;
       n.setAttribute('aria-pressed',String(key===pinned?.key));
       n.setAttribute('aria-label',title+' '+price(value,asset)+' '+n.title);
       n.onclick=()=>pin(pinned?.key===key?null:{key,index,field:key==='noon'?'close':key});
     }
     range.append(n);
   }
 }
 function header(){
   const s=current(),b=s?.last;
   put('brief-session',t(...phases[phase()]));
   put('session',t(...phases[phase()])+' · '+t('北京时间','CST (UTC+8)'));
   put('name',name(asset));put('code',code(asset));
   put('price',price(b?.close,asset));put('chg',s?.valid?(s.pct>0?'+':'')+price(b.close-s.previous,asset)+'   '+percent(s.pct):
     s?t(s.day+' 日线 · 报价待核',s.day+' daily · Unchecked'):'');
   get('chg').classList.toggle('cn-unverified',!!s&&!s.valid);
   paint(get('price'),displayPct(s));paint(get('chg'),displayPct(s));
   displayRange();display.header(s,asset,tf);
   const stamp=s?.valid?cnTime(s.quoteTime).replace('T',' '):s?.day;
   const delay=s?.delayed?t('延迟行情，时长未知','Delayed, duration unknown'):t('延迟未声明','Delay unspecified');
   if(!s&&failures.has(asset.id))put('source',t('东方财富 · ','Eastmoney · ')+failures.get(asset.id));
   else put('source',(s?.valid?t('源更新 ','Source '):'')+(stamp?stamp+'  ·  ':'')+t('东方财富','Eastmoney')+'  ·  '+delay+
     (asset.share?t('  ·  不复权','  ·  Raw'):'')+(s?.valid?t('  ·  报价已核','  ·  Checked'):s?t('  ·  报价待核','  ·  Unchecked'):''));
   get('full').disabled=!s;
   rule();renderRows();
 }
 const standby=standbyChart(get,t,referenceTrace);
 function message(value){
   // Keep arrow navigation inside the desk when a new ticker temporarily
   // hides the focused canvas. Never steal focus back from another control.
   if(value&&document.activeElement===canvas){
     stage.tabIndex=-1;
     stage.focus({preventScroll:true});
   }
   put('message',value);get('message').hidden=!value;
   get('alternatives').hidden=!value||!!opening||!failures.has(asset.id);
   stage.dataset.unavailable=String(!get('alternatives').hidden);
   const paused=stage.dataset.unavailable==='true';
   if(paused){get('tv').href=tvSymbol(asset);void standby.show(asset,tf);}else standby.clear();
   get('open-alerts').dataset.checksPaused=String(paused);
   get('open-alerts').querySelector('span').textContent=t('提醒','Alerts');
   get('open-alerts').setAttribute('aria-label',paused?t('管理提醒，当前品种检查已暂停','Manage alerts. Checks paused for this symbol.'):t('提醒','Alerts'));
   canvas.hidden=!!value;
   if(value){get('daily-fallback').hidden=true;get('marks').replaceChildren();get('event-chip').hidden=true;}
   if(!value&&document.activeElement===stage)canvas.focus({preventScroll:true});
   get('shot').disabled=!!value;
   if(value){get('quick-replay').hidden=get('replay').hidden=true;get('quick-attach').hidden=get('to-plan').hidden=true;get('compact').dataset.active=shell.dataset.analyzing='false';}
   if(value){put('readout','');put('bars','');}
 }
 const replay=mountReplay(get,t,colors,(s,b)=>{
   if(current()!==s||tf!=='1m'||!bars.includes(b))return note(t('主图已经更新，请重新定位。','Chart updated. Choose a minute again.'));
   pin({index:slot(b.time),field:'close'});canvas.focus({preventScroll:true});
 });
 get('replay').onclick=()=>{
   if(plotted?.s!==current()||tf!=='1m'||!bars.length)return;
   replay.open({s:current(),bars,ma,volume,pinned,compare:analysis.options().compare,name:name(asset)+'  '+code(asset)});
 };
 const getSeries=(a,frame,force)=>fetchBars(a.id,frame,{source:'eastmoney',adjustment:'source',limit:frame==='1m'?260:160,force});
 const analysis=mountAnalysis(get,t,{getSeries,draw,note,pin,sync:()=>{
   const opts=analysis.options();
   get('quick-attach').hidden=get('to-plan').hidden=!(opts.compare||opts.times.length===2)||!canFreeze();
   get('compact').dataset.active=String(!!opts.compare||get('measure').getAttribute('aria-pressed')==='true');
   shell.dataset.analyzing=get('compact').dataset.active;
   get('quick-replay').disabled=get('replay').disabled=analysis.loading();
   if(tab==='plan')plan.sync();
 }});
 let showing=null;
 const research=mountResearch(get,t,icon,{
  dialog,draw,pin,note,name,
  state:()=>({s:current(),asset,name:name(asset),label:name,items,snaps,tf,bars,colors:colors(),geometry:lastGeometry,compare:analysis.options().compare,paused:prefs.paused,inverted:prefs.inverted}),
  change:frame=>{tf=frame;void series();},
  loadSymbol:symbol=>{
   const existing=items.find(a=>a.symbol===symbol);
   tab='index';get('search').value='';renderEvents();
   if(existing){choose(existing);return;}
   if(!shareFor(symbol))return;
   get('search').value=symbol;renderRows();get('share').click();
  }
 });
 get('morning-closes').onclick=()=>research.open('archive');
 get('compare-main').onclick=()=>research.open('reference',asset,'matrix');
 get('sources').onclick=()=>research.open('reference',asset);
 get('etfs').onclick=()=>research.open('funds');
 get('local-share').onclick=()=>{
   const target=shareQuery(get('search').value);
   if(target&&!opening)research.open('local',target);
 };
 get('reference-share').onclick=()=>{const target=shareQuery(get('search').value);if(target)research.open('reference',target);};
 get('reference-main').onclick=()=>research.open('reference',asset);
 get('delayed-main').onclick=()=>research.open('reference',asset,'delayed');
 get('five-main').onclick=()=>research.open('reference',asset,'five');
 get('news-main').onclick=()=>research.open('news');
 get('case-main').onclick=()=>research.open('example');
 async function series(force=false,keep=false){
  research.reset(keep,showing===asset);showing=asset;
  const id=++chartRun,s=current(),a=asset,frame=tf;
  analysis.reset(a,tf,keep);
  lastGeometry=null;bars=[];cursor=null;pinned=null;plotted=null;displayRange();
  for(const b of dialog.querySelectorAll('[data-period]'))b.setAttribute('aria-pressed',String(frame===b.dataset.period));
  const extended=extraPeriods.some(([key])=>key===tf);
  get('more').value=extended?tf:'';
  get('more').classList.toggle('cn-selected',extended);
  put('ma',frame==='1m'?t('收盘均值','Mean'):'MA');
  get('ma').title=frame==='1m'?t('各分钟收盘价等权平均，不代表成交均价，缺分钟则停算','Mean of 1-minute closes from open. Stops at gaps.'):t('5 期和 20 期均线','5 and 20 period averages');
  get('ma').setAttribute('aria-label',get('ma').title);
  display.header(s,a,tf);
  get('vol').title=t('成交量保留来源原始值，单位未核实','Volume in unconfirmed source units');
  message(s||!failures.has(a.id)?t('读取行情…','Loading…'):t('主行情暂不可用','Primary quotes unavailable'));
  if(tab==='plan')plan.sync();
  if(!s)return;
  try{
   let data=s.bars,verified=s.verified,reply=null;
   if(frame!=='1d'){
    const r=reply=await getSeries(a,frame,force);
    if(id!==chartRun||a!==asset||s!==current()||!dialog.open)return;
    data=matchingBars(a,s,r,frame);verified=r.source?.priceBasis?.verified===true;
   }
   bars=data;displayRange();
   put('bars',frame==='1m'?data.length+' / 240 '+t('分钟','minutes'):data.length+t(' 根',' bars'));
   message('');if(verified&&s.valid)plotted={s,frame};
   get('quick-replay').hidden=get('replay').hidden=!(verified&&tf==='1m'&&minuteLandmarks(s,bars));
   analysis.ready(s,tf,bars,reply,force);research.ready(s,tf,reply);
   if(tab==='plan')plan.sync();draw();
  }catch{
   if(id===chartRun){
     const fallback=frame==='1m'&&s?.day;
     message(fallback?t('分时暂缺  ·  可查看 '+s.day+' 日线','Intraday unavailable · Daily bars through '+s.day):
       t('此周期暂无可核实数据，请切换周期或刷新。','Series unavailable. Change interval or refresh.'));
     get('daily-fallback').hidden=!fallback;
   }
  }
 }
 function panel(open){
   shell.dataset.panel=String(open);quick();
   get('panel').setAttribute('aria-pressed',String(open));
 }
 function choose(a){
   opening=null;get('note').hidden=true;
   const wasLoading=!snaps.has(a.id)&&!busy;
   asset=a;header();void series();if(wasLoading)void refresh(true);
   if(narrow()){panel(false);dialog.querySelector('.cn-main').scrollTop=0;}
 }
 async function refresh(force=false){
  if(suspended||document.visibilityState!=='visible'||get('preview').open||get('saved-dialog').open||get('display').open||get('replayer').open||research.blocked()||opening)return;
  const opened=dialog.open,targets=opened?[asset,...items.filter(a=>a!==asset)]:items.filter(a=>(level(a)>=2||research.armed(a))&&!prefs.paused);
  if(!targets.length)return;
  if(!force){
   const elapsed=Date.now()-checkedAt;
   if(busy||elapsed<55000)return;
   const trading=['morning','afternoon','closing'].includes(phase());
   const sameDay=checkedAt&&cnTime(checkedAt/1000).slice(0,10)===cnTime(Date.now()/1000).slice(0,10);
   if(!trading&&(!opened||snaps.size&&sameDay&&elapsed<300000))return;
  }
  const id=++run;checkedAt=Date.now();busy=true;get('reload').disabled=true;
  const load=async a=>{
   let s,issue;
   try{
     const result=await getSeries(a,'1d',force);
     s=snapshot(a,result);
     if(a.share)s.displayName=String(result.source.instrument||'').split(' · ')[0].trim().slice(0,22);
    }catch(error){issue=primaryFailure(error,t);}
   if(id!==run||suspended||!items.includes(a))return;
   if(s){
    if(a.share&&s.displayName)labels.set(a.id,s.displayName);
    snaps.set(a.id,s);failures.delete(a.id);log(s);void research.check(s);
   }
   else{snaps.delete(a.id);failures.set(a.id,issue||primaryFailure(null,t));}
   if(dialog.open){
     if(asset===a&&!opening){header();void series(force,true);}
     else{renderRows();renderEvents();}
     if(tab==='plan'&&asset===a)plan.sync();
   }
  };
  try{
   for(let i=0;i<targets.length&&id===run;i+=3)await Promise.all(targets.slice(i,i+3).map(load));
  }finally{if(id===run){busy=false;get('reload').disabled=false;}}
 }
 function open(id){
   if(suspended||dialog.open)return;
   asset=items.find(a=>a.id===id)||asset;
   get('search').value='';get('note').hidden=true;
   tab='index';dialog.showModal();panel(!narrow());applyTheme();header();
   void review.checkLast().then(()=>{get('case-main').hidden=get('last').dataset.example!=='true';});
   // An earlier watchlist refresh may have fetched only the pinned instruments.
   // Refresh the visible list now, while allowing the quote client to reuse cached results.
   if(busy){run++;busy=false;get('reload').disabled=false;}
   checkedAt=0;
   void series();void refresh();
 }
 function update(){
   log(current());rule();renderRows();save();
 }
 function rowFor(a,i){
   const item=document.createElement('button');item.id='cn-row-'+i;item.type='button';
   item.innerHTML=`<span><span class="cn-row-name"></span><small></small></span><canvas title="${t('近 22 根日线','Last 22 daily bars')}" aria-hidden="true"></canvas><span class="cn-field" hidden></span><span><strong></strong><em></em></span>`;
   item.onclick=()=>choose(a);
   get(a.share?'stocks':'list').append(item);
 }
 const rebuild=()=>{get('list').replaceChildren();get('stocks').replaceChildren();items.forEach(rowFor);};
 rebuild();
 get('share').onclick=async()=>{
   const target=shareQuery(get('search').value);
   if(!target||items.some(a=>a.id===target.id))return;
   get('share').disabled=true;get('local-share').hidden=true;
   const generation=run,ref=opening={target};
   chartRun++;
   put('share',t('正在核对代码…','Checking…'));
   get('review').hidden=true;get('full').disabled=true;get('reload').disabled=true;
   message(t('正在核对品种 ','Checking symbol ')+code(target)+'…');
   try{
    const r=await getSeries(target,'1d',false),s=snapshot(target,r);
    if(suspended||!dialog.open||generation!==run||opening!==ref||target.id!==shareQuery(get('search').value)?.id)return;
    const n=String(r.source.instrument||'').split(' · ')[0].trim().slice(0,22);
    if(n)labels.set(target.id,n);
    items.push(target);snaps.set(target.id,s);prefs.shares.push(target.symbol);
    if(!inGroup(target,level(target),config.group))config.group='share';
    opening=null;get('search').value='';rebuild();save();log(s);choose(target);
    if(!narrow()){
      const side=dialog.querySelector('.cn-side'),row=get('row-'+items.indexOf(target));
      const box=side.getBoundingClientRect(),rect=row.getBoundingClientRect();
      const top=dialog.querySelector('.cn-list-tools').getBoundingClientRect().bottom;
      if(row===get('stocks').firstElementChild)side.scrollTop=0;
      else if(rect.bottom>box.bottom)side.scrollTop+=rect.bottom-box.bottom+8;
      else if(rect.top<top)side.scrollTop-=top-rect.top+8;
    }
   }catch{if(dialog.open&&!suspended&&opening===ref)note(t('可通过多源行情查价，或查看本机记录。','Try Market sources or local records.'));}
   finally{
     if(!suspended){
       if(opening===ref){opening=null;if(dialog.open){header();void series();}}
       get('share').disabled=false;get('reload').disabled=busy;if(dialog.open)renderRows();
     }
   }
 };
 get('hide').onclick=()=>{
   if(!asset.share)return;
   prefs.shares=prefs.shares.filter(k=>k!==asset.symbol);
   items.splice(items.indexOf(asset),1);snaps.delete(asset.id);failures.delete(asset.id);
   get('search').value='';rebuild();save();choose(indices[0]);
 };
 get('last').onclick=()=>void review.last();
 get('more').onchange=e=>{if(extraPeriods.some(([v])=>v===e.target.value)){tf=e.target.value;void series();}};
 get('search').oninput=()=>{get('note').hidden=true;if(opening){opening=null;header();void series();}else renderRows();};
 get('search').onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing){e.preventDefault();const visible=get('indices').querySelectorAll('#cn-list button:not([hidden]),#cn-stocks button:not([hidden])');
   if(!get('share').hidden&&visible.length||visible.length>1&&/^\d{6}$/.test(get('search').value.trim()))note(t('同一代码对应多个市场，请点选其中一项。','Choose an exchange for this code.'));
   else if(!get('share').hidden)get('share').click();else visible[0]?.click();}
  if(e.key==='Escape'&&get('search').value){e.preventDefault();get('search').value='';renderRows();}
 };
 get('all').onclick=()=>{if(!get('search').value){config.group='all';save();}get('search').value='';renderRows();get('search').focus();};
 get('global-search').onclick=()=>{const q=get('search').value.trim();dialog.close();search(q);};
 const canFreeze=()=>analysis.readyToSave()&&!suspended&&!opening&&dialog.open&&!canvas.hidden&&!!plotted&&
   plotted.s===current()&&plotted.frame===tf&&plotted.s.asset===asset&&bars.length>0;
 const plan=mountPlan(get,t,{
  active:()=>({symbol:asset.symbol,name:name(asset),day:current()?.day,period:activePeriod()?.textContent,ready:canFreeze()}),
  freeze:()=>canFreeze()?freezeAttachment(current(),{...analysis.options(),averages:config.averages,tf,bars,ma,volume,pinned,light:light(),inverted:prefs.inverted,width:stage.getBoundingClientRect().width}):null,
  lookup:symbol=>{const a=items.find(a=>a.symbol===symbol);return a?{name:name(a)}:null;},
  locate:(symbol,period)=>{
   const a=items.find(a=>a.symbol===symbol);if(!a)return;
   if(period)tf=period;
   tab='index';get('search').value='';choose(a);
  },
  go:id=>{
    if(id==='intraday'){tab='log';renderEvents();return;}
    tab='index';renderEvents();
    if(id==='before'){panel(false);get('condition').hidden?dialog.querySelector('[data-level="3"]').focus():get('cut').focus();return;}
    tf=id==='lunch'?'1m':'1d';void series();if(narrow())panel(false);
  },note
 });
 get('to-plan').onclick=()=>{
   if(!canFreeze())return;
   tab='plan';renderEvents();panel(true);plan.render();plan.withChart();
 };
 get('plan-tab').onclick=()=>{tab='plan';renderEvents();plan.render();};
 get('index-tab').onclick=()=>{tab='index';renderEvents();};
 get('log-tab').onclick=()=>{tab='log';renderEvents();};
 get('pause').onclick=()=>{prefs.paused=!prefs.paused;update();};
 get('name').onclick=()=>{
   tab='index';renderEvents();panel(true);
   get('search').focus();get('search').select();
 };
 get('find').onclick=()=>get('name').click();
 get('quick-attach').onclick=()=>get('to-plan').click();
 get('compact').onclick=()=>{
   const bar=get('compact').parentElement;
   bar.dataset.open=String(bar.dataset.open!=='true');
   get('compact').setAttribute('aria-expanded',bar.dataset.open);
 };
 for(const page of ['index','plan','log'])get('quick-'+page).onclick=()=>{
   if(tab===page&&shell.dataset.panel==='true'){panel(false);return;}
   panel(true);get(page+'-tab').click();
   dialog.querySelector('.cn-side').scrollTop=0;
 };
 get('quick-priority').onclick=()=>{
   panel(false);
   const row=dialog.querySelector('.cn-rule');
   row.scrollIntoView({block:'nearest'});
   row.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
 };
 get('quick-replay').onclick=()=>{panel(false);get('replay').click();};
 get('panel').onclick=()=>panel(shell.dataset.panel!=='true');
 get('back').onclick=()=>dialog.close();
 get('theme').onclick=()=>{toggleTheme();applyTheme();};
 get('invert').onclick=()=>{prefs.inverted=!prefs.inverted;applyTheme();save();};
 get('full').onclick=()=>{dialog.close();openFull({...asset,name:asset.share?name(asset):asset.name},tf);};
 get('reload').onclick=()=>void refresh(true);
 get('cut').onchange=e=>{
  const input=e.target;
  if(!input.value||!input.checkValidity()){
    input.value=thresholdFor(level(),cut()).toFixed(2);
    note(t('请输入 0.10 至 30.00，最多两位小数。','Use 0.10 to 30.00 with up to two decimals.'));return;
  }
  prefs.limits[asset.id]=input.valueAsNumber;update();
 };
 get('default').onclick=()=>{delete prefs.limits[asset.id];update();};
 for(const b of dialog.querySelectorAll('[data-level]'))b.onclick=()=>{setLevel(asset,Number(b.dataset.level));update();};
 for(const b of dialog.querySelectorAll('[data-period]'))b.onclick=()=>{tf=b.dataset.period;void series();};
 for(const k of ['ma','vol']){
  get(k).setAttribute('aria-pressed',String(k==='ma'?ma:volume));
  get(k).onclick=()=>{if(k==='ma')config.ma=ma=!ma;else config.volume=volume=!volume;save();get(k).setAttribute('aria-pressed',String(k==='ma'?ma:volume));draw();};
 }
 get('review').onclick=()=>void review.open(current(),level(),cut(),light(),prefs.inverted);
 get('shot').onclick=()=>{
  if(!bars.length||!current())return;
  if(analysis.pending())return note(t('请先完成对比或选完两点。','Finish the comparison or select both endpoints first.'));
  const link=document.createElement('a');
  link.download='Guanlan-'+(asset.symbol.startsWith('1.')?'SH':'SZ')+asset.code+'-'+current().day+'-'+tf+'.png';
  link.href=captureChart({...current(),asset:{...asset,name:asset.share?name(asset):asset.name,code:code(asset)}},{...analysis.options(),averages:config.averages,pinned,english,
    visibleCount:tf==='1m'?240:Math.min(bars.length,stage.getBoundingClientRect().width<520?44:88),
    bars,tf,ma,volume,light:light(),inverted:prefs.inverted});link.click();
 };
 canvas.onpointermove=e=>{if(research.guide.active())return research.guide.move(e);cursor=e.clientX-canvas.getBoundingClientRect().left;draw();};
 canvas.onclick=e=>!research.guide.active()&&analysis.select(e.clientX-canvas.getBoundingClientRect().left);
 canvas.onkeydown=e=>{
   if(research.guide.keyboard(e))return;
   if(!['1m','1d'].includes(tf)||!bars.length||e.altKey||e.ctrlKey||e.metaKey)return;
   const first=tf==='1m'?0:bars.length-(lastGeometry?.count||1);
   const found=pinned?bars.findIndex(b=>tf==='1m'?slot(b.time)===pinned.index:b.time===pinned.time):-1;
   const from=found>=first?found:bars.length-1;
   if(e.key==='Enter'&&analysis.enter(bars[from])){e.preventDefault();return;}
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   e.preventDefault();
   const index=e.key==='Home'?first:e.key==='End'?bars.length-1:Math.max(first,Math.min(bars.length-1,from+(e.key==='ArrowLeft'?-1:1)));
   pin(tf==='1m'?{index:slot(bars[index].time),field:'close'}:{time:bars[index].time,field:'close'});
 };
 canvas.onpointerleave=()=>{cursor=null;draw();};
 dialog.addEventListener('keydown',e=>{
   if(research.blocked()||get('preview').open||get('saved-dialog').open||get('display').open||get('replayer').open||e.target.matches('input,select,textarea')||e.altKey||e.ctrlKey||e.metaKey)return;
   if(tab==='index'&&['ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();
    const d=e.key==='ArrowUp'?-1:1;
    const n=navigation.length,i=navigation.indexOf(asset);
    if(n){
      choose(navigation[i<0?(d>0?0:n-1):(i+n+d)%n]);
      if(!narrow())get('row-'+items.indexOf(asset)).scrollIntoView({block:'nearest'});
    }
   }
   if(e.key==='Escape'&&!(narrow()&&shell.dataset.panel==='true')&&analysis.cancel()){e.preventDefault();pin(null);return;}
   if(e.key==='Escape'&&pinned&&!(narrow()&&shell.dataset.panel==='true')){e.preventDefault();pin(null);return;}
   if(e.key==='Escape'&&narrow()&&shell.dataset.panel==='true'){e.preventDefault();panel(false);return;}
   if(e.key==='/'){e.preventDefault();panel(true);tab='index';renderEvents();get('search').focus();}
 });
 dialog.addEventListener('close',()=>{if(suspended||dialog.open)return;standby.clear();research.stop();analysis.stop();replay.close();get('display').close();review.close();plan.close();plotted=null;opening=null;run++;chartRun++;checkedAt=0;busy=false;get('reload').disabled=false;});
 // Local UI accessors. Only chart data enters studies. Private rows are
 // requested separately and only when the user reveals the holdings view.
 function instrument(a){return {...a,name:name(a),currency:'CNY'};}
 function daily(a){
   const s=snaps.get(a.id);
   if(!s?.verified)return null;
   return {assetId:a.id,timeframe:'1d',source:{id:'eastmoney',symbol:a.symbol,priceBasis:{verified:true}},
     bars:s.bars,stale:failures.has(a.id),closed:s.closed&&s.valid};
 }
 return {open,refresh,
   active(){
     const s=current(),available=plotted?.s===s&&plotted?.frame===tf&&s?.valid&&!failures.has(asset.id);
     return {asset:instrument(asset),tf,source:'eastmoney',snapshot:available?{
       assetId:asset.id,timeframe:tf,source:{id:'eastmoney',symbol:asset.symbol,priceBasis:{verified:true}},bars,
       closed:tf==='1d'&&s.closed}:null};
   },
   universe:()=>items.map(instrument),daily,checkArchive:review.checkLast,holdings:()=>research.holdings(),
   inspect(a,section,mode){
     const next=items.find(item=>item.id===a.id)||shareFor(a.symbol);
     if(!next||next.id!==a.id)return;
     if(!items.some(item=>item.id===a.id)){items.push(next);rebuild();}
     if(!dialog.open)open(next.id);else if(asset.id!==next.id)choose(next);
     // Only source and history views take an instrument. Alerts accept a cursor price.
     if(section==='reference'||section==='daily'||section==='archive')research.open(section,next,mode);
     else if(section)research.open(section);
   },
   destroy(){
   suspended=true;run++;chartRun++;observer.disconnect();themeWatcher.disconnect();deskBreakpoint.removeEventListener('change',adjustDesk);clearTimeout(toastId);
   cancelAnimationFrame(drawId);standby.clear();research.destroy();analysis.stop();replay.destroy();get('display').close();plan.destroy();review.destroy();dialog.close();dialog.replaceChildren();snaps.clear();
 }};
}
