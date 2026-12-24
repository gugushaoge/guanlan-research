import {precision,price,tickSize} from './cn-market.js';

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function dailyPlot(canvas,series,asset,p,t,signal,select,initial=null){
 const rows=[...series.bars,...series.gaps].sort((a,b)=>a.day.localeCompare(b.day));
 const last=rows.indexOf(series.bars.at(-1));
 const firstDay=rows.findIndex(row=>row.day===initial&&row.close!=null);
 let i=firstDay>=0?firstDay:last,free=null,levels=[],geo=null,eventMark=null;
 const px=v=>price(v,asset);
 const tick=tickSize(asset);
 const coords=()=>canvas.getBoundingClientRect();
 const font='system-ui, -apple-system, sans-serif';
 const label=(c,str,x,y,color,align='left',size=11)=>{
  c.fillStyle=color;c.font='500 '+size+'px '+font;c.textAlign=align;c.textBaseline='middle';c.fillText(str,x,y);
 };
 const segment=(c,x1,y1,x2,y2,color,w=1,dash=[])=>{
  c.beginPath();c.setLineDash(dash);c.moveTo(x1,y1);c.lineTo(x2,y2);
  c.lineWidth=w;c.strokeStyle=color;c.stroke();c.setLineDash([]);
 };
 function draw(){
  if(signal.aborted)return;
  const box=coords(),w=Math.floor(box.width),h=Math.floor(box.height);
  if(w<80||h<90)return;
  const ratio=Math.min(window.devicePixelRatio||1,3);
  if(canvas.width!==Math.round(w*ratio))canvas.width=Math.round(w*ratio);
  if(canvas.height!==Math.round(h*ratio))canvas.height=Math.round(h*ratio);
  const c=canvas.getContext('2d');
  c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,w,h);
  const bar=rows[i],low=Math.min(...series.bars.map(b=>b.low)),high=Math.max(...series.bars.map(b=>b.high));
  const pad=Math.max((high-low)*.11,3*tick),top=13,bottom=h*.69,floor=Math.max(tick,low-pad),ceil=high+pad;
  const gutter=Math.max(56,px(ceil).length*7.6+8),width=w-gutter,step=width/rows.length;
  const x=index=>step*(index+.5),y=v=>top+(bottom-top)*(ceil-v)/(ceil-floor);
  const amountTop=bottom+20,base=h-21,peak=Math.max(...series.bars.map(r=>r.amount||0));
  geo={step,top,bottom,ceil,floor};
  c.fillStyle=p.shade;c.fillRect(i*step,top,step,base-top);
  const point=Number.isFinite(free)?clamp(free,floor,ceil):bar.close;
  for(let m=0;m<=4;m++){
   const v=ceil-m*(ceil-floor)/4;
   segment(c,0,y(v),width,y(v),p.grid);
   if(point==null||Math.abs(y(v)-y(point))>16)label(c,px(v),w-2,y(v),p.label,'right',w<360?10:12);
  }
  segment(c,0,base,width,base,p.grid);
  label(c,t('额 · 亿','CNY 100M'),w-2,amountTop-3,p.label,'right');
  if(peak)label(c,peak.toLocaleString('en-US',{maximumFractionDigits:1}),w-2,amountTop+13,p.label,'right');
  rows.forEach((b,k)=>{
   const mid=x(k),bw=Math.max(1,step*.63);
   if(b.close==null){
    c.globalAlpha=.10;c.fillStyle=b.stopped?p.label:p.line;c.fillRect(mid-step*.48,top,step*.96,base-top);c.globalAlpha=1;
    label(c,b.stopped?'Ⅱ':'?',mid,bottom+9,p.label,'center',Math.min(11,step+2));return;
   }
   const tone=b.close>b.open?p.up:b.close<b.open?p.down:p.label;
   segment(c,mid,y(b.low),mid,y(b.high),tone,1.1);
   c.fillStyle=tone;c.fillRect(mid-bw/2,y(Math.max(b.open,b.close)),bw,Math.max(1,Math.abs(y(b.open)-y(b.close))));
   if(peak&&b.amount){
    const size=b.amount/peak*(base-amountTop);
    c.globalAlpha=k===i?1:.68;c.fillRect(mid-bw/2,base-size,bw,size);c.globalAlpha=1;
   }
  });
  for(const [key,color] of [['ma5',p.line],['ma20',p.bg==='#ffffff'?'#ad6504':'#ecb463']]){
   let prev=null;
   rows.forEach((row,k)=>{
    if(prev!=null&&row[key]!=null)segment(c,x(k-1),y(prev),x(k),y(row[key]),color,1.35);
    prev=row[key];
   });
  }
  for(const level of levels){
   if(level.price<floor||level.price>ceil)continue;
   segment(c,0,y(level.price),width,y(level.price),level.color,1.5,[6,4]);
  }
  segment(c,x(i),top,x(i),base,p.label,1,[3,3]);
  if(eventMark){
   eventMark.x=x(eventMark.index);eventMark.y=bottom+9;
   c.beginPath();c.arc(eventMark.x,eventMark.y,7,0,Math.PI*2);c.fillStyle=p.line;c.fill();
   label(c,'N',eventMark.x,eventMark.y+.5,p.bg,'center',10);
  }
  if(point!=null){
   const py=y(point);
   segment(c,0,py,width,py,p.label,1,[4,3]);
   c.fillStyle=p.ink;c.fillRect(width,py-9,gutter,18);
   label(c,px(point),w-4,py,p.bg,'right',w<340?10:12);
  }
  const dateX=clamp(x(i),25,width-25);
  if(dateX>65)label(c,rows[0].day.slice(5),0,h-7,p.label);
  if(width-dateX>65)label(c,rows.at(-1).day.slice(5),width,h-7,p.label,'right');
  label(c,bar.day.slice(5),dateX,h-7,p.ink,'center',12);
  canvas.setAttribute('aria-valuenow',String(i+1));
  canvas.setAttribute('aria-valuetext',[bar.day,bar.close!=null?t('收盘 ','Close ')+px(bar.close):t('无行情','No quote'),free!=null?t('指针 ','Pointer ')+px(point):''].filter(Boolean).join(' · '));
  select(bar,free==null?null:point,i===last&&free==null,levels.filter(l=>l.price>ceil||l.price<floor));
 }
 function pick(e){
  if(!geo)return;
  const rect=coords(),{top,bottom,ceil,floor,step}=geo;
  const next=clamp(Math.floor((e.clientX-rect.left)/step),0,rows.length-1),dy=e.clientY-rect.top;
  const point=dy>bottom+3?null:Number((ceil-clamp((dy-top)/(bottom-top),0,1)*(ceil-floor)).toFixed(precision(asset)));
  if(i===next&&point===free)return;
  i=next;free=point;draw();
 }
 const pointer=e=>{
  if(!e.isPrimary||e.button!==0)return;
  const box=coords();
  if(eventMark&&Math.hypot(e.clientX-box.left-eventMark.x,e.clientY-box.top-eventMark.y)<=10){eventMark.open();return;}
  canvas.setPointerCapture(e.pointerId);pick(e);
 };
 canvas.addEventListener('pointerdown',pointer,{signal});
 canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||canvas.hasPointerCapture(e.pointerId))pick(e);},{signal});
 canvas.addEventListener('keydown',e=>{
  if(!geo)return;
  const opts={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:last};
  if(Object.hasOwn(opts,e.key)){i=clamp(opts[e.key],0,rows.length-1);free=null;}
  else if(['ArrowUp','ArrowDown'].includes(e.key)){
   const mid=free??rows[i].close??(geo.floor+geo.ceil)/2;
   free=Number(clamp(mid+(e.key==='ArrowUp'?tick:-tick),geo.floor,geo.ceil).toFixed(precision(asset)));
  }else return;
  e.preventDefault();e.stopPropagation();draw();
 },{signal});
 canvas.tabIndex=0;canvas.setAttribute('role','slider');canvas.setAttribute('aria-valuemin','1');canvas.setAttribute('aria-valuemax',String(rows.length));
 canvas.setAttribute('aria-label',t('日线，左右选日，上下选价，End 回末根','Daily bars. Left/right for date, up/down for price. End for last bar.'));
 const obs=new ResizeObserver(draw);obs.observe(canvas);
 signal.addEventListener('abort',()=>obs.disconnect(),{once:true});
 draw();
 return {reset(){i=last;free=null;draw();},levels(next){levels=next;draw();},
  news(day,open){const index=rows.findIndex(b=>b.day===day&&b.close!=null);if(index<0)return;eventMark={index,open};draw();}};
}
