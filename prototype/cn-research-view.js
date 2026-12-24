import {funds} from './cn-market.js';

const sections=[
 ['news','资讯','News','wire'],['factor','因子','Factors','signal'],['info','资料','Profile','list'],
 ['position','持仓','Holdings','wallet'],['alerts','提醒','Alerts','bell']
];
export function researchView(t,icon){
 const buttons=sections.map(([id,z,e,s])=>`<button type="button" id="cn-open-${id}" data-study="${id}">${icon(s)}<span>${t(z,e)}</span></button>`).join('');
 return `<nav id="cn-research-tools" aria-label="${t('个股研究工具','Research tools')}">
 <button type="button" id="cn-free" aria-pressed="false" title="${t('在图上自由选价和时间','Choose a time and price')}">${icon('pointer')}<span>${t('十字线','Cursor')}</span></button>${buttons}
 </nav>
 <div id="cn-guide" hidden><span id="cn-cursor-read"></span><button type="button" id="cn-cursor-alert">${icon('bell')}${t('设提醒','Set alert')}</button></div>
 <div id="cn-position-strip" hidden><span id="cn-position-return"></span><button type="button" id="cn-hide-cost">${t('隐藏','Hide')}</button></div>`;
}
export function sheetView(t,icon){
 return `<dialog id="cn-research" aria-label="${t('品种研究','Instrument research')}">
 <header><div><small id="cn-study-code"></small><strong id="cn-study-name"></strong></div>
 <button type="button" aria-label="${t('关闭研究面板','Close research')}" id="cn-study-close">${icon('cross')}</button></header>
 <nav id="cn-study-tabs">${sections.map(([id,z,e])=>`<button type="button" data-study="${id}">${t(z,e)}</button>`).join('')}</nav>
 <div id="cn-study-body"></div>
 <div id="cn-study-status" role="status" hidden></div>
 </dialog>`;
}
export function node(tag,cls='',text){
 const n=document.createElement(tag);
 if(cls)n.className=cls;
 if(text!=null)n.textContent=text;
 return n;
}
export function action(label,fn,style='',id){
 const b=node('button',style,label);b.type='button';b.onclick=fn;
 if(id)b.id='cn-'+id;
 return b;
}
export function link(title,url){
 const a=node('a','cn-study-link',title+' ↗');
 a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';return a;
}
export function field(label,value,signed){
 const b=node('div','cn-datum'),v=node('strong','',value);
 if(Number.isFinite(signed))v.dataset.move=signed>0?'up':signed<0?'down':'';
 b.append(node('small','',label),v);return b;
}
export const subtitle=text=>node('h3','cn-study-title',text);
export const hint=text=>node('small','cn-study-hint',text);
export function line(...items){
 const n=node('div','cn-study-line');n.append(...items);return n;
}
export function grid(...items){
 const n=node('div','cn-study-grid');n.append(...items);return n;
}
export function labelInput({id,label,value='',tip='',limit=16,multiline=false,mode='decimal'}){
 const container=node('label','cn-study-label'),input=node(multiline?'textarea':'input');
 input.id='cn-'+id;input.maxLength=limit;input.autocomplete='off';input.spellcheck=false;
 if(multiline)input.rows=3;
 else{input.inputMode=mode;input.type='text';}
 input.placeholder=tip;input.value=value??'';
 container.append(label,input);return container;
}
export function miniTrace(points,event,t){
 const chart=node('canvas','cn-study-plot');chart.width=784;chart.height=202;
 chart.setAttribute('role','img');chart.setAttribute('aria-label',event?t('前五分钟至第十五根分钟柱的价格变化','Change over five prior bars and fifteen event bars'):t('最近已收盘日线','Recent closed daily bars'));
 const c=chart.getContext('2d'),arr=points.filter(Number.isFinite);
 if(!arr.length)return chart;
 const min=Math.min(...arr,0),max=Math.max(...arr,0),span=max-min||1;
 const x=i=>22+740*i/Math.max(1,points.length-1),y=v=>172-140*(v-min)/span;
 c.lineWidth=2;c.strokeStyle='#8ca2bd66';c.setLineDash([6,6]);
 c.beginPath();c.moveTo(20,y(0));c.lineTo(764,y(0));c.stroke();
 if(event){
  c.beginPath();c.moveTo(x(4),12);c.lineTo(x(4),184);c.strokeStyle='#dc932c';c.stroke();
 }
 c.setLineDash([]);c.beginPath();c.strokeStyle='#478eeb';c.lineWidth=3;
 points.forEach((v,i)=>{
  if(Number.isFinite(v)){
    if(Number.isFinite(points[i-1]))c.lineTo(x(i),y(v));else c.moveTo(x(i),y(v));
  }
 });
 c.stroke();
 if(event)for(const i of [4,5,9,19]){
  if(!Number.isFinite(points[i]))continue;
  c.fillStyle=i===4?'#dc932c':'#478eeb';c.beginPath();c.arc(x(i),y(points[i]),6,0,2*Math.PI);c.fill();
 }
 return chart;
}
export function fundPicker(t,open){
 const list=node('div','cn-fund-list');
 for(const a of funds){
  const b=action('',()=>open(a.symbol));
  b.append(node('span','',t(a.name,a.en)),node('small','',a.code+'  ↗'));list.append(b);
 }
 return list;
}
