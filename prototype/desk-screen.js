import {screen,summarize,archiveContext} from './desk-quant.js';
import {hint,lineChart,number,pct,sign} from './desk-research.js';
import {t,html,dateTime,displayName} from './desk-ui.js';
import {marketSection} from './market-sections.js';
import {indices,funds,shareFor,mainlandAsset} from './cn-market.js';
import {dailySpec,loadDaily} from './cn-daily.js';

const venues=()=>({all:t('全部市场','All markets'),cn:t('A 股','A shares'),etf:t('场内 ETF','CN ETFs'),
  hk:t('港股','HK'),us:t('美股','US'),crypto:t('加密','Crypto'),other:t('其他','Other')});
const fields=()=>({move:t('单日涨跌','1-bar %'),week:t('五日涨跌','5-bar %'),rsi:'RSI 14',close:t('收盘价','Close'),
  drawdown:t('距20日高收','20D pullback'),volume5:t('成交量倍数','Vol / 5D'),amount5:t('成交额倍数','Value / 5D')});
const options=(values,id)=>Object.entries(values).map(([key,v])=>`<option value="${key}" ${String(id)===key?'selected':''}>${v}</option>`).join('');
const eligible=['eastmoney','yahoo','binance','coinbase'];
function feed(a){
  if(mainlandAsset(a))return 'eastmoney';
  const known=a.sources?.find(s=>eligible.includes(s.id)&&!s.proxy&&(!s.timeframes||s.timeframes.includes('1d')));
  return known?.id||({btc:'binance',eth:'binance',spx:'yahoo',gold:'yahoo',oil:'yahoo',hsi:'yahoo',dxy:'yahoo'})[a.id];
}
function candidateList(ctx){
  const base=ctx.assets(),cn=ctx.chinaDesk.universe();
  const extra=[...funds.map(a=>shareFor(a.symbol)),...['SH600519','SZ000001','SH600000','SH600180'].map(shareFor)];
  return [...new Map([...extra,...indices,...cn,...base].map(a=>{
    const canonical=mainlandAsset(a)?indices.find(i=>i.id===a.id)||shareFor(a.symbol):null;
    return [a.id,canonical?{...a,...canonical,name:a.name||canonical.name}:a];
  })).values()];
}
function inMarket(a,market){
  if(market==='all')return true;
  if(market==='etf')return !!a.etf;
  const key=marketSection(a);
  return market==='other'?!['cn','us','hk','crypto'].includes(key):key===market;
}

