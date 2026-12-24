import {cnTime,slot,indices,shareFor,shareQuery,price,percent,precision} from './cn-market.js';
import {formatAmount,minuteWindow} from './cn-tools.js';
import {factorStudy} from './cn-events.js';
import {mountCrosshair} from './cn-crosshair.js';
import {showMorning} from './cn-market-lens.js';
import {scenarioPanel,markable} from './cn-scenario.js';
import {privateBook,holding,positionValue} from './cn-position.js';
import {showExample} from './cn-example.js';
import {showDaily} from './cn-daily-view.js';
import {showReference} from './cn-reference.js';
import {mountWire,loadPublic} from './cn-wire.js';
import {sheetView,researchView,node,subtitle,action,link,hint,line,grid,field,miniTrace,fundPicker,labelInput} from './cn-research-view.js';

export function mountResearch(get,t,icon,options){
 const {dialog,draw,pin,note,change,loadSymbol}=options;
 const canvas=get('chart'),stage=canvas.parentElement;
 get('facts').insertAdjacentHTML('afterend',researchView(t,icon));
 get('message').insertAdjacentHTML('afterend','<div id="cn-marks"></div><button type="button" id="cn-daily-fallback" hidden></button>');
 stage.insertAdjacentHTML('afterend','<button type="button" id="cn-event-chip" hidden></button>');
 dialog.insertAdjacentHTML('beforeend',sheetView(t,icon));
 const modal=get('research'),body=get('study-body'),status=get('study-status');
 const book=privateBook();
 let tab='',destroyed=false,job=null,showCost=false,win=null,generation=0,saving=false;
 const state=()=>({...options.state(),win});
 const active=key=>modal.open&&!destroyed&&tab===key;
 const report=text=>{status.textContent=text;status.hidden=!text;};
 const guide=mountCrosshair(get,t,{state,draw,note,clearPin:()=>pin(null),alert:value=>open('alerts',value)});
 const wire=mountWire(get,t,{state,open,close,report,draw,active,locate(index,tf){
   if(tf){change(tf);return;}
   const st=state(),b=st.bars[index];
   if(!b)return;
   guide.reset();
   pin(st.tf==='1m'?{index:slot(b.time),field:'close'}:{time:b.time,field:'close'});
   canvas.focus({preventScroll:true});
 }});
 function clear(){
   modal.classList.remove('cn-source-wide','cn-reference-open','cn-daily-open');generation++;job?.abort();job=null;tab='';wire.leave();body.replaceChildren();report('');
 }
 function close(){
   if(modal.open)modal.close();
   clear();
 }
 const money=v=>Number.isFinite(v)?(v>0?'+':'')+v.toLocaleString('en-US',{maximumFractionDigits:2,minimumFractionDigits:2}):'—';
 function refreshStrip(){
   const {s,asset}=state(),record=book.get(asset),value=positionValue(markable(s,asset),record);
   const strip=get('position-strip'),summary=get('position-return');
   strip.hidden=!showCost||!record?.cost;
   summary.textContent=strip.hidden?'':t('本机成本 ','Local cost ')+record.cost+'  ·  '+percent(value?.pct)+
    (Number.isFinite(value?.total)?'  ·  ¥ '+money(value.total):'')+
    (value?'  ·  '+(s.closed?s.day+t(' 收盘',' close'):cnTime(s.quoteTime).slice(11)):t('  ·  主报价待核','  ·  Quote pending'));
   summary.dataset.move=value?.pct>0?'up':value?.pct<0?'down':'';
   get('open-position').setAttribute('aria-pressed',String(!strip.hidden));
   const armed=!!(record?.upper||record?.lower);
   get('open-alerts').dataset.armed=String(armed);
   get('open-alerts').title=armed?t('已设置价位提醒','Price alert set'):t('设置价位提醒','Set a level');
 }
 function reset(keep,same){
   win=null;wire.resetPaint();get('daily-fallback').hidden=true;get('marks').replaceChildren();
   if(!keep)guide.reset();
   if(!same){showCost=false;wire.reset();}
   get('event-chip').hidden=true;
   refreshStrip();
 }
 function enterPosition(){
   const select=node('form','cn-reference-form');
   select.autocomplete='off';
   const label=labelInput({id:'manual-query',label:t('添加持仓 · 本机录入','Add a local position'),tip:t('股票代码或常用 ETF','Code or supported ETF'),limit:40,mode:'text'});
   const go=action(t('录入','Enter'),null,'cn-secondary','manual-add');go.type='submit';
   select.append(label,go);
   select.onsubmit=e=>{
     e.preventDefault();
     const query=get('manual-query').value.trim(),a=shareQuery(query);
     if(!a){report(t('请输入支持的沪深股票代码或常用 ETF。','Enter a supported mainland stock code or ETF.'));return;}
     if(/^\d{6}$/.test(query)&&indices.some(i=>i.code===query)){
       report(t('与指数同码，股票请加 SH 或 SZ 前缀。','Ambiguous code. Add SH or SZ for a share.'));return;
     }
     open('local',a);
   };
   body.append(select);
 }
 function listPositions(){
   const {items}=state(),list=node('div','cn-fund-list');
   for(const [symbol,r] of book.entries()){
    if(!r.cost)continue;
    const a=items.find(i=>i.symbol===symbol),ref=a||shareFor(symbol);
    const b=action('',()=>open('local',ref));
    b.append(node('span','',a?options.name(a):ref.code),node('small','',t('成本 ','Cost ')+r.cost+(a?'':' · '+t('仅本机','Local only'))));
    list.append(b);
   }
   if(list.childElementCount)body.append(subtitle(t('我的持仓','My positions')),list);
 }
 function localForm(isAlert,target,manual=null,daily=null){
   const main=state(),{paused}=main;
   const asset=manual||main.asset;
   const member=main.items.find(a=>a.symbol===asset.symbol);
   const s=manual?main.snaps.get(asset.id):main.s;
   const related=()=>!destroyed&&book.active()&&(manual||state().asset===asset);
   const switchForm=()=>manual?open(isAlert?'local':'local-alert',asset):open('alerts');
   if(manual){
    const top=node('section','cn-manual-head');
    const toMarket=action(member?t('查看行情','View chart'):t('核对并加入行情','Verify and add'),()=>{
      if(form.isDirty()){report(t('请先保存本机修改。','Save local edits first.'));return;}
      close();loadSymbol(asset.symbol);
    },'cn-secondary','local-market');
    const detail=member?t('已在行情列表。仅已核实的报价用于提醒。','Listed. Alerts use verified quotes only.'):
      t('仅本机记录，尚未加入行情。先核对代码并加入行情，才能检查提醒。','Local record only. Verify and add to quotes to check alerts.');
    top.append(hint(detail),line(toMarket,action(isAlert?t('持仓与笔记','Position and note'):t('价位提醒','Price levels'),switchForm,'','local-toggle'),
      action(t('返回持仓','All positions'),()=>open('position'),'','local-back')));
    body.append(top);
   }
   if(!book.active()){body.append(hint(t('当前本机资料无法解锁。已停止写入。','Local data is locked. Editing is disabled.')));return;}
   const record=book.get(asset)||holding(asset),value=positionValue(markable(s,asset),record);
   const form=node('form','cn-private-form');
   form.autocomplete='off';
   const read=id=>get(id).value.trim();
   let baseline='';
   const controls=grid();
   if(isAlert){
    if(!s?.valid||s.delayed||!s.verified){
      form.append(hint(t('仅保存设置。缺少可用主报价，提醒检查已暂停。','Settings only. Alert checks paused without a verified primary quote.')));
    }
    form.append(subtitle(t('按价格提醒','Price levels')),
      hint((paused?t('已暂停 · ','Paused · '):'')+t('前台刷新时检查。达到或越过价位即提示，同一价位每日每个方向一次。仅应用内通知。','Foreground checks. One in-app notice per side per day while a level is unchanged.')));
    const tip=asset.etf?'0.000':'0.00';
    controls.append(labelInput({id:'upper',label:t('达到上限 ≥','At or above ≥'),value:record.upper,tip}),
      labelInput({id:'lower',label:t('达到下限 ≤','At or below ≤'),value:record.lower,tip}));
    form.append(controls);
    const level=manual?null:target??guide.value();
    if(Number.isFinite(level)&&level>0){
      const up=s?.last?.close!=null&&level>=s.last.close;
      const assign=side=>{form.querySelector('#cn-'+side).value=level.toFixed(precision(asset));};
      form.append(line(hint(t('十字线 ','Cursor ')+price(level,asset)),action(t('用作上限','Use as high'),()=>assign('upper')),action(t('用作下限','Use as low'),()=>assign('lower'))));
      if(target!=null)assign(up?'upper':'lower');
    }
    if(record.cost){
      const fill=()=>{for(const [key,k]of [['upper',1.05],['lower',.95]])form.querySelector('#cn-'+key).value=(record.cost*k).toFixed(precision(asset));};
      form.append(action(t('填入成本上下 5%','Fill ±5% of cost'),fill,'cn-secondary'));
    }
    form.append(hint(t('仅核实的盘中报价可触发，源时间不得超过 3 分钟。移出列表后停止检查。','Only checked session quotes within three minutes qualify. Removal from the list stops checks.')));
   }else{
    form.append(subtitle(t('本机持仓与笔记','Local position and note')));
    if(asset.share){
      controls.append(labelInput({id:'cost',label:t('每份成本（元）','Cost per unit (CNY)'),value:record.cost,tip:t('最多 6 位小数','Up to 6 decimals')}),
        labelInput({id:'quantity',label:asset.etf?t('份数（选填）','Units (optional)'):t('股数（选填）','Shares (optional)'),value:record.quantity,mode:'numeric',tip:t('实际数量，非手数','Actual quantity')}));
      form.append(controls);
      if(record.cost){
       form.append(grid(field(t('浮动比例','Return'),percent(value?.pct),value?.pct),field(t('估算盈亏（元）','Est. P/L (CNY)'),money(value?.total),value?.total)));
       form.append(hint((value?(s.closed?s.day+t(' 收盘',' close'):cnTime(s.quoteTime).replace('T',' ')):t('主报价待核','Quote pending'))+t(' · 按不复权价格估算，未计卖出费用。',' · Raw price. Exit fees excluded.')));
       if(!manual)form.append(line(action(showCost?t('隐藏成本线','Hide cost'):t('在图上显示成本','Show cost on chart'),()=>{
         showCost=!showCost;close();refreshStrip();draw();
        },'cn-secondary','toggle-cost'),action(t('设价位提醒','Set price alert'),()=>open('alerts'))));
      }
    }else{
      form.append(hint(t('指数可以写笔记和设价位提醒。录入持仓请先选择股票或 ETF。','Add notes or alerts for an index. Select a stock or ETF to record a position.')),
        fundPicker(t,symbol=>open('local',shareFor(symbol))));
    }
    form.append(labelInput({id:'private-note',label:t('私人笔记','Private note'),tip:t('记录关注原因、待核问题','What to follow or verify'),limit:320,value:record.note,multiline:true}));
   }
   const submit=action(t('保存到本机','Save locally'),null,'cn-strong','private-save');submit.type='submit';
   const reset=action(t('清除此页','Clear fields'),()=>{
    form.querySelectorAll('input,textarea').forEach(n=>n.value='');
    form.dispatchEvent(new Event('input'));
    report(t('再点保存才会清除本页记录。','Save to remove these fields.'));
   },'','private-clear');
   form.append(line(submit,reset),hint(t('仅在本机当前账户中加密保存。存图、AI 和公开摘要不含这些字段。','Encrypted in this account on this device. Excluded from chart exports, AI and public briefs.')));
   const token=generation;
   const fingerprint=()=>JSON.stringify([...form.querySelectorAll('input,textarea')].map(n=>n.value));
   baseline=fingerprint();
   let follow=null;
   const toAlerts=levels=>{
     if(manual)open('local-alert',asset);else open('alerts');
     if(tab!==(manual?'local-alert':'alerts')||generation===token)return;
     for(const side of ['lower','upper'])if(levels[side])get(side).value=levels[side];
     report(t('价位已带入，未保存。留空的一侧保留原设置。请核对后再保存。','Preview only. An omitted side keeps its previous value. Review before saving.'));
   };
   form.onsubmit=async e=>{
     e.preventDefault();
     const preview=follow,writing=fingerprint();
     follow=null;
     if(saving||destroyed||generation!==token||!related()||!modal.open)return;
     const old=book.get(asset)||record;
     const input=isAlert?{...old,upper:read('upper'),lower:read('lower')}:
       {...old,cost:asset.share?read('cost'):null,quantity:asset.share?read('quantity'):null,note:read('private-note')};
     try{
      saving=true;submit.disabled=true;
      const next=holding(asset,input);
      await book.save(asset,next);
      if(!related())return;
      if(!next.cost&&state().asset.symbol===asset.symbol)showCost=false;
      refreshStrip();draw();
      if(generation===token){
       baseline=writing;
       if(writing!==fingerprint()){
         report(t('已保存提交时的内容。刚才的编辑尚未保存。','Submitted values saved. Newer edits remain unsaved.'));
         return;
       }
       if(preview){
         const nextLevels=preview();
         if(nextLevels)toAlerts(nextLevels);
         else report(t('持仓已保存。试算已变化，请重新核对。','Position saved. Recheck the edited scenario.'));
         return;
       }
       open(tab,manual||undefined);
       report(t('已保存在本机当前账户。','Saved in this local account.'));
      }
      if(isAlert&&!state().paused&&member)void check(state().snaps.get(member.id));
     }catch(error){
      if(generation!==token)return;
      report(({COST:t('先填成本，再填股数或份数。','Enter a cost before a quantity.'),ORDER:t('上限须高于下限。','Upper level must exceed the lower level.'),
       RANGE:isAlert?t('请输入正数，最多 '+precision(asset)+' 位小数。','Use positive numbers with up to '+precision(asset)+' decimals.'):
        t('成本为正数，最多 6 位小数。数量填正整数。','Positive cost, up to six decimals. Quantity must be a positive integer.')}
        )[error.message]||t('本机写入未确认，请重试。','Local write unconfirmed. Retry.'));
     }finally{saving=false;submit.disabled=false;}
   };
   form.isDirty=()=>fingerprint()!==baseline;
   body.append(form);
   if(!isAlert&&asset.share){
     const preview=scenarioPanel({t,asset,s,record,read,form,daily,copy:(levels,consent)=>{
       if(!related()||generation!==token||!modal.open||saving)return;
       if(!form.isDirty()){toAlerts(levels);return;}
       if(!consent){
         report(t('请先保存持仓。可点「保存原仓与笔记，预览提醒」。','Save the position first. Use the save and preview button.'));
         return;
       }
       follow=consent;
       try{form.requestSubmit();}finally{follow=null;}
     }});
     body.append(preview);
   }
   if(!isAlert&&!manual){enterPosition();listPositions();}
   if(isAlert){
     const events=[];
     for(const [symbol,row] of book.entries()){
      if(!row.upper&&!row.lower)continue;
      const a=state().items.find(x=>x.symbol===symbol),ref=a||indices.find(i=>i.symbol===symbol)||shareFor(symbol);
      const b=action('',()=>{if(ref.share){open('local-alert',ref);return;}if(a===asset)return;close();loadSymbol(symbol);},'cn-wire-item');
      b.append(node('span','',(a?options.name(a):ref.code)+'  ·  '+[row.upper?'≥ '+price(row.upper,ref):'',row.lower?'≤ '+price(row.lower,ref):''].filter(Boolean).join('  /  ')));
      b.dataset.localAlert=symbol;
      const last=Object.values(row.hits).sort((a,b)=>b.time-a.time)[0];
      b.append(hint(!a?t('仅本机，尚未启用检查','Local only. Checks inactive.'):last?cnTime(last.time).replace('T',' ')+'  ·  '+price(last.price,ref):t('尚无触发记录','No recorded hit')));
      if(ref.symbol===asset.symbol)b.disabled=true;
      events.push(b);
     }
     if(events.length)body.append(subtitle(t('我的价位提醒','My alerts')),...events);
   }
 }
 function factors(){
   const {s,asset,snaps,items}=state();
   const result=factorStudy(s);
   body.append(line(action(t('资讯与事件筛选','News & event screen'),()=>open('news'),'cn-secondary','factor-news')));
   body.append(subtitle(t('收盘因子','Daily factors')));
   if(!result)body.append(hint(t('可核连续日线不足。等待收盘或刷新核对。','Insufficient verified daily bars. Check again after close.')));
   else{
    const {periods,macd,alignment,day,count,closes}=result;
    const first=closes[0],last=closes.at(-1);
    const status=alignment==='up'?t('均线多头','Bullish order'):alignment==='down'?t('均线空头','Bearish order'):alignment?t('均线交错','Mixed order'):t('样本不足','Short history');
    body.append(hint(day+' · '+count+t(' 根已收日线',' closed sessions')),grid(field(t('MA 5 / 20 / 60','MA 5 / 20 / 60'),status),
      field((closes.length-1)+t(' 日涨跌','d return'),percent((last/first-1)*100),(last/first-1))));
    body.append(miniTrace(closes.map(v=>(v/first-1)*100),false,t));
    const table=node('div','cn-study-table');
    for(const title of [t('周期','Period'),t('均线','MA'),t('N 日涨跌','N-day %'),t('距高点','Off peak')])table.append(node('span','cn-minor',title));
    for(const p of periods){
      table.append(node('span','',p.n+t(' 日','d')),node('strong','',price(p.ma,asset)));
      for(const value of [p.change,p.belowPeak]){
       const n=node('span','',percent(value));n.dataset.move=value>0?'up':value<0?'down':'';table.append(n);
      }
    }
    body.append(table);
    if(macd){
     body.append(subtitle('MACD · 12 / 26 / 9'),grid(field('DIF',macd.diff.toFixed(4)),field('DEA',macd.signal.toFixed(4)),
       field(t('柱值','Histogram'),macd.hist.toFixed(4),macd.hist),field(t('本期交叉','Crossover'),macd.cross==='up'?t('上穿','Above'):macd.cross==='down'?t('下穿','Below'):t('无','None'))));
    }
    body.append(hint(t('涨跌以 N 日前收盘为基准。高点取窗口内最高收盘。MACD 以样本首收初始化，柱值为 2 × (DIF − DEA)。遇缺日或已知除权事件截断。','Returns start N sessions earlier. Peak uses closing prices. MACD starts at the first close. Histogram = 2 × (DIF − DEA). Stops at gaps or known corporate actions.')));
   }
   body.append(subtitle(t('动态分组 · 当前列表','Dynamic groups · current list')));
   const container=node('div','cn-fund-list'),options=line();
   const entries=items.map(a=>({a,study:factorStudy(snaps.get(a.id))})).filter(r=>r.study);
   const lastDay=entries.map(r=>r.study.day).sort().at(-1);
   function filter(key){
     for(const b of options.children)b.setAttribute('aria-pressed',String(b.dataset.groupKey===key));
     container.replaceChildren();
     for(const {a,study} of entries){
      if(study.day!==lastDay||(key==='cross'?!study.macd?.cross:study.alignment!==key))continue;
      const b=action('',()=>{close();loadSymbol(a.symbol);});
      b.append(node('span','',optionsName(a)),node('small','',lastDay+'  '+percent(study.periods[0].change)));
      container.append(b);
     }
     if(!container.childElementCount)container.append(hint(t('当前列表无匹配样本。','No matches in this list.')));
   }
   const optionsName=a=>state().label(a);
   for(const [key,z,e]of [['up','多头排列','MA ↑'],['down','空头排列','MA ↓'],['cross','MACD 交叉','MACD cross']]){
    const b=action(t(z,e),()=>filter(key));b.dataset.groupKey=key;options.append(b);
   }
   body.append(options,container,hint(t('按同日已核实收盘筛选。多头为 MA5 > MA20 > MA60，空头反之。分组不代表策略收益。','Uses same-day checked closes. MA ↑ means MA5 > MA20 > MA60. MA ↓ is the reverse. These groups are not strategy returns.')));
   filter(result?.alignment==='down'?'down':'up');
 }
 async function profile(){
   const {asset,s,inverted}=state();
   body.append(line(action(t('Tushare 盘后','Tushare closes'),()=>open('archive'),'cn-secondary','archive-profile'),action(t('多源行情 · 分时与五档','Market sources & depth'),()=>open('reference',asset),'cn-secondary','reference-profile')));
   const gold=asset.symbol==='1.518880';
   const code=asset.symbol[0]==='1'?'sh':'sz';
   body.append(subtitle(t('行情概况','Market profile')),
    grid(field(t('品种','Instrument'),asset.etf?'ETF':asset.share?t('股票','Stock'):t('指数','Index')),
     field(t('K 线日期','Bar date'),s?.day||'—'),field(t('昨收','Previous'),price(s?.valid?s.previous:null,asset)),
     field(t('成交额','Turnover'),formatAmount(s?.amount,t(false,true)))));
   body.append(hint((inverted?t('绿涨红跌','Green up'):t('红涨绿跌','Red up'))+t(' · 本地切换，不影响国际图表。',' · Local setting. Global charts keep their own colors.')));
   const nav=node('div','cn-nav-card');
   if(gold){
     body.append(subtitle(t('华安黄金 ETF · 基金资料','Huaan Gold ETF · Profile')),
      hint(t('成立于 2013-07-18 · 每档 0.001 元','Inception 2013-07-18 · CNY 0.001 tick')),nav,
      hint(t('单位净值按基金公司披露日展示。未接入盘中参考净值 IOPV。','NAV as published by the fund manager. Intraday IOPV unavailable.')),
      line(action(t('查看华安申赎清单','HuaAn basket'),()=>open('reference',asset,'pcf'),'cn-secondary','basket-profile')),
      subtitle(t('基金资产 · 2026 年三季报','Fund assets · Q3 2026')),
      grid(field(t('贵金属占总资产','Precious metals / assets'),'99.72%'),field(t('报告期末','As of'),'2026-09-30')),
      line(link(t('基金公司','Fund manager'),'https://www.huaan.com.cn/funds/518880/index.shtml'),
       link(t('三季报原文','Fund report'),'https://www.huaan.com.cn/upload2010/2026/10/27/005643953_0caec1a4-85b5-3bad-aee1-2445af3c1ffc.pdf'),
       link(t('上海金交所','SGE'),'https://www.sge.com.cn/sjzx/quotation_daily_new')));
   }
   body.append(subtitle(t('行情与披露','Quotes and disclosures')),line(
    link(t('行情与盘口','Quote & depth'),'https://quote.eastmoney.com/'+code+asset.code+'.html'),
    link(t('巨潮资讯','CNINFO'),'https://www.cninfo.com.cn/new/commonUrl?url=disclosure%2Flist%2Fnotice')),
    hint(t('外部页面由各数据源提供。此处未接入逐笔、十档、申赎或大单资金流。','External data pages. No tick, ten-level, creation/redemption or large-order feeds here.')),
    subtitle(t('常用 ETF','ETF shortcuts')),fundPicker(t,symbol=>{close();loadSymbol(symbol);}));
   if(!gold||!s)return;
   nav.append(hint(t('正在核对净值…','Checking NAV…')));
   const req=job=new AbortController();
   try{
    const {nav:data}=await loadPublic('nav',asset,s.day,req.signal);
    if(job!==req||!active('info'))return;
    if(data?.symbol!==asset.symbol||data?.source!=='huaan'||!Number.isFinite(data.value)||data.value<=0||!/^\d{4}-\d\d-\d\d$/.test(data.day))throw Error('NAV');
    const spread=s.closed&&s.valid&&s.day===data.day?(s.last.close/data.value-1)*100:null;
    nav.replaceChildren(grid(field(t('单位净值 ','NAV ')+data.day,data.value.toFixed(4)),field(t('同日收盘折溢价','Close vs NAV'),percent(spread),spread)));
   }catch{if(job===req)nav.replaceChildren(hint(t('净值未核实，请查基金公司。','NAV unavailable. Check the manager.')));}
 }
 function open(key,arg,mode='reference',date,recording){
   if(destroyed||!dialog.open)return;
   if(modal.open&&body.querySelector('form')?.isDirty?.()){
    report(t('本页有未保存修改。请先保存，或关闭面板放弃。','Save your edits or close the panel to discard them.'));return;
   }
   clear();tab=key;
   const {asset,name}=state();
   get('study-name').textContent=name;
   get('study-code').textContent=(asset.symbol[0]==='1'?'SH':'SZ')+asset.code+'   ·   '+t('品种研究','Research');
   for(const b of get('study-tabs').children)b.setAttribute('aria-pressed',String(b.dataset.study===key));
   if(!modal.open)modal.showModal();
   get('study-tabs').hidden=['reference','funds','local','local-alert','archive','daily'].includes(key);
   if(key==='local'||key==='local-alert'){
    const ref=shareFor(arg.symbol);
    get('study-name').textContent=options.name(ref);
    get('study-code').textContent=(ref.symbol[0]==='1'?'SH':'SZ')+ref.code+'   ·   '+t('本机记录','Local record');
    localForm(key==='local-alert',null,ref,mode==='from-close'?date:null);
    if(mode==='from-close'){
     body.prepend(action(t('‹ 返回历史日线','‹ Back to daily history'),()=>open('daily',ref),'cn-secondary','daily-return'));
    }
   }else if(key==='funds'){
    get('study-name').textContent=t('常用 ETF','ETF shortcuts');
    get('study-code').textContent=t('沪深市场','Shanghai & Shenzhen');
    body.append(subtitle(t('打开行情','Open chart')),fundPicker(t,symbol=>{close();loadSymbol(symbol);}),
      subtitle(t('多源行情 · 独立参考','Market sources')),fundPicker(t,symbol=>open('reference',shareFor(symbol))),
      line(action(t('本机录入持仓','Local positions'),()=>open('position'),'cn-secondary')));
   }else if(key==='example'){
    get('study-tabs').hidden=true;
    job=new AbortController();
    const fromDaily=mode==='from-daily'&&!!arg&&!!recording;
    void showExample(get,t,job.signal,state().colors,()=>fromDaily?open('daily',arg,'from-event',date):open('news'),fromDaily?recording:null);
   }else if(key==='archive'){
    job=new AbortController();
    void showMorning(get,t,job.signal,ref=>open('reference',ref),arg||asset);
   }else if(key==='daily'){
    const focus=arg||asset;
    job=new AbortController();
    modal.classList.add('cn-daily-open','cn-reference-open');
    void showDaily(get,t,focus,job.signal,{book,colors:state().colors,other:asset.symbol!==focus.symbol,
      initial:mode==='from-event'?date:null,
      toEvent:get('last').dataset.example==='true'?(day,record)=>open('example',focus,'from-daily',day,record):null,
      back:()=>open('reference',focus,'matrix'),retry:()=>open('daily',focus),
      scenario:bar=>open('local',focus,'from-close',bar)});
   }else if(key==='reference'){
    job=new AbortController();
    modal.classList.add('cn-reference-open');
    modal.classList.toggle('cn-source-wide',mode==='delayed'||mode==='five');
    void showReference(get,t,arg||asset,job.signal,(a,page,when)=>open('reference',a,page,when),{mode,date,colors:state().colors,main:(!arg||arg.symbol===asset.symbol)?get('source').textContent:'',daily:get('last').dataset.daily==='true'?ref=>open('daily',ref):null,archive:ref=>open('archive',ref)});
   }else if(key==='news')wire.show(arg);
   else if(key==='info')void profile();
   else if(key==='factor')factors();
   else localForm(key==='alerts',arg);
   body.scrollTop=0;
 }
 async function check(s){
   if(!s||destroyed||state().paused||document.visibilityState!=='visible')return;
   try{
    const hit=await book.check(s);
    if(!hit||destroyed||state().paused)return;
    const info=options.name(s.asset)+t(' 已达到本机',' reached local ')+(hit.side==='upper'?t('上限','upper level'):t('下限','lower level'));
    if(modal.open){
      report(info);
      const receipt=[...body.querySelectorAll('[data-local-alert]')].find(b=>b.dataset.localAlert===s.asset.symbol);
      if(receipt)receipt.querySelector('small').textContent=cnTime(hit.hit.time).replace('T',' ')+'  ·  '+price(hit.hit.price,s.asset);
    }else note(info);
   }catch{if(!destroyed)note(t('本机提醒写入未确认。','Could not save local alert.'));}
 }
 get('study-close').onclick=close;
 get('hide-cost').onclick=()=>{showCost=false;refreshStrip();draw();};
 get('spark').onclick=()=>open('daily',state().asset);
 get('daily-fallback').onclick=()=>change('1d');
 get('daily-fallback').textContent=t('查看日 K','View daily bars');
 modal.addEventListener('cancel',e=>{e.preventDefault();close();});
 modal.addEventListener('click',e=>{if(e.target===modal&&e.clientX<modal.getBoundingClientRect().left)close();});
 for(const btn of dialog.querySelectorAll('[data-study]'))btn.onclick=()=>open(btn.dataset.study);
 get('measure').addEventListener('click',()=>{guide.reset();draw();});
 return {
  holdings:()=>book.active()?book.entries().filter(([,r])=>r.cost).map(([symbol,r])=>({symbol,cost:r.cost,quantity:r.quantity})):null,
  guide,check,reset,open,blocked:()=>modal.open,armed:a=>{const r=book.get(a);return !!(r?.upper||r?.lower);},
  ready(s,tf,reply){
   if(tf==='1m')try{win=minuteWindow(s,reply);}catch{win=null;}
   if(active('news'))wire.show();else wire.ready();
   refreshStrip();
  },
  paint(g){guide.paint(g,showCost?book.get(state().asset)?.cost:null);wire.paint(g);},
  stop(){close();reset(false,false);},
  destroy(){destroyed=true;close();wire.reset();book.destroy();}
 };
}
