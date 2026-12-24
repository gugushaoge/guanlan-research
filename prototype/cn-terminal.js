import {lab} from './lab-release.js';
import {cnTime,price,percent,slot,snapshot} from './cn-market.js';
import {benchmarks,compareMinutes,displayOptions,formatAmount,measureText,measurement,minuteWindow,quoteMetrics,quotePage,relativeText,validAverages} from './cn-tools.js';

const facts=[
 ['gap','开盘涨幅','Open gap','开盘价相对昨收','Open vs previous close'],
 ['swing','振幅','Range','最高与最低之差除以昨收','High minus low, divided by previous close'],
 ['position','日内位置','Position','最低为 0%，最高为 100%。高低相等时不显示。','Low is 0%, high is 100%. Unavailable for a flat session.'],
 ['amount','成交额','Turnover','股票与 ETF 当日人民币成交额。报价与日线一致才显示。','Daily CNY traded. Only shown when share quote and daily bar agree.'],
 ['fromHigh','距最高','vs high','现价相对日内最高价','Price vs session high'],
 ['fromLow','距最低','vs low','现价相对日内最低价','Price vs session low']
];
const options=(items,t)=>items.map(([v,z,e])=>`<option value="${v}">${t(z,e)}</option>`).join('');
export function screenMenu(t){
 return `<div class="cn-screen">
  <div id="cn-groups" aria-label="${t('行情分组','Quote groups')}">${[
   ['all','全部','All'],['watch','已关注','Watch'],['core','核心','Core'],['share','股基','Shares & ETFs']
  ].map(([id,z,e])=>`<button type="button" data-group="${id}">${t(z,e)}</button>`).join('')}</div>
  <div class="cn-table-head">
   <select id="cn-order" aria-label="${t('分组内排序','Sort within each group')}">${options([
    ['default','默认顺序','Default'],['priority','关注优先','Priority'],['rise','涨幅优先','Gainers'],['fall','跌幅优先','Losers'],['swing','振幅优先','Range ↓']
   ],t)}</select>
   <select id="cn-column" aria-label="${t('中间列','Middle column')}">${options([
    ['trend','走势','Trend'],['swing','振幅','Range'],['time','源时间','Time'],['previous','昨收','Prev'],['amount','成交额','Value']
   ],t)}</select>
   <span>${t('现价 / 涨跌','Price / %')}</span>
  </div>
 </div>`;
}
export function toolbar(t,icon){
 return `<div class="cn-extras">
   <label id="cn-benchmark-wrap" title="${t('分时按各自昨收对齐，按同一分钟收盘相减','Compare completed minutes from each previous close')}">
    ${icon('compare')}<select id="cn-benchmark" aria-label="${t('分时对比指数','Intraday benchmark')}">
    <option value="">${t('对比','Compare')}</option>${options(benchmarks.map(a=>[a.symbol,a.name,a.en]),t)}
    </select></label>
   <button id="cn-measure" aria-pressed="false" title="${t('依次点击两个柱，或用方向键定位后按回车','Click two bars or use the arrow keys and Enter')}">${icon('measure')}${t('测区间','Measure')}</button>
   <button id="cn-view" aria-label="${t('显示与均线设置','Display and averages')}" title="${t('显示与均线设置','Display and averages')}">${icon('tune')}</button>
 </div>`;
}
export function displayDialog(t,icon){
 return `<dialog id="cn-display" aria-labelledby="cn-display-title"><form id="cn-display-form">
  <header><h3 id="cn-display-title">${t('显示与均线','Display and averages')}</h3>
  <button id="cn-close-display" type="button" aria-label="${t('取消更改','Cancel changes')}">${icon('cross')}</button></header>
  <fieldset><legend>${t('券商视图字段','Broker view fields')}</legend><div class="cn-fields">
  ${facts.map(([k,z,e,zhTip,enTip])=>`<label title="${t(zhTip,enTip)}"><input type="checkbox" data-field="${k}">${t(z,e)}</label>`).join('')}
  </div></fieldset>
  <fieldset><legend>${t('K 线均线周期','Moving average periods')}</legend>
   <div class="cn-average"><label>${t('短期','Fast')} <input id="cn-fast" type="number" min="2" max="59" step="1" required></label>
   <label>${t('长期','Slow')} <input id="cn-slow" type="number" min="3" max="60" step="1" required></label></div>
   <p>${t('按当前周期计算 2 至 60 根收盘价。AI 复盘仍用日线 MA5 和 MA20。','Use 2 to 60 closes. AI reviews retain daily MA5 and MA20.')}</p>
  </fieldset>
  <p>${t('分时对比先用未取整涨跌幅相减，再保留两位小数。分时均值为分钟收盘价等权平均。区间按两端收盘价计算，高低含两端。分钟标记为柱起点。','Relative returns are subtracted before rounding. Intraday mean weights minute closes equally. Measure uses close to close, including both bars for extremes. Times mark bar starts.')}</p>
  <div class="lab-id">${t('个人实验版','Personal lab')} <b>${lab.version}</b> · ${t('基于作者版本','Upstream base')} ${lab.base}</div>
  <div id="cn-view-error" role="alert"></div>
  <footer><button type="button" id="cn-reset-view">${t('还原默认值','Restore defaults')}</button><button type="submit" id="cn-apply-view" class="cn-primary">${t('应用','Apply')}</button></footer>
 </form></dialog>`;
}

