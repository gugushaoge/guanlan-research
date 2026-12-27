# Guanlan Lab 1.0.2-lab.6 · 研究工作台

This independent preview extends [Guanlan v1.0.1](https://github.com/Felix-Theodore-Zeng/Guanlan/tree/v1.0.1). [Setup and data boundaries](LAB.md) apply to both desktop and web. No quote files, private extensions or accounts ship in this repository.

这个独立预览版基于观澜 v1.0.1。桌面与网页共用[安装和数据说明](LAB.md)。仓库不含行情包、私人扩展和账号。

## From a screen to a chart · 从筛选到图表

1. Open **+** at the top. Pick a single, two or four charts, a copy, or a tool. Keep the original chart open while comparing another page. On a Mac, **Option + Shift + N** opens the page chooser when the workspace has focus.

   在顶部点「+」，选择单图、双图、四图、复制当前页或直接打开工具。保留原图就能对照新页面。在 Mac 的工作区中也可按 Option、Shift 和 N。

2. Use the page menu to rename, group, pin, move or reopen a page. An unpinned tab closes into **Closed**. Permanent deletion requires a separate confirmation there. New pages hold their own studies. Existing synchronized drawings still follow their original market and period.

   点标签旁的下拉按钮可改名、分组、固定、排序和恢复。关闭未固定页面后会进入「已收起」。永久删除需要另行确认。新页面独立保存指标，原有同步绘图继续沿用品种、周期和来源。

3. Open **Studies** from the left to search, star, add and remove indicators. Edit the length for studies that expose it. Choose **Averages**, **Momentum** or **Volatility** for a pair. Use the panel settings to choose shortcuts and dock on the right or under the chart. A shares and narrow screens use a sheet.

   从左侧「指标」搜索、收藏、添加或移除指标。支持周期的指标可以直接修改周期。均线组、动量组和波动组各添加两项。工具设置可以调整快捷入口或将面板放在右侧、图表下方。A 股和窄屏使用独立面板。

4. In **Screen**, choose a market, priority or name before fetching daily bars. The pool covers visible instruments and a fixed domestic research set. Each request covers up to 24 eligible instruments. Use **More filters and columns** for a second threshold. **My screens** stores named filters. You can switch between rows and small charts.

   在「筛选」里先选市场、关注程度或名称，再读取日线。范围是当前可见品种和国内研究池，每批最多 24 个符合来源条件的品种。「叠加条件与显示列」可添加第二个门槛。「我的筛选」能保存多套条件，结果可以在表格和多图之间切换。

5. Select **Study** to inspect a snapshot. **Link on new page** opens the same instrument and feed with the original start date, end date and completed bar count. A missing range stops calculation. **Use latest bars** releases that range. The provider can revise prices within the same dates. For a local archive, use **View archive** instead.

   点「算一算」先看独立快照。「在新页联动」会沿用品种、来源、起止时间和已收柱数，范围不齐就停算。「改用最新样本」解除范围限制。同一时段的价格仍可能被来源修订。本机归档可点「查看盘后日线」。

When a linked page opens with only a few cached quotes, the result retries as chart history arrives. You can edit the parameters while waiting. Edits stay in place until you run the rule again. A different source or an incomplete date range still blocks the calculation.

联动新页有时会先收到少量缓存报价。完整历史到达后，系统会按原筛选时段重算。等待期间修改的参数会保留，点击「计算并保留参数」后才重新计算。来源改变或日期范围不齐时仍会暂停。

## Reading the results · 读懂结果

Daily volume and traded value are separate. Each multiple compares the last complete day with the prior five available daily bars. The pullback is relative to the highest of the last 20 closes. A missing value fails a threshold. Dates, original currencies and venues matter when comparing rows.

成交量与成交额分列。倍数等于最后一个完整交易日的值除以前 5 根日柱均值。距高收以最近 20 根日线中的最高收盘为基准。缺数不能通过门槛。对照多行时请同时核对日期、原币种和交易市场。

The rules are a simple moving average cross, a Wilder RSI re-entry and the first break beyond a prior closing range. Try the default 5 and 20 averages and a horizon of 5 bars. The latest bar is excluded unless its close is explicit. The chart samples up to 1,000 completed bars. The preview line shows up to 100. **Show events on chart** marks up to 80 recent events on the active chart. Select a row to center that time.

可选双均线交叉、Wilder RSI 回穿和首次突破此前收盘区间。可从默认的 5 与 20 周期均线、后续 5 根开始。除非已明确收柱，末根不计入样本。主图最多分析 1,000 根已收柱，缩略图最多显示 100 根。「主图标记触发点」最多标出最近 80 次，点记录可定位相应时间。

Each event measures the percentage change in price from its close to the close N bars later. A pending result stays outside the statistics. Each direction has its own count, mean, median and share of strictly positive moves. A count below five receives a visual reminder. This is an interface convention. Overlapping windows, unadjusted prices, price gaps, costs and execution conditions limit interpretation. These measures do not establish trading returns, future odds or a causal impact of news.

每次触发比较当根收盘与之后第 N 根收盘，尚未走完的窗口不参与统计。上下穿分别列出有效次数、平均值、中位数和严格上涨的占比。少于 5 次时界面会提示样本少，这个数字仅作提示。窗口可重叠，原始价格可能跨越除权日，费用、执行条件与行情缺口都会影响解读。这些数字不能证明交易收益、未来胜率或新闻导致了波动。

## Local quant interface · 本机量化接口

Open **Rules → Quant interface** for a sample, JSON import and export. The same calculation runs from a file with Node.js 24. Only use data you have permission to process. Keep local files outside the repository.

从「算法 → 量化接口」下载样例、导入或导出 JSON。也可用 Node.js 24 从文件运行相同计算。只处理有权使用的数据，行情文件放在仓库之外。

```sh
node scripts/quant.mjs < sample.json > study.json
```

The following prices are synthetic. Use 2 to 1,000 strictly increasing Unix timestamps in seconds, positive numeric closes and a file up to 256 KiB. Valid intervals are `1m`, `5m`, `15m`, `30m`, `1h`, `4h`, `1d` and `1w`. The caller declares all bars complete.

以下价格全部为虚构样例。传入 2 至 1,000 根已收柱，时间使用严格递增的 Unix 秒数，收盘价用正数，文件上限 256 KiB。周期使用上列取值。数据提供方负责确认每根均已收柱。

```json
{
  "version": 1, "symbol": "EXAMPLE", "interval": "1d", "closed": true,
  "parameters": {"kind": "cross", "fast": 2, "slow": 3, "horizon": 1},
  "bars": [
    {"time": 1700000000, "close": 12},
    {"time": 1700086400, "close": 10},
    {"time": 1700172800, "close": 9},
    {"time": 1700259200, "close": 14},
    {"time": 1700345600, "close": 13}
  ]
}
```

For RSI use `{"kind":"rsi","period":14,"low":30,"horizon":5}`. The upper level is 100 minus the lower level. For a range break use `{"kind":"channel","period":20,"horizon":5}`. Insufficient bars return `required`. The output lists completed and pending events separately by the presence of a numeric `change`.

RSI 上界由 100 减去下界得到。区间突破使用触发前的收盘价。样本不足会返回 `required`。结果中 `change` 为数字表示已走完窗口，为 `null` 表示未满。

For a single instrument from Tushare, wrap existing [stock](https://tushare.pro/document/2?doc_id=27), [fund](https://tushare.pro/document/2?doc_id=127) or [index](https://tushare.pro/document/2?doc_id=95) daily records. Use `daily`, `fund_daily` or `index_daily` with `rows` or `data.fields` and `data.items`. Include `ts_code`, `trade_date` and numeric `close`. Rows are sorted by exchange date. Duplicate dates and mixed symbols stop the run. No token or network request is needed for file import.

Tushare 支持单一标的的股票、基金和指数日线文件。导入前请按下列示例加上版本、来源、接口名和已收盘声明。也可保留原返回的 `data.fields` 与 `data.items`。系统按交易日排序，混合代码和重复日期会停止计算。导入文件不需要密钥，也不会向 Tushare 请求数据。以下价格仅用于展示格式。

```json
{
  "version": 1, "source": "tushare", "api": "fund_daily", "closed": true,
  "rows": [
    {"ts_code": "518880.SH", "trade_date": "20250103", "close": 5},
    {"ts_code": "518880.SH", "trade_date": "20250102", "close": 4}
  ]
}
```

## Optional desktop history · 可选桌面历史数据

An administrator may supply an authorized SparkData daily pack at `data/research-daily-v1.json` inside the desktop data folder. The read-only pack is shared by unlocked accounts in this installation. Include only market data approved for all those accounts. A missing, invalid or linked file disables the local pack. Never include the file in a source commit or app distribution.

可从桌面版「文件 → 打开资料目录」定位 `data/research-daily-v1.json`。同一安装下已解锁的账号共用此只读行情包，仅放入允许这些账号共同使用的 SparkData 行情。文件缺失、损坏或为链接时不可用。勿将文件提交到仓库或放入安装包。

The pack uses `version: 1`, one `through` date in YYYY-MM-DD and a `series` array of allowed source entries. The [schema checks](../prototype/cn-daily.js) and [projection](../desktop/daily-pack.mjs) define accepted fields. The [test fixture](../tests/desktop-daily.test.mjs) uses synthetic records. Data is read on demand. The pack does not update itself. Review the date before each use.

文件包含版本号 1、一个共用截止日期 `through` 和品种数组 `series`。字段、品种和停牌校验见上面的源码与合成测试样本。行情包按需读取，无自动更新。使用前先检查日期。

Choose **Daily archive** in **Screen**. Older bars require explicit historical review. A missing final close, unexplained gap or fallback prevents quantitative screening. A historical chart can still be inspected. Archive prices cannot trigger live alerts.

「筛选 → 本机盘后」会显示截止日。旧档需要勾选历史回看。末日无收盘、缺口未核实或返回了备用数据时，保留查看入口，暂停相应量化筛选。历史价格不触发实时提醒。

## A news event on the chart · 快讯与 K 线

In **A shares → Rules**, choose **Review a saved 518880 news event**. The optional event file is separate from charts and orders. For the chart path, open **Screen → Daily archive**, select 518880, then open its daily bars and choose the news marker. The daily chart only adds it when the instrument, Beijing trading day and unadjusted ETF closing tick agree. If the price differs or the date is missing, the replay opens separately. Return to go back to the selected day.

从「A 股 → 算法」选择「复算 518880 历史快讯」。也可从「筛选 → 本机盘后」找到 518880，依次点「算一算 → 查看盘后日线 → 快讯回放」。标记要求品种、北京时间交易日及精确到厘的不复权收盘价一致。缺日或价差会显示原因，可单独回放。返回时保留选中的交易日。

**Export event window** produces a file for **Rules → Quant interface** or `node scripts/quant.mjs < guanlan-event.json`. The following synthetic example has only the first minute available.

「导出事件窗口 JSON」保留发布时间及最多 20 根分钟柱，可在「算法 → 量化接口」或上面的命令中复算。下例为合成数据，只有第 1 根有结果。

```json
{
  "version": 1, "source": "event", "symbol": "SH518880", "interval": "1m",
  "publishedAt": 1767665669, "closed": true,
  "bars": [
    {"time": 1767665580, "close": 10},
    {"time": 1767665640, "close": 10.05}
  ]
}
```

Time is in Unix seconds. The baseline is the previous minute’s close. The release minute counts as bar 1, including any activity before publication within that minute. Measure 1, 5 and 15 consecutive minutes. Each volume multiple compares the window mean to the prior five minutes. Gaps and lunch interrupt the window. No fill, attribution or high-frequency execution is implied.

时间为 Unix 秒，按北京时间解释。以发布前一分钟收盘为基准，发布所在分钟计作第 1 根，包含当分钟发布前的交易。观察连续 1、5、15 根，分别将窗口均量与之前 5 分钟均量相比。缺分钟或午休会中断窗口。结果只描述先后关系，不能推断因果，也不代表高频成交。

The desktop can read an authorized `data/research-event-v1.json`. Use `{"version":1,"record":…}` with one Eastmoney 518880 recording. See the [synthetic test](../tests/desk-recording.test.mjs) for the two daily bars, 240 completed minutes, source timestamps and article fields. A valid file is visible to all unlocked local accounts on this installation. No data is bundled. Missing or invalid recordings hide the entry. A structurally valid file does not prove its provenance.

可选的桌面文件只允许一份东方财富 518880 记录，要求两根日线、完整 240 根分钟柱、源时间和可核对的快讯字段。结构见上面的合成测试。本安装下已解锁的账号共用该文件，只放有权共享的公开行情。安装包不含样本，缺文件或校验失败时隐藏入口。格式校验不能证明来源真实性。

## Paper journal · 模拟记录

Record a limit, quantity and side in **Paper orders**. Confirm a full fill manually with its price and fee, or cancel the pending entry. **Portfolio** shows the average cost including fees, realized changes and optional P/L at a manually entered reference. Open sells reserve units. Each currency has its own totals. Local A-share holdings require a separate reveal and stay out of paper totals.

在「模拟订单」记录限价、数量和方向，再手填成交价及费用确认整笔成交，或撤销未成交记录。「投资组合」按币种列出含费成本、已实现盈亏和按手填参考价计算的浮动盈亏。挂起的模拟卖单会占用可卖数量。个人 A 股持仓需单独展开，不计入模拟合计。

No order reaches a broker. The journal does not model cash availability, margin, exchange-specific lot sizes, trading sessions, settlement or automatic matching. Paper data stays in the local account. Use an isolated profile for tests.

模拟记录不发送到券商。程序没有模拟资金余额、杠杆、各市场最小交易单位、交易时段、结算规则和自动撮合。模拟簿保存在本机账户内。请使用独立资料进行测试。

## Verification · 验证

Follow [the setup](LAB.md). Start a loopback test server with an empty data directory. With `GUANLAN_TEST_URL` set to that URL and `GUANLAN_TEST_CREATE=1`, run `node scripts/verify-workbench-browser.mjs`. This creates disposable accounts and accesses public quotes. Run `node scripts/verify-studies-browser.mjs` in the same test environment to check the study catalogue and page controls. Set `GUANLAN_TEST_CHROMIUM` for a custom Chrome path and `GUANLAN_TEST_OUTPUT` for local screenshots.

按安装说明启动使用空白资料目录的本机测试服务。将上面两个环境变量设置为该回环网址和 1，再运行浏览器测试脚本。脚本创建临时账号并访问公开行情。沿用以上测试环境，运行 `node scripts/verify-studies-browser.mjs` 可逐项核对指标和页面管理。可另行指定 Chrome 路径和本机截图目录。
