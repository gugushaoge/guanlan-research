# A-share research workspace · A 股研究台

[Compare sources and identify the personal build · 同屏对照与个人版号](LAB.md)

This is an independent experiment based on Guanlan Research v1.0.1. It preserves the original multi-chart workspace and adds a focused A-share view. It does not place orders.<br>
这是基于观澜 v1.0.1 的独立实验分支。保留原多图工作台，增加专注 A 股的视图。仅供研究，无下单功能。

## Direct use · 直接执行

1. Follow [the original build guide](BUILD.md) with Node.js 24. Run `npm ci --ignore-scripts`, `npm run check`, `npm run build`, `npm test` and `npm start`. Use the local address printed at startup.<br>
   使用 Node.js 24，按[原项目说明](BUILD.md)运行上面的命令。打开启动时显示的本机地址，使用独立账户。构建前后保留原项目许可和第三方署名。
2. Open **A-share research** in the toolbar, alert panel or phone menu. For a direct entry, append `/#china` to the local origin and unlock the account. Use **Full chart** for drawing or comparison.<br>
   在工具栏、提醒面板或手机菜单点 **A 股研究**。也可在本机地址后加 `/#china`，解锁后打开。需要画线、对照或其他指标时，点 **完整图表**。
3. Search for one of the eight indices or enter a supported six-digit Shanghai or Shenzhen stock or ETF code. If an index and a stock have the same digits, select the row with the right exchange. Use `/` for search and ↑ or ↓ to switch instruments.<br>
   可搜索八个指数或输入支持的沪深股票、ETF 代码。上证指数和深市股票 000001 分开选择。按 `/` 定位搜索框，上下方向键切换品种。该入口不覆盖所有交易品种。
4. Click a linked price to locate its first matching minute. Move by bar with ← or → when the plot has focus. Use Escape to clear a selection. Switch themes and rise/fall colors independently.<br>
   点击带时间的开盘、最高、最低或午收，即可定位对应分钟柱。图表获得焦点后用左右键逐根查看，Esc 取消定位。明暗主题和涨跌颜色可分别切换。
5. Use **Research plan** to review the four phases, add a question for the selected instrument or revisit another date. Enter adds the question. Shift+Enter inserts a line break.<br>
   **研究计划** 包含盘前、盘中、午间和盘后。可按日期切换，为当前品种加问题，勾选完成，移除后可撤销最近一项。Enter 添加，Shift+Enter 换行。采用现有账户存储，问题不进入图表分析请求。
6. **Attach this chart** is optional. Save a question with its chart, then choose **Saved chart** to review the recorded data or **Latest** to open the current chart for the same instrument and interval. Use **Zoom** to read the selected minute and **Fit** to return. Downloading a chart excludes your question.<br>
   需要保留依据时，可勾选 **附上当前图** 再添加任务。点 **看当时** 查看按留存数据重绘的图，点 **看最新** 打开同一品种和周期的当前行情。点图或 **放大** 查看细节，点 **全图** 还原。保存的图片不含问题文字。已从行情列表移除的股票仍可看留存图，加回后可看最新。
7. Saved charts retain the plan date, local capture time, quote timestamp, market code, indicator settings and chart data. This is a reconstruction. It does not preserve every pixel or mouse movement. The chart budget is 512 KiB per local account, including the last removal while it can be undone. At the limit, keep the question as text or manage your earlier attachments.<br>
   留存图分开标记计划日、本机留存时间和行情来源更新时间。保存市场代码、周期、当时的配色与指标开关、已固定的分时点和绘图所需数据，按需重绘。不会保存鼠标经过的每个位置或屏幕原图。每个本机账户暂定附图总量 512 KiB，含当前可撤销移除的图。达到上限可取消勾选继续保存文字，不会自动删除旧图。请避免用旧实验版编辑带图任务，旧版保存时可能丢弃附图。

## Broker view and chart tools · 券商视图与看盘工具

If sources disagree, **Daily · Unchecked** identifies the displayed daily bar. The minute chart keeps raw prices. The colored change marker, percentage axis, comparison, measurements, alerts and AI review are disabled until the quote is verified.<br>
当报价和日线不一致，或交易日、价格口径无法核对时，标题显示「日线价 · 报价待核」。保留可核实的历史柱和价格，隐藏分时百分比轴及彩色涨跌标签，停用相关对比、测量、提醒与 AI 复盘。切换品种后，滚动右侧列表也能直接进入自选、异动和计划。