export function mountDisplay(get,t,config,save,renderRows,draw){
 const modal=get('display'),form=get('display-form'),fields=[...form.querySelectorAll('[data-field]')];
 const put=(id,v)=>{get(id).textContent=v;};
 let current=null,active,frame;
 const en=t(false,true);
 function paint(){
  const focus=config.layout==='focus',container=get('facts');
  container.hidden=focus||!current?.valid;
  get('layout').setAttribute('aria-pressed',String(!focus));
  put('layout',focus?t('专注','Focus'):t('券商','Broker'));
  get('layout').title=focus?t('切回券商视图','Switch to broker view'):t('隐藏扩展数据，专注图表','Hide extra data and focus on chart');
  container.replaceChildren();
  if(active)get('origin-link').href=quotePage(active);
  if(frame!=='1m'){
    const text=config.averages.map(n=>'MA'+n).join(' · ');
    get('ma').title=text;get('ma').setAttribute('aria-label',text);
  }
  if(container.hidden)return;
  const values=quoteMetrics(current);
  for(const [k,z,e,zhTip,enTip] of facts){
    if(!config.fields.includes(k)||k==='amount'&&!current.asset.share)continue;
    const v=values[k],pair=document.createElement('span'),value=document.createElement('b');
    pair.title=t(zhTip,enTip);
    value.textContent=k==='amount'?formatAmount(v,en):!Number.isFinite(v)?'—':
      ['position','swing'].includes(k)?v.toFixed(k==='position'?1:2)+'%':percent(v);
    if(k==='gap')value.dataset.move=v>0?'up':v<0?'down':'';
    if(k==='position'&&Number.isFinite(v)){
      const marker=document.createElement('i');marker.style.setProperty('--position',v+'%');
      pair.append(t(z,e),marker,value);
    }else pair.append(t(z,e),value);
    container.append(pair);
  }
  container.hidden=!container.childElementCount;
 }
 function fill(p){
  for(const n of fields)n.checked=p.fields.includes(n.dataset.field);
  [get('fast').value,get('slow').value]=p.averages;put('view-error','');
 }
 get('view').onclick=()=>{fill(config);modal.showModal();modal.scrollTop=0;};
 get('close-display').onclick=()=>modal.close();
 get('reset-view').onclick=()=>fill(displayOptions());
 form.onsubmit=e=>{
  e.preventDefault();
  const averages=[get('fast').valueAsNumber,get('slow').valueAsNumber];
  const enabled=fields.filter(n=>n.checked).map(n=>n.dataset.field);
  if(!enabled.length)return put('view-error',t('至少选一个字段。','Choose at least one field.'));
  if(!validAverages(averages))return put('view-error',t('请让短期小于长期。','Fast period must be shorter.'));
  config.fields=enabled;config.averages=averages;config.layout='broker';
  modal.close();save();paint();draw();
 };
 get('layout').onclick=()=>{config.layout=config.layout==='broker'?'focus':'broker';save();paint();};
 for(const k of ['column','order']){
   const n=get(k);n.value=config[k];n.onchange=()=>{config[k]=n.value;save();renderRows();};
 }
 for(const node of get('groups').querySelectorAll('button'))node.onclick=()=>{
   config.group=node.dataset.group;get('search').value='';save();renderRows();
 };
 return {
  header(s,a,tf){current=s;active=a;frame=tf;paint();},
  groups(filter){
    for(const n of get('groups').querySelectorAll('button'))n.setAttribute('aria-pressed',String(!filter&&config.group===n.dataset.group));
  },
  field(row,s){
    const field=row.querySelector('.cn-field'),mode=config.column;
    row.querySelector('canvas').hidden=mode!=='trend';
    field.hidden=mode==='trend';
    if(field.hidden)return;
    field.textContent=!s?.valid?'—':mode==='time'?cnTime(s.quoteTime).slice(11,16):mode==='previous'?price(s.previous,s.asset):
      mode==='amount'?formatAmount(s.amount,en):quoteMetrics(s).swing.toFixed(2)+'%';
    field.title=mode==='time'&&s?.valid?cnTime(s.quoteTime).replace('T',' '):field.textContent;
  }
 };
}

