import test from 'node:test';
import assert from 'node:assert/strict';
import {modelBody,validateChartRequest,chartDestination,MAX_CHART_DATA} from '../prototype/chart-vision.js';
import {createMobileAI} from '../prototype/mobile-ai.js';

const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAwMCAO+iSfsAAAAASUVORK5CYII=';
const s={provider:'api',api:{baseUrl:'http://127.0.0.1:9911/v1',format:'responses',model:'chart-demo'}};
const request=(revision='A')=>({provider:'api',model:'chart-demo',chart:{...chartDestination(s),png,revision},context:{kind:'chart-snapshot',summary:'TEST · 1H'},prompt:'TEST?'});
test('chart submission pins destination, provider, model and configuration and bounds PNG',()=>{
 const input=request();assert.equal(validateChartRequest(input,s,'A'),png);
 for(const item of [{...input,model:'changed'},{...input,provider:'chatgpt'},{...input,test:true},
   {...input,context:{kind:'chart-range'}},...[
    {revision:'B'},{url:'http://localhost/other'},{format:'gemini'},{png:'https://example.com'},
    {png:png+'x'.repeat(MAX_CHART_DATA)},{png:null}
   ].map(patch=>({...input,chart:{...input.chart,...patch}}))])assert.throws(()=>validateChartRequest(item,s,'A'));
});
test('only explicit chart payloads include an image, also in streaming requests',()=>{
 for(const format of ['gemini','responses','chat-completions','sse']){
  const msg=modelBody(format,'v','ask',png);
  assert.ok(JSON.stringify(msg).includes(png.slice(22)));
  assert.ok(!JSON.stringify(modelBody(format,'v','ask')).includes('image'));
  if(format==='sse')assert.equal(msg.stream,true);
 }
});
test('settings change blocks an older preview and chart requests reject redirects',async t=>{
 let state,calls=0;
 const storage={getItem:()=>state,setItem:(_,v)=>{state=v;}};
 const ai=createMobileAI({storage,chatgpt:{close(){}},flush:async()=>{},owner:()=>1,fetcher:async(url,opts)=>{
  calls++;assert.equal(opts.redirect,'error');assert.equal(url,chartDestination(s).url);
  return new Response('{"output_text":"ok"}');
 }});
 t.after(()=>ai.close());
 await ai.save({...s,api:{...s.api,clearKey:true}});
 const first=await ai.request('/api/ai/settings');
 await ai.save({timeoutSeconds:45});
 await assert.rejects(ai.start(request(first.chartRevision)));
 assert.equal(calls,0);
 const {chartRevision}=await ai.request('/api/ai/settings');
 const j=await ai.start(request(chartRevision));
 const done=await ai.wait(j.id);
 assert.equal(done.state,'completed');
 assert.ok(!JSON.stringify(done).includes('base64'));assert.equal(calls,1);
});