- Use the instrument name to search or pick an item. The list can show all items, watched items, Core only, or stocks and ETFs. Select a sort key and a middle column. Indices and shares are ranked separately. A search checks both exchanges regardless of group. Identical numeric codes require a choice.<br>
  点品种名切换行情。列表可看全部、已关注、核心或股基。股票及 ETF 排在指数前，两组分别排序。中间列可看近 22 根日线、振幅、源时间、昨收或成交额。输入搜索词时跨组匹配，沪深同码须点选。列表排序后，上下键跟随可见顺序。
- Switch between **Broker** and **Focus** beside the instrument. Choose the visible fields and two moving average periods in **Display and averages**. A period must be an integer from 2 to 60. These settings, volume visibility and list preferences belong to the current account. On small screens, open **Tools** for comparison, measurement and settings.<br>
  品种旁可切换 **券商** 和 **专注**。滑杆图标可选择字段和两条均线，短期小于长期，周期为 2 至 60 的整数。字段、均线、成交量开关、分组和排序按账户保存。窄屏先点 **工具**，底部可直达自选、关注、异动和计划。
- Open gap and daily range use the prior close. Position shows where the last price lies between the daily low and high. It is blank if both are equal. Distance from the high or low uses the respective extreme as its denominator. Stock turnover is a CNY amount. It is shown only if the Eastmoney daily and quote records agree on identity, date, prices and amount. The external link opens the public quote page on request.<br>
  开盘涨幅按开盘价相对昨收计算，振幅为高低差除以昨收。日内位置以最低为 0%，最高为 100%，平价时留空。距最高、距最低分别相对最高价和最低价。个股成交额使用东方财富报价中的人民币金额，核对交易所、代码、名称、日期、开高低收、昨收和日线金额后才展示。缺项显示为空。点 **行情原页** 跳转公开页面，本站没有买卖五档、资金流或下单。
- On **Intraday**, choose one of four indices. Both lines start from each instrument’s own previous close as 0%. The dashed index uses the percentage axis. Select a minute to see the difference between unrounded closing returns in percentage points. Missing, mismatched or unfinished bars cannot produce a numeric difference.<br>
  在 **分时** 选择沪深300、上证指数、深证成指或创业板指。各自昨收为 0%，指数虚线看右轴。选中高低点，提示框分别列出极值与该分钟收盘价。相对表现采用同日同分钟的收盘涨跌幅，先相减再四舍五入，单位为百分点。仅比较已结束的柱，缺柱不补、时效不明不比。退出对比时将菜单改回 **对比**。
- **Measure** accepts two completed minute or daily bars. Click twice or focus the chart and press an arrow key, then Enter for each endpoint. The change is close to close. Both endpoints count toward observed highs and lows. An incomplete range explicitly labels the missing coverage. Escape exits the tool.<br>
  在分时或日 K 点 **测区间**，依次点两根已结束的柱。也可让图表获得焦点后按方向键，再用 Enter 选定每个端点。涨跌以两端收盘价计算，高低包含两端。午休不计入交易分钟，缺柱时极值只代表实际看到的柱，未知交易日历以问号表示。按 Esc 退出。
- **Plan with chart** pins a snapshot in a draft. Save the question to keep it. Switching instruments keeps this draft linked to the original instrument. Uncheck the attachment to return to the current selection. The viewer can still read older single-instrument attachments. New attachments retain custom averages, selected range and comparison closes. AI review remains a separate daily chart with MA5 and MA20.<br>
  完成测量或对比后，点 **附图到计划** 固定当时的图。填写问题并添加任务才保存。切股后附图草稿仍绑定原品种，取消勾选可解除。旧版留存图可继续查看，新图会保留自定义均线、测量区间和对比指数收盘点。日线 AI 复盘继续单独使用 MA5 和 MA20，不读取计划或当前对比图。
