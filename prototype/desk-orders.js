import {t,html,dateTime} from './desk-ui.js';
import {decimal,ticketCode,instrument} from './desk-paper.js';
import {shareFor,mainlandAsset} from './cn-market.js';

const field=(name,caption,value='',example='',mode='decimal')=>`<label>${caption}<input name="${name}" inputmode="${mode}" autocomplete="off" maxlength="24" value="${html(value)}" placeholder="${html(example)}" required></label>`;
const amount=v=>v===null?'—':decimal(v,2);
const gain=v=>`<b class="${v>0n?'positive':v<0n?'negative':''}">${v>0n?'+':''}${amount(v)}</b>`;
const when=stamp=>dateTime(stamp/1000);
const paper=()=>`<div class="gq-notice">${t('本机模拟 · 不连接券商，不会真实下单','Paper only · No broker or live orders')}</div>`;
const errorText=e=>({
  AVAILABLE:t('可卖数量不足，待成交的卖单也会占用数量。','Not enough units after pending sells.'),
  SYMBOL:t('请填写沪深股票或 ETF 代码，或使用下方列出的市场格式。','Use a supported mainland share, ETF or listed symbol format.'),
  NUMBER:t('请用有效正数，最多 9 位整数和 6 位小数。','Use a positive number with up to 9 whole and 6 decimal digits.'),
  PRECISION:t('股票与 ETF 数量需要填整数。','Use whole units for stocks and ETFs.'),
  LIMIT:t('买入成交价不能高于限价，卖出成交价不能低于限价。','A buy must fill at or below its limit. A sell must fill at or above it.'),
  FEE:t('费用不能超过模拟成交金额。','Fees cannot exceed the fill amount.'),
  SAVE:t('保存未确认，请重新解锁后检查记录，切勿重复提交。','Save uncertain. Check after unlocking again. Do not resubmit.'),
  BUSY:t('正在保存，请稍候。','Saving. Please wait.'),
})[e?.message]||t('模拟簿不可用，已停止写入。','Paper ledger unavailable. Changes are blocked.');
const failed=(body,e)=>{body.innerHTML=paper()+`<p role="alert">${errorText(e)}</p>`;};
function submit(body,book,done){
  let pending=false;
  body.onsubmit=async event=>{
    event.preventDefault();if(pending)return;
    const form=event.target,values=Object.fromEntries(new FormData(form)),d=form.dataset;
    const output=form.querySelector('[role=status]');
    try{
      pending=true;form.setAttribute('aria-busy','true');
      await book.record({...values,kind:d.action,id:d.order,code:d.code||values.code});
      if(body.isConnected)done(d.action);
    }catch(e){if(output)output.textContent=errorText(e);}
    finally{form.removeAttribute('aria-busy');pending=false;}
  };
}
export function ordersView(body,c,ctx,book,draft={}){
  let state;
  try{state=book.read();}catch(e){failed(body,e);return;}
  const chosen=draft?.code||ticketCode(c.asset);
  const initialSide=draft?.side||'buy';
  let filter='pending';
  const pending=state.orders.filter(o=>o.status==='pending').length;
  body.innerHTML=paper()+`<form id="gq-place" data-action="place">
    <div class="gq-inline">
      ${field('code',t('模拟代码','Paper symbol'),chosen,'SH518880','text')}
      <label>${t('方向','Side')}<select name="side">
      <option value="buy" ${initialSide==='buy'?'selected':''}>${t('模拟买入','Buy')}</option>
      <option value="sell" ${initialSide==='sell'?'selected':''}>${t('模拟卖出','Sell')}</option></select></label></div>
    <div class="gq-fields">${field('limit',t('限价','Limit'))}${field('qty',t('数量','Units'),'','','decimal')}</div>
    <small id="gq-target" hidden></small><div id="gq-available"></div>
    <button class="gq-primary">${t('记录模拟限价单','Record paper limit order')}</button><small role="status"></small>
    <small>${t('手动确认成交，无自动撮合。只记数量与费用，不校验账户资金和各市场交易规则。','Confirm each fill manually. No automatic matching, cash or exchange-rule checks.')}</small>
    <details><summary>${t('支持的代码格式','Symbol formats')}</summary>
      <p>SH518880 · SZ000001 · HK:00700 · NASDAQ:AAPL · NYSE:IBM · BTCUSDT · ETHUSDT</p>
      <small>${t('代码仅检查格式。指数、期货与带杠杆合约不作为模拟标的。','Format checks only. No indices, futures or leveraged contracts.')}</small></details>
  </form>
  <nav class="gq-button-row"><button data-orders="pending">${t('当前订单','Open')} · ${pending}</button>
    <button data-orders="history">${t('订单历史','History')}</button><button data-orders="filled">${t('成交','Fills')}</button></nav>
  <div id="gq-orders"></div>
  <button data-desk-tool="portfolio">${t('查看投资组合','View portfolio')} →</button>`;
  const list=body.querySelector('#gq-orders'),code=body.querySelector('[name=code]');
  function available(){
    const raw=code.value.trim().toUpperCase();
    const target=body.querySelector('#gq-target');
    let selected;
    try{selected=instrument(raw).code;}catch{selected=null;}
    const different=selected&&selected!==ticketCode(c.asset);
    target.hidden=!different;
    target.textContent=different?t('此模拟单使用 ','Paper symbol ')+selected+t('，与上方图表分开。',' · separate from chart.'):'';
    const p=state.positions.find(p=>p.code===selected);
    body.querySelector('#gq-available').textContent=p?t('持有 ','Held ')+decimal(p.quantity)+t(' · 可卖 ',' · Available ')+decimal(p.quantity-p.reserved):
      !chosen&&!raw?t('当前图表未匹配可模拟的现货代码，请手动填写。','Enter a supported cash instrument for this exercise.'):'';
  }
  code.oninput=available;available();
  function render(){
    for(const b of body.querySelectorAll('[data-orders]'))b.setAttribute('aria-pressed',b.dataset.orders===filter);
    const rows=state.orders.filter(o=>filter==='history'?o.status!=='pending':o.status===filter);
    const status={pending:t('待确认','Open'),filled:t('已成交','Filled'),cancelled:t('已撤销','Cancelled')};
    list.innerHTML=rows.map(o=>`<article data-status="${o.status}" data-cn-market="${o.currency==='CNY'}">
      <header><b>${html(o.code)} · ${o.side==='buy'?t('买','Buy'):t('卖','Sell')}</b><small>${status[o.status]}</small></header>
      <small>${when(o.updated||o.time)} UTC+8</small>
      <p>${decimal(o.qty)} × ${amount(o.limit)} ${o.currency} · ${t('限价','Limit')}</p>
      ${o.status==='pending'?`<div class="gq-inline"><button data-open-fill>${t('填写成交','Record fill')}</button>
        <form data-action="cancel" data-order="${o.id}"><button>${t('撤销模拟单','Cancel')}</button><small role="status"></small></form></div>
        <form hidden data-order="${o.id}" data-action="fill">
          <div class="gq-fields">${field('price',t('模拟成交价','Fill price'))}${field('fee',t('总费用','Fees'),'0')}</div>
          <button class="gq-primary">${t('确认模拟成交','Confirm paper fill')}</button><small role="status"></small></form>`:
        o.status==='filled'?`<p>${t('成交价','Fill')} ${amount(o.price)} · ${t('费用','Fees')} ${amount(o.fee)}</p>
          ${o.profit!==undefined?t('已实现 ','Realized ')+gain(o.profit):''}`:''}
    </article>`).join('')||`<p>${t('暂无记录。','No entries.')}</p>`;
  }
  body.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.orders){filter=b.dataset.orders;render();}
    if(b.hasAttribute('data-open-fill')){
      const form=b.closest('article').querySelector('[data-action=fill]');
      form.hidden=!form.hidden;if(!form.hidden)form.querySelector('input').focus();
    }
  };
  submit(body,book,kind=>{
    ordersView(body,c,ctx,book,{code:code.value,side:body.querySelector('[name=side]').value});
    if(kind!=='place')body.querySelector('[data-orders=history]').click();
    body.querySelector('#gq-orders').scrollIntoView({block:'nearest'});
  });
  render();
}