export function screenerView(body,c,ctx,session){
  const data=session.results,archive=session.archive,universe=candidateList(ctx);
  const scope=c.domestic?'china':'world';
  const prefs=session.filters?.[scope]||ctx.state.screenPreferences?.[scope]||{};
  const second=prefs.extra?.[0]||{};
  const comparisons={gte:'≥',lte:'≤'};
  session.channels??={};
  let selectedChannel=session.channels[scope]||'public';
  const archiveFlag=document.querySelector('#cn-spark');
  const canReadArchive=()=>archiveFlag?.hidden===false;
  if(!canReadArchive())selectedChannel='public';
  session.history??={};
  body.innerHTML=`<form id="gq-screen">
    <div class="gq-inline"><select name="market" aria-label="${t('市场','Market')}">${options(venues(),prefs.market||(c.domestic?'cn':'all'))}</select>
      <select name="focus" aria-label="${t('关注程度','Priority')}">${options({0:t('全部关注度','Any priority'),1:t('观察以上','Watching +'),2:t('重点以上','Priority +'),3:t('核心','Core')},prefs.focus)}</select></div>
    <input name="query" value="${html(prefs.query)}" type="search"  placeholder="${t('名称或代码','Name or symbol')}" autocomplete="off" aria-label="${t('筛选名称或代码','Filter by name or code')}">
    <div class="gq-inline"><select name="metric" aria-label="${t('指标列','Column')}">${options(fields(),prefs.metric)}</select>
      <select name="comparison" aria-label="${t('条件','Condition')}">${options({gte:'≥',lte:'≤'},prefs.comparison)}</select>
      <input type="number" step="any" name="threshold" placeholder="${t('不限','Any')}" aria-label="${t('过滤阈值','Threshold')}" value="${Number.isFinite(prefs.threshold)?prefs.threshold:''}"></div>
    <div class="gq-inline"><select name="trend" aria-label="${t('均线条件','Trend')}">${options({all:t('不限趋势','Any trend'),up:t('收盘 > MA5 > MA20','Close > MA5 > MA20'),down:t('收盘 < MA5 < MA20','Close < MA5 < MA20')},prefs.trend)}</select>
      <button type="button" id="gq-sort"></button></div>
    <details id="gq-more-filters" ${second.threshold!=null?'open':''}>
      <summary>${t('叠加条件与显示列','More filters and columns')}</summary>
      <div class="gq-inline">
        <select name="metric2" aria-label="${t('第二指标','Second metric')}">${options(fields(),second.metric||'rsi')}</select>
        <select name="comparison2" aria-label="${t('第二条件','Second condition')}">${options(comparisons,second.comparison)}</select>
        <input type="number" step="any" name="threshold2" placeholder="${t('不限','Any')}" aria-label="${t('第二阈值','Second threshold')}" value="${Number.isFinite(second.threshold)?second.threshold:''}">
      </div>
      <div class="gq-inline">
        ${[0,1].map(i=>`<select name="column${i}" aria-label="${t('附加列','Column')} ${i+1}">${options({'':t('隐藏','Hidden'),...fields()},prefs.columns?.[i]??['close','rsi'][i])}</select>`).join('')}
      </div>
      <small>${t('两项须同时满足。百分数填 2 代表 2%。倍数为当日与此前 5 日均值之比。距高收按近 20 日最高收盘算。缺数不命中。','Both filters must match. Enter 2 for 2%. Ratios use the previous 5 days. Pullback is from the highest of 20 closes. Missing inputs do not match.')}</small>
    </details>
    <div class="gq-inline"><button type="submit">${t('保存筛选','Save filter')}</button><button type="button" id="gq-shelves">${t('我的筛选','My screens')}</button><button type="button" id="gq-clear">${t('清除','Clear')}</button></div>
    <div id="gq-shelf" hidden>
      <div class="gq-inline"><input type="text" name="preset" maxlength="24" autocomplete="off" placeholder="${t('筛选名称','Screen name')}" aria-label="${t('筛选名称','Screen name')}">
      <button type="button" id="gq-pin">${t('另存','Save as')}</button></div>
      <div id="gq-saved"></div>
    </div>
  </form>
  <div class="gq-inline"><button class="gq-primary" id="gq-fetch">${t('读取公开日线','Load daily bars')}</button>
    <button id="gq-archive" hidden>${t('本机盘后','Daily archive')}</button>
    <button id="gq-stop" hidden>${t('停止','Stop')}</button></div>
  <small id="gq-coverage" hidden></small>
  <label class="gq-check" id="gq-old-archive" hidden><input type="checkbox" id="gq-history" ${session.history[scope]?'checked':''}>
    ${t('历史回看 · 仅用标示日期','Historical review · dated bars only')}</label>
  <small id="gq-loading" role="status"></small>
  <div class="gq-inline gq-caption"><b id="gq-count"></b><button id="gq-mode"></button></div>
  <div id="gq-matches"></div>
  <div id="gq-unavailable"></div>
  <small>${t('样本仅限列表和国内研究池。使用已收日柱，日期或币种可能不同。仅比较各自行情，不跨来源拼接。','Watchlist and domestic research set only. Daily closes may differ in date and currency. No splicing.')}</small>`;
  const $=s=>body.querySelector(s),form=$('form'),f=form.elements;
  let mode=prefs.mode==='cards'?'cards':'list',direction=prefs.direction===1?1:-1;
  let abort=null,displayed=[],cutoff='';
  const capabilities=()=>{$('#gq-archive').hidden=!canReadArchive();};
  const observer=new MutationObserver(capabilities);
  if(archiveFlag)observer.observe(archiveFlag,{attributes:true,attributeFilter:['hidden']});
  capabilities();
  const settings=()=>({market:f.market.value,metric:f.metric.value,focus:Number(f.focus.value),trend:f.trend.value,
    columns:[f.column0.value,f.column1.value],
    extra:[{metric:f.metric2.value,comparison:f.comparison2.value,threshold:f.threshold2.value===''?null:f.threshold2.valueAsNumber}],
    comparison:f.comparison.value,threshold:f.threshold.value===''?null:f.threshold.valueAsNumber,query:f.query.value.trim(),mode,direction});
  function context(a){
    if(selectedChannel==='archive'){
      const item=archive.get(a.id);
      if(item?.historical&&!$('#gq-history').checked||item?.through&&item.through!==cutoff)return {problem:'STALE'};
      return item;
    }
    if(data.has(a.id))return data.get(a.id);
    const d=mainlandAsset(a)?ctx.chinaDesk.daily(a):null,s=feed(a);
    const snapshot=d||(s&&ctx.getSnapshot(a.id,'1d',s))||ctx.getSnapshot(a.id,'1d','auto');
    return {asset:a,tf:'1d',snapshot};
  }
  function terms(a){
    return [a.symbol,a.code,a.name,a.en,a.alias,archive.get(a.id)?.asset?.name].join(' ');
  }
  function matches(o,includeQuery=false){
    const q=f.query.value.trim().toUpperCase();
    return universe.filter(a=>inMarket(a,o.market)&&ctx.level(a.id)>=o.focus&&(!includeQuery||terms(a).toUpperCase().includes(q)));
  }
  function render(){
    const o=settings(),subset=matches(o,true),rows=[],miss=[];
    session.filters??={};session.filters[scope]=o;
    $('#gq-fetch').setAttribute('aria-pressed',String(selectedChannel==='public'));
    const archived=selectedChannel==='archive';
    $('#gq-archive').setAttribute('aria-pressed',String(archived));
    $('#gq-archive').classList.toggle('gq-primary',archived);
    $('#gq-fetch').classList.toggle('gq-primary',!archived);
    const records=archived?Array.from(archive.values()).filter(r=>r.through):[];
    cutoff=records.map(r=>r.through).sort().at(-1)||'';
    const old=records.some(r=>r.through===cutoff&&r.historical);
    $('#gq-old-archive').hidden=!old;
    const coverage=$('#gq-coverage');
    coverage.hidden=!archived||!cutoff;
    coverage.textContent=(old?t('历史存档','Historical'):t('盘后存档','Daily archive'))+' · SparkData · '+cutoff+
      (old&&!$('#gq-history').checked?t(' · 勾选下方选项后回看',' · Enable review below'):'');
    for(const a of subset){
      const item=context(a);
      try{
        if(!item||item.problem)throw Error(item?.problem||'EMPTY');
        rows.push({...summarize(item),asset:item.asset,context:item,level:ctx.level(a.id),market:o.market,search:terms(a)});
      }catch(e){miss.push([a,e]);}
    }
    displayed=screen(rows,o);
    $('#gq-sort').textContent=direction===1?t('↑ 升序','↑ Asc'):t('↓ 降序','↓ Desc');
    $('#gq-mode').textContent=mode==='cards'?t('表格','Table'):t('多图','Charts');
    $('#gq-count').textContent=t(`命中 ${displayed.length} · 可算 ${rows.length}/${subset.length}`,`${displayed.length} found · ${rows.length}/${subset.length} ready`);
    const list=$('#gq-matches');list.className=mode==='cards'?'gq-cards':'gq-table';
    list.innerHTML=displayed.map((r,i)=>{
      const a=r.asset,metric=o.metric,value=r[metric],caption=metric==='close'?a.currency||'':fields()[metric];
      const change=['move','week','drawdown'].includes(metric);
      const format=k=>{
        const v=r[k];
        if(!Number.isFinite(v))return '—';
        if(['move','week','drawdown'].includes(k))return pct(v);
        return number(v,k==='close'?6:2)+(['volume5','amount5'].includes(k)?'×':'');
      };
      const columns=[...new Set(o.columns)].filter(k=>k&&k!==metric);
      const extras=columns.map(k=>`<small>${html(fields()[k])} <b>${format(k)}</b></small>`).join('');
      return `<div class="gq-hit" data-cn-market="${mainlandAsset(a)}">
        <button type="button" data-open-hit="${i}" title="${html(a.name)} · ${t('在新页看图','Open in a new chart')}">
          <span>${html(a.alias?.toUpperCase()||a.symbol)} <small>${html(displayName(a))}</small></span>
          <span class="${change?sign(value):''}">${format(metric)}<small>${html(caption)}</small></span>
          ${extras?`<span class="gq-columns">${extras}</span>`:''}
          ${mode==='cards'?lineChart(r.prices,null,null,[],true):''}</button>
        <div><small>${html(r.source==='sparkdata'?'SparkData':r.source)} · ${dateTime(r.time).slice(0,10)}</small>
          <button data-study-hit="${i}">${t('算一算','Study')} →</button></div>
        </div>`;
    }).join('')||`<p>${t('暂无符合条件的品种。可清除条件或读取日线。','No results. Clear the filters or load daily bars.')}</p>`;
    $('#gq-unavailable').innerHTML=miss.length?`<details><summary>${t('查看缺数原因','Unavailable')} · ${miss.length}</summary>${miss.map(([a,e])=>`<p><b>${html(a.code||a.symbol)}</b> · ${hint(e)}</p>`).join('')}</details>`:'';
  }
  async function load(channel){
    if(abort)return;
    const controller=abort=new AbortController(),signal=controller.signal;
    if(channel==='archive'&&f.market.value==='all')f.market.value='cn';
    const batch=matches(settings(),true).filter(a=>channel==='archive'?dailySpec(a):feed(a)).slice(0,24);
    const dest=channel==='archive'?archive:data;
    selectedChannel=session.channels[scope]=channel;dest.clear();
    const live=$('#gq-loading'),stop=$('#gq-stop');
    const buttons=[$('#gq-fetch'),$('#gq-archive'),$('#gq-history'),...form.elements].filter(Boolean);
    for(const el of buttons)el.disabled=true;
    stop.hidden=false;let done=0,received=0;
    const show=()=>{live.textContent=t(`已检查 ${done}/${batch.length} · 返回 ${received}`,`Checked ${done}/${batch.length} · Received ${received}`);};
    show();render();
    async function worker(){
      while(!signal.aborted&&queue.length){
        const a=queue.shift();
        let item;
        try{
          if(channel==='archive'){
            const daily=await loadDaily(a,signal);
            received++;
            const name=daily.bars.at(-1)?.name;
            item=archiveContext(name&&a.share?{...a,name}:a,daily,true);
          }
          else {
            const source=feed(a);
            const snapshot=await ctx.fetchBars(a.id,'1d',{source,limit:160,observation:true});
            if(snapshot?.bars?.length)received++;
            item={asset:a,tf:'1d',source,snapshot};
          }
        }catch(e){item={problem:['STALE','IDENTITY'].includes(e.message)?e.message:'FAILED'};}
        if(!body.isConnected||signal.aborted)return;
        dest.set(a.id,item);done++;show();render();
      }
    }
    const queue=[...batch];
    await Promise.all([worker(),worker()]);
    if(!body.isConnected)return;
    for(const el of buttons)el.disabled=false;
    stop.hidden=true;abort=null;
    if(signal.aborted)live.textContent+=t(' · 已停止',' · Stopped');
    if(!batch.length)live.textContent=t('所选范围没有可请求的品种。','No eligible instruments in this scope.');
    if(batch.length===24)live.textContent+=t(' · 每次最多 24 个',' · Up to 24 per batch');
  }
  const saved=()=>ctx.state.savedScreens?.[scope]||[];
  function shelf(){
    $('#gq-saved').innerHTML=saved().map(({name},i)=>`<div class="gq-inline">
      <button type="button" data-preset="${i}">${html(name)}</button>
      <button type="button" data-drop="${i}" aria-label="${t('删除','Remove')} ${html(name)}">×</button>
    </div>`).join('')||`<small>${t('保存常用条件，在本机重复使用。','Keep reusable filters on this device.')}</small>`;
  }
  function apply(o){
    for(const k of ['market','metric','focus','trend','comparison','query','threshold'])f[k].value=o[k]??'';
    const more=o.extra?.[0]||{};
    for(const k of ['metric','comparison','threshold'])f[k+'2'].value=more[k]??'';
    f.column0.value=o.columns[0];f.column1.value=o.columns[1];
    $('#gq-more-filters').open=more.threshold!=null;
    direction=o.direction;mode=o.mode;render();
  }
  $('#gq-shelves').onclick=()=>{
    const panel=$('#gq-shelf');panel.hidden=!panel.hidden;
    $('#gq-shelves').setAttribute('aria-expanded',String(!panel.hidden));shelf();
  };
  $('#gq-pin').onclick=()=>{
    const name=f.preset.value.trim();
    if(!name){f.preset.focus();return;}
    if(saved().some(x=>x.name===name)){
      $('#gq-loading').textContent=t('名称已使用，请换一个。','Choose a different name.');return;
    }
    ctx.state.savedScreens??={};
    ctx.state.savedScreens[scope]=[...saved(),{name,filters:settings()}];
    f.preset.value='';ctx.dirty();shelf();
    $('#gq-loading').textContent=t('已保存','Saved')+' · '+name;
  };
  $('#gq-saved').onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.drop!==undefined){
      const i=Number(b.dataset.drop);
      if(!confirm(t('删除筛选','Remove screen')+' '+saved()[i].name+'?'))return;
      ctx.state.savedScreens[scope]=saved().filter((_,j)=>j!==i);ctx.dirty();shelf();
    }else if(b.dataset.preset!==undefined){
      const entry=saved()[Number(b.dataset.preset)];apply(entry.filters);
      $('#gq-loading').textContent=t('已应用','Applied')+' · '+entry.name;
    }
  };
  form.oninput=e=>{if(e.target!==f.preset)render();};
  form.onsubmit=e=>{e.preventDefault();ctx.state.screenPreferences??={};ctx.state.screenPreferences[scope]=settings();ctx.dirty();$('#gq-loading').textContent=t('已保存筛选条件','Filter saved');};
  $('#gq-fetch').onclick=()=>load('public');
  $('#gq-archive').onclick=()=>load('archive');
  $('#gq-history').onchange=e=>{session.history[scope]=e.target.checked;render();};
  $('#gq-stop').onclick=()=>abort?.abort();
  $('#gq-clear').onclick=()=>{
    f.market.value='all';f.focus.value='0';f.trend.value='all';f.threshold.value=f.query.value='';
    f.comparison.value='gte';f.metric.value='move';direction=-1;selectedChannel=session.channels[scope]='public';
    f.threshold2.value='';f.comparison2.value='gte';f.metric2.value='rsi';
    f.column0.value='close';f.column1.value='rsi';$('#gq-more-filters').open=false;
    if(ctx.state.screenPreferences)delete ctx.state.screenPreferences[scope];ctx.dirty();$('#gq-loading').textContent='';render();
  };
  $('#gq-sort').onclick=()=>{direction*=-1;render();};
  $('#gq-mode').onclick=()=>{mode=mode==='cards'?'list':'cards';render();};
  $('#gq-matches').onclick=e=>{
    const d=e.target.closest('button')?.dataset;
    if(d?.openHit!==undefined){
      const r=displayed[Number(d.openHit)];
      if(r.source==='sparkdata')ctx.openDomestic(r.asset,'daily');else ctx.toPage(r.asset,'1d',r.source);
    }
    if(d?.studyHit!==undefined)ctx.toStudy(displayed[Number(d.studyHit)].context);
  };
  render();return ()=>{observer.disconnect();abort?.abort();};
}
