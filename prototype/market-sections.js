// Classify the actual listing. A personal group name or the quote currency
// alone cannot distinguish a mainland share, an ADR and an HK listing.
import {mainlandAsset} from './cn-market.js';

const builtIn = new Map([
  ['spx','us'],['hsi','hk'],['gold','commodity'],['oil','commodity'],
  ['dxy','fx'],['btc','crypto'],['eth','crypto']
]);
export function marketSection(asset) {
  if (!asset || asset.unavailable) return null;
  if (mainlandAsset(asset)) return 'cn';
  if (builtIn.has(asset.id)) return builtIn.get(asset.id);
  const symbol=String(asset.symbol||'').trim().toUpperCase();
  const provider=String(asset.exchange||asset.sources?.[0]?.id||'').toLowerCase();
  if (!symbol) return null;
  if (provider==='eastmoney') return /^[012]\.\d{6}$/.test(symbol)?'cn':null;
  if (provider==='alpaca') return 'us';
  if (['binance','coinbase'].includes(provider)) return 'crypto';
  if (provider==='tradingview') {
    const venue=symbol.split(':')[0];
    if (['SSE','SZSE','BSE_CHINA','SHFE','DCE','CZCE','CFFEX','INE','GFEX'].includes(venue)) return 'cn';
    if (['HKEX','HSI','HKFE'].includes(venue)) return 'hk';
    if (['NASDAQ','NYSE','AMEX','NYSEARCA','CBOE','SP'].includes(venue)) return 'us';
    if (['COMEX','NYMEX','CBOT','ICEUS','LME'].includes(venue)) return 'commodity';
    if (['FX','FX_IDC','FOREXCOM'].includes(venue)) return 'fx';
    if (['BINANCE','COINBASE','KRAKEN','OKX'].includes(venue)) return 'crypto';
    if (['LSE','TSE','EURONEXT','XETR','TSX','ASX','KRX','SGX','NSE','BSE'].includes(venue)) return 'other';
  }
  if (provider==='yahoo') {
    if (/\.(SS|SZ|BJ)$/.test(symbol)||symbol==='^SSEC') return 'cn';
    if (/\.HK$/.test(symbol)||symbol==='^HSI') return 'hk';
    if (['^GSPC','^DJI','^IXIC','^NDX','^RUT','^VIX'].includes(symbol)) return 'us';
    if (/^(GC|SI|CL|BZ|NG|HG|ZC|ZW)=F$/.test(symbol)) return 'commodity';
    if (/^[A-Z]{3,6}=X$/.test(symbol)) return 'fx';
    if (/^[A-Z0-9]+-(USD|EUR|USDT)$/.test(symbol)) return 'crypto';
    if (/^[A-Z]{1,5}(-[AB])?$/.test(symbol)) return 'us';
    if (/\.(L|DE|PA|T|AX|TO|KS|TW|NS|BO|SI|SW|AS)$/.test(symbol)||['^N225','^FTSE','^GDAXI'].includes(symbol)) return 'other';
  }
  return null;
}

export function overseasItems(assets,hidden,filter='all') {
  return assets.filter(a=>{
    const k=marketSection(a);
    return k && k!=='cn' && !hidden.has(a.id) && (filter==='all'||k===filter);
  });
}

