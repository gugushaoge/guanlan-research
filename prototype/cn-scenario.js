import {cnTime,dayOf,phase,priorSession,precision,price,percent,shareFor} from './cn-market.js';
import {action,node,grid,field,line,labelInput,hint,subtitle} from './cn-research-view.js';

// Integer millionths of CNY. The stored cost already includes historical charges.
// This module does not import account, alert, network or order services.
const scale=1000000n;
const units=x=>Number(x)/Number(scale);
function parse(raw,digits,limit,optional=false,zero=false){
 const s=String(raw??'').trim();
 if(optional&&!s)return null;
 if(!/^\d{1,12}(?:\.\d{1,6})?$/.test(s)||(s.split('.')[1]||'').length>digits)throw Error('INPUT');
 const [i,f='']=s.split('.');
 const amount=BigInt(i)*scale+BigInt(f.padEnd(6,'0'));
 if(amount>BigInt(limit)*scale||(!zero&&amount===0n))throw Error('INPUT');
 return amount;
}
const upward=(value,unit)=>(value+unit-1n)/unit;
const ratio=(change,base)=>100*Number(change)/Number(base);
export function estimatePosition(asset,input){
 const actual=shareFor(asset?.symbol);
 if(!actual||!asset?.share||actual.id!==asset.id||!!asset.etf!==!!actual.etf)throw Error('SYMBOL');
 const digits=precision(asset),tick=10n**BigInt(6-digits);
 const cost=parse(input.cost,6,1e7),quote=parse(input.quote,digits,1e7);
 const shares=parse(input.quantity,0,1e10,true);
 const sold=parse(input.sellFee,2,1e9,true,true)||0n;
 const extra=parse(input.extra,0,1e10,true),buy=parse(input.buy,digits,1e7,true);
 const fee=parse(input.buyFee,2,1e9,true,true)||0n;
 const separateFee=parse(input.lotFee,2,1e9,true,true)||0n;
 if((extra===null)!==(buy===null)||(!extra&&(fee||separateFee)))throw Error('LOT');
 if(!shares&&(sold||extra))throw Error('QUANTITY');
 const n=shares?shares/scale:1n,unitsAdded=extra?extra/scale:0n;
 const invested=n*cost,spend=unitsAdded*(buy||0n)+fee,total=n+unitsAdded;
 // Refuse unrepresentable cash results instead of hiding rounding errors at the cent scale.
 if([invested+spend+sold+separateFee,quote*total].some(x=>x>10000000000000n*scale))throw Error('LIMIT');
 function scenario(outlay,count,exit=sold){
  const even=upward(outlay+exit,count*tick)*tick;
  const pnl=quote*count-outlay-exit;
  return {basis:units(outlay)/Number(count),even:units(even),needed:ratio(even-quote,quote),
   pnl:units(pnl),pct:ratio(pnl,outlay),exposure:units(tick*count),quantity:Number(count),capital:units(outlay)};
 }
 const current=scenario(invested,n),after=extra?scenario(invested+spend,total):null;
 // This is an alternative sale of just the additional lot. It does not change the
 // original book cost and is never charged again against a combined exit.
 const short=extra?scenario(spend,unitsAdded,separateFee):null;
 function target(key,direction){
   const pct=input.mode==='percent';
   const raw=parse(input[key],pct?4:digits,pct?10000:1e7,true);
   if(raw===null)return null;
   const base=100n*scale;
   if(pct&&direction<0&&raw>=base)throw Error('LEVEL');
   const level=pct?(direction<0?quote*(base-raw)/(base*tick):upward(quote*(base+raw),base*tick))*tick:raw;
   if(level<=0n||level>10000000n*scale||level*total>10000000000000n*scale)throw Error('LEVEL');
   return {price:units(level),move:ratio(level-quote,quote),pnl:units(level*n-invested-sold),
    short:short?units(level*unitsAdded-spend-separateFee):null,
    after:after?units(level*total-invested-spend-sold):null,met:direction<0?quote<=level:quote>=level};
 }
 const lower=target('lower',-1),upper=target('upper',1);
 if(lower&&upper&&lower.price>=upper.price)throw Error('ORDER');
 return {perUnit:!shares,current,after,short,quote:units(quote),spend:units(spend),lower,upper,
  rawMove:ratio(quote-cost,cost),cost:units(cost),tick:units(tick),sold:units(sold),fee:units(fee)};
}

