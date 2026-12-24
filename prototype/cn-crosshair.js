import {cnTime,percent,price,precision,slot,tickSize} from './cn-market.js';

const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
function timeAt(state,g,index){
 if(state.tf!=='1m')return state.bars[g.start+index]?.time;
 const seconds=(index<120?570+index:780+index-120)*60;
 return Date.parse(state.s.day+'T00:00:00+08:00')/1000+seconds;
}
export function coordinate(state,g,x,y){
 if(!g||g.unit<=0||g.bottom<=g.top||!state?.s||!state.bars?.length||![x,y].every(Number.isFinite))return null;
 const index=clamp(Math.floor((x-g.l)/g.unit),0,g.count-1);
 const value=g.max-clamp((y-g.top)/(g.bottom-g.top),0,1)*(g.max-g.min);
 return {time:timeAt(state,g,index),value:Number(value.toFixed(precision(state.asset)))};
}
function location(state,g,point){
 const n=state.tf==='1m'?slot(point.time):state.bars.findIndex(b=>b.time===point.time)-g.start;
 if(n==null||n<0||n>=g.count)return null;
 return {n,x:g.l+(n+.5)*g.unit,y:g.top+(g.max-point.value)/(g.max-g.min)*(g.bottom-g.top)};
}
function stroke(c,x,y,r,b,color){
 c.beginPath();c.setLineDash([4,4]);c.strokeStyle=color;c.moveTo(x,y);c.lineTo(r,b);c.stroke();c.setLineDash([]);
}
function label(c,value,x,y,bg,fg,width){
 c.font='600 11.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
 const w=Math.ceil(c.measureText(value).width)+12;
 const left=clamp(x-w/2,0,width-w);
 c.fillStyle=bg;c.fillRect(left,y-10,w,20);c.textAlign='center';c.textBaseline='middle';c.fillStyle=fg;
 c.fillText(value,left+w/2,y);
}
// Only the screen path uses these guides. They never participate in price scaling or export.
export function mountCrosshair(get,t,{state,draw,note,clearPin,alert}){
 const canvas=get('chart'),button=get('free'),control=get('cursor-alert'),summary=get('cursor-read');
 let enabled=false,point=null,locked=false,pointer=null;
 const geometry=()=>state().geometry;
 function show(){
   button.setAttribute('aria-pressed',String(enabled));
   canvas.dataset.free=String(enabled);
   get('guide').hidden=!enabled;
   control.disabled=!point;
   summary.textContent=point?cnTime(point.time).slice(5,16).replace('T',' ')+t('  参考价 ','  Level ')+price(point.value,state().asset)+
     (locked?t(' · 已定点',' · Pinned'):''):t('在图中拖动选价，松手定点','Drag on the chart to pin a price');
 }
 function reset(){
   enabled=false;point=null;pointer=null;locked=false;show();
 }
 function start(){
   if(enabled){reset();draw();return;}
   if(canvas.hidden||!geometry())return note(t('等图表就绪后再定位。','Wait for the chart.'));
   if(get('measure').getAttribute('aria-pressed')==='true')get('clear-measure').click();
   clearPin();enabled=true;show();canvas.focus({preventScroll:true});draw();
 }
 function move(e){
   if(!enabled||!e.isPrimary||locked&&pointer===null||e.pointerType==='touch'&&pointer===null)return;
   const rect=canvas.getBoundingClientRect();
   point=coordinate(state(),geometry(),e.clientX-rect.left,e.clientY-rect.top);
   show();draw();
 }
 function end(e){
   if(!enabled||pointer!==e.pointerId)return;
   move(e);pointer=null;locked=!!point;show();draw();
 }
 button.onclick=start;control.onclick=()=>{if(enabled&&point)alert(point.value);};
 canvas.onpointerdown=e=>{
   if(!enabled||!e.isPrimary||e.button!==0)return;
   pointer=e.pointerId;locked=false;
   canvas.setPointerCapture?.(pointer);
   move(e);
 };
 canvas.onpointerup=end;
 canvas.onpointercancel=()=>{pointer=null;locked=!!point;show();};
 show();
 return {
  reset,move,active:()=>enabled,value:()=>enabled?point?.value:null,
  keyboard(e){
   if(!enabled||!geometry()||!['Escape','Enter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(e.key))return false;
   e.preventDefault();e.stopPropagation();
   if(e.key==='Escape'){reset();draw();return true;}
   const g=geometry(),st=state(),last=st.bars.at(-1);
   if(!point)point={time:last.time,value:last.close};
   const prev=location(st,g,point);
   if(!prev)return true;
   const jump=e.shiftKey?10:1;
   let index=prev.n;
   if(e.key==='Home')index=0;
   if(e.key==='End')index=g.count-1;
   if(e.key==='ArrowRight')index+=jump;
   if(e.key==='ArrowLeft')index-=jump;
   point.time=timeAt(st,g,clamp(index,0,g.count-1));
   const delta=(e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0)*jump*tickSize(st.asset);
   point.value=Number(clamp(point.value+delta,g.min,g.max).toFixed(precision(st.asset)));
   locked=e.key==='Enter'?!locked:true;show();draw();return true;
  },
  x(g){return enabled&&point&&g?location(state(),g,point)?.x??null:null;},
  paint(g,cost){
   drawGuide(canvas,state(),g,enabled?point:null,cost);
  }
 };
}

export function drawGuide(canvas,st,g,point,cost=null){
 if(!g||!cost&&!point)return;
 const p=st.colors,c=canvas.getContext('2d'),width=canvas.clientWidth;
 c.save();c.lineWidth=1;
 if(cost&&cost>=g.min&&cost<=g.max){
   const y=g.top+(g.max-cost)/(g.max-g.min)*(g.bottom-g.top);
   stroke(c,g.l,y,g.r,y,p.fast);
   label(c,t('成本 ','Cost ')+String(cost),g.l+47,y,p.fast,'#131e28',width);
 }
 if(point){
   const loc=location(st,g,point);
   if(loc){
     const {x,y}=loc;
     stroke(c,x,g.top,x,canvas.clientHeight-22,p.label);
     stroke(c,g.l,y,g.r,y,p.label);
     c.beginPath();c.arc(x,y,5,0,Math.PI*2);c.lineWidth=2;c.strokeStyle=p.fast;c.stroke();c.lineWidth=1;
     const stamp=cnTime(point.time);
     label(c,st.tf==='1m'?stamp.slice(11,16):stamp.slice(5,16).replace('T',' '),x,canvas.clientHeight-11,p.grid,p.ink,width);
     // Cover nearby ticks before drawing the guide badges. Respect each axis' units.
     c.fillStyle=p.bg;c.fillRect(g.r,y-16,width-g.r,32);
     if(st.tf==='1m'&&st.s.valid){
       c.fillRect(0,y-16,g.l,32);
       label(c,price(point.value,st.asset),g.l/2,y,p.line,p.bg,width);
       label(c,percent((point.value/st.s.previous-1)*100),(width+g.r)/2,y,p.grid,p.ink,width);
     }else label(c,price(point.value,st.asset),(width+g.r)/2,y,p.line,p.bg,width);
   }
 }
 c.restore();
}