- **Replay** appears for closed, verified sessions with all 240 minutes and matching daily OHLC. Choose a speed, toggle a comparison if active, or move by one bar. Each frame uses only the available prefix. The last morning bar is labelled 11:29 and the next is 13:00. **Locate on chart** returns to that minute. Replay has no order, AI or messaging action.<br>
  **回放** 只在已核对收盘、240 根齐全且分时与日线开高低收相符时可用。可播放、暂停、调速、拖动滑杆、切换已启用的对比线、逐根移动或跳转开盘、午收和收盘。价格、高低、均值、量柱与指数线只计算至当前播放位置。11:29 柱之后跳至 13:00。点 **在主图定位** 回到该分钟。回放不下单、不调用模型、不推送。

## News, events and factors · 资讯、事件与因子

- **ETF shortcuts** supports SH518880, SH510300, SZ159915 and SH588000. Look up the code or a supported fund name. ETF quotes use three decimals. Click **Profile** for the data source, instrument links and available fund disclosures.<br>
  **常用 ETF** 收录 SH518880、SH510300、SZ159915、SH588000。可按代码或已收录名称查找。ETF 报价保留三位小数。点 **资料** 可核对来源、品种链接及可用披露。
- In **News**, filter titles or select **On chart**. Enable markers on intraday or daily charts. Pick an event to return to its trading minute. The feed contains samples from Eastmoney and Sina plus available issuer notices for supported stocks. Labels use provider publication or display times. Gaps and editorial delays are possible.<br>
  打开 **资讯**，筛标题或选 **图内**，在分时或日线上启用标记。点事件可回到对应交易分钟。资讯抽取东方财富、新浪财经及支持个股的部分公告。采用来源发布或展示时间，可能漏项或滞后。
- **Event screen** uses the close immediately before the publication minute. The first bar includes the release. A 14:06:37 item uses the 14:05 bar as the baseline. Windows of 1, 5 and 15 bars end at 14:07, 14:11 and 14:21. Returns are percentage changes. Relative volume divides average volume within each window by the mean of the preceding five bars. Excess change subtracts the paired index return in percentage points.<br>
  **事件筛选** 以发布分钟之前一根的收盘价为基准，首根含发布分钟。14:06:37 的快讯用 14:05 分钟柱收盘作基准，1、5、15 根分别截至 14:07、14:11、14:21。涨跌为百分比，均量倍数用窗口均量除以前五根均量，超额为与同步指数收益率相减的百分点差。
- Each minute counts once, even if several headlines share it. Windows with missing or unfinished bars or a lunch break are blank. The publication bar may include trading before the headline. These observations cannot establish causation or identify high-frequency trading. **Preview public brief** lets you inspect and copy a summary. Sending is a separate action.<br>
  多条快讯同一分钟只计一次。缺柱、未收完或跨午休的窗口留空。首根可能含发布前成交。同期变化不能证明新闻导致波动，也无法识别高频交易。点 **预览公开摘要** 核对并复制，发送需另行操作。
- **Factors** uses verified consecutive closing sessions. Explore MA5, MA20, MA60 and MACD (12, 26, 9) when sufficient history exists. Dynamic groups compare items in this list only, using the same close date. Missing sessions and known corporate actions truncate the sample. These groups do not measure strategy returns.<br>
  **因子** 使用连续且已核实的收盘记录。历史足够时，可查 MA5、MA20、MA60 和 MACD（12、26、9）。动态分组只核对当前列表里收盘日期相同的品种。缺日或已知除权事件会截断样本。分组不提供策略收益率。

## Personal levels and privacy · 本机持仓与提醒

1. Open **Holdings**, enter a Shanghai or Shenzhen code, then save a positive per-unit cost and optional whole-share quantity. Notes are optional. Use an exchange prefix for an ambiguous code. A local entry can be saved without requesting that symbol's quote. Choose **Verify and add** to send the code to the market feed. There is no broker login or order placement.<br>
   点 **持仓**，输入沪深代码，填每股或每份成本，数量和笔记可选。同码请加市场前缀。只存本机时无需查询该代码。点 **核对并加入行情** 才把代码交给行情来源。没有券商登录或下单。
2. On a chart, choose **Cursor**. Drag to a time and price, release to pin, then choose **Set alert**. The selected level can differ from the candle close. Arrow keys move the cursor. Escape exits. A visible cost line is a screen overlay. Estimated returns use the checked raw quote and omit fees and taxes.<br>
   在图上打开 **十字线**，拖到时间和价位，松开定点，再点 **设提醒**。自选价可与当根收盘价不同。方向键移动，Escape 退出。成本线仅在屏幕显示。估算盈亏按已核实的不复权价格计算，未含税费。
