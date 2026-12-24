// Only the local adapter can attest to these shared Antigravity quota groups.
export const reserve=.05;
export const guarded=info=>info?.guardLevel===reserve&&info?.usage===true;
export function remaining(readings,id){
 const n=readings?.[id];
 return typeof n==='number'&&n>=0&&n<=1?n:null;
}
export function meterText(info,t){
 if(info?.guardLevel!==reserve||!Number.isFinite(Date.parse(info?.checkedAt)))throw Error('METER');
 const line=id=>{
  const n=remaining(info.readings,id);
  if(n===null)return t('未知，停用','Unknown, paused');
  // Never round a still-eligible fraction down to the stop threshold.
  const label=n>reserve&&n<.0505?'>5':n>0&&n<.0005?'<0.1':(n*100).toFixed(1).replace(/\.0$/,'');
  return label+'%'+(n<=reserve?t('，停用',' paused'):'');
 };
 const time=new Date(info.checkedAt).toLocaleTimeString('en-GB',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
 return [t('分组最低剩余','Group minimum'),'Gemini '+line('gemini-4-neon'),'Claude/GPT '+line('claude-opus-5-5'),time,t('剩余 ≤ 5% 或未知时停用该组','Paused at ≤ 5% or unknown')].join(' · ');
}
export function bindQuota(button,label,read,t){
 let job;
 function reset(){
  job?.abort();job=null;button.disabled=false;label.textContent='';label.hidden=true;
 }
 button.onclick=async()=>{
  if(job)return;
  if(!label.hidden){reset();return;}
  const task=job=new AbortController();
  button.disabled=true;label.hidden=false;label.textContent=t('正在核对剩余额度…','Checking remaining quota…');
  try{
   const info=await read(task.signal);
   if(job===task)label.textContent=meterText(info,t);
  }catch{
   if(job===task)label.textContent=t('未能核实用量。调用前会重查，未知时停用。','Usage unavailable. Will recheck before use and pause if still unknown.');
  }finally{if(job===task){job=null;button.disabled=false;}}
 };
 return reset;
}
