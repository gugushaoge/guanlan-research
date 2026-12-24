import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {mkdtemp,writeFile,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {dailyEntry,dailyFile,normalizePack,packReader,dailyReader} from '../desktop/daily-pack.mjs';
import {indices,shareFor} from '../prototype/cn-market.js';
import {dailySymbols,dailySpec,dailySeries} from '../prototype/cn-daily.js';

const through='2026-12-23',checked='2026-12-24T10:10:10+08:00';
const at=Date.parse(checked)/1000;
const assets=dailySymbols.map(symbol=>indices.find(a=>a.symbol===symbol)||shareFor(symbol));
function entry(a){
  const spec=dailySpec(a),k=spec.kind;
  const data={...spec,source:'SparkData',symbol:a.symbol,from:'2026-10-24',until:through,checked,
    rows:[{[k+'name']:a.name,[k+'code']:a.code,ifsuspend:a.etf?'未停牌':a.share?'否':undefined,
      tradingday:through,openprice:10,closeprice:10.12,highprice:11,lowprice:9,prevcloseprice:10,
      turnovervolume:530,turnovervalue:300,extra:'drop'}],other:'drop'};
  if(k==='stock')data.halts=[];
  return data;
}
const sample=()=>({version:1,through,series:assets.map(entry)});
async function folder(t){
  const dir=await mkdtemp(join(tmpdir(),'daily-test-'));
  t.after(()=>rm(dir,{force:true,recursive:true}));
  return dir;
}
test('only the approved research fields and 16 unambiguous instruments are projected',()=>{
  const pack=normalizePack(sample(),at);
  assert.equal(pack.series.length,16);
  assert(!JSON.stringify(pack).includes('drop'));
  for(const [i,item] of pack.series.entries()){
    const d=dailySeries(item,assets[i],at);
    assert.equal(d.bars[0].volume,530);assert.equal(d.until,through);
    assert.equal(d.stale,false);assert.equal(dailySeries(item,assets[i],at+86400).stale,true);
  }
  const first=entry(assets[0]);
  for(const patch of [{source:'other'},{symbol:'0.000001'},{provider:'000300.SZ'},{checked:'2030-01-01'}]){
    assert.throws(()=>dailyEntry({...first,...patch},at));
  }
  assert.throws(()=>normalizePack({...sample(),series:[first,first]},at));
  assert.throws(()=>normalizePack({...sample(),through:'2026-12-24'},at));
  first.rows[0].turnovervolume=-5;
  assert.throws(()=>dailyEntry(first,at));
});
test('invalid, missing, oversized and linked files clear prior desktop availability',async t=>{
  const dir=await folder(t),file=join(dir,dailyFile),get=packReader(dir);
  assert.equal(await get(),null);
  await writeFile(file,JSON.stringify(sample()));
  assert.equal((await get()).series.length,16);
  await writeFile(file,'{}');assert.equal(await get(),null);
  await writeFile(file,Buffer.alloc(2*1024*1024+1));assert.equal(await get(),null);
  if(process.platform!=='win32'){
    await rm(file);
    const other=join(dir,'other.json');
    await writeFile(other,JSON.stringify(sample()));await symlink(other,file);
    assert.equal(await get(),null);
  }
});
test('desktop daily reads require a current account, contain no model actions, and reject extra fields',async t=>{
  const dir=await folder(t),file=join(dir,dailyFile);
  const session={};let active=session,reads=0;
  const serve=dailyReader({accounts:{session:()=>{reads++;return active;}},send:(res,status,body)=>Object.assign(res,{status,body})},dir);
  async function request(route,body={},method='POST'){
    const req=Readable.from([Buffer.from(JSON.stringify(body))]),res={};
    req.method=method;await serve(req,res,route,session,'test');return res;
  }
  assert.equal((await request('models')).body.daily,false);
  await writeFile(file,JSON.stringify(sample()));
  const info=await request('models');
  assert.equal(info.body.dailyThrough,through);assert.deepEqual(info.body.models,[]);
  assert.equal((await request('daily',{symbol:'1.518880'})).body.symbol,'1.518880');
  assert.equal((await request('daily',{symbol:'1.518880',cost:1})).status,400);
  assert.equal((await request('daily',{symbol:'unknown'})).status,400);
  assert.equal((await request('daily',{symbol:'1.000300'},'GET')).status,404);
  assert.equal((await request('send')).status,404);
  active=null;assert.equal((await request('models')).status,401);
  active=session;reads=0;const pending=request('daily',{symbol:'1.518880'});active=null;
  assert.equal((await pending).status,401);assert.equal(reads,2);
});
