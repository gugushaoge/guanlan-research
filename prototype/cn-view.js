import {replayView} from './cn-replay.js';
import {displayDialog,screenMenu,toolbar} from './cn-terminal.js';
export const periods=[['1m','分时','1m'],['1h','60分','1h'],['1d','日 K','1D'],['1w','周 K','1W']];
export const extraPeriods=[['5m','5 分','5m'],['15m','15 分','15m'],['30m','30 分','30m'],['1mo','月 K','1M']];
export const levels=[['未分级','Off'],['观察','Watch'],['重点','Key'],['核心','Core']];
export const phases={
 before:['开盘前','Pre-open'],auction:['集合竞价','Opening call'],gap:['待开盘','Pre-open'],
 morning:['上午交易','Morning'],lunch:['午间休市','Lunch'],afternoon:['下午交易','Afternoon'],
 closing:['收盘竞价','Closing call'],closed:['已收盘','Closed'],holiday:['休市','Closed'],unverified:['日历待核','Calendar unchecked']
};
const icons={
 pointer:'M12 2v6m0 8v6M2 12h6m8 0h6M20 12a8 8 0 11-16 0 8 8 0 0116 0',
 wallet:'M4 6l13-3v4M4 7h16v13H4a2 2 0 01-2-2V8a2 2 0 012-2M21 11h-6v5h6z',
 wire:'M5 3h14v18H5a3 3 0 01-3-3V8m3-5v15M9 8h6m-6 4h6m-6 4h4',
 signal:'M3 12h4l3-9 4 18 3-9h4',
 list:'M4 6h2M9 6h11M4 12h2M9 12h11M4 18h2M9 18h11',
 focus:'M12 2l3.1 6.4 7 .9-5.1 5 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5.1-5 7-.9z',
 plan:'M6 3h12a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2zM8 9h8m-8 4h7m-7 4h4',
 previous:'M17 4v16L6 12zM4 4v16',next:'M7 4v16l11-8zM20 4v16',
 replay:'M22 12a10 10 0 11-20 0 10 10 0 0120 0M10 8l6 4-6 4z',

 compare:'M3 16l6-8 5 5 7-9M3 20l6-5 5 3 7-7',
 measure:'M3 16L16 3l5 5L8 21zM8 11l3 3m0-6 2 2m1-5 3 3',
 tune:'M3 7h6m4 0h8M3 17h10m4 0h4M9 4v6m6 4v6',

 back:'M15 6l-6 6 6 6',reload:'M20 11a8 8 0 10-1.9 6M20 4v7h-7',
 moon:'M20 14a8 8 0 01-10-10A9 9 0 1020 14Z',
 sun:'M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5M17 12a5 5 0 11-10 0 5 5 0 0110 0',
 panel:'M3 4h18v16H3zM14.5 4v16',expand:'M9 4H4v5M15 4h5v5M4 15v5h5M15 20h5v-5',
 cross:'M6 6l12 12M18 6L6 18',arrow:'M5 12h14M14 7l5 5-5 5',
 photo:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 11-8 0 4 4 0 018 0',
 lookup:'M17 10a7 7 0 11-14 0 7 7 0 0114 0M15 15l6 6',
 bell:'M5 16v-5a7 7 0 0114 0v5l2 2H3zM10 21h4',
 save:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'
};
export const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
export function cnView(t){
 const action=(id,label,ic)=>`<button id="cn-${id}" type="button" aria-label="${label}" title="${label}">${icon(ic)}</button>`;
 return `<div class="cn-shell">
 <header class="cn-head">
   <nav class="market-switch" aria-label="${t('市场切换','Markets')}">
    <span aria-current="page">${t('A 股','A shares')}</span>
    <button type="button" id="cn-back" title="${t('返回海外市场工作区','Return to international workspace')}">${t('海外市场','Overseas')}</button>
   </nav><span id="cn-session"></span><span id="cn-brief-session"></span>
   <div class="cn-commands">
    <button id="cn-last" hidden>${t('上次复盘','Last review')}</button>${action('find',t('搜索品种','Search symbols'),'lookup')}<button id="cn-invert"></button>${action('theme',t('切换明暗','Change theme'),'sun')}
    ${action('reload',t('刷新行情','Refresh quotes'),'reload')}
    ${action('panel',t('显示或收起指数列表','Toggle indices'),'panel')}
   </div>
 </header>
 <div class="cn-body">
  <section class="cn-main">
    <div class="cn-instrument"><div><button id="cn-name" title="${t('切换品种','Change instrument')}"></button> <span id="cn-code"></span></div>
     <div class="cn-quote"><strong id="cn-price"></strong><span id="cn-chg"></span></div>
     <div class="cn-head-actions"><button id="cn-layout"></button>
     <button id="cn-full">${icon('expand')}${t('完整图表','Full chart')}</button></div>
    </div>
    <div class="cn-range" id="cn-range"></div>
    <div id="cn-facts" hidden></div>
    <div class="cn-bar" data-open="false">
     <div class="cn-steps" id="cn-periods">${periods.map(([v,z,e])=>`<button data-period="${v}">${t(z,e)}</button>`).join('')}</div>
     <select id="cn-more" aria-label="${t('更多周期','More intervals')}"><option value="" disabled>${t('更多','More')}</option>${extraPeriods.map(([v,z,e])=>`<option value="${v}">${t(z,e)}</option>`).join('')}</select>
     <button id="cn-compact" aria-expanded="false">${t('工具','Tools')} ${icon('tune')}</button>
     <i class="cn-divider"></i>
     <button id="cn-ma"  aria-label="${t('移动平均线','Moving averages')}">MA</button>
     <button id="cn-vol" aria-label="${t('成交量','Volume')}">VOL</button>
     ${toolbar(t,icon)}
     <button id="cn-replay" hidden>${icon('replay')}${t('回放','Replay')}</button>
     <button id="cn-shot" title="${t('保存当前周期的公开行情图','Save public chart for this interval')}">${icon('photo')}<span>${t('存图','PNG')}</span></button>
    </div>
    <div id="cn-readout" aria-live="off"></div>
    <div class="cn-relative-row"><div id="cn-relative" hidden></div>
     ${action('clear-benchmark',t('关闭对比','Remove benchmark'),'cross')}</div>
    <div id="cn-measurement" hidden><span id="cn-measured"></span>
      <button id="cn-clear-measure" aria-label="${t('退出测量','Exit measurement')}">${icon('cross')}</button></div>
    <div class="cn-stage">
      <canvas id="cn-chart" tabindex="0" role="img"></canvas>
      <div id="cn-message" role="status"></div>
      <section id="cn-standby" hidden></section>
      <div id="cn-alternatives" hidden>
       <small>${t('盈亏、提醒和存图已暂停。','P/L, alerts and export paused.')}<button type="button" id="cn-compare-main">${t('同屏对照','Compare sources')}</button></small>
       <div class="cn-open-sources">
        <button id="cn-reference-main" type="button">${t('腾讯','Tencent')}<small>${t('分时与日线','Intraday')}</small></button>
        <button id="cn-delayed-main" type="button">Yahoo<small>${t('1分K · 延时','1m bars · Lag')}</small></button>
        <button id="cn-five-main" type="button">${t('新浪','Sina')}<small>${t('对照 5 分','5m check')}</small></button>
       </div>
       <div class="cn-other-sources">
        <button id="cn-morning-closes" type="button">${t('Tushare 盘后','Tushare closes')}</button>
        <a id="cn-tv" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">TradingView ↗</a>
        <button id="cn-news-main" type="button">${t('查看资讯','View news')}</button></div>
       <button id="cn-case-main" type="button" hidden>${t('历史案例 · 518880 快讯与分时','Recorded · 518880 news on chart')} ${icon('arrow')}</button>
      </div>
    </div>
    <div class="cn-origin"><span id="cn-source"></span><span id="cn-bars"></span><div class="cn-origin-tools">
      <button id="cn-to-plan" hidden>${t('附图到计划','Plan with chart')} ${icon('arrow')}</button>
      <button type="button" id="cn-spark" hidden>${t('盘后日 K','Daily review')}</button>
      <button id="cn-usage-now" type="button" hidden>${t('AI 额度','AI usage')}</button>
      <button id="cn-sources" type="button">${t('多源行情','Sources')}</button>
      <a id="cn-origin-link" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" title="${t('在东方财富查看原始行情和盘口','View quote and order book on Eastmoney')}">${t('行情原页','Quote page')} ↗</a></div></div>
    <div id="cn-usage-readout" role="status" hidden></div>
    <div class="cn-lower">
     <div class="cn-rule">
      <span class="cn-label">${t('关注程度','Priority')}</span>
      <div class="cn-steps">${levels.map(([z,e],i)=>`<button data-level="${i}">${t(z,e)}</button>`).join('')}</div>
      <span id="cn-condition">
       <label>${t('日涨跌幅绝对值','Absolute daily move')} ≥ <input id="cn-cut" type="number" min="0.1" step="0.01" max="30" inputmode="decimal"> %</label>
       <button id="cn-default">${t('恢复默认','Reset')}</button>
      </span>
     </div>
     <div class="cn-signal">
       <div><b id="cn-signal-title"></b><p id="cn-why"></p></div>
       <span id="cn-share-review" hidden>${t('当前仅指数支持归档复盘','Archive review is for indices only')}</span>
       <button class="cn-primary" id="cn-review">${t('日 K 复盘','Review daily')}${icon('arrow')}</button>
     </div>
    </div>
  </section>
  <aside class="cn-side">
   <div class="cn-switch"><button id="cn-index-tab">${t('沪深行情','Markets')}</button><button id="cn-log-tab">${t('异动记录','Activity')} <span id="cn-count"></span></button><button id="cn-plan-tab">${t('研究计划','Plan')}</button></div>
   <section id="cn-indices">
     <div class="cn-list-tools"><div class="cn-filter-row"><label class="cn-filter">${icon('lookup')}<input id="cn-search" type="search" placeholder="${t('搜指数、股票或 ETF','Index, share or ETF')}" autocomplete="off"></label>
     <button id="cn-global-search">${t('全市场','All markets')} ${icon('arrow')}</button></div>
     ${screenMenu(t)}</div>
     <button id="cn-etfs" type="button">${t('常用 ETF','ETF shortcuts')} ${icon('arrow')}</button>
     <button id="cn-share" hidden></button>
     <button id="cn-reference-share" type="button" hidden></button>
     <button id="cn-local-share" type="button" hidden></button>
     <div id="cn-share-title" hidden><span>${t('股票与 ETF · 不复权','Shares & ETFs · raw')}</span><button id="cn-hide" hidden></button></div>
     <div id="cn-stocks" hidden></div>
     <div id="cn-index-heading" hidden>${t('主要指数','Indices')}</div>
     <div id="cn-list"></div>
     <div id="cn-no-match" hidden>${t('没有匹配的本地行情','No local match')}<button id="cn-all">${t('清空','Clear')}</button></div>
     <div class="cn-breadth" id="cn-breadth"></div><div id="cn-basis"></div>

   </section>
   <section id="cn-history" hidden>
    <button type="button" id="cn-price-alerts" data-study="alerts">${icon('bell')}${t('本机价位提醒','Local price alerts')}</button><div id="cn-armed"></div><button id="cn-pause"></button>
    <p>${t('本机提醒仅在页面前台、行情刷新时检查。盘中报价须在 3 分钟内。同日、同向、同类型各记一次。收盘回放单列，不会自动调用 AI 或发微信。','Local alerts use fresh quotes up to 3 minutes old on foreground refresh. Once per direction, type and session. Close replays are separate. No automatic AI calls or messages.')}</p>
    <div id="cn-events"></div>
   </section>
   <section id="cn-plan" hidden>
    <div class="cn-date"><input type="date" id="cn-plan-date" aria-label="${t('计划日期','Plan date')}"><span id="cn-plan-status"></span></div>
    <div class="cn-plan-links"><button id="cn-plan-today">${t('今天','Today')}</button><button id="cn-plan-market-day">${t('行情对应日','Quote date')}</button><button id="cn-plan-next">${t('下一交易日','Next session')}</button></div>
    <div class="cn-meter"><span id="cn-plan-progress" role="status"></span><progress id="cn-plan-meter"></progress></div>
    <div id="cn-tasks"></div>
    <label for="cn-task-text" id="cn-task-binding"></label>
    <textarea id="cn-task-text" maxlength="160" rows="2" placeholder="${t('写下待验证的问题','Add a question to check')}"></textarea>
    <label class="cn-attach"><input id="cn-attach" type="checkbox"><span id="cn-attach-name"></span></label>
    <div class="cn-plan-links"><button id="cn-task-add">${t('添加任务','Add task')}</button><button id="cn-task-undo" hidden>${t('撤销移除','Undo removal')}</button></div>
    <small>${t('仅保存到本机当前账户。计划不随图发送，也不设定时任务。','Local to this account. Tasks stay out of AI prompts and do not schedule messages.')}</small>
   </section>
  </aside>
 </div>
 <nav class="cn-quick" aria-label="${t('看盘快捷操作','Quick chart actions')}">
  <button id="cn-quick-index">${icon('list')}${t('自选','Watch')}</button>
  <button id="cn-quick-priority">${icon('focus')}${t('分级','Priority')}</button>
  <button id="cn-quick-replay" hidden>${icon('replay')}${t('回放','Replay')}</button>
  <button id="cn-quick-log">${icon('bell')}${t('异动','Moves')}</button>
  <button id="cn-quick-attach" hidden>${icon('photo')}${t('附图','Attach')}</button>
  <button id="cn-quick-plan">${icon('plan')}${t('计划','Plan')}</button>
 </nav>
 <div id="cn-note" role="status" hidden></div>
 ${replayView(t,icon)}
 ${displayDialog(t,icon)}
 <dialog id="cn-saved-dialog" aria-labelledby="cn-saved-title">
   <header><strong id="cn-saved-title"></strong>${action('saved-close',t('关闭留存图','Close saved chart'),'cross')}</header>
   <p id="cn-saved-text"></p><p id="cn-saved-meta"></p>
   <div id="cn-saved-window" tabindex="0" role="region" aria-label="${t('留存图查看区','Saved chart viewer')}">
     <img id="cn-saved-image" alt="${t('留存的历史行情图','Chart based on saved market data')}">
   </div>
   <p id="cn-saved-focus"></p>
   <footer><small>${t('按留存数据重绘，不随行情刷新。导出仅包含行情图。','Redrawn from saved data. The image excludes your question.')}</small>
    <button id="cn-saved-zoom" type="button" aria-pressed="false"></button>
    <a download id="cn-saved-download">${icon('save')}${t('存图','Save chart')}</a></footer>
 </dialog>
 <dialog id="cn-preview" aria-labelledby="cn-preview-title">
   <header><strong id="cn-preview-title"></strong>${action('dismiss',t('关闭复盘','Close review'),'cross')}</header>
   <section id="cn-archive" hidden>
    <p id="cn-archive-progress" role="status"></p>
    <button id="cn-archive-retry" type="button" class="cn-primary" hidden>${t('重新读取','Try again')}</button>
   </section>
   <div class="cn-preview-body" id="cn-preview-content">
    <div><img id="cn-image" alt="${t('当前收盘复盘截图','Daily close snapshot')}"><a id="cn-download" download>${icon('save')}${t('保存这张图','Download image')}</a><section id="cn-checks" hidden></section></div>
    <section id="cn-audit">
     <h3 id="cn-outcome">${t('先读图，再核对','Read and verify')}</h3>
     <p id="cn-consent"></p>
     <label id="cn-select-line">${t('金融 Hermes 复核模型','Financial Hermes model')}<select id="cn-analyst"><option value="gemini-4-carbon">Gemini 4 Carbon</option><option value="claude-opus-5-5">Claude Opus 5.5</option><option value="gemini-4-neon">Gemini 4 Neon</option></select></label>
     <div class="cn-submit"><button class="cn-primary" id="cn-confirm">${t('确认分析','Run analysis')}</button><button id="cn-abort" hidden>${t('停止','Stop')}</button></div>
     <div id="cn-usage" hidden><button id="cn-meter" type="button">${t('查看剩余额度','Check remaining quota')}</button><span id="cn-remaining" role="status"></span></div>
     <p id="cn-progress" role="status"></p>
     <div id="cn-output" hidden><h3>Gemini 4 Neon</h3><p id="cn-reading"></p><h3 id="cn-proof"></h3><p id="cn-analysis"></p><small id="cn-evidence"></small><small id="cn-receipt"></small><button id="cn-copy">${t('复制摘要','Copy summary')}</button></div>
    </section>
   </div>
 </dialog>
 </div>`;
}
