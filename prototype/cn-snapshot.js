// An optional local research attachment. Keep the exact data behind the plot,
// including the selected MA warm-up, independent of the quote cache and the AI workflow.
import {indices,dayOf,cnTime,shareFor,slot,tradingDay,price,tickSize} from './cn-market.js';
import {benchmarks,measurement,validAverages,relativeText,measureText} from './cn-tools.js';
import {captureChart} from './cn-plot.js';
import {periods,extraPeriods} from './cn-view.js';

export const attachmentBudget=512*1024;
const frames=new Set([...periods,...extraPeriods].map(([tf])=>tf));
const validTime=x=>Number.isSafeInteger(x)&&x>0&&x<253402214400;
const isPrice=x=>Number.isFinite(x)&&x>0&&x<=1e12;
const instrument=symbol=>indices.find(a=>a.symbol===symbol)||shareFor(symbol);
const minuteStep={'1m':1,'5m':5,'15m':15,'30m':30,'1h':60};
const flags=['ma','volume','light','inverted','delayed','closed'];

function acceptsTime(time,tf){
 const step=minuteStep[tf];
 if(step){const n=slot(time);return n!==null&&n%step===0;}
 if(cnTime(time).slice(11)!=='09:30:00')return false;
 if(tf==='1w')return new Date(dayOf(time)+'T00:00:00Z').getUTCDay()===1;
 return tf!=='1mo'||dayOf(time).endsWith('-01');
}
function sessionStart(day,tf){
 if(tf==='1mo')return day.slice(0,7)+'-01';
 if(tf!=='1w')return day;
 const d=new Date(day+'T00:00:00Z');
 d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
 return d.toISOString().slice(0,10);
}

// V2 keeps the second line as public minute closes. Never deserialize labels,
// computed returns, callback URLs or arbitrary plot options from a plan.
function readTools(v,a,rows){
 const tools=v.tools;
 if(!tools||!validAverages(tools.averages)||!Array.isArray(tools.times)||
    ![0,2].includes(tools.times.length)||tools.amount!==null&&(!a.share||!Number.isFinite(tools.amount)||tools.amount<0||tools.amount>1e15))return null;
 const {times,amount,averages}=tools,b=tools.compare;
 if(times.length){
   const m=measurement(attachmentBars({rows:rows.slice(-v.count)}),v.tf,times);
   if(!m||(v.tf==='1m'?m.b+60>Math.min(v.captured,v.quote):!v.closed&&m.b===rows.at(-1)[0]))return null;
 }
 let compare=null;
 if(b!==null){
   if(v.tf!=='1m'||v.delayed||!b||!benchmarks.some(i=>i.symbol===b.symbol)||a.symbol===b.symbol||
      !isPrice(b.previous)||!isPrice(b.last)||!validTime(b.quote)||dayOf(b.quote)!==v.day||b.quote>v.captured+5||
      !validTime(b.until)||b.until>Math.min(v.captured,v.quote,b.quote)||dayOf(b.until)!==v.day||
      !Array.isArray(b.points)||!b.points.length||b.points.length>240)return null;
   const points=[];
   for(const item of b.points){
     if(!Array.isArray(item)||item.length!==2)return null;
     const [time,value]=item;
     if(!validTime(time)||time<=(points.at(-1)?.[0]||0)||time+60>b.until||dayOf(time)!==v.day||
        slot(time)===null||!isPrice(value))return null;
     points.push([time,value]);
   }
   if(!points.some(([time])=>rows.some(r=>r[0]===time))||
      v.closed&&(slot(points.at(-1)[0])!==239||Math.abs(points.at(-1)[1]-b.last)>.00501))return null;
   compare={symbol:b.symbol,previous:b.previous,quote:b.quote,until:b.until,last:b.last,points};
 }
 return {amount,times:times.slice(),compare,averages:averages.slice()};
}

