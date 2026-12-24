import test from 'node:test';
import assert from 'node:assert/strict';
import {marketSection,overseasItems} from '../prototype/market-sections.js';
import {publicAsset} from '../prototype/market-symbols.js';

test('international groups exclude mainland listings regardless of watchlist assignment',()=>{
 const local=[{id:'sh'},publicAsset('eastmoney','1.518880'),publicAsset('eastmoney','0.000001'),
   publicAsset('yahoo','600519.SS'),publicAsset('yahoo','000001.SZ'),publicAsset('yahoo','920001.BJ'),
   publicAsset('tradingview','SSE:000300'),publicAsset('tradingview','SZSE:000001')];
 for(const a of local)assert.equal(marketSection({...a,market:'美股指数'}),'cn');
 assert.deepEqual(overseasItems(local,new Set()),[]);
});

test('venue takes precedence over similar symbols and regional groups do not move assets',()=>{
 const rows=[['yahoo','0700.HK','hk'],['tradingview','HKEX:700','hk'],['tradingview','NASDAQ:AAPL','us'],
  ['alpaca','BABA','us'],['yahoo','AAPL','us'],['yahoo','^GSPC','us'],['yahoo','^N225','other'],
  ['tradingview','COMEX:GC1!','commodity'],['yahoo','CL=F','commodity'],['yahoo','JPY=X','fx'],
  ['tradingview','FX:EURUSD','fx'],['binance','BTCUSDT','crypto'],['coinbase','ETH-USD','crypto']];
 const assets=rows.map(([p,k,group])=>{const a=publicAsset(p,k);assert.equal(marketSection(a),group);return Object.freeze(a);});
 const hk=overseasItems(assets,new Set(),'hk');
 assert.deepEqual(hk,assets.slice(0,2));
 assert.equal(overseasItems(assets,new Set([assets[0].id])).length,assets.length-1);
 assert.equal(overseasItems(assets,new Set([assets[0].id]),'hk')[0],assets[1]);
});

test('unavailable, hidden and unidentified entries remain out of international quotes',()=>{
 const values=[{id:'spx'},{id:'hsi'},{id:'oil'},{id:'btc'}, {id:'gold',unavailable:true},
  {id:'dxy'}, {id:'local',symbol:'ABC',exchange:'custom',currency:'USD'},null];
 assert.deepEqual(overseasItems(values,new Set(['spx'])).map(a=>a.id),['hsi','oil','btc','dxy']);
 assert.deepEqual(overseasItems(values,new Set(),'hk').map(a=>a.id),['hsi']);
});
