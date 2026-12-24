import {cnTime,minuteLandmarks,percent,price,slot} from './cn-market.js';
import {relativeText} from './cn-tools.js';
import {plot} from './cn-plot.js';

export function replayView(t,icon){
 const command=(id,z,e,ic)=>`<button id="cn-replay-${id}" type="button" title="${t(z,e)}" aria-label="${t(z,e)}">${icon(ic)}</button>`;
 return `<dialog id="cn-replayer" aria-labelledby="cn-replay-title">
   <header><strong id="cn-replay-title">${t('分时回放 · 非实时','Replay · Historical')}</strong><span id="cn-replay-asset"></span>${command('exit','关闭回放','Close replay','cross')}</header>
   <div class="cn-replay-summary"><b id="cn-replay-clock"></b><strong id="cn-replay-price"></strong><span id="cn-replay-change"></span><span id="cn-replay-count"></span></div>
   <div id="cn-replay-range"></div><div id="cn-replay-compare" hidden></div>
   <div class="cn-play-stage"><canvas id="cn-replay-canvas" role="img"></canvas></div>
   <input id="cn-replay-slider" type="range" min="0" max="239" step="1" value="0" aria-label="${t('回放分钟','Replay minute')}">
   <div class="cn-play-controls">
     ${command('prev','上一分钟','Previous minute','previous')}<button id="cn-replay-play" class="cn-primary"></button>${command('next','下一分钟','Next minute','next')}
     <select id="cn-replay-speed" aria-label="${t('回放速度','Playback speed')}">${[1,5,15].map(v=>`<option value="${v}" ${v===5?'selected':''}>${v} ${t('根/秒','bars/s')}</option>`).join('')}</select>
     <button id="cn-replay-overlay" hidden aria-pressed="true">${t('对比','Compare')}</button>
     <button id="cn-replay-start">${t('开盘','Open')}</button><button id="cn-replay-break">${t('午收','Noon')}</button><button id="cn-replay-end">${t('收盘','Close')}</button>
     <button id="cn-replay-locate">${t('在主图定位','Locate on chart')} ${icon('arrow')}</button>
   </div>
   <small id="cn-replay-info"></small>
  </dialog>`;
}

// Only the prefix is handed to the renderer. Both axes, observed high and low,
// visible benchmark, intraday average and volume are computed from that prefix.
export function replayFrame(bars,index,previous,benchmark=null){
 if(!Number.isInteger(index)||index<0||index>=bars.length||!Number.isFinite(previous)||previous<=0)return null;
 const rows=bars.slice(0,index+1),last=rows.at(-1);
 const compare=benchmark?{
   symbol:benchmark.symbol,previous:benchmark.previous,until:Math.min(benchmark.until,last.time+60),
   points:benchmark.points.filter(([time])=>time<=last.time)
 }:null;
 return {rows,last,compare,change:(last.close/previous-1)*100,
   high:Math.max(...rows.map(b=>b.high)),low:Math.min(...rows.map(b=>b.low))};
}

export function mountReplay(get,t,colors,onLocate){
 const n=k=>get('replay-'+k),put=(k,v)=>{n(k).textContent=v;};
 const modal=get('replayer'),slider=n('slider'),canvas=n('canvas');
 let state=null,timer=0,index=0;
 function paint(){
  if(!modal.open||!state)return;
  const {bars,s,compare,ma,volume}=state;
  const frame=replayFrame(bars,index,s.previous,n('overlay').getAttribute('aria-pressed')==='true'?compare:null);
  if(!frame)return;
  const b=frame.last,clock=cnTime(b.time).slice(11,16)+' → '+cnTime(b.time+60).slice(11,16);
  put('clock',clock);put('price',price(b.close,s.asset));put('change',percent(frame.change));
  for(const k of ['price','change'])n(k).dataset.move=frame.change>0?'up':frame.change<0?'down':'';
  put('count',(index+1)+' / '+bars.length);
  put('range',t('截至此刻   高 ','So far   H ')+price(frame.high,s.asset)+t('   低 ','   L ')+price(frame.low,s.asset)+
    t('    本分钟开 ','    Minute O ')+price(b.open,s.asset)+t('   收 ','   C ')+price(b.close,s.asset));
  n('compare').hidden=!frame.compare;
  put('compare',relativeText(b,s.previous,frame.compare,t));
  const {width,height}=canvas.parentElement.getBoundingClientRect();
  plot(canvas,{asset:s.asset,tf:'1m',bars:frame.rows,previous:s.previous,p:colors(),compare:frame.compare,ma,volume,english:t(false,true)},width,height,Math.min(devicePixelRatio||1,3));
  slider.value=String(index);slider.setAttribute('aria-valuetext',clock);
  canvas.setAttribute('aria-label',n('asset').textContent+' '+clock+' '+price(b.close,s.asset)+' '+n('range').textContent);
  n('prev').disabled=index===0;n('next').disabled=index===bars.length-1;
  put('play',timer?t('暂停','Pause'):index===bars.length-1?t('重播','Replay'):t('播放','Play'));
 }
 function pause(){clearTimeout(timer);timer=0;}
 function seek(i){
  if(!state)return;
  pause();index=Math.max(0,Math.min(state.bars.length-1,i));paint();
 }
 function next(){
  if(!modal.open||document.hidden||!state||index>=state.bars.length-1){pause();paint();return;}
  timer=setTimeout(()=>{index++;next();},1000/Number(n('speed').value));paint();
 }
 n('play').onclick=()=>{
   if(timer){pause();paint();return;}
   if(index===state.bars.length-1)index=0;
   next();
 };
 slider.oninput=()=>seek(slider.valueAsNumber);
 n('prev').onclick=()=>seek(index-1);n('next').onclick=()=>seek(index+1);
 n('start').onclick=()=>seek(0);n('break').onclick=()=>seek(119);n('end').onclick=()=>seek(239);
 n('overlay').onclick=()=>{
   n('overlay').setAttribute('aria-pressed',String(n('overlay').getAttribute('aria-pressed')!=='true'));paint();
 };
 n('speed').onchange=()=>{if(timer){pause();next();}};
 function close(){
   pause();state=null;if(modal.open)modal.close();
   for(const k of ['asset','info','range','compare','clock','price','change','count'])put(k,'');
   canvas.width=1;canvas.height=1;canvas.removeAttribute('aria-label');
 }
 n('exit').onclick=close;
 n('locate').onclick=()=>{
   const {s,bars}=state,bar=bars[index];close();onLocate(s,bar);
 };
 modal.addEventListener('cancel',e=>{e.preventDefault();close();});
 const hidden=()=>{if(document.hidden&&timer){pause();paint();}};
 document.addEventListener('visibilitychange',hidden);
 const observer=new ResizeObserver(paint);observer.observe(canvas.parentElement);
 return {
   open(values){
     if(modal.open||!minuteLandmarks(values.s,values.bars))return;
     state=values;
     n('overlay').hidden=!values.compare;n('overlay').setAttribute('aria-pressed','true');
     index=values.bars.findIndex(row=>slot(row.time)===values.pinned?.index);
     if(index<0)index=0;
     put('asset',values.name+'   ·   '+values.s.day);
     put('info',t('东方财富 · 北京时间 · 仅回放已核对的收盘数据。午休跳过，不触发提醒或 AI。','Eastmoney · UTC+8 · Verified closed session. Lunch skipped. No alerts or AI.'));
     modal.showModal();modal.scrollTop=0;paint();slider.focus({preventScroll:true});
   },
   close,destroy(){close();observer.disconnect();document.removeEventListener('visibilitychange',hidden);}
 };
}
