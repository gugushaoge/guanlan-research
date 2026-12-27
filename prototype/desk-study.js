// A descriptive event study. A later bar must exist before a close can enter
// the sample unless the daily close or local input is explicit. Never read a live quote, switch sources or run an order here.
export const defaults = Object.freeze({kind:'cross',fast:5,slow:20,period:14,low:30,horizon:5});
export function parameters(input = {}) {
  const p = {...defaults};
  if (!['cross','rsi','channel'].includes(input.kind ?? p.kind)) throw Error('PARAM');
  p.kind = input.kind ?? p.kind;
  for (const [key,min,max] of [['fast',2,100],['slow',3,250],['period',2,250],['low',1,49],['horizon',1,60]]) {
    const n=Number(input[key] ?? p[key]);
    if (!Number.isInteger(n) || n<min || n>max) throw Error('PARAM');
    p[key]=n;
  }
  if (p.fast>=p.slow) throw Error('PARAM');
  return p;
}

export function average(values,n) {
  let sum=0;
  return values.map((value,i)=>{
    sum+=value;
    if(i>=n)sum-=values[i-n];
    return i+1<n?null:sum/n;
  });
}

// Wilder smoothing starts with the arithmetic mean of the first n changes.
export function rsi(values,n) {
  let up=0,down=0;
  return values.map((v,i)=>{
    if(!i)return null;
    const delta=v-values[i-1],gain=Math.max(0,delta),loss=Math.max(0,-delta);
    if(i<=n){up+=gain/n;down+=loss/n;}
    else {up=(up*(n-1)+gain)/n;down=(down*(n-1)+loss)/n;}
    return i<n||up+down===0?null:100*up/(up+down);
  });
}

// A quote tile can have only two bars cached when a chart opens. The
// chart's later response belongs to this panel only while its scope is intact.
// sample() still verifies the source and every linked window before use.
export function canResumeStudy(current,next){
  return !!current?.asset?.id && !!next?.snapshot?.bars?.length &&
    current.snapshot!==next.snapshot && current.config===next.config &&
    current.asset.id===next.asset?.id && current.tf===next.tf &&
    current.source===next.source && current.replay===next.replay &&
    current.window===next.window;
}

export function sample(context, now=Date.now()/1000) {
  const {asset,tf,snapshot:s}=context;
  if(!s||!Array.isArray(s.bars)||!s.bars.length)throw Error('EMPTY');
  if(s.assetId!==asset?.id||s.timeframe!==tf||!s.source?.id||s.source.proxy||
    (context.source && context.source!=='auto' && s.source.id!==context.source))throw Error('IDENTITY');
  if(!['eastmoney','yahoo','coinbase','binance','alpaca','sparkdata','local'].includes(s.source.id))throw Error('SOURCE');
  if(s.stale||s.error||s.source.priceBasis?.verified===false)throw Error('STALE');
  const bars=s.bars.slice(-1001);
  if(!bars.every(({time,close},i)=>Number.isSafeInteger(time)&&time>0&&time<=now&&
    (!i||time>bars[i-1].time)&&Number.isFinite(close)&&close>0))throw Error('IDENTITY');
  // Settled daily files and explicitly closed local input have an independent end marker.
  const settled=s.closed===true&&(['sparkdata','local'].includes(s.source.id)||s.source.id==='eastmoney'&&tf==='1d');
  const complete=settled?bars.slice(-1000):bars.slice(0,-1);
  const range=context.window;
  if(!range)return complete;
  if(range.assetId!==asset.id||range.tf!==tf||range.source!==s.source.id)throw Error('WINDOW');
  const selected=complete.filter(b=>b.time>=range.from&&b.time<=range.through);
  if(!selected.length||range.count!==selected.length||selected[0].time!==range.from||
    selected.at(-1).time!==range.through)throw Error('WINDOW');
  return selected;
}

// A screener reads less history than a full chart. Preserve its warm-up bars
// and last completed timestamp so a link cannot silently change the study.
export function sampleWindow(context,now){
  const rows=sample(context,now);
  if(!rows.length)throw Error('SHORT');
  return {assetId:context.asset.id,tf:context.tf,source:context.snapshot.source.id,
    from:rows[0].time,through:rows.at(-1).time,count:rows.length};
}

export function eventSummary(events,side){
  const changes=events.filter(e=>e.side===side&&Number.isFinite(e.change)).map(e=>e.change).sort((a,b)=>a-b);
  const count=changes.length,mid=Math.floor(count/2);
  const mean=count?changes.reduce((s,x)=>s+x,0)/count:null;
  const median=count?(changes[mid]+changes[Math.floor((count-1)/2)])/2:null;
  // Direction of the underlying price, not the P/L of a hypothetical trade.
  const positivePct=count?100*changes.filter(x=>x>0).length/count:null;
  return {side,count,mean,median,positivePct};
}

export function study(context,input,now) {
  const p=parameters(input),bars=sample(context,now);
  const required=(p.kind==='cross'?p.slow:p.period+1)+1;
  if(bars.length<required)return {required,available:bars.length};
  const values=bars.map(b=>b.close);
  let a,b,oscillator;
  if(p.kind==='cross') {
    a=average(values,p.fast);b=average(values,p.slow);
  }else if(p.kind==='rsi'){
    oscillator=rsi(values,p.period);
  }else{
    // Previous closes only. Today's close must not set its own threshold.
    a=values.map((_,i)=>i<p.period?null:Math.max(...values.slice(i-p.period,i)));
    b=values.map((_,i)=>i<p.period?null:Math.min(...values.slice(i-p.period,i)));
  }
  const events=[];
  for(let i=required-1;i<bars.length;i++){
    let side=0;
    if(p.kind==='cross') {
      if(a[i-1]<=b[i-1]&&a[i]>b[i])side=1;
      if(a[i-1]>=b[i-1]&&a[i]<b[i])side=-1;
    }else if(p.kind==='rsi') {
      if(oscillator[i-1]===null||oscillator[i]===null)continue;
      if(oscillator[i-1]<=p.low&&oscillator[i]>p.low)side=1;
      if(oscillator[i-1]>=100-p.low&&oscillator[i]<100-p.low)side=-1;
    }else{
      if(values[i]>a[i]&&values[i-1]<=a[i-1])side=1;
      if(values[i]<b[i]&&values[i-1]>=b[i-1])side=-1;
    }
    if(side)events.push({i,side,time:bars[i].time,close:values[i],
      change:i+p.horizon<bars.length?100*(values[i+p.horizon]/values[i]-1):null});
  }
  const groups=[1,-1].map(side=>eventSummary(events,side));
  return {bars,values,a,b,oscillator,events,groups,p};
}
