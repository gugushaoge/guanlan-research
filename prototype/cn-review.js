import {guarded,bindQuota,meterText} from './cn-usage.js';
import {captureClose} from './cn-plot.js';
import {corePacket,price,movingEvidence} from './cn-market.js';

async function request(action,body,signal){
 // Authenticated local reads can queue behind the initial market-data requests.
 const localRead=action==='sample'||action==='models';
 const timeout=action==='send'?850000:action==='usage'?48000:localRead?40000:9000;
 const r=await fetch('/api/desktop-chart/'+action,{
  method:'POST',headers:{'content-type':'application/json'},redirect:'error',
  priority:localRead?'high':'auto',
  body:JSON.stringify(body),signal:AbortSignal.any([signal,AbortSignal.timeout(timeout)])
 });
 const b=await r.json();
 if(!r.ok||!b.ok)throw Error(b.error?.code||'UNAVAILABLE');
 return b;
}
const question='请逐字读出截图的中文指数名、六位代码、日线的 C 值。首行严格使用“中文指数名 六位代码 C 数字”格式（保留两位小数，不加标点，按图填写）。第二行只说一条走势和一个不确定性。只读图，限100字。';
const model='gemini-4-neon';
export function mountReview(get,t,enabled){
 const modal=get('preview'),image=get('image'),confirm=get('confirm'),status=get('progress'),analyst=get('analyst');
 let ctl=null,frame=null,busy=false,completed=null,lastCtl=null;
 const localReceipt=get('last'),archiveProgress=get('archive-progress'),retry=get('archive-retry');
 function archiveState(active){
   get('archive').hidden=!active;
   get('preview-content').hidden=active;
   retry.hidden=true;
   archiveProgress.textContent=active?t('正在读取本机记录。不会调用模型或发送消息。','Reading the local archive. No AI calls or messages.'):'';
 }
 const resetUsage=bindQuota(get('usage-now'),get('usage-readout'),signal=>request('usage',{},signal),t);
 const originalTitle=get('outcome').textContent;
 const errors={
  ARCHIVE:t('未找到同日收盘归档，已在读图前停止。','No matching close archive. Stopped before image analysis.'),
  MISMATCH:t('代码、读数或同日归档未通过核对，已停止。','Image or same-day archive check failed.'),
  METER:t('无法核实剩余额度，已暂停。','Usage unavailable. Paused.'),
  QUOTA:t('所选模型额度不足或已到 5% 保留线。','Selected model unavailable or at the 5% reserve.'),
  EXPIRED:t('确认已过期，请重新预览。','Confirmation expired. Reopen the preview.'),
  BUSY:t('另一项分析正在进行。','Another analysis is running.'),
  LOCKED:t('请重新解锁账户。','Unlock this account again.')
 };
 function close(){
  resetUsage();
  lastCtl?.abort();lastCtl=null;
  localReceipt.disabled=false;archiveState(false);
  ctl?.abort();ctl=null;busy=false;frame=null;image.removeAttribute('src');get('download').removeAttribute('href');
  for(const n of ['reading','analysis','proof','progress','evidence','receipt'])get(n).textContent='';
  get('usage').hidden=true;get('remaining').textContent='';
  get('checks').hidden=true;get('checks').replaceChildren();
  if(modal.open)modal.close();
 }
 function showResult(result){
  const second=result.secondary,proof=second.proof;
  get('reading').textContent=result.text;
  get('proof').textContent=t('金融 Hermes · ','Financial Hermes · ')+second.model;
  get('analysis').textContent=second.analysis;
  get('evidence').textContent=proof.date+' · '+proof.code+' · '+t('归档收盘 ','Archive ')+price(proof.archive.close.points)+
      (proof.archive.noon?' · '+t('午间 ','Noon ')+price(proof.archive.noon.points):'');
  status.textContent=t('图表与收盘归档一致。仅供研究。','Chart and archived close agree. For research only.');
  get('outcome').textContent=t('复核结果','Verification');
  get('consent').hidden=true;get('usage').hidden=true;
  get('output').hidden=false;confirm.hidden=true;get('select-line').hidden=true;
 }
 const meter=get('meter');
 meter.onclick=async()=>{
  if(!frame||busy||!ctl||meter.disabled)return;
  const ref=frame;
  meter.disabled=true;get('remaining').textContent=t('查询中…','Checking…');
  try{
   const info=await request('usage',{},ctl.signal);
   if(ref===frame)get('remaining').textContent=meterText(info,t);
  }catch{
    if(ref===frame)get('remaining').textContent=errors.METER;
  }finally{if(ref===frame)meter.disabled=false;}
 };
 get('copy').onclick=async()=>{
  try{
   await navigator.clipboard.writeText(['preview-title','reading','proof','analysis','evidence','checks'].map(k=>get(k).innerText).filter(Boolean).join('\n'));
   status.textContent=t('已复制复盘摘要。','Summary copied.');
  }catch{status.textContent=t('请选中摘要后手动复制。','Select and copy the text manually.');}
 };
 get('dismiss').onclick=close;
 modal.addEventListener('cancel',e=>{e.preventDefault();close();});
 get('abort').onclick=()=>{
   if(busy){ctl.abort();status.textContent=t('已停止等待。已发出的请求可能计入用量。','Stopped. Submitted requests may count toward usage.');}
 };
 confirm.onclick=async()=>{
  if(busy||!frame||!ctl||ctl.signal.aborted||!enabled())return;
  const ref=frame,signal=ctl.signal;
  busy=true;meter.disabled=confirm.disabled=analyst.disabled=true;get('abort').hidden=false;
  status.textContent=t('正在核对额度、读取截图并由金融 Hermes 复核…','Checking usage, reading the chart and verifying with Financial Hermes…');
  let ticket;
  try{
   const prepared=await request('prepare',{model,analyst:analyst.value,question,png:ref.png,core:ref.core,closes:ref.closes},signal);
   ticket=prepared.ticket;
   if(!ticket||prepared.model!==model||ref!==frame||!enabled())throw Error('EXPIRED');
   const {result}=await request('send',{ticket,model},signal);
   if(frame!==ref||signal.aborted)return;
   const proof=result?.secondary?.proof;
   if(!proof?.imageMatched||proof.code!==ref.core.symbol.slice(2)||proof.date!==ref.core.day||
     !Number.isFinite(proof.archive?.close?.points)||Math.abs(proof.archive.close.points-ref.core.close)>.0051)throw Error('MISMATCH');
   completed={key:ref.key,result,png:ref.png};
   showResult(result);
  }catch(error){
   if(frame===ref&&!signal.aborted)status.textContent=errors[error.message]||t('本次分析未完成。请检查本机连接或模型状态。','Analysis incomplete. Check the local connection and model.');
   if(ticket)void request('discard',{ticket},new AbortController().signal).catch(()=>{});
  }finally{
   if(frame===ref){busy=false;get('abort').hidden=true;confirm.disabled=true;meter.disabled=analyst.disabled=false;}
  }
 };
 async function open(s,level,cut,light,invert){
  const core=corePacket(s,level,cut);
  if(!core||modal.open)return;
  const key=JSON.stringify(core),cached=completed?.key===key;
  const png=cached?completed.png:captureClose(s,light,invert);
  frame={core,png,key,closes:movingEvidence(s)};ctl=new AbortController();
  const ref=frame;
  get('preview-title').textContent=s.asset.name+' · '+core.day+' '+t('收盘回放','Close replay');
  image.src=get('download').href=png;
  get('download').download='Guanlan-'+s.asset.code+'-'+core.day+'.png';
  get('outcome').textContent=originalTitle;get('consent').hidden=false;
  get('consent').textContent=t('先在本机核对同日收盘归档与额度。Gemini 4 Neon 只读这张日线图，金融 Hermes 再把读图文字、公开行情及可验证的均线值交给下方模型。不会自动发微信。','The close archive and quotas are checked first. Gemini 4 Neon reads this daily chart. Financial Hermes shares the reading, public quotes and available averages with the selected model. No automatic messaging.');
  get('select-line').hidden=confirm.hidden=get('output').hidden=get('abort').hidden=true;
  status.textContent=t('正在检查本机连接…','Checking local connection…');
  modal.showModal();
  if(cached){showResult(completed.result);return;}
  const available=await request('models',{},ctl.signal).catch(()=>null);
  if(frame!==ref)return;
  const models=new Set(available?.models?.map(m=>m.id)||[]);
  if(!guarded(available)||!available?.finance||!models.has(model)){
    status.textContent=t('此设备未连接金融 Hermes。可以保存截图。','Financial Hermes unavailable here. You can save the image.');
    return;
  }
  for(const option of analyst.options)option.disabled=!models.has(option.value);
  if(!models.has(analyst.value))analyst.value=model;
  get('usage').hidden=!available.usage;meter.disabled=false;
  get('select-line').hidden=confirm.hidden=confirm.disabled=analyst.disabled=false;
  status.textContent=t('调用前检查额度。任一所选模型剩余 ≤ 5% 或用量未知时停用该模型。','Each model stops at 5% remaining or if usage is unknown.');
 }
 async function checkLast(){
   // The packaged desktop backend may expose a read-only daily data file.
   const desktop=location.protocol==='guanlan:'&&location.host==='app';
   if(!desktop&&(location.hostname!=='127.0.0.1'||location.protocol!=='http:'))return;
   lastCtl?.abort();
   const ref=lastCtl=new AbortController();
   const caps=await request('models',{},ref.signal).catch(()=>null);
   if(ref===lastCtl){
     localReceipt.hidden=!caps?.sample;
     get('usage-now').hidden=!guarded(caps);
     localReceipt.dataset.daily=String(caps?.daily===true);
     get('spark').hidden=caps?.daily!==true;
     get('spark').dataset.through=caps?.dailyThrough||'';
     get('spark').title=caps?.dailyThrough?t('本机日线包 · 截至 ','Local daily pack through ')+caps.dailyThrough:'';
     localReceipt.dataset.example=String(caps?.eventExample===true);
   }
 }
 async function last(){
   if(modal.open||localReceipt.disabled)return;
   get('preview-title').textContent=localReceipt.textContent;
   archiveState(true);
   modal.showModal();
   await loadArchive();
 }
 retry.onclick=()=>void loadArchive();
 async function loadArchive(){
   if(!modal.open||get('archive').hidden||localReceipt.disabled)return;
   const ref=lastCtl=new AbortController();
   localReceipt.disabled=true;archiveState(true);
   try{
     const data=await request('sample',{},ref.signal);
     if(ref!==lastCtl)return;
     const proof=data?.result?.secondary?.proof;
     if(!proof?.imageMatched||!Number.isFinite(proof.archive?.close?.points)||
        !data.png?.startsWith('data:image/png;base64,'))throw Error('MISMATCH');
     get('preview-title').textContent=data.name+'  ·  '+proof.date+'  '+t('收盘回放','Close replay');
     image.src=get('download').href=data.png;
     get('download').download='Guanlan-'+proof.code+'-'+proof.date+'.png';
     get('abort').hidden=true;
     showResult(data.result);
     status.textContent=t('已归档的单次测试。打开不会再次调用模型或发送。','Archived one-time test. No new AI calls or messages.');
     const channel=data.channel||t('推送平台','Notification service');
     get('receipt').textContent=data.accepted?channel+t(' 已受理 1 条，未重试。手机实收待确认。',' accepted one message with no retry. Phone delivery unconfirmed.'):'';
     // Leave the model's original uncertainty intact. Subsequent local findings are separate.
     const check=data.supplement;
     if(check&&check.date===proof.date&&check.code===proof.code&&
       [check.close,check.ma5,check.ma20].every(x=>Number.isFinite(x)&&x>0)&&
       Math.abs(check.close-proof.archive.close.points)<.0051&&
       [check.highAt,check.lowAt].every(s=>/^\d\d:\d\d$/.test(s))){
       const host=get('checks');
       const title=document.createElement('strong'),detail=document.createElement('div'),caption=document.createElement('small');
       title.textContent=t('本机补核 · 240 根分钟线与 20 个交易日','Follow-up · 240 minutes and 20 sessions');
       detail.textContent=t('日高 ','High ')+check.highAt+t('　日低 ','　Low ')+check.lowAt+
         '　MA5 '+price(check.ma5)+'　MA20 '+price(check.ma20);
       caption.textContent=t('均线按同源收盘价计算。时间为首个对应分钟柱起点，未改写原分析。','Same-source averages. Times mark the first matching bar. Original review preserved.');
       host.replaceChildren(title,detail,caption);host.hidden=false;
     }
     archiveState(false);
   }catch(error){
     if(ref!==lastCtl)return;
     archiveProgress.textContent=errors[error.message]||t('暂时无法读取本机记录，请重试。','The local archive could not be read. Please try again.');
     retry.hidden=false;
   }finally{
     if(ref===lastCtl){localReceipt.disabled=false;lastCtl=null;}
   }
 }
 return {open,close,checkLast,last,destroy(){close();completed=null;}};
}
