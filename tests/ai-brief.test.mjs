import test from 'node:test';
import assert from 'node:assert/strict';
import {buildResearchBrief,RESEARCH_OUTLINES} from '../prototype/ai-brief.js';
import {mountAIResearch} from '../prototype/ai-research.js';

test('the handoff contains only the current question and allowlisted chart metadata',()=>{
  const publicInstrument={
    symbol:'NASDAQ:AAPL',sourceId:'tradingview',timeframe:'1d',asOf:1797984000,
    name:'private instrument name',sourceName:'private provider name',url:'https://private.example.test',
    apiKey:'secret key',bars:[{close:314159}],token:'secret token',
  };
  const text=buildResearchBrief('核对 AAPL 的最近一项公告。',{
    instruments:[
      publicInstrument,publicInstrument,
      {symbol:'0700.HK',sourceId:'custom_ba3a5ca87b3a5449',sourceName:'private configuration',timeframe:'4h'},
      {symbol:'HTTPS://private.example.test',sourceId:'yahoo',timeframe:'1d'},
      {symbol:'MSFT',sourceId:'private source ID',timeframe:'private interval',asOf:'private date'},
    ],
    notes:'private note',observations:[{symbol:'SHOULDNOTAPPEAR'}],capturedAt:'private capture data',
  },{language:'zh-CN'});
  assert.equal(text,[
    '品种 · NASDAQ:AAPL  |  行情来源 · TradingView  |  K 线周期 · 1D  |  行情日期（UTC） · 2026-12-23',
    '品种 · 0700.HK  |  行情来源 · 自定义行情来源  |  K 线周期 · 4H',
    '品种 · MSFT',
    '',
    '研究问题',
    '核对 AAPL 的最近一项公告。',
  ].join('\n'));
});

test('range handoff uses selected metadata, and replay uses its UTC cutoff',()=>{
  const live={kind:'workspace',instruments:[{symbol:'MSFT',sourceId:'yahoo',asOf:1797984000}]};
  const selectionContext={
    selection:{symbol:'SPX',from:1797984000,to:1797987600,timeframe:'1h'},
    observations:[{symbol:'SPX',source:{id:'tradingview',symbol:'SP:SPX',url:'private URL'},bars:[314159]}],
    drawingId:'private drawing ID',
  };
  const text=buildResearchBrief('Question',live,{selectionContext,language:'zh-CN'});
  assert.match(text,/2026-12-23T[0-9:.]+Z → 2026-12-23T[0-9:.]+Z/);
  assert.match(text,/品种 · SP:SPX  \|  行情来源 · TradingView  \|  K 线周期 · 1H/);
  assert.doesNotMatch(text,/MSFT|314159|private|行情日期/);
  const replay=buildResearchBrief('Replay question',{...live,kind:'replay'},{language:'zh-CN'});
  assert.match(replay,/回放位置（UTC） · 2026-12-23T[0-9:.]+Z/);
});

class Element{
  value='';
  disabled=false;
  hidden=false;
  textContent='';
  dataset={};
  listeners=new Map();
  addEventListener(event,listener){this.listeners.set(event,listener);}
  fire(event){return this.listeners.get(event)?.();}
  replaceChildren(...children){this.value=children[0]?.value||'';}
  add(){}
  focus(){this.focused=true;}
  select(){this.selected=true;}
}

