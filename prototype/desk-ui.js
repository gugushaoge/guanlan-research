import {uiLanguage,translateText} from './i18n.js';
export const t=(zh,en)=>uiLanguage()==='en'?en:zh;
export const html=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const dateTime=time=>new Date(time*1000+28800000).toISOString().slice(0,16).replace('T',' ');
export function displayName(asset){
  if(!asset)return '';
  if(uiLanguage()!=='en')return asset.name||'';
  return asset.en||translateText(asset.name||'');
}
const paths={
  pages:'M4 4h12v12H4z M8 20h12V8 M4 8h12',
  plus:'M12 5v14M5 12h14',
  close:'M6 6l12 12M6 18 18 6',
  down:'m6 9 6 6 6-6',
  pin:'M8 4h8M9 4v6l-3 4h12l-3-4V4M12 14v6',
  undo:'M4 5v6h6M4 11a8 8 0 1 1 2 7',
  copy:'M9 9h11v11H9z M15 6V4H4v11h2',
  grid:'M4 4h16v16H4z M4 12h16M12 4v16',
  single:'M3 5h18v14H3z M6 15l4-4 3 2 5-5',
  dual:'M3 5h18v14H3z M12 5v14',
  screener:'M3 5h18l-7 8v6l-4 2v-8z',
  indicators:'M3 17c4 0 5-11 9-11s5 11 9 11 M3 7c4 0 5 10 9 10S17 7 21 7',
  drawing:'m5 19 3.6-.8L20 6.8 17.2 4 5.8 15.4 5 19ZM14 7l3 3 M4 21h16',
  strategy:'M3 4h5v5H3zM16 15h5v5h-5zM8 6.5h4a3 3 0 0 1 3 3v1M15 8v3M4 20l7-7M5 13h6v6',
  orders:'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6M9 12h4',
  portfolio:'M3 8h18v12H3zM8 8V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3M3 12c5 2 13 2 18 0M12 12v3',
  left:'m14 6-6 6 6 6',right:'m10 6 6 6-6 6',
  star:'m12 3 2.8 5.8 6.4 1-4.6 4.5 1 6.3-5.6-3-5.6 3 1-6.3L3 9.8l6.2-1z',
  gear:'M4 6h6m4 0h6M4 12h11m4 0h1M4 18h1m4 0h11M10 4v4m5 2v4M8 16v4',
  cn:'M3 19h18M6 16v-5m6 5V6m6 10V9M4 7l5-4',
};
export const glyph=name=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]||paths.pages}"/></svg>`;
export const label=type=>({
  screener:t('筛选','Screen'),indicators:t('指标','Studies'),drawing:t('绘图','Draw'),strategy:t('算法','Rules'),
  orders:t('模拟订单','Paper orders'),portfolio:t('投资组合','Portfolio')
})[type];
export const button=(attrs,icon,title,text='')=>`<button type="button" ${attrs} aria-label="${html(title)}" title="${html(title)}">${glyph(icon)}${text?`<span>${html(text)}</span>`:''}</button>`;
export const tools=['indicators','screener','strategy','orders','portfolio'];
export const toolButton=(type,text=false)=>button(`data-desk-tool="${type}" aria-pressed="false"`,type,label(type),text?label(type):'');

export function download(data,name='guanlan-study.json'){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
