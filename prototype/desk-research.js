import {accountStorage} from './account-storage.js';
import {t,html,button,dateTime,glyph,download} from './desk-ui.js';
import {study,parameters,defaults,canResumeStudy} from './desk-study.js';
import {runQuant} from './desk-quant.js';
import {loadRecording} from './cn-example.js';
import {eventInput} from './cn-recording.js';

export const number=(x,digits=4)=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:digits}):'—';
export const pct=x=>Number.isFinite(x)?(x>0?'+':'')+x.toFixed(2)+'%':'—';
export const sign=x=>Number.isFinite(x)?(x>0?'positive':x<0?'negative':''):'';
export function groupCard(g){
  const rising=g.positivePct===null?'—':number(g.positivePct,1)+'%';
  const sample=g.count>0&&g.count<5?t('样本少','Small sample'):'';
  return `<div>
    <small>${g.side===1?t('▲ 上穿','▲ Up'):t('▼ 下穿','▼ Down')} · n=${g.count}</small>
    <b class="${sign(g.mean)}">${pct(g.mean)}</b>
    <small>${t('中位数','Median')} ${pct(g.median)}</small>
    <small>${t('上涨占比','Positive')} ${rising}</small>
    ${sample?`<small class="gq-small-set">${sample}</small>`:''}
  </div>`;
}
export function hint(error){
  return ({
    EMPTY:t('还没有可用的柱。等待行情，或在筛选页加载日线。','Waiting for bars. You can also load daily bars in Screen.'),
    FAILED:t('未能读取本来源，已跳过。','Feed unavailable. Skipped.'),
    SHORT:t('已收柱样本不足。','Too few completed bars.'),
    SOURCE:t('该来源仅供查看。可选择其他获准来源后重算。','Display only. Select another eligible feed.'),
    IDENTITY:t('时间、品种或来源不匹配，已停算。','Time, instrument or feed mismatch.'),
    WINDOW:t('当前来源没有相同的时段或柱数。请检查行情或切回最新样本。','The source does not cover this exact window. Check the feed or use latest bars.'),
    STALE:t('数据已过期、有缺口或价格口径未核实。','Stale, incomplete or unverified price basis.'),
    PARAM:t('请检查整数范围，快线周期应小于慢线。','Check integer ranges. Fast must be shorter than slow.'),
    INPUT:t('请使用符合格式的已收柱 JSON。','Use a valid closed-bar JSON file.'),
  })[error?.message]||t('当前条件不可计算。','Unavailable for this input.');
}
export function lineChart(values,a,b,events=[],compact=false){
  const span=compact?32:100,lo=Math.max(0,values.length-span);
  const series=[values,a,b].filter(Boolean).map(row=>row.slice(lo));
  const all=series.flat().filter(Number.isFinite),min=Math.min(...all),max=Math.max(...all);
  const width=compact?100:312,height=compact?35:128;
  const x=i=>6+(width-12)*i/Math.max(1,series[0].length-1);
  const y=v=>max===min?height/2:9+(height-18)*(1-(v-min)/(max-min));
  const path=row=>row.map((v,i)=>Number.isFinite(v)?(i&&Number.isFinite(row[i-1])?'L':'M')+x(i).toFixed(2)+' '+y(v).toFixed(2):'').join('');
  return `<svg class="gq-chart" role="img" aria-label="${t('收盘价走势，三角标记条件触发','Closing trend with event triangles')}" viewBox="0 0 ${width} ${height}" fill="none">
    ${compact?'':[.2,.5,.8].map(z=>`<path d="M0 ${z*height}H${width}" stroke="var(--line-soft)"/>`).join('')}
    ${series.map((row,i)=>`<path d="${path(row)}" stroke="${['var(--mint)','var(--gold)','var(--blue)'][i]}" stroke-linejoin="round" stroke-width="${i?1.4:1.85}"/>`).join('')}
    ${events.filter(e=>e.i>=lo).map(e=>`<path transform="translate(${x(e.i-lo)},${y(e.close)}) scale(1,${e.side})" d="M0 -5L4 4H-4Z" stroke="var(--surface)" fill="${e.side===1?'var(--g-up)':'var(--g-down)'}"/>`).join('')}</svg>`;
}

