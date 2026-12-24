import {t,html,glyph,button,tools,label,toolButton} from './desk-ui.js';

// The chart engine owns one live grid. All inactive pages are plain snapshots.
// Compare has its own single chart, so its active=0 must never overwrite a grid.
export function stashPage(s,panels){
  if(s.workspace!=='global')return;
  const saved={global:structuredClone(s.global),layout:s.layout,active:s.active,sync:s.sync};
  if(panels)saved.panels=structuredClone(panels);
  const w=s.customWorkspaces?.find(w=>w.id===s.customWorkspace);
  if(w)Object.assign(w,saved);
  else s.builtinGlobal=saved;
}
export function activatePage(s,id,panels){
  const w=id?s.customWorkspaces?.find(w=>w.id===id):s.builtinGlobal;
  if(id&&!w)return false;
  if(s.workspace==='global'&&(s.customWorkspace||null)===(id||null))return true;
  stashPage(s,panels);
  s.customWorkspace=id||null;
  if(w){
    s.global=structuredClone(w.global);
    s.layout=w.layout;
    s.active=Number.isInteger(w.active)&&w.active>=0&&w.active<s.layout?w.active:0;
    if(typeof w.sync==='boolean')s.sync=w.sync;
    if(id){delete w.closed;if(!w.pinned&&s.pageGroup&&s.pageGroup!==w.group)s.pageGroup=w.group||'';}
  }
  s.workspace='global';
  return true;
}
export function visiblePages(s){
  return (s.customWorkspaces||[]).filter(w=>!w.closed&&(!s.pageGroup||w.group===s.pageGroup||w.pinned))
    .sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned));
}
export function pageIndicatorKey(s,index,shared){
  const local=s.workspace==='global'&&s.customWorkspace&&s.customWorkspaces?.find(w=>w.id===s.customWorkspace)?.localStudies;
  return local?`device-page/${s.customWorkspace}/${index}/${shared}`:shared;
}
export function movePage(s,id,to){
  const all=s.customWorkspaces||[],a=all.findIndex(w=>w.id===id),b=all.findIndex(w=>w.id===to);
  if(a<0||b<0||a===b||!!all[a].pinned!==!!all[b].pinned)return false;
  const [item]=all.splice(a,1);all.splice(b,0,item);
  return true;
}

