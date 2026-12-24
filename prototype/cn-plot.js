import {formatAmount,measurement,measureText,relativeText} from './cn-tools.js';
import {cnTime,price as formatPrice,precision,percent,slot,minuteMean,compactNumber} from './cn-market.js';

export function palette(light,inverted=false){
 const theme=light?{bg:'#ffffff',ink:'#162439',label:'#4c5c73',grid:'#e4eaf1',line:'#2a64c7',shade:'rgba(53,113,205,.15)',up:'#b62540',down:'#076a51'}
   :{bg:'#0d151e',ink:'#e7eef7',label:'#94a6ba',grid:'#202d3b',line:'#7cb3ff',shade:'rgba(106,161,246,.16)',up:'#ff6d76',down:'#35c397'};
 if(inverted)[theme.up,theme.down]=[theme.down,theme.up];
 return {...theme,fast:light?'#905400':'#f1b966',slow:light?'#7156c8':'#b39bf7'};
}
const font='-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
function text(ctx,value,x,y,color,size=12,weight=450,align='left'){
 ctx.font=weight+' '+size+'px '+font;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(value,x,y);
}
function line(c,color,width,points){
 c.beginPath();c.strokeStyle=color;c.lineWidth=width;points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();
}
function box(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
export function average(bars,i,len){
 if(i<len-1)return null;
 let sum=0;for(let j=i-len+1;j<=i;j++)sum+=bars[j].close;
 return sum/len;
}
export function plot(canvas,{asset,bars,tf,free=null,previous,p,ma=true,cursor=null,pinned=null,volume=true,english=false,visibleCount=null,averages=[5,20],compare=null,times=[]},width,height,density=1){
 canvas.width=Math.round(width*density);canvas.height=Math.round(height*density);
 const c=canvas.getContext('2d');c.scale(density,density);box(c,0,0,width,height,p.bg);
 if(!bars?.length)return null;
 const price=v=>formatPrice(v,asset);
 const intraday=tf==='1m',tiny=width<520;
 // A historical series can be drawn even when the daily quote disagrees.
 // Only a verified baseline can provide percentage labels and colors.
 const baseline=Number.isFinite(previous)&&previous>0;
 const l=intraday?(tiny?54:75):8,r=width-(tiny?63:81),top=25,bottom=height-(volume?Math.round(height*.23)+26:33),vbottom=height-26;
 const count=intraday?240:Math.min(bars.length,visibleCount??(tiny?44:88)),first=intraday?0:bars.length-count;
 const view=bars.slice(first);
 const indexed=view.map((b,i)=>({b,index:i+first,n:intraday?slot(b.time):i})).filter(a=>a.n!=null);
 if(!indexed.length)return null;
 const plotW=r-l-(tiny?5:9),unit=plotW/count,mid=n=>l+(n+.5)*unit;
 const maxVol=Math.max(0,...view.map(b=>Number.isFinite(b.volume)?b.volume:0));
 const prices=view.flatMap(b=>[b.low,b.high]);
 const overlay=intraday&&baseline&&compare?compare.points.map(([time,v])=>({n:slot(time),value:v/compare.previous*previous})):[];
 for(const point of overlay)prices.push(point.value);
 if(!intraday&&ma)for(const {index} of indexed)for(const len of averages){const a=average(bars,index,len);if(a)prices.push(a);}
 let min=Math.min(...prices),max=Math.max(...prices);
 if(intraday&&baseline){
  const band=Math.max(Math.abs(previous-min),Math.abs(previous-max),previous*.001)*1.09;
  min=previous-band;max=previous+band;
 }else{const pad=Math.max((max-min)*.09,max*.0006);min-=pad;max+=pad;}
 const latestY=top+(max-view.at(-1).close)/(max-min)*(bottom-top);
 const y=n=>top+(max-n)/(max-min)*(bottom-top);
 for(let i=0;i<=4;i++){
  const px=max-(max-min)*i/4,py=y(px);
  line(c,p.grid,1,[[l,py],[r,py]]);
  if(intraday){
    text(c,price(px),l-7,py,p.label,tiny?10:12,450,'right');
    if(baseline&&Math.abs(py-latestY)>24)text(c,percent((px/previous-1)*100),width-6,py,i===2?p.label:i<2?p.up:p.down,tiny?10:12,500,'right');
  }else if(Math.abs(py-latestY)>24)text(c,price(px),width-6,py,p.label,tiny?10:12,450,'right');
 }
 const locked=cursor===null&&pinned!=null;
 if(times.length){
   const marks=times.map(t=>indexed.find(a=>a.b.time===t)).filter(Boolean);
   if(marks.length===2)box(c,mid(marks[0].n)-unit/2,top,(marks[1].n-marks[0].n+1)*unit,vbottom-top,p.shade);
   for(const m of marks){
     const x=mid(m.n);
     line(c,p.line,1.2,[[x,top],[x,vbottom]]);
     c.beginPath();c.arc(x,y(m.b.close),4,0,Math.PI*2);c.fillStyle=p.line;c.fill();
   }
 }
 const chosen=locked?indexed.find(a=>intraday?a.n===pinned.index:a.b.time===pinned.time):cursor===null?null:indexed.find(a=>a.n===Math.max(0,Math.min(count-1,Math.floor((cursor-l)/unit))));
 const selectedTime=chosen&&cnTime(chosen.b.time);
 const tag=chosen?(intraday?selectedTime.slice(11,16):['1d','1w','1mo'].includes(tf)?selectedTime.slice(0,10):selectedTime.slice(5,16).replace('T',' ')):'';
 const tagWidth=tag.length*7+14;
 const tagX=chosen?Math.min(r-tagWidth,Math.max(l,mid(chosen.n)-tagWidth/2)):0;
 // Suppress complete tick labels under the free cursor, including the wide noon label.
 const freeTime=free&&typeof free==='object'?slot(free.time):null;
 const guideX=free?(freeTime!==null?mid(freeTime):cursor):null;
 const space=intraday?32:52;
 const timeLabels=intraday?[[0,'09:30'],...(tiny?[]:[[60,'10:30']]),[120,'11:30 / 13:00'],...(tiny?[]:[[180,'14:00']]),[240,'15:00']]:
   Array.from({length:tiny?4:6},(_,i)=>{const pos=Math.round((count-1)*i/(tiny?3:5)),d=cnTime(view[pos].time);return[pos,tf==='1mo'?d.slice(0,7):d.slice(5,10)];});
 for(const [i,[n,label]] of timeLabels.entries()){
   const x=intraday?l+n*unit:mid(n);
   line(c,p.grid,1,[[x,top],[x,vbottom]]);
   const width=label.length*(tiny?6:7.5),start=i===0?x:i===timeLabels.length-1?x-width:x-width/2;
   if(Number.isFinite(guideX)&&start+width+space>=guideX&&start-space<=guideX)continue;
   if(!chosen||start+width+4<tagX||start>tagX+tagWidth+4)
     text(c,label,x,height-10,p.label,tiny?10:12,450,i===0?'left':i===timeLabels.length-1?'right':'center');
 }
 const last=view.at(-1);
 if(intraday){
   if(baseline){c.save();c.setLineDash([4,5]);line(c,p.label,1,[[l,y(previous)],[r,y(previous)]]);c.restore();}
   const segments=[];
   for(const a of indexed){
     const prev=segments.at(-1)?.at(-1);
     if(!prev||prev.n!==a.n-1||a.n===120)segments.push([]);
     segments.at(-1).push(a);
   }
   for(const segment of segments){
     const coords=segment.map(({b,n})=>[mid(n),y(b.close)]);
     line(c,p.line,1.9,coords);
     const grad=c.createLinearGradient(0,top,0,bottom);grad.addColorStop(0,p.shade);grad.addColorStop(1,'rgba(128,178,250,0)');
     c.lineTo(coords.at(-1)[0],bottom);c.lineTo(coords[0][0],bottom);c.closePath();c.fillStyle=grad;c.fill();
     if(coords.length===1)box(c,coords[0][0]-1,coords[0][1]-1,2,2,p.line);
   }
   if(overlay.length){
     c.save();c.setLineDash([5,3]);
     const groups=[];
     for(const v of overlay){
       if(v.n===120||groups.at(-1)?.at(-1)?.n!==v.n-1)groups.push([]);
       groups.at(-1).push(v);
     }
     for(const group of groups){
       const pts=group.map(v=>[mid(v.n),y(v.value)]);
       if(pts.length===1)box(c,pts[0][0]-1.5,pts[0][1]-1.5,3,3,p.slow);
       else line(c,p.slow,1.65,pts);
     }
     c.restore();
     const point=chosen&&overlay.find(v=>v.n===chosen.n);
     if(point){c.beginPath();c.arc(mid(point.n),y(point.value),3.25,0,Math.PI*2);c.fillStyle=p.slow;c.fill();}
   }
   text(c,baseline?(english?'Prev close ':'昨收 ')+price(previous):(english?'Prev unchecked':'昨收待核'),tiny?1:l,9,p.label,tiny?10:12,550);
   if(ma){
     const mean=minuteMean(view);
     for(const segment of segments){
       const path=segment.filter(a=>mean[a.n]!=null).map(a=>[mid(a.n),y(mean[a.n])]);
       if(path.length>1)line(c,p.fast,1.25,path);
     }
     const value=mean[chosen?.index??mean.length-1];
     text(c,(english?'Mean of 1m closes ':'分时收盘均值 ')+price(value),tiny?114:l+158,9,p.fast,tiny?10:12,550);
   }
 }else{
   for(const {b,n} of indexed){
    const x=mid(n),w=Math.max(1,unit*.65),up=b.close>=b.open,color=up?p.up:p.down;
    line(c,color,1,[[x,y(b.high)],[x,y(b.low)]]);
    const a=Math.min(y(b.open),y(b.close)),h=Math.max(1.2,Math.abs(y(b.open)-y(b.close)));
    box(c,x-w/2,a,w,h,color);
    if(up&&w>3&&h>3)box(c,x-w/2+1,a+1,w-2,h-2,p.bg);
   }
   if(ma)for(const [len,col,offset] of [[averages[0],p.fast,0],[averages[1],p.slow,tiny?128:156]]){
     const coords=indexed.map(({index,n})=>[mid(n),average(bars,index,len)]).filter(d=>d[1]!==null).map(([x,v])=>[x,y(v)]);
     if(coords.length)line(c,col,1.3,coords);
     text(c,'MA'+len+'  '+price(average(bars,chosen?.index??bars.length-1,len)),l+offset,9,col,12,530);
   }
 }
 if(volume){
   text(c,english?(tiny?'Vol · unit unknown':'Volume · source units unconfirmed'):'成交量 · 源单位未核实',tiny?2:l,bottom+20,p.label,tiny?10:11);
   if(maxVol>0)text(c,(english?'Max ':'峰值 ')+(english?maxVol.toLocaleString('en-US',{notation:tiny?'compact':'standard'}):compactNumber(maxVol)),width-6,bottom+20,p.label,tiny?10:11,470,'right');
   if(maxVol>0)for(const {b,n} of indexed){
     if(!Number.isFinite(b.volume)||b.volume<=0)continue;
     const h=b.volume/maxVol*Math.max(1,vbottom-bottom-39),w=Math.max(1,unit*.63);
     box(c,mid(n)-w/2,vbottom-h,w,h,b.close>=b.open?p.up:p.down);
   }else text(c,english?'Unavailable':'未提供成交量',r,vbottom-10,p.label,11,400,'right');
 }
 const tone=!baseline||last.close===previous?p.label:last.close>previous?p.up:p.down;
 c.save();c.setLineDash([3,4]);line(c,tone,1,[[l,latestY],[r,latestY]]);c.restore();
 const lightTag=p.bg==='#ffffff',pale=tone===p.label?'#e7edf4':tone==='#b62540'?'#fce7eb':'#ddf4ec';
 box(c,r,latestY-10,width-r,20,lightTag?pale:tone);text(c,intraday&&baseline?percent((last.close/previous-1)*100):price(last.close),width-5,latestY,lightTag?tone:'#08161b',tiny?11:12,650,'right');
 if(chosen&&!free){
   const value=locked?chosen.b[pinned.field]:chosen.b.close;
   const x=mid(chosen.n),cy=y(value);
   c.save();c.setLineDash([4,3]);line(c,p.label,1,[[x,top],[x,vbottom]]);line(c,p.label,1,[[l,cy],[r,cy]]);c.restore();
   box(c,tagX,height-22,tagWidth,22,p.grid);text(c,tag,tagX+tagWidth/2,height-11,p.ink,11,560,'center');
   const more=locked&&intraday&&baseline&&pinned.field!=='close';
   const boxY=Math.max(top+1,Math.min(bottom-(more?49:31),cy-(more?23:15)));
   if(width>380){
     const key=locked?pinned.field:'close';
     const kind=({open:english?'Open ':'开 ',high:english?'High ':'高 ',low:english?'Low ':'低 '})[key]||'';
     const label=kind+price(value)+(intraday&&baseline?'  '+percent((value/previous-1)*100):'');
     const w=intraday?(kind?176:148):84,h=more?44:25,left=Math.max(1,Math.min(r-w-1,x+w+12>r?x-w-10:x+10));
     box(c,left,boxY,w,h,p.grid);text(c,label,left+w/2,boxY+13,p.ink,12,580,'center');
     if(more){
       const close=chosen.b.close;
       text(c,(english?'Close ':'收 ')+price(close)+'  '+percent((close/previous-1)*100),left+w/2,boxY+32,p.line,12,555,'center');
       c.beginPath();c.arc(x,y(close),3.1,0,Math.PI*2);c.fillStyle=p.line;c.fill();
     }
   }
   c.beginPath();c.arc(x,cy,3.6,0,Math.PI*2);c.fillStyle=p.line;c.fill();
 }
 return {bar:chosen?.b,count,unit,l,r,top,bottom,min,max,start:first,first:openAt(view),lastTime:last.time};
}
function openAt(view){return view[0]?.time;}
export function captureClose(snapshot,light=false,inverted=false){
 return captureChart(snapshot,{tf:'1d',bars:snapshot.bars,light,inverted,review:true});
}
export function captureChart(s,{tf,bars,light=false,inverted=false,ma=true,volume=true,review=false,visibleCount=null,pinned=null,recorded=null,english=false,averages=[5,20],compare=null,times=[]}){
 const t=(z,e)=>english?e:z;
 const b=(pinned?bars.find(row=>tf==='1m'?slot(row.time)===pinned.index:row.time===pinned.time):null)||bars.at(-1),p=palette(light,inverted);
 const label=english?({'1m':'Intraday','1h':'60m','1d':'1D','1mo':'1M','1w':'1W'})[tf]||tf:({'1m':'分时','5m':'5 分','15m':'15 分','30m':'30 分','1h':'60 分','1d':'日 K','1w':'周 K','1mo':'月 K'})[tf];
 const W=1280,H=800,canvas=document.createElement('canvas'),plotArea=document.createElement('canvas');
 canvas.width=W;canvas.height=H;
 const c=canvas.getContext('2d');box(c,0,0,W,H,p.bg);
 box(c,32,30,5,29,p.line);
 text(c,s.asset.name+'   '+s.asset.code+'    /    '+label,52,45,p.ink,25,630);
 text(c,review?s.day+'    收盘回放   ·   北京时间':cnTime(b.time).slice(0,16).replace('T',' ')+'   ·   '+(pinned?t(tf==='1m'?'选中分钟':'选中日线',tf==='1m'?'Selected minute':'Selected day'):t('周期起点','Bar start'))+t('   ·   北京时间','   ·   UTC+8'),W-32,45,p.label,18,500,'right');
 text(c,'O  '+b.open.toFixed(precision(s.asset))+'      H  '+b.high.toFixed(precision(s.asset))+'      L  '+b.low.toFixed(precision(s.asset))+'      C  '+b.close.toFixed(precision(s.asset)),32,96,p.ink,22,550);
 text(c,s.valid?t('昨收 ','Prev close ')+s.previous.toFixed(precision(s.asset))+t('   日涨跌 ','   Day ')+percent(s.pct):t('未核对 · 日涨跌停用','Daily change unverified'),W-32,96,s.valid?s.pct>=0?p.up:p.down:p.label,22,600,'right');
 let offset=145;
 if(!review){
   if(compare){text(c,relativeText(b,s.previous,compare,t),32,offset-9,p.slow,17,560);offset+=29;}
   const m=measurement(bars,tf,times);
   if(m){text(c,measureText(m,tf,t,s.asset),32,offset-9,p.line,15,540);offset+=29;}
   if(Number.isFinite(s.amount)){
     text(c,t('当日成交额 ','Daily turnover ')+formatAmount(s.amount,english),W-32,135,p.label,16,500,'right');
     if(!m&&!compare)offset+=18;
   }
 }
 plot(plotArea,{asset:s.asset,bars,tf,previous:s.valid?s.previous:null,p,ma,volume,visibleCount,pinned,english,averages,compare,times},1220,735-offset);
 c.drawImage(plotArea,28,offset);
 const brand=recorded?t('观澜   /   留存图   ','Guanlan   /   Saved   ')+cnTime(recorded).slice(0,16).replace('T',' '):t('观澜   /   A 股研究','Guanlan   /   A shares');
 const origin=brand+t('   ·   东方财富   ','   ·   Eastmoney   ')+s.asset.symbol;
 const basis=s.asset.share?t('不复权','Raw'):t('价格指数','Index');
 const delay=s.delayed?t('延迟行情，时长未知','Delayed'):t('来源未声明具体延迟','Delay unspecified');
 text(c,origin+'   ·   '+basis+'   ·   '+delay,32,H-29,p.label,16);
 text(c,inverted?t('绿涨红跌','Green up · Red down'):t('红涨绿跌','Red up · Green down'),W-32,H-29,p.label,16,550,'right');
 return canvas.toDataURL('image/png');
}
