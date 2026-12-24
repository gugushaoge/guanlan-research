// A picture is never part of the workspace context, history or job metadata.
export const MAX_CHART_DATA=2800000;
export function chartDestination(settings) {
  const provider=settings.provider, api=provider==='api';
  const model=settings[provider]?.model||'';
  const format=api?settings.api.format:'sse';
  const base=api?settings.api.baseUrl:'https://api.openai.com/v1';
  const suffix=format==='gemini'?'/models/'+encodeURIComponent(model)+':generateContent':
    format==='chat-completions'?'/chat/completions':'/responses';
  return {provider,model,format,url:base+suffix};
}

export function validateChartRequest(input,settings,revision) {
  const {chart,context}=input,expected=chartDestination(settings);
  if(!chart||input.test||context?.kind!=='chart-snapshot'||!expected.model||
     !revision||chart.revision!==revision||input.provider!==expected.provider||input.model!==expected.model||
     chart.url!==expected.url||chart.format!==expected.format)
    throw Error('接收方或设置已变化，请重新核对后发送。');
  const png=chart.png;
  if(typeof png!=='string'||png.length>MAX_CHART_DATA||!png.startsWith('data:image/png;base64,iVBORw0KGgo')||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(png.slice(22))||png.slice(22).length%4)
    throw Error('请重新截取较小的 PNG 图表。');
  return png;
}

export function modelBody(format,model,prompt,png){
  if(format==='gemini'){
    const parts=[{text:prompt}];
    if(png)parts.push({inlineData:{mimeType:'image/png',data:png.slice(22)}});
    return {contents:[{role:'user',parts}]};
  }
  if(format==='responses'||format==='sse'){
    const content=png?[{type:'input_text',text:prompt},{type:'input_image',image_url:png}]:prompt;
    return {model,input:[{role:'user',content}],store:false,stream:format==='sse'};
  }
  const content=png?[{type:'text',text:prompt},{type:'image_url',image_url:{url:png}}]:prompt;
  return {model,messages:[{role:'user',content}],stream:false};
}