export function mountPages({state,activate,create,openUtility,openChina,openTool,activeSymbol,dirty,toast,refreshControls}){
  const $=s=>document.querySelector(s);
  const tablist=$('.workspace-tabs'),custom=$('#custom-workspace-tabs'),add=$('#add-workspace-tab');
  const viewport=document.createElement('div');
  viewport.className='gp-scroll';
  const global=tablist.querySelector('[data-workspace="global"]'),compare=tablist.querySelector('[data-workspace="compare"]');
  viewport.append(global,compare,custom);tablist.prepend(viewport);
  tablist.insertAdjacentHTML('beforeend',button('id="gp-manage"','down',t('管理页面','Manage pages')));
  add.title=t('新建页面','New page');add.setAttribute('aria-label',add.title);
  add.setAttribute('aria-keyshortcuts','Alt+Shift+N');
  const mobile=document.createElement('nav');
  mobile.className='gp-mobile';mobile.setAttribute('aria-label',t('页面与工具','Pages and tools'));
  mobile.innerHTML=button('data-gp-browse','pages',t('页面','Pages'),t('页面','Pages'))+
    button('data-gp-new','plus',add.title)+tools.map(type=>toolButton(type)).join('');
  $('.terminal').prepend(mobile);
  const all=()=>state.customWorkspaces||[];
  const find=id=>all().find(w=>w.id===id);
  const groups=()=>[...new Set(all().map(w=>w.group).filter(Boolean))];
  const current=()=>state.workspace==='global'?state.customWorkspace:null;
  const dialog=$('#utility-dialog');
  function finish(){if(dialog.open)dialog.close();}
  function redraw(){dirty();refreshControls();}
  function group(value){
    state.pageGroup=value;
    if(current()&&!visiblePages(state).some(w=>w.id===current()))activate(visiblePages(state)[0]?.id||null);
    redraw();
  }
  function close(id){
    const w=find(id);if(!w||w.closed||w.pinned)return;
    const list=visiblePages(state),i=list.indexOf(w);
    w.closed=Date.now();
    if(current()===id)activate(list[i+1]?.id||list[i-1]?.id||null);
    redraw();
    toast(t('页面已收起，可从页面列表恢复','Page closed. Reopen it from the page list.'));
  }
  function restore(id){
    const w=find(id);if(!w)return;
    delete w.closed;finish();activate(id);redraw();
  }
  let last='';
  function revealSelected(){
    const active=current();
    const selected=active?custom.querySelector('[data-current=true]'):state.workspace==='compare'?compare:global;
    if(!selected||!viewport.clientWidth)return;
    const r=selected.getBoundingClientRect(),a=viewport.getBoundingClientRect();
    if(r.right>a.right)viewport.scrollLeft+=r.right-a.right+2;
    else if(r.left<a.left)viewport.scrollLeft+=r.left-a.left-2;
  }
  const resize=new ResizeObserver(revealSelected);
  resize.observe(viewport);
  function render(){
    const active=current(),pages=visiblePages(state);
    const signature=JSON.stringify([active,state.workspace,state.pageGroup,activeSymbol(),pages.map(w=>[w.id,w.name,w.pinned,w.group])]);
    if(last===signature)return;
    last=signature;
    const symbol=activeSymbol();
    const text=global.querySelector('.tab-sub');
    if(text)text.textContent=!active&&state.workspace==='global'?symbol:'';
    custom.innerHTML=pages.map(w=>{
      const id=html(w.id),name=html(w.name),on=active===w.id;
      const hint=html([w.group,w.name,on?symbol:null].filter(Boolean).join(' · '));
      return `<span class="gp-item" draggable="true" data-gp-id="${id}" data-current="${on}" translate="no">
        <button type="button" role="tab" aria-selected="${on}" class="workspace-tab ${on?'active':''}" data-custom-workspace="${id}" title="${hint}">${w.pinned?glyph('pin'):''}<span>${name}</span>${on&&symbol&&!w.name.includes(symbol)?`<small>${html(symbol)}</small>`:''}</button>
        ${w.pinned?'':button(`data-gp-close="${id}"`,'close',t('收起 ','Close ')+w.name)}</span>`;
    }).join('');
    revealSelected();
    mobile.querySelector('[data-gp-browse] span').textContent=find(active)?.name||symbol||t('页面','Pages');
  }
  const titles=()=>({blank:t('空白页','Blank'),copy:t('复制当前页','Duplicate'),one:t('单图聚焦','Single'),two:t('双图对照','Two charts'),four:t('四图联看','Four charts'),cn:t('A 股研究','A shares')});
  function manage(id=current(),createMode=false){
    const recent=all().filter(w=>w.closed).sort((a,b)=>b.closed-a.closed);
    const list=all().filter(w=>!w.closed).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned));
    const target=find(id);
    const options=groups().map(g=>`<option value="${html(g)}" ${state.pageGroup===g?'selected':''}>${html(g)}</option>`).join('');
    const item=(w,i)=>{
      const id=html(w.id),name=html(w.name),open=w.id===current();
      return `<div class="gp-row" data-active="${open}" translate="no">
        <button data-gp-go="${id}"><b>${name}</b><small>${html(w.group)||t('未分组','Ungrouped')} · ${w.layout} ${t('图','charts')}</small></button>
        ${button(`data-gp-edit="${id}"`,'gear',t('重命名与分组','Rename and group'))}
        ${button(`data-gp-pin="${id}" aria-pressed="${!!w.pinned}"`,'pin',w.pinned?t('取消固定','Unpin'):t('固定','Pin'))}
        ${[-1,1].map(d=>button(`data-gp-move="${id}" data-step="${d}" ${!list[i+d]||!!list[i+d].pinned!==!!w.pinned?'disabled':''}`,d<0?'left':'right',d<0?t('向前移','Move earlier'):t('向后移','Move later'))).join('')}
        ${button(`data-gp-close="${id}" ${w.pinned?'disabled':''}`,'close',t('收起页面','Close page'))}
      </div>`;
    };
    openUtility(createMode?t('新建页面','New page'):t('管理页面','Manage pages'),'',`<div class="gp-picker" translate="no">
      <form id="new-workspace-form" class="gp-form">
        <input id="new-workspace-name" aria-label="${t('页面名称','Page name')}" maxlength="24" placeholder="${t('页面名称，如「ETF 日线」','Name, e.g. ETF daily')}" required>
        <button class="primary-button">${t('新建空白页','Create blank')}</button>
      </form>
      <div class="gp-templates">${Object.entries({copy:'copy',one:'single',two:'dual',four:'grid',cn:'cn'}).map(([k,ic])=>button(`data-gp-template="${k}"`,ic,titles()[k],titles()[k])).join('')}</div>
      <small>${t('新页独立保存品种、周期、布局和指标。原有同步绘图仍按品种、周期和来源共享。','New pages keep their own symbols, intervals, layout and studies. Synced drawings still follow the symbol, interval and feed.')}</small>
      <div class="gp-templates gp-workflows">${tools.map(type=>button(`data-gp-workflow="${type}"`,type,label(type),label(type))).join('')}</div>
      <div class="gp-section"><b>${t('我的页面','My pages')}</b>
        ${options?`<select id="gp-group" aria-label="${t('显示分组','Show group')}"><option value="">${t('所有分组','All groups')}</option>${options}</select>`:''}
      </div>
      <div class="gp-builtins"><button data-new-template="global">${t('图表工作区','Charts')}</button><button data-new-template="compare">${t('跨资产比较','Compare')}</button></div>
      ${target&&!target.closed&&!createMode?`<form class="gp-form" id="gp-edit-form">
        <input name="name" aria-label="${t('编辑名称','Edit name')}" value="${html(target.name)}" maxlength="24" required>
        <input name="group" list="gp-groups" value="${html(target.group)}" aria-label="${t('页面分组','Group')}" placeholder="${t('分组名称','Group')}" maxlength="18">
        <datalist id="gp-groups">${options}</datalist><button class="primary-button">${t('保存','Save')}</button></form>`:''}
      ${list.map(item).join('')}
      ${recent.length?`<div class="gp-section"><b>${t('已收起','Closed')}</b></div>${recent.map(w=>`<div class="gp-row"><button data-gp-go="${html(w.id)}">${glyph('undo')} ${html(w.name)}</button><button data-delete-custom-workspace="${html(w.id)}">${t('删除','Delete')}</button></div>`).join('')}`:''}
    </div>`);
    const picker=$('.gp-picker');
    const name=picker.querySelector('#new-workspace-name');
    const action=(kind,tool)=>{
      if(kind==='cn'){finish();openChina();return;}
      let title=name.value.trim()||(tool?label(tool):kind==='copy'?(find(current())?.name||activeSymbol())+t(' 副本',' copy'):titles()[kind]);
      if(!title?.trim()){name.focus();return;}
      finish();create(title.slice(0,24),kind);if(tool)openTool(tool);
    };
    $('#new-workspace-form').onsubmit=e=>{e.preventDefault();action('blank');};
    if($('#gp-edit-form'))$('#gp-edit-form').onsubmit=e=>{
      e.preventDefault();const fields=new FormData(e.target),next=String(fields.get('name')).trim();
      if(!next)return;
      target.name=next;target.group=String(fields.get('group')).trim();
      if(state.pageGroup&&!target.pinned)state.pageGroup=target.group;
      redraw();manage(target.id);
    };
    if($('#gp-group'))$('#gp-group').onchange=e=>{group(e.target.value);finish();};
    picker.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      const d=b.dataset;
      if(d.gpGo)restore(d.gpGo);
      if(d.gpTemplate)action(d.gpTemplate);
      if(d.gpWorkflow)action('one',d.gpWorkflow);
      if(d.gpEdit){manage(d.gpEdit);$('#gp-edit-form [name=name]')?.select();}
      if(d.gpClose){close(d.gpClose);manage();}
      if(d.gpPin){
        const w=find(d.gpPin);w.pinned=!w.pinned;
        if(w.id===current()&&!w.pinned&&state.pageGroup)state.pageGroup=w.group||'';
        redraw();manage(w.id);
      }
      if(d.gpMove){
        const index=list.indexOf(find(d.gpMove));
        movePage(state,d.gpMove,list[index+Number(d.step)]?.id);redraw();manage(d.gpMove);
      }
    };
    if(createMode)name.focus();
  }
  $('#gp-manage').onclick=()=>manage();
  mobile.querySelector('[data-gp-new]').onclick=()=>manage(null,true);
  mobile.querySelector('[data-gp-browse]').onclick=()=>manage();
  let drag=null;
  custom.addEventListener('click',e=>{const b=e.target.closest('[data-gp-close]');if(b)close(b.dataset.gpClose);});
  custom.addEventListener('contextmenu',e=>{const w=e.target.closest('[data-gp-id]');if(w){e.preventDefault();manage(w.dataset.gpId);}});
  custom.addEventListener('dragstart',e=>{drag=e.target.closest('[data-gp-id]')?.dataset.gpId;e.dataTransfer.effectAllowed='move';});
  custom.addEventListener('dragover',e=>{if(drag)e.preventDefault();});
  custom.addEventListener('drop',e=>{
    if(!drag)return;e.preventDefault();
    if(movePage(state,drag,e.target.closest('[data-gp-id]')?.dataset.gpId))redraw();drag=null;
  });
  custom.addEventListener('dragend',()=>{drag=null;});
  viewport.addEventListener('wheel',e=>{
    if(!e.ctrlKey&&Math.abs(e.deltaY)>Math.abs(e.deltaX)&&viewport.scrollWidth>viewport.clientWidth){
      e.preventDefault();viewport.scrollLeft+=e.deltaY;
    }
  },{passive:false});
  viewport.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    const tabs=[...viewport.querySelectorAll('[role=tab]')],index=tabs.indexOf(e.target);
    const i=e.key==='Home'?0:e.key==='End'?tabs.length-1:(index+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
    tabs[i].click();viewport.querySelectorAll('[role=tab]')[i]?.focus();
  });
  return {render,manage,restore,destroy:()=>resize.disconnect()};
}
