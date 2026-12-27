// Only for a new disposable loopback account. No broker or third-party model.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {unlockTestPage} from './browser-test-account.mjs';

const url=new URL(process.env.GUANLAN_TEST_URL);
assert.equal(url.hostname,'127.0.0.1');assert.equal(process.env.GUANLAN_TEST_CREATE,'1');
const output=process.env.GUANLAN_TEST_OUTPUT,results=[];
if(output)await mkdir(output,{recursive:true});
const browser=await chromium.launch(process.env.GUANLAN_TEST_CHROMIUM?{executablePath:process.env.GUANLAN_TEST_CHROMIUM}:{channel:'chrome'});
// Model a two-bar quote arriving before a longer history. Keep synthetic
// observations outside the user's chart cache, even in a disposable account.
async function verifyStudyUpdate(page){
  const result=await page.evaluate(async()=>{
    const {strategyView}=await import('/desk-research.js');
    const {sampleWindow}=await import('/desk-study.js');
    const bars=Array.from({length:500},(_,i)=>({time:1500000000+i*86400,close:10+i%11}));
    const base={asset:{id:'demo',symbol:'DEMO'},tf:'1d',source:'binance',config:{}};
    const series=rows=>({assetId:'demo',timeframe:'1d',source:{id:'binance'},bars:rows});
    const window=sampleWindow({...base,snapshot:series(bars.slice(-160))});
    const quote={...base,window,snapshot:series(bars.slice(-2))};
    const history={...base,window,snapshot:series(bars)};
    function setup(){
      const body=document.createElement('div');
      const view=strategyView(body,quote,{readCurrent:()=>history});
      return {body,view};
    }
    const auto=setup(),input=auto.body.querySelector('[name=horizon]');
    const ready=auto.view.receive(history);
    const count=auto.body.querySelector('#gq-span')?.dataset.count;
    const unchanged=input===auto.body.querySelector('[name=horizon]');
    const replaced=auto.view.receive({...history,snapshot:series(bars)});
    auto.view.dispose();
    const draft=setup(),field=draft.body.querySelector('[name=horizon]');
    field.value='11';field.dispatchEvent(new Event('input',{bubbles:true}));
    const edited=draft.view.receive(history);
    const preserved=field.value==='11'&&!draft.body.querySelector('#gq-span');
    draft.view.dispose();
    const closed=setup();closed.view.dispose();
    return {ready,count,unchanged,replaced,edited,preserved,closed:closed.view.receive(history)};
  });
  assert.deepEqual(result,{ready:true,count:'159',unchanged:true,replaced:false,edited:false,preserved:true,closed:false});
}
async function verify(width,height,locale,mobile){
  const ctx=await browser.newContext({viewport:{width,height},locale,hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1});
  const page=await ctx.newPage();
  const name=locale+'-'+width;
  const report={name,steps:[],errors:[],leaks:[],overflow:[],buttons:0};results.push(report);
  page.setDefaultTimeout(11500);
  page.on('pageerror',err=>report.errors.push(err.message.slice(0,140)));
  // A unique, synthetic paper value must never enter any URL or request body.
  const probe='7.384591';
  page.on('request',req=>{
    if([req.url(),req.postData()].some(s=>s?.includes(probe)))report.leaks.push('private-value');
    if(/\/(trade|orders?|broker)(\/|$)/.test(new URL(req.url()).pathname))report.leaks.push('order');
  });
  const $=s=>page.locator(s).first();
  const click=async s=>{report.buttons++;if(mobile)await $(s).tap();else await $(s).click();};
  const view=async key=>{
    await page.waitForTimeout(140);
    const clipped=await page.evaluate(()=>{
      const panel=document.querySelector('#gq-desk:not([hidden]),.gp-picker');
      const issues=[];
      if(document.documentElement.scrollWidth>innerWidth+1)issues.push('root');
      if(panel){
        const r=panel.getBoundingClientRect();
        if(r.x< -1||r.right>innerWidth+2||r.bottom>innerHeight+2||r.top< -1)issues.push('panel');
        for(const b of panel.querySelectorAll('.gq-body,.gq-tabs,.gq-head,.gp-form,.gp-row,.gq-inline,.gq-fields,.gq-detached,.gq-study,.gq-event,article')){
          if(b.clientWidth>0&&b.scrollWidth>b.clientWidth+2)issues.push(b.id||b.className||b.tagName);
        }
      }
      return [...new Set(issues)];
    });
    if(clipped.length)report.overflow.push([key,clipped]);
    report.steps.push(key);
    if(output)await page.screenshot({path:join(output,name+'-'+key+'.png')});
  };
  const open=async id=>click((mobile?'.gp-mobile':id==='indicators'?'.navigation':'.gq-dock')+' [data-desk-tool="'+id+'"]');
  const tab=id=>click('#gq-desk .gq-tabs [data-desk-tool="'+id+'"]');
  const close=()=>click('#gq-desk [data-gq-close]');
  async function login(fresh){
    process.env.GUANLAN_TEST_CREATE=fresh?'1':'0';
    if(fresh){
      process.env.GUANLAN_TEST_USERNAME='lab'+randomBytes(7).toString('hex');
      process.env.GUANLAN_TEST_PASSWORD=randomBytes(22).toString('base64url');
    }
    await $('#account-username').waitFor();await unlockTestPage(page);
    await page.waitForSelector('#gp-manage',{state:'attached'});
  }
  try{
    await page.goto(url.href);await login(true);
    await verifyStudyUpdate(page);report.historyDelivery=true;
    if(mobile)await click('#tv-mobile-tabbar [data-mobile-tab=chart]');
    else{
      // Leave the central loading overlay alone while selecting a different slot.
      await $('#chart-surface-2').click({position:{x:24,y:78}});report.buttons++;
      await page.waitForFunction(()=>document.querySelector('[data-chart-index="2"]')?.classList.contains('selected'));
      await click('.workspace-tabs [data-workspace=compare]');await click('.workspace-tabs [data-workspace=global]');
      assert(await $('[data-chart-index="2"].selected').count());
    }
    await view('initial');
    await click(mobile?'[data-gp-new]':'#add-workspace-tab');await view('new');
    await $('#new-workspace-name').fill(locale.startsWith('zh')?'趋势跟踪':'Trend study');
    await click('[data-gp-template=one]');
    await page.waitForFunction(()=>document.querySelectorAll('.chart-card').length===1||document.body.classList.contains('tv-mobile'));
    await view('created');
    if(!mobile){
      await click('#gp-manage');await $('#gp-edit-form [name=group]').fill('ETF');
      await click('#gp-edit-form button');await click('[data-gp-pin]');await view('pinned');
      assert.equal(await $('[data-gp-pin]').getAttribute('aria-pressed'),'true');
      await click('[data-gp-pin]');await click('[data-gp-go]');
      await click('.gp-scroll [data-gp-close]');await click('#gp-manage');await click('[data-gp-go]');
      assert.equal(await $('.gp-item[data-current=true] .workspace-tab span').textContent().then(s=>s.trim()),locale.startsWith('zh')?'趋势跟踪':'Trend study');
    }
    await open('indicators');
    await $('#gq-find').waitFor();
    report.studies=await page.locator('[data-study-add]').count();assert(report.studies>10);
    await $('#gq-find').fill('rsi');
    await click('[data-star="rsi"]');await click('#gq-stars');
    await click('[data-study-add="rsi"]');await $('#gq-installed [data-length]').waitFor();
    await $('#gq-installed [data-length]').fill('11');await $('#gq-installed [data-length]').press('Tab');
    await view('study');await close();
    if(!mobile){
      await click('.workspace-tabs [data-workspace=global]');
      await open('indicators');await $('#gq-find').waitFor();
      assert.equal(await page.locator('#gq-installed [data-length]').count(),0);await close();
      await click('.gp-scroll [data-custom-workspace]');await open('indicators');
      assert.equal(await $('#gq-installed [data-length]').inputValue(),'11');
    }else await open('indicators');
    // Volume is supplied by some instruments. It must survive removal of RSI.
    const present=()=>page.locator('#gq-installed [data-study-name]').evaluateAll(rows=>rows.map(r=>r.dataset.studyName).sort());
    const remove=async id=>{await click('[data-study-name="'+id+'"] [data-remove]');await $('[data-study-name="'+id+'"]').waitFor({state:'detached'});};
    const baseline=(await present()).filter(type=>type!=='rsi');
    await remove('rsi');
    assert.deepEqual(await present(),baseline);
    for(const id of ['sma,ema','rsi,macd','average-true-range,rsi']){
      await click('[data-kit="'+id+'"]');
      const types=id.split(',');
      for(const type of types)await $('[data-study-name="'+type+'"]').waitFor();
      assert.deepEqual(await present(),[...baseline,...types].sort());
      for(const type of types)await remove(type);
      assert.deepEqual(await present(),baseline);
    }
    await tab('screener');
    await $('#gq-screen [name=market]').selectOption('crypto');
    await click('#gq-fetch');await page.waitForFunction(()=>document.querySelector('#gq-stop')?.hidden);
    await click('#gq-mode');await view('cards');
    report.hits=await page.locator('[data-study-hit]').count();
    if(report.hits){
      await click('#gq-sort');await click('#gq-sort');
      await click('#gq-more-filters summary');
      await $('#gq-screen [name=threshold2]').fill('110');
      assert.equal(await page.locator('[data-study-hit]').count(),0);
      await $('#gq-screen [name=threshold2]').fill('0');
      await $('#gq-screen [name=column1]').selectOption('drawdown');
      await $('#gq-screen [name=query]').fill('ETH');
      await click('#gq-shelves');await $('#gq-screen [name=preset]').fill('Study <A>');
      await click('#gq-pin');await view('filters');
      assert.equal(await $('[data-preset]').textContent(),'Study <A>');
      await click('#gq-clear');await click('[data-preset]');
      assert.equal(await $('#gq-screen [name=query]').inputValue(),'ETH');
      assert.equal(await $('#gq-screen [name=threshold2]').inputValue(),'0');
      assert.equal(await $('#gq-screen [name=column1]').inputValue(),'drawdown');
      await $('#gq-screen [name=query]').fill('');
      await $('#gq-screen [name=threshold2]').fill('');
      await click('#gq-more-filters summary');await click('#gq-shelves');
      await click('[data-study-hit]');
      await $('#gq-rule [name=kind]').selectOption('rsi');await click('#gq-rule .gq-primary');
      await view('signal');
      assert(await $('#gq-study .gq-chart').count()||await $('#gq-study p').count());
      assert.equal(await $('#gq-link-result').isVisible(),true);
      const count=await $('#gq-span').getAttribute('data-count');
      const original=await $('#gq-study .gq-pair').innerText();
      const paperCode=await $('.gq-context b').innerText();
      await tab('orders');assert.equal(await $('#gq-place [name=code]').inputValue(),paperCode);
      await tab('strategy');
      await click('#gq-desk .gq-context [data-desk-tool=screener]');
      if(!mobile){
        assert.equal(await $('#gq-screen [name=market]').inputValue(),'crypto');
        await click('[data-study-hit]');
        const selected=await $('.gq-context b').innerText();
        await click('#gq-link-result');
        assert.equal(await $('.gq-context b').innerText(),selected);
        assert.equal(await page.locator('.gq-detached').count(),0);
        await $('#gq-study .gq-chart').waitFor();
        assert.equal(await $('#gq-span').getAttribute('data-count'),count);
        assert.equal(await $('#gq-study .gq-pair').innerText(),original);
        report.linked=Number(count);
        if(await $('#gq-mark').count()){
          await click('#gq-mark');assert.equal(await $('#gq-mark').getAttribute('aria-pressed'),'true');
          await click('.gq-event[data-event]');await view('marked');
          await click('#gq-mark');assert.equal(await $('#gq-mark').getAttribute('aria-pressed'),'false');
          report.marks=true;
        }
        await click('#gq-latest');
        report.latest=Number(await $('#gq-span').getAttribute('data-count'));assert(report.latest>=report.linked);
        await tab('screener');
      }
    }
    await click('#gq-clear');await $('#gq-screen [name=focus]').selectOption('3');
    await click('#gq-screen [type=submit]');await click('#gq-clear');
    await tab('strategy');await $('#gq-rule [name=kind]').selectOption('channel');
    await $('#gq-rule [name=period]').fill('10');await click('#gq-rule .gq-primary');
    await view('rule');
    const fixture={version:1,interval:'1d',symbol:'TEST',closed:true,parameters:{fast:2,slow:5},
      bars:Array.from({length:42},(_,i)=>({time:1500000000+86400*i,close:20+Math.sin(i)}))};
    await click('#gq-import summary');
    await $('#gq-import input').setInputFiles({name:'local.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
    await $('#gq-local button').waitFor();assert((await $('#gq-local').innerText()).includes('TEST'));
    const daily={version:1,closed:true,source:'tushare',api:'fund_daily',
      rows:[{ts_code:'518880.SH',trade_date:'20250103',close:4},{ts_code:'518880.SH',trade_date:'20250102',close:5}]};
    await $('#gq-import input').setInputFiles({name:'fund.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(daily))});
    await page.waitForFunction(()=>document.querySelector('#gq-local')?.textContent.includes('518880.SH'));
    // These synthetic prices remain local to the importer.
    const stamp=Date.parse('2026-01-06T10:14:00+08:00')/1000;
    const signal={version:1,source:'event',publishedAt:stamp+29,closed:true,symbol:'SH518880',interval:'1m',
      bars:Array.from({length:20},(_,i)=>({time:stamp+(i-5)*60,close:10+(i%3)*.05,volume:100+i}))};
    await $('#gq-import input').setInputFiles({name:'event.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(signal))});
    await $('.gq-event-grid').waitFor();
    assert.equal(await page.locator('.gq-event-grid>div').count(),3);
    assert.equal(await $('.gq-event-grid').getAttribute('data-cn-market'),'true');
    if(locale.startsWith('en'))assert.equal(await $('.gq-event-grid span').innerText(),'1 bar');
    await $('#gq-local button').scrollIntoViewIfNeeded();await view('event-json');
    const [download]=await Promise.all([page.waitForEvent('download'),click('#gq-local button')]);
    const data=JSON.parse(await readFile(await download.path(),'utf8'));
    assert.equal(data.publishedAt,signal.publishedAt);
    assert.deepEqual(data.windows.map(r=>r.available),[true,true,true]);
    assert(!data.bars);await download.delete();
    await click('#gq-defaults');
    await tab('orders');
    assert.equal(await $('#gq-place [name=limit]').inputValue(),'');
    await $('#gq-place [name=code]').fill('SH518880');
    await $('#gq-place [name=qty]').fill('100');await $('#gq-place [name=limit]').fill('7.5');
    await click('#gq-place .gq-primary');await click('[data-open-fill]');
    await $('[data-action=fill] [name=price]').fill('7.6');await click('[data-action=fill] button');
    await page.waitForFunction(()=>document.querySelector('[data-action=fill] [role=status]')?.textContent);
    assert(await $('#gq-target').isVisible());
    await view('blocked');
    await $('[data-action=fill] [name=price]').fill(probe);await $('[data-action=fill] [name=fee]').fill('1.20');
    await click('[data-action=fill] button');await $('[data-status=filled]').waitFor();
    await view('filled');
    await click('[data-orders=filled]');assert.equal(await page.locator('[data-status=filled]').count(),1);
    await click('[data-orders=pending]');assert.equal(await page.locator('[data-status=filled]').count(),0);
    await click('[data-orders=history]');
    await tab('portfolio');await $('[data-position=SH518880]').waitFor();
    await $('[data-action=mark] [name=price]').fill('7.55');await click('[data-action=mark] button');
    await page.waitForFunction(()=>document.querySelector('[data-position]')?.innerText.includes('15.3409'));
    assert.equal(await $('.gq-weight progress').getAttribute('value'),'100');
    await view('portfolio');await click('#gq-private summary');
    assert.equal(await page.locator('[data-local-holding]').count(),0);
    await click('[data-paper-sell]');assert.equal(await $('#gq-place [name=side]').inputValue(),'sell');
    await $('#gq-place [name=qty]').fill('10');await $('#gq-place [name=limit]').fill('8.25');
    await click('#gq-place .gq-primary');await click('[data-action=cancel] button');
    await $('[data-status=cancelled]').waitFor();await close();
    if(!mobile){
      await click('#gq-custom');await click('[data-side=bottom]');await tab('screener');await view('bottom');
      await click('#gq-desk [data-gq-options]');await click('[data-side=side]');await close();
    }
    if(mobile)await click('#tv-mobile-tabbar [data-mobile-tab=watchlist]');
    await click(mobile?'#mobile-cn-open':'#cn-open');await click('#cn-theme');
    await view('china');
    await click('#gq-cn-all');await tab('strategy');await view('domestic-study');
    await click('[data-gq-research=factor]');
    await $('#cn-study-tabs [data-study=factor][aria-pressed=true]').waitFor();await view('event-factor');
    await click('#cn-study-close');await click('#gq-cn-all');await tab('strategy');
    await click('[data-gq-research=alerts]');
    await $('#cn-study-tabs [data-study=alerts][aria-pressed=true]').waitFor();
    for(const side of ['upper','lower'])assert.equal(await $('#cn-'+side).inputValue(),'');
    await view('level-form');await click('#cn-study-close');
    await click('#gq-cn-all');await tab('portfolio');await view('light-portfolio');await close();
    if(!mobile&&width>=1250){
      await click('#gq-cn-copy');assert(await $('.gp-item[data-current=true]').count());
      await view('china-page');
      assert.equal(await $('#cn-open').getAttribute('aria-current'),'page');
      if(await $('[data-cn-fallback]').isVisible()){
        await click('[data-cn-fallback]');await $('#cn-study-close').waitFor();
        await view('fallback');
        await click('#cn-study-close');await click('#cn-back');report.fallback=true;
      }
    }else await click('#cn-back');
    if(!mobile)await click('#save-workspace');
    await page.waitForTimeout(500);
    await page.reload();await login(false);await open('portfolio');
    await $('[data-position=SH518880]').waitFor();assert((await $('[data-position]').innerText()).includes('15.3409'));
    await view('reopened');
    if(report.hits){
      await tab('screener');await click('#gq-shelves');
      assert.equal(await $('[data-preset]').textContent(),'Study <A>');
      page.once('dialog',d=>d.accept());await click('[data-drop]');
      await page.waitForFunction(()=>!document.querySelector('[data-drop]'));report.screens=true;
    }
    assert.deepEqual(report.leaks,[]);
    if(!mobile){
      await page.reload();await login(true);await open('portfolio');
      assert.equal(await page.locator('[data-position]').count(),0);
      assert.equal(await page.locator('.gp-item').count(),0);
    }
    assert.deepEqual(report.errors,[]);
  }catch(e){
    console.error(name,report.steps.at(-1),e.message.slice(0,510),report.errors);
    if(output)await page.screenshot({path:join(output,name+'-failed.png')}).catch(()=>{});
    report.failure=true;
  }finally{
    await ctx.close();
    if(output)await writeFile(join(output,'report.json'),JSON.stringify(results,null,2));
    console.log(name,report.buttons,report.steps.length,report.studies,report.hits,JSON.stringify(report.overflow));
  }
}
try{
 for(const args of [[1440,900,'zh-CN',false],[1280,850,'en-US',false],[390,844,'zh-CN',true],[320,690,'en-US',true]])await verify(...args);
 assert(results.every(r=>!r.failure&&!r.overflow.length));
}finally{await browser.close();}
