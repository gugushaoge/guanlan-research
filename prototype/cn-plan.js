import {accountStorage,flushAccountStorage} from './account-storage.js';
import {readAttachment,attachmentFits,mountAttachmentViewer} from './cn-snapshot.js';
import {vaultSession} from './vault-session.js';
import {dayOf,tradingDay,nextSession} from './cn-market.js';

const planKey='research.terminal.cn-plan.v1';
const phases=[
 ['before',['盘前','Before open'],['检查核心品种和提醒阈值','Check core symbols and alert thresholds']],
 ['intraday',['盘中','During trading'],['核对异动方向、时间和来源','Check the direction, time and source of moves']],
 ['lunch',['午间','Lunch'],['记录相对昨收的变化','Record the change since the previous close']],
 ['after',['盘后','After close'],['复核收盘读数，写下明日待核的问题','Verify the close and list open questions']]
];

function validDate(key){
 if(typeof key!=='string'||!/^\d{4}-\d\d-\d\d$/.test(key))return false;
 const value=new Date(key+'T00:00:00Z');
 return Number.isFinite(+value)&&value.toISOString().slice(0,10)===key;
}

export function readPlans(raw){
 const plans=new Map();
 try{
  const data=JSON.parse(raw);
  if(!Array.isArray(data))return plans;
  for(const entry of data){
   if(!Array.isArray(entry))continue;
   const [key,plan]=entry;
   if(!validDate(key)||!Array.isArray(plan?.checks)||!Array.isArray(plan?.tasks))continue;
   const tasks=plan.tasks.filter(v=>typeof v?.text==='string'&&v.text.trim()&&v.text.length<=160&&
      typeof v.symbol==='string'&&/^[01]\.\d{6}$/.test(v.symbol)&&typeof v.done==='boolean').map(({text,symbol,done,chart})=>{
        const item={text,symbol,done},valid=readAttachment(chart,symbol);
        if(valid)item.chart=valid;
        return item;
      });
   plans.set(key,{checks:[...new Set(plan.checks.filter(k=>phases.some(([id])=>id===k)))],tasks});
  }
 }catch{}
 return plans;
}