// Restore only known public fields. Bad evidence never invalidates the question.
export function readAttachment(v,symbol){
 if(!v||![1,2].includes(v.version)||v.provider!=='eastmoney'||v.symbol!==symbol||typeof symbol!=='string'||
    !/^[01]\.\d{6}$/.test(symbol)||!frames.has(v.tf)||!validTime(v.captured)||!validTime(v.quote)||
    v.quote>v.captured+5||flags.some(k=>typeof v[k]!=='boolean')||!isPrice(v.previous)||!isPrice(v.last))return null;
 const {tf,captured,quote,previous,last,count,ma,volume,light,inverted,delayed,closed}=v;
 const a=instrument(symbol),day=dayOf(quote),line=tf==='1m';
 if(!a||a.symbol!==symbol||v.assetId!==a.id||v.day!==day||tradingDay(day)!==true||day>dayOf(captured)||
    v.basis!==(a.share?'raw':'not_applicable')||
    closed!==(cnTime(quote).slice(11)>='15:00'&&captured>=Date.parse(day+'T15:05:00+08:00')/1000))return null;
 if(v.version===2&&!validAverages(v.tools?.averages))return null;
 const warmup=v.version===1?19:v.tools.averages[1]-1;
 if(!Array.isArray(v.rows)||!v.rows.length||!Number.isInteger(count)||count<1||
    (line?count!==240||v.rows.length>240:count>88||v.rows.length<count||v.rows.length>count+(ma?warmup:0)))return null;
 const rows=[];
 for(const b of v.rows){
   if(!Array.isArray(b)||b.length!==6)return null;
   const [t,o,h,l,c,n]=b;
   if(!validTime(t)||t<= (rows.at(-1)?.[0]||0)||t>captured+5||!acceptsTime(t,tf)||
      (line&&dayOf(t)!==day)||![o,h,l,c].every(isPrice)||h<Math.max(o,c)||l>Math.min(o,c)||
      !(n===null||Number.isFinite(n)&&n>=0&&n<=1e20))return null;
   rows.push([t,o,h,l,c,n]);
 }
 const end=rows.at(-1);
 if(dayOf(end[0])!==sessionStart(day,tf)||(closed||tf==='1d')&&Math.abs(end[4]-last)>tickSize(a)*.501||
    closed&&line&&slot(end[0])!==239)return null;
 let pin=null;
 if(v.pin!=null){
   if(!line){
     if(v.version!==2||tf!=='1d'||v.pin.field!=='close'||!rows.slice(-count).some(r=>r[0]===v.pin.time))return null;
     pin={time:v.pin.time,field:'close'};
   }else{
     if(!['open','high','low','close'].includes(v.pin.field)||!rows.some(x=>slot(x[0])===v.pin.index))return null;
     pin={index:v.pin.index,field:v.pin.field};
   }
 }
 const tools=v.version===2?readTools(v,a,rows):null;
 if(v.version===2&&!tools)return null;
 return {version:v.version,...(tools?{tools}:{}),provider:'eastmoney',assetId:a.id,symbol,basis:v.basis,day,tf,captured,quote,previous,last,count,
   ma,volume,light,inverted,delayed,closed,pin,rows};
}

export function freezeAttachment(s,{bars,tf,width,ma,volume,light,inverted,pinned,averages=[5,20],times=[],compare=null},now=Math.floor(Date.now()/1000)){
 if(!s?.valid||!s.verified||!s.asset||!frames.has(tf)||!Array.isArray(bars)||!bars.length||!Number.isFinite(width)||width<150)return null;
 const count=tf==='1m'?240:Math.min(bars.length,width<520?44:88);
 if(tf==='1m'&&bars.length>240||!validAverages(averages))return null;
 const tools={averages,times,compare,amount:s.amount??null};
 const rows=bars.slice(-(count+(ma&&tf!=='1m'?averages[1]-1:0))).map(b=>[b.time,b.open,b.high,b.low,b.close,b.volume??null]);
 const a=s.asset;
 return readAttachment({version:2,tools,provider:'eastmoney',assetId:a.id,symbol:a.symbol,basis:a.share?'raw':'not_applicable',
   day:s.day,tf,captured:now,quote:s.quoteTime,previous:s.previous,last:s.last.close,count,ma,volume,light,inverted,
   closed:s.closed,delayed:s.delayed,pin:pinned,rows},a.symbol);
}

export function attachmentFits(plans,undo,pending){
 const bytes=x=>x?new TextEncoder().encode(JSON.stringify(x)).length:0;
 let used=bytes(undo?.task?.chart)+bytes(pending);
 for(const plan of plans.values())for(const task of plan.tasks)used+=bytes(task.chart);
 return used<=attachmentBudget;
}
export function attachmentBars(record){
 return record.rows.map(([time,open,high,low,close,volume])=>({time,open,high,low,close,volume}));
}