export function eligibleReference(s,asset,now){
 return !!s?.valid&&s.verified===true&&!s.delayed&&!s.closed&&s.asset?.symbol===asset.symbol&&s.asset?.id===asset.id&&
   Number.isSafeInteger(s.quoteTime)&&s.quoteTime<=now&&now-s.quoteTime<=180&&
   s.day===dayOf(now)&&s.day===dayOf(s.quoteTime)&&['morning','afternoon','closing'].includes(phase(now))&&
   phase(s.quoteTime)===phase(now)&&Number.isFinite(s.last?.close)&&s.last.close>0;
}
// P/L may also describe a dated prior close outside trading hours. It is
// deliberately ineligible as an automatic scenario input or as an alert.
export function markable(s,asset,now=Math.floor(Date.now()/1000)){
 if(!asset?.share)return null;
 if(eligibleReference(s,asset,now))return s;
 if(!s?.valid||!s.verified||s.delayed||!s.closed||s.asset?.id!==asset.id||s.asset?.symbol!==asset.symbol||
    !Number.isSafeInteger(s.quoteTime)||s.quoteTime>now||dayOf(s.quoteTime)!==s.day||
    phase(s.quoteTime)!=='closed'||!Number.isFinite(s.last?.close)||s.last.close<=0)return null;
 const kind=phase(now);
 if(kind==='closed'&&s.day===dayOf(now))return s;
 if(['before','holiday','auction','gap'].includes(kind)&&s.day===priorSession(dayOf(now)))return s;
 return null;
}
const fmt=(v,places=2)=>v.toLocaleString('en-US',{minimumFractionDigits:places,maximumFractionDigits:places});
const sign=(v,places)=>Math.abs(v)<.5*10**-places?fmt(0,places):(v>0?'+':'')+fmt(v,places);
export function scenarioPanel({t,asset,s,record,read,form,copy,daily}){
 const main=node('details','cn-scenario'),head=node('summary','',t('情景试算 · 回本与止盈止损','Scenarios · Break-even and exits'));
 main.id='cn-scenario';
 const number=precision(asset),px=v=>price(v,asset);
 const fields={},tip=number===3?'0.000':'0.00';
 const input=(key,title,placeholder,value='',numeric=false)=>{
  const row=labelInput({id:'sim-'+key,label:title,tip:placeholder,value,mode:numeric?'numeric':'decimal'});
  fields[key]=row.querySelector('input');return row;
 };
 const fromClose=daily?.symbol===asset.symbol&&Number.isFinite(daily.close)&&daily.close>0;
 const live=!fromClose&&eligibleReference(s,asset,Math.floor(Date.now()/1000));
 const ref=input('quote',t('试算参考价（元）','Scenario price (CNY)'),tip,fromClose?daily.close.toFixed(number):live?s.last.close.toFixed(number):'');
 const sell=input('sellFee',t('整仓卖出税费（元）','Total exit fees (CNY)'),'0.00');
 const origin=hint('');
 function source(clean){
   origin.textContent=clean?t('成本请含历史费用，税费留空按 0 计。取自主行情快照 ','Use historical cost including fees. Blank fees count as zero. Primary snapshot ')+cnTime(s.quoteTime).replace('T',' ')+t('，试算价不自动更新。',' · Price stays fixed.'):
     t('手动假设价，不随行情更新。成本按已含历史费用填写，税费留空按 0 计。','Manual price. Include prior charges in cost. Blank fees count as zero.');
 }
 source(live);
 if(fromClose){
  main.open=true;
  origin.textContent='SparkData · '+daily.day+' · '+t('历史收盘价，仅作试算。成本含历史费用，税费留空按 0 计。','Historical close for simulation. Include past fees in cost. Unspecified fees are zero.');
 }
 fields.quote.oninput=()=>source(false);
 const basic=node('div','cn-sim-basic'),added=node('div'),targets=node('div'),issue=hint('');
 const cap=node('details','cn-sensitive-lot');
 cap.append(node('summary','',t('加仓假设 · 对照原仓','Compare a hypothetical addition')),
  grid(input('buy',t('假设买价（元）','Entry (CNY)'),tip),input('extra',t('假设增加数量','Extra units'),t('股或份','Units'),'',true)),
  grid(input('buyFee',t('新增买入税费（元）','Entry fees (CNY)'),'0.00'),
    input('lotFee',t('单卖新增仓税费（元）','Lot exit fees (CNY)'),'0.00')),
  hint(t('原仓和合仓都用上方整仓卖出税费。单卖新增仓只扣右侧卖出税费。两种卖法分开算。','Current and combined exits use the total fee above. A separate lot sale uses its own fee instead.')));
 const upper=input('upper',t('上限（元）','Upper (CNY)'),tip,record.upper);
 const lower=input('lower',t('下限（元）','Lower (CNY)'),tip,record.lower);
 const modes=line(),prices=action(t('按价位','Price'),()=>switchMode(false),'','sim-price');
 const percentage=action(t('按涨跌幅','Move %'),()=>switchMode(true),'','sim-percent');
 const about=hint('');modes.append(prices,percentage);
 const draft={price:[fields.lower.value,fields.upper.value],percent:['','']};
 let mode='price',levels=null;
 const savePreview=action(t('保存原仓与笔记，预览提醒','Save position and note, preview alerts'),()=>{
   if(!levels||savePreview.hidden)return;
   const pending=levels;
   copy(pending,()=>pending===levels?pending:null);
 },'cn-strong','sim-confirm');
 savePreview.hidden=true;
 const apply=action(t('预览提醒 · 尚未生效','Preview alerts · Not active'),()=>{
   if(!levels)return;
   if(form.isDirty()){
     savePreview.hidden=false;
     requestAnimationFrame(()=>{if(savePreview.isConnected)savePreview.scrollIntoView({block:'nearest'});});
   }
   copy(levels);
 },'','sim-apply');
 const changeMode=pct=>{
   prices.setAttribute('aria-pressed',String(!pct));percentage.setAttribute('aria-pressed',String(pct));
   lower.firstChild.textContent=pct?t('从参考价下跌 %','Drop from price %'):t('下限（元）','Lower (CNY)');
   upper.firstChild.textContent=pct?t('从参考价上涨 %','Rise from price %'):t('上限（元）','Upper (CNY)');
   about.textContent=pct?t('两项均填正数。下限向下、上限向上取到最小报价单位。','Enter positive percentages. Levels round outward to the next tick.'):
    t('按你的价格填写，可只设一边。显示达到价位时的估算净盈亏。','Use your own levels. Either side is optional. Results include estimated costs.');
 };
 function switchMode(pct){
   draft[mode]=[fields.lower.value,fields.upper.value];mode=pct?'percent':'price';
   [fields.lower.value,fields.upper.value]=draft[mode];changeMode(pct);update();
 }
 changeMode(false);
 function panel(result){
   const {current:c,after:a,perUnit,quote,rawMove}=result;
   const digits=perUnit?6:2;
   const total=(amount)=>sign(amount,digits);
   const breakHint=(p)=>p.needed>0?t('还需涨 ','Needs ')+percent(p.needed):
    p.needed<0?t('可回落 ','Cushion ')+percent(Math.abs(p.needed)):t('已到回本线','At break-even');
   const metric=(label,p)=>field(label,px(p.even)+' · '+breakHint(p));
   const summary=grid(field(t('较持仓成本','Price vs cost'),percent(rawMove),rawMove),
    field(perUnit?t('每份盈亏（元）','P/L per unit'):t('净盈亏（元）','Net P/L (CNY)'),total(c.pnl),c.pnl),
    metric(t('原仓回本价','Break-even'),c),field(t('扣费后回报','Net return'),percent(c.pct),c.pct));
   basic.append(summary);
   if(perUnit)basic.append(hint(t('未填数量，仅按一股或一份试算。','No quantity. Per-share or per-unit amounts only.')));
   if(a){
     const lot=result.short;
     added.append(subtitle(t('短线 · 只看新增仓','Short term · Extra lot only')),
       grid(metric(t('新增仓回本价','Lot break-even'),lot),
         field(t('单卖净盈亏（元）','Lot P/L (CNY)'),total(lot.pnl),lot.pnl)),
       hint(t('单卖新增仓不改变原仓成本。仅比较情景，未判断当日能否卖出。','A separate exit keeps the original cost. Same-day eligibility is not assumed.')));
     added.append(subtitle(t('长期 · 原仓与新增仓合计','Long term · Combined position')),grid(
      field(t('新增投入（元）','Extra cash'),fmt(result.spend)),
      field(t('新均价（元）','Average cost'),fmt(a.basis,6)),metric(t('合仓回本价','Combined break-even'),a),
      field(t('同一参考价净盈亏（元）','Net P/L at same price'),total(a.pnl),a.pnl)),
      hint(t('总投入 ','Capital ')+fmt(c.capital)+' → '+fmt(a.capital)+t(' 元。每跌 ',' CNY. A drop of ')+px(result.tick)+
      t(' 元，损失增加额从 ',' CNY adds ')+fmt(c.exposure,number)+t(' 变成 ',' vs ')+fmt(a.exposure,number)+t(' 元。均价下降也可能扩大亏损。',' CNY in losses. A lower average can increase risk.')));
   }
   const pairs=[['lower',t('下限','Lower')],['upper',t('上限','Upper')]];
   const marks=[{label:t('参考','Price'),value:quote},{label:t('回本','Break-even'),value:c.even}];
   if(a)marks.push({label:t('合仓回本','Combined'),value:a.even},{label:t('新增回本','Extra lot'),value:result.short.even});
   levels={};
   for(const [key,title] of pairs){
    const point=result[key];if(!point)continue;
    levels[key]=point.price.toFixed(number);marks.push({label:title,value:point.price});
    const row=node('div','cn-sim-target'),status=node('strong','',title+'  '+px(point.price)+'  ·  '+percent(point.move));
    if(point.move>0&&point.pnl<0)status.append(node('small','',t(' · 原仓仍亏损',' · Current lot still at a loss')));
    if(point.move<0&&point.pnl>0)status.append(node('small','',t(' · 原仓仍盈利',' · Current lot still profitable')));
    row.append(status,hint((point.met?t('按假设价已触及。','Reached in scenario. '):'')+t('原仓 ','Current ')+total(point.pnl)+
      (a?t(' 元 · 合仓 ',' · Combined ')+total(point.after):'')+t(' 元',' CNY')));
    if(a)row.append(hint(t('另一种情景 · 单卖新增仓 ','Alternative · Lot only ')+total(point.short)+t(' 元',' CNY')));
    targets.append(row);
   }
   if(!Object.keys(levels).length)levels=null;
   const ruler=node('div','cn-sim-scale'),max=Math.max(...marks.map(x=>x.value)),min=Math.min(...marks.map(x=>x.value));
   for(const item of marks.sort((l,r)=>l.value-r.value)){
    const row=node('div'),track=node('span'),dot=node('i'),v=node('strong','',px(item.value));
    const fraction=min===max ? .5:(item.value-min)/(max-min);
    dot.style.left='calc('+(fraction*100)+'% + '+(5-10*fraction)+'px)';
    track.append(dot);row.append(node('small','',item.label),track,v);ruler.append(row);
   }
   targets.prepend(ruler);
 }
 function update(){
  if(!main.open)return;
  levels=null;savePreview.hidden=true;basic.replaceChildren();added.replaceChildren();targets.replaceChildren();issue.textContent='';
  try{
   if(!read('cost')||!fields.quote.value.trim())throw Error('MISSING');
   const entries=Object.fromEntries(Object.entries(fields).map(([k,x])=>[k,x.value.trim()]));
   const result=estimatePosition(asset,{...entries,cost:read('cost'),quantity:read('quantity'),mode});
   panel(result);
  }catch(e){
    issue.textContent=({MISSING:t('先填上方成本和试算参考价。','Enter a cost above and a scenario price.'),
     QUANTITY:t('计费或假设加仓需要原仓数量。','Enter original quantity for fees or extra units.'),
     ORDER:t('下限须低于上限。','Lower must be below upper.'),
     LEVEL:t('请核对百分比和价格范围。','Check the percentage and price range.'),
     LIMIT:t('金额过大，请缩小范围。','Amount out of range.'),
     LOT:t('试算新增仓费用时，买价与增加数量须一起填写。','To model an addition, enter the lot price and units together.')}
     )[e.message]||t('请核对输入。单价最多 '+number+' 位小数，费用最多两位，数量须为正整数。','Check price precision, fees (2 decimals) and whole quantities.');
  }
  issue.hidden=!issue.textContent;apply.hidden=!levels;
 }
 issue.setAttribute('role','status');issue.classList.add('cn-sim-warning');
 const disclaimer=hint(t('仅本机试算，离开持仓页即清空假设。提醒需在下一页保存，无法下单。','Local only. Leaving Holdings clears assumptions. Save alerts separately. No orders.'));
 main.append(head,grid(ref,sell),origin,basic,cap,added,subtitle(t('自定参考线 · 相对试算价','Your levels · From scenario price')),modes,grid(lower,upper),about,issue,targets,apply,savePreview,disclaimer);
 main.addEventListener('toggle',update);main.addEventListener('input',update);form.addEventListener('input',update);
 return main;
}
