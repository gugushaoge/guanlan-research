import {constants} from 'node:fs';
import {lstat,open} from 'node:fs/promises';
import {join} from 'node:path';
import {dailySeries,dailySpec,dailySymbols} from '../prototype/cn-daily.js';
import {indices,shareFor} from '../prototype/cn-market.js';

// The optional pack is shared market data for this installation. No accounts,
// credentials, model integration, live quotes, or arbitrary paths belong here.
export const dailyFile='research-daily-v1.json';
const limit=2*1024*1024;
function requireValue(ok){if(!ok)throw Error('ARCHIVE');}
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).every(k=>keys.includes(k));
const prices=['tradingday','ifsuspend','openprice','highprice','lowprice','closeprice',
  'prevcloseprice','turnovervalue','turnovervolume','changepct','premiumrate','turnoverrate'];
function select(row,kind,halt){
  const keys=[kind+'code',kind+'name',...(halt?['haltdate','resumedate']:prices)];
  requireValue(row&&typeof row==='object'&&!Array.isArray(row));
  if(!halt&&row.ifsuspend!=null)requireValue(['是','否','停牌','未停牌'].includes(row.ifsuspend));
  return Object.fromEntries(keys.filter(k=>Object.hasOwn(row,k)).map(k=>{
    const v=row[k];
    requireValue(v==null||typeof v==='string'&&v.length<65||Number.isFinite(v));
    return [k,v];
  }));
}

export function dailyEntry(raw,now){
  const a=indices.find(i=>i.symbol===raw?.symbol)||shareFor(raw?.symbol);
  const spec=dailySpec(a);
  requireValue(spec&&dailySymbols.includes(raw?.symbol)&&Array.isArray(raw.rows)&&raw.rows.length<=61);
  // Validate the source's identity before projecting to the allowlist.
  const parsed=dailySeries(raw,a,now);
  requireValue(parsed.bars.length>0);
  const out={...spec,source:'SparkData',symbol:a.symbol,
    checked:new Date(parsed.stamp*1000).toISOString(),from:parsed.from,until:parsed.until,
    rows:raw.rows.map(row=>select(row,spec.kind,false))};
  if(spec.kind==='stock'&&raw.halts)out.halts=raw.halts.map(row=>select(row,spec.kind,true));
  return out;
}
export function normalizePack(raw,now){
  requireValue(exact(raw,['version','through','series'])&&raw.version===1&&
    Array.isArray(raw.series)&&raw.series.length>0&&raw.series.length<=dailySymbols.length);
  const seen=new Set(),series=[];
  for(const entry of raw.series){
    const out=dailyEntry(entry,now);
    requireValue(raw.through===out.until&&!seen.has(out.symbol));
    seen.add(out.symbol);series.push(out);
  }
  return {version:1,through:raw.through,series};
}

export function packReader(dir){
  const name=join(dir,dailyFile);
  let cache=null;
  return async()=>{
    try{
      const file=await lstat(name);
      requireValue(file.isFile()&&file.size>0&&file.size<=limit&&file.nlink===1);
      const id=[file.dev,file.ino,file.size,file.mtimeMs,file.ctimeMs].join('/');
      if(cache?.id===id)return cache.pack;
      const stream=await open(name,constants.O_RDONLY|(constants.O_NOFOLLOW||0)|(constants.O_NONBLOCK||0));
      try{
        const stat=await stream.stat();
        requireValue(stat.isFile()&&file.ino===stat.ino&&file.dev===stat.dev&&file.size===stat.size&&stat.nlink===1);
        const bytes=Buffer.alloc(file.size+1);
        const {bytesRead}=await stream.read(bytes,0,bytes.length,0);
        requireValue(bytesRead===file.size);
        const parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,bytesRead)));
        const pack=normalizePack(parsed);
        cache={id,pack};
        return pack;
      }finally{await stream.close();}
    }catch{cache=null;return null;}
  };
}

export function dailyReader({accounts,send},dir){
  const load=packReader(dir);
  return async (req,res,route,session,token)=>{
    const reply=(s,value)=>{if(!res.destroyed&&!res.writableEnded)send(res,s,value);};
    const fail=status=>reply(status,{ok:false});
    if(!session||accounts.session(token)!==session)return fail(401);
    if(req.method!=='POST'||!['models','daily'].includes(route))return fail(404);
    let body;
    try{
      let size=0;const parts=[];
      for await(const part of req){
        size+=part.length;
        if(size>128)return fail(400);
        parts.push(part);
      }
      body=JSON.parse(Buffer.concat(parts).toString('utf8'));
    }catch{return fail(400);}
    if(!exact(body,route==='models'?[]:['symbol'])||
       route==='daily'&&!dailySymbols.includes(body.symbol))return fail(400);
    const pack=await load();
    if(accounts.session(token)!==session)return fail(401);
    if(route==='models')return reply(200,{ok:true,models:[],daily:!!pack,dailyThrough:pack?.through});
    const entry=pack?.series.find(item=>item.symbol===body.symbol);
    if(!entry)return fail(404);
    return reply(200,{ok:true,...entry,cached:true});
  };
}
