import test from 'node:test';
import assert from 'node:assert/strict';
import {alertText, chartLines, bindSystemShare} from '../prototype/chart-card.js';
import {readPriorities,nextWatchSort,sortWatchItems} from '../prototype/watch-sort.js';
test('local priority sorts independently, preserves manual order and rejects malformed levels',()=>{
  const priorities=readPriorities('[["a",1],["b",3],["c",8],["d","2"],null]');
  const items=['a','b','c','d'];
  assert.deepEqual([...priorities],[['a',1],['b',3]]);
  assert.equal(readPriorities('{').size,0);
  const desc=nextWatchSort(null,'priority'),asc=nextWatchSort(desc,'priority');
  const sort=s=>sortWatchItems(items,s,id=>priorities.get(id)||0);
  assert.deepEqual(sort(desc),['b','a','c','d']);
  assert.deepEqual(sort(asc),['c','d','a','b']);
  assert.deepEqual(sort(nextWatchSort(asc,'priority')),items);
});
test('message includes quote time and trigger, never copies account or private properties',()=>{
  const text=alertText({source:'DEMO',quoteTime:1704067200,price:42,target:40,notes:'private',alertId:'private'},{symbol:'EX',exchange:'TEST',name:'private'});
  assert.match(text,/EX · TEST/);assert.match(text,/2024-01-01 00:00:00 UTC/);assert.match(text,/42.*40/);assert.doesNotMatch(text,/private/);
});
test('only visible bars determine timestamps, replay excludes live delay, missing history blocks captures',()=>{
  const instance={replayMode:true,options:{asset:{symbol:'ABC'},sourceData:{source:{name:'Fixture'},delay:{label:'live delay'}},timeframe:'1h',notes:'private'},
    bars:[1,2,3].map(n=>({time:1704067200000+n*3600000,open:1,high:4,low:1,close:n})),chart:{getVisibleRange:()=>({from:1704074400000,to:1704078000000})}};
  const summary=chartLines(instance,'raw').join('\n');
  assert.match(summary,/02:00:00 UTC.*03:00:00 UTC/);assert.match(summary,/Vela/);assert.match(summary,/O 1   H 4   L 1   C 3/);assert.doesNotMatch(summary,/01:00:00|live delay|private/);
  instance.bars=[];assert.equal(chartLines(instance,'raw'),null);
});

test('system sharing is capability-gated and requires an explicit click',async()=>{
  const button={hidden:true},status={textContent:''},sent=[];
  const api={canShare:()=>false,share:async p=>{sent.push(p);throw Object.assign(new Error(),{name:'AbortError'});}};
  bindSystemShare(button,{text:'TEST'},status,api);
  assert.equal(button.hidden,true);
  api.canShare=()=>true;
  bindSystemShare(button,{text:'TEST'},status,api);
  assert.equal(button.hidden,false);assert.deepEqual(sent,[]);
  await button.onclick();assert.deepEqual(sent,[{text:'TEST'}]);assert.equal(status.textContent,'');assert.equal(button.disabled,false);
});

test('snapshot shows instrument precision without changing the bar or turning tiny quotes into zero',()=>{
  const last={time:1000,open:181.58201541205608,high:184,low:0.00001,close:183.38200015};
  const instance={options:{asset:{symbol:'X',decimals:2},sourceData:{source:{id:'test'}}},bars:[last],chart:{getVisibleRange:()=>({from:900,to:1100})}};
  assert.match(chartLines(instance,'raw')[3],/O 181.58   H 184.00   L 0.00001   C 183.38/);
  instance.options.asset.decimals=5;
  assert.match(chartLines(instance,'raw')[3],/O 181.58202/);
  assert.equal(last.open,181.58201541205608);
});