// This checklist is personal account data. No draft or task text enters chart collection or AI requests.
export function mountPlan(get,t,{active,lookup,locate,go,note,freeze}){
 const all=readPlans(accountStorage.getItem(planKey));
 const today=()=>dayOf(Date.now()/1000);
 const date=get('plan-date'),task=get('task-text'),list=get('tasks');
 const viewer=mountAttachmentViewer(get,t),attach=get('attach'),session=vaultSession();
 let day=today(),undo=null,disposed=false,draft=null;
 const unlocked=()=>!disposed&&!!session&&session===vaultSession();
 const sync=()=>{
   const a=draft?.target||active();
   get('task-binding').textContent=t('关联 ','Link to ')+a.name;
   get('plan-market-day').disabled=!a.day;
   attach.disabled=!attach.checked&&!a.ready;
   get('attach-name').textContent=draft?t('已固定这张图','Snapshot pinned')+' · '+a.period+' · '+a.day:a.ready?t('附上当前图','Attach this chart')+' · '+a.period:t('图表核实后可附图','Available after chart verification');
 };
 attach.onchange=()=>{if(!attach.checked)draft=null;sync();};
 function withChart(){
   const chart=freeze(),target=active();
   if(!chart||chart.symbol!==target.symbol)return note(t('无法固定当前图，请检查行情。','Check the data before attaching a chart.'));
   if(draft&&task.value.trim())return note(t('已有附图草稿。取消勾选后可换图。','A chart is already pinned. Uncheck it to replace it.'));
   draft={chart,target};attach.checked=true;sync();task.focus();task.scrollIntoView({block:'nearest'});
 }
 const record=()=>all.get(day)||{checks:[],tasks:[]};
 const drawProgress=()=>{
   const plan=record(),done=plan.checks.length+plan.tasks.filter(v=>v.done).length;
   get('plan-progress').textContent=t('已完成 ','Completed ')+done+' / '+(plan.tasks.length+phases.length);
   get('plan-meter').max=phases.length+plan.tasks.length;get('plan-meter').value=done;
 };
 const write=plan=>{
   if(!unlocked())return;
   all.set(day,plan);
   accountStorage.setItem(planKey,JSON.stringify([...all]));
   drawProgress();
   void flushAccountStorage().catch(()=>{if(unlocked())note(t('计划暂时只保存在内存中','Plan changes only available in memory'));});
 };
 const button=(text,click)=>{
   const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=click;return b;
 };
 function render(){
   const state=tradingDay(day);
   const plan=record();date.value=day;
   get('plan-status').textContent=state===true?t('交易日','Trading day'):state===false?t('休市日','Market closed'):t('交易日历待核','Calendar unchecked');
   sync();
   const next=nextSession(day);
   get('plan-next').disabled=!next;
   get('plan-next').title=next||t('后续交易日历待核','Later calendar not verified');
   list.replaceChildren();
   const row=(title,body,checked,change,open,remove,saved)=>{
     const group=document.createElement('div'),input=document.createElement('input'),label=document.createElement('label');
     input.type='checkbox';input.checked=checked;input.setAttribute('aria-label',title+' '+body);
     group.className='cn-task';group.classList.toggle('done',checked);
     input.onchange=()=>{group.classList.toggle('done',input.checked);change(input.checked);write(plan);};
     const strong=document.createElement('strong');strong.textContent=title;
     const desc=document.createElement('span');desc.textContent=body;
     const text=document.createElement('span');text.append(strong,desc);label.append(input,text);group.append(label);
     if(saved){
       group.classList.add('cn-with-chart');
       const b=button(t('看当时','Saved chart'),()=>{if(unlocked())viewer.show(saved,day);});
       b.className='cn-saved-link';b.title=b.ariaLabel=t('看当时的图 ','View saved chart ')+title+' · '+saved.chart.day;group.append(b);
     }
     if(open){
       const b=button(saved?t('看最新 ↗','Latest ↗'):'↗',open);
       if(saved)b.className='cn-latest-link';
       b.title=b.ariaLabel=(saved?t('看最新行情 ','Latest chart '):t('前往 ','Go to '))+title;group.append(b);
     }
     if(remove){
       const b=button('×',remove);b.className='cn-remove-task';b.title=b.ariaLabel=t('移除任务','Remove task');group.append(b);
     }
     list.append(group);
   };
   for(const [id,period,label] of phases){
    row(t(...period),t(...label),plan.checks.includes(id),checked=>{
      plan.checks=plan.checks.filter(v=>v!==id);if(checked)plan.checks.push(id);
    },()=>go(id));
   }
   plan.tasks.forEach((v,i)=>{
     const a=lookup(v.symbol);
     row(a?.name||v.symbol,v.text,v.done,checked=>{v.done=checked;},a?()=>locate(v.symbol,v.chart?.tf):null,()=>{
      undo={day,i,task:v};plan.tasks.splice(i,1);write(plan);render();
     },v.chart?v:null);
   });
   get('task-undo').hidden=undo?.day!==day;drawProgress();
 }
 function changeDate(next){
   if(!validDate(next)){date.value=day;return;}
   day=next;render();
 }
 date.onchange=()=>changeDate(date.value);
 get('plan-next').onclick=()=>changeDate(nextSession(day)||day);
 get('plan-today').onclick=()=>changeDate(today());
 get('plan-market-day').onclick=()=>changeDate(active().day||day);
 get('task-undo').onclick=()=>{
   if(undo?.day!==day)return;
   const p=record();p.tasks.splice(undo.i,0,undo.task);undo=null;write(p);render();
 };
 const submit=()=>{
   const text=task.value.trim();
   if(!text){task.focus();return;}
   const plan=record();
   if(!unlocked())return;
   const item={symbol:draft?.target.symbol||active().symbol,text,done:false};
   if(attach.checked){
     const chart=draft?.chart||freeze();
     if(!chart||chart.symbol!==item.symbol){note(t('当前图表还未核实。请稍后再试或取消附图。','Chart unverified. Wait or uncheck the attachment.'));return;}
     if(!attachmentFits(all,undo,chart)){note(t('附图已达本机容量上限。可取消附图保存文字。','Local chart limit reached. Uncheck to save the text.'));return;}
     item.chart=chart;
   }
   plan.tasks.push(item);draft=null;attach.checked=false;
   task.value='';write(plan);render();task.focus();
 };
 get('task-add').onclick=submit;
 task.onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit();}
 };
 return {render,sync,withChart,close:viewer.close,destroy(){
   disposed=true;draft=null;viewer.close();all.clear();list.replaceChildren();task.value='';attach.checked=false;undo=null;
 }};
}