const favoriteKey='guanlan_fav_indicators_v1';
function favorites(){
  try{const a=JSON.parse(accountStorage.getItem(favoriteKey)||'[]');return new Set(Array.isArray(a)?a:[]);}
  catch{return new Set();}
}
export async function studiesView(body,c,ctx){
  const surface=c.chart;
  if(!surface||surface.destroyed){
    body.innerHTML=`<p>${t('先打开一张图表。','Open a chart first.')}</p>`;return;
  }
  // Do not bind controls to handles the initial restore is about to replace.
  await surface.readyPromise;
  const catalog=await surface.ensureIndicatorCatalog();
  const aliases={'average-true-range':'ATR','bollinger-bands':'BB'};
  if(!body.isConnected||ctx.active().chart!==surface||surface.destroyed)return;
  const active=()=>surface.getTechnicalIndicators();
  const saved=favorites();
  body.innerHTML=`<div class="gq-inline"><input id="gq-find" type="search" autocomplete="off" aria-label="${t('搜索指标','Search studies')}" placeholder="${t('搜索名称或代码','Name or code')} · ${catalog.length}">
    ${button('id="gq-stars" aria-pressed="false"','star',t('只看收藏','Favorites only'))}</div>
    <div class="gq-button-row">
      <button data-kit="sma,ema">${t('均线组','Averages')}</button>
      <button data-kit="rsi,macd">${t('动量组','Momentum')}</button>
      <button data-kit="average-true-range,rsi">${t('波动组','Volatility')}</button>
    </div>
    <small>${c.local?t('当前页独立保存指标','Studies stay on this page'):t('原工作区按品种和来源共享指标','Original workspace shares studies by instrument and source')}</small>
    <div id="gq-installed"></div><div id="gq-list"></div>`;
  const search=body.querySelector('#gq-find'),stars=body.querySelector('#gq-stars'),list=body.querySelector('#gq-list');
  const title=type=>catalog.find(x=>x.type===type)?.title||type.toUpperCase();
  function render(){
    const handles=active();
    const installed=body.querySelector('#gq-installed');
    installed.innerHTML=`<h4>${t('已添加','On chart')} · ${handles.length}</h4>`+handles.map((h,i)=>{
      const n=h.inputValues?.().length;
      return `<div class="gq-study" data-study-name="${html(h.nativeType)}"><span>${html(title(h.nativeType))}</span>
        ${Number.isInteger(n)?`<input type="number" aria-label="${t('周期','Period')} ${html(h.nativeType)}" data-length="${i}" value="${n}" min="1" max="1000">`:''}
        ${button(`data-remove="${i}"`,'close',t('移除 ','Remove ')+title(h.nativeType))}</div>`;
    }).join('');
    const q=search.value.trim().toLowerCase();
    const selected=stars.getAttribute('aria-pressed')==='true';
    const order=['sma','ema','volume','macd','rsi','bollinger-bands','average-true-range','stoch','obv','vwap'];
    const rank=i=>saved.has(i.type)?-1:order.includes(i.type)?order.indexOf(i.type):99;
    const rows=catalog.filter(i=>(!selected||saved.has(i.type))&&(i.type+' '+i.title+' '+(aliases[i.type]||'')).toLowerCase().includes(q)).sort((a,b)=>rank(a)-rank(b));
    list.innerHTML=rows.map(i=>`<div class="gq-study">
      <button data-study-add="${html(i.type)}" title="${html(i.title)}">${glyph('plus')}<span>${html(i.title)}<small>${html(aliases[i.type]||i.type.toUpperCase())}</small></span></button>
      ${button(`data-star="${html(i.type)}" aria-pressed="${saved.has(i.type)}"`,'star',t('收藏指标','Favorite study'))}</div>`).join('')||
      `<p>${t('没有匹配的指标','No matching studies')}</p>`;
    // A live refresh can replace a native handle between paint and click.
    function live(index){
      const current=active(),expected=handles[index];
      if(current.includes(expected))return expected;
      const ordinal=handles.slice(0,index).filter(h=>h.nativeType===expected.nativeType).length;
      return current.filter(h=>h.nativeType===expected.nativeType)[ordinal];
    }
    installed.onchange=e=>{
      if(!e.target.matches('[data-length]'))return;
      const n=e.target.valueAsNumber,index=+e.target.dataset.length;
      if(Number.isInteger(n)&&n>=1&&n<=1000)edit(()=>live(index)?.setInputs({length:n}));else render();
    };
    installed.onclick=e=>{
      const b=e.target.closest('[data-remove]');
      if(b)edit(()=>{
        const handle=live(+b.dataset.remove);
        if(!handle)return;
        handle.remove();
        if(surface.maHandle===handle){
          surface.maHandle=null;surface.options.showMA=false;
          surface.options.onIndicatorsChange?.({showMA:false});
        }
      });
    };
  }
  async function edit(action){
    try{await surface.readyPromise;}catch{return;}
    if(!body.isConnected||surface.destroyed||ctx.active().chart!==surface)return;
    try{action();surface.flushState({notify:true});ctx.studiesChanged();}
    catch{ctx.toast(t('当前图无法应用此项','Unavailable on this chart'));}
    render();
  }
  search.oninput=render;
  stars.onclick=()=>{stars.setAttribute('aria-pressed',stars.getAttribute('aria-pressed')!=='true');render();};
  body.onclick=e=>{
    const d=e.target.closest('button')?.dataset;
    if(d?.studyAdd)edit(()=>surface.chart.addNativeIndicator(d.studyAdd));
    if(d?.kit)edit(()=>{
      for(const type of d.kit.split(',')){
        if(catalog.some(i=>i.type===type)&&!active().some(i=>i.nativeType===type))surface.chart.addNativeIndicator(type);
      }
    });
    if(d?.star){
      if(saved.has(d.star))saved.delete(d.star);else saved.add(d.star);
      accountStorage.setItem(favoriteKey,JSON.stringify([...saved]));ctx.studiesChanged();render();
    }
  };
  render();
}

