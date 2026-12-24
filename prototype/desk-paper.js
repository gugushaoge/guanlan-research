import {accountStorage,flushAccountStorage} from './account-storage.js';
import {vaultSession} from './vault-session.js';
import {shareFor} from './cn-market.js';

// Only explicit, manual actions enter this ledger. It has no market client,
// account balance, broker, chart annotations, synchronization or AI export.
const key='guanlan.lab.paper.v1';
const scale=1000000n;
const fail=code=>{throw Error(code);};
const divide=(a,b)=>(a+b/2n)/b;
const product=(price,quantity)=>divide(price*quantity,scale);
export function units(value,{digits=6,zero=false}={}){
  const s=String(value??'').trim();
  if(!/^(0|[1-9]\d{0,8})(\.\d{1,6})?$/.test(s))fail('NUMBER');
  const [whole,fraction='']=s.split('.');
  if(fraction.length>digits)fail('PRECISION');
  const n=BigInt(whole)*scale+BigInt(fraction.padEnd(6,'0'));
  if(!n&&!zero)fail('NUMBER');
  return n;
}
export function decimal(value,minimum=0){
  if(value===null||value===undefined)return '—';
  const n=value<0n?-value:value;
  const tail=String(n%scale).padStart(6,'0').replace(/0+$/,'').padEnd(minimum,'0');
  return (value<0n?'-':'')+String(n/scale)+(tail?'.'+tail:'');
}
export function instrument(value){
  const s=String(value??'').trim().toUpperCase();
  const cn=shareFor(s);
  if(cn)return {code:cn.alias.toUpperCase(),currency:'CNY',digits:0};
  if(/^HK:?\d{5}$/.test(s))return {code:'HK:'+s.slice(-5),currency:'HKD',digits:0};
  if(/^(NASDAQ|NYSE|AMEX):[A-Z][A-Z0-9.-]{0,11}$/.test(s))return {code:s,currency:'USD',digits:0};
  if(['BTCUSDT','ETHUSDT'].includes(s))return {code:s,currency:'USDT',digits:6};
  fail('SYMBOL');
}
export function ticketCode(a){
  const cn=shareFor(a?.symbol);
  if(cn&&cn.id===a?.id)return cn.alias.toUpperCase();
  if(a?.id==='btc'||a?.id==='eth')return a.symbol;
  if(a?.type==='index'||/指数|index|futures|期货/i.test(a?.market||''))return '';
  const venue=String(a?.exchange||'').toUpperCase(),s=String(a?.symbol||'').toUpperCase();
  if(/^(NASDAQ|NYSE|AMEX)$/.test(venue)&&a.currency==='USD'&&/^[A-Z][A-Z0-9.-]{0,11}$/.test(s))return venue+':'+s;
  if(/^(HKEX|SEHK)$/.test(venue)&&a.currency==='HKD'&&/^\d{1,5}$/.test(s))return 'HK:'+s.padStart(5,'0');
  return '';
}

