import {installLocalization} from './locale-dom.js';
import {uiLanguage,translateText} from './i18n.js';
import {createRequestScope} from './request-scope.js';
import {buildResearchBrief,RESEARCH_OUTLINES} from './ai-brief.js';
import {aiRequest,waitAIJob,AI_PANEL_STYLE,AI_PROVIDER_NAMES} from './ai-client.js';

/** Real generation UI. getContext supplies observed data, not fabricated quotes.
 * onSave receives {body,question,provider,model,sources,generatedAt,kind}. */
export function mountAIResearch(container,{getContext=()=>null,getBriefContext=()=>null,onSettings,onSave,onResult,onEvent,onPicture}={}){
  let selectionContext=null,storedReadOnly=false,workspaceQuestion=null;
  const root=container.shadowRoot||container.attachShadow({mode:'open'});
  root.innerHTML=`<style>${AI_PANEL_STYLE}:host{height:100%}section{display:flex;flex-direction:column;gap:8px;height:100%;min-height:0;padding:12px;overflow:auto}.controls{flex:none}.output{min-height:140px;flex:1 0 auto}.row select{font-size:12px}.actions{margin:6px 0}
  .brief{padding:5px 8px;border:1px solid var(--line,#344454);border-radius:5px}
  .brief summary{cursor:pointer}.brief summary:focus-visible{outline:2px solid var(--mint,#7bd9b6);outline-offset:2px}
  .brief .row{margin-top:8px}.brief .row>*{flex:1 1 130px}
  .brief select,.brief button{padding:5px 7px}.brief label{margin:6px 0}
  .brief .muted{overflow-wrap:anywhere}
  :host{font:var(--ui-body,14px)/1.6 var(--font,system-ui);font-variant-numeric:tabular-nums}
  section{padding:10px 16px 20px;scrollbar-width:thin}
  .controls>label{margin:14px 0;gap:6px;font-weight:500}
  .row select,.brief,.controls .muted{font-size:var(--ui-small,12px)}
  .controls .muted{line-height:1.65;margin-block:10px}
  select,textarea,button{border-radius:9px;min-height:36px}
  select,textarea{padding:9px 10px;font-weight:400}
  button:enabled:hover{background:var(--mint-bg);color:var(--mint)}
  .brief{background:var(--bg);border:0;border-radius:10px;padding:10px 12px}
  .brief summary{font-size:var(--ui-label,13px);font-weight:500}
  .brief [data-brief-text]{min-height:156px;font-size:var(--ui-label,13px);line-height:1.65}
  [data-picture]{display:block;width:100%;margin:4px 0 12px;border:0;background:var(--mint-bg);color:var(--mint);font-weight:500}
  [data-picture][hidden]{display:none}
  .row select,select,textarea{border-color:transparent;background:var(--bg)}
  .brief{background:transparent;border-block:1px solid var(--line-soft);border-radius:0;padding:10px 0}
  .actions button.primary:enabled{background:var(--mint);color:var(--on-accent)}
  .status{padding:0;color:var(--muted)}
  @media(pointer:coarse){.brief select{font-size:16px}}</style><section><div class="controls"><div data-range-context hidden><span data-range-label></span><button data-clear-range>退出区间分析</button></div><div class="row"><select aria-label="AI 提供方" data-provider><option value="chatgpt">ChatGPT 账户</option><option value="api">API</option></select><button data-settings>连接设置</button></div><label>模型<select data-model><option value="">选择模型</option></select></label><label>研究问题<textarea data-prompt rows="4" placeholder="比较当前品种的区间走势，列出支持与相反证据，并说明数据限制。"></textarea></label>
  <button type="button" data-picture>截取当前图并提问</button><details class="brief">
    <summary>研究提纲</summary>
    <div class="row">
      <select aria-label="研究提纲" data-outline>
        <option value="">不使用提纲</option><option value="fact-check">事实核对</option>
        <option value="counterexamples">寻找反例</option><option value="post-market">盘后回顾</option>
      </select>
      <button type="button" data-prepare-brief>准备给其他模型</button>
    </div>
    <label data-outline-editor hidden>补充提示词<textarea rows="3" data-outline-text></textarea></label>
    <div data-brief-preview hidden>
      <label>可复制文本<textarea rows="5" data-brief-text readonly></textarea></label>
      <button type="button" data-copy-brief>复制文本</button>
    </div>
    <div class="muted" role="status" data-brief-status></div>
  </details><p class="muted">发送当前图表的行情快照、来源和统计口径。模型回答与本地计算结果分别保存。</p><div class="actions"><button class="primary" data-run>开始 AI 研究</button><button data-cancel hidden>取消</button><button data-save disabled>保存到研究笔记</button></div><div class="status" role="status" aria-live="polite" data-status></div></div><div class="output"><div class="result-meta" data-meta hidden></div><div data-events></div><div class="answer" data-answer></div></div></section>`;
  const localization=installLocalization(root);
  const requests=createRequestScope(),request=(path,options={})=>requests.run(signal=>aiRequest(path,{...options,signal}),{signal:options.signal});
  const $=selector=>root.querySelector(selector);let disposed=false,settings,jobId=null,pollController=null,busy=false,lastResult=null,savingResult=null,savedResult=null,refreshToken=0,modelsLoading=true,connectionReady=false,pendingRefresh=false;
  const status=(text,state='')=>{if(disposed)return;$('[data-status]').textContent=text;$('[data-status]').dataset.state=state;};
  const controls=()=>{if(disposed)return;$('[data-picture]').disabled=busy||!!selectionContext||storedReadOnly;$('[data-provider]').disabled=busy||!settings;$('[data-model]').disabled=busy||modelsLoading;$('[data-run]').disabled=busy||modelsLoading||!connectionReady||storedReadOnly;$('[data-settings]').disabled=busy;$('[data-clear-range]').disabled=busy;$('[data-outline]').disabled=storedReadOnly;$('[data-outline-text]').disabled=storedReadOnly;$('[data-prepare-brief]').disabled=storedReadOnly;};
  $('[data-picture]').hidden=!onPicture;
  $('[data-picture]').onclick=()=>{if(!busy&&!selectionContext&&!storedReadOnly)onPicture?.($('[data-prompt]').value);};
  const outlineDrafts=new Map();
  const outlineSelect=$('[data-outline]'),outlineText=$('[data-outline-text]');
  const preview=$('[data-brief-text]'),briefStatus=$('[data-brief-status]');
  function clearBrief(){
    preview.value='';$('[data-brief-preview]').hidden=true;briefStatus.textContent='';
  }
  outlineSelect.addEventListener('change',()=>{
    const outline=outlineSelect.value;
    $('[data-outline-editor]').hidden=!outline;
    outlineText.value=outlineDrafts.get(outline)??translateText(RESEARCH_OUTLINES[outline]||'');
  });
  outlineText.addEventListener('input',()=>outlineDrafts.set(outlineSelect.value,outlineText.value));
  $('[data-prompt]').addEventListener('input',clearBrief);
  function currentBrief(){
    const question=$('[data-prompt]').value.trim();
    return question?buildResearchBrief(question,selectionContext?null:getBriefContext(),{selectionContext}):'';
  }
  function showBrief(text,message=''){
    preview.value=text;
    $('[data-brief-preview]').hidden=false;
    briefStatus.textContent=message;
  }
  $('[data-prepare-brief]').addEventListener('click',()=>{
    if(storedReadOnly)return;
    try{
      const text=currentBrief();
      if(text){showBrief(text);return;}
      clearBrief();briefStatus.textContent='请输入研究问题。';
    }catch{clearBrief();briefStatus.textContent='无法准备研究文本。';}
  });
  $('[data-copy-brief]').addEventListener('click',async()=>{
    if(storedReadOnly||!preview.value)return;
    let current;
    try{current=currentBrief();}
    catch{clearBrief();briefStatus.textContent='无法准备研究文本。';return;}
    if(!current){clearBrief();briefStatus.textContent='请输入研究问题。';return;}
    if(preview.value!==current){
      showBrief(current,'研究范围或问题已更新，请核对预览后再复制。');
      return;
    }
    try{
      await globalThis.navigator.clipboard.writeText(current);
      if(!disposed&&preview.value===current)briefStatus.textContent='已复制研究文本。';
    }catch{
      if(disposed||preview.value!==current)return;
      preview.focus();
      preview.select();
      briefStatus.textContent='请使用系统复制快捷键复制选中的文本。';
    }
  });
  async function loadModels(){if(busy){pendingRefresh=true;return;}const token=++refreshToken,provider=$('[data-provider]').value;modelsLoading=true;connectionReady=false;$('[data-model]').replaceChildren(new Option('正在读取此提供方的模型…',''));$('[data-model]').value='';controls();status('检查模型连接…');try{const {status:connection}=await request(`/providers/${provider}/status`);if(disposed||token!==refreshToken)return;const models=connection.models||[],configured=settings?.[provider]?.model||'';const select=$('[data-model]');select.replaceChildren(new Option(provider==='api'?'使用已配置模型':provider==='chatgpt'?'选择模型':'选择模型',''));for(const model of models)select.add(new Option(model.name||model.id,model.id));if(configured&&!models.some(model=>model.id===configured))select.add(new Option(configured,configured));select.value=configured;connectionReady=provider==='api'?Boolean(configured):connection.available&&connection.authenticated===true;status(connection.authenticated===true?`${AI_PROVIDER_NAMES[provider]} · 已登录`:(connection.error?.message||connection.message||'未连接'),connection.authenticated===true?'ok':connection.error?'error':'');}catch(error){if(!disposed&&token===refreshToken){connectionReady=false;status(error.message,'error');}}finally{if(!disposed&&token===refreshToken){modelsLoading=false;controls();}}}
  $('[data-provider]').addEventListener('change',()=>void loadModels());$('[data-settings]').addEventListener('click',()=>onSettings?.());
  async function run({includeOutline=true}={}){
    if(busy||disposed||modelsLoading||!connectionReady||storedReadOnly)return;const question=$('[data-prompt]').value.trim(),provider=$('[data-provider]').value,model=$('[data-model]').value||settings?.[provider]?.model||'';if(!question){status('请输入研究问题。','error');return;}const outline=includeOutline&&outlineSelect.value?outlineText.value.trim():'';const prompt=outline?`${question}\n\n${outline}`:question;busy=true;refreshToken++;pollController=new AbortController();controls();$('[data-cancel]').hidden=false;$('[data-save]').disabled=true;lastResult=null;$('[data-events]').replaceChildren();$('[data-answer]').textContent='';$('[data-meta]').hidden=true;$('[data-meta]').textContent='';status('准备真实行情上下文…');
    try{
      const context=selectionContext??await getContext({signal:pollController.signal});pollController.signal.throwIfAborted();if(disposed)return;
      const {job}=await aiRequest('/jobs',{method:'POST',body:{provider,model,prompt,context:{...context,language:uiLanguage()}}});if(disposed||pollController.signal.aborted){await aiRequest(`/jobs/${job.id}`,{method:'DELETE'});pollController.signal.throwIfAborted();return;}jobId=job.id;status(`${AI_PROVIDER_NAMES[provider]} 正在研究…`);
      const final=await waitAIJob(job.id,{signal:pollController.signal,onUpdate:job=>{if(job.progress)status(job.progress);}});if(disposed)return;if(final.state!=='completed')throw Error(final.error?.message||'研究未完成。');
      const result=final.result;const snapshots=context?.snapshots||{};const sources=Array.isArray(context?.sources)?context.sources:Object.entries(snapshots).map(([asset,snapshot])=>({asset,label:snapshot?.source?.name||asset,symbol:snapshot?.source?.symbol,timeframe:snapshot?.timeframe||context?.timeframe,asOf:snapshot?.asOf,delay:snapshot?.delay?.label}));
      lastResult={body:result.text,question,provider:result.provider,model:result.model,sources,generatedAt:result.generatedAt,kind:'ai-generated',selection:context?.selection||null,drawingId:context?.drawingId||null,scope:context?.drawingScope||null,news:result.news||null,events:(result.events||[]).map(event=>{const bars=context?.observations?.[0]?.bars||[],bar=bars.findLast(b=>b.time<=event.time)||bars[0];return {...event,price:bar?.close};})};$('[data-answer]').textContent=result.text;$('[data-meta]').textContent=`AI 生成 · ${AI_PROVIDER_NAMES[result.provider]} · ${result.model} · ${new Date(result.generatedAt).toLocaleString(uiLanguage())}`;$('[data-meta]').hidden=false;$('[data-save]').disabled=!onSave;status('AI 研究完成。','ok');await onResult?.(lastResult);if(disposed)return;renderEvents(lastResult);if(context?.kind==='chart-range')status(`AI 区间分析完成，${lastResult.events.length} 条消息标记已保存。`,'ok');
    }catch(error){if(!disposed)status(error.name==='AbortError'?'研究已取消。':error.message,error.name==='AbortError'?'':'error');}
    finally{jobId=null;busy=false;if(!disposed){controls();$('[data-cancel]').hidden=true;if(pendingRefresh){pendingRefresh=false;void refresh().catch(error=>status(error.message,'error'));}}}
  }
  function prepareSelection(context){
    if(busy)throw Error('已有 AI 任务正在运行，请完成或取消后再选择');
    if(workspaceQuestion===null)workspaceQuestion=$('[data-prompt]').value;
    const previous=selectionContext;
    selectionContext=context;storedReadOnly=false;clearBrief();$('[data-range-context]').hidden=false;
    $('[data-range-label]').textContent=`${context.selection.symbol} · ${new Date(context.selection.from*1000).toLocaleDateString('zh-CN')} → ${new Date(context.selection.to*1000).toLocaleDateString('zh-CN')}`;
    if(!context.drawingId||previous?.drawingId!==context.drawingId||previous?.selection.from!==context.selection.from||previous?.selection.to!==context.selection.to||previous?.selection.symbol!==context.selection.symbol){
      $('[data-prompt]').value=translateText(`分析 ${context.selection.symbol} 从 ${new Date(context.selection.from*1000).toISOString()} 到 ${new Date(context.selection.to*1000).toISOString()} 的选区：检索相关市场消息，核对报道时间与主要波段，为有证据的事件创建图上标记；保留无法解释的波动，区分事实与推断。`);
    }
    controls();status(context.selection.partial?'选区历史尚未全部加载；本次仅分析已加载行情。':'已选择区间，点击开始 AI 研究。');
  }
  function renderEvents(result){
    const target=$('[data-events]');target.replaceChildren();
    for(const event of result.events||[]){const button=document.createElement('button');button.type='button';button.textContent=`${new Date(event.time*1000).toLocaleDateString('zh-CN')} · ${event.title}`;button.style.cssText='display:block;text-align:left;width:100%;margin:6px 0';button.addEventListener('click',()=>onEvent?.(event,result));target.append(button);}
  }
  $('[data-clear-range]').addEventListener('click',()=>{
    if(busy)return;
    if(workspaceQuestion!==null){$('[data-prompt]').value=workspaceQuestion;workspaceQuestion=null;}
    selectionContext=null;storedReadOnly=false;clearBrief();$('[data-range-context]').hidden=true;controls();status('下次研究使用当前图表。');
  });
  $('[data-run]').addEventListener('click',()=>run());
  $('[data-cancel]').addEventListener('click',async()=>{const id=jobId;pollController?.abort();try{if(id)await aiRequest(`/jobs/${id}`,{method:'DELETE'});status('研究已取消。');}catch(error){status(error.message,'error');}});
  $('[data-save]').addEventListener('click',async()=>{if(!lastResult||!onSave||savingResult===lastResult||savedResult===lastResult)return;const result=lastResult;savingResult=result;$('[data-save]').disabled=true;try{await onSave(result);savedResult=result;if(lastResult===result)status('已保存到研究笔记。','ok');}catch(error){if(lastResult===result)status(error.message,'error');}finally{if(savingResult===result)savingResult=null;if(!disposed&&lastResult===result)$('[data-save]').disabled=savedResult===result;}});
  async function refresh(){if(busy){pendingRefresh=true;return;}const result=await request('/settings');if(disposed)return;settings=result.settings;$('[data-provider]').value=settings.provider;await loadModels();}
  controls();
  const initialized=refresh().catch(error=>status(error.message,'error'));
  return {refresh,prepareSelection,get busy(){return busy;},showResult(result,context=null){
    if(busy)throw Error('请等待当前研究完成或取消');
    if(context)prepareSelection(context);else{selectionContext=null;storedReadOnly=true;clearBrief();$('[data-range-context]').hidden=false;$('[data-range-label]').textContent='已保存的区间研究';controls();}
    lastResult=result;$('[data-answer]').textContent=result.body;$('[data-meta]').textContent=`已保存的区间研究 · ${new Date(result.generatedAt).toLocaleString(uiLanguage())}`;$('[data-meta]').hidden=false;$('[data-save]').disabled=!onSave;renderEvents(result);status(`${result.events?.length||0} 条消息标记。${context?'点击开始可重新分析。':'重新分析需先加载原选区历史。'}`);
  },async runSelection(context){await initialized;if(busy)throw Error('已有 AI 任务正在运行，请完成或取消后再选择');if(!connectionReady){await refresh();if(!connectionReady)throw Error('请先在 AI 接入设置中连接可用模型');}prepareSelection(context);return run({includeOutline:false});},destroy(){localization.destroy();disposed=true;requests.close();refreshToken++;pollController?.abort();if(jobId)void aiRequest(`/jobs/${jobId}`,{method:'DELETE'}).catch(()=>{});root.replaceChildren();}};
}