// The chart owns other marks, including corporate events. Remove only this
// panel's transient marks when the rule, active instrument or page changes.
export function strategyView(body,c,ctx){
  let p,marked=null,waiting=false;
  function unmark(){
    const instance=marked;
    marked=null;
    if(!instance||instance.destroyed)return;
    const marks=instance.chart?.marks;
    if(marks)marks.set(marks.all().filter(m=>!m.id.startsWith('local-study:')));
  }
  function mark(events,rule){
    const marks=c.chart?.chart?.marks;
    if(!marks||c.chart.destroyed||c.chart!==ctx.active().chart)return;
    const group='local-study';
    if(!marks.groups().some(g=>g.id===group))marks.defineGroup({id:group,label:t('规则触发','Rule events'),visible:true});
    const palette=getComputedStyle(body);
    const markers=events.slice(-80).map(e=>{
      const glyph=e.side===1?'▲':'▼';
      const color=palette.getPropertyValue(e.side===1?'--g-up':'--g-down').trim();
      const text=`${glyph} ${rule} · ${dateTime(e.time)} UTC+8`;
      return {id:`local-study:${e.time}`,group,time:e.time*1000,title:rule,
        glyph:{letter:glyph,color:color||'#72849c'},tooltip:text,content:{text}};
    });
    marks.set([...marks.all().filter(m=>!m.id.startsWith('local-study:')),...markers]);
    marked=c.chart;
  }
  try{p=parameters(c.config?.deskStrategy);}catch{p=defaults;}
  const kinds={cross:t('双均线交叉','Moving average cross'),rsi:t('RSI 回穿','RSI re-entry'),channel:t('收盘区间突破','Close breakout')};
  const field=(name,caption,min,max)=>`<label>${caption}<input type="number" name="${name}" value="${p[name]}" min="${min}" max="${max}" required></label>`;
  body.innerHTML=`${c.window?`<div class="gq-window"><small>${t('沿用筛选时段','Linked window')} · ${Number(c.window.count)} ${t('根','bars')}</small>
    <button id="gq-latest">${t('改用最新样本','Use latest bars')}</button></div>`:''}<form id="gq-rule">
    <select name="kind" aria-label="${t('算法','Rule')}">${Object.entries(kinds).map(([k,v])=>`<option value="${k}" ${k===p.kind?'selected':''}>${v}</option>`).join('')}</select>
    <div id="gq-params" class="gq-fields"></div>
    <div class="gq-inline"><button class="gq-primary">${t('计算并保留参数','Run and save settings')}</button>
    <button type="button" id="gq-defaults">${t('重置','Reset')}</button></div>
    <small id="gq-rule-error" role="status"></small>
  </form><div id="gq-study"></div>
  ${document.getElementById('cn-case-main')?.hidden===false&&document.getElementById('cn-desk')?.open?
    `<button type="button" id="gq-recorded">${t('复算 518880 历史快讯','Review a saved 518880 news event')}</button>
    <div id="gq-recorded-result" role="status"></div>`:''}
  <details id="gq-import"><summary>${t('量化接口 · JSON 与 Tushare','Quant interface · JSON and Tushare')}</summary>
    <p>${t('仅在本机读取已收柱 JSON，支持 Tushare 股票、基金和指数日线文件。无需密钥，结果与图表分开。','Closed-bar JSON and Tushare daily files. No token needed. Results stay separate from chart quotes.')}</p>
    <small>${t('也可导入快讯回放导出的事件窗口。','You can also load a window exported from a news replay.')}</small>
    <button type="button" id="gq-sample">${t('下载格式示例','Download example')}</button>
    <input type="file" accept="application/json,.json" aria-label="${t('导入已收柱','Load closed bars')}">
    <div id="gq-local" role="status"></div></details>`;
  const form=body.querySelector('form'),host=body.querySelector('#gq-study'),err=body.querySelector('#gq-rule-error');
  const kind=form.elements.kind;
  function fields(){
    body.querySelector('#gq-params').innerHTML=(kind.value==='cross'?
      field('fast',t('快线','Fast'),2,100)+field('slow',t('慢线','Slow'),3,250):
      field('period',t('周期','Period'),2,250)+(kind.value==='rsi'?field('low',t('下界','Lower'),1,49):''))+
      field('horizon',t('后续柱数','Bars after'),1,60);
  }
  const render=()=>{
    unmark();
    waiting=true;
    let result;
    try{result=study(c,p);}catch(e){
      const archive=document.querySelector('#cn-spark')?.hidden===false&&(c.domestic||c.asset?.currency==='CNY');
      host.innerHTML=`<p>${hint(e)}</p>${archive?`<button id="gq-focused-daily">${t('在筛选中查此品种的盘后日线','Find this symbol in daily archives')}</button>`:''}
        <button data-desk-tool="screener">${t('查看筛选器','Open screener')}</button>`;
      if(archive)host.querySelector('#gq-focused-daily').onclick=()=>ctx.screenCurrent(c.asset);
      return;
    }
    if(result.required){
      host.innerHTML=`<p>${t('已收柱数','Completed bars')} ${result.available} / ${result.required}</p>`;return;
    }
    waiting=false;
    const {bars,values,a,b,oscillator,events,groups}=result;
    const detail={
      cross:t(`快线 MA${p.fast} 穿越慢线 MA${p.slow}`,`MA${p.fast} crosses MA${p.slow}`),
      rsi:t(`RSI(${p.period}) 从下方穿回 ${p.low} 或从上方穿回 ${100-p.low}`,`RSI(${p.period}) re-enters ${p.low} to ${100-p.low}`),
      channel:t(`首次超出此前 ${p.period} 根的收盘区间`,`First break of the previous ${p.period} closes`)
    }[p.kind];
    const lines=oscillator?`RSI ${number(oscillator.at(-1),2)}`:
      `<span class="gq-fast">${p.kind==='cross'?'MA'+p.fast:t('上界','Upper')} ${number(a.at(-1))}</span>  ·  <span class="gq-slow">${p.kind==='cross'?'MA'+p.slow:t('下界','Lower')} ${number(b.at(-1))}</span>`;
    host.innerHTML=`<p>${detail}</p>
      <small id="gq-span" data-count="${bars.length}">${html(c.snapshot.source.id==='sparkdata'?'SparkData':c.snapshot.source.id)} · ${bars.length} ${t('根已收柱','completed bars')} · UTC+8<br>${dateTime(bars[0].time)} → ${dateTime(bars.at(-1).time)}</small>
      ${lineChart(values,a,b,events)}<div class="gq-lines"><small>${t('图示最近','Plot shows last')} ${Math.min(100,bars.length)} · </small>${lines}</div>
      <h4>${t('触发后','Mean change after')} ${p.horizon} ${t('根的平均涨跌',p.horizon===1?'bar':'bars')}</h4>
      <div class="gq-pair gq-stats">${groups.map(groupCard).join('')}</div>
      <small>${t('只统计已走完的窗口，可重叠。按原价格方向，未计费用。少于 5 次标注样本少。','Completed windows can overlap. Raw price moves before costs. Below 5 is flagged.')}</small>
      <h4>${t('最近触发','Last events')} · ${events.length}</h4>
      ${events.length&&c.chart?.chart?.marks?`<button id="gq-mark" aria-pressed="false">${t('主图标记触发点','Show events on chart')} · ${Math.min(80,events.length)}</button>`:''}
      ${events.slice(-8).reverse().map(e=>`<button class="gq-event" data-event="${e.i}" ${!c.chart?'disabled':''}>
        <span>${e.side===1?'▲':'▼'} ${dateTime(e.time).slice(5)}</span><b>${number(e.close)}</b><span class="${sign(e.change)}">${e.change===null?t('未满','Pending'):pct(e.change)}</span></button>`).join('')||`<p>${t('样本中没有触发。','No triggers in this sample.')}</p>`}

      <button id="gq-json">${t('导出规则与统计 JSON','Export rule and counts')}</button>`;
    host.onclick=e=>{
      const toggle=e.target.closest('#gq-mark');
      if(toggle){
        if(marked)unmark();else mark(events,detail);
        toggle.setAttribute('aria-pressed',String(!!marked));
        return;
      }
      const row=e.target.closest('[data-event]');
      if(row&&c.chart&&!c.chart.destroyed&&c.chart===ctx.active().chart){
        const i=+row.dataset.event;
        const from=bars[Math.max(0,i-24)].time*1000,to=bars[Math.min(bars.length-1,i+12)].time*1000;
        c.chart.chart.setVisibleRange({from,to});c.chart.setCrosshairTime(bars[i].time);
        for(const r of host.querySelectorAll('[data-event]'))r.setAttribute('aria-pressed',r===row);
        ctx.revealChart();
      }
    };
    body.querySelector('#gq-json').onclick=()=>download({version:1,parameters:p,count:bars.length,
      instrument:c.asset.symbol,interval:c.tf,source:c.snapshot.source.id,historical:!!c.historical,from:bars[0].time,through:bars.at(-1).time,groups,events:events.length});
  };
  function calculate(save){
    waiting=false;unmark();err.textContent='';
    c=ctx.readCurrent();
    try{p=parameters({...p,...Object.fromEntries(new FormData(form))});}
    catch(e){err.textContent=hint(e);host.replaceChildren();return;}
    if(save&&c.config){c.config.deskStrategy=p;ctx.dirty();}
    render();
  }
  const latest=body.querySelector('#gq-latest');
  if(latest)latest.onclick=()=>{
    delete c.config.deskWindow;ctx.dirty();
    latest.closest('.gq-window').remove();
    calculate(false);
  };
  kind.onchange=()=>{fields();calculate(false);};
  form.onsubmit=e=>{e.preventDefault();calculate(true);};
  form.oninput=e=>{if(e.target!==kind){waiting=false;unmark();host.replaceChildren();err.textContent=t('参数已改，请重新计算。','Changed. Run to recalculate.');}};
  body.querySelector('#gq-defaults').onclick=()=>{p=defaults;kind.value=p.kind;fields();calculate(true);};
  body.querySelector('#gq-sample').onclick=()=>download({version:1,symbol:'EXAMPLE',closed:true,interval:'1d',
    parameters:p,bars:Array.from({length:40},(_,i)=>({time:1700000000+i*86400,close:10+i%7}))});
  function eventSummary(output,r){
    output.innerHTML=`<p>${t('本机事件','Local event')} · ${html(r.symbol)} · ${dateTime(r.publishedAt)}:${String(r.publishedAt%60).padStart(2,'0')} UTC+8</p>
      <b>${t('前一分钟收盘','Previous close')} · ${number(r.base)}</b>
      <div class="gq-event-grid" data-cn-market="true">${r.windows.map(w=>`<div><span>${w.size} ${t('根',w.size===1?'bar':'bars')}</span>
        <b class="${sign(w.change)}">${w.available?pct(w.change):'—'}</b>
        <small>${Number.isFinite(w.volumeRatio)?number(w.volumeRatio,2)+'×':'—'}</small></div>`).join('')}</div>
      <small>${t('含发布分钟。均量与前 5 根相比。缺数留空，时间相近不代表因果。','Includes release minute. Volume vs prior five. Gaps stay blank. Timing alone cannot establish cause.')}</small>
      <button>${t('导出事件统计','Export event study')}</button>`;
    output.querySelector('button').onclick=()=>download(r,'guanlan-event-results.json');
  }
  const replay=body.querySelector('#gq-recorded'),controller=new AbortController();
  if(replay)replay.onclick=async()=>{
    const output=body.querySelector('#gq-recorded-result');
    replay.disabled=true;
    output.textContent=t('读取本机历史样本…','Reading local history…');
    try{
      const data=await loadRecording(controller.signal);
      if(controller.signal.aborted||!output.isConnected)return;
      eventSummary(output,runQuant(eventInput(data)));
      const source=document.createElement('small');
      source.textContent=t('东方财富 · 独立历史案例，不影响当前图表。','Eastmoney · Separate replay. No change to the current chart.');
      output.prepend(source);
      output.scrollIntoView({block:'nearest'});
    }catch{if(!controller.signal.aborted)output.textContent=t('快讯存档待核。','Recording unavailable.');}
    finally{replay.disabled=false;}
  };
  body.querySelector('[type=file]').onchange=async e=>{
    const file=e.target.files[0],output=body.querySelector('#gq-local');
    if(!file)return;
    output.replaceChildren();
    try{
      if(file.size>262144)throw Error('INPUT');
      const request=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
      const r=runQuant(request);
      if(!output.isConnected||e.target.files[0]!==file)return;
      if(r.source==='tushare-file'||r.source==='local-event')output.dataset.cnMarket='true';
      else delete output.dataset.cnMarket;
      if(r.source==='local-event')return eventSummary(output,r);
      output.innerHTML=`<p>${t('仅本地','Local only')} · ${html(r.symbol)} · ${r.api?'Tushare '+r.api+' · ':''}${r.interval} · ${dateTime(r.through)}</p><b>${kinds[r.parameters.kind]} · ${r.count} ${t('根','bars')}</b>
        <p>${r.required?`${t('最少','Minimum')} ${r.required}`:`${r.events.length} ${t('次触发',r.events.length===1?'trigger':'triggers')} · +${r.parameters.horizon} ${t('根',r.parameters.horizon===1?'bar':'bars')}`}</p>
        ${r.groups.length?`<div class="gq-pair gq-stats">${r.groups.map(groupCard).join('')}</div>
        <small>${t('平均涨跌未计费用。窗口可重叠，少于 5 次标注样本少。','Mean change before costs. Windows can overlap. Below 5 is flagged.')}</small>`:''}
        <button>${t('导出本地结果','Export local results')}</button>`;
      output.querySelector('button').onclick=()=>download(r);
    }catch(error){output.textContent=hint(error);}
  };
  fields();render();
  return {
    // Refresh just the result, preserving unsaved controls, imports and focus.
    receive(next){
      if(!waiting||controller.signal.aborted||!canResumeStudy(c,next))return false;
      c=next;render();return true;
    },
    dispose(){controller.abort();unmark();}
  };
}