3. Levels are separate from daily percentage moves. A checked foreground quote at or above the upper level or at or below the lower level can trigger an in-app notice. Each side is recorded once per trading day for an unchanged level. Pause in **Activity**. Removal from the quote list stops level checks. Local-only records stay editable in **Holdings**. To remove costs or levels, clear the corresponding fields and save.<br>
   价位和每日涨跌幅分别设置。前台已核实报价达到或越过上下限时，可在应用内提示。同一价位不变时，每个交易日每个方向记一次。在 **异动记录** 暂停，移出行情列表后停止检查。仍可从 **持仓** 编辑本机记录。清除成本或提醒须在相应页面清空后保存。
4. The unlocked local account encrypts these fields. Account switching isolates records. Chart exports, AI chart inputs and public briefs exclude these fields. A screenshot taken with your operating system can include visible private details. Hide them before sharing. Another device or browser profile has separate local records.<br>
   这些字段由当前本机账户加密保存。切换账户后记录隔离。应用内导出图、AI 读图输入和公开摘要不包含这些字段。系统截屏可能包含可见私人信息，分享前请隐藏。其他设备或浏览器用户的本机记录独立。

## Reading prices · 识别价格和状态

In A-share research, the light theme uses dark numbers on a pale red or green background. Blue selects controls. The **Red up** or **Green up** control changes the sign colors without changing the values. The public index next to a disconnected main chart has its own source time. Only a public index can load a Tencent reference automatically. Choose a stock or ETF in **Market sources** explicitly.<br>
在 A 股界面，浅色主题用淡红或淡绿底衬托深色数字。蓝色表示已选工具。点 **红涨** 或 **绿涨** 交换颜色，数值和正负号保持不变。主源断开时，已选的公共指数旁可自动出现单独标时的腾讯参考图。股票和 ETF 需主动选择 **多源行情**。

## Break-even and exits · 回本与价位试算

Open **Holdings**, type a code in **Add a local position** and select **Enter**. For an instrument already open, fill its position directly. The original cost includes prior fees. Quantities are units or shares. The separate trial accepts a manual price or a verified primary snapshot with a visible time. Blank fees mean zero. Without quantity, results are per unit and a fee or added lot requires a quantity.<br>
打开 **持仓**，在 **添加持仓** 输入代码，点 **录入**。已打开的股票或 ETF 可直接填。每份成本包含历史费用，数量填股数或份数。试算参考价可手填，也可用标了时间的已核实主报价快照。费用留空按零计。未填数量时按一股或一份展示，试算费用或新增仓需要数量。

Compare the original position, a separate exit of only the added lot, and a combined exit. Break-even rounds up to the next valid tick. Only the separate sale uses its own exit charge. Combined and original exits use the same total exit charge for comparison. A lower average can increase the cash exposed to each downward tick. This does not determine whether a position can be sold on the same day.<br>
分别比较原仓、单卖新增仓和合仓。回本价等于投入加预计卖出税费，再除以数量，向上取至最小报价单位。单卖新增仓按单独卖出税费计算，合仓和原仓比较时使用同一笔预计整仓卖出税费。均价降低可能增加每次下跌的损失。未判断当日能否卖出。

Use a price or a percentage of the scenario price. A percentage threshold rounds down for a lower alert and up for an upper alert. Levels are optional. **Preview alerts** copies only the reviewed prices. If necessary, save the original holding and note first. The next page requires a separate save. A blank side preserves a previous setting. A saved level has no effect until its instrument is on the market list and the foreground check receives a qualifying primary update. The simulation cannot place orders, alter the original quantity or publish a message.<br>
价位可以直接填写，也可输入相对试算价的涨跌百分比。百分比下限向下、上限向上取整。可只填一侧。点 **预览提醒** 仅带入价位。原仓有修改时，可先保存原仓和笔记。到提醒页核对后另行保存，未填写的一侧保留原设置。品种已加入行情列表且前台取得符合条件的主报价时，才会检查提醒。试算不会下单、改写原有数量或推送消息。

## Independent market sources · 多源行情

