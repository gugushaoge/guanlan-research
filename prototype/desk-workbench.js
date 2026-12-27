import {html,t,label,button,tools,toolButton,glyph,displayName} from './desk-ui.js';
import {paperBook} from './desk-paper.js';
import {sampleWindow} from './desk-study.js';
import {studiesView,strategyView} from './desk-research.js';
import {ordersView,portfolioView} from './desk-orders.js';
import {screenerView} from './desk-screen.js';
import {mainlandAsset} from './cn-market.js';

export function mountWorkbench(ctx){
  const $=s=>document.querySelector(s);
  const {state,chinaDesk}=ctx,book=paperBook();
  const session={results:new Map(),archive:new Map()};
  const cn=$('#cn-desk'),main=$('.main-workspace'),rail=$('.wl-rail-right'),footer=$('.chart-footer');
  const drawer=document.createElement('aside'),modal=document.createElement('dialog');
  modal.id='gq-modal';modal.setAttribute('translate','no');
  drawer.id='gq-desk';drawer.hidden=true;drawer.setAttribute('translate','no');
  drawer.setAttribute('aria-label',t('研究工具','Research tools'));
  main.append(drawer);document.body.append(modal);
  const controller=new AbortController(),signal=controller.signal;
  const on=(el,event,fn,capture=false)=>el.addEventListener(event,fn,{capture,signal});
  const make=(host,name,markup)=>{
    const box=document.createElement('div');box.className=name;
    box.setAttribute('translate','no');box.innerHTML=markup;host.append(box);return box;
  };
  const dock=make(footer,'gq-dock','');
  const right=make(rail,'gq-rail','');
  const left=button('data-gq-draw','drawing',label('drawing'))+toolButton('indicators')+toolButton('screener');
  make($('.navigation nav'),'gq-shortcuts',left);
  make($('.wl-rail-left'),'gq-shortcuts',left);
  const domestic=make($('#cn-research-tools'),'gq-cn-tools',
    toolButton('screener',true)+toolButton('strategy',true)+
    button('id="gq-cn-copy"','copy',t('在新页面打开此图','Open this chart on a new page'),t('新页面','New page'))+
    button('id="gq-cn-all"','pages',t('页面与工具','Pages and tools'),t('更多','More')));
  const title=t('选择常用工具','Choose shortcuts');
  let current='',lastContext=null,dispose=null,menuOpen=false,detached=null,domesticMode=false;
  let strategy=null;
  const sourceText=(c,source=c.snapshot?.source?.id||c.source)=>
    (c.replay?t('回放','Replay')+' · ':'')+c.tf+' · '+(source==='sparkdata'?'SparkData':source||'');
  const small=()=>document.body.classList.contains('tv-mobile')||innerWidth<=800;
  const selectedPage=()=>state.workspace==='global'?state.customWorkspaces?.find(w=>w.id===state.customWorkspace):null;
  const context=()=>{
    if(detached)return detached;
    if(domesticMode){
      const c=chinaDesk.active();
      return {...c,domestic:true,config:state.domesticRules??={}};
    }
    const c=ctx.active(),range=c.config?.deskWindow;
    const window=range?.assetId===c.asset?.id&&range?.tf===c.tf?range:null;
    return {...c,window,local:!!selectedPage()?.localStudies};
  };
  function pins(){
    const p=Array.isArray(state.deskPins)?state.deskPins.filter(id=>tools.includes(id)):tools.slice(1);
    dock.innerHTML=p.map(id=>toolButton(id,true)).join('')+button('id="gq-custom"','gear',title);
    right.innerHTML=p.filter(id=>!['indicators','screener'].includes(id)).map(id=>toolButton(id)).join('')+
      button('data-gq-options','gear',title);
  }
  function update(){
    document.querySelectorAll('[data-desk-tool]').forEach(b=>{
      b.setAttribute('aria-pressed',String(!drawer.hidden&&current===b.dataset.deskTool));
    });
    const drawing=ctx.workspaceLayout.panelOpen('drawingToolbar');
    for(const b of document.querySelectorAll('[data-gq-draw]'))b.setAttribute('aria-pressed',String(drawing));
  }
  function locate(){
    if(domesticMode||small()){
      main.classList.remove('gq-open','gq-low');
      if(drawer.parentNode!==modal)modal.append(drawer);
      if(!modal.open)modal.showModal();
    }else{
      if(modal.open)modal.close();
      const low=state.deskSide==='bottom';
      const host=low?$('.chart-column'):main;
      if(drawer.parentNode!==host)host.append(drawer);
      main.classList.toggle('gq-open',!low);main.classList.toggle('gq-low',low);
    }
    ctx.onResize();
  }
  function close(forget=true){
    dispose?.();dispose=null;
    if(forget&&selectedPage()&&!domesticMode&&selectedPage().tool){
      delete selectedPage().tool;ctx.dirty();
    }
    if(drawer.hidden)return;
    current='';lastContext=detached=null;menuOpen=false;domesticMode=false;
    drawer.hidden=true;drawer.replaceChildren();main.classList.remove('gq-open','gq-low');
    if(modal.open)modal.close();main.append(drawer);update();ctx.onResize();
  }
  function toPage(asset,tf,source){
    close();if(cn.open)cn.close();
    ctx.openInstrumentPage(asset,tf,source);
  }
  function openDomestic(asset,section){
    close();chinaDesk.inspect(asset,section);
  }
  function shortcuts(body){
    const configured=Array.isArray(state.deskPins)?state.deskPins:tools.slice(1);
    body.innerHTML=`<h4>${title}</h4>
      <small>${t('勾选后显示在图表下方，无需展开侧栏。','Select tools to keep below the chart.')}</small>
      ${tools.map(id=>`<label class="gq-check"><input type="checkbox" value="${id}" ${configured.includes(id)?'checked':''}>${glyph(id)} ${label(id)}</label>`).join('')}
      <h4>${t('打开位置','Panel location')}</h4>
      <div class="gq-button-row"><button data-side="side" aria-pressed="${state.deskSide!=='bottom'}">${t('右侧','Right')}</button>
      <button data-side="bottom" aria-pressed="${state.deskSide==='bottom'}">${t('图表下方','Below chart')}</button></div>
      <small>${t('A 股与窄屏使用可关闭的工具面板。','A shares and narrow screens use a separate sheet.')}</small>
      ${domesticMode?`<button data-gq-clone-cn>${t('在独立页打开此品种','Open this symbol in a new page')}</button>`:''}
      <button id="gq-picker">${t('管理工作页面','Manage pages')}</button>`;
    body.onchange=()=>{
      state.deskPins=[...body.querySelectorAll(':checked')].map(b=>b.value);
      ctx.dirty();pins();update();
    };
    body.onclick=e=>{
      const b=e.target.closest('button');
      if(b?.dataset.side){
        state.deskSide=b.dataset.side;
        for(const btn of body.querySelectorAll('[data-side]'))btn.setAttribute('aria-pressed',btn===b);
        ctx.dirty();locate();
      }
      if(b?.hasAttribute('data-gq-clone-cn')){
        const c=chinaDesk.active();toPage(c.asset,c.tf,c.source);return;
      }
      if(b?.id==='gq-picker'){close();if(cn.open)cn.close();ctx.manage();}
    };
  }
  function domesticStudies(body,c){
    body.innerHTML=`<p>${t('在当前 A 股图表调整均线和成交量，或把此品种与周期带到独立页面，使用完整指标库。','Adjust averages and volume here or open this instrument and interval in a new page for the full catalog.')}</p>
      <button data-gq-cn="view">${t('均线与显示','Averages and display')}</button>
      <button data-gq-cn="vol">${t('切换成交量','Toggle volume')}</button>
      <button id="gq-new-study" class="gq-primary">${t('新页打开指标库','Full catalog on new page')}</button>
      <button data-gq-cn="open-factor">${t('新闻与事件因子','News and event factors')}</button>`;
    body.onclick=e=>{
      const id=e.target.closest('button')?.dataset.gqCn;
      if(id){close();$('#cn-'+id)?.click();}
      if(e.target.id==='gq-new-study'){toPage(c.asset,c.tf,c.source);open('indicators');}
    };
  }
  function render(draft){
    dispose?.();dispose=null;
    const c=lastContext=context(),source=c.snapshot?.source?.id||c.source;
    const asset=c.asset,caption=asset?.alias?.toUpperCase()||asset?.symbol||'';
    const company=displayName(asset);
    const market=mainlandAsset(asset);
    drawer.dataset.cnMarket=String(market);
    drawer.dataset.tool=current;
    drawer.innerHTML=`<header class="gq-head"><b>${menuOpen?title:label(current)}</b>
      ${button('data-gq-options','gear',title)}${button('data-gq-close','close',t('收起工具','Close tools'))}</header>
      <nav class="gq-tabs" aria-label="${t('研究工具','Research tools')}">${tools.map(id=>toolButton(id,true)).join('')}</nav>
      ${!menuOpen&&current!=='portfolio'&&current!=='screener'?`<div class="gq-context">
        <div><b>${html(caption)}</b> <span>${html(company)}</span></div>
        <small>${html(sourceText(c))}</small>
        ${detached?`<div class="gq-detached">
          <small>${c.historical?t('历史回看 · 独立于主图','History · Separate from chart')+' · '+html(c.through):t('筛选快照 · 独立于主图','Screener snapshot · Separate from chart')}</small>
          <button data-desk-tool="screener">‹ ${t('返回筛选','Back to screen')}</button>
          <button id="gq-link-result">${source==='sparkdata'?t('查看盘后日线','View archive'):t('在新页联动','Link on new page')}</button>
        </div>`:''}
      </div>`:''}<div class="gq-body"></div>`;
    const body=drawer.querySelector('.gq-body');
    const link=drawer.querySelector('#gq-link-result');
    if(link)link.onclick=()=>{
      if(source==='sparkdata')return openDomestic(asset,'daily');
      const saved=c.config.deskStrategy;
      let range;
      try{range=sampleWindow(c);}catch{ctx.toast(t('筛选样本已失效，请重新读取。','Reload this sample before linking.'));return;}
      toPage(asset,c.tf,source);
      const next=ctx.active();
      if(next.asset?.id!==asset.id||next.tf!==c.tf)return;
      next.config.deskWindow=range;
      if(saved)next.config.deskStrategy={...saved};
      ctx.dirty();
      open('strategy');
    };
    const actions={...ctx,toPage,openDomestic,readCurrent:context,
      toOrders:order=>open('orders',order),
      screenCurrent:asset=>{
        const scope=domesticMode?'china':'world';
        session.filters??={};
        session.filters[scope]={market:'cn',query:asset.code||asset.symbol};
        open('screener');
      },
      toStudy:item=>{
        detached={...item,config:state.screenRule??={},local:true};
        open('strategy',null,true);
      },
      revealChart:()=>{if(modal.open)close();}
    };
    if(menuOpen)shortcuts(body);
    else if(current==='indicators'){
      if(domesticMode)domesticStudies(body,c);
      else void studiesView(body,c,actions).catch(()=>{if(body.isConnected)body.textContent=t('指标暂不可用','Studies unavailable');});
    }else if(current==='strategy'){
      strategy=strategyView(body,c,actions);
      dispose=()=>{strategy.dispose();strategy=null;};
      if(market){
        const links=make(body,'gq-button-row',
          `<button data-gq-research="factor">${t('新闻与事件因子','Event factors')}</button>
          <button data-gq-research="alerts">${t('本机价位提醒','Local alerts')}</button>`);
        links.onclick=e=>{
          const section=e.target.closest('button')?.dataset.gqResearch;
          if(section)openDomestic(asset,section);
        };
      }
    }
    else if(current==='screener')dispose=screenerView(body,c,actions,session);
    else if(current==='orders')ordersView(body,c,actions,book,draft??{});
    else if(current==='portfolio')portfolioView(body,c,actions,book);
    update();
  }
  function open(id,draft=undefined,keepContext=false){
    if(!tools.includes(id)&&id!=='options')return;
    if(!keepContext&&!(detached&&['orders','strategy'].includes(id)))detached=null;
    domesticMode=cn.open;menuOpen=id==='options';current=id;
    if(!domesticMode&&!menuOpen&&selectedPage()){
      selectedPage().tool=id;ctx.dirty();
    }
    drawer.hidden=false;render(draft);locate();
  }
  function refresh(){
    if(drawer.hidden||menuOpen||domesticMode||detached||current==='portfolio'||current==='screener')return;
    const c=context();
    if(lastContext?.asset?.id!==c.asset?.id||lastContext?.tf!==c.tf||lastContext?.chart!==c.chart||
       lastContext?.source!==c.source||lastContext?.replay!==c.replay)render();
  }
  function quoteChanged(){
    if(drawer.hidden||menuOpen||detached||domesticMode||!strategy)return;
    const next=context();
    if(strategy.receive(next)){
      lastContext=next;
      const meta=drawer.querySelector('.gq-context > small');
      if(meta)meta.textContent=sourceText(next);
    }
  }
  on(document,'click',e=>{
    const b=e.target.closest?.('button');if(!b)return;
    if(b.matches('[data-desk-tool],#gq-custom,[data-gq-options],#gq-cn-all')){
      if(menuOpen&&b.matches('[data-gq-options]')&&drawer.contains(b)){
        const previous=selectedPage()?.tool;
        if(previous&&tools.includes(previous)&&!domesticMode)open(previous);
        else close(false);
        return;
      }
      e.preventDefault();
      const id=b.dataset.deskTool||'options';
      if(current===id&&!drawer.hidden&&!drawer.contains(b))close();
      else if(current!==id||drawer.hidden)open(id);
    }else if(b.matches('[data-gq-close]'))close();
    else if(b.matches('[data-gq-draw]')){ctx.draw();update();}
    else if(b.id==='gq-cn-copy'){const c=chinaDesk.active();toPage(c.asset,c.tf,c.source);}
    else if(!drawer.hidden&&b.matches('[data-wl-rail="ai"],[data-wl-rail="watchlist"],#studio-research,#toggle-right')){
      const panel=b.dataset.wlRail||'ai',wasOpen=ctx.workspaceLayout.panelOpen(panel);
      close();
      if(wasOpen&&b.dataset.wlRail){e.stopPropagation();e.preventDefault();}
    }
    if(b.matches('[data-wl-rail="drawingToolbar"],#studio-draw,#compact-mode'))queueMicrotask(update);
  },true);
  on(cn,'close',()=>{if(domesticMode)close(false);});
  on(modal,'cancel',e=>{e.preventDefault();close();});
  on(modal,'click',e=>{if(e.target===modal)close();});
  on(window,'resize',()=>{if(!drawer.hidden)locate();});
  on(document,'keydown',e=>{
    if(drawer.hidden||e.key!=='Escape'||document.querySelector('dialog[open]:not(#gq-modal):not(#cn-desk)'))return;
    if(e.target.matches?.('input[type=search]')&&e.target.value)return;
    e.preventDefault();e.stopPropagation();close();
  },true);
  pins();update();
  if(location.protocol==='guanlan:'&&location.host==='app')void chinaDesk.checkArchive();
  if(selectedPage()?.tool&&!small()&&['indicators','strategy','screener'].includes(selectedPage().tool))open(selectedPage().tool);
  return {open,refresh,quoteChanged,leavePage:()=>close(false),
    destroy(){controller.abort();close(false);drawer.remove();modal.remove();right.remove();dock.remove();domestic.remove();book.destroy();session.results.clear();session.archive.clear();}};
}
