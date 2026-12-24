import {translateText} from './i18n.js';
import {normalizeTimeframe, TIMEFRAMES, timeframeLabel} from './timeframes.js';

export const RESEARCH_OUTLINES=Object.freeze({
  'fact-check':'逐条核对研究问题中的说法。优先引用原始来源和日期，区分已证实、相互矛盾和证据不足的说法。',
  'counterexamples':'寻找最有力的反例和替代解释。说明各自的证据、适用条件，以及什么新证据会改变判断。',
  'post-market':'按交易时段回顾主要变化与可能驱动因素。区分已核实的事件与推断，注明市场、日期和时区，并列出仍待核对的证据。',
});

const publicSources=new Map([
  ['tradingview','TradingView'],['binance','Binance'],['coinbase','Coinbase Exchange'],
  ['alpaca','Alpaca IEX'],['yahoo','Yahoo Finance'],['eastmoney','Eastmoney'],
]);
const symbolPattern=/^(?:[A-Za-z0-9_]{1,24}:)?[A-Za-z0-9^][A-Za-z0-9_.!^/=-]{0,47}$/;

function utcTimestamp(seconds){
  if(!Number.isSafeInteger(seconds)||seconds<=0)return '';
  const date=new Date(seconds*1000);
  return Number.isFinite(date.getTime())?date.toISOString():'';
}

// The preview reads only symbol, known provider, interval and UTC times.
// Keep account data, market observations, and custom source configuration out of the text.
export function buildResearchBrief(question,context,{selectionContext,language}={}){
  const translate=key=>translateText(key,language);
  const lines=[];
  const selection=selectionContext?.selection;
  const replay=!selection&&context?.kind==='replay';
  let instruments=context?.instruments||[];
  if(selection){
    const from=utcTimestamp(selection.from),to=utcTimestamp(selection.to);
    if(from&&to)lines.push(`${translate('选区（UTC）')} · ${from} → ${to}`);
    const observations=selectionContext.observations||[];
    instruments=observations.map(observation=>({
      symbol:observation.source?.symbol||observation.symbol,
      sourceId:observation.source?.id,
      timeframe:observation.timeframe||selection.timeframe,
    }));
    if(!observations.some(observation=>observation.symbol===selection.symbol)){
      instruments.unshift({symbol:selection.symbol,timeframe:selection.timeframe});
    }
  }
  const rows=new Set();
  for(const {symbol,sourceId,timeframe,asOf} of instruments){
    if(typeof symbol!=='string'||!symbolPattern.test(symbol)||symbol.includes('://'))continue;
    const source=publicSources.get(sourceId)||(/^custom_[a-f0-9]{16}$/.test(sourceId)?translate('自定义行情来源'):'');
    const interval=normalizeTimeframe(timeframe);
    const date=!selection&&utcTimestamp(asOf);
    const fields=[`${translate('品种')} · ${symbol}`];
    if(source)fields.push(`${translate('行情来源')} · ${source}`);
    if(TIMEFRAMES.includes(interval))fields.push(`${translate('K 线周期')} · ${timeframeLabel(interval)}`);
    if(date)fields.push(`${translate(replay?'回放位置（UTC）':'行情日期（UTC）')} · ${replay?date:date.slice(0,10)}`);
    rows.add(fields.join('  |  '));
  }
  lines.push(...rows);
  const questionBlock=`${translate('研究问题')}\n${question.trim()}`;
  return lines.length?`${lines.join('\n')}\n\n${questionBlock}`:questionBlock;
}
