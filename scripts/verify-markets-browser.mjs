// Run against a temporary local data directory, never an existing account.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {unlockTestPage} from './browser-test-account.mjs';

const url=new URL(process.env.GUANLAN_TEST_URL);
assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&process.env.GUANLAN_TEST_CREATE==='1');
const dir=process.env.GUANLAN_TEST_OUTPUT;
if(dir)await mkdir(dir,{recursive:true});
const browser=await chromium.launch(process.env.GUANLAN_TEST_CHROMIUM?
  {executablePath:process.env.GUANLAN_TEST_CHROMIUM}:{channel:'chrome'});
const results=[];
async function verify([width,height,locale,touch]){
 const label=locale+'-'+width;
 const ctx=await browser.newContext({locale,viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
 const page=await ctx.newPage(),errors=[];
 const result={label,views:{},errors};results.push(result);
 page.setDefaultTimeout(15000);
 page.on('pageerror',e=>errors.push(e.name+' '+e.message.slice(0,110)));
 const pick=s=>page.locator(s).first();
 const click=async s=>touch?pick(s).tap():pick(s).click();
 async function snapshot(key){
  await page.waitForTimeout(160);
  const check=await page.evaluate(()=>{
   const rect=n=>n.getBoundingClientRect();
   const box=document.querySelector('dialog[open]')||document.body;
   const header=box.id==='cn-desk'?box.querySelector('.cn-head'):box.id==='overseas'?box.querySelector('header'):
      document.body.classList.contains('tv-mobile')?document.querySelector('.market-touch'):document.querySelector('.workspace-header');
   const visible=[...header.querySelectorAll('button:not([disabled]),span[aria-current]')].filter(n=>n.offsetWidth>0);
   const missing=visible.filter(n=>{
    const r=rect(n);
    if(r.left< -1||r.right>innerWidth+1||r.width<1||r.top< -1)return true;
    return !n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
   }).map(n=>n.id||n.getAttribute('aria-label')||n.tagName);
   return {width:innerWidth,header:[Math.round(rect(header).width),Math.round(rect(header).height)],missing,
     rootOverflow:document.documentElement.scrollWidth-innerWidth,top:box.id||'workspace',
     clipped:Math.round(Math.max(0,rect(box).right-innerWidth,-rect(box).x)),
     marketText:header.querySelector('.market-switch')?.innerText||header.innerText.slice(0,24),
     theme:document.documentElement.dataset.theme,lang:document.documentElement.lang};
  });
  result.views[key]=check;
  if(dir)await page.screenshot({path:join(dir,label+'-'+key+'.png')});
 }
 try{
  await page.goto(url.href);await pick('#account-username').waitFor();
  process.env.GUANLAN_TEST_USERNAME='lab'+randomBytes(7).toString('hex');
  process.env.GUANLAN_TEST_PASSWORD=randomBytes(22).toString('base64url');
  await unlockTestPage(page);
  const mobile=await page.locator('body').evaluate(n=>n.classList.contains('tv-mobile'));
  result.mobile=mobile;
  const market=mobile?'#mobile-overseas-open':'#overseas-open';
  const china=mobile?'#mobile-cn-open':'#cn-open';
  if(mobile)await click('#tv-mobile-tabbar [data-mobile-tab=watchlist]');
  await pick(market).waitFor();await snapshot('base');
  await click(market);await pick('#overseas[open]').waitFor();
  const items=()=>page.locator('#overseas [data-market-asset]').evaluateAll(rows=>rows.map(n=>n.dataset.marketAsset));
  result.items=await items();assert(!result.items.includes('sh'));assert.equal(await pick('#region-title').innerText(),locale==='en-US'?'Overseas':'海外市场');assert(result.items.includes('hsi'));
  await snapshot('markets');
  for(const [key,asset] of [['us','spx'],['hk','hsi'],['fx','dxy'],['commodity','gold'],['crypto','btc']]){
   await click('#overseas [data-region="'+key+'"]');assert((await items()).includes(asset));
  }
  await click('#overseas [data-region=hk]');await click('#overseas [data-market-asset=hsi]');
  await pick('#overseas').waitFor({state:'hidden'});await page.waitForFunction(()=>document.querySelector('.chart-card.selected')?.textContent.includes('HSI'));
  await snapshot('chart');
  if(mobile)await click('#tv-mobile-tabbar [data-mobile-tab=watchlist]');
  await click(china);await pick('#cn-back').waitFor();await snapshot('domestic');
  await click('#cn-theme');await snapshot('theme');
  await click('#cn-back');await pick(market).waitFor();await snapshot('return');
  assert.notEqual(result.views.theme.theme,result.views.domestic.theme);
  assert(await page.locator('.chart-card.selected').first().evaluate(n=>n.textContent.includes('HSI')));
  await click(market);await pick('#overseas [data-region=hk][aria-pressed=true]').waitFor();
  await click('#overseas .region-close');
  assert.equal(errors.length,0);
  result.complete=true;
 }catch(e){
   result.failure=e.message.split('\n').slice(0,3).join(' ').slice(0,165);
   if(dir&&await page.locator('#account-gate').isHidden())await page.screenshot({path:join(dir,label+'-failure.png')}).catch(()=>{});
 }finally{
   await ctx.close();
   if(dir)await writeFile(join(dir,'markets.json'),JSON.stringify(results,null,2));
   console.log(label,JSON.stringify({complete:!!result.complete,issue:result.failure,errors:errors.length}));
 }
}
try{
 for(const item of [[1440,900,'zh-CN',false],[1280,800,'en-US',false],[1024,720,'zh-CN',false],
  [860,600,'en-US',false],[768,1024,'zh-CN',true],[430,932,'en-US',true],[390,844,'zh-CN',true],
  [360,780,'en-US',true],[320,680,'zh-CN',true]])await verify(item);
 assert(results.every(x=>x.complete&&Object.values(x.views).every(v=>!v.clipped&&v.rootOverflow<=1&&!v.missing.length)));
}finally{await browser.close();}
