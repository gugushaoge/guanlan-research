// Run with an empty loopback test profile only. This account is disposable.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {unlockTestPage} from './browser-test-account.mjs';

const url=new URL(process.env.GUANLAN_TEST_URL);
assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&process.env.GUANLAN_TEST_CREATE==='1');
const output=process.env.GUANLAN_TEST_OUTPUT;
if(output)await mkdir(output,{recursive:true});
const browser=await chromium.launch(process.env.GUANLAN_TEST_CHROMIUM?
  {executablePath:process.env.GUANLAN_TEST_CHROMIUM}:{channel:'chrome'});
const page=await browser.newPage({locale:'zh-CN',viewport:{width:1360,height:840}});
const report={errors:[],studies:[],skipped:[],scenes:[],clicks:0};
const $=s=>page.locator(s).first();
const click=async s=>{await $(s).click();report.clicks++;};
const save=async()=>{if(output)await writeFile(join(output,'catalog.json'),JSON.stringify(report,null,2));};
const shot=async name=>{
  report.scenes.push(name);await page.waitForTimeout(200);
  if(output)await page.screenshot({path:join(output,name+'.png')});
  await save();
};
page.setDefaultTimeout(8000);
page.on('pageerror',e=>report.errors.push(e.message.slice(0,95)));
try{
  process.env.GUANLAN_TEST_USERNAME='study'+randomBytes(8).toString('hex');
  process.env.GUANLAN_TEST_PASSWORD=randomBytes(22).toString('base64url');
  await page.goto(url.href);await $('#account-username').waitFor();await unlockTestPage(page);
  await $('#gp-manage').waitFor();
  await click('#overseas-open');await click('[data-market-asset=btc]');
  await $('#overseas').waitFor({state:'hidden'});
  await page.keyboard.press('Alt+Shift+N');
  await $('#new-workspace-name').fill('指标核对');await click('[data-gp-template=one]');
  await click('.navigation [data-desk-tool=indicators]');await $('#gq-find').waitFor();
  const add='[data-study-add]',on='[data-study-name]';
  const types=await page.locator(add).evaluateAll(items=>items.map(b=>b.dataset.studyAdd));
  report.total=types.length;assert(types.length>20);assert.equal(new Set(types).size,types.length);
  const count=()=>page.locator(on).count();
  const remove=async type=>click(`[data-study-name="${type}"] [data-remove]`);
  const initial=await page.locator(on).evaluateAll(rows=>rows.map(r=>r.dataset.studyName));
  for(const type of initial)await remove(type);
  assert.equal(await count(),0);
  await shot('catalog');
  for(const type of types){
    assert(/^[\w-]+$/.test(type));
    await click(`[data-study-add="${type}"]`);
    const active=$(`[data-study-name="${type}"]`);
    if(!await active.isVisible())await active.waitFor({timeout:1100}).catch(()=>{});
    if(!await active.isVisible()){report.skipped.push(type);continue;}
    if(['macd','bollinger-bands','average-true-range'].includes(type))await shot(type);
    await remove(type);await active.waitFor({state:'detached'});
    report.studies.push(type);
    if(report.studies.length%15===0)await save();
  }
  assert.equal(await count(),0);await click('#gq-desk [data-gq-close]');
  for(const [template,n] of [['two',2],['copy',2],['four',4]]){
    await click('#add-workspace-tab');await click(`[data-gp-template="${template}"]`);
    await page.waitForFunction(n=>document.querySelectorAll('.chart-card').length===n,n);
    await shot(template);
    if(template==='four'){
      await page.setViewportSize({width:860,height:600});
      await page.waitForFunction(()=>{
        const r=document.querySelector('.gp-item[data-current=true]').getBoundingClientRect();
        const v=document.querySelector('.gp-scroll').getBoundingClientRect();
        return r.left>=v.left-1&&r.right<=v.right+1;
      });
      await shot('narrow-four');
      await page.setViewportSize({width:1360,height:840});
    }
  }
  await click('#gp-manage');
  const id=await $('.gp-row[data-active=true] [data-gp-go]').getAttribute('data-gp-go');
  await click(`[data-gp-move="${id}"][data-step="-1"]`);
  await click(`[data-gp-edit="${id}"]`);
  await $('#gp-edit-form [name=name]').fill('四图观察');
  await $('#gp-edit-form [name=group]').fill('研究');await click('#gp-edit-form button');
  await $('#gp-group').selectOption('研究');assert.equal(await page.locator('.gp-item').count(),1);
  await click('#gp-manage');await $('#gp-group').selectOption('');
  assert.equal(await page.locator('.gp-item').count(),4);
  await click(`.gp-scroll [data-gp-close="${id}"]`);
  await click('#gp-manage');await shot('closed');
  page.once('dialog',d=>d.dismiss());await click(`[data-delete-custom-workspace="${id}"]`);
  assert.equal(await page.locator(`[data-delete-custom-workspace="${id}"]`).count(),1);
  page.once('dialog',d=>d.accept());await click(`[data-delete-custom-workspace="${id}"]`);
  await page.waitForFunction(key=>!document.querySelector(`[data-delete-custom-workspace="${key}"]`),id);
  await click('[data-new-template=global]');
  for(const id of ['indicators','screener','strategy','orders','portfolio']){
    await click('#add-workspace-tab');await click(`[data-gp-workflow="${id}"]`);
    await $(`#gq-desk[data-tool="${id}"]`).waitFor();
    await click('#gq-desk [data-gq-close]');
  }
  await click('#gq-custom');
  const box='#gq-desk input[value=strategy]';
  await click(box);assert.equal(await page.locator('.gq-dock [data-desk-tool=strategy]').count(),0);
  await click(box);assert.equal(await page.locator('.gq-dock [data-desk-tool=strategy]').count(),1);
  await click('#gq-picker');await shot('page-list');
  await click('[data-new-template=compare]');await $('#compare-heading').waitFor();
  await click('.workspace-tabs [data-workspace=global]');
  assert.deepEqual(report.skipped,[]);assert.deepEqual(report.errors,[]);
  report.finished=true;
}catch(e){
  report.failed=e.message.slice(0,360);await shot('failed');process.exitCode=1;
}finally{
  await save();console.log(JSON.stringify({total:report.total,verified:report.studies.length,skipped:report.skipped,
    errors:report.errors,clicks:report.clicks,failed:report.failed}));
  await browser.close();
}
