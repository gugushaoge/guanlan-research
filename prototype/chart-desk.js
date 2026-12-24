import {symbolMatchScore} from './symbol-matching.js';
import {aiRequest,waitAIJob} from './ai-client.js';
import {chartDestination,MAX_CHART_DATA} from './chart-vision.js';
import {guarded,bindQuota} from './cn-usage.js';
import {translateText as t,uiLanguage} from './i18n.js';

// This dialog owns its draft. Nothing from it is mounted in automatic range analysis.
export function mountChartDesk(dialog,{assets,active,activate,capture,search,settings,save}) {
  const $=s=>dialog.querySelector(s);
  const query=$('#desk-query'),prompt=$('#desk-prompt'),list=$('#desk-list'),send=$('#desk-send');
  const info=$('#desk-status'),answer=$('#desk-answer'),image=$('#desk-image');
  let epoch=0,frame=null,target=null,controller=null,jobId=null,result=null,ready=false,selection=0;
  const picker=$('#desk-mac-model'),macBar=$('#desk-model-bar');
  let macNames=[],prepared=null,choice='',preferred='',opened=false;
  async function bridge(action,body={},signal){
    const response=await fetch('/api/desktop-chart/'+action,{
      method:'POST',redirect:'error',headers:{'content-type':'application/json'},
      body:JSON.stringify(body),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(action==='usage'?48000:415000)]):AbortSignal.timeout(9000)
    });
    const value=await response.json();
    if(!response.ok||!value.ok)throw Error(value.error?.code||'UNAVAILABLE');
    return value;
  }
  const hermes=$('#desk-hermes'),brief=$('#desk-brief'),draft=$('#desk-draft');
  let analysis=null,reading=null;
  function resetBrief(){
    analysis?.abort();analysis=null;
    brief.hidden=true;draft.textContent='';hermes.disabled=false;
    $('#desk-copy-draft').textContent=t('复制预览');
  }
  function forgetReading(){
    resetBrief();reading=null;result=null;
    answer.textContent='';answer.hidden=true;$('#desk-save').hidden=true;
  }
  hermes.onclick=async()=>{
    const shot=frame,ref=reading;
    if(!shot?.data||controller||analysis)return;
    resetBrief();$('#desk-copy-draft').disabled=true;const task=new AbortController();analysis=task;
    hermes.disabled=true;brief.hidden=false;draft.textContent=t('正在本机核对归档…');
    try{
      const v=await bridge('preview',{...shot.data,text:ref?.text.slice(0,4000)||''},task.signal);
      if(task.signal.aborted||frame!==shot||reading!==ref)return;
      const d=shot.data;
      const stamp=n=>new Date(n+28800000).toISOString().slice(0,16).replace('T',' ');
      const level=['未分级','观察','重点','核心'][d.level]||'未分级';
      const lines=[
        shot.title+'  ·  '+t(level),
        t('截图时间')+' '+stamp(d.at)+' UTC+8',
        t('可见末根')+' '+stamp(d.bar)+'  ·  O '+d.open+'   H '+d.high+'   L '+d.low+'   C '+d.close,
        d.warning?t('回放、缓存或历史区间，仅供复盘。'):t('末根可能仍在形成，以截图为准。'),
        d.range,
        '',t('金融 Hermes · 本机核对'),...v.lines
      ];
      if(ref)lines.push('',ref.model+' · '+t('读图摘录，未经复核'),ref.text.slice(0,420)+(ref.text.length>420?'…':''));
      draft.textContent=lines.filter(v=>v!=null).join('\n');
      $('#desk-copy-draft').disabled=false;
      brief.scrollIntoView({block:'nearest'});
    }catch(err){
      if(!task.signal.aborted)draft.textContent=t('本机核对不可用。请重截图后再试。');
    }finally{if(analysis===task){analysis=null;hermes.disabled=false;}}
  };
  $('#desk-copy-draft').onclick=async()=>{
    if(analysis||!draft.textContent)return;
    try{await navigator.clipboard.writeText(draft.textContent);$('#desk-copy-draft').textContent=t('已复制');}
    catch{status('无法复制文字，请手动选择。');}
  };

  function release(){
    if(prepared)void bridge('discard',{ticket:prepared.ticket}).catch(()=>{});
    prepared=null;
  }
  function renderMac(){
    const selected=macNames.find(m=>m.id===choice);
    if(!selected)return false;
    ready=true;target={mac:choice,label:selected.label};
    $('#desk-target').textContent=selected.label+'  ·  Antigravity';
    $('#desk-url').textContent=t('仅发送预览图片和问题，使用当前 Mac 上的 Google 登录。');
    status('请核对图表和问题。点击核对后再确认发送。');
    controls();return true;
  }
  picker.onchange=()=>{
    forgetReading();release();choice=preferred=picker.value;opened=true;
    if(!renderMac())void destination();
  };
  const quotaButton=$('#desk-quota');
  const resetUsage=bindQuota(quotaButton,$('#desk-quota-value'),signal=>bridge('usage',{},signal),(zh,en)=>uiLanguage()==='en'?en:zh);
  async function pickMac(token){
    const info=await bridge('models').catch(()=>null);
    if(token!==epoch||!dialog.open)return true;
    quotaButton.hidden=!guarded(info);
    quotaButton.textContent=uiLanguage()==='en'?'Antigravity usage':'Antigravity 额度';
    macNames=guarded(info)?info.models||[]:[];macBar.hidden=!macNames.length;hermes.hidden=!macNames.length||!frame?.data;
    if(!macNames.length){choice='';return false;}
    picker.replaceChildren(...macNames.map(m=>new Option(m.label,m.id)),
      new Option(t('已配置的 ChatGPT 或 API'),''));
    choice=opened?preferred:macNames[0].id;
    picker.value=choice;return renderMac();
  }
  async function askMac(shot,question,to,pending,token){
    if(!prepared){
      const item=await bridge('prepare',{model:to.mac,question,png:shot.png},pending.signal);
      if(token!==epoch||pending.signal.aborted||item.model!==to.mac||!item.ticket)return;
      prepared={ticket:item.ticket,shot,question,model:to.mac};
      status(t('已在本机核对，尚未外发。确认发送至')+' '+to.label+' · '+Math.ceil(item.bytes/1024)+' KB');
      return;
    }
    if(prepared.model!==to.mac||prepared.shot!==shot||prepared.question!==question){
      release();throw Error('EXPIRED');
    }
    const ticket=prepared.ticket;prepared=null;
    status(to.label+' · '+t('正在读图，请稍候…'));
    const done=await bridge('send',{ticket,model:to.mac},pending.signal);
    if(token===epoch&&!pending.signal.aborted)return done.result;
  }

  function status(text){info.textContent=t(text);}
  function mode(id){
    dialog.dataset.view=id;
    $('#desk-search').hidden=id!=='search';
    $('#desk-review').hidden=id==='search';
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  function rows(){
    const text=query.value.trim();
    const candidates=assets().filter(a=>!a.unavailable)
      .map(a=>({asset:a,score:symbolMatchScore(a,text)})).filter(x=>Number.isFinite(x.score))
      .sort((a,b)=>a.score-b.score).slice(0,8);
    selection=0;list.replaceChildren();
    for(const {asset} of candidates){
      const row=document.createElement('div');
      const open=document.createElement('button'),ask=document.createElement('button');
      const code=document.createElement('strong'),name=document.createElement('span'),venue=document.createElement('small');
      code.textContent=asset.symbol;name.textContent=t(asset.name);venue.textContent=asset.exchange||t(asset.market||'');
      open.append(code,name,venue);open.dataset.match=asset.id;
      open.onclick=()=>{dialog.close();activate(asset.id);};
      ask.textContent=t('带图提问');ask.dataset.inspect=asset.id;
      ask.onclick=()=>{activate(asset.id);void compose();};
      row.append(open,ask);list.append(row);
    }
    list.hidden=!candidates.length;
    $('#desk-ask').textContent=(text?t('用当前图回答'):t('截取当前图并提问'))+'  ·  '+(active()?.symbol||'—');
    $('#desk-ask').disabled=!active();
    $('#desk-ask').classList.toggle('preferred',!candidates.length&&!!text);
    list.firstElementChild?.classList.toggle('picked',!!text);
  }
  query.oninput=rows;
  query.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229)return;
    const items=[...list.children];
    if(e.key==='Enter'){
      e.preventDefault();
      if(!e.repeat)((items.length&&(query.value.trim()||list.querySelector('.picked')))&&!e.metaKey&&!e.ctrlKey?
        items[selection].firstElementChild:$('#desk-ask')).click();
    }else if(items.length&&['ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault();selection=(selection+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
      items.forEach((row,i)=>row.classList.toggle('picked',i===selection));
      items[selection].scrollIntoView({block:'nearest'});
    }
  };
  $('#desk-ask').onclick=()=>void compose(null,query.value.trim());
  $('#desk-market').onclick=()=>{
    // Do not transfer text to providers. The market picker is an explicitly separate lookup.
    dialog.close();search();
  };
  function open(){
    query.value='';mode('search');rows();query.focus();
  }
  function controls(){
    const busy=!!controller;
    picker.disabled=busy;hermes.disabled=busy||!!analysis;
    dialog.querySelectorAll('.desk-presets button').forEach(b=>b.disabled=busy);
    send.textContent=t(choice&&!prepared?'核对发送内容':'确认发送');
    send.disabled=busy||!ready||!frame||!prompt.value.trim();
    $('#desk-cancel').hidden=!busy;send.hidden=busy;
    for(const id of ['back','settings','retake'])$('#desk-'+id).disabled=busy;
    $('#desk-copy').disabled=!frame;
    prompt.disabled=busy;
  }
  const presets=['请依据图中可见区间，标出趋势转折和对应证据，注明不确定性。','图中成交量与价格如何配合？缺少成交量时请明确说明。','请列出支持和反驳当前趋势的证据，并指出数据限制。'];
  dialog.querySelectorAll('.desk-presets button').forEach((button,i)=>button.onclick=()=>{
    prompt.value=[prompt.value.trim(),t(presets[i])].filter(Boolean).join('\n').slice(0,8000);
    prompt.oninput();prompt.focus();
  });
  prompt.oninput=()=>{if(reading)forgetReading();if(prepared){release();renderMac();}controls();$('#desk-handoff').hidden=true;};
  $('#desk-text').onclick=async()=>{
    if(!frame)return;
    try{
      await navigator.clipboard.writeText(prompt.value.trim()+'\n\n'+frame.summary);
      status('文字已复制。');
    }catch{status('无法复制文字，请手动选择。');}
  };
  async function destination(){
    release();
    const token=++epoch;ready=false;target=null;macBar.hidden=true;$('#desk-url').textContent='';controls();
    $('#desk-target').textContent=t('检查模型连接…');
    try{
      if(await pickMac(token))return;
      const {settings:s,chartLogin,chartRevision}=await aiRequest('/settings');
      if(epoch!==token||!dialog.open)return;
      const to=chartDestination(s);
      target={...to,revision:chartRevision};
      ready=!!(chartRevision&&to.model&&(to.provider==='api'||chartLogin));
      $('#desk-target').textContent=[to.provider==='api'?'API':'ChatGPT',to.model||t('未选择模型'),
        ready?t('已配置'):t('未连接')].join('  ·  ');
      $('#desk-url').textContent=to.url;
      status(ready?'请确认图表、问题和接收方。模型须支持图片。':'尚未连接可用模型。可配置接入，或复制图文到其他应用。');
    }catch{if(token===epoch){$('#desk-target').textContent=t('未连接');status('无法读取模型设置，可复制图文。');}}
    finally{if(token===epoch)controls();}
  }
  async function compose(prepared=null,question=''){
    if(controller)return;
    const token=++epoch;
    macBar.hidden=true;
    $('#desk-handoff').hidden=true;$('#desk-details').open=false;
    forgetReading();hermes.hidden=true;release();frame=result=target=null;ready=false;prompt.value=question;
    answer.hidden=true;answer.textContent='';$('#desk-save').hidden=true;
    image.removeAttribute('src');image.hidden=true;$('#desk-lines').textContent='';
    $('#desk-url').textContent='';$('#desk-target').textContent='';
    $('#desk-meta').textContent=t('正在生成预览…');
    mode('review');controls();status('正在生成预览…');
    try{
      const shot=prepared||await capture(()=>epoch===token&&dialog.open);
      if(token!==epoch||!dialog.open)return;
      const canvas=shot.canvas;
      let png=canvas.toDataURL('image/png'),width=canvas.width;
      while(png.length>MAX_CHART_DATA&&width>960){
        const small=document.createElement('canvas');
        width=Math.max(960,Math.round(width*.75));small.width=width;small.height=Math.round(canvas.height*width/canvas.width);
        small.getContext('2d').drawImage(canvas,0,0,width,small.height);png=small.toDataURL('image/png');
      }
      if(png.length>MAX_CHART_DATA||!png.startsWith('data:image/png;base64,'))throw Error();
      frame=Object.freeze({png,data:shot.data,summary:shot.lines.join('\n'),symbol:shot.symbol,title:shot.lines[0]});
      image.src=png;image.hidden=false;$('#desk-lines').textContent=frame.summary;
      $('#desk-meta').textContent=frame.title;
      prompt.focus();await destination();
    }catch{
      if(epoch!==token)return;
      $('#desk-meta').textContent=t('当前图表没有可导出的行情。');
      status('行情尚未就绪或图片过大。请检查当前图后重截。');
    }
  }
  $('#desk-back').onclick=()=>{++epoch;clearFrame();open();};
  $('#desk-retake').onclick=()=>void compose(null,prompt.value);
  $('#desk-settings').onclick=()=>{
    const token=epoch;
    forgetReading();release();opened=true;choice=preferred='';ready=false;controls();
    const modal=settings();
    modal.addEventListener('close',()=>{if(dialog.open&&frame&&epoch===token)void destination();},{once:true});
  };
  $('#desk-copy').onclick=async()=>{
    const shot=frame,question=prompt.value.trim();
    if(!shot)return;
    try{
      const bytes=Uint8Array.from(atob(shot.png.slice(22)),c=>c.charCodeAt(0));
      await navigator.clipboard.write([new ClipboardItem({'image/png':new Blob([bytes],{type:'image/png'}),
        'text/plain':new Blob([question+'\n\n'+shot.summary],{type:'text/plain'})})]);
      if(frame===shot){$('#desk-handoff').hidden=false;status('已复制图片、摘要和问题。');}
    }catch{if(frame===shot)status('无法复制图片，请保存 PNG。');}
  };
  async function cancel(){
    const id=jobId;
    controller?.abort();jobId=null;
    if(id)await aiRequest('/jobs/'+encodeURIComponent(id),{method:'DELETE'}).catch(()=>{});
  }
  $('#desk-cancel').onclick=()=>void cancel();
  send.onclick=async()=>{
    if(send.disabled||!ready||!frame||controller)return;
    const shot=frame,question=prompt.value.trim(),to=target,token=epoch;
    $('#desk-handoff').hidden=true;
    const pending=new AbortController();controller=pending;
    forgetReading();controls();
    status(to.mac?'正在核对图片与问题…':'正在发送图表与问题…');
    try{
      let response;
      if(to.mac){
        response=await askMac(shot,question,to,pending,token);
        if(!response)return;
      }else{
      const latest=await aiRequest('/settings',{signal:pending.signal});
      pending.signal.throwIfAborted();
      if(latest.chartRevision!==to.revision||Object.entries(chartDestination(latest.settings)).some(([key,value])=>value!==to[key])){
        await destination();if(dialog.open)status('接收方或设置已变化，请重新核对后发送。');return;
      }
      pending.signal.throwIfAborted();
      const {job}=await aiRequest('/jobs',{method:'POST',body:{
        provider:to.provider,model:to.model,prompt:question,
        context:{kind:'chart-snapshot',language:uiLanguage(),summary:shot.summary},
        chart:{png:shot.png,url:to.url,format:to.format,revision:to.revision}
      }});
      if(pending.signal.aborted||token!==epoch){await aiRequest('/jobs/'+encodeURIComponent(job.id),{method:'DELETE'});return;}
      jobId=job.id;
      const done=await waitAIJob(job.id,{signal:pending.signal});
      if(token!==epoch||pending.signal.aborted)return;
      if(done.state!=='completed')throw Error();
      response=done.result;
      }
      if(token!==epoch||pending.signal.aborted)return;
      reading=to.mac?response:null;
      result={question,body:response.text+'\n\n'+shot.summary,sources:[{symbol:shot.symbol,label:shot.title}],
        provider:response.provider,model:response.model,generatedAt:response.generatedAt,kind:'ai-generated'};
      answer.textContent=(to.mac?response.model+'  ·  '+new Date(response.generatedAt).toLocaleTimeString()+'\n\n':'')+response.text;answer.hidden=false;$('#desk-save').hidden=false;$('#desk-save').disabled=false;
      status('AI 研究完成。');answer.scrollIntoView({block:'nearest'});
    }catch(err){
      const reasons={METER:'无法确认模型剩余额度，已暂停。',BUSY:'已有模型正在读图，请稍后再试。',QUOTA:'当前模型额度不可用，请手动切换。',TIMEOUT:'读图超时，未自动重发。',LOGIN:'请在 Antigravity 中重新登录。',EXPIRED:'确认已失效，请重新核对。'};
      if(token===epoch)status(pending.signal.aborted?'研究已取消。':to.mac?(reasons[err.message]||'读图未完成，未自动改用其他模型。'):'图片请求未完成。请检查模型、地址和图片支持，未自动改发文字。');
    }
    finally{if(controller===pending){controller=null;jobId=null;controls();}}
  };
  $('#desk-save').onclick=async()=>{
    if(!result)return;
    const item=result;$('#desk-save').disabled=true;
    try{await save(item);if(item===result)status('已保存到研究笔记。');}
    catch{if(item===result){$('#desk-save').disabled=false;status('笔记保存失败。');}}
  };
  function clearFrame(){
    resetUsage();
    forgetReading();hermes.hidden=true;release();frame=target=result=null;ready=false;image.removeAttribute('src');
    prompt.value='';query.value='';answer.textContent='';$('#desk-lines').textContent='';
  }
  function reset(){++epoch;void cancel();controller=null;clearFrame();}
  dialog.addEventListener('close',()=>{if(!dialog.open)reset();});
  $('#desk-close').onclick=()=>dialog.close();
  return {open,compose,destroy(){dialog.close();reset();}};
}