function allocation(p,totals){
  const total=totals.find(t=>t.currency===p.currency)?.cost;
  if(!total)return '';
  const share=Number((1000n*p.cost+total/2n)/total)/10;
  return `<div class="gq-weight"><small>${p.currency} · ${t('按剩余成本占比','Cost weight')} ${share}%</small>
    <progress value="${share}" max="100" aria-label="${p.code} ${t('成本占比','Cost share')}"></progress></div>`;
}
export function portfolioView(body,c,ctx,book){
  let state;
  try{state=book.read();}catch(e){failed(body,e);return;}
  body.innerHTML=paper()+`<div class="gq-inline"><h4>${t('模拟持仓','Paper positions')}</h4>
    <button data-desk-tool="orders">${t('模拟订单','Paper orders')} →</button></div>
    ${state.totals.map(row=>`<article class="gq-summary" data-cn-market="${row.currency==='CNY'}"><header><b>${row.currency} · ${row.count} ${t('项','open')}</b><small>${t('剩余成本','Cost basis')}</small></header>
      <strong>${amount(row.cost)}</strong>
      <div class="gq-pair"><div><small>${t('已实现','Realized')}</small>${gain(row.realized)}</div><div><small>${t('按手填价浮动','Manual P/L')}</small>${gain(row.floating)}</div></div></article>`).join('')||
      `<p>${t('还没有模拟成交。记录限价单并手动确认成交后，这里会显示成本和数量。','Record a limit order and confirm a paper fill to see cost and quantity.')}</p>`}
    ${state.positions.filter(p=>p.quantity).map(p=>`<article data-position="${p.code}" data-cn-market="${p.currency==='CNY'}">
      <header><b>${p.code}</b><small>${decimal(p.quantity)} · ${p.currency}</small></header>
      <div class="gq-pair"><div><small>${t('含费均价','Average incl. fees')}</small><b>${amount(p.average)}</b></div>
      <div><small>${t('模拟浮动','Paper P/L')}</small>${gain(p.floating)}</div></div>
      ${allocation(p,state.totals)}
      <form data-action="mark" data-code="${p.code}">
        <div class="gq-inline"><label>${t('手填参考价','Manual reference')}
          <input name="price" inputmode="decimal" autocomplete="off" maxlength="20" placeholder="${t('留空清除','Blank clears')}" value="${p.mark===null?'':decimal(p.mark)}"></label>
          <button>${t('试算','Calculate')}</button></div>
        <small role="status">${p.mark===null?'':when(p.markTime)+' UTC+8'}</small></form>
      <div class="gq-inline"><small>${t('已实现','Realized')} ${amount(p.realized)}</small>
        <button data-paper-sell="${p.code}">${t('模拟卖出','Paper sell')}</button></div></article>`).join('')}
    <small>${t('按币种分列。参考价来自手填，缺价不汇总浮动盈亏。','Currencies remain separate. Missing manual prices suspend the P/L total.')}</small>
    <details id="gq-private"><summary>${t('查看本机 A 股持仓（独立）','Show separate local A-share holdings')}</summary>
    <div></div></details>`;
  const details=body.querySelector('#gq-private'),privateRows=details.querySelector('div');
  let held=[];
  details.ontoggle=()=>{
    privateRows.replaceChildren();held=[];
    if(!details.open||!details.isConnected)return;
    held=ctx.chinaDesk.holdings();
    if(!held){privateRows.textContent=t('本机持仓未解锁','Holdings unavailable');return;}
    privateRows.innerHTML=`<small>${t('只读个人录入，不计入模拟组合。','Read only. Excluded from paper totals.')}</small>`+
      held.map(({symbol,cost,quantity},i)=>`<button class="gq-event" data-local-holding="${i}"><b>${html(shareFor(symbol)?.alias?.toUpperCase())}</b>
        <span>${t('成本','Cost')} ${html(cost)}</span><span>× ${quantity??'—'}</span></button>`).join('')+
      `<button data-open-holdings>${t('管理持仓与提醒','Manage holdings and alerts')} →</button>`;
  };
  body.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.paperSell)ctx.toOrders({code:b.dataset.paperSell,side:'sell'});
    if(b.dataset.localHolding!==undefined&&held)ctx.openDomestic(shareFor(held[+b.dataset.localHolding].symbol),'position');
    if(b.hasAttribute('data-open-holdings'))ctx.openDomestic(mainlandAsset(c.asset)?c.asset:ctx.chinaDesk.active().asset,'position');
  };
  submit(body,book,()=>portfolioView(body,c,ctx,book));
}