function mount(t,{clipboard=null,...options}={}){
  const nodes=new Map();
  const $=name=>{
    if(!nodes.has(name))nodes.set(name,new Element());
    return nodes.get(name);
  };
  const shadowRoot={
    querySelector:selector=>$(selector.slice(6,-1)),
    replaceChildren(){},
  };
  const restoreOption=Object.getOwnPropertyDescriptor(globalThis,'Option');
  const restoreClipboard=Object.getOwnPropertyDescriptor(globalThis.navigator,'clipboard');
  Object.defineProperty(globalThis,'Option',{configurable:true,value:class{
    constructor(text,value){this.text=text;this.value=value;}
  }});
  Object.defineProperty(globalThis.navigator,'clipboard',{configurable:true,value:clipboard});
  const calls=[];
  const settings={provider:'chatgpt',chatgpt:{model:'test-model'}};
  t.mock.method(globalThis,'fetch',async(url,request)=>{
    calls.push({url,method:request.method,body:request.body&&JSON.parse(request.body)});
    const result=url.endsWith('/settings')?{settings}:url.endsWith('/status')?
      {status:{available:true,authenticated:true,models:[]}}:request.method==='POST'?
      {job:{id:'research',state:'running'}}:
      {job:{state:'completed',result:{text:'Test response',provider:'chatgpt',model:'test-model',generatedAt:'2026-12-23T00:00:00Z'}}};
    return new Response(JSON.stringify({ok:true,...result}));
  });
  const panel=mountAIResearch({shadowRoot},options);
  t.after(()=>{
    panel.destroy();
    if(restoreOption)Object.defineProperty(globalThis,'Option',restoreOption);else delete globalThis.Option;
    if(restoreClipboard)Object.defineProperty(globalThis.navigator,'clipboard',restoreClipboard);else delete globalThis.navigator.clipboard;
  });
  return {panel,$,calls};
}

const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('preview and copy stay local and recheck the current chart before writing to the clipboard',async t=>{
  let symbol='AAPL',reads=0;
  const copies=[];
  const {$,calls}=mount(t,{
    clipboard:{async writeText(text){copies.push(text);}},
    getContext(){throw Error('Preview must never load market observations');},
    getBriefContext(){reads++;return {instruments:[{symbol,sourceId:'yahoo',timeframe:'1d'}]};},
  });
  await settle();
  assert.equal(reads,0);
  const initialRequests=calls.length;
  $('prompt').value='My current question';
  $('prepare-brief').fire('click');
  assert.equal(copies.length,0);
  assert.match($('brief-text').value,/AAPL/);

  symbol='TSLA';
  await $('copy-brief').fire('click');
  assert.equal(copies.length,0);
  assert.match($('brief-text').value,/TSLA/);
  assert.doesNotMatch($('brief-text').value,/AAPL/);
  await $('copy-brief').fire('click');
  assert.deepEqual(copies,[$('brief-text').value]);
  assert.equal(calls.length,initialRequests);

  $('prompt').value='Edited question';
  $('prompt').fire('input');
  assert.equal($('brief-preview').hidden,true);
  assert.equal($('brief-text').value,'');
});

test('range preview preserves the workspace draft and has a keyboard copy fallback',async t=>{
  const {panel,$}=mount(t,{
    getBriefContext(){throw Error('Selected range must not use workspace metadata');},
  });
  await settle();
  $('prompt').value='Unsubmitted workspace draft';
  panel.prepareSelection({selection:{symbol:'BTCUSDT',from:1797984000,to:1797987600,timeframe:'1h'}});
  $('prompt').value='My custom range question';
  $('prepare-brief').fire('click');
  assert.match($('brief-text').value,/BTCUSDT/);
  assert.match($('brief-text').value,/My custom range question/);
  await $('copy-brief').fire('click');
  assert.equal($('brief-text').selected,true);
  assert.equal($('brief-text').focused,true);
  $('clear-range').fire('click');
  assert.equal($('prompt').value,'Unsubmitted workspace draft');
  assert.equal($('brief-preview').hidden,true);
});

test('editing an outline preserves the question and adds instructions to a manual research request',async t=>{
  let saved;
  const {$,calls}=mount(t,{onSave:result=>{saved=result;}});
  await settle();
  $('prompt').value='My own question';
  for(const name of Object.keys(RESEARCH_OUTLINES)){
    $('outline').value=name;
    $('outline').fire('change');
    assert.equal($('outline-editor').hidden,false);
    assert.ok($('outline-text').value.length>0);
  }
  $('outline-text').value='My edited outline';
  $('outline-text').fire('input');
  $('outline').value='fact-check';
  $('outline').fire('change');
  $('outline').value='post-market';
  $('outline').fire('change');
  assert.equal($('outline-text').value,'My edited outline');
  assert.equal($('prompt').value,'My own question');
  $('prepare-brief').fire('click');
  assert.doesNotMatch($('brief-text').value,/My edited outline/);

  await $('run').fire('click');
  await $('save').fire('click');
  const submission=calls.find(request=>request.method==='POST');
  assert.equal(submission.body.prompt,'My own question\n\nMy edited outline');
  assert.equal(saved.question,'My own question');
});