export function ledger(entries){
  const orders=new Map(),positions=new Map(),totals=new Map();
  if(!Array.isArray(entries)||entries.length>10000)fail('FORMAT');
  for(const event of entries){
    if(!Number.isSafeInteger(event?.time)||event.time<=0||event.time>8640000000000000)fail('FORMAT');
    if(event.kind==='place'){
      const {id,side}=event,{code,currency,digits}=instrument(event.code);
      if(!/^[a-z0-9-]{1,48}$/i.test(id)||orders.has(id)||!['buy','sell'].includes(side))fail('FORMAT');
      const limit=units(event.limit),qty=units(event.qty,{digits});
      if(!product(limit,qty))fail('NUMBER');
      const p=positions.get(code)??{code,currency,quantity:0n,reserved:0n,cost:0n,realized:0n,mark:null};
      if(side==='sell'){
        if(qty>p.quantity-p.reserved)fail('AVAILABLE');
        p.reserved+=qty;
      }
      positions.set(code,p);
      orders.set(id,{id,side,code,currency,limit,qty,time:event.time,status:'pending'});
      continue;
    }
    if(event.kind==='mark'){
      const p=positions.get(instrument(event.code).code);
      if(!p?.quantity)fail('AVAILABLE');
      p.mark=event.price===''?null:units(event.price);
      p.markTime=event.time;
      continue;
    }
    const order=orders.get(event.id);
    if(!order||order.status!=='pending')fail('ORDER');
    const {side,code,qty,limit}=order,p=positions.get(code);
    if(side==='sell')p.reserved-=qty;
    order.updated=event.time;
    if(event.kind==='cancel'){order.status='cancelled';continue;}
    if(event.kind!=='fill')fail('FORMAT');
    const price=units(event.price),fee=units(event.fee??'0',{zero:true}),amount=product(price,qty);
    if(side==='buy'?price>limit:price<limit)fail('LIMIT');
    if(!amount||fee>amount)fail('FEE');
    if(side==='buy'){
      p.quantity+=qty;
      p.cost+=amount+fee;
    }else{
      const basis=divide(p.cost*qty,p.quantity);
      const profit=amount-fee-basis;
      p.realized+=profit;
      p.cost-=basis;
      p.quantity-=qty;
      order.profit=profit;
      if(!p.quantity)p.mark=null;
    }
    p.traded=true;
    Object.assign(order,{status:'filled',price,fee});
  }
  for(const [code,p] of positions){
    if(!p.traded){positions.delete(code);continue;}
    p.average=p.quantity?divide(p.cost*scale,p.quantity):null;
    p.floating=p.mark===null?null:product(p.mark,p.quantity)-p.cost;
    const t=totals.get(p.currency)??{currency:p.currency,cost:0n,realized:0n,floating:0n,count:0};
    t.cost+=p.cost;t.realized+=p.realized;
    if(p.quantity){
      t.count++;
      t.floating=t.floating===null||p.floating===null?null:t.floating+p.floating;
    }
    totals.set(p.currency,t);
  }
  return {orders:[...orders.values()].reverse(),positions:[...positions.values()],totals:[...totals.values()]};
}

export function paperBook({storage=accountStorage,flush=flushAccountStorage,session=vaultSession}={}){
  const owner=session();
  let events=[],broken=false,writing=false,disposed=false;
  const guard=()=>{
    if(disposed||!owner||owner!==session())fail('LOCKED');
    if(broken)fail('FORMAT');
  };
  function load(){
    if(owner&&owner===session()){
      try{events=JSON.parse(storage.getItem(key)??'[]');ledger(events);}
      catch{broken=true;events=[];}
    }
  }
  load();
  return {
    read(){guard();return ledger(events);},
    async record(entry){
      guard();if(writing)fail('BUSY');
      const data={kind:entry.kind,time:Date.now()};
      // Explicit allowlist. Never serialize the DOM, the chart or another book.
      switch(data.kind){
        case 'place':Object.assign(data,{id:crypto.randomUUID(),code:instrument(entry.code).code,
          side:entry.side,qty:entry.qty,limit:entry.limit});break;
        case 'cancel':data.id=entry.id;break;
        case 'fill':Object.assign(data,{id:entry.id,price:entry.price,fee:entry.fee||'0'});break;
        case 'mark':Object.assign(data,{code:instrument(entry.code).code,price:entry.price});break;
        default:fail('FORMAT');
      }
      const next=[...events,data];
      ledger(next);
      writing=true;
      try{
        storage.setItem(key,JSON.stringify(next));
        await flush();
        guard();
        events=next;
      }catch{
        // Storage may already contain the change. Block a second submission
        // until this account is reopened and the committed journal is read.
        broken=true;
        fail('SAVE');
      }finally{writing=false;}
    },
    destroy(){disposed=true;events=[];}
  };
}