Open **Market sources** from search, the ETF shortcuts or **Profile**. When the primary connection is down, the empty chart also has direct buttons. The small screen fills the window to keep the reference instrument distinct. Closing the panel returns to the original symbol.<br>
从搜索结果、常用 ETF 或 **资料** 打开 **多源行情**。主行情中断时也可点主图里的来源。小屏上单独全屏显示参考品种。关闭后仍回到原品种。

| Source · 来源 | Use · 用法 | Checks and limits · 核对范围 |
|:--|:--|:--|
| [TradingView](https://www.tradingview.com/policies/) | Open the exact exchange and code in a separate chart. <br>按市场和代码另开查图页。 | A chart link does not confirm entitlement, data timeliness, or API access. No prices are imported. <br>不据网页认定订阅权限、时效或接口授权，不导入价格。 |
| [Tushare](https://tushare.pro/document/2?doc_id=95) | **Tushare coverage** checks the selected code against a verified morning report. <br>点 **查 Tushare 收录**，核对此次盘前稿是否包含所选代码。 | An optional local reader checks the receipt, file digest, identity, market, date and unit. It accepts only the supported indices and 510300. A standalone build has no reader. It neither requests account credentials nor purchases [minute data](https://tushare.pro/document/1?doc_id=234). <br>可选的本地读取器核对收件、原件摘要、身份、市场、日期和单位。只接收支持的指数及 510300。独立源码包不带私人读取路径，不索取账户凭据或购买分钟数据。 |
| Tencent · 腾讯 | Check closed daily bars, minute points and a five-level snapshot. Drag or use arrow keys. <br>看已收日线、分时点和符合条件的五档价格。不显示单位未核实的委托量。拖动或用方向键查价。 | Check the market, symbol, type and previous close. Hide expired depth and future points. Quantity units and delivery delay are unconfirmed. <br>核对市场、代码、品种和昨收。过期或非连续交易时隐藏五档，排除未来分时点。数量单位和延迟待核。 |
| [Yahoo Finance](https://help.yahoo.com/kb/SLN2310.html) | Inspect delayed one-minute candles and select a news item or a manual time. <br>看有延迟的分钟 K 线，选择快讯或手选时刻。 | Check the exchange suffix, exchange, asset type, currency, time zone and granularity. Require known names for the four ETFs. Keep completed OHLC only. Omit 11:29 and times from 14:57 because the session edges need separate verification. <br>核交易所及后缀、品种、币种、时区和周期。四只 ETF 另核名称。只用已结束的完整柱。11:29 与 14:57 起的边界数据不纳入。 |
| Sina Finance · 新浪财经 | View separate five-minute bars. Times show each interval from start to end. <br>看五分钟对照图。每根显示起止时间。 | Sina does not repeat the code in the response. The query uses an explicit exchange and code. Two earlier closes must agree with the corresponding Tencent daily closes. This check cannot establish identity on its own. No event calculations. <br>新浪回包未附代码。使用带市场的请求代码，另核前两个交易日腾讯日线收盘。该对照不能单独证明归属。只供查看，不计算事件窗口。 |
| [HuaAn · 华安](https://www.huaan.com.cn/etf/518880/sgshqd.jsp) | SH518880 only. Read the manager's creation and redemption file and open the [SSE listing](https://www.sse.com.cn/disclosure/fund/etflist/detail.shtml?fundid=518880). <br>仅 SH518880。查看管理人申赎清单，可回查上交所。 | The NAV date precedes the basket date. Check the minimum number of units against basket NAV. Estimated cash does not measure inflows or live IOPV. <br>净值日早于清单日。用最小申赎单位与对应资产净值验算。预估现金不代表资金流入或盘中参考净值。 |

**Minute review.** Pick Today or Prior session. Drag to select a time and price. Left and right move between real bars. Up and down change the selected level. Use **Find news** to search a sample by title or time. The top label marks the event. The lower label marks the cursor. Click a 1, 5 or 15 bar result to inspect its last minute. A missing bar leaves the corresponding result blank. All times use Beijing time.<br>
**分钟回看** 选择今天或上个交易日。拖动选时刻和价格，左右键切换已取得的柱，上下键改变选价。用 **找这天的新闻** 按标题或时间筛选快讯样本。上方蓝签是事件，下方是光标。点 1、5、15 根结果可定位末柱，缺柱的窗口留空。均为北京时间。

**News and price.** The ranked list compares the selected code over five completed bars. The news list retains each headline. The event statistics count a minute once. Neither a match nor a large move establishes cause or high-frequency trading.<br>
**资讯与波动** 新闻列表可按所选品种同期 5 根完整分钟柱的涨跌幅绝对值排序。同一分钟的不同快讯分别保留，事件统计按分钟去重。时间相近或波动较大都不能证明因果关系或高频交易。

**Separation.** These optional views use the existing authenticated local service. A lookup contacts the selected public provider with a market code. The five-minute check also requests a Tencent daily record. News uses the wire providers. No identities, private levels or notes are included in these requests. External links open the provider. The views cannot replace primary bars, evaluate alerts or P/L, trigger AI, or forward news. Primary price rules remain bound to Eastmoney.<br>
**数据边界** 多源页通过已解锁的本机服务按需查公开代码。新浪五分钟线另向腾讯核对日线，查新闻使用资讯源，原文链接打开来源网站。请求不带账户身份、私人价位或笔记。参考数据不会替换主行情柱、计算提醒与盈亏、触发 AI 或转发消息。原价位规则继续绑定东方财富。

- For SH518880, the [fund manager](https://www.huaan.com.cn/funds/518880/index.shtml) and its [quarterly report](https://www.huaan.com.cn/upload2010/2026/10/27/005643953_0caec1a4-85b5-3bad-aee1-2445af3c1ffc.pdf) provide dated disclosures. Premium or discount uses the close and NAV for the same day only. Intraday IOPV, Level 2, fund creations and redemptions and large-order flow require separate sources.<br>
  SH518880 的资料取自[基金管理人](https://www.huaan.com.cn/funds/518880/index.shtml)及[定期报告](https://www.huaan.com.cn/upload2010/2026/10/27/005643953_0caec1a4-85b5-3bad-aee1-2445af3c1ffc.pdf)。折溢价只比较同一天的收盘价和单位净值。盘中 IOPV、Level-2、申赎及大单资金流需另有来源。
- The optional local history viewer works only when an authorized companion provides a verified public recording. It cannot trigger alerts. The standard source distribution contains no historical recording, forwarding service, local model adapter or credentials.<br>
  可选的本机历史案例需由已授权的本机扩展提供可核验的公开记录。案例不触发提醒。普通源码包不含历史记录、转发服务、本机模型适配器或凭据。

## Reading the data · 数据与提醒

- **Source.** The focused view requests Eastmoney through the existing provider. Timestamps use Beijing time. Volume remains in source units. A missing delay flag cannot establish real-time delivery. The count on the right refers to verified indices in this list.<br>
  **来源。** 研究台通过既有适配器请求东方财富，按北京时间展示。保留原始成交量，单位待核。来源未说明延迟时，不能据此承诺实时。右栏涨跌家数只统计列表中已核对的指数。
- **Intraday.** Use the start time of each one-minute bar. Morning and afternoon have separate trading slots. Missing minutes remain gaps. The line is an equally weighted mean of minute closes from the open. A gap stops the mean calculation.<br>
  **分时。** 分钟柱按起始时间标记，午收对应 11:29 柱，不能据此推断逐笔成交时间。午休留空，不补缺失分钟。均值为开盘以来每分钟收盘价的算术平均，缺分钟后停算。不能将该数值当作成交均价或 VWAP。仅在 240 根分钟柱与当日开、高、低、收全部相符时开放定位。
- **Attention.** Unrated and Watch have no percentage-move events. Price levels are independent. Key uses an absolute daily move of 1.00% and Core uses 0.50% by default. Edit the threshold for a symbol or restore its default. These are configurable research filters. Original fixed-price alerts remain separate.<br>
  **关注程度。** 未分级和观察不记涨跌幅异动，价位提醒独立。重点默认按相对前收的涨跌幅绝对值达到 1.00% 记录，核心默认 0.50%。可按品种自定或恢复默认。这是实验版可调的筛选条件，原固定价格告警独立保留。
- **Eligibility.** During trading, the foreground page checks refreshed quotes at most 180 seconds old. Stale, conflicting or explicitly delayed intraday data do not trigger. Equity events require raw prices and verified corporate actions. Session and close events are kept separately, once per date, instrument, type and direction.<br>
  **触发条件。** 仅当前台页面刷新且在适用交易时段时，检查三分钟内的报价。报价过旧、来源冲突、明确延迟时不触发盘中提醒。个股采用不复权报价，复权事件无法核对时暂停。按日期、市场代码、类型、方向去重。收盘回放单列，需当日收盘更新并已过 15:05。保留最近 80 项。
- **Calendar.** The installed schedule covers 2026 and 2027 based on [SSE 2026](https://www.sse.com.cn/disclosure/announcement/general/c/c_20251222_10802507.shtml), [SZSE 2026](https://www.szse.cn/disclosure/notice/t20251222_618087.html), [SSE 2027](https://www.sse.com.cn/disclosure/announcement/general/c/c_20261223_10841920.shtml), [SZSE 2027](https://www.szse.cn/disclosure/notice/t20261223_624535.html), [the SSE trading rules](https://www.sse.com.cn/lawandrules/sselawsrules2025/stocks/exchange/c/c_20260424_10816482.shtml) and [SZSE trading hours](https://www.szse.cn/www/investor/knowledge/stock/deal/t20191204_572383.html). **Next session** skips weekends and announced closures. Update both exchanges and boundary tests before enabling another year.<br>
  **日历。** 当前已录入 2026 与 2027 年沪深交易所休市安排。点「下一交易日」可跳过休市日和周末。其他年份的工作日标记待核，自动提醒暂停。跨年时还要核对前一交易日。停牌、临时休市及个别品种特殊交易安排以实际公告为准。

## Integration boundary · 集成范围

The ordinary server does not register a desktop provider. It contains no host launcher, command line model client, local archive, example account, credentials or messaging service. The optional in-process adapter cannot be registered by an HTTP client. The standard setup retains Guanlan's supported ChatGPT and API paths.<br>
普通服务默认未注册本机扩展。候选源码不包含个人启动器、命令行模型客户端、个人归档、临时账户、凭据或推送服务。浏览器不能自行注册扩展。原有 ChatGPT 和 API 路径保留，遵循[上游交接要求](HANDOFF.md)。

On a separately configured local installation, a qualifying core index can open a daily screenshot preview. Review it before any model call. A compatible adapter must validate the day, source, instrument, account, chart values, remaining usage and same-day archive. Supply averages only for 20 consecutive verified sessions. Missing support leaves the chart available for download.<br>
单独配置的本机环境可对达到条件的核心指数预览日线截图。模型调用需要主动确认。适配器须核对日期、来源、品种、账户、图中读数、剩余额度和同日归档。连续 20 个有效交易日才提供同源均线。缺少适配器时仍可下载图片。页面不设消息发送接口或定时任务。复盘数据仅供核对，不是投资建议。

## Checks and next steps · 复测与后续优先级

1. **P0.** Keep identity, calendar, freshness and redaction tests passing. Run `node --test tests/cn-*.test.mjs`. Exercise mixed codes, source failure, pause, replay, quick switching, logout and account changes.<br>
   **P0。** 持续核验品种、交易日历、报价时效和隐私边界。先跑专项测试，再测同码、断源、暂停、回放、快速切换、锁定和账号隔离。换年前按交易所正式通知更新日历。
2. **P1.** Check real trading transitions and native touch devices. Test delayed quotes, halts, corporate actions, lunch breaks, weak networks and provider-specific volume units against independent data.<br>
   **P1。** 在真实交易时段与手机真机核验开盘、午休、收盘和切后台。补测停复牌、除权日、弱网及成交量单位，建立可重复比对的样本。
3. **P2.** Compare recorded charts with later evidence and validate retention across versions. Evaluate industry comparisons only after confirming instrument coverage and data rights.<br>
   **P2。** 对照留存图与后续证据，验证跨版本保留。覆盖范围及使用条款核清后再做行业对照与市场宽度。新渠道、常驻服务和新增推送另行确认。
4. **P3.** Inspect the full distributable tree, preserve the [MIT license](../LICENSE) and [third-party notices](../THIRD_PARTY_NOTICES.md), agree on upstream API changes and verify the destination and visibility before publishing.<br>
   **P3。** 发布前复核完整文件清单，保留许可、Vela 署名和第三方声明。涉及公共接口先与维护者对齐，单独确认发布仓库、范围和可见性。此文不代表上游已认可或发布。