const groups=[
 ['all','综合','All'],['us','美股','US'],['hk','港股','HK'],
 ['commodity','商品','Commodities'],['fx','外汇','FX'],['crypto','加密','Crypto'],['other','其他','Other']
];
export function mountMarkets({assets,hidden,language,translate,quote,format,openChina,choose,search}) {
  const dialog=document.querySelector('#overseas');
  const tr=(zh,en)=>language().startsWith('en')?en:zh;
  const make=(tag,text,cls)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text!=null)n.textContent=text;
    if(tag==='button')n.type='button';
    return n;
  };
  const tabs=dialog.querySelector('.region-groups'),list=dialog.querySelector('.region-items');
  let current='all',timer;
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const sourceLabels=new Map([['yahoo','Yahoo'],['tradingview','TradingView'],['binance','Binance'],['coinbase','Coinbase'],['alpaca','Alpaca']]);
  function updateRow(row,a) {
    const q=quote(a);
    const has=Number.isFinite(q.price);
    const change=has&&Number.isFinite(q.percent)?q.percent:null;
    const provider=has?sourceLabels.get(a.quoteProvider)||a.quoteProvider||'':'';
    const timestamp=Number.isFinite(a.quoteTime)&&a.quoteTime>0?new Date(a.quoteTime*1000):null;
    let time='';
    if(has&&timestamp&&Number.isFinite(timestamp.valueOf())){
      const parts=Object.fromEntries(clock.formatToParts(timestamp).map(p=>[p.type,p.value]));
      time=parts.month+'/'+parts.day+' '+parts.hour+':'+parts.minute;
    }
    const signature=JSON.stringify([q.price,change,provider,time]);
    if(row.dataset.snapshot===signature)return;
    row.dataset.snapshot=signature;
    const [symbol,price,delta]=row.children;
    symbol.firstChild.textContent=a.symbol;
    const name=a.name===a.symbol?'':builtIn.has(a.id)?translate(a.name):a.name;
    symbol.lastChild.textContent=[name,provider].filter(Boolean).join(' · ')||a.exchange||'';
    price.textContent=has?format(a,q.price):'—';
    price.append(make('small',has?(time||tr('时间待核','Time N/A')):tr('暂无报价','No quote')));
    delta.textContent=change===null?'—':(change>0?'+':'')+change.toFixed(2)+'%';
    delta.className=change>0?'rise':change<0?'fall':'flat';
    row.title=[a.name,provider,time&&time+' UTC+8'].filter(Boolean).join(' · ');
  }
  function paint(){
    const rows=overseasItems(assets(),hidden(),current);
    const nodes=rows.map(a=>{
      const row=make('button',null,'region-row');
      row.dataset.marketAsset=a.id;
      row.translate=false;
      const symbol=make('span',a.symbol);
      symbol.append(make('small',''));
      row.append(symbol,make('span',''),make('span',''));
      updateRow(row,a);
      return row;
    });
    if(!rows.length)nodes.push(make('p',tr('此分类暂无品种。可在搜索中添加。','No symbols here yet. Use search to add one.')));
    list.replaceChildren(...nodes);
  }
  function updateQuotes(){
    if(!dialog.open||document.hidden)return;
    const rows=overseasItems(assets(),hidden(),current);
    if(rows.length!==list.childElementCount||rows.some((a,i)=>list.children[i].dataset.marketAsset!==a.id)){
      if(rows.length||list.querySelector('button'))paint();
      return;
    }
    rows.forEach((a,i)=>updateRow(list.children[i],a));
  }
  function filter(key) {
    current=key;
    for(const n of tabs.children)n.setAttribute('aria-pressed',String(n.dataset.region===key));
    list.scrollTop=0;
    paint();
  }
  function show(){
    if(dialog.open)return;
    const items=overseasItems(assets(),hidden());
    const keys=new Set(items.map(marketSection));
    tabs.replaceChildren(...groups.filter(([k])=>k==='all'||keys.has(k)).map(([key,z,e])=>{
      const n=make('button',tr(z,e));n.dataset.region=key;
      n.onclick=()=>filter(key);
      return n;
    }));
    filter(keys.has(current)?current:'all');
    dialog.showModal();
    tabs.querySelector('[aria-pressed=true]')?.focus();
    // Reuse workspace snapshots only. Never poll an additional quote service.
    clearInterval(timer);
    timer=setInterval(updateQuotes,2000);
  }
  for(const n of document.querySelectorAll('[data-region-switch="cn"]'))n.onclick=()=>openChina();
  for(const n of document.querySelectorAll('[data-region-switch="world"]'))n.onclick=show;
  dialog.querySelector('.region-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{if(!dialog.open)clearInterval(timer);});
  dialog.querySelector('.region-search').onclick=()=>{dialog.close();search();};
  list.onclick=e=>{
    const id=e.target.closest('[data-market-asset]')?.dataset.marketAsset;
    if(!id||!overseasItems(assets(),hidden(),current).some(a=>a.id===id))return;
    dialog.close();
    choose(id);
  };
  return {destroy(){clearInterval(timer);if(dialog.open)dialog.close();}};
}