// Independent of the current instrument. No market, clipboard or AI access.
export function mountAttachmentViewer(get,t){
 const modal=get('saved-dialog'),image=get('saved-image'),link=get('saved-download');
 const period=tf=>tf==='1m'?t('分时','Intraday'):t(...[...periods,...extraPeriods].find(row=>row[0]===tf).slice(1));
 const stamp=sec=>cnTime(sec).replace('T',' ');
 const zoom=get('saved-zoom'),pane=get('saved-window');
 let anchor=.5;
 const resize=expanded=>{
   zoom.setAttribute('aria-pressed',String(expanded));
   zoom.textContent=expanded?t('全图','Fit'):t('放大','Zoom');
   pane.classList.toggle('is-zoomed',expanded);
   pane.scrollLeft=expanded?pane.scrollWidth*anchor-pane.clientWidth/2:0;
   pane.scrollTop=expanded?Math.min(150,(pane.scrollHeight-pane.clientHeight)*.5):0;
 };
 zoom.onclick=()=>resize(!pane.classList.contains('is-zoomed'));
 image.onclick=zoom.onclick;
 const close=()=>{
   if(modal.open)modal.close();
   resize(false);image.removeAttribute('src');link.removeAttribute('href');
   for(const k of ['saved-title','saved-text','saved-meta','saved-focus'])get(k).textContent='';
 };
 get('saved-close').onclick=close;
 modal.addEventListener('cancel',e=>{e.preventDefault();close();});
 return {close,show(task,planDay){
   const chart=readAttachment(task.chart,task.symbol);
   if(!chart||modal.open)return;
   const {tf,symbol,day,quote,captured,previous,last,pin,count,ma,volume,light,inverted,delayed}=chart;
   const a=instrument(symbol),prefix=symbol.startsWith('1.')?'SH':'SZ',code=prefix+a.code;
   const name=a.share?code:t(a.name,a.en);
   const bars=attachmentBars(chart);
   const tools=chart.tools||{};
   const snapshot={amount:tools.amount,asset:{...a,name,code:a.share?'':code},valid:true,previous,day,delayed,pct:(last/previous-1)*100};
   anchor=pin&&tf==='1m'?(pin.index+.5)/240:.5;
   resize(false);
   image.src=link.href=captureChart(snapshot,{...tools,tf,bars,ma,volume,light,inverted,visibleCount:count,pinned:pin,recorded:captured,english:t(false,true)});
   link.download='Guanlan-'+code+'-'+day+'-'+tf+'-'+captured+'.png';
   get('saved-title').textContent=t('当时的图','Saved chart')+'   ·   '+name+'   ·   '+period(tf);
   get('saved-text').textContent=task.text;
   get('saved-meta').textContent=t('计划日 ','Plan ')+planDay+'    ·    '+t('留存于 ','Saved ')+stamp(captured)+
     '    ·    '+t('东方财富报价更新 ','Eastmoney quote ')+stamp(quote)+t('（北京时间）',' (UTC+8)');
   const bar=pin?bars.find(b=>tf==='1m'?slot(b.time)===pin.index:b.time===pin.time):bars.at(-1);
   const detail=pin?t(tf==='1m'?'选中分钟 ':'选中日线 ',tf==='1m'?'Selected minute ':'Selected day '):t('末柱起点 ','Last bar start ');
   get('saved-focus').textContent=detail+stamp(bar.time).slice(0,16)+'     O '+price(bar.open,a)+'    H '+price(bar.high,a)+
     '    L '+price(bar.low,a)+'    C '+price(bar.close,a)+(volume&&Number.isFinite(bar.volume)?'    V '+bar.volume.toLocaleString('en-US'):'');
   const lines=[relativeText(bar,previous,tools.compare,t),measureText(measurement(bars,tf,tools.times),tf,t,a)];
   if(chart.version===1)lines.push(t('旧版图，仅留存主品种。','Legacy chart. Primary instrument only.'));
   for(const line of lines.filter(Boolean))get('saved-focus').append('\n'+line);
   modal.showModal();modal.scrollTop=0;
 }};
}
