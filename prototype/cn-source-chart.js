import {cnTime,price,precision,slot} from './cn-market.js';
import {action,node,line} from './cn-research-view.js';

const clamp=(x,a,b)=>Math.min(Math.max(x,a),b);
const hhmm=time=>cnTime(time).slice(11,16);

// One series at a time. X advances in exchange slots, never in the number of returned rows.
export function sourceChart({a,t,signal,series,colors:p}){
 const {seconds,bars}=series,span=seconds/60;
 const box=node('section','cn-source-chart'),canvas=node('canvas'),read=node('output'),levels=node('div','cn-bar-levels');
 const view=node('div','cn-bar-info');
 const home=action(t('回末柱','Last bar'),()=>select(bars.length-1),'','source-last');
 const zoom=action(t('放大','Zoom'),()=>{
   focus=!focus;focusStart=null;
   zoom.setAttribute('aria-pressed',String(focus));
   zoom.textContent=focus?t('全图','Fit'):t('放大','Zoom');
   update();
 },'','source-zoom');
 zoom.hidden=bars.length<=36;
 const clear=action(t('清除选价','Clear level'),()=>select(selected),'','source-clear');
 const actions=line(clear,zoom,home);
 view.append(read,actions);box.append(view,levels,canvas);
 canvas.setAttribute('role','slider');canvas.tabIndex=0;
 canvas.setAttribute('aria-label',t('独立行情，左右选柱，上下选价','Independent chart. Left or right for a bar, up or down for a level.'));
 canvas.setAttribute('aria-valuemin','1');canvas.setAttribute('aria-valuemax',String(bars.length));
 let focusStart=null,selected=bars.length-1,level=null,focus=false,release=null,geometry=null,raf=0;
 const indices=bars.map(b=>slot(b.time)/span);
 const c=canvas.getContext('2d'),last=indices.at(-1);
 const priceText=x=>price(x,a);
 function tick(text,x,y,ink,align='left',bold=false){
   c.fillStyle=ink;c.textAlign=align;c.textBaseline='middle';
   c.font=(bold?'600 ':'')+'11px ui-monospace, Menlo, monospace';c.fillText(text,x,y);
 }
 function draw(){
   raf=0;
   if(signal.aborted||!canvas.isConnected||!canvas.clientWidth)return;
   const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(3,devicePixelRatio||1);
   canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);c.setTransform(d,0,0,d,0,0);
   const axis=clamp(Math.max(...bars.map(b=>priceText(b.high).length))*7+12,53,95);
   const l=6,r=w-axis,top=18,bottom=h-28;
   const max=focus?35:Math.max(1,last);
   if(focus&&(focusStart==null||indices[selected]<focusStart||indices[selected]>focusStart+max)){
     focusStart=clamp(indices[selected]-13,0,Math.max(0,last-max));
   }
   const start=focus?focusStart:0;
   const end=start+max,dx=(r-l)/(max+1),x=i=>l+dx*(i-start+.5);
   const visible=bars.filter((_,i)=>indices[i]>=start&&indices[i]<=end);
   const hi=Math.max(...visible.map(b=>b.high)),lo=Math.min(...visible.map(b=>b.low));
   const pad=Math.max((hi-lo)*.11,2*10**(-precision(a))),cap=hi+pad,floor=lo-pad;
   const y=v=>top+(cap-v)/(cap-floor)*(bottom-top);
   const selectedBar=bars[selected],activeY=y(clamp(level??selectedBar.close,floor,cap));
   geometry={start,end,dx,l,r,top,bottom,floor,cap};
   c.lineWidth=1;
   const stroke=(color,x1,y1,x2,y2)=>{c.beginPath();c.strokeStyle=color;c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();};
   for(let i=0;i<5;i++){
     const v=cap-i*(cap-floor)/4;
     stroke(p.grid,l,y(v),r,y(v));if(Math.abs(y(v)-activeY)>15)tick(priceText(v),w-4,y(v),p.label,'right');
   }
   const midday=120/span;
   if(start<midday&&end>=midday){
     const xx=x(midday)-dx/2;
     c.setLineDash([3,4]);stroke(p.label,xx,top,xx,bottom);c.setLineDash([]);
     if(release==null||Math.abs(x(slot(release)/span)-xx)>72)tick(t('午休','Break'),xx<r-42?xx+4:xx-4,8,p.label,xx<r-42?'left':'right');
   }
   const body=clamp(dx*.64,.95,10);
   for(let i=0;i<bars.length;i++){
     if(indices[i]<start||indices[i]>end)continue;
     const b=bars[i],xx=x(indices[i]),v=Math.min(y(b.open),y(b.close));
     const color=b.close>b.open?p.up:b.close<b.open?p.down:p.label;
     stroke(color,xx,y(b.high),xx,y(b.low));
     c.fillStyle=color;c.fillRect(xx-body/2,v,body,Math.max(1,Math.abs(y(b.close)-y(b.open))));
   }
   const first=visible[0],tail=visible.at(-1);
   if(x(indices[selected])>l+72)tick(hhmm(first.time),l,h-12,p.label);
   if(visible.length>1&&x(indices[selected])<r-72)tick(hhmm(tail.time),r,h-12,p.label,'right');
   const news=bars.findIndex(b=>b.time===release);
   if(news>=0&&indices[news]>=start&&indices[news]<=end){
     const xx=x(indices[news]);
     const place=clamp(xx,l+23,r-23);
     c.fillStyle=p.bg;c.fillRect(place-25,0,50,15);
     tick(hhmm(release),place,8,p.line,'center',true);
     c.setLineDash([4,3]);stroke(p.line,xx,top,xx,bottom);c.setLineDash([]);
     c.fillStyle=p.line;c.beginPath();c.arc(xx,Math.max(top+2,y(bars[news].high)-8),4,0,2*Math.PI);c.fill();
   }
   const b=bars[selected],sx=x(indices[selected]),sy=activeY;
   const ink=level==null?p.ink:p.fast;
   c.setLineDash([3,4]);stroke(ink,l,sy,r,sy);stroke(ink,sx,top,sx,bottom);c.setLineDash([]);
   c.beginPath();c.arc(sx,sy,4,0,Math.PI*2);c.strokeStyle=ink;c.lineWidth=1.7;c.stroke();
   c.fillStyle=p.ink;c.fillRect(r,sy-10,axis,20);tick(priceText(level??b.close),w-4,sy,p.bg,'right',true);
   const pos=clamp(sx,l+24,r-24);
   c.fillStyle=p.ink;c.fillRect(pos-23,bottom+5,46,20);tick(hhmm(b.time),pos,bottom+15,p.bg,'center',true);
 }
 function update(){
   if(signal.aborted)return;
   const b=bars[selected],label=hhmm(b.time)+' → '+hhmm(b.time+seconds);
   read.textContent=label+'  '+(level==null?t('收 ','C '):t('选价 ','Level '))+priceText(level??b.close);
   levels.replaceChildren(...['open','high','low','close'].map((name,i)=>{
     const value=node('span');
     value.append(node('small','',t('开高低收'[i],'OHLC'[i])+' '),node('strong','',priceText(b[name])));
     return value;
   }));
   clear.hidden=level==null;home.disabled=selected===bars.length-1&&level==null;
   canvas.setAttribute('aria-valuenow',String(selected+1));canvas.setAttribute('aria-valuetext',read.textContent);
   if(!raf)raf=requestAnimationFrame(draw);
 }
 function select(i,v=null){
   selected=clamp(i,0,bars.length-1);level=v;update();
 }
 function move(e){
   if(!e.isPrimary||!geometry)return;
   const {start,dx,l,top,bottom,cap,floor}=geometry,rect=canvas.getBoundingClientRect();
   const idx=Math.floor((e.clientX-rect.left-l)/dx)+start;
   if(idx<start||idx>geometry.end)return;
   const i=indices.indexOf(idx);
   if(i<0)return;
   const value=cap-clamp((e.clientY-rect.top-top)/(bottom-top),0,1)*(cap-floor);
   select(i,Number(value.toFixed(precision(a))));
 }
 canvas.onpointerdown=e=>{if(e.isPrimary){canvas.setPointerCapture(e.pointerId);move(e);}};
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))move(e);};
 canvas.onkeydown=e=>{
   const keys={Home:0,End:bars.length-1,ArrowRight:selected+1,ArrowLeft:selected-1};
   if(Object.hasOwn(keys,e.key))select(keys[e.key]);
   else if(['ArrowDown','ArrowUp'].includes(e.key)&&geometry){
     const digits=precision(a),delta=(e.key==='ArrowUp'?1:-1)*10**(-digits);
     select(selected,Number(clamp((level??bars[selected].close)+delta,geometry.floor,geometry.cap).toFixed(digits)));
   }else if(e.key==='Enter')select(selected);
   else return;
   e.preventDefault();e.stopPropagation();
 };
 const resize=new ResizeObserver(()=>{if(!signal.aborted&&!raf)raf=requestAnimationFrame(draw);});
 resize.observe(canvas);signal.addEventListener('abort',()=>{resize.disconnect();cancelAnimationFrame(raf);},{once:true});
 update();
 return {box,selected:()=>bars[selected],point(time,mark=release){
   const i=bars.findIndex(b=>b.time===time);
   if(i>=0){release=mark;select(i);}
 }};
}