// Scope every asynchronous benchmark request to the exact chart generation.
// A benchmark never changes the selected security, its alerts, or AI evidence.
export function mountAnalysis(get,t,{getSeries,draw,note,pin,sync}){
 const menu=get('benchmark'),ruler=get('measure'),result=get('relative'),info=get('measured');
 let state=null,request=0,compare=null,measuring=false,times=[],pending=false,geometry=null;
 function showRange(){
  const m=state&&measurement(state.bars,state.tf,times);
  ruler.setAttribute('aria-pressed',String(measuring));
  get('measurement').hidden=!measuring;
  if(!measuring){info.textContent='';return;}
  info.textContent=m?measureText(m,state.tf,t,state.s.asset):times.length?
    t('已选起点，再点终点。','Start set. Select the end.')+cnTime(times[0]).slice(state.tf==='1m'?11:0,state.tf==='1m'?16:10):
    t('点两根柱，按收盘价测量。也可用方向键和回车。','Pick two closes. Arrow keys and Enter also work.');
 }
 function pick(bar){
  if(!state||!bar)return note(t('请选有数据的柱。','Select a bar with data.'));
  if(!measuring)return;
  if(state.tf==='1m'&&bar.time+60>Math.min(state.s.quoteTime,state.end,Date.now()/1000)||
     state.tf==='1d'&&bar.time===state.s.last.time&&!state.s.closed)return note(t('该柱尚未结束或时间未核实。','Unfinished or unverified bar.'));
  if(times.length===1&&times[0]===bar.time)return note(t('请选择另一根柱。','Choose another bar.'));
  times=times.length===1?[times[0],bar.time].sort((a,b)=>a-b):[bar.time];
  showRange();draw();sync();
 }
 async function load(force=false){
   const id=++request,x=state,a=benchmarks.find(v=>v.symbol===menu.value);
   compare=null;pending=false;result.hidden=true;result.textContent='';draw();
   if(!x||x.tf!=='1m'||!a||x.s.asset.symbol===a.symbol){sync();return;}
   result.hidden=false;result.textContent=t('核对分时与昨收…','Checking minutes and previous closes…');
   pending=true;sync();
   try{
     const base=minuteWindow(x.s,x.reply);
     const daily=await getSeries(a,'1d',force);
     if(id!==request)return;
     const s=snapshot(a,daily);
     const series=await getSeries(a,'1m',force);
     if(id!==request)return;
     compare=compareMinutes(base,minuteWindow(s,series));
     result.title=t('按各自昨收计算分钟收盘涨跌幅，先相减再四舍五入。虚线是指数。','Each line uses its previous close. Dashed index. Subtract minute returns before rounding.');
   }catch{
     if(id!==request)return;
     result.textContent=t('对比不可用，需同日、已核且时段一致的分钟数据。','Benchmark unavailable. Check date, timing and verified bars.');
     result.title='';
   }finally{if(id===request){pending=false;sync();draw();}}
 }
 menu.onchange=()=>void load();
 get('clear-benchmark').onclick=()=>{menu.value='';void load();};
 ruler.onclick=()=>{measuring=!measuring;times=[];showRange();sync();draw();};
 get('clear-measure').onclick=()=>{times=[];measuring=false;showRange();sync();draw();};
 return {
  reset(a,tf,keep=false){
    request++;pending=false;compare=null;geometry=null;state=null;
    for(const option of menu.options)option.disabled=option.value===a.symbol;
    if(menu.value===a.symbol)menu.value='';
    if(!keep){times=[];measuring=false;}
    result.hidden=true;result.textContent='';get('measurement').hidden=true;
    get('benchmark-wrap').hidden=tf!=='1m';ruler.hidden=!['1m','1d'].includes(tf);
    menu.disabled=true;ruler.disabled=true;ruler.setAttribute('aria-pressed','false');
  },
  ready(s,tf,bars,reply,force){
    const end=Math.min(s.quoteTime||0,reply?.quote?.time||0,reply?.fetchedAt??Math.floor(Date.now()/1000));
    state={s,tf,bars,reply,end};
    if(!s.valid||times.some(time=>!bars.some(b=>b.time===time))){measuring=false;times=[];}
    ruler.disabled=!s.valid||tf==='1m'&&!end;
    menu.disabled=!s.valid;
    showRange();void load(force);
  },
  draw(r,bar){
    geometry=r;
    if(compare)result.textContent=relativeText(bar,state.s.previous,compare,t);
  },
  options:()=>({compare,times:times.slice()}),
  readyToSave:()=>!pending&&times.length!==1,
  pending:()=>pending||times.length===1,
  loading:()=>pending,
  select(x){
    if(!state||!geometry)return;
    const {l,unit,count}=geometry;
    const n=Math.floor((x-l)/unit);
    if(n<0||n>=count)return;
    const bar=state.tf==='1m'?state.bars.find(b=>slot(b.time)===n):state.bars[state.bars.length-count+n];
    if(!bar)return note(t('该分钟缺柱。','Minute missing.'));
    if(measuring)pick(bar);
    if(state.tf==='1m')pin({index:n,field:'close'});
    else if(measuring)pin({index:n,field:'close',time:bar.time});
  },
  enter(bar){if(measuring){pick(bar);return true;}return false;},
  cancel(){if(!measuring)return false;get('clear-measure').click();return true;},
  stop(){request++;pending=false;state=null;compare=null;times=[];measuring=false;menu.value='';}
 };
}
