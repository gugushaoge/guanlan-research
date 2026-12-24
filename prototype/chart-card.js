// Local exports only. Never read the screen, the AI configuration or the user's notes.
import {translateText as t} from './i18n.js';

const plain = value => String(value ?? '').replace(/[\r\n\t]+/g,' ').trim().slice(0,100);
function stamp(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 253402300799) return '—';
  return new Date(seconds * 1000).toISOString().slice(0,19).replace('T',' ') + ' UTC';
}

export function alertText(event, asset) {
  const condition = ({cross:'穿越', above:'达到或高于', below:'达到或低于'})[event.condition];
  return [
    [t('价格警报'), plain(asset?.symbol || event.asset), plain(asset?.exchange)].filter(Boolean).join(' · '),
    [t('触发价'), event.price, condition && t(condition), event.target].filter(v=>v!=null).join(' '),
    [t('报价时间'), stamp(event.quoteTime), plain(event.source), plain(event.delay)].filter(Boolean).join(' · ')
  ].join('\n');
}

// Format the human-readable summary only. Never round a positive sub-tick price to zero.
function printedPrice(value, decimals) {
  if(!Number.isInteger(decimals)||decimals<0||decimals>12)return String(value);
  const text=value.toFixed(decimals);
  return Number(text)===0 && value!==0 ? String(value) : text;
}

export function chartLines(instance, basis) {
  const {asset, sourceData:data, timeframe, comparisons=[]}=instance.options;
  const src=data?.source, span=instance.chart.getVisibleRange();
  if(!src || !asset || !instance.bars?.length || !span) return null;
  // Vela uses milliseconds, while the source and replay data use seconds.
  const bars=instance.bars.filter(b=>b.time>=span.from && b.time<=span.to);
  if(!bars.length) return null;
  const first=bars[0], last=bars.at(-1);
  const title=[asset.symbol,asset.exchange,timeframe,instance.replayMode?t('回放中'):''].filter(Boolean).map(plain).join(' · ');
  const detail=[src.name||src.id,src.symbol,basis,src.priceBasis?.anchorDate,
    instance.replayMode?'':data.error?t('刷新失败 · 历史缓存'):data.delay?.label||t('延迟未知')].filter(Boolean).map(plain).join(' · ');
  const period=t('可见 K 线起始时间')+'  '+stamp(first.time/1000)+' → '+stamp(last.time/1000);
  const lines=[title,detail,period];
  if([last.open,last.high,last.low,last.close].every(Number.isFinite)){
    const prices=['open','high','low','close'].map((key,i)=>'OHLC'[i]+' '+printedPrice(last[key],asset.decimals));
    lines.push(t('最后一根可见 K 线')+'  '+prices.join('   '));
  }
  for(const item of comparisons) {
    lines.push([t('叠加比较'),item.asset?.symbol,item.sourceData?.source?.name||t('等待行情')].map(plain).join(' · '));
  }
  lines.push('Guanlan   /   Vela · https://velacharts.dev');
  return lines;
}

export async function renderChartCard(instance, lines, colors) {
  const url=instance.chart.renderer.screenshot();
  if(!url?.startsWith('data:image/png')) throw Error('PNG');
  const chart=new Image();
  chart.src=url;
  await chart.decode();
  const canvas=document.createElement('canvas');
  const width=Math.min(3600,Math.max(960,chart.naturalWidth),Math.round(4800*chart.naturalWidth/chart.naturalHeight));
  const height=Math.round(chart.naturalHeight*width/chart.naturalWidth);
  const font=Math.max(17,Math.round(width/53)), step=Math.round(font*1.55);
  const top=step*(lines.length-1)+font*2;
  canvas.width=width;
  canvas.height=top+height+step*2;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=colors.background;
  ctx.fillRect(0,0,width,canvas.height);
  ctx.drawImage(chart,0,top,width,height);
  ctx.fillStyle=colors.accent;
  ctx.fillRect(font,step,4,step);
  lines.forEach((line,i)=>{
    const footer=i===lines.length-1;
    ctx.font=(i===0?'600 ':'400 ')+(i===0?font*1.3:font)+'px system-ui';
    ctx.fillStyle=footer?colors.accent:colors.text;
    ctx.fillText(line,i===0?font*1.8:font,footer?canvas.height-step*.75:step*(i+1.7),width-font*3);
  });
  return canvas;
}

// Use only a user-initiated system picker. Cancelling never triggers a fallback send.
export function bindSystemShare(button, payload, status, api=globalThis.navigator) {
  if(!button || typeof api?.share!=='function')return;
  try{if(!api.canShare?.(payload))return;}catch{return;}
  button.hidden=false;
  button.onclick=async()=>{
    button.disabled=true;
    try {await api.share(payload);}
    catch(error){if(error.name!=='AbortError')status.textContent=t('无法打开系统分享，请使用复制。');}
    finally {button.disabled=false;}
  };
}

export function showChartCard(instance,lines,colors,host,onAsk) {
  const status=host.querySelector('[role=status]');
  const message=host.querySelector('textarea');
  message.value=lines.join('\n');
  const copy=host.querySelector('[data-copy-png]'), download=host.querySelector('a');
  let disposed=false, href;
  const fail=()=>{if(!disposed)status.textContent=t('图像不可用，可复制下方文字。');};
  renderChartCard(instance,lines,colors).then(canvas=>{
    if(disposed)return;
    host.querySelector('.snapshot-media').append(canvas);
    const ask=host.querySelector('[data-card-ask]');
    if(ask&&onAsk){ask.disabled=false;ask.onclick=()=>{if(!disposed)onAsk(canvas);};}
    canvas.toBlob(blob=>{
      if(disposed)return;
      if(!blob){fail();return;}
      href=URL.createObjectURL(blob);
      download.href=href;
      download.hidden=false;
      status.textContent='';
      copy.disabled=false;
      if(typeof File==='function'){
        const file=new File([blob],download.download,{type:'image/png'});
        bindSystemShare(host.querySelector('[data-share-chart]'),{files:[file]},status);
      }
      copy.onclick=async()=>{
        try {
          const item={'image/png':blob,'text/plain':new Blob([message.value],{type:'text/plain'})};
          await navigator.clipboard.write([new ClipboardItem(item)]);
          if(!disposed) status.textContent=t('已复制图表和摘要。');
        } catch {
          if(!disposed) status.textContent=t('无法复制图片，请保存 PNG。');
        }
      };
    },'image/png');
  }).catch(fail);
  host.querySelector('[data-copy-summary]').onclick=async()=>{
    try {
      await navigator.clipboard.writeText(message.value);
      if(!disposed)status.textContent=t('文字已复制。');
    } catch {
      if(disposed)return;
      message.select();
      status.textContent=t('请使用系统复制快捷键复制选中的文本。');
    }
  };
  return ()=>{disposed=true;if(href)URL.revokeObjectURL(href);host.replaceChildren();};
}
